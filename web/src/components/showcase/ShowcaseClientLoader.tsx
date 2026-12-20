"use client";

import dynamic from "next/dynamic";

const ProductShowcase3D = dynamic(
  () => import("./ProductShowcase3D").then((m) => m.ProductShowcase3D),
  {
    ssr: false,
    loading: () => (
      <div className="flex min-h-screen w-full flex-col items-center justify-center bg-[#F3F4F7] text-center">
        <span className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#6B7280]">
          THE COLLECTION
        </span>
        <h2 className="mt-3 text-2xl font-semibold tracking-tight text-[#1F232C]">
          Initializing 3D Studio
        </h2>
      </div>
    ),
  }
);

export function ShowcaseClientLoader() {
  return <ProductShowcase3D />;
}
