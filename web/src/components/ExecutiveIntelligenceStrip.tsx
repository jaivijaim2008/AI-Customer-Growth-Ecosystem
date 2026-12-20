"use client";

import React, { useMemo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, BookOpen, FileText, Minus } from "lucide-react";
import overviewSlice from "@/data/slices/overview.json";
import salesSlice from "@/data/slices/sales.json";
import inventorySlice from "@/data/slices/inventory.json";
import retentionSlice from "@/data/slices/retention.json";
import { computePeriodComparison } from "@/lib/periodComparison";
import { formatCurrency, formatNumber, formatPercent } from "@/lib/format";
import { GlassFilterPills } from "./LiquidGlass";
import { useGlobalFilters, type ComparisonMode } from "./GlobalFilterContext";
import { ExecutiveSummaryModal } from "./ExecutiveSummaryModal";
import { MethodologyModal } from "./MethodologyModal";

function DeltaBadge({ pct }: { pct: number | null }) {
  if (pct === null) {
    return (
      <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#64748B]">
        <Minus className="h-3 w-3" /> n/a
      </span>
    );
  }
  const positive = pct >= 0;
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-mono-tech text-[10.5px] font-semibold ${
        positive
          ? "bg-[#54B78A]/14 text-[#217450]"
          : "bg-[#ED8290]/14 text-[#B8374B]"
      }`}
    >
      {positive ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
      {positive ? "+" : ""}
      {pct.toFixed(1)}%
    </span>
  );
}

export function ExecutiveIntelligenceStrip() {
  const { comparison, setComparison, department, category } = useGlobalFilters();
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [methodOpen, setMethodOpen] = useState(false);

  const comp = useMemo(() => computePeriodComparison(comparison), [comparison]);
  const scopeLabel = `${department === "all" ? "All departments" : department} · ${category === "all" ? "All categories" : category}`;

  return (
    <section
      aria-label="Executive Intelligence"
      className="pearl-surface rounded-[22px] p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#4F83F1]" />
            <h2 className="text-[16px] font-semibold tracking-tight text-[var(--text-primary)]">
              Executive Intelligence
            </h2>
          </div>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Cross-module snapshot across sales, customers, retention, forecast, and inventory (synthetic dataset).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <GlassFilterPills
            layoutId="exec-comp"
            ariaLabel="Comparison period"
            value={comparison}
            onChange={(v) => setComparison(v as ComparisonMode)}
            options={[
              { value: "mom", label: "MoM" },
              { value: "qoq", label: "QoQ" },
              { value: "yoy", label: "YoY" },
            ]}
          />
          <button
            type="button"
            onClick={() => setMethodOpen(true)}
            className="glass-btn inline-flex items-center gap-1.5 rounded-xl border border-[#20232B]/12 bg-white/70 px-3 py-1.5 text-xs font-semibold text-[#20232B] hover:bg-white"
          >
            <BookOpen className="h-3.5 w-3.5 text-[#4F83F1]" />
            Data &amp; Methodology
          </button>
          <button
            type="button"
            onClick={() => setSummaryOpen(true)}
            className="glass-btn inline-flex items-center gap-1.5 rounded-xl bg-[#1F232C] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#313745]"
          >
            <FileText className="h-3.5 w-3.5" />
            Generate Executive Summary
          </button>
        </div>
      </div>

      {/* Period Comparison Row */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="rounded-2xl border border-[#20232B]/[0.07] bg-white/62 px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[#596273]">
              Gross Sales ({comp.currentLabel})
            </span>
            <DeltaBadge pct={comp.grossPct} />
          </div>
          <p className="mt-1 font-mono-tech text-[19px] font-semibold text-[#20232B]">
            {formatCurrency(comp.currentGross)}
          </p>
          <p className="mt-0.5 text-[10.5px] text-[#64748B]">
            vs {formatCurrency(comp.previousGross)} ({comp.previousLabel})
          </p>
        </div>

        <div className="rounded-2xl border border-[#20232B]/[0.07] bg-white/62 px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[#596273]">
              Net Revenue ({comp.currentLabel})
            </span>
            <DeltaBadge pct={comp.netPct} />
          </div>
          <p className="mt-1 font-mono-tech text-[19px] font-semibold text-[#1C8C77]">
            {formatCurrency(comp.currentNet)}
          </p>
          <p className="mt-0.5 text-[10.5px] text-[#64748B]">
            vs {formatCurrency(comp.previousNet)} ({comp.previousLabel})
          </p>
        </div>

        <div className="rounded-2xl border border-[#20232B]/[0.07] bg-white/62 px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[#596273]">
              Completed Orders ({comp.currentLabel})
            </span>
            <DeltaBadge pct={comp.ordersPct} />
          </div>
          <p className="mt-1 font-mono-tech text-[19px] font-semibold text-[#2B5ED7]">
            {formatNumber(comp.currentOrders)}
          </p>
          <p className="mt-0.5 text-[10.5px] text-[#64748B]">
            vs {formatNumber(comp.previousOrders)} ({comp.previousLabel})
          </p>
        </div>
      </div>

      {/* Compact Cross-Module Snapshot Pills */}
      <div className="flex flex-wrap items-center gap-2 border-t border-[var(--divider)] pt-3 text-[11px] text-[#4B5563]">
        <span className="rounded-full border border-[#20232B]/10 bg-white/65 px-3 py-1">
          Forecast (Jan–Jun 2027):{" "}
          <strong className="font-mono-tech text-[#9C6E12]">
            {formatCurrency(salesSlice.forecastKpis.nextSixTotal, true)}
          </strong>
        </span>
        <span className="rounded-full border border-[#20232B]/10 bg-white/65 px-3 py-1">
          Available Stock:{" "}
          <strong className="font-mono-tech text-[#0D8FA6]">
            {formatNumber(inventorySlice.kpis.availableUnits, true)} units
          </strong>{" "}
          ({formatCurrency(inventorySlice.kpis.costValue, true)} cost)
        </span>
        <span className="rounded-full border border-[#20232B]/10 bg-white/65 px-3 py-1">
          Repeat Rate:{" "}
          <strong className="font-mono-tech text-[#217450]">
            {formatPercent(retentionSlice.retentionComplete.repeatPurchaseRatePct, 2)}
          </strong>
        </span>
        <span className="rounded-full border border-[#20232B]/10 bg-white/65 px-3 py-1">
          Avg. Historical Spend:{" "}
          <strong className="font-mono-tech text-[#6A44C9]">
            {formatCurrency(
              overviewSlice.kpis.totalHistoricalValue / overviewSlice.kpis.qualifyingBuyers
            )}
          </strong>
        </span>
        <span className="ml-auto text-[10.5px] text-[#64748B]">
          {comp.note}
        </span>
      </div>

      <ExecutiveSummaryModal
        open={summaryOpen}
        onClose={() => setSummaryOpen(false)}
        scopeLabel={scopeLabel}
      />
      <MethodologyModal open={methodOpen} onClose={() => setMethodOpen(false)} />
    </section>
  );
}
