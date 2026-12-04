export function parsePartnerContact(data: Record<string, unknown>) {
  const result: Partial<Record<"phoneNumber" | "callButtonText" | "storeButtonText", string | null>> = {};
  for (const field of ["phoneNumber", "callButtonText", "storeButtonText"] as const) {
    const value = data[field];
    if (value === undefined) continue;
    if (value !== null && typeof value !== "string") {
      throw new Error("Невалидни данни за контакт.");
    }
    const text = value?.trim() || null;
    if (text && text.length > (field === "phoneNumber" ? 40 : 80)) {
      throw new Error("Текстът за контакт е твърде дълъг.");
    }
    if (field === "phoneNumber" && text && !/^\+?[0-9][0-9\s().-]*$/.test(text)) {
      throw new Error("Въведете валиден телефонен номер.");
    }
    result[field] = text;
  }
  return result;
}
