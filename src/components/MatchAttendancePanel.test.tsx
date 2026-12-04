import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({ index: 0, filter: "registered", roster: {} }));
vi.mock("react", async (original) => ({
  ...await original<typeof import("react")>(),
  useEffect: () => {},
  useId: () => "players",
  useRef: () => ({ current: null }),
  useState: (initial: unknown) => {
    const index = harness.index++;
    return [index === 0 ? harness.roster : initial === "registered" ? harness.filter : initial, vi.fn()];
  },
}));
import MatchAttendancePanel from "./MatchAttendancePanel";

const player = (id: string, registrationPosition: number) => ({
  id, fullName: id, registrationPosition, teamGroup: 2017, present: false, reasonCode: null, reasonText: null,
});
beforeEach(() => {
  harness.index = 0;
  harness.filter = "registered";
  harness.roster = { enabled: true, maxSpots: 2, players: [
    player("Unregistered", 0), player("Waiting", 3), player("Second", 2), player("First", 1),
  ] };
});
const render = () => renderToStaticMarkup(<MatchAttendancePanel clubId="club" matchId="match" />);

it("shows only confirmed sign-ups by default in registration order", () => {
  const html = render();
  expect(html).toContain("First");
  expect(html).toContain("Second");
  expect(html.indexOf("First")).toBeLessThan(html.indexOf("Second"));
  expect(html).not.toContain("Unregistered");
  expect(html).not.toContain("Waiting");
});

it("lets coaches see the waiting queue or the whole roster", () => {
  harness.filter = "waiting";
  const waiting = render();
  expect(waiting).toContain("Waiting");
  expect(waiting).toContain("Чакащ №1");
  expect(waiting).not.toContain("Unregistered");
  expect(waiting).not.toContain("Second");
  harness.index = 0;
  harness.filter = "all";
  const all = render();
  for (const name of ["Unregistered", "Waiting", "First", "Second"]) expect(all).toContain(name);
});

it("shows a clear empty state without falling back to all players", () => {
  harness.roster = { enabled: true, maxSpots: 2, players: [player("Unregistered", 0)] };
  expect(render()).toContain("Все още няма записани състезатели.");
});

it("preserves the full attendance roster for events without sign-up limits", () => {
  harness.roster = { enabled: true, maxSpots: null, players: [player("Unregistered", 0)] };
  const html = render();
  expect(html).toContain("Unregistered");
  expect(html).toContain("Отбележи присъствие");
  expect(html).not.toContain("Филтър за записване");
});
