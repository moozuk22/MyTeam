import type { ClubMatch } from "@prisma/client";
import { prisma } from "@/lib/db";
import { matchPlayerWhere } from "@/lib/matchAttendanceRules";
import { getTodayIsoDateInTimeZone } from "@/lib/training";
import { publishMemberUpdated } from "@/lib/memberEvents";
import { publishTrainingAttendanceUpdated } from "@/lib/trainingAttendanceEvents";
import { sendPushToMember } from "@/lib/push/service";
import { sendPushToClubAdmins } from "@/lib/push/adminService";
import { saveAdminNotificationHistory } from "@/lib/push/adminHistory";
import type { NotificationTemplateType } from "@/lib/push/types";

type Match = Pick<ClubMatch, "id" | "clubId" | "customGroupId" | "teamGroups" | "matchDate" | "matchTime" | "maxSpots" | "eventType">;
export type CompetitionNotice = { playerId: string; type: "competition_promoted" | "competition_waitlisted" | "competition_registration_removed" | "competition_cancelled" };
export function validCompetitionLimit(value: unknown): value is number | null {
  return value === null || (typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 200);
}
export function registrationState(playerIds: string[], playerId: string, maxSpots: number) {
  const index = playerIds.indexOf(playerId);
  return { isRegistered: index >= 0, isConfirmed: index >= 0 && index < maxSpots,
    waitlistPosition: index >= maxSpots ? index - maxSpots + 1 : null,
    spotsRemaining: Math.max(0, maxSpots - playerIds.length) };
}

// Caller holds the match row lock. Sequence ordering avoids timestamp ties.
export async function reconcileCompetition(tx: Pick<typeof prisma, "clubMatchRegistration" | "player" | "clubMatchPlayer">, match: Match, previousLimit: number | null) {
  const registrations = await tx.clubMatchRegistration.findMany({ where: { matchId: match.id }, orderBy: { id: "asc" }, select: { playerId: true } });
  const eligible = await tx.player.findMany({ where: matchPlayerWhere(match), select: { id: true } });
  const eligibleIds = new Set(eligible.map((p) => p.id));
  const valid = registrations.filter((r) => eligibleIds.has(r.playerId));
  const positions = new Map(valid.map((row, index) => [row.playerId, index]));
  const notices: CompetitionNotice[] = [];
  for (const [index, row] of registrations.entries()) {
    const nextIndex = positions.get(row.playerId) ?? -1;
    if (!eligibleIds.has(row.playerId)) notices.push({ playerId: row.playerId, type: "competition_registration_removed" });
    else if (previousLimit !== null && index < previousLimit && match.maxSpots !== null && nextIndex >= match.maxSpots) notices.push({ playerId: row.playerId, type: "competition_waitlisted" });
    else if (previousLimit !== null && index >= previousLimit && (match.maxSpots === null || nextIndex < match.maxSpots)) notices.push({ playerId: row.playerId, type: "competition_promoted" });
  }
  await tx.clubMatchRegistration.deleteMany({ where: { matchId: match.id, ...(match.maxSpots === null ? {} : { playerId: { notIn: [...eligibleIds] } }) } });
  if (match.maxSpots !== null) {
    // These writes reset rows to the registration state, so they also clear the saved-decision mark.
    await tx.clubMatchPlayer.updateMany({ where: { matchId: match.id }, data: { present: false, reasonCode: null, reasonText: null, decidedAt: null } });
    const confirmedIds = valid.slice(0, match.maxSpots).map((row) => row.playerId);
    if (confirmedIds.length) {
      await tx.clubMatchPlayer.createMany({ data: confirmedIds.map((playerId) => ({ matchId: match.id, playerId, present: true })), skipDuplicates: true });
      await tx.clubMatchPlayer.updateMany({ where: { matchId: match.id, playerId: { in: confirmedIds } }, data: { present: true, reasonCode: null, reasonText: null, decidedAt: null } });
    }
  } else if (previousLimit !== null) {
    await tx.clubMatchPlayer.updateMany({ where: { matchId: match.id }, data: { present: true, reasonCode: null, reasonText: null, decidedAt: null } });
  }
  return notices;
}

// Run inside the pause transaction; notifications are delivered only after commit.
export async function reconcilePausedCompetitions(
  tx: Pick<typeof prisma, "$queryRaw" | "clubMatch" | "clubMatchRegistration" | "player" | "clubMatchPlayer">,
  clubId: string, playerId: string, months: Date[],
) {
  const matches = await tx.clubMatch.findMany({
    where: { clubId, eventType: "competition", maxSpots: { not: null },
      matchDate: { gte: getTodayIsoDateInTimeZone("Europe/Sofia") },
      OR: months.map((month) => ({ matchDate: { startsWith: month.toISOString().slice(0, 7) + "-" } })),
      registrations: { some: { playerId } },
    }, orderBy: { id: "asc" },
  });
  const updates: Array<{ match: Match; notices: CompetitionNotice[] }> = [];
  for (const candidate of matches) {
    await tx.$queryRaw`SELECT id FROM club_matches WHERE id = ${candidate.id}::uuid FOR UPDATE`;
    const match = await tx.clubMatch.findFirst({ where: { id: candidate.id, clubId,
      eventType: "competition", maxSpots: { not: null },
      matchDate: { gte: getTodayIsoDateInTimeZone("Europe/Sofia") },
      OR: months.map((month) => ({ matchDate: { startsWith: month.toISOString().slice(0, 7) + "-" } })),
    } });
    if (match) updates.push({ match, notices: await reconcileCompetition(tx, match, match.maxSpots) });
  }
  return updates;
}

export async function notifyCompetitionMembers(match: Match, notices: CompetitionNotice[], announce = false, cancelled = false) {
  try { await deliverCompetitionNotifications(match, notices, announce, cancelled); }
  catch (error) { console.error("Competition notification delivery failed", error); }
}
async function deliverCompetitionNotifications(match: Match, notices: CompetitionNotice[], announce: boolean, cancelled: boolean) {
  const players = await prisma.player.findMany({ where: { clubId: match.clubId, OR: [matchPlayerWhere(match), { id: { in: notices.map((n) => n.playerId) } }] }, select: { id: true, cards: { where: { isActive: true }, select: { cardCode: true } } } });
  const date = match.matchDate.split("-").reverse().join(".") + " · " + match.matchTime;
  const noticeTypes = new Map(notices.map((notice) => [notice.playerId, notice.type]));
  for (let index = 0; index < players.length; index += 4) {
    await Promise.all(players.slice(index, index + 4).map(async (player) => {
      for (const card of player.cards) publishMemberUpdated(card.cardCode, "training-updated");
      const type: NotificationTemplateType | undefined = noticeTypes.get(player.id) ?? (cancelled ? "competition_cancelled" : announce ? "competition_registration_open" : undefined);
      if (!type) return;
      const body = type === "competition_cancelled" ? `Състезанието на ${date} е отменено.` : type === "competition_promoted" ? `Освободи се място и вече сте записани за състезанието на ${date}.` : type === "competition_waitlisted" ? `Вие сте в чакащия списък за състезанието на ${date}.` : type === "competition_registration_removed" ? `Записването Ви за състезанието на ${date} е отменено поради пауза или промяна на отбора.` : `Състезанието на ${date} е с ограничен брой места (${match.maxSpots}). Запишете се навреме!`;
      try { await sendPushToMember(player.id, { title: "Записване за състезание", body, url: player.cards[0] ? `/member/${encodeURIComponent(player.cards[0].cardCode)}` : "/", tag: `competition-${match.id}`, data: { type, matchId: match.id } }, type); }
      catch (error) { console.error("Competition notification failed", error); }
    }));
  }
  publishTrainingAttendanceUpdated(match.clubId, match.matchDate);
}

export async function changeCompetitionRegistration(input: { clubId: string; matchId: string; playerId: string; register: boolean }) {
  const result = await prisma.$transaction(async (tx) => {
    // Match the pause transaction's lock order so a concurrent signup cannot escape it.
    await tx.$queryRaw`SELECT id FROM players WHERE id = ${input.playerId}::uuid FOR UPDATE`;
    await tx.$queryRaw`SELECT id FROM club_matches WHERE id = ${input.matchId}::uuid FOR UPDATE`;
    const match = await tx.clubMatch.findFirst({ where: { id: input.matchId, clubId: input.clubId, eventType: "competition", maxSpots: { not: null }, attendanceEnabled: true, matchDate: { gte: getTodayIsoDateInTimeZone("Europe/Sofia") } }, include: { customGroup: { select: { coachGroupId: true } } } });
    if (!match || match.maxSpots === null) return null;
    const player = await tx.player.findFirst({ where: { ...matchPlayerWhere(match), id: input.playerId }, select: { id: true, fullName: true } });
    if (!player) return null;
    const before = await tx.clubMatchRegistration.findMany({ where: { matchId: match.id }, orderBy: { id: "asc" }, select: { playerId: true } });
    const changed = before.some((r) => r.playerId === player.id) !== input.register;
    if (changed) {
      if (input.register) await tx.clubMatchRegistration.create({ data: { matchId: match.id, playerId: player.id } });
      else await tx.clubMatchRegistration.deleteMany({ where: { matchId: match.id, playerId: player.id } });
    }
    const after = await tx.clubMatchRegistration.findMany({ where: { matchId: match.id }, orderBy: { id: "asc" }, select: { playerId: true } });
    const state = registrationState(after.map((r) => r.playerId), player.id, match.maxSpots);
    const notices: CompetitionNotice[] = [];
    if (changed) {
      await tx.clubMatchPlayer.upsert({ where: { matchId_playerId: { matchId: match.id, playerId: player.id } }, create: { matchId: match.id, playerId: player.id, present: state.isConfirmed }, update: { present: state.isConfirmed, reasonCode: null, reasonText: null, decidedAt: null } });
      for (const row of after.slice(0, match.maxSpots)) {
        if (!before.slice(0, match.maxSpots).some((r) => r.playerId === row.playerId) && row.playerId !== player.id) {
          await tx.clubMatchPlayer.upsert({ where: { matchId_playerId: { matchId: match.id, playerId: row.playerId } }, create: { matchId: match.id, playerId: row.playerId, present: true }, update: { present: true, reasonCode: null, reasonText: null, decidedAt: null } });
          notices.push({ playerId: row.playerId, type: "competition_promoted" });
        }
      }
    }
    return { match, player, state, notices, changed };
  });
  if (!result) return null;
  if (result.changed) {
    const { match, player, state } = result;
    await notifyCompetitionMembers(match, result.notices);
    const payload = { title: "Записване за състезание", body: `${player.fullName} ${input.register ? (state.isConfirmed ? "се записа" : `е в чакащия списък (№${state.waitlistPosition})`) : "отмени записването си"} за състезанието на ${match.matchDate.split("-").reverse().join(".")} · ${match.matchTime}.`, url: `/admin/members?clubId=${encodeURIComponent(match.clubId)}`, data: { type: "competition_registration", matchId: match.id } };
    const deliveries = await Promise.allSettled([saveAdminNotificationHistory({ clubId: match.clubId, playerId: player.id, coachGroupId: match.customGroup?.coachGroupId, type: "competition_registration", payload }), sendPushToClubAdmins(match.clubId, payload, match.customGroup?.coachGroupId)]);
    for (const delivery of deliveries) if (delivery.status === "rejected") console.error("Competition registration notification failed", delivery.reason);
  }
  return result.state;
}
