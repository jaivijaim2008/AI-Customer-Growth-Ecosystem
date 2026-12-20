import type { Metadata } from "next";
import { Suspense } from "react";
import { InventoryView } from "@/components/views/InventoryView";

export const metadata: Metadata = {
  title: "Inventory Intelligence — Customer Growth Ecosystem",
  description:
    "Stock availability, inventory aging, distribution center performance, and demand coverage from synthetic e-commerce data.",
};

export default function InventoryPage() {
  return (
    <Suspense fallback={<div className="h-96 rounded-[22px] skeleton-glass" />}>
      <InventoryView />
    </Suspense>
  );
}
