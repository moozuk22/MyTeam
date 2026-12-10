import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { observePitchFrame } from "./pitchFrame";

afterEach(() => vi.unstubAllGlobals());

function setup(containerUnits: boolean) {
  const observer = { observe: vi.fn(), disconnect: vi.fn() };
  let resize: (entries: { contentRect: { height: number } }[]) => void = () => {};
  vi.stubGlobal("CSS", { supports: () => containerUnits });
  vi.stubGlobal("ResizeObserver", class {
    observe = observer.observe;
    disconnect = observer.disconnect;
    constructor(callback: typeof resize) { resize = callback; }
  });
  const setProperty = vi.fn();
  const frame = { style: { setProperty } } as unknown as HTMLElement;
  return { frame, observer, setProperty, resize: (height: number) => resize([{ contentRect: { height } }]) };
}

it("gives the measured frame height to browsers without container units", () => {
  const { frame, observer, setProperty, resize } = setup(false);
  const cleanup = observePitchFrame(frame);
  expect(observer.observe).toHaveBeenCalledWith(frame);
  resize(571);
  expect(setProperty).toHaveBeenLastCalledWith("--ke-frame-height", "571px");
  cleanup?.();
  expect(observer.disconnect).toHaveBeenCalledOnce();
});

it("leaves the size to CSS when the browser has container units", () => {
  const { frame, observer } = setup(true);
  expect(observePitchFrame(frame)).toBeUndefined();
  expect(observer.observe).not.toHaveBeenCalled();
});

it("uses container units in konva.css only as the fallback of the measured height", () => {
  const css = readFileSync(new URL("./konva.css", import.meta.url), "utf8");
  expect(css).toContain("var(--ke-frame-height, 100cqh)");
  expect(css.replaceAll("var(--ke-frame-height, 100cqh)", "")).not.toMatch(/\dcq(w|h|i|b|min|max)\b/);
});
