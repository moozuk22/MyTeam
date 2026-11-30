import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BugReportDialog, BugReportDialogPanel } from "./BugReportDialog";
import { filterBugReportClubs } from "./BugReportClubField";

describe("bug report dialog", () => {
  it("shows player topics, the required description, and an optional image picker", () => {
    const html = renderToStaticMarkup(<BugReportDialogPanel open onClose={() => {}} source="player" cardCode="ABC" />);
    expect(html).toContain("Докладвай проблем");
    expect(html).toContain("Проблем");
    expect(html).toContain("Предложение");
    for (const label of ["Тренировки и график", "Плащания", "Известия", "Профил и карта", "Друго"]) {
      expect(html).toContain(label);
    }
    expect(html).not.toContain("Състезатели");
    expect(html).toMatch(/<textarea[^>]*required/);
    expect(html).toContain('accept="image/jpeg,image/png,image/webp"');
    expect(html).toContain("Снимки (по избор, до 3)");
    expect(html).toContain("Добави снимка");
    expect(html).toContain('aria-label="Затвори"');
  });

  it("shows coach topics for staff reports", () => {
    const html = renderToStaticMarkup(<BugReportDialogPanel open onClose={() => {}} source="staff" clubId="club" />);
    expect(html).toContain("Състезатели");
    expect(html).toContain("Тренировки и присъствие");
    expect(html).not.toContain("Профил и карта");
    expect(html).not.toContain("Клуб (по избор)");
  });

  it("shows an optional club search field when the admin page gives the clubs", () => {
    const clubOptions = [{ id: "c1", name: "ФК Орлите" }, { id: "c2", name: "СК Стрела" }];
    const html = renderToStaticMarkup(<BugReportDialogPanel open onClose={() => {}} source="staff" clubOptions={clubOptions} />);
    expect(html).toContain("Нов сигнал");
    expect(html).toContain("Клуб (по избор)");
    expect(html).toMatch(/<input[^>]*role="combobox"/);
    expect(html).toContain('placeholder="Търсете клуб…"');
    expect(html).toContain("Без клуб.");
    expect(html).not.toContain("<select");
  });

  it("renders nothing on the server, because the dialog is placed under <body> in the browser", () => {
    expect(renderToStaticMarkup(<BugReportDialog open onClose={() => {}} source="player" cardCode="ABC" />)).toBe("");
  });
});

describe("club search", () => {
  const clubs = [
    { id: "a", name: "Академия Вихър" },
    { id: "b", name: "СК Стрела" },
    { id: "c", name: "ФК Орлите" },
  ];

  it("finds clubs by any part of the name, without case", () => {
    expect(filterBugReportClubs(clubs, "стре").map((club) => club.id)).toEqual(["b"]);
    expect(filterBugReportClubs(clubs, "  ФК ").map((club) => club.id)).toEqual(["c"]);
    expect(filterBugReportClubs(clubs, "вИХЪр").map((club) => club.id)).toEqual(["a"]);
  });

  it("shows every club for an empty search and no club for a wrong one", () => {
    expect(filterBugReportClubs(clubs, "")).toHaveLength(3);
    expect(filterBugReportClubs(clubs, "Левски")).toEqual([]);
  });
});
