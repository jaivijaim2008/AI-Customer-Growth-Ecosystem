"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, RotateCcw } from "lucide-react";
import { SHOWCASE_PRODUCTS } from "@/lib/showcaseData";

export function CollectionEnding({ onReplay }: { onReplay: () => void }) {
  return (
    <section
      id="collection-finale"
      data-chapter-index={6}
      aria-label="Complete collection"
      className="relative flex min-h-[115vh] w-full flex-col items-center justify-end px-6 pb-16 pt-28 text-center sm:px-10 sm:pb-20"
    >
      <div className="w-full max-w-3xl rounded-[30px] border border-white/85 bg-white/62 px-6 py-8 shadow-[0_24px_70px_rgba(40,52,78,0.1)] backdrop-blur-2xl sm:px-10 sm:py-10">
        <span className="text-[11px] font-semibold uppercase tracking-[0.26em] text-[#5C6472]">
          THE COMPLETE COLLECTION
        </span>

        <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-[#1C2029] sm:text-4xl lg:text-[44px]">
          FIVE OBJECTS. ONE EXPERIENCE.
        </h2>

        <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-[#4B5563] sm:text-[15.5px]">
          Explore the collection, then discover the intelligence behind the
          business.
        </p>

        {/* All five product names */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          {SHOWCASE_PRODUCTS.map((p) => (
            <span
              key={p.id}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#1F232C]/10 bg-white/75 px-3 py-1 text-[11px] font-medium text-[#303744]"
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: p.accent }}
              />
              {p.name}
            </span>
          ))}
        </div>

        {/* Primary CTA to existing analytics dashboard — NO auto-redirect */}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
          <Link
            href="/"
            prefetch
            className="inline-flex items-center gap-2.5 rounded-full bg-[#1C2029] px-7 py-3.5 text-sm font-semibold tracking-wide text-white shadow-[0_14px_30px_-10px_rgba(28,32,41,0.55)] transition duration-150 hover:-translate-y-0.5 hover:bg-[#2A303E] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4F83F1]"
          >
            EXPLORE DASHBOARD
            <ArrowRight className="h-4 w-4" />
          </Link>

          <button
            type="button"
            onClick={onReplay}
            className="inline-flex items-center gap-2 rounded-full border border-[#1F232C]/15 bg-white/80 px-5 py-3.5 text-xs font-semibold text-[#303744] transition duration-150 hover:bg-white active:scale-[0.98]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Replay Experience
          </button>
        </div>
      </div>
    </section>
  );
}
