import { Suspense } from "react";
import { AiInsightsView } from "@/components/views/AiInsightsView";

export default function AiInsightsPage() {
  return (
    <Suspense fallback={<div className="h-96 rounded-[22px] skeleton-glass" />}>
      <AiInsightsView />
    </Suspense>
  );
}
