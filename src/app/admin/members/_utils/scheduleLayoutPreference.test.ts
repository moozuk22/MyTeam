import { beforeEach, describe, expect, it, vi } from "vitest";

// Each test gets a fresh module, so the in-memory choice from one test does not leak.
let SCHEDULE_LAYOUT_STORAGE_KEY: typeof import("./scheduleLayoutPreference").SCHEDULE_LAYOUT_STORAGE_KEY;
let readScheduleLayout: typeof import("./scheduleLayoutPreference").readScheduleLayout;
let saveScheduleLayout: typeof import("./scheduleLayoutPreference").saveScheduleLayout;

beforeEach(async () => {
  vi.resetModules();
  ({ SCHEDULE_LAYOUT_STORAGE_KEY, readScheduleLayout, saveScheduleLayout } = await import("./scheduleLayoutPreference"));
});

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };
}

describe("schedule layout preference", () => {
  it("defaults to the new layout", () => {
    expect(readScheduleLayout(memoryStorage())).toBe("new");
    expect(readScheduleLayout(null)).toBe("new");
  });

  it("remembers the saved layout", () => {
    const storage = memoryStorage();
    saveScheduleLayout("old", storage);
    expect(storage.getItem(SCHEDULE_LAYOUT_STORAGE_KEY)).toBe("old");
    expect(readScheduleLayout(storage)).toBe("old");
    saveScheduleLayout("new", storage);
    expect(readScheduleLayout(storage)).toBe("new");
  });

  it("falls back to the new layout when storage fails", () => {
    const broken = {
      getItem: () => { throw new Error("blocked"); },
      setItem: () => { throw new Error("blocked"); },
    };
    expect(readScheduleLayout(broken)).toBe("new");
    expect(() => saveScheduleLayout("old", broken)).not.toThrow();
  });

  it("keeps the chosen layout for the visit when storage fails", () => {
    const broken = {
      getItem: () => { throw new Error("blocked"); },
      setItem: () => { throw new Error("blocked"); },
    };
    saveScheduleLayout("old", broken);
    expect(readScheduleLayout(broken)).toBe("old");
    expect(readScheduleLayout(null)).toBe("old");
    saveScheduleLayout("new", broken);
    expect(readScheduleLayout(broken)).toBe("new");
  });

  it("prefers this visit's choice over a stale stored layout when a write fails", () => {
    const readOnly = {
      getItem: () => "old",
      setItem: () => { throw new Error("quota exceeded"); },
    };
    expect(readScheduleLayout(readOnly)).toBe("old");
    saveScheduleLayout("new", readOnly);
    expect(readScheduleLayout(readOnly)).toBe("new");
  });
});
