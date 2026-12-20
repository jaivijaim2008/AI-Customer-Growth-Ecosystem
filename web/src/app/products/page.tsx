import { Suspense } from "react";
import { ProductsView } from "@/components/views/ProductsView";

export default function ProductsPage() {
  return (
    <Suspense fallback={<div className="h-96 rounded-[22px] skeleton-glass" />}>
      <ProductsView />
    </Suspense>
  );
}
