import { expect, it } from "vitest";
import { parsePartnerContact } from "./partnerContact";

it("preserves omitted fields for older update callers", () => {
  expect(parsePartnerContact({})).toEqual({});
});
it("trims fields and clears blank optional values", () => {
  expect(parsePartnerContact({ phoneNumber: " +359 (888) 123-456 ", callButtonText: "  ", storeButtonText: " Купи " })).toEqual({ phoneNumber: "+359 (888) 123-456", callButtonText: null, storeButtonText: "Купи" });
});
it.each(["javascript:alert(1)", "+123;ext=456", "abc", 123, "1".repeat(41)])("rejects unsafe or invalid phone value %s", (phoneNumber) => {
  expect(() => parsePartnerContact({ phoneNumber })).toThrow();
});
it("rejects invalid and overlong labels", () => {
  expect(() => parsePartnerContact({ callButtonText: {} })).toThrow();
  expect(() => parsePartnerContact({ storeButtonText: "a".repeat(81) })).toThrow();
});
