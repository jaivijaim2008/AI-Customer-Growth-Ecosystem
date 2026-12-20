"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  Calendar,
  ChevronDown,
  DollarSign,
  Download,
  TrendingUp,
} from "lucide-react";
import salesSlice from "@/data/slices/sales.json";
import {
  exportToCsv,
  formatCurrency,
  formatMonthShort,
  formatNumber,
  formatPercent,
} from "@/lib/format";
import {
  ChartTooltip,
  GlassBadge,
  GlassChartCard,
  GlassFilterPills,
  GlassKpiCard,
  GlassTable,
} from "@/components/LiquidGlass";
import { useDetail } from "@/components/DetailPopup";
import { useToast } from "@/components/Toast";
import { DualRangeSlider } from "@/components/RangeSlider";
import type { MonthlyPoint } from "@/types/analytics";

type RangeKey = "6" | "12" | "24" | "36" | "all" | "custom";
type DailyKey = "90" | "180" | "365";

const TOTAL_MONTHS = salesSlice.monthlyAll.length;
const MAX_MONTH_IDX = TOTAL_MONTHS - 1;

export function SalesView() {
  const { openDetail } = useDetail();
  const { showToast } = useToast();
  const [monthRange, setMonthRange] = useState<[number, number]>([
    Math.max(0, MAX_MONTH_IDX - 23),
    MAX_MONTH_IDX,
  ]);
  const [dailyRange, setDailyRange] = useState<DailyKey>("180");
  const [methodOpen, setMethodOpen] = useState(false);

  const range: RangeKey = useMemo(() => {
    const [lo, hi] = monthRange;
    if (hi !== MAX_MONTH_IDX) return "custom";
    const count = hi - lo + 1;
    if (count === TOTAL_MONTHS) return "all";
    if (count === 36) return "36";
    if (count === 24) return "24";
    if (count === 12) return "12";
    if (count === 6) return "6";
    return "custom";
  }, [monthRange]);

  const applyPreset = (preset: RangeKey) => {
    if (preset === "all") setMonthRange([0, MAX_MONTH_IDX]);
    else if (preset === "custom") return;
    else {
      const n = Number(preset);
      setMonthRange([Math.max(0, MAX_MONTH_IDX - (n - 1)), MAX_MONTH_IDX]);
    }
  };

  const filteredMonthly = useMemo(
    () => salesSlice.monthlyAll.slice(monthRange[0], monthRange[1] + 1),
    [monthRange]
  );

  const showForecastBridge = monthRange[1] === MAX_MONTH_IDX;

  const combined = useMemo(() => {
    const hist = filteredMonthly.map((m) => ({
      label: formatMonthShort(m.month),
      raw: m,
      month: m.month,
      gross: m.gross,
      net: m.net,
      returned: m.returned,
      forecast: null as number | null,
      isForecast: false,
    }));
    const last = filteredMonthly[filteredMonthly.length - 1];
    if (showForecastBridge && hist.length > 0 && last) {
      hist[hist.length - 1].forecast = last.gross;
    }

    const fc = showForecastBridge
      ? salesSlice.forecast.map((f) => ({
          label: formatMonthShort(f.month),
          raw: null as MonthlyPoint | null,
          month: f.month,
          gross: null as number | null,
          net: null as number | null,
          returned: null as number | null,
          forecast: f.forecast,
          isForecast: true,
        }))
      : [];
    return [...hist, ...fc];
  }, [filteredMonthly, showForecastBridge]);

  const dailySlice = useMemo(
    () => salesSlice.daily365.slice(-Number(dailyRange)),
    [dailyRange]
  );

  const windowNet = useMemo(
    () => filteredMonthly.reduce((s, m) => s + m.net, 0),
    [filteredMonthly]
  );

  const boundary = formatMonthShort(
    salesSlice.monthlyAll[salesSlice.monthlyAll.length - 1].month
  );
  const fcStart = formatMonthShort(salesSlice.forecast[0].month);
  const fcEnd = formatMonthShort(
    salesSlice.forecast[salesSlice.forecast.length - 1].month
  );

  return (
    <div className="space-y-5">
      {/* KPIs */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <GlassKpiCard
          label="Sales Kept (Selected Period)"
          value={windowNet}
          format={(v) => formatCurrency(v)}
          icon={DollarSign}
          accent="teal"
          meta={`${filteredMonthly.length} complete months (${formatMonthShort(filteredMonthly[0].month)}–${formatMonthShort(filteredMonthly[filteredMonthly.length - 1].month)})`}
          onExplain={() =>
            openDetail({
              title: "Sales Kept (Selected Period)",
              category: "Net revenue",
              accent: "teal",
              value: formatCurrency(windowNet),
              whatIsIt: "Total sales kept after subtracting returned items across your chosen time window.",
              formula: "Sum of (Total Completed Sales − Returned Sales) per month",
              period: `${formatMonthShort(filteredMonthly[0].month)} to ${formatMonthShort(filteredMonthly[filteredMonthly.length - 1].month)}`,
              source: "reports/monthly_sales_summary.csv",
            })
          }
        />
        <GlassKpiCard
          label="Estimated Future Sales"
          value={salesSlice.forecastKpis.nextSixTotal}
          format={(v) => formatCurrency(v)}
          icon={TrendingUp}
          accent="amber"
          badge={{ text: "Estimate", tone: "amber" }}
          meta="Jan–Jun 2027 (before returns)"
          onExplain={() =>
            openDetail({
              title: "Estimated Future Sales (6 Months)",
              category: "Forecast estimate",
              accent: "amber",
              value: formatCurrency(salesSlice.forecastKpis.nextSixTotal),
              valueSub: "Jan–Jun 2027 (before returns)",
              whatIsIt: "Estimated total completed sales over the next six months using Exponential Smoothing.",
              whatItMeans: "Based on past monthly sales trends. Actual revenue can differ substantially — treat this as a planning guide, not a guarantee.",
              stats: salesSlice.forecast.map((f) => ({
                label: f.label,
                value: formatCurrency(f.forecast),
                tone: "amber" as const,
              })),
              period: "January 2027 – June 2027",
              source: "reports/monthly_sales_forecast_next_6_months.csv",
              limitations: [
                "Represents sales BEFORE returns.",
                `Past hold-out test error (WAPE) was ${formatPercent(salesSlice.forecastKpis.wape, 1)}.`,
              ],
            })
          }
        />
        <GlassKpiCard
          label="Sales Prediction Error"
          value={salesSlice.forecastKpis.wape}
          format={(v) => formatPercent(v, 0)}
          icon={Activity}
          accent="coral"
          meta="19 unseen test months"
          onExplain={() =>
            openDetail({
              title: "Sales Prediction Error (WAPE)",
              category: "Accuracy metric",
              accent: "coral",
              value: formatPercent(salesSlice.forecastKpis.wape, 2),
              whatIsIt: "Measures the overall size of prediction misses compared to actual total sales during testing. Lower is better.",
              whatItMeans: `On 19 real past months (${salesSlice.forecastKpis.testStart} to ${salesSlice.forecastKpis.testEnd}), our chosen method missed by an average of ${formatCurrency(salesSlice.forecastKpis.mae)} per month.`,
              formula: "Total absolute error ÷ Total actual sales × 100",
              whyImportant: "Shows honestly how much room for surprise exists around future monthly estimates.",
              stats: [
                { label: "Error % (WAPE)", value: formatPercent(salesSlice.forecastKpis.wape, 2), tone: "coral" },
                { label: "Avg. monthly miss (MAE)", value: formatCurrency(salesSlice.forecastKpis.mae), tone: "amber" },
                { label: "Large-miss score (RMSE)", value: formatCurrency(salesSlice.forecastKpis.rmse), tone: "default" },
                { label: "Training / Test months", value: `${salesSlice.forecastKpis.trainMonths} / ${salesSlice.forecastKpis.testMonths}`, tone: "blue" },
              ],
              source: "reports/forecast_model_comparison.csv",
            })
          }
        />
        <GlassKpiCard
          label="Estimated Monthly Average"
          value={salesSlice.forecastKpis.nextSixAvg}
          format={(v) => formatCurrency(v)}
          icon={Calendar}
          accent="blue"
          meta="Before subtracting returns"
          onExplain={() =>
            openDetail({
              title: "Estimated Monthly Average",
              category: "Forecast estimate",
              accent: "blue",
              value: formatCurrency(salesSlice.forecastKpis.nextSixAvg),
              whatIsIt: "The average estimated gross sales per month across January–June 2027.",
              formula: "Total 6-month estimate ÷ 6 months",
              source: "reports/monthly_sales_forecast_next_6_months.csv",
            })
          }
        />
      </section>

      {/* Main Forecast Chart */}
      <GlassChartCard
        title="How much did we sell — and what might happen next?"
        subtitle="Click any actual or forecast month to inspect full details"
        badge={<GlassBadge tone="amber">Estimates, not guarantees</GlassBadge>}
        controls={
          <div className="flex flex-wrap items-center gap-2">
            <GlassFilterPills
              layoutId="sales-win"
              ariaLabel="Choose time period"
              value={range}
              onChange={applyPreset}
              options={[
                { value: "6", label: "6 mo." },
                { value: "12", label: "1 yr" },
                { value: "24", label: "2 yrs" },
                { value: "36", label: "3 yrs" },
                { value: "all", label: "All" },
              ]}
            />
            <button
              type="button"
              onClick={() => {
                exportToCsv("estimated_future_sales_2027.csv", salesSlice.forecast, [
                  { key: "month", label: "Month" },
                  { key: "label", label: "Period" },
                  { key: "forecast", label: "Estimated Sales Before Returns (USD)" },
                ]);
                showToast("Exported estimated_future_sales_2027.csv");
              }}
              className="glass-btn liquid-glass-subtle inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-[var(--text-primary)]"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>
        }
        footer="December 2026 is excluded because only 18 days were recorded."
      >
        {/* Interactive click-and-drag date range slider */}
        <div className="mb-4 rounded-2xl border border-white/50 bg-white/[0.14] px-4 py-3">
          <DualRangeSlider
            label="Drag to adjust month range"
            min={0}
            max={MAX_MONTH_IDX}
            step={1}
            minSpan={2}
            value={monthRange}
            onChange={setMonthRange}
            formatValue={(idx) =>
              formatMonthShort(salesSlice.monthlyAll[Math.round(idx)]?.month ?? "2019-02")
            }
            accent="blue"
            ariaLabelStart="Start month"
            ariaLabelEnd="End month"
          />
          {!showForecastBridge && (
            <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
              End handle is before Nov 2026 — showing historical actuals only. Drag the right handle to the end to include the Jan–Jun 2027 forecast.
            </p>
          )}
        </div>
        <div className="h-[320px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={combined}
              margin={{ top: 12, right: 16, left: 0, bottom: 4 }}
              onClick={(st) => {
                const p = st?.activePayload?.[0]?.payload as { raw?: MonthlyPoint | null; isForecast?: boolean; month?: string; forecast?: number | null } | undefined;
                if (!p) return;
                if (p.isForecast && p.forecast && p.month) {
                  openDetail({
                    title: `Forecast · ${formatMonthShort(p.month)}`,
                    category: "Estimated future sales",
                    accent: "amber",
                    value: formatCurrency(p.forecast),
                    valueSub: "before returns",
                    whatIsIt: "Estimated completed sales generated by Exponential Smoothing.",
                    whatItMeans: `Because historical prediction error was ${formatPercent(salesSlice.forecastKpis.wape, 1)}, actual revenue may fall meaningfully above or below this estimate.`,
                    period: formatMonthShort(p.month),
                    source: "reports/monthly_sales_forecast_next_6_months.csv",
                    limitations: ["Forecasts are estimates, not guarantees."],
                  });
                } else if (p.raw) {
                  const m = p.raw;
                  openDetail({
                    title: `Actual Sales · ${formatMonthShort(m.month)}`,
                    category: "Observed month",
                    accent: "blue",
                    value: formatCurrency(m.net),
                    valueSub: "sales kept after returns",
                    whatIsIt: "Actual recorded sales results for this completed calendar month.",
                    stats: [
                      { label: "Total sales", value: formatCurrency(m.gross), tone: "blue" },
                      { label: "Returned", value: formatCurrency(m.returned), tone: "coral" },
                      { label: "Sales kept", value: formatCurrency(m.net), tone: "teal" },
                      { label: "Orders completed", value: formatNumber(m.completedOrders), tone: "default" },
                    ],
                    source: "reports/monthly_sales_summary.csv",
                  });
                }
              }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
              <ReferenceArea x1={fcStart} x2={fcEnd} fill="#E6B34D" fillOpacity={0.09} />
              <XAxis dataKey="label" stroke="var(--chart-axis)" fontSize={10} interval={filteredMonthly.length > 60 ? 9 : filteredMonthly.length > 32 ? 4 : filteredMonthly.length > 18 ? 2 : 1} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={(v) => formatCurrency(v, true)} stroke="var(--chart-axis)" fontSize={11} axisLine={false} tickLine={false} width={56} />
              <Tooltip
                cursor={{ stroke: "rgba(31,35,44,0.18)", strokeWidth: 1, strokeDasharray: "3 3" }}
                content={<ChartTooltip formatValue={(v) => formatCurrency(Number(v))} subText={() => "Click point for details"} />}
              />
              <ReferenceLine x={boundary} stroke="#E6B34D" strokeDasharray="4 4" />
              <Line type="monotone" dataKey="gross" name="Total past sales" stroke="#4F83F1" strokeWidth={2.2} dot={false} connectNulls={false} animationDuration={260} />
              <Line type="monotone" dataKey="net" name="Sales kept" stroke="#35B9A1" strokeWidth={2.1} dot={false} connectNulls={false} animationDuration={260} />
              <Line type="monotone" dataKey="forecast" name="Estimated future sales" stroke="#E6B34D" strokeWidth={2.5} strokeDasharray="6 4" dot={{ r: 3.6, fill: "#E6B34D", stroke: "#fff", strokeWidth: 1.2 }} connectNulls={false} animationDuration={280} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </GlassChartCard>

      {/* Daily Trend + Kept vs Returned */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <GlassChartCard
          title="Daily sales trend"
          subtitle="Day-by-day sales ending November 30, 2026"
          controls={
            <GlassFilterPills
              layoutId="sales-daily"
              ariaLabel="Daily window"
              value={dailyRange}
              onChange={setDailyRange}
              options={[
                { value: "90", label: "3 mo." },
                { value: "180", label: "6 mo." },
                { value: "365", label: "1 yr" },
              ]}
            />
          }
        >
          <div className="h-[245px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={dailySlice}
                margin={{ top: 8, right: 10, left: 0, bottom: 4 }}
                onClick={(st) => {
                  const d = st?.activePayload?.[0]?.payload as (typeof dailySlice)[number] | undefined;
                  if (d) {
                    openDetail({
                      title: `Daily Sales · ${d.date}`,
                      category: "Single day",
                      accent: "blue",
                      size: "compact",
                      value: formatCurrency(d.gross),
                      valueSub: "total completed sales",
                      whatIsIt: "Actual sales activity recorded on this calendar date.",
                      stats: [
                        { label: "Returned value", value: formatCurrency(d.returned), tone: "coral" },
                        { label: "Sales kept", value: formatCurrency(d.net), tone: "teal" },
                        { label: "Total orders", value: formatNumber(d.orders), tone: "default" },
                      ],
                      source: "data/processed/daily_sales.parquet",
                    });
                  }
                }}
              >
                <defs>
                  <linearGradient id="pearlDaily" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4F83F1" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#4F83F1" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="date" tickFormatter={(d) => String(d).slice(5)} stroke="var(--chart-axis)" fontSize={10} minTickGap={30} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v) => formatCurrency(v, true)} stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} width={48} />
                <Tooltip content={<ChartTooltip formatValue={(v) => formatCurrency(Number(v))} />} />
                <Area type="monotone" dataKey="gross" name="Daily sales" stroke="#4F83F1" strokeWidth={1.8} fill="url(#pearlDaily)" animationDuration={220} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </GlassChartCard>

        <GlassChartCard
          title="How much revenue was kept vs. returned?"
          subtitle="Teal = kept · Coral = returned (last 12 months of selection)"
        >
          <div className="h-[245px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={filteredMonthly.slice(-12)} margin={{ top: 8, right: 10, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="month" tickFormatter={formatMonthShort} stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v) => formatCurrency(v, true)} stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} width={52} />
                <Tooltip content={<ChartTooltip formatLabel={(l) => formatMonthShort(String(l))} formatValue={(v) => formatCurrency(Number(v))} />} />
                <Bar dataKey="net" stackId="r" name="Sales kept" fill="#35B9A1" animationDuration={240} />
                <Bar dataKey="returned" stackId="r" name="Returned" fill="#ED8290" radius={[5, 5, 0, 0]} animationDuration={240} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassChartCard>
      </div>

      {/* Weekday + Estimation Method Comparison */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <GlassChartCard title="Which days of the week sell best?" subtitle="Average daily sales by weekday">
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={salesSlice.weekday} margin={{ top: 8, right: 10, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="day" tickFormatter={(d) => String(d).slice(0, 3)} stroke="var(--chart-axis)" fontSize={11} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v) => formatCurrency(v, true)} stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} width={48} />
                <Tooltip content={<ChartTooltip formatValue={(v) => formatCurrency(Number(v))} />} />
                <Bar dataKey="avgRevenue" name="Avg. total sales" fill="#9272E8" radius={[6, 6, 0, 0]} maxBarSize={32} animationDuration={240} />
                <Bar dataKey="avgNet" name="Avg. kept" fill="#35B9A1" radius={[6, 6, 0, 0]} maxBarSize={32} animationDuration={240} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassChartCard>

        <GlassChartCard title="How accurate were our estimation methods?" subtitle="Click a bar to explain that method's accuracy score">
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={salesSlice.models}
                layout="vertical"
                margin={{ top: 4, right: 18, left: 8, bottom: 4 }}
                onClick={(st) => {
                  const m = st?.activePayload?.[0]?.payload as (typeof salesSlice.models)[number] | undefined;
                  if (m) {
                    openDetail({
                      title: m.model,
                      category: "Forecast method comparison",
                      accent: m.model === salesSlice.forecastKpis.model ? "mint" : "blue",
                      value: `${m.wape.toFixed(1)}% error`,
                      valueSub: "lower is better",
                      whatIsIt: `One of five forecasting methods tested fairly on the same ${m.testObs} unseen past months.`,
                      stats: [
                        { label: "Overall error (WAPE)", value: formatPercent(m.wape, 2), tone: "coral" },
                        { label: "Avg. monthly miss (MAE)", value: formatCurrency(m.mae), tone: "amber" },
                        { label: "Large-miss score (RMSE)", value: formatCurrency(m.rmse), tone: "default" },
                        { label: "Train / Test months", value: `${m.trainObs} / ${m.testObs}`, tone: "blue" },
                      ],
                      period: `${m.testStart} to ${m.testEnd}`,
                      source: "reports/forecast_model_comparison.csv",
                    });
                  }
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" horizontal={false} />
                <XAxis type="number" tickFormatter={(v) => `${v}%`} stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="model" width={132} stroke="var(--chart-axis)" fontSize={11} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip formatValue={(v) => `${Number(v).toFixed(1)}% error`} subText={() => "Click bar for details"} />} />
                <Bar dataKey="wape" name="Prediction error %" radius={[0, 7, 7, 0]} maxBarSize={22} animationDuration={240} className="cursor-pointer">
                  {salesSlice.models.map((m, idx) => (
                    <Cell key={m.model} fill={idx === 0 ? "#54B78A" : idx === 1 ? "#4F83F1" : "#9272E8"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassChartCard>
      </div>

      {/* Expandable Technical Details */}
      <section className="pearl-surface overflow-hidden rounded-[20px]">
        <button
          type="button"
          onClick={() => setMethodOpen((v) => !v)}
          aria-expanded={methodOpen}
          className="flex w-full items-center justify-between gap-3 px-6 py-4 text-left transition hover:bg-white/[0.16]"
        >
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Technical details (optional)</h2>
            <p className="text-xs text-[var(--text-secondary)]">Full accuracy table across all five forecasting methods</p>
          </div>
          <ChevronDown className={`h-4 w-4 text-[var(--text-secondary)] transition-transform duration-150 ${methodOpen ? "rotate-180" : ""}`} />
        </button>

        <AnimatePresence initial={false}>
          {methodOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.18 }}
              className="overflow-hidden border-t border-[var(--divider)]"
            >
              <div className="p-6">
                <GlassTable>
                  <thead className="bg-white/[0.16] text-[var(--text-secondary)]">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Method</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Overall Error (WAPE)</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Avg. Miss (MAE)</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Large-Miss (RMSE)</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Split</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--divider)] font-mono-tech">
                    {salesSlice.models.map((m, i) => (
                      <tr key={m.model} className="hover:bg-[var(--row-hover)]">
                        <td className="px-4 py-2 font-sans font-medium text-[var(--text-primary)]">
                          {m.model} {i === 0 && <GlassBadge tone="mint">Chosen</GlassBadge>}
                        </td>
                        <td className="px-4 py-2 text-right">{formatPercent(m.wape, 1)}</td>
                        <td className="px-4 py-2 text-right">{formatCurrency(m.mae)}</td>
                        <td className="px-4 py-2 text-right">{formatCurrency(m.rmse)}</td>
                        <td className="px-4 py-2 text-right font-sans text-[var(--text-secondary)]">{m.trainObs} train / {m.testObs} test</td>
                      </tr>
                    ))}
                  </tbody>
                </GlassTable>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    </div>
  );
}
