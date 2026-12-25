/**
 * Checks if the current device has a coarse pointer (touch device)
 * Safe to call during SSR - returns true as fallback (hides touch-specific features)
 */
export const getIsTouchDevice = (): boolean => {
  if (typeof window === "undefined") return true;
  return window.matchMedia("(pointer: coarse)").matches;
};

/** A touch swipe picks the next (1) or previous (-1) item when it is mostly horizontal and at least 50px long; otherwise 0. */
export const swipeStep = (dx: number, dy: number): -1 | 0 | 1 =>
  Math.abs(dx) < 50 || Math.abs(dx) <= Math.abs(dy) ? 0 : dx < 0 ? 1 : -1;
