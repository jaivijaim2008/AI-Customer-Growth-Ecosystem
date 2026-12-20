"use client";

import React, { useEffect, useState } from "react";
import { useProgress } from "@react-three/drei";

/**
 * Non-blocking pearl-white frosted loading overlay.
 * Fades out as soon as the hero model (jacket.glb) is ready OR after a short
 * safeguard timeout so the showcase can never remain stuck on a loading screen.
 */
export function ShowcaseLoader({ heroReady = false }: { heroReady?: boolean }) {
  const { progress, loaded, total } = useProgress();
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => setTimedOut(true), 8000);
    return () => window.clearTimeout(id);
  }, []);

  const clamped = Math.min(100, Math.round(progress));
  const done = heroReady || timedOut;

  return (
    <div
      aria-hidden={done}
      aria-live="polite"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#F3F4F7] transition-opacity duration-500 ${
        done ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      <div className="relative flex w-full max-w-sm flex-col items-center px-8 text-center">
        <span className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#6B7280]">
          THE COLLECTION
        </span>
        <h2 className="mt-3 text-2xl font-semibold tracking-tight text-[#1F232C]">
          Preparing Studio
        </h2>
        <p className="mt-1.5 text-xs text-[#6B7280]">
          Loading optimized 3D models &amp; textures
          {total > 0 ? ` (${Math.min(loaded, total)}/${total})` : ""}
        </p>

        <div className="mt-7 h-[3px] w-full overflow-hidden rounded-full bg-[#1F232C]/10">
          <div
            className="h-full rounded-full bg-[#1F232C] transition-[width] duration-200 ease-out"
            style={{ width: `${Math.max(8, clamped)}%` }}
          />
        </div>

        <span className="font-mono-tech mt-3 text-[11px] font-medium text-[#5C6472]">
          {clamped}%
        </span>
      </div>
    </div>
  );
}
