import { getTodayIsoDateInTimeZone } from "@/lib/training";

export const PLAYER_HAS_HISTORY_ERROR =
  "Състезателят има история (присъствия, мачове, записвания, отстъпки или плащания) и не може да бъде изтрит завинаги. Той остава деактивиран, а историята му се запазва.";

type CountDelegate = { count(args: { where: Record<string, unknown> }): Promise<number> };

export type PlayerHistoryDb = {
  trainingSessionPlayer: CountDelegate;
  clubMatchPlayer: CountDelegate;
  paymentLog: CountDelegate;
  irisPayment: CountDelegate;
  paymentWaiver: CountDelegate;
  clubMatchRegistration: CountDelegate;
  limitedTrainingRegistration: CountDelegate;
  partnerDiscountUsage: CountDelegate;
  trainingOptOut: CountDelegate;
};

/**
 * True when deleting the player would lose history that the club or the player
 * profile needs. Training rows only lose their player link on delete (SET NULL),
 * but the profile cannot find them after that, so they count too. These count:
 * trainings dated today or earlier or with a saved decision, match attendance with the same
 * rule, training opt-outs (the attendance report reads them), competition and
 * limited-training registrations, partner discount usage, payments, IRIS payments,
 * and payment waivers.
 * Membership periods alone and future roster rows with nothing saved are not history.
 */
export async function playerHasHistory(db: PlayerHistoryDb, playerId: string, today = getTodayIsoDateInTimeZone("Europe/Sofia")) {
  const todayDate = new Date(`${today}T00:00:00.000Z`);
  const counts = await Promise.all([
    db.trainingSessionPlayer.count({
      where: {
        playerId,
        OR: [
          { attendanceRecorded: true },
          // Not "limited_event": a training limit writes it on every roster row, also for players who did
          // not sign up. A real sign-up is a limitedTrainingRegistration row, counted below.
          { reasonCode: { not: null, notIn: ["limited_event"] } },
          { reasonText: { not: null } },
          { creditChargedAt: { not: null } },
          { trainingSession: { trainingDate: { lte: todayDate } } },
        ],
      },
    }),
    db.clubMatchPlayer.count({
      where: {
        playerId,
        OR: [
          // Not present=false alone: limited competitions write it on every roster row.
          // A saved absence always has a reason, and every saved decision has decidedAt.
          { decidedAt: { not: null } },
          { reasonCode: { not: null } },
          { reasonText: { not: null } },
          { match: { matchDate: { lte: today } } },
        ],
      },
    }),
    db.clubMatchRegistration.count({ where: { playerId } }),
    db.limitedTrainingRegistration.count({ where: { playerId } }),
    db.partnerDiscountUsage.count({ where: { playerId } }),
    db.trainingOptOut.count({
      where: {
        playerId,
        OR: [
          // A limited training ("limited_event") and a check-in training (no reason) write default
          // opt-outs for every player in scope. A saved opt-out always has injury, sick or other.
          { reasonCode: { not: null, notIn: ["limited_event"] } },
          { reasonText: { not: null } },
          { trainingDate: { lte: todayDate } },
        ],
      },
    }),
    db.paymentLog.count({ where: { playerId } }),
    db.irisPayment.count({ where: { playerId } }),
    db.paymentWaiver.count({ where: { playerId } }),
  ]);
  return counts.some((count) => count > 0);
}
