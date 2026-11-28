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

// The last choice in this visit, used when browser storage is unavailable.
let visitLayout: ScheduleLayout | null = null;

export function readScheduleLayout(storage: LayoutStorage | null = browserStorage()): ScheduleLayout {
  try {
    const stored = storage?.getItem(SCHEDULE_LAYOUT_STORAGE_KEY);
    if (stored === "old" || stored === "new") return stored;
  } catch {
    // Use the choice from this visit.
  }
  return visitLayout ?? "new";
}

export function saveScheduleLayout(layout: ScheduleLayout, storage: LayoutStorage | null = browserStorage()) {
  visitLayout = layout;
  try {
    storage?.setItem(SCHEDULE_LAYOUT_STORAGE_KEY, layout);
  } catch {
    // The choice stays in memory for this visit.
  }
}
