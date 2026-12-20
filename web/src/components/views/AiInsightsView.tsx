"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Gauge,
  Search,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import aiCore from "@/data/slices/ai-core.json";
import {
  exportToCsv,
  formatCurrency,
  formatNumber,
  formatPercent,
} from "@/lib/format";
import {
  labelCountry,
  labelSource,
  visibleCountryOptions,
} from "@/lib/labels";
import {
  ActiveFilterChips,
  ChartTooltip,
  EmptyGlassState,
  FilterChipItem,
  FilterInfoButton,
  GlassChartCard,
  GlassDropdown,
  GlassKpiCard,
  GlassTable,
} from "@/components/LiquidGlass";
import { useDetail } from "@/components/DetailPopup";
import { useToast } from "@/components/Toast";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { DualRangeSlider } from "@/components/RangeSlider";
import { BusinessAssistant } from "@/components/BusinessAssistant";

const AI_MIN_EST = 55;
const AI_MAX_EST = 76;

const AiSecondaryCharts = dynamic(() => import("./AiSecondaryCharts"), {
  ssr: false,
  loading: () => (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <div className="h-[300px] rounded-[22px] skeleton-glass" />
        <div className="h-[300px] rounded-[22px] skeleton-glass" />
        <div className="h-[300px] rounded-[22px] skeleton-glass" />
      </div>
      <div className="h-[68px] rounded-[22px] skeleton-glass" />
    </div>
  ),
});

type AiSort = "expectedSales" | "prob" | "salesIfBuyer" | "daysSinceLastOrder";
const PAGE_SIZE = 10;

export function AiInsightsView() {
  const { openDetail } = useDetail();
  const { showToast } = useToast();
  const params = useSearchParams();
  const [countryFilter, setCountryFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [expectedRange, setExpectedRange] = useState<[number, number]>([AI_MIN_EST, AI_MAX_EST]);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 160);
  const [sortBy, setSortBy] = useState<AiSort>("expectedSales");
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);

  useEffect(() => {
    const q = params.get("q");
    if (q) setSearch(q);
  }, [params]);

  const countryOptions = useMemo(
    () => [
      { value: "all", label: "All countries" },
      ...visibleCountryOptions(aiCore.countries),
    ],
    []
  );

  const sourceOptions = useMemo(
    () => [
      { value: "all", label: "All channels" },
      ...aiCore.sources.map((s) => ({ value: s, label: labelSource(s) })),
    ],
    []
  );

  const aiAgg = useMemo(() => {
    const rows = aiCore.aiCube.filter((r) => {
      if (countryFilter !== "all" && r.country !== countryFilter) return false;
      if (sourceFilter !== "all" && r.source !== sourceFilter) return false;
      return true;
    });
    const customers = rows.reduce((s, r) => s + r.customers, 0);
    const actualBuyers = rows.reduce((s, r) => s + r.actualBuyers, 0);
    const sumProb = rows.reduce((s, r) => s + r.sumProb, 0);
    const sumExpected = rows.reduce((s, r) => s + r.sumExpected, 0);
    const sumActual = rows.reduce((s, r) => s + r.sumActual, 0);
    return {
      customers,
      actualBuyerPct: customers ? (100 * actualBuyers) / customers : 0,
      avgProbPct: customers ? (100 * sumProb) / customers : 0,
      avgExpected: customers ? sumExpected / customers : 0,
      sumExpected,
      sumActual,
    };
  }, [countryFilter, sourceFilter]);

  const filterScope = `${countryFilter === "all" ? "All countries" : labelCountry(countryFilter)} · ${sourceFilter === "all" ? "All channels" : labelSource(sourceFilter)}`;

  const filteredTop = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const list = aiCore.topPredicted.filter((r) => {
      if (countryFilter !== "all" && r.country !== countryFilter) return false;
      if (sourceFilter !== "all" && r.trafficSource !== sourceFilter) return false;
      if (r.expectedSales < expectedRange[0] || r.expectedSales > expectedRange[1]) return false;
      if (q) {
        return `${r.customerId} ${labelCountry(r.country)} ${labelSource(r.trafficSource)}`
          .toLowerCase()
          .includes(q);
      }
      return true;
    });
    list.sort((a, b) => (sortAsc ? a[sortBy] - b[sortBy] : b[sortBy] - a[sortBy]));
    return list;
  }, [countryFilter, sourceFilter, expectedRange, debouncedSearch, sortBy, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filteredTop.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filteredTop.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const chips: FilterChipItem[] = [];
  if (countryFilter !== "all") chips.push({ key: "country", label: labelCountry(countryFilter), onRemove: () => setCountryFilter("all") });
  if (sourceFilter !== "all") chips.push({ key: "source", label: labelSource(sourceFilter), onRemove: () => setSourceFilter("all") });
  if (expectedRange[0] > AI_MIN_EST || expectedRange[1] < AI_MAX_EST) {
    chips.push({
      key: "est",
      label: `$${expectedRange[0]}–$${expectedRange[1]}`,
      onRemove: () => setExpectedRange([AI_MIN_EST, AI_MAX_EST]),
    });
  }
  if (search.trim()) chips.push({ key: "q", label: `"${search.trim()}"`, onRemove: () => setSearch("") });

  const clearAll = () => {
    setCountryFilter("all");
    setSourceFilter("all");
    setExpectedRange([AI_MIN_EST, AI_MAX_EST]);
    setSearch("");
    setPage(1);
  };

  const toggleSort = (k: AiSort) => {
    if (sortBy === k) setSortAsc((v) => !v);
    else {
      setSortBy(k);
      setSortAsc(k === "daysSinceLastOrder");
    }
  };

  return (
    <div className="space-y-5">
      {/* Grounded Business Intelligence Assistant */}
      <BusinessAssistant />

      {/* Honest Reliability Banner */}
      <div className="pearl-surface flex items-center gap-3 rounded-2xl border border-[#E6B34D]/45 px-4 py-3 text-xs">
        <AlertTriangle className="h-4 w-4 shrink-0 text-[#C98E1F]" />
        <p className="text-[var(--text-secondary)]">
          <strong className="text-[var(--text-primary)]">These are early estimates, not guaranteed future sales.</strong>{" "}
          Helpful for sorting who is more likely to buy next year, but exact dollar spending predictions still have a high margin of error.
        </p>
      </div>

      {/* Filters */}
      <div className="liquid-glass rounded-[20px] p-3.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <GlassDropdown
              ariaLabel="Filter by country"
              value={countryFilter}
              onChange={(v) => { setCountryFilter(v); setPage(1); }}
              options={countryOptions}
            />
            <GlassDropdown
              ariaLabel="Where customers found us"
              value={sourceFilter}
              onChange={(v) => { setSourceFilter(v); setPage(1); }}
              options={sourceOptions}
            />
            <div className="liquid-glass-subtle rounded-xl px-3.5 py-2">
              <DualRangeSlider
                label="Est. 12-mo. spend"
                min={AI_MIN_EST}
                max={AI_MAX_EST}
                step={1}
                minSpan={1}
                value={expectedRange}
                onChange={(next) => {
                  setExpectedRange(next);
                  setPage(1);
                }}
                formatValue={(v) => `$${v}`}
                accent="amber"
                ariaLabelStart="Minimum estimated spending"
                ariaLabelEnd="Maximum estimated spending"
                className="min-w-[190px]"
              />
            </div>
            <FilterInfoButton
              title="AI Insights filters"
              accent="cyan"
              whatIsIt="Filters the 2025 customer summary KPIs and the ranked table below by country, discovery channel, and minimum estimated 12-month spend."
            />
          </div>
          <span className="text-[11px] text-[var(--text-muted)]">Tested on 2025 customer records</span>
        </div>
        <ActiveFilterChips chips={chips} onClearAll={clearAll} />
      </div>

      {/* KPIs */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <GlassKpiCard
          label="Ranking Reliability"
          value={aiCore.kpis.rocAuc * 100}
          format={(v) => `${v.toFixed(0)} / 100`}
          icon={Target}
          accent="cyan"
          meta="50 = random guessing"
          onExplain={() =>
            openDetail({
              title: "Ranking Reliability (ROC-AUC)",
              category: "Model accuracy metric",
              accent: "cyan",
              value: `${aiCore.kpis.rocAuc.toFixed(4)}`,
              valueSub: "on 2025 unseen customers (84,570)",
              whatIsIt: "Measures how reliably the model ranks a real future buyer higher than a non-buyer.",
              whatItMeans: "0.50 means random guessing; 1.00 means perfect ranking. At 0.6930, the model provides useful but modest ranking signal.",
              stats: [
                { label: "ROC-AUC (2025 test)", value: aiCore.kpis.rocAuc.toFixed(4), tone: "cyan" },
                { label: "Average Precision", value: aiCore.kpis.averagePrecision.toFixed(4), tone: "blue" },
                { label: "Brier Score (lower better)", value: aiCore.kpis.brier.toFixed(4), tone: "default" },
                { label: "Actual buyer share", value: formatPercent(aiCore.kpis.actualBuyerShare, 1), tone: "mint" },
              ],
              source: "reports/predictive_clv_model_metrics.csv",
              limitations: ["Moderate accuracy — do not treat a high rank as a certainty."],
            })
          }
        />
        <GlassKpiCard
          label="Avg. Chance to Buy Again"
          value={aiAgg.avgProbPct}
          format={(v) => formatPercent(v, 0)}
          icon={Sparkles}
          accent="violet"
          meta={`Actually bought: ${formatPercent(aiAgg.actualBuyerPct, 0)}`}
          onExplain={() =>
            openDetail({
              title: "Average Chance to Buy Again",
              category: "Prediction summary",
              accent: "violet",
              value: formatPercent(aiAgg.avgProbPct, 1),
              valueSub: `vs. ${formatPercent(aiAgg.actualBuyerPct, 1)} actually bought`,
              whatIsIt: "Average estimated probability of placing an order in the following 12 months.",
              filterScope,
              source: "reports/customer_clv_predictions_2025.csv",
            })
          }
        />
        <GlassKpiCard
          label="Estimated Customer Spending"
          value={aiAgg.avgExpected}
          format={(v) => formatCurrency(v)}
          icon={TrendingUp}
          accent="amber"
          badge={{ text: "Estimate", tone: "amber" }}
          meta={`${formatNumber(aiAgg.customers)} accounts checked`}
          onExplain={() =>
            openDetail({
              title: "Estimated Customer Spending (Next 12 Months)",
              category: "Experimental estimate",
              accent: "amber",
              value: formatCurrency(aiAgg.avgExpected),
              valueSub: "average per scored customer",
              whatIsIt: "Combines the estimated chance someone will buy with the estimated amount they might spend if they do.",
              formula: "Chance to buy × Estimated spend if they buy",
              stats: [
                { label: "Total estimated sales", value: formatCurrency(aiAgg.sumExpected), tone: "amber" },
                { label: "Total actual sales (2025)", value: formatCurrency(aiAgg.sumActual), tone: "mint" },
              ],
              filterScope,
              source: "reports/customer_clv_predictions_2025.csv",
              limitations: ["Experimental estimate, NOT proven lifetime value or profit."],
            })
          }
        />
        <GlassKpiCard
          label="Spending Prediction Error"
          value={aiCore.kpis.regressorWape}
          format={(v) => formatPercent(v, 0)}
          icon={Gauge}
          accent="coral"
          meta="Use for ranking, not budgets"
          badge={{ text: "High error", tone: "coral" }}
          onExplain={() =>
            openDetail({
              title: "Spending Prediction Error (WAPE)",
              category: "Model accuracy metric",
              accent: "coral",
              value: formatPercent(aiCore.kpis.regressorWape, 2),
              valueSub: `R² = ${aiCore.kpis.regressorR2.toFixed(4)}`,
              whatIsIt: "Shows how far off individual 12-month dollar estimates were compared to actual customer spending.",
              whatItMeans: "An error of 131.95% and R² of 0.03 mean individual dollar spend is very hard to predict — only slightly better than guessing the historical average (134.47% WAPE).",
              stats: [
                { label: "WAPE (2025 test)", value: formatPercent(aiCore.kpis.regressorWape, 2), tone: "coral" },
                { label: "Explained variance (R²)", value: aiCore.kpis.regressorR2.toFixed(4), tone: "default" },
                { label: "Total bias", value: formatPercent(aiCore.kpis.regressorBias, 2), tone: "amber" },
              ],
              whyImportant: "Disclosing weak dollar accuracy keeps teams from building budgets around noisy individual guesses.",
              source: "reports/predictive_clv_model_metrics.csv",
            })
          }
        />
      </section>

      {/* Distributions */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <GlassChartCard
          title="Which customers are more likely to purchase?"
          subtitle="Click a bar to see how many customers fall in that chance band"
        >
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={aiCore.probabilityHistogram}
                margin={{ top: 8, right: 10, left: 0, bottom: 4 }}
                onClick={(st) => {
                  const row = st?.activePayload?.[0]?.payload as { bin: string; customers: number } | undefined;
                  if (row) {
                    openDetail({
                      title: `Buy chance band: ${row.bin}`,
                      category: "Prediction distribution",
                      accent: "violet",
                      size: "compact",
                      value: `${formatNumber(row.customers)} customers`,
                      whatIsIt: `Scored 2025 test customers with an estimated chance to buy between ${row.bin}.`,
                      source: "reports/customer_clv_predictions_2025.csv",
                    });
                  }
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="bin" stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v) => formatNumber(v, true)} stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} width={46} />
                <Tooltip content={<ChartTooltip formatValue={(v) => `${formatNumber(Number(v))} customers`} />} />
                <Bar dataKey="customers" name="Customers" fill="#9272E8" radius={[6, 6, 0, 0]} animationDuration={200} className="cursor-pointer" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassChartCard>

        <GlassChartCard
          title="Estimated customer spending over 12 months"
          subtitle="Distribution of estimated future spending bands"
        >
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={aiCore.expectedHist} margin={{ top: 8, right: 10, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="bin" stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v) => formatNumber(v, true)} stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} width={46} />
                <Tooltip content={<ChartTooltip formatValue={(v) => `${formatNumber(Number(v))} customers`} />} />
                <Bar dataKey="customers" name="Customers" fill="#E6B34D" radius={[6, 6, 0, 0]} animationDuration={200} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassChartCard>
      </div>

      {/* Secondary heavy charts & optional evaluation table — lazy loaded on demand */}
      <AiSecondaryCharts />

      {/* Top Ranked Table */}
      <GlassChartCard
        title="Customers with higher estimated future spending"
        subtitle="Top 100 ranked accounts · click any row for breakdown"
        controls={
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                placeholder="Search country or account..."
                aria-label="Search predicted accounts by country or account ID"
                className="liquid-glass-subtle w-48 rounded-xl py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
            </label>
            <button
              type="button"
              onClick={() => {
                exportToCsv("estimated_customer_spending.csv", filteredTop, [
                  { key: "customerId", label: "Account Reference" },
                  { key: "country", label: "Country" },
                  { key: "trafficSource", label: "Discovery Channel" },
                  { key: "prob", label: "Estimated Chance to Buy" },
                  { key: "salesIfBuyer", label: "Est. Spend If They Buy (USD)" },
                  { key: "expectedSales", label: "Est. Next 12 Months Spending (USD)" },
                ]);
                showToast(`Exported ${filteredTop.length} rows to CSV`);
              }}
              className="glass-btn liquid-glass-subtle inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-[var(--text-primary)]"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>
        }
        footer={
          <div className="flex items-center justify-between">
            <span>
              {filteredTop.length === 0
                ? "0 matching accounts"
                : `${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(safePage * PAGE_SIZE, filteredTop.length)} of ${filteredTop.length}`}
            </span>
            <div className="inline-flex items-center gap-1.5">
              <button type="button" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} aria-label="Previous page" className="rounded-lg border border-white/48 bg-white/[0.16] p-1.5 disabled:opacity-35">
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="font-mono-tech px-1.5">{safePage}/{totalPages}</span>
              <button type="button" disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} aria-label="Next page" className="rounded-lg border border-white/48 bg-white/[0.16] p-1.5 disabled:opacity-35">
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        }
      >
        {pageRows.length === 0 ? (
          <EmptyGlassState message="No ranked accounts match these filters." onReset={clearAll} />
        ) : (
          <GlassTable>
            <thead className="bg-white/[0.16] text-[var(--text-secondary)]">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Account</th>
                <th className="px-4 py-2.5 font-semibold">Country</th>
                <th className="px-4 py-2.5 font-semibold">Where they found us</th>
                <th className="px-4 py-2.5 font-semibold text-right">
                  <button type="button" onClick={() => toggleSort("prob")} className="inline-flex items-center gap-1">Buy chance <ArrowUpDown className="h-3 w-3" /></button>
                </th>
                <th className="px-4 py-2.5 font-semibold text-right">
                  <button type="button" onClick={() => toggleSort("salesIfBuyer")} className="inline-flex items-center gap-1">If they buy <ArrowUpDown className="h-3 w-3" /></button>
                </th>
                <th className="px-4 py-2.5 font-semibold text-right">
                  <button type="button" onClick={() => toggleSort("expectedSales")} className="inline-flex items-center gap-1">Est. 12 mo. <ArrowUpDown className="h-3 w-3" /></button>
                </th>
                <th className="px-4 py-2.5 font-semibold text-right">
                  <button type="button" onClick={() => toggleSort("daysSinceLastOrder")} className="inline-flex items-center gap-1">Last order <ArrowUpDown className="h-3 w-3" /></button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--divider)]">
              {pageRows.map((r, idx) => (
                <tr
                  key={r.customerId}
                  onClick={() =>
                    openDetail({
                      title: `Account ID ${r.customerId}`,
                      category: "Experimental prediction",
                      accent: "amber",
                      value: formatCurrency(r.expectedSales),
                      valueSub: "estimated next 12 months spending",
                      whatIsIt: "Combined two-step estimate: chance of buying again multiplied by estimated order spending if they do buy.",
                      formula: `${formatPercent(r.prob * 100, 1)} × ${formatCurrency(r.salesIfBuyer)} = ${formatCurrency(r.expectedSales)}`,
                      stats: [
                        { label: "Buy chance", value: formatPercent(r.prob * 100, 1), tone: "cyan" },
                        { label: "Est. spend if buying", value: formatCurrency(r.salesIfBuyer), tone: "blue" },
                        { label: "Country", value: labelCountry(r.country), tone: "default" },
                        { label: "Where they found us", value: labelSource(r.trafficSource), tone: "default" },
                        { label: "Past orders", value: String(r.lifetimeOrders), tone: "default" },
                        { label: "Last purchase", value: `${r.daysSinceLastOrder.toFixed(0)} days ago`, tone: "default" },
                      ],
                      source: "reports/top_100_predicted_clv_customers.csv",
                      limitations: ["Directional ranking only — not guaranteed revenue or proven lifetime profit."],
                    })
                  }
                  className="cursor-pointer transition hover:bg-[var(--row-hover)]"
                >
                  <td className="px-4 py-2.5 font-medium text-[var(--text-primary)]">
                    Rank #{(safePage - 1) * PAGE_SIZE + idx + 1}
                    <span className="ml-1.5 font-mono-tech text-[10.5px] text-[var(--text-muted)]">(ID {r.customerId})</span>
                  </td>
                  <td className="px-4 py-2.5 text-[var(--text-secondary)]">{labelCountry(r.country)}</td>
                  <td className="px-4 py-2.5 text-[var(--text-secondary)]">{labelSource(r.trafficSource)}</td>
                  <td className="px-4 py-2.5 text-right font-mono-tech text-[#0D8FA6]">{formatPercent(r.prob * 100, 0)}</td>
                  <td className="px-4 py-2.5 text-right font-mono-tech text-[var(--text-secondary)]">{formatCurrency(r.salesIfBuyer)}</td>
                  <td className="px-4 py-2.5 text-right font-mono-tech font-semibold text-[#9C6E12]">{formatCurrency(r.expectedSales)}</td>
                  <td className="px-4 py-2.5 text-right font-mono-tech text-[var(--text-muted)]">{r.daysSinceLastOrder.toFixed(0)}d ago</td>
                </tr>
              ))}
            </tbody>
          </GlassTable>
        )}
      </GlassChartCard>

    </div>
  );
}
