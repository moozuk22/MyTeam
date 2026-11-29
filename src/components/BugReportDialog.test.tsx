import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BugReportDialog, BugReportDialogPanel } from "./BugReportDialog";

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
  });

  it("renders nothing on the server, because the dialog is placed under <body> in the browser", () => {
    expect(renderToStaticMarkup(<BugReportDialog open onClose={() => {}} source="player" cardCode="ABC" />)).toBe("");
  });
});
