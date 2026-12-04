import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { MemberDiscountDialog } from "./MemberDiscountDialog";

type Discount = NonNullable<Parameters<typeof MemberDiscountDialog>[0]["activeDiscount"]>;
const render = (overrides: Partial<Discount> = {}) => renderToStaticMarkup(<MemberDiscountDialog
  activeDiscount={{ id: "partner", name: "Партньор", logoUrl: null, badgeText: null, code: null, storeUrl: null, terms: [], ...overrides }}
  setActiveDiscount={vi.fn()} activeDiscountCodeCopied={false} setActiveDiscountCodeCopied={vi.fn()} trackDiscount={vi.fn()}
/>);
it("hides call action without a phone, including when a label exists", () => {
  expect(render({ callButtonText: "Позвъни" })).not.toContain("tel:");
  expect(render({ phoneNumber: " " })).not.toContain("tel:");
});
it("renders a native dialing link with the default call label", () => {
  const html = render({ phoneNumber: "+359 (888) 123-456" });
  expect(html).toContain('href="tel:+359888123456"');
  expect(html).toContain("Обади се");
  expect(html).not.toContain('target="_blank"');
});
it("uses custom labels for both independent actions", () => {
  const html = render({ phoneNumber: "0888123456", callButtonText: "Резервирай", storeUrl: "https://example.com", storeButtonText: "Купи билет" });
  expect(html).toContain("Резервирай");
  expect(html).toContain("Купи билет");
  expect(html).toContain('target="_blank"');
});
it("retains default shopping text for existing partners and blank labels", () => {
  expect(render({ storeUrl: "https://example.com", storeButtonText: " " })).toContain("Пазарувай онлайн");
  expect(render({ phoneNumber: "0888123456", callButtonText: " " })).toContain("Обади се");
});
