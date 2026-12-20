"use client";

import { useEffect, useRef } from "react";

/**
 * Ultra-thin scroll progress hairline along the top edge.
 * - Uses one passive scroll listener + requestAnimationFrame.
 * - Updates transform: scaleX(...) directly on DOM -> ZERO React re-renders.
 * - Hidden when page is at scrollTop 0 or doesn't overflow.
 */
export function ScrollProgress() {
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches) return;

    let rafId: number | null = null;

    const update = () => {
      rafId = null;
      const el = barRef.current;
      if (!el) return;
      const maxScroll =
        document.documentElement.scrollHeight - window.innerHeight;
      if (maxScroll <= 40 || window.scrollY <= 8) {
        el.style.transform = "scaleX(0)";
        el.setAttribute("data-active", "false");
        return;
      }
      const p = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      el.style.transform = `scaleX(${p.toFixed(4)})`;
      el.setAttribute("data-active", "true");
    };

    const onScroll = () => {
      if (rafId === null) rafId = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return <div ref={barRef} className="scroll-progress-bar" aria-hidden="true" />;
}
