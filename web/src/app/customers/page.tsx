import { Suspense } from "react";
import { CustomersView } from "@/components/views/CustomersView";

export default function CustomersPage() {
  return (
    <Suspense fallback={<div className="h-96 rounded-[22px] skeleton-glass" />}>
      <CustomersView />
    </Suspense>
  );
}
