export type ScheduleLayout = "new" | "old";

export const SCHEDULE_LAYOUT_STORAGE_KEY = "admin-schedule-layout";

type LayoutStorage = Pick<Storage, "getItem" | "setItem">;

function browserStorage(): LayoutStorage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

// The last choice in this visit. It wins over browser storage, which can be
// unavailable or keep an older value when a write fails.
let visitLayout: ScheduleLayout | null = null;

export function readScheduleLayout(storage: LayoutStorage | null = browserStorage()): ScheduleLayout {
  if (visitLayout) return visitLayout;
  try {
    const stored = storage?.getItem(SCHEDULE_LAYOUT_STORAGE_KEY);
    if (stored === "old" || stored === "new") return stored;
  } catch {
    // Use the default below.
  }
  return "new";
}

export function saveScheduleLayout(layout: ScheduleLayout, storage: LayoutStorage | null = browserStorage()) {
  visitLayout = layout;
  try {
    storage?.setItem(SCHEDULE_LAYOUT_STORAGE_KEY, layout);
  } catch {
    // The choice stays in memory for this visit.
  }
}
