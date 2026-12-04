import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { MemberPaymentDialog } from "./MemberPaymentDialog";

type Props = Parameters<typeof MemberPaymentDialog>[0];
const render = (clubSports: string | null) => renderToStaticMarkup(<MemberPaymentDialog {...{
  paymentModalOpen: true,
  member: { name: "Ава", clubSports },
  paymentModalYM: { year: 2026, month: 11 },
  calendarYear: 2026,
  getMonthState: () => "available",
  selectedPaymentDeleteMonths: [],
} as unknown as Props} />);

it.each(["Волейбол", "volleyball", "Voleyball"])("shows a volleyball for %s clubs", (sport) => {
  expect(render(sport)).toContain("🏐");
  expect(render(sport)).not.toContain("⚽");
});

it.each(["Футбол", null])("preserves the existing icon for %s", (sport) => {
  expect(render(sport)).toContain("⚽");
});
