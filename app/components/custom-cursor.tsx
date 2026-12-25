"use client";

import { useEffect, useRef } from "react";
import { useTouchDevice } from "../lib/hooks/use-touch-device";
import { useMotionPaused } from "../lib/motion-pref";
import { useVmRoute } from "../lib/hooks/use-vm-route";

export function CustomCursor() {
  const ref = useRef<HTMLDivElement>(null);
  const isTouchDevice = useTouchDevice();
  // Follows the site's Pause motion toggle like the rest of the motion (owner's call).
  const paused = useMotionPaused();
  // An open window sits in the browser's top layer, above any z-index, so the cursor steps aside.
  const windowOpen = useVmRoute() !== null;
  const off = isTouchDevice || paused;

  useEffect(() => {
    const cursor = ref.current;
    if (off || !cursor) return;

    const controller = new AbortController();
    const { signal } = controller;

    const updatePosition = (event: PointerEvent) => {
      cursor.style.translate = `${event.clientX}px ${event.clientY}px`;
      // Servers have their own hover cue, and the diamond would cover their labels.
      const visible = !(event.target instanceof Element && event.target.closest(".server-link"));
      // Flush the jump made while hidden, so the cursor fades in where the pointer is instead of sliding there.
      if (visible && cursor.dataset.visible !== "true") void cursor.offsetWidth;
      cursor.dataset.visible = String(visible);
    };

    window.addEventListener("pointermove", updatePosition, { passive: true, signal });
    document.addEventListener("mouseleave", () => { cursor.dataset.visible = "false"; }, { signal });

    return () => controller.abort();
  }, [off]);

  // Don't render on touch devices or while motion is paused
  if (off) return null;

  return (
    <div ref={ref} className="cursor" data-visible="false" data-window={windowOpen} aria-hidden="true">
      {/* Hollow diamond cursor */}
      <div />
    </div>
  );
}
