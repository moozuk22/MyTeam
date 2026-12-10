/**
 * Safari before version 16 has no container units. A width that uses both `100cqh` and `var()`
 * then computes to `auto`, and the empty canvas gets no width. Give konva.css the measured
 * height of the pitch frame in those browsers.
 */
export function observePitchFrame(frame: HTMLElement | null) {
  if (!frame || CSS.supports("width", "1cqh")) return;
  const observer = new ResizeObserver(([entry]) =>
    frame.style.setProperty("--ke-frame-height", `${entry.contentRect.height}px`),
  );
  observer.observe(frame);
  return () => observer.disconnect();
}
