"use client";

import React, { useState } from "react";
import { ChevronDown, Sparkles } from "lucide-react";
import type { ShowcaseProduct } from "@/lib/showcaseData";

export function ProductChapter({
  product,
  index,
}: {
  product: ShowcaseProduct;
  index: number;
}) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const alignRight = product.chapterSide === "left";

  return (
    <section
      id={`chapter-${product.id}`}
      data-chapter-index={index + 1}
      aria-label={product.name}
      className="relative flex min-h-screen w-full items-end px-5 pb-14 pt-24 sm:px-10 md:items-center md:pb-0 md:pt-0 lg:px-14"
    >
      {/* Subtle floating callout labels positioned near the 3D model side on desktop */}
      <div
        aria-hidden="true"
        className={`pointer-events-none hidden lg:block absolute inset-y-0 w-1/2 ${
          alignRight ? "left-0" : "right-0"
        }`}
      >
        {product.callouts.map((c) => (
          <div
            key={c.label}
            style={{
              top: c.top,
              [alignRight ? "left" : "right"]: c.sideOffset,
            }}
            className="absolute flex items-center gap-2 rounded-full border border-white/80 bg-white/62 px-3 py-1.5 text-[11px] font-medium text-[#2A303E] shadow-[0_6px_18px_rgba(35,45,68,0.08)] backdrop-blur-md"
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: product.accent }}
            />
            {c.label}
          </div>
        ))}
      </div>

      <div
        className={`mx-auto flex w-full max-w-6xl ${
          alignRight ? "md:justify-end" : "md:justify-start"
        }`}
      >
        <div className="w-full max-w-[440px] rounded-[26px] border border-white/82 bg-white/68 p-6 shadow-[0_18px_48px_rgba(35,45,68,0.08)] backdrop-blur-xl sm:p-7">
          <div className="flex items-center gap-2.5">
            <span
              className="h-[2px] w-6 rounded-full"
              style={{ backgroundColor: product.accent }}
            />
            <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.22em] text-[#5C6472]">
              {product.eyebrow}
            </span>
          </div>

          <h2 className="mt-3 text-2xl font-semibold leading-[1.08] tracking-[-0.025em] text-[#1C2029] sm:text-3xl lg:text-[36px]">
            {product.name}
          </h2>

          <p
            className="mt-1.5 text-[13.5px] font-medium"
            style={{ color: product.accent }}
          >
            {product.tagline}
          </p>

          <p className="mt-3.5 text-[14px] leading-[1.6] text-[#3F4756]">
            {product.description}
          </p>

          {/* Design Highlights */}
          <div className="mt-4 space-y-1.5 border-t border-[#1C2029]/8 pt-4">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-[#64748B]">
              Design highlights
            </p>
            <ul className="space-y-1.5 text-[13px] text-[#303744]">
              {product.highlights.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <span
                    className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: product.accent }}
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Interactive Explore Details toggle */}
          <div className="mt-4 border-t border-[#1C2029]/8 pt-3.5">
            <button
              type="button"
              onClick={() => setDetailsOpen((v) => !v)}
              aria-expanded={detailsOpen}
              className="flex w-full items-center justify-between rounded-xl px-2 py-1.5 text-left text-xs font-semibold text-[#1C2029] transition hover:bg-white/60"
            >
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" style={{ color: product.accent }} />
                Explore Details
              </span>
              <ChevronDown
                className={`h-4 w-4 text-[#5C6472] transition-transform duration-200 ${
                  detailsOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {detailsOpen && (
              <div className="mt-2.5 space-y-2.5 rounded-2xl border border-white/85 bg-white/75 p-3.5 text-xs text-[#3F4756]">
                <div>
                  <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Visible areas to inspect
                  </span>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {product.details.map((d) => (
                      <span
                        key={d}
                        className="rounded-full border border-[#1C2029]/10 bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#303744]"
                      >
                        {d}
                      </span>
                    ))}
                  </div>
                </div>
                <p className="border-t border-[#1C2029]/8 pt-2 leading-relaxed">
                  <strong className="font-semibold text-[#1C2029]">
                    Style direction:{" "}
                  </strong>
                  {product.styleDirection}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
