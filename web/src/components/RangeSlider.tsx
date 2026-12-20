"use client";

import React, { useCallback, useRef, useState } from "react";

export type SliderAccent = "blue" | "violet" | "cyan" | "teal" | "amber";

const ACCENT_GRAD: Record<SliderAccent, string> = {
  blue: "linear-gradient(90deg, #4F83F1 0%, #20BDD6 100%)",
  violet: "linear-gradient(90deg, #9272E8 0%, #4F83F1 100%)",
  cyan: "linear-gradient(90deg, #20BDD6 0%, #35B9A1 100%)",
  teal: "linear-gradient(90deg, #35B9A1 0%, #54B78A 100%)",
  amber: "linear-gradient(90deg, #E6B34D 0%, #4F83F1 100%)",
};

const ACCENT_RING: Record<SliderAccent, string> = {
  blue: "rgba(79,131,241,0.45)",
  violet: "rgba(146,114,232,0.45)",
  cyan: "rgba(32,189,214,0.45)",
  teal: "rgba(53,185,161,0.45)",
  amber: "rgba(230,179,77,0.52)",
};

export interface DualRangeSliderProps {
  label: string;
  min: number;
  max: number;
  step?: number;
  minSpan?: number;
  value: [number, number];
  onChange: (next: [number, number]) => void;
  onCommit?: (next: [number, number]) => void;
  formatValue?: (v: number) => string;
  accent?: SliderAccent;
  ariaLabelStart?: string;
  ariaLabelEnd?: string;
  className?: string;
}

/**
 * Accessible dual-handle click-and-drag range slider.
 * - Uses Pointer Events + setPointerCapture for smooth mouse, trackpad, and touch dragging.
 * - Full keyboard navigation (Arrow keys, PageUp/PageDown, Home/End).
 * - Zero heavy animation libs; CSS transforms & percentage track keep dragging fluid.
 */
export function DualRangeSlider({
  label,
  min,
  max,
  step = 1,
  minSpan = 0,
  value,
  onChange,
  onCommit,
  formatValue = (v) => String(v),
  accent = "blue",
  ariaLabelStart,
  ariaLabelEnd,
  className = "",
}: DualRangeSliderProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState<null | 0 | 1>(null);
  const latestRef = useRef<[number, number]>(value);
  latestRef.current = value;

  const span = Math.max(1e-6, max - min);
  const clamp = useCallback(
    (raw: number) => {
      const snapped = Math.round((raw - min) / step) * step + min;
      return Math.min(max, Math.max(min, Number(snapped.toFixed(6))));
    },
    [min, max, step]
  );

  const posToValue = useCallback(
    (clientX: number) => {
      const rect = trackRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return min;
      const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      return clamp(min + ratio * span);
    },
    [min, span, clamp]
  );

  const updateHandle = useCallback(
    (idx: 0 | 1, rawVal: number, commit = false) => {
      const [lo, hi] = latestRef.current;
      let next: [number, number];
      if (idx === 0) {
        next = [Math.min(clamp(rawVal), hi - minSpan), hi];
      } else {
        next = [lo, Math.max(clamp(rawVal), lo + minSpan)];
      }
      if (next[0] !== lo || next[1] !== hi) {
        latestRef.current = next;
        onChange(next);
      }
      if (commit && onCommit) onCommit(latestRef.current);
    },
    [clamp, minSpan, onChange, onCommit]
  );

  const onTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const clicked = posToValue(e.clientX);
    const [lo, hi] = latestRef.current;
    const distLo = Math.abs(clicked - lo);
    const distHi = Math.abs(clicked - hi);
    const idx: 0 | 1 = distLo <= distHi ? 0 : 1;
    setDragging(idx);
    e.currentTarget.setPointerCapture(e.pointerId);
    updateHandle(idx, clicked, false);
  };

  const onTrackPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragging === null) return;
    updateHandle(dragging, posToValue(e.clientX), false);
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragging === null) return;
    setDragging(null);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (onCommit) onCommit(latestRef.current);
  };

  const onHandleKeyDown = (idx: 0 | 1, e: React.KeyboardEvent<HTMLButtonElement>) => {
    const big = step * 5;
    const cur = value[idx];
    let next: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") next = cur + step;
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") next = cur - step;
    else if (e.key === "PageUp") next = cur + big;
    else if (e.key === "PageDown") next = cur - big;
    else if (e.key === "Home") next = idx === 0 ? min : value[0] + minSpan;
    else if (e.key === "End") next = idx === 1 ? max : value[1] - minSpan;
    if (next !== null) {
      e.preventDefault();
      updateHandle(idx, next, true);
    }
  };

  const startPct = ((value[0] - min) / span) * 100;
  const endPct = ((value[1] - min) / span) * 100;

  return (
    <div className={`w-full min-w-0 select-none sm:w-auto sm:min-w-[210px] ${className}`}>
      <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px]">
        <span className="font-medium text-[var(--text-secondary)]">{label}</span>
        <span className="font-mono-tech font-semibold text-[var(--text-primary)] whitespace-nowrap">
          {formatValue(value[0])} – {formatValue(value[1])}
        </span>
      </div>

      <div
        ref={trackRef}
        onPointerDown={onTrackPointerDown}
        onPointerMove={onTrackPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        className="relative flex h-9 cursor-pointer items-center touch-none sm:h-6"
      >
        {/* Rail */}
        <div className="h-1.5 w-full rounded-full bg-[#20232B]/12 shadow-[inset_0_1px_2px_rgba(32,35,43,0.12)]" />

        {/* Active track */}
        <div
          className="pointer-events-none absolute h-1.5 rounded-full"
          style={{
            left: `${startPct}%`,
            width: `${Math.max(0, endPct - startPct)}%`,
            background: ACCENT_GRAD[accent],
            boxShadow: `0 1px 6px ${ACCENT_RING[accent]}`,
            transition: dragging !== null ? "none" : "left 140ms ease, width 140ms ease",
          }}
        />

        {/* Start handle */}
        <button
          type="button"
          role="slider"
          aria-label={ariaLabelStart ?? `${label} minimum`}
          aria-valuemin={min}
          aria-valuemax={value[1] - minSpan}
          aria-valuenow={value[0]}
          aria-valuetext={formatValue(value[0])}
          onKeyDown={(e) => onHandleKeyDown(0, e)}
          style={{
            left: `${startPct}%`,
            transform: `translate(-50%, -50%) scale(${dragging === 0 ? 1.18 : 1})`,
            boxShadow:
              dragging === 0
                ? `0 0 0 5px ${ACCENT_RING[accent]}, 0 2px 8px rgba(32,35,43,0.22)`
                : "0 2px 6px rgba(32,35,43,0.2), inset 0 1px 0 rgba(255,255,255,0.95)",
            transition: dragging === 0 ? "transform 90ms ease" : "left 140ms ease, transform 120ms ease",
          }}
          className="absolute top-1/2 z-10 h-5 w-5 rounded-full border border-white bg-white/95 hover:scale-110 focus-visible:outline-2 focus-visible:outline-[#4F83F1] focus-visible:outline-offset-2 sm:h-4 sm:w-4"
        />

        {/* End handle */}
        <button
          type="button"
          role="slider"
          aria-label={ariaLabelEnd ?? `${label} maximum`}
          aria-valuemin={value[0] + minSpan}
          aria-valuemax={max}
          aria-valuenow={value[1]}
          aria-valuetext={formatValue(value[1])}
          onKeyDown={(e) => onHandleKeyDown(1, e)}
          style={{
            left: `${endPct}%`,
            transform: `translate(-50%, -50%) scale(${dragging === 1 ? 1.18 : 1})`,
            boxShadow:
              dragging === 1
                ? `0 0 0 5px ${ACCENT_RING[accent]}, 0 2px 8px rgba(32,35,43,0.22)`
                : "0 2px 6px rgba(32,35,43,0.2), inset 0 1px 0 rgba(255,255,255,0.95)",
            transition: dragging === 1 ? "transform 90ms ease" : "left 140ms ease, transform 120ms ease",
          }}
          className="absolute top-1/2 z-20 h-5 w-5 rounded-full border border-white bg-white/95 hover:scale-110 focus-visible:outline-2 focus-visible:outline-[#4F83F1] focus-visible:outline-offset-2 sm:h-4 sm:w-4"
        />
      </div>
    </div>
  );
}
