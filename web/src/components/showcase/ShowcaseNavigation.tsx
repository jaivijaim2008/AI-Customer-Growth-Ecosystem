"use client";

import React from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { SHOWCASE_PRODUCTS } from "@/lib/showcaseData";

export function ShowcaseNavigation({
  activeChapter,
  onSelectChapter,
}: {
  activeChapter: number; // 0 = hero, 1..5 = products, 6 = finale
  onSelectChapter: (idx: number) => void;
}) {
  return (
    <header className="fixed left-0 right-0 top-0 z-40 flex items-center justify-between gap-2 px-3.5 py-3 sm:px-8 sm:py-5 pointer-events-none">
      {/* Left Brand Mark */}
      <button
        type="button"
        onClick={() => onSelectChapter(0)}
        className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-white/75 bg-white/50 px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#1F232C] shadow-[0_8px_24px_rgba(40,50,70,0.06)] backdrop-blur-xl transition hover:bg-white/75 sm:gap-2.5 sm:px-4 sm:text-[11px] sm:tracking-[0.2em]"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-[#1F232C]" />
        THE COLLECTION
      </button>

      {/* Center Chapter Dots (desktop/tablet) */}
      <nav
        aria-label="Showcase chapters"
        className="pointer-events-auto hidden md:flex items-center gap-1.5 rounded-full border border-white/75 bg-white/48 px-3 py-2 shadow-[0_8px_24px_rgba(40,50,70,0.06)] backdrop-blur-xl"
      >
        {SHOWCASE_PRODUCTS.map((product, i) => {
          const chapterNum = i + 1;
          const active = activeChapter === chapterNum;
          return (
            <button
              key={product.id}
              type="button"
              onClick={() => onSelectChapter(chapterNum)}
              aria-label={`Jump to ${product.name}`}
              title={product.name}
              className={`group flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-semibold transition-all duration-200 ${
                active
                  ? "bg-[#1F232C] text-white"
                  : "text-[#5C6472] hover:bg-white/65 hover:text-[#1F232C]"
              }`}
            >
              <span className="font-mono-tech">{product.indexLabel}</span>
              {active && (
                <span className="hidden lg:inline whitespace-nowrap pr-0.5 tracking-wide">
                  {product.id.charAt(0).toUpperCase() + product.id.slice(1)}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Right Direct Dashboard Link */}
      <Link
        href="/"
        prefetch
        className="pointer-events-auto inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/75 bg-white/55 px-3.5 py-2 text-xs font-semibold text-[#1F232C] shadow-[0_8px_24px_rgba(40,50,70,0.06)] backdrop-blur-xl transition hover:bg-white/85 sm:px-4"
      >
        Dashboard
        <ArrowUpRight className="h-3.5 w-3.5 text-[#5C6472]" />
      </Link>
    </header>
  );
}
