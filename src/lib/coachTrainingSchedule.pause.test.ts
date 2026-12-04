import { expect, it, vi } from "vitest";
import { readCoachTrainings } from "./coachTrainingSchedule";

const sessions = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ prisma: { trainingSession: { findMany: sessions } } }));

it("excludes paused inferred rosters from the coach schedule but keeps recorded and charged attendance", async () => {
  const paymentWaivers = [{ waivedFor: new Date("2026-12-01") }];
  sessions.mockResolvedValue([{
    id: "session", createdAt: new Date("2026-11-01"), trainingDate: new Date("2026-12-15"),
    players: [
      { playerId: "paused", player: { paymentWaivers } },
      { playerId: "recorded", attendanceRecorded: true, player: { paymentWaivers } },
      { playerId: "charged", creditChargedAt: new Date(), player: { paymentWaivers } },
      { playerId: "active", player: { paymentWaivers: [] } },
    ],
  }]);
  const result = await readCoachTrainings("club", "coach");
  expect(result[0].players.map((row) => row.playerId)).toEqual(["recorded", "charged", "active"]);
  expect(result[0].players[0]).not.toHaveProperty("player");
  expect(sessions.mock.calls[0][0].include.players.include.player.select).toHaveProperty("paymentWaivers");
});
