"use client";

import React, { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Repeat, ShoppingBag, UserMinus, UserPlus } from "lucide-react";
import retentionSlice from "@/data/slices/retention.json";
import { formatMonthShort, formatNumber, formatPercent } from "@/lib/format";
import { labelGroup } from "@/lib/labels";
import {
  ChartTooltip,
  GlassBadge,
  GlassChartCard,
  GlassFilterPills,
  GlassKpiCard,
} from "@/components/LiquidGlass";
import { useDetail } from "@/components/DetailPopup";

function heatStyle(value: number | null): React.CSSProperties {
  if (value === null) return { backgroundColor: "transparent", color: "#9299A5" };
  if (value >= 50) return { backgroundColor: "#20BDD6", color: "#FFFFFF", fontWeight: 600 };
  if (value >= 10) return { backgroundColor: "rgba(32, 189, 214, 0.36)", color: "#20232B", fontWeight: 600 };
  if (value >= 4) return { backgroundColor: "rgba(79, 131, 241, 0.24)", color: "#20232B" };
  if (value >= 1.5) return { backgroundColor: "rgba(146, 114, 232, 0.18)", color: "#20232B" };
  if (value > 0) return { backgroundColor: "rgba(146, 114, 232, 0.09)", color: "#585C66" };
  return { backgroundColor: "rgba(255, 255, 255, 0.14)", color: "#848C99" };
}

export function RetentionView() {
  const { openDetail } = useDetail();
  const [intervalGroup, setIntervalGroup] = useState<"all" | "0" | "1">("all");
  const [cohortWin, setCohortWin] = useState<"12" | "18" | "24">("12");
  const [nrRange, setNrRange] = useState<"12" | "24" | "36" | "all">("24");

  const ret = retentionSlice.retentionComplete;
  const cohorts = retentionSlice.cohorts24.slice(-Number(cohortWin));
  const intervals = retentionSlice.intervalHistogram[intervalGroup] ?? [];

  const nrSeries = useMemo(
    () =>
      nrRange === "all"
        ? retentionSlice.newReturningFull
        : retentionSlice.newReturningFull.slice(-Number(nrRange)),
    [nrRange]
  );

  const splitPie = [
    { name: "Bought once", value: ret.oneTimeCustomers, color: "#9272E8" },
    { name: "Came back again", value: ret.repeatCustomers, color: "#20BDD6" },
  ];

  return (
    <div className="space-y-5">
      {/* KPIs */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <GlassKpiCard
          label="Returning Customers"
          value={ret.repeatPurchaseRatePct}
          format={(v) => formatPercent(v, 2)}
          icon={Repeat}
          accent="mint"
          meta="Feb 2019 – Nov 2026"
          onExplain={() =>
            openDetail({
              title: "Repeat Purchase Rate",
              category: "Customer loyalty",
              accent: "mint",
              value: formatPercent(ret.repeatPurchaseRatePct, 2),
              valueSub: `${formatNumber(ret.repeatCustomers)} of ${formatNumber(ret.qualifyingCustomers)} buyers`,
              whatIsIt:
                "The percentage of confirmed purchasing customers who made more than one purchase during complete calendar months.",
              formula: "Repeat buyers (18,904) ÷ All confirmed buyers (62,520) × 100",
              whyImportant:
                "Shows how effectively the business encourages first-time shoppers to come back.",
              period: ret.window,
              source: "reports/repeat_purchase_summary.csv",
              limitations: [
                "The Overview & Customers pages show 30.91% across the full RFM snapshot (20,425 of 66,088 buyers) including December 2026 partial orders.",
              ],
            })
          }
        />
        <GlassKpiCard
          label="One-Time Buyers"
          value={ret.oneTimeCustomers}
          format={(v) => formatNumber(v)}
          icon={UserMinus}
          accent="violet"
          meta={`${formatPercent((100 * ret.oneTimeCustomers) / ret.qualifyingCustomers, 1)} bought once`}
          onExplain={() =>
            openDetail({
              title: "One-Time Buyers",
              category: "Customer loyalty",
              accent: "violet",
              value: formatNumber(ret.oneTimeCustomers),
              whatIsIt: "Customers who made exactly one confirmed purchase during Feb 2019 – Nov 2026.",
              whyImportant: "Converting even a modest share of one-time buyers into repeat customers can lift revenue substantially.",
              period: ret.window,
              source: "reports/repeat_purchase_summary.csv",
            })
          }
        />
        <GlassKpiCard
          label="Repeat Buyers"
          value={ret.repeatCustomers}
          format={(v) => formatNumber(v)}
          icon={UserPlus}
          accent="cyan"
          badge={{ text: "2+ orders", tone: "mint" }}
          onExplain={() =>
            openDetail({
              title: "Repeat Buyers",
              category: "Customer loyalty",
              accent: "cyan",
              value: formatNumber(ret.repeatCustomers),
              whatIsIt: "Customers who returned and placed at least two confirmed orders during complete months.",
              period: ret.window,
              source: "reports/repeat_purchase_summary.csv",
            })
          }
        />
        <GlassKpiCard
          label="Avg. Orders per Buyer"
          value={ret.avgOrdersPerCustomer}
          format={(v) => v.toFixed(2)}
          icon={ShoppingBag}
          accent="blue"
          meta={`Typical wait: ${formatNumber(retentionSlice.intervalMetrics.medianDays)} days`}
          onExplain={() =>
            openDetail({
              title: "Average Orders per Buyer",
              category: "Purchase frequency",
              accent: "blue",
              value: ret.avgOrdersPerCustomer.toFixed(2),
              whatIsIt: "The average number of confirmed orders placed by each buying customer.",
              stats: [
                { label: "Median wait between orders", value: `${formatNumber(retentionSlice.intervalMetrics.medianDays)} days`, tone: "blue" },
                { label: "Mean wait between orders", value: `${formatNumber(retentionSlice.intervalMetrics.meanDays)} days`, tone: "default" },
                { label: "75% return within", value: `${formatNumber(retentionSlice.intervalMetrics.p75Days)} days`, tone: "teal" },
                { label: "90% return within", value: `${formatNumber(retentionSlice.intervalMetrics.p90Days)} days`, tone: "amber" },
              ],
              source: "reports/repeat_purchase_summary.csv & purchase_interval_summary.csv",
            })
          }
        />
      </section>

      {/* One-time vs Repeat + New vs Returning */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <GlassChartCard
          className="xl:col-span-4"
          title="How many customers purchased again?"
          subtitle="Out of 62,520 confirmed buyers"
        >
          <div className="relative h-[205px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={splitPie}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={56}
                  outerRadius={82}
                  paddingAngle={4}
                  stroke="rgba(255,255,255,0.8)"
                  strokeWidth={2}
                  animationDuration={260}
                  className="cursor-pointer outline-none"
                  onClick={(entry) =>
                    openDetail({
                      title: String(entry?.name ?? "Customer group"),
                      category: "Repeat vs. one-time",
                      accent: entry?.name === "Came back again" ? "cyan" : "violet",
                      size: "compact",
                      value: `${formatNumber(Number(entry?.value ?? 0))} buyers`,
                      valueSub: `${formatPercent((100 * Number(entry?.value ?? 0)) / ret.qualifyingCustomers, 1)} of base`,
                      whatIsIt:
                        entry?.name === "Came back again"
                          ? "Confirmed buyers who made 2 or more purchases."
                          : "Confirmed buyers who made only 1 purchase in complete calendar months.",
                      period: ret.window,
                      source: "reports/repeat_purchase_summary.csv",
                    })
                  }
                >
                  {splitPie.map((s) => (
                    <Cell key={s.name} fill={s.color} />
                  ))}
                </Pie>
                <Tooltip content={<ChartTooltip formatValue={(v) => `${formatNumber(Number(v))} buyers`} />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-mono-tech text-xl font-semibold text-[var(--text-primary)]">
                {formatPercent(ret.repeatPurchaseRatePct, 0)}
              </span>
              <span className="text-[11px] text-[var(--text-secondary)]">returned</span>
            </div>
          </div>

          <div className="mt-2 space-y-2 text-xs">
            {splitPie.map((s) => (
              <div key={s.name} className="flex items-center justify-between rounded-xl border border-white/45 bg-white/[0.14] px-3 py-2">
                <span className="flex items-center gap-2 text-[var(--text-secondary)]">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                  {s.name}
                </span>
                <span className="font-mono-tech font-semibold text-[var(--text-primary)]">{formatNumber(s.value)}</span>
              </div>
            ))}
          </div>
        </GlassChartCard>

        <GlassChartCard
          className="xl:col-span-8"
          title="First-time vs. returning buyers each month"
          subtitle="Click any month to view the buyer mix"
          controls={
            <GlassFilterPills
              layoutId="nr-win"
              ariaLabel="Choose time period"
              value={nrRange}
              onChange={setNrRange}
              options={[
                { value: "12", label: "1 yr" },
                { value: "24", label: "2 yrs" },
                { value: "36", label: "3 yrs" },
                { value: "all", label: "All" },
              ]}
            />
          }
        >
          <div className="h-[268px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={nrSeries}
                margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
                onClick={(st) => {
                  const row = st?.activePayload?.[0]?.payload as (typeof nrSeries)[number] | undefined;
                  if (row) {
                    openDetail({
                      title: `Buyers in ${formatMonthShort(row.month)}`,
                      category: "Monthly buyer mix",
                      accent: "cyan",
                      size: "compact",
                      value: `${formatNumber(row.active)} active`,
                      valueSub: `${row.returningShare.toFixed(1)}% returning`,
                      whatIsIt: "Breaks down all active purchasing customers this month into first-time vs. returning.",
                      stats: [
                        { label: "First-time buyers", value: formatNumber(row.new), tone: "violet" },
                        { label: "Returning buyers", value: formatNumber(row.returning), tone: "cyan" },
                      ],
                      source: "reports/monthly_new_returning_customers.csv",
                    });
                  }
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="month" tickFormatter={formatMonthShort} stroke="var(--chart-axis)" fontSize={10} interval={nrRange === "all" ? 7 : nrRange === "36" ? 4 : 2} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v) => formatNumber(v, true)} stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} width={46} />
                <Tooltip content={<ChartTooltip formatLabel={(l) => formatMonthShort(String(l))} formatValue={(v) => `${formatNumber(Number(v))} buyers`} />} />
                <Area type="monotone" dataKey="new" stackId="1" name="First-time buyers" stroke="#9272E8" fill="#9272E8" fillOpacity={0.28} animationDuration={240} />
                <Area type="monotone" dataKey="returning" stackId="1" name="Returning buyers" stroke="#20BDD6" fill="#20BDD6" fillOpacity={0.38} animationDuration={260} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </GlassChartCard>
      </div>

      {/* Intervals + Returning Share Trend */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <GlassChartCard
          title="How often do customers return?"
          subtitle="Time gap between one purchase and the next"
          controls={
            <GlassFilterPills
              layoutId="ret-int"
              ariaLabel="Choose a customer group"
              value={intervalGroup}
              onChange={setIntervalGroup}
              options={[
                { value: "all", label: "All" },
                { value: "0", label: "Group A" },
                { value: "1", label: "Group B" },
              ]}
            />
          }
          footer={`Half of all repeat orders occur after ${formatNumber(retentionSlice.intervalMetrics.medianDays)} days or longer.`}
        >
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={intervals}
                margin={{ top: 8, right: 10, left: 0, bottom: 4 }}
                onClick={(st) => {
                  const row = st?.activePayload?.[0]?.payload as (typeof intervals)[number] | undefined;
                  if (row) {
                    openDetail({
                      title: `Wait time: ${row.bin}`,
                      category: "Repeat order gap",
                      accent: "blue",
                      size: "compact",
                      value: `${row.share.toFixed(1)}%`,
                      valueSub: `${formatNumber(row.orders)} repeat-order gaps`,
                      whatIsIt: `Percentage of repeat purchases that happened ${row.bin} after the customer's previous order.`,
                      filterScope: intervalGroup === "all" ? "All repeat buyers" : labelGroup(intervalGroup),
                      source: "reports/customer_purchase_intervals.csv",
                    });
                  }
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="bin" stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v) => `${v}%`} stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} width={44} />
                <Tooltip content={<ChartTooltip formatValue={(v) => `${Number(v).toFixed(1)}% of repeat orders`} />} />
                <Bar dataKey="share" name="Repeat orders %" fill="#4F83F1" radius={[6, 6, 0, 0]} animationDuration={240} className="cursor-pointer" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassChartCard>

        <GlassChartCard title="Share of returning buyers over time" subtitle="% of monthly shoppers who had purchased before">
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={nrSeries} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="month" tickFormatter={formatMonthShort} stroke="var(--chart-axis)" fontSize={10} interval={nrRange === "all" ? 7 : nrRange === "36" ? 4 : 2} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v) => `${v}%`} stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} width={44} />
                <Tooltip content={<ChartTooltip formatLabel={(l) => formatMonthShort(String(l))} formatValue={(v) => `${Number(v).toFixed(1)}%`} />} />
                <Line type="monotone" dataKey="returningShare" name="Returning share" stroke="#54B78A" strokeWidth={2.4} dot={false} animationDuration={260} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </GlassChartCard>
      </div>

      {/* Interactive Cohort Heatmap — click ANY cell to explain! */}
      <GlassChartCard
        title="How long do new buyers keep coming back?"
        subtitle="Click any colored box to see the exact buyer count and percentage"
        badge={<GlassBadge tone="neutral">Complete months</GlassBadge>}
        controls={
          <GlassFilterPills
            layoutId="coh-win"
            ariaLabel="Number of starting months"
            value={cohortWin}
            onChange={setCohortWin}
            options={[
              { value: "12", label: "12 months" },
              { value: "18", label: "18 months" },
              { value: "24", label: "24 months" },
            ]}
          />
        }
        footer="First = the month a shopper made their first order (100%). Dashes (—) have not happened yet."
      >
        <div className="overflow-x-auto pb-1">
          <table className="w-full min-w-[700px] border-separate border-spacing-1 text-[11px]">
            <thead>
              <tr className="text-[var(--text-secondary)]">
                <th className="px-2 py-1.5 text-left font-semibold">First bought</th>
                <th className="px-2 py-1.5 text-right font-semibold">Buyers</th>
                {Array.from({ length: 12 }).map((_, i) => (
                  <th key={i} className="px-1 py-1.5 text-center font-mono-tech font-medium">
                    {i === 0 ? "First" : `+${i}m`}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {cohorts.map((row) => (
                <tr key={row.cohort}>
                  <td className="px-2 py-1.5 font-mono-tech font-medium text-[var(--text-primary)] whitespace-nowrap">
                    {formatMonthShort(row.cohort)}
                  </td>
                  <td className="px-2 py-1.5 text-right font-mono-tech text-[var(--text-secondary)]">
                    {formatNumber(row.size)}
                  </td>
                  {row.values.map((val, idx) => (
                    <td key={idx} className="p-0">
                      <button
                        type="button"
                        disabled={val === null}
                        onClick={() => {
                          if (val === null) return;
                          openDetail({
                            title: `${formatMonthShort(row.cohort)} group · ${idx === 0 ? "First order month" : `+${idx} months later`}`,
                            category: "Loyalty group snapshot",
                            accent: "cyan",
                            size: "compact",
                            value: `${val.toFixed(1)}%`,
                            valueSub: `${formatNumber(row.counts[idx] ?? 0)} of ${formatNumber(row.size)} buyers`,
                            whatIsIt:
                              idx === 0
                                ? `All ${formatNumber(row.size)} customers whose first confirmed purchase happened in ${formatMonthShort(row.cohort)}.`
                                : `Percentage of those ${formatNumber(row.size)} first-time buyers who came back to place an order exactly ${idx} month(s) later.`,
                            formula: `${row.counts[idx] ?? 0} returning buyers ÷ ${row.size} starting buyers × 100`,
                            period: `Starting month ${formatMonthShort(row.cohort)} (age: +${idx}m)`,
                            source: "reports/customer_cohort_retention_matrix.csv",
                          });
                        }}
                        style={heatStyle(val)}
                        className={`w-full rounded-lg px-1 py-1.5 text-center font-mono-tech transition ${
                          val === null ? "cursor-default" : "cursor-pointer hover:ring-2 hover:ring-[#4F83F1]/45"
                        }`}
                      >
                        {val === null ? "—" : `${val >= 10 || val === 0 ? val.toFixed(0) : val.toFixed(1)}%`}
                      </button>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </GlassChartCard>
    </div>
  );
}
