"use client";

import { useEffect } from "react";

/**
 * Lightweight 2D pointer-following Liquid Glass reflection.
 * - Uses ONE delegated passive pointermove listener + requestAnimationFrame.
 * - Writes CSS vars (--mx, --my) directly on hovered .liquid-glass / .glass-btn
 *   elements -> ZERO React re-renders.
 * - Automatically disabled on touch pointers and prefers-reduced-motion: reduce.
 */
export function PointerSheen() {
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches) return;

    let rafId: number | null = null;
    let activeCard: HTMLElement | null = null;
    let activeBtn: HTMLElement | null = null;
    let pendingEvent: PointerEvent | null = null;

    const clearEl = (el: HTMLElement | null) => {
      if (el) el.removeAttribute("data-sheen");
    };

    const setCoords = (el: HTMLElement, clientX: number, clientY: number) => {
      const rect = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${(clientX - rect.left).toFixed(1)}px`);
      el.style.setProperty("--my", `${(clientY - rect.top).toFixed(1)}px`);
      el.setAttribute("data-sheen", "on");
    };

    const flush = () => {
      rafId = null;
      const e = pendingEvent;
      if (!e) return;
      pendingEvent = null;

      const target = e.target as HTMLElement | null;
      const nextCard = target?.closest?.(".liquid-glass, .liquid-glass-chrome, .pearl-surface") as HTMLElement | null;
      const nextBtn = target?.closest?.(".glass-btn") as HTMLElement | null;

      if (activeCard && activeCard !== nextCard) {
        clearEl(activeCard);
      }
      if (activeBtn && activeBtn !== nextBtn) {
        clearEl(activeBtn);
      }

      if (nextCard) {
        setCoords(nextCard, e.clientX, e.clientY);
      }
      if (nextBtn) {
        setCoords(nextBtn, e.clientX, e.clientY);
      }

      activeCard = nextCard;
      activeBtn = nextBtn;
    };

    const onMove = (e: PointerEvent) => {
      // Mouse hover only; skip while dragging (e.g. range sliders) or under reduced motion
      if (e.pointerType !== "mouse" || e.buttons !== 0 || mq.matches) return;
      pendingEvent = e;
      if (rafId === null) {
        rafId = window.requestAnimationFrame(flush);
      }
    };

    const onLeave = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      pendingEvent = null;
      clearEl(activeCard);
      clearEl(activeBtn);
      activeCard = null;
      activeBtn = null;
    };

    const onMotionChange = (ev: MediaQueryListEvent) => {
      if (ev.matches) onLeave();
    };

    document.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", onLeave, { passive: true });
    mq.addEventListener("change", onMotionChange);

    return () => {
      onLeave();
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
      mq.removeEventListener("change", onMotionChange);
    };
  }, []);

  return null;
}
