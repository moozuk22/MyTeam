import { publishBugReportChanged } from "@/lib/bugReportEvents";
import { prisma } from "@/lib/db";

export async function publishPlayerBugReportChanged(reportId: string, clubId: string, playerId: string) {
  let additionalCoachGroupIds: string[] = [];
  try {
    const player = await prisma.player.findFirst({
      where: { id: playerId, clubId },
      select: { coachGroups: { where: { clubId }, select: { id: true } } },
    });
    additionalCoachGroupIds = player?.coachGroups.map(({ id }) => id) ?? [];
  } catch {
    console.error("Could not load coach groups for a bug report update.");
  }
  publishBugReportChanged("updated", reportId, { clubId, coachGroupId: null, additionalCoachGroupIds });
}
