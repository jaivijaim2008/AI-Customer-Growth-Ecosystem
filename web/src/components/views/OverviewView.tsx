"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowUpRight,
  ChevronDown,
  DollarSign,
  Repeat,
  ShoppingBag,
  Users,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import overviewSlice from "@/data/slices/overview.json";
import {
  formatCurrency,
  formatMonthShort,
  formatNumber,
  formatPercent,
} from "@/lib/format";
import { GROUP_DESC, labelGroup, labelOrderStatus } from "@/lib/labels";
import {
  ChartTooltip,
  FilterInfoButton,
  GlassBadge,
  GlassChartCard,
  GlassFilterPills,
  GlassKpiCard,
} from "@/components/LiquidGlass";
import { useDetail } from "@/components/DetailPopup";
import { ExecutiveIntelligenceStrip } from "@/components/ExecutiveIntelligenceStrip";
import type { MonthlyPoint } from "@/types/analytics";

export function OverviewView() {
  const { openDetail } = useDetail();
  const [dateWindow, setDateWindow] = useState<"12" | "24" | "36">("12");
  const [showGross, setShowGross] = useState(true);
  const [showNet, setShowNet] = useState(true);
  const [showReturned, setShowReturned] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);

  const monthlySeries = useMemo(
    () => overviewSlice.monthly36.slice(-Number(dateWindow)),
    [dateWindow]
  );

  const windowSummary = useMemo(() => {
    const gross = monthlySeries.reduce((s, m) => s + m.gross, 0);
    const returned = monthlySeries.reduce((s, m) => s + m.returned, 0);
    const net = monthlySeries.reduce((s, m) => s + m.net, 0);
    return { gross, returned, net };
  }, [monthlySeries]);

  const bridgeSeries = useMemo(() => {
    const hist = overviewSlice.monthly36.slice(-12).map((m) => ({
      label: formatMonthShort(m.month),
      rawMonth: m.month,
      historical: m.gross,
      forecast: null as number | null,
      isForecast: false,
    }));
    const last = overviewSlice.monthly36[overviewSlice.monthly36.length - 1];
    if (hist.length && last) hist[hist.length - 1].forecast = last.gross;
    const fc = overviewSlice.forecast.map((f) => ({
      label: formatMonthShort(f.month),
      rawMonth: f.month,
      historical: null as number | null,
      forecast: f.forecast,
      isForecast: true,
    }));
    return [...hist, ...fc];
  }, []);

  const boundaryLabel = formatMonthShort(
    overviewSlice.monthly36[overviewSlice.monthly36.length - 1].month
  );

  const segmentPie = useMemo(
    () =>
      overviewSlice.segments.map((s) => ({
        ...s,
        name: labelGroup(s.cluster),
        desc: GROUP_DESC[String(s.cluster)],
        color: s.cluster === 1 ? "#20BDD6" : "#9272E8",
      })),
    []
  );

  const newRet12 = overviewSlice.newReturning12;

  const openMonthDetail = (m: MonthlyPoint) => {
    const retPct = m.gross > 0 ? (100 * m.returned) / m.gross : 0;
    openDetail({
      title: `Sales in ${formatMonthShort(m.month)}`,
      category: "Actual monthly result",
      accent: "blue",
      value: formatCurrency(m.net),
      valueSub: "sales kept after returns",
      whatIsIt:
        "Actual recorded sales performance for this single complete calendar month.",
      whatItMeans: `Customers bought ${formatCurrency(m.gross)} worth of items, sent back ${formatCurrency(m.returned)} (${retPct.toFixed(1)}%), leaving ${formatCurrency(m.net)} kept.`,
      formula: "Sales Kept = Total Completed Sales − Returned Sales",
      whyImportant:
        "Comparing individual months helps spot seasonal highs, slow periods, or sudden return spikes.",
      stats: [
        { label: "Total sales", value: formatCurrency(m.gross), tone: "blue" },
        { label: "Returned value", value: formatCurrency(m.returned), tone: "coral" },
        { label: "Sales kept", value: formatCurrency(m.net), tone: "teal" },
        { label: "Confirmed orders", value: formatNumber(m.completedOrders), tone: "default" },
      ],
      period: formatMonthShort(m.month),
      source: "reports/monthly_sales_summary.csv",
      limitations: [
        "Calculated from simulated e-commerce records.",
        "Does not subtract shipping, advertising, or operating expenses.",
      ],
      action: { label: "Explore Sales page", href: "/sales" },
    });
  };

  const openGroupDetail = (seg: (typeof segmentPie)[number]) => {
    openDetail({
      title: seg.name,
      category: "Customer group",
      accent: seg.cluster === 1 ? "cyan" : "violet",
      size: "drawer",
      value: formatNumber(seg.customers),
      valueSub: `${seg.share.toFixed(1)}% of buying customers`,
      whatIsIt:
        seg.cluster === 1
          ? "A group of more active customers who tend to buy more often, spend more, and ordered more recently."
          : "A group of occasional customers who usually buy once and spend less overall.",
      whatItMeans: `This group accounts for ${seg.valueShare.toFixed(1)}% of all previous customer spending (${formatCurrency(seg.totalValue)}).`,
      formula:
        "Grouped automatically using three buying habits: how recently customers bought, how often they bought, and how much they spent.",
      whyImportant:
        "Treating occasional buyers differently from repeat higher-value buyers helps focus support and loyalty efforts where they matter most.",
      stats: [
        { label: "Customers", value: formatNumber(seg.customers), tone: seg.cluster === 1 ? "cyan" : "violet" },
        { label: "Share of spending", value: formatPercent(seg.valueShare, 1), tone: "mint" },
        { label: "Avg. previous spend", value: formatCurrency(seg.avgValue), tone: "blue" },
        { label: "Avg. orders each", value: seg.avgFrequency.toFixed(2), tone: "default" },
        { label: "Avg. days since last", value: `${Math.round(seg.avgRecency)} days`, tone: "amber" },
        { label: "Repeat buyers inside", value: formatNumber(seg.repeatCustomers), tone: "teal" },
      ],
      observations: [
        seg.cluster === 1
          ? `Although only ${seg.share.toFixed(1)}% of buyers are in Group B, they account for ${seg.valueShare.toFixed(1)}% of previous customer spending.`
          : `Group A is the largest group (${seg.share.toFixed(1)}% of buyers), making it a major opportunity for encouraging a second purchase.`,
      ],
      period: `${overviewSlice.dataStart} to ${overviewSlice.dataEnd}`,
      source: "reports/customer_cluster_profiles.csv & customer_value_by_segment.csv",
      limitations: [
        "Groups describe past buying behaviour, not guaranteed future spending.",
        "Customer names are not real; data comes from a simulated public dataset.",
      ],
      action: { label: `Filter Customers to ${seg.name}`, href: `/customers?cluster=${seg.cluster}` },
    });
  };

  return (
    <div className="space-y-5">
      {/* Executive Intelligence & Period Comparison */}
      <ExecutiveIntelligenceStrip />

      {/* Period filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[var(--text-secondary)]">
          Click any number, chart bar, slice, or month to see what it means in plain English.
        </p>
        <div className="flex items-center gap-1.5">
          <FilterInfoButton
            title="Time period filter"
            whatIsIt="Chooses how many complete past months are shown in the monthly sales chart."
            whatItMeans="Changing this updates the monthly sales chart and period summary totals without affecting overall lifetime totals."
          />
          <GlassFilterPills
            layoutId="ov-period"
            ariaLabel="Choose time period"
            value={dateWindow}
            onChange={setDateWindow}
            options={[
              { value: "12", label: "12 months" },
              { value: "24", label: "24 months" },
              { value: "36", label: "36 months" },
            ]}
          />
        </div>
      </div>

      {/* 4 Primary Clickable KPIs */}
      <section aria-label="Main business numbers" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <GlassKpiCard
          label="Sales Kept (After Returns)"
          value={overviewSlice.kpis.netRevenue}
          format={(v) => formatCurrency(v)}
          icon={DollarSign}
          accent="teal"
          meta={`Before returns: ${formatCurrency(overviewSlice.kpis.grossCompletedRevenue, true)}`}
          badge={{
            text: `${formatPercent(overviewSlice.kpis.returnShareOfGross, 1)} returned`,
            tone: "coral",
          }}
          onExplain={() =>
            openDetail({
              title: "Sales Kept (Net Revenue)",
              category: "Revenue metric",
              accent: "teal",
              value: formatCurrency(overviewSlice.kpis.netRevenue),
              valueSub: "remaining after returns",
              whatIsIt:
                "The amount of sales revenue remaining after subtracting returned items from completed sales.",
              whatItMeans: `Out of ${formatCurrency(overviewSlice.kpis.grossCompletedRevenue)} in completed sales, ${formatCurrency(overviewSlice.kpis.returnedRevenue)} (${formatPercent(overviewSlice.kpis.returnShareOfGross, 1)}) was returned.`,
              formula: "Completed sales revenue − Returned sales revenue",
              whyImportant:
                "Shows how much sales money actually stays in the business rather than flowing back out through returns.",
              stats: [
                { label: "Total completed sales", value: formatCurrency(overviewSlice.kpis.grossCompletedRevenue), tone: "blue" },
                { label: "Returned sales", value: formatCurrency(overviewSlice.kpis.returnedRevenue), tone: "coral" },
                { label: "Items kept", value: formatNumber(overviewSlice.kpis.completedItems), tone: "mint" },
                { label: "Items returned", value: formatNumber(overviewSlice.kpis.returnedItems), tone: "coral" },
              ],
              period: `${overviewSlice.dataStart} to ${overviewSlice.dataEnd}`,
              source: "data/processed/daily_sales.parquet",
              limitations: [
                "Cancelled and unfinished orders are excluded from revenue.",
                "Does not deduct product cost, shipping, advertising, or salaries.",
              ],
              action: { label: "Open Sales page", href: "/sales" },
            })
          }
        />

        <GlassKpiCard
          label="Total Customers"
          value={overviewSlice.rfmRepeat.totalCustomers}
          format={(v) => formatNumber(v)}
          icon={Users}
          accent="violet"
          meta={`${formatNumber(overviewSlice.rfmRepeat.qualifyingBuyers)} placed orders`}
          onExplain={() =>
            openDetail({
              title: "Total Customers",
              category: "Customer base",
              accent: "violet",
              value: formatNumber(overviewSlice.rfmRepeat.totalCustomers),
              valueSub: "registered accounts",
              whatIsIt:
                "The total number of unique customer accounts recorded in the dataset.",
              whatItMeans: `${formatNumber(overviewSlice.rfmRepeat.qualifyingBuyers)} accounts (${((100 * overviewSlice.rfmRepeat.qualifyingBuyers) / overviewSlice.rfmRepeat.totalCustomers).toFixed(1)}%) completed qualifying purchases; ${formatNumber(overviewSlice.rfmRepeat.nonBuyers)} accounts have no qualifying purchase in the record.`,
              whyImportant:
                "Distinguishing total accounts from active paying buyers avoids overstating real customer demand.",
              stats: [
                { label: "Paying buyers", value: formatNumber(overviewSlice.rfmRepeat.qualifyingBuyers), tone: "cyan" },
                { label: "Without qualifying order", value: formatNumber(overviewSlice.rfmRepeat.nonBuyers), tone: "default" },
                { label: "Repeat buyers", value: formatNumber(overviewSlice.rfmRepeat.repeatBuyers), tone: "mint" },
                { label: "Avg. orders per buyer", value: overviewSlice.rfmRepeat.avgFrequency.toFixed(2), tone: "blue" },
              ],
              period: `Snapshot ${overviewSlice.snapshotDate}`,
              source: "data/processed/customer_rfm_features.parquet",
              limitations: [
                "Accounts without qualifying purchases may still have cancelled or returned orders — they are not assumed to have never tried buying.",
              ],
              action: { label: "Explore Customers", href: "/customers" },
            })
          }
        />

        <GlassKpiCard
          label="Confirmed Orders"
          value={overviewSlice.kpis.qualifyingOrders}
          format={(v) => formatNumber(v)}
          icon={ShoppingBag}
          accent="blue"
          meta="Delivered, shipped & in progress"
          onExplain={() =>
            openDetail({
              title: "Confirmed Orders",
              category: "Order volume",
              accent: "blue",
              value: formatNumber(overviewSlice.kpis.qualifyingOrders),
              valueSub: "across complete months",
              whatIsIt:
                "The count of orders recorded with valid purchasing status (delivered, shipped, or in progress) during complete calendar months.",
              whatItMeans:
                "Excludes cancelled and returned orders so order volume reflects genuine completed buying activity.",
              formula: "Sum of valid orders across 62,520 purchasing customers (Feb 2019 – Nov 2026).",
              whyImportant:
                "Order count tracks customer demand independently of price changes or large individual purchases.",
              stats: [
                { label: "Delivered & complete", value: formatNumber(overviewSlice.orderStatusCounts.Complete ?? 0), tone: "mint" },
                { label: "Shipped", value: formatNumber(overviewSlice.orderStatusCounts.Shipped ?? 0), tone: "blue" },
                { label: "In progress", value: formatNumber(overviewSlice.orderStatusCounts.Processing ?? 0), tone: "cyan" },
                { label: "Cancelled / returned", value: formatNumber((overviewSlice.orderStatusCounts.Cancelled ?? 0) + (overviewSlice.orderStatusCounts.Returned ?? 0)), tone: "coral" },
              ],
              period: "Feb 2019 – Nov 2026 (complete calendar months)",
              source: "data/processed/customer_purchase_behavior.parquet",
              limitations: [
                "January 2019 and December 2026 are excluded from complete-month order summaries because they are partial months.",
              ],
              action: { label: "Open Sales trends", href: "/sales" },
            })
          }
        />

        <GlassKpiCard
          label="Returning Customers"
          value={overviewSlice.rfmRepeat.repeatBuyerSharePct}
          format={(v) => formatPercent(v, 1)}
          icon={Repeat}
          accent="mint"
          meta={`${formatNumber(overviewSlice.rfmRepeat.repeatBuyers)} bought 2+ times`}
          onExplain={() =>
            openDetail({
              title: "Returning Customers (Repeat Purchase Rate)",
              category: "Customer loyalty",
              accent: "mint",
              value: formatPercent(overviewSlice.rfmRepeat.repeatBuyerSharePct, 2),
              valueSub: "of buying customers",
              whatIsIt:
                "The percentage of buying customers who placed more than one purchase during the observation period.",
              whatItMeans: `Roughly 31 out of every 100 buying customers (${formatNumber(overviewSlice.rfmRepeat.repeatBuyers)} of ${formatNumber(overviewSlice.rfmRepeat.qualifyingBuyers)}) came back to order again.`,
              formula: "Repeat buyers ÷ All buying customers × 100",
              whyImportant:
                "Keeping an existing customer is generally more cost-effective than finding a new one.",
              stats: [
                { label: "Repeat buyers (full record)", value: formatNumber(overviewSlice.rfmRepeat.repeatBuyers), tone: "mint" },
                { label: "Buying base (full record)", value: formatNumber(overviewSlice.rfmRepeat.qualifyingBuyers), tone: "blue" },
                { label: "Complete-month rate", value: formatPercent(overviewSlice.retentionComplete.repeatPurchaseRatePct, 2), tone: "teal" },
                { label: "Complete-month repeat", value: formatNumber(overviewSlice.retentionComplete.repeatCustomers), tone: "default" },
              ],
              period: `Full record through ${overviewSlice.dataEnd}`,
              source: "reports/historical_customer_value_summary.csv",
              limitations: [
                "The Retention page uses strictly complete calendar months (Feb 2019 – Nov 2026), giving 30.24% (18,904 of 62,520).",
              ],
              action: { label: "Open Retention page", href: "/retention" },
            })
          }
        />
      </section>

      {/* Main Row: Monthly Sales + Customer Groups */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <GlassChartCard
          className="xl:col-span-8"
          title="How are monthly sales changing?"
          subtitle={`Last ${dateWindow} complete months · click a point for that month's breakdown`}
          onExplain={() =>
            openDetail({
              title: "Monthly Sales Chart",
              category: "Chart guide",
              accent: "blue",
              whatIsIt:
                "Tracks completed sales (blue), sales kept after returns (teal), and returned value (coral) month by month.",
              whatItMeans:
                "The vertical gap between the blue and teal lines is the money lost to product returns each month.",
              whyImportant:
                "Helps you see whether sales are growing steadily and whether returns are eating into that growth.",
              period: `${formatMonthShort(monthlySeries[0].month)} to ${formatMonthShort(monthlySeries[monthlySeries.length - 1].month)}`,
              source: "reports/monthly_sales_summary.csv",
              limitations: ["December 2026 is excluded because only 18 days were recorded."],
            })
          }
          controls={
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => setShowGross((v) => !v)}
                className={`rounded-full border px-2.5 py-1 font-medium transition ${
                  showGross
                    ? "border-white/68 bg-white/38 text-[var(--text-primary)] shadow-sm"
                    : "border-white/38 bg-white/10 text-[var(--text-muted)] opacity-75"
                }`}
              >
                <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-[#4F83F1]" />
                Total sales
              </button>
              <button
                type="button"
                onClick={() => setShowNet((v) => !v)}
                className={`rounded-full border px-2.5 py-1 font-medium transition ${
                  showNet
                    ? "border-white/68 bg-white/38 text-[var(--text-primary)] shadow-sm"
                    : "border-white/38 bg-white/10 text-[var(--text-muted)] opacity-75"
                }`}
              >
                <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-[#35B9A1]" />
                Sales kept
              </button>
              <button
                type="button"
                onClick={() => setShowReturned((v) => !v)}
                className={`rounded-full border px-2.5 py-1 font-medium transition ${
                  showReturned
                    ? "border-white/68 bg-white/38 text-[var(--text-primary)] shadow-sm"
                    : "border-white/38 bg-white/10 text-[var(--text-muted)] opacity-75"
                }`}
              >
                <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-[#ED8290]" />
                Returned
              </button>
            </div>
          }
          footer={
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                Period total: <strong className="font-mono-tech text-[var(--text-primary)]">{formatCurrency(windowSummary.gross)}</strong> sold ·
                <strong className="font-mono-tech text-[#1C8C77] ml-1">{formatCurrency(windowSummary.net)}</strong> kept
              </span>
              <span>Dec 2026 excluded (partial month)</span>
            </div>
          }
        >
          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={monthlySeries}
                margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
                onClick={(state) => {
                  const payload = state?.activePayload?.[0]?.payload as MonthlyPoint | undefined;
                  if (payload) openMonthDetail(payload);
                }}
              >
                <defs>
                  <linearGradient id="pearlBlue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4F83F1" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#4F83F1" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="pearlTeal" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#35B9A1" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#35B9A1" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="pearlCoral" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#ED8290" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#ED8290" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis
                  dataKey="month"
                  tickFormatter={formatMonthShort}
                  stroke="var(--chart-axis)"
                  fontSize={11}
                  axisLine={false}
                  tickLine={false}
                  interval={dateWindow === "36" ? 3 : dateWindow === "24" ? 2 : 0}
                />
                <YAxis
                  tickFormatter={(v) => formatCurrency(v, true)}
                  stroke="var(--chart-axis)"
                  fontSize={11}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                />
                <Tooltip
                  cursor={{ stroke: "rgba(31,35,44,0.18)", strokeWidth: 1, strokeDasharray: "3 3" }}
                  content={
                    <ChartTooltip
                      formatLabel={(l) => formatMonthShort(String(l))}
                      formatValue={(v) => formatCurrency(Number(v))}
                      subText={() => "Click for full month explanation"}
                    />
                  }
                />
                {showGross && (
                  <Area type="monotone" dataKey="gross" name="Total sales" stroke="#4F83F1" strokeWidth={2.2} fill="url(#pearlBlue)" animationDuration={260} />
                )}
                {showNet && (
                  <Area type="monotone" dataKey="net" name="Sales kept" stroke="#35B9A1" strokeWidth={2.2} fill="url(#pearlTeal)" animationDuration={280} />
                )}
                {showReturned && (
                  <Area type="monotone" dataKey="returned" name="Returned" stroke="#ED8290" strokeWidth={2} fill="url(#pearlCoral)" animationDuration={240} />
                )}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </GlassChartCard>

        <GlassChartCard
          className="xl:col-span-4"
          title="Which customer groups spend more?"
          subtitle="Click a slice or group card to explain"
          onExplain={() =>
            openDetail({
              title: "Customer Groups",
              category: "Chart guide",
              accent: "violet",
              whatIsIt:
                "Splits all 66,088 buying customers into two groups based on their past buying habits.",
              whatItMeans:
                "Customer Group B is smaller (30.9% of buyers) yet drives more than half (54.2%) of all previous spending.",
              formula: "Automated grouping using recency, order frequency, and total spending.",
              source: "reports/customer_cluster_profiles.csv",
              action: { label: "Explore Customers", href: "/customers" },
            })
          }
          controls={
            <Link href="/customers" className="inline-flex items-center gap-1 text-xs font-medium text-[#4F83F1] hover:opacity-80">
              All <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          }
        >
          <div className="relative h-[196px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={segmentPie}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={56}
                  outerRadius={80}
                  paddingAngle={4}
                  stroke="rgba(255,255,255,0.75)"
                  strokeWidth={2}
                  animationDuration={280}
                  className="cursor-pointer outline-none"
                  onClick={(entry) => {
                    const seg = segmentPie.find((s) => s.cluster === entry?.cluster);
                    if (seg) openGroupDetail(seg);
                  }}
                >
                  {segmentPie.map((seg) => (
                    <Cell key={seg.name} fill={seg.color} />
                  ))}
                </Pie>
                <Tooltip
                  content={
                    <ChartTooltip
                      formatValue={(v) => `${formatNumber(Number(v))} buyers`}
                      subText={() => "Click slice for full breakdown"}
                    />
                  }
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-mono-tech text-xl font-semibold text-[var(--text-primary)]">
                {formatNumber(overviewSlice.customersBuyers, true)}
              </span>
              <span className="text-[11px] text-[var(--text-secondary)]">buyers</span>
            </div>
          </div>

          <div className="mt-3 space-y-2">
            {segmentPie.map((seg) => (
              <button
                key={seg.name}
                type="button"
                onClick={() => openGroupDetail(seg)}
                className="flex w-full items-center justify-between rounded-xl border border-white/45 bg-white/[0.14] px-3.5 py-2.5 text-left text-xs transition hover:bg-white/[0.28] active:scale-[0.99]"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: seg.color }} />
                  <span className="truncate">
                    <strong className="font-semibold text-[var(--text-primary)]">{seg.name}</strong>
                    <span className="block text-[10.5px] text-[var(--text-secondary)]">{seg.desc}</span>
                  </span>
                </span>
                <span className="font-mono-tech font-semibold text-[var(--text-primary)] shrink-0">
                  {formatPercent(seg.valueShare, 0)} spend
                </span>
              </button>
            ))}
          </div>
        </GlassChartCard>
      </div>

      {/* Bottom Row: Future Sales Estimate + Top Products */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <GlassChartCard
          className="xl:col-span-7"
          title="What might sales look like next?"
          subtitle="Click any future point to inspect that month's estimate and uncertainty"
          badge={<GlassBadge tone="amber">Estimate only</GlassBadge>}
          onExplain={() =>
            openDetail({
              title: "Estimated Future Sales (Jan–Jun 2027)",
              category: "Prediction guide",
              accent: "amber",
              value: formatCurrency(overviewSlice.forecastKpis.nextSixTotal),
              valueSub: "6-month total (before returns)",
              whatIsIt:
                "Projects upcoming monthly sales before returns using historical monthly patterns.",
              whatItMeans:
                "Estimates are useful for flexible planning, not exact guarantees. During past testing, monthly estimates missed actual sales by about 29% on average.",
              formula: "Exponential Smoothing model trained on 75 past months and tested on 19 unseen months.",
              source: "reports/monthly_sales_forecast_next_6_months.csv",
              limitations: [
                "Represents sales BEFORE subtracting returns.",
                "No prediction confidence interval is stored in the pipeline output.",
              ],
              action: { label: "Open Sales forecast", href: "/sales" },
            })
          }
          controls={
            <Link href="/sales" className="inline-flex items-center gap-1 text-xs font-medium text-[#4F83F1] hover:opacity-80">
              Details <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          }
        >
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={bridgeSeries}
                margin={{ top: 10, right: 12, left: 0, bottom: 4 }}
                onClick={(st) => {
                  const p = st?.activePayload?.[0]?.payload as { rawMonth?: string; isForecast?: boolean; forecast?: number; historical?: number } | undefined;
                  if (!p?.rawMonth) return;
                  if (p.isForecast && p.forecast) {
                    openDetail({
                      title: `Estimated Sales · ${formatMonthShort(p.rawMonth)}`,
                      category: "Future estimate (not guaranteed)",
                      accent: "amber",
                      value: formatCurrency(p.forecast),
                      valueSub: "before returns",
                      whatIsIt: "Model-generated estimate of total completed sales for this future month.",
                      whatItMeans: `Estimated using Exponential Smoothing. Based on past test error (~${overviewSlice.forecastKpis.wape.toFixed(0)}%), actual sales could be substantially higher or lower.`,
                      formula: "Exponential Smoothing trained on 75 complete months (tested May 2025 – Nov 2026).",
                      whyImportant: "Supports flexible planning for inventory and staffing while keeping uncertainty visible.",
                      period: formatMonthShort(p.rawMonth),
                      source: "reports/monthly_sales_forecast_next_6_months.csv",
                      limitations: [
                        "Estimate is before subtracting returns.",
                        "Forecasts are not guaranteed revenue.",
                      ],
                    });
                  } else {
                    const match = overviewSlice.monthly36.find((m) => m.month === p.rawMonth);
                    if (match) openMonthDetail(match);
                  }
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="label" stroke="var(--chart-axis)" fontSize={10} interval={2} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v) => formatCurrency(v, true)} stroke="var(--chart-axis)" fontSize={11} axisLine={false} tickLine={false} width={56} />
                <Tooltip
                  content={
                    <ChartTooltip
                      formatValue={(v) => formatCurrency(Number(v))}
                      subText={(_l, p) => {
                        const row = p?.[0]?.payload as { isForecast?: boolean } | undefined;
                        return row?.isForecast ? "Click to explain this estimate" : "Click for actual month breakdown";
                      }}
                    />
                  }
                />
                <ReferenceLine x={boundaryLabel} stroke="#E6B34D" strokeDasharray="4 4" />
                <Line type="monotone" dataKey="historical" name="Past actual sales" stroke="#4F83F1" strokeWidth={2.2} dot={false} connectNulls={false} animationDuration={260} />
                <Line type="monotone" dataKey="forecast" name="Estimated future sales" stroke="#E6B34D" strokeWidth={2.4} strokeDasharray="5 4" dot={{ r: 3.5, fill: "#E6B34D", stroke: "#fff", strokeWidth: 1.2 }} connectNulls={false} animationDuration={280} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </GlassChartCard>

        <GlassChartCard
          className="xl:col-span-5"
          title="Which products earn the most?"
          subtitle="Click a department or category for its full breakdown"
          controls={
            <Link href="/products" className="inline-flex items-center gap-1 text-xs font-medium text-[#4F83F1] hover:opacity-80">
              Products <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          }
          footer={`Estimated product profit: ${formatCurrency(overviewSlice.productKpis.estGrossProfit)} (sales minus item cost).`}
        >
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              {overviewSlice.departments.map((d) => (
                <button
                  key={d.department}
                  type="button"
                  onClick={() =>
                    openDetail({
                      title: `${d.department} Department`,
                      category: "Department summary",
                      accent: d.department === "Men" ? "blue" : "teal",
                      value: formatCurrency(d.completedRevenue),
                      valueSub: `${formatPercent(d.revenueShare, 1)} of sales`,
                      whatIsIt: `Sales, returns, and estimated product profit across the ${d.department} catalogue.`,
                      whatItMeans: `${d.department} kept ${formatCurrency(d.netRevenue)} after ${formatCurrency(d.returnedRevenue)} in returns, with an estimated ${formatPercent(d.marginPct, 1)} margin before operating expenses.`,
                      stats: [
                        { label: "Total sales", value: formatCurrency(d.completedRevenue), tone: "blue" },
                        { label: "Returned value", value: formatCurrency(d.returnedRevenue), tone: "coral" },
                        { label: "Est. product profit", value: formatCurrency(d.estGrossProfit), tone: "mint" },
                        { label: "Return rate (units)", value: formatPercent(d.returnedUnitShare, 1), tone: "coral" },
                      ],
                      source: "reports/department_sales_performance.csv",
                      action: { label: `Open ${d.department} in Products`, href: `/products?dept=${encodeURIComponent(d.department)}` },
                    })
                  }
                  className="rounded-xl border border-white/45 bg-white/[0.14] p-3.5 text-left transition hover:bg-white/[0.28] active:scale-[0.99]"
                >
                  <span className="text-[11px] font-medium text-[var(--text-secondary)]">{d.department}</span>
                  <p className="mt-1 font-mono-tech text-lg font-semibold text-[var(--text-primary)]">
                    {formatCurrency(d.completedRevenue, true)}
                  </p>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#20232B]/8">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${d.revenueShare}%`,
                        backgroundColor: d.department === "Men" ? "#4F83F1" : "#35B9A1",
                      }}
                    />
                  </div>
                  <p className="mt-1.5 text-[10.5px] text-[var(--text-secondary)]">
                    {formatPercent(d.returnedUnitShare, 0)} returned
                  </p>
                </button>
              ))}
            </div>

            <div className="space-y-1.5">
              {overviewSlice.topCategories.map((c) => (
                <button
                  key={`${c.department}-${c.category}`}
                  type="button"
                  onClick={() =>
                    openDetail({
                      title: `${c.category} (${c.department})`,
                      category: "Product category",
                      accent: "teal",
                      value: formatCurrency(c.completedRevenue),
                      valueSub: `${formatPercent(c.revenueShare, 1)} of store sales`,
                      whatIsIt: `Sales and return performance for all products in ${c.category} (${c.department}).`,
                      stats: [
                        { label: "Total sales", value: formatCurrency(c.completedRevenue), tone: "blue" },
                        { label: "Returned sales", value: formatCurrency(c.returnedRevenue), tone: "coral" },
                        { label: "Sales kept", value: formatCurrency(c.netRevenue), tone: "teal" },
                        { label: "Est. product profit", value: formatCurrency(c.estGrossProfit), tone: "mint" },
                        { label: "Products listed", value: formatNumber(c.products), tone: "default" },
                        { label: "Return rate", value: formatPercent(c.returnedUnitShare, 1), tone: "coral" },
                      ],
                      source: "reports/category_sales_performance.csv",
                      action: {
                        label: "Filter in Products",
                        href: `/products?dept=${encodeURIComponent(c.department)}&cat=${encodeURIComponent(c.category)}`,
                      },
                    })
                  }
                  className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs transition hover:bg-white/25"
                >
                  <span className="truncate text-[var(--text-primary)]">
                    {c.category} <span className="text-[var(--text-secondary)]">· {c.department}</span>
                  </span>
                  <span className="font-mono-tech font-medium text-[var(--text-secondary)] shrink-0">
                    {formatCurrency(c.completedRevenue, true)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </GlassChartCard>
      </div>

      {/* Expandable Extra Breakdown */}
      <section className="pearl-surface overflow-hidden rounded-[20px]">
        <button
          type="button"
          onClick={() => setSupportOpen((v) => !v)}
          aria-expanded={supportOpen}
          className="flex w-full items-center justify-between gap-3 px-6 py-4 text-left transition hover:bg-white/[0.16]"
        >
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              More business details
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              First-time vs. returning shoppers and how all 125,489 orders finished
            </p>
          </div>
          <ChevronDown
            className={`h-4 w-4 text-[var(--text-secondary)] transition-transform duration-150 ${
              supportOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        <AnimatePresence initial={false}>
          {supportOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.18 }}
              className="overflow-hidden border-t border-[var(--divider)]"
            >
              <div className="grid grid-cols-1 gap-5 p-6 lg:grid-cols-2">
                <div>
                  <h3 className="mb-3 text-xs font-semibold text-[var(--text-primary)]">
                    First-time vs. returning buyers (last 12 months)
                  </h3>
                  <div className="h-[220px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={newRet12} margin={{ top: 6, right: 8, left: 0, bottom: 4 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                        <XAxis dataKey="month" tickFormatter={formatMonthShort} stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} />
                        <YAxis stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} width={44} />
                        <Tooltip content={<ChartTooltip formatLabel={(l) => formatMonthShort(String(l))} formatValue={(v) => `${formatNumber(Number(v))} buyers`} />} />
                        <Bar dataKey="new" stackId="a" name="First-time buyers" fill="#9272E8" animationDuration={240} />
                        <Bar dataKey="returning" stackId="a" name="Returning buyers" fill="#20BDD6" radius={[5, 5, 0, 0]} animationDuration={260} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="space-y-3">
                  <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                    Order outcome breakdown (125,489 total orders)
                  </h3>
                  <div className="space-y-2">
                    {Object.entries(overviewSlice.orderStatusCounts)
                      .sort((a, b) => b[1] - a[1])
                      .map(([status, count]) => {
                        const pct = (100 * count) / 125489;
                        const isLoss = status === "Returned" || status === "Cancelled";
                        return (
                          <button
                            key={status}
                            type="button"
                            onClick={() =>
                              openDetail({
                                title: labelOrderStatus(status),
                                category: "Order outcome",
                                accent: isLoss ? "coral" : "mint",
                                size: "compact",
                                value: formatNumber(count),
                                valueSub: `${pct.toFixed(1)}% of all orders`,
                                whatIsIt: `Orders currently recorded under "${labelOrderStatus(status)}" in the dataset.`,
                                whatItMeans: isLoss
                                  ? "These orders do not count toward confirmed revenue."
                                  : "These orders are included in valid purchasing activity.",
                                source: "data/processed/orders.parquet",
                              })
                            }
                            className="block w-full space-y-1 rounded-lg px-2 py-1 text-left text-xs transition hover:bg-white/24"
                          >
                            <div className="flex justify-between">
                              <span className="text-[var(--text-secondary)]">{labelOrderStatus(status)}</span>
                              <span className="font-mono-tech font-medium text-[var(--text-primary)]">
                                {formatNumber(count)} ({pct.toFixed(0)}%)
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#20232B]/8">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${pct}%`,
                                  backgroundColor: isLoss ? "#ED8290" : "#54B78A",
                                }}
                              />
                            </div>
                          </button>
                        );
                      })}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    </div>
  );
}
