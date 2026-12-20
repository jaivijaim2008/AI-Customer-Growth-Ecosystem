"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Repeat,
  Search,
  UserCheck,
  Users,
} from "lucide-react";
import customersSlice from "@/data/slices/customers.json";
import { formatCurrency, formatNumber, formatPercent } from "@/lib/format";
import {
  GROUP_DESC,
  labelCountry,
  labelGroup,
  labelSource,
  visibleCountryOptions,
} from "@/lib/labels";
import {
  ActiveFilterChips,
  ChartTooltip,
  EmptyGlassState,
  FilterChipItem,
  FilterInfoButton,
  GlassBadge,
  GlassChartCard,
  GlassDropdown,
  GlassFilterPills,
  GlassKpiCard,
  GlassTable,
} from "@/components/LiquidGlass";
import { useDetail } from "@/components/DetailPopup";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { DualRangeSlider } from "@/components/RangeSlider";

const CUST_MIN_SPEND = 1000;
const CUST_MAX_SPEND = 1720;

type SortKey = "rank" | "frequency" | "recency" | "historicalValue";
const PAGE_SIZE = 10;

export function CustomersView() {
  const { openDetail } = useDetail();
  const params = useSearchParams();
  const [groupFilter, setGroupFilter] = useState<"all" | "0" | "1">("all");
  const [countryFilter, setCountryFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 160);
  const [spendRange, setSpendRange] = useState<[number, number]>([CUST_MIN_SPEND, CUST_MAX_SPEND]);
  const [sortKey, setSortKey] = useState<SortKey>("rank");
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);

  useEffect(() => {
    const cl = params.get("cluster");
    if (cl === "0" || cl === "1") setGroupFilter(cl);
    const q = params.get("q");
    if (q) setSearch(q);
  }, [params]);

  const countryOptions = useMemo(
    () => [
      { value: "all", label: "All countries" },
      ...visibleCountryOptions(customersSlice.countries),
    ],
    []
  );

  const sourceOptions = useMemo(
    () => [
      { value: "all", label: "All channels" },
      ...customersSlice.sources.map((s) => ({ value: s, label: labelSource(s) })),
    ],
    []
  );

  /*
   * IMPORTANT FIX:
   * Compare BOTH Customer Group A and Group B using ONLY country + channel filters,
   * so selecting Group B NEVER turns Group A into zero in comparison charts!
   */
  const bothGroups = useMemo(() => {
    const baseCube = customersSlice.customerCube.filter((r) => {
      if (countryFilter !== "all" && r.country !== countryFilter) return false;
      if (sourceFilter !== "all" && r.source !== sourceFilter) return false;
      return true;
    });

    const summarize = (id: number) => {
      const rows = baseCube.filter((r) => r.cluster === id);
      const buyers = rows.reduce((s, r) => s + r.buyers, 0);
      const repeatBuyers = rows.reduce((s, r) => s + r.repeatBuyers, 0);
      const totalValue = rows.reduce((s, r) => s + r.totalValue, 0);
      const sumRec = rows.reduce((s, r) => s + r.sumRecency, 0);
      const sumFreq = rows.reduce((s, r) => s + r.sumFrequency, 0);
      return {
        cluster: id,
        name: labelGroup(id),
        desc: GROUP_DESC[String(id)],
        buyers,
        repeatBuyers,
        totalValue,
        avgRecency: buyers ? sumRec / buyers : 0,
        avgFrequency: buyers ? sumFreq / buyers : 0,
        avgValue: buyers ? totalValue / buyers : 0,
        color: id === 1 ? "#20BDD6" : "#9272E8",
      };
    };

    const gA = summarize(0);
    const gB = summarize(1);
    const allBuyers = gA.buyers + gB.buyers;
    return { gA, gB, allBuyers };
  }, [countryFilter, sourceFilter]);

  /* KPI aggregation respects ALL active filters (group + country + channel) */
  const kpiAgg = useMemo(() => {
    const activeRows =
      groupFilter === "0"
        ? [bothGroups.gA]
        : groupFilter === "1"
        ? [bothGroups.gB]
        : [bothGroups.gA, bothGroups.gB];

    const nb = customersSlice.nonBuyerCube
      .filter((r) => {
        if (countryFilter !== "all" && r.country !== countryFilter) return false;
        if (sourceFilter !== "all" && r.source !== sourceFilter) return false;
        return true;
      })
      .reduce((s, r) => s + r.nonBuyers, 0);

    const buyers = activeRows.reduce((s, r) => s + r.buyers, 0);
    const repeatBuyers = activeRows.reduce((s, r) => s + r.repeatBuyers, 0);
    const totalValue = activeRows.reduce((s, r) => s + r.totalValue, 0);
    const sumRec = activeRows.reduce((s, r) => s + r.avgRecency * r.buyers, 0);
    const sumFreq = activeRows.reduce((s, r) => s + r.avgFrequency * r.buyers, 0);

    return {
      totalCustomers: groupFilter === "all" ? buyers + nb : buyers,
      buyers,
      repeatBuyers,
      repeatPct: buyers ? (100 * repeatBuyers) / buyers : 0,
      avgValue: buyers ? totalValue / buyers : 0,
      totalValue,
      avgRecency: buyers ? sumRec / buyers : 0,
      avgFrequency: buyers ? sumFreq / buyers : 0,
    };
  }, [bothGroups, groupFilter, countryFilter, sourceFilter]);

  const filterScopeText = [
    groupFilter === "all" ? "All buyers" : labelGroup(groupFilter),
    countryFilter === "all" ? "All countries" : labelCountry(countryFilter),
    sourceFilter === "all" ? "All channels" : labelSource(sourceFilter),
  ].join(" · ");

  const pieData = [bothGroups.gA, bothGroups.gB];

  const comparisonBarData = [
    {
      metric: "Avg. Spending ($)",
      a: Number(bothGroups.gA.avgValue.toFixed(0)),
      b: Number(bothGroups.gB.avgValue.toFixed(0)),
    },
    {
      metric: "Days Since Last Order",
      a: Number(bothGroups.gA.avgRecency.toFixed(0)),
      b: Number(bothGroups.gB.avgRecency.toFixed(0)),
    },
  ];

  const valueDistChart = useMemo(() => {
    const map = new Map<string, number>();
    customersSlice.valueDist.forEach((r) => {
      if (groupFilter !== "all" && String(r.cluster) !== groupFilter) return;
      map.set(r.bin, (map.get(r.bin) ?? 0) + r.customers);
    });
    return Array.from(map.entries()).map(([bin, customers]) => ({ bin, customers }));
  }, [groupFilter]);

  const freqDistChart = useMemo(() => {
    const map = new Map<string, number>();
    customersSlice.freqDist.forEach((r) => {
      if (groupFilter !== "all" && String(r.cluster) !== groupFilter) return;
      map.set(r.bucket, (map.get(r.bucket) ?? 0) + r.buyers);
    });
    return Array.from(map.entries()).map(([bucket, buyers]) => ({ bucket, buyers }));
  }, [groupFilter]);

  const scatterSplit = useMemo(
    () => ({
      s0: customersSlice.rfmScatter.filter((p) => p.cluster === 0),
      s1: customersSlice.rfmScatter.filter((p) => p.cluster === 1),
    }),
    []
  );

  const filteredTop = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const list = customersSlice.topHistoricalCustomers.filter((c) => {
      if (groupFilter !== "all" && String(c.cluster) !== groupFilter) return false;
      if (countryFilter !== "all" && c.country !== countryFilter) return false;
      if (sourceFilter !== "all" && c.trafficSource !== sourceFilter) return false;
      if (c.historicalValue < spendRange[0] || c.historicalValue > spendRange[1]) return false;
      if (q) {
        return `${c.customerId} ${labelCountry(c.country)} ${labelSource(c.trafficSource)}`
          .toLowerCase()
          .includes(q);
      }
      return true;
    });
    list.sort((a, b) => (sortAsc ? a[sortKey] - b[sortKey] : b[sortKey] - a[sortKey]));
    return list;
  }, [groupFilter, countryFilter, sourceFilter, spendRange, debouncedSearch, sortKey, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filteredTop.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filteredTop.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const chips: FilterChipItem[] = [];
  if (groupFilter !== "all") {
    chips.push({ key: "group", label: labelGroup(groupFilter), onRemove: () => setGroupFilter("all") });
  }
  if (countryFilter !== "all") {
    chips.push({ key: "country", label: labelCountry(countryFilter), onRemove: () => setCountryFilter("all") });
  }
  if (sourceFilter !== "all") {
    chips.push({ key: "source", label: labelSource(sourceFilter), onRemove: () => setSourceFilter("all") });
  }
  if (spendRange[0] > CUST_MIN_SPEND || spendRange[1] < CUST_MAX_SPEND) {
    chips.push({
      key: "spend",
      label: `$${spendRange[0].toLocaleString()}–$${spendRange[1].toLocaleString()}`,
      onRemove: () => setSpendRange([CUST_MIN_SPEND, CUST_MAX_SPEND]),
    });
  }
  if (search.trim()) {
    chips.push({ key: "q", label: `"${search.trim()}"`, onRemove: () => setSearch("") });
  }

  const clearAll = () => {
    setGroupFilter("all");
    setCountryFilter("all");
    setSourceFilter("all");
    setSpendRange([CUST_MIN_SPEND, CUST_MAX_SPEND]);
    setSearch("");
    setPage(1);
  };

  const toggleSort = (k: SortKey) => {
    if (sortKey === k) setSortAsc((v) => !v);
    else {
      setSortKey(k);
      setSortAsc(k === "rank" || k === "recency");
    }
  };

  const openGroupPopup = (g: typeof bothGroups.gA) => {
    const shareOfBuyers = bothGroups.allBuyers ? (100 * g.buyers) / bothGroups.allBuyers : 0;
    const totalAll = bothGroups.gA.totalValue + bothGroups.gB.totalValue;
    const shareOfSpend = totalAll ? (100 * g.totalValue) / totalAll : 0;
    openDetail({
      title: g.name,
      category: "Customer group",
      accent: g.cluster === 1 ? "cyan" : "violet",
      size: "drawer",
      value: formatNumber(g.buyers),
      valueSub: `${shareOfBuyers.toFixed(1)}% of buyers in current country/channel`,
      whatIsIt:
        g.cluster === 1
          ? "More active buyers who order more frequently, spend more money, and returned more recently."
          : "Occasional buyers who typically purchase once and spend less.",
      whatItMeans: `In the current country & channel view, ${g.name} generated ${formatCurrency(g.totalValue)} (${shareOfSpend.toFixed(1)}% of spending).`,
      formula: "Grouped automatically by how recently, how often, and how much each customer spent.",
      stats: [
        { label: "Buyers", value: formatNumber(g.buyers), tone: g.cluster === 1 ? "cyan" : "violet" },
        { label: "Share of spending", value: formatPercent(shareOfSpend, 1), tone: "mint" },
        { label: "Total previous spend", value: formatCurrency(g.totalValue), tone: "blue" },
        { label: "Avg. previous spend", value: formatCurrency(g.avgValue), tone: "teal" },
        { label: "Avg. orders each", value: g.avgFrequency.toFixed(2), tone: "default" },
        { label: "Avg. days since last", value: `${Math.round(g.avgRecency)} days`, tone: "amber" },
      ],
      filterScope: `${countryFilter === "all" ? "All countries" : labelCountry(countryFilter)} · ${sourceFilter === "all" ? "All channels" : labelSource(sourceFilter)}`,
      source: "data/processed/customer_segments.parquet & customer_historical_value_profiles.parquet",
      limitations: [
        "Groups describe past purchasing behaviour — not guaranteed future loyalty.",
      ],
    });
  };

  return (
    <div className="space-y-5">
      {/* Filters */}
      <div className="liquid-glass rounded-[20px] p-3.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1">
              <GlassFilterPills
                layoutId="cust-grp"
                ariaLabel="Choose a customer group"
                value={groupFilter}
                onChange={(v) => {
                  setGroupFilter(v);
                  setPage(1);
                }}
                options={[
                  { value: "all", label: "All buyers" },
                  { value: "0", label: "Customer Group A" },
                  { value: "1", label: "Customer Group B" },
                ]}
              />
              <FilterInfoButton
                title="Customer group filter"
                accent="violet"
                whatIsIt="Filters the top KPI cards, spending distribution, and top-buyers table to one group."
                whatItMeans="The Group A vs. Group B comparison chart intentionally keeps BOTH groups visible so you can always compare them side by side."
              />
            </div>

            <div className="flex items-center gap-1">
              <GlassDropdown
                ariaLabel="Filter by country"
                value={countryFilter}
                onChange={(v) => {
                  setCountryFilter(v);
                  setPage(1);
                }}
                options={countryOptions}
              />
              <GlassDropdown
                ariaLabel="Where customers found us"
                value={sourceFilter}
                onChange={(v) => {
                  setSourceFilter(v);
                  setPage(1);
                }}
                options={sourceOptions}
              />
              <FilterInfoButton
                title="Country & discovery channel filters"
                whatIsIt="Filters customers by their recorded country and where they first found the store."
                whatItMeans="All KPI totals, customer group counts, and the top-buyers table update together using real records."
              />
            </div>
          </div>

          <GlassBadge tone="neutral">Previous spending only</GlassBadge>
        </div>
        <ActiveFilterChips chips={chips} onClearAll={clearAll} />
      </div>

      {/* KPIs */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <GlassKpiCard
          label={groupFilter === "all" ? "Customer Accounts" : `${labelGroup(groupFilter)} Buyers`}
          value={kpiAgg.totalCustomers}
          format={(v) => formatNumber(v)}
          icon={Users}
          accent="violet"
          meta={groupFilter === "all" ? "Includes accounts without orders" : "Filtered group only"}
          onExplain={() =>
            openDetail({
              title: "Customer Accounts",
              category: "Customer base",
              accent: "violet",
              value: formatNumber(kpiAgg.totalCustomers),
              whatIsIt: "Total customer accounts matching your active filters.",
              whatItMeans:
                groupFilter === "all"
                  ? "Includes both paying buyers and accounts with no confirmed purchase."
                  : `Shows only buying customers inside ${labelGroup(groupFilter)}.`,
              filterScope: filterScopeText,
              source: "data/processed/customer_segments.parquet",
            })
          }
        />
        <GlassKpiCard
          label="People Who Purchased"
          value={kpiAgg.buyers}
          format={(v) => formatNumber(v)}
          icon={UserCheck}
          accent="blue"
          meta={`Avg. ${kpiAgg.avgFrequency.toFixed(1)} orders each`}
          onExplain={() =>
            openDetail({
              title: "People Who Purchased",
              category: "Buying customers",
              accent: "blue",
              value: formatNumber(kpiAgg.buyers),
              whatIsIt: "Unique customers who completed at least one qualifying purchase.",
              stats: [
                { label: "Total previous spending", value: formatCurrency(kpiAgg.totalValue), tone: "mint" },
                { label: "Average orders each", value: kpiAgg.avgFrequency.toFixed(2), tone: "blue" },
              ],
              filterScope: filterScopeText,
              source: "data/processed/customer_segments.parquet",
            })
          }
        />
        <GlassKpiCard
          label="Came Back to Buy Again"
          value={kpiAgg.repeatBuyers}
          format={(v) => formatNumber(v)}
          icon={Repeat}
          accent="cyan"
          badge={{ text: formatPercent(kpiAgg.repeatPct, 1), tone: "mint" }}
          onExplain={() =>
            openDetail({
              title: "Repeat Buyers",
              category: "Customer loyalty",
              accent: "cyan",
              value: formatNumber(kpiAgg.repeatBuyers),
              valueSub: `${kpiAgg.repeatPct.toFixed(1)}% of buyers in scope`,
              whatIsIt: "Customers who returned and placed more than one order.",
              formula: "Repeat buyers ÷ People who purchased × 100",
              whyImportant: "Repeat customers spend significantly more over time than one-time shoppers.",
              filterScope: filterScopeText,
              source: "data/processed/customer_historical_value_profiles.parquet",
            })
          }
        />
        <GlassKpiCard
          label="Average Previous Spending"
          value={kpiAgg.avgValue}
          format={(v) => formatCurrency(v)}
          icon={CreditCard}
          accent="mint"
          meta={`Avg. gap: ${formatNumber(kpiAgg.avgRecency)} days`}
          onExplain={() =>
            openDetail({
              title: "Average Previous Spending",
              category: "Historical value",
              accent: "mint",
              value: formatCurrency(kpiAgg.avgValue),
              whatIsIt: "The average total amount already spent by each buying customer in this filter scope.",
              formula: "Total previous spending ÷ Number of buying customers",
              whyImportant: "Measures realized past spend — never confused with uncertain future predictions.",
              stats: [
                { label: "Total spend in scope", value: formatCurrency(kpiAgg.totalValue), tone: "mint" },
                { label: "Avg. days since last", value: `${Math.round(kpiAgg.avgRecency)} days`, tone: "amber" },
              ],
              filterScope: filterScopeText,
              source: "data/processed/customer_historical_value_profiles.parquet",
              limitations: ["Not a prediction of future lifetime value or profit."],
            })
          }
        />
      </section>

      {/* Row 1: BOTH Groups Always Visible for Honest Comparison! */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <GlassChartCard
          className="xl:col-span-5"
          title="How are customers grouped?"
          subtitle="Both groups shown · click a slice to highlight or explain"
          onExplain={() =>
            openDetail({
              title: "Customer Group Split",
              category: "Chart guide",
              accent: "violet",
              whatIsIt:
                "Shows the exact buyer counts in Customer Group A and Customer Group B within your selected country and channel.",
              whatItMeans:
                "Both slices remain visible even when one group is selected in the top filter so comparisons never turn into zero.",
              source: "data/processed/customer_segments.parquet",
            })
          }
        >
          <div className="relative h-[205px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  dataKey="buyers"
                  nameKey="name"
                  innerRadius={56}
                  outerRadius={82}
                  paddingAngle={4}
                  stroke="rgba(255,255,255,0.8)"
                  strokeWidth={2}
                  animationDuration={260}
                  className="cursor-pointer outline-none"
                  onClick={(entry) => {
                    const target = entry?.cluster === 1 ? bothGroups.gB : bothGroups.gA;
                    openGroupPopup(target);
                  }}
                >
                  {pieData.map((d) => {
                    const dimmed =
                      groupFilter !== "all" && String(d.cluster) !== groupFilter;
                    return (
                      <Cell
                        key={d.name}
                        fill={d.color}
                        fillOpacity={dimmed ? 0.25 : 1}
                      />
                    );
                  })}
                </Pie>
                <Tooltip content={<ChartTooltip formatValue={(v) => `${formatNumber(Number(v))} buyers`} subText={() => "Click slice to explain"} />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-mono-tech text-lg font-semibold text-[var(--text-primary)]">
                {formatNumber(bothGroups.allBuyers, true)}
              </span>
              <span className="text-[11px] text-[var(--text-secondary)]">both groups</span>
            </div>
          </div>

          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
            {[bothGroups.gA, bothGroups.gB].map((g) => {
              const selected = groupFilter === String(g.cluster);
              return (
                <button
                  key={g.cluster}
                  type="button"
                  onClick={() => openGroupPopup(g)}
                  className={`rounded-xl border p-3 text-left transition active:scale-[0.98] ${
                    selected
                      ? "border-white/72 bg-white/36 shadow-sm"
                      : "border-white/45 bg-white/[0.12] hover:bg-white/[0.24]"
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-primary)]">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: g.color }} />
                    {g.name}
                  </span>
                  <p className="mt-1 font-mono-tech text-sm font-semibold text-[var(--text-primary)]">
                    {formatNumber(g.buyers)}
                  </p>
                  <p className="text-[10.5px] text-[var(--text-secondary)]">{g.desc}</p>
                </button>
              );
            })}
          </div>
        </GlassChartCard>

        <GlassChartCard
          className="xl:col-span-7"
          title="Group A vs. Group B comparison"
          subtitle="Always shows actual values for BOTH groups in your selected country & channel"
          badge={<GlassBadge tone="cyan">Both groups compared</GlassBadge>}
          onExplain={() =>
            openDetail({
              title: "Group A vs. Group B Comparison",
              category: "Chart guide",
              accent: "cyan",
              whatIsIt:
                "Compares average previous spending and average days since the last order across Customer Group A and Group B.",
              whatItMeans:
                "Both groups stay visible even if you filter the page to a single group, preventing misleading zero bars.",
              stats: [
                { label: "Group A avg. spend", value: formatCurrency(bothGroups.gA.avgValue), tone: "violet" },
                { label: "Group B avg. spend", value: formatCurrency(bothGroups.gB.avgValue), tone: "cyan" },
                { label: "Group A days since last", value: `${Math.round(bothGroups.gA.avgRecency)}d`, tone: "violet" },
                { label: "Group B days since last", value: `${Math.round(bothGroups.gB.avgRecency)}d`, tone: "cyan" },
              ],
              source: "data/processed/customer_segments.parquet",
            })
          }
        >
          <div className="h-[275px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={comparisonBarData}
                margin={{ top: 10, right: 16, left: 0, bottom: 8 }}
                onClick={() => openGroupPopup(bothGroups.gB)}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="metric" stroke="var(--chart-axis)" fontSize={11} axisLine={false} tickLine={false} />
                <YAxis stroke="var(--chart-axis)" fontSize={11} axisLine={false} tickLine={false} width={52} />
                <Tooltip content={<ChartTooltip formatValue={(v) => formatNumber(Number(v))} />} />
                <Bar
                  dataKey="a"
                  name="Customer Group A"
                  fill="#9272E8"
                  fillOpacity={groupFilter === "1" ? 0.55 : 0.95}
                  radius={[8, 8, 0, 0]}
                  maxBarSize={56}
                  animationDuration={260}
                  className="cursor-pointer"
                />
                <Bar
                  dataKey="b"
                  name="Customer Group B"
                  fill="#20BDD6"
                  fillOpacity={groupFilter === "0" ? 0.55 : 0.95}
                  radius={[8, 8, 0, 0]}
                  maxBarSize={56}
                  animationDuration={260}
                  className="cursor-pointer"
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassChartCard>
      </div>

      {/* Row 2: Spending Distribution & 10 Tiers */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <GlassChartCard
          title="How much do customers typically spend?"
          subtitle={`Buyers by spending range · ${groupFilter === "all" ? "All buyers" : labelGroup(groupFilter)}`}
          onExplain={() =>
            openDetail({
              title: "Spending Distribution",
              category: "Chart guide",
              accent: "blue",
              whatIsIt: "Groups buyers into dollar bands based on their previous total spending.",
              whatItMeans: "Shows where most shoppers fall instead of relying only on one overall average.",
              source: "data/processed/customer_historical_value_profiles.parquet",
            })
          }
        >
          <div className="h-[245px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={valueDistChart}
                margin={{ top: 8, right: 10, left: 0, bottom: 4 }}
                onClick={(st) => {
                  const p = st?.activePayload?.[0]?.payload as { bin: string; customers: number } | undefined;
                  if (p) {
                    openDetail({
                      title: `Spending band: ${p.bin}`,
                      category: "Buyer count",
                      accent: "blue",
                      size: "compact",
                      value: `${formatNumber(p.customers)} buyers`,
                      whatIsIt: `Customers whose previous spending falls inside ${p.bin}.`,
                      filterScope: groupFilter === "all" ? "All buyers" : labelGroup(groupFilter),
                      source: "data/processed/customer_historical_value_profiles.parquet",
                    });
                  }
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="bin" stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v) => formatNumber(v, true)} stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} width={46} />
                <Tooltip content={<ChartTooltip formatValue={(v) => `${formatNumber(Number(v))} buyers`} />} />
                <Bar dataKey="customers" name="Buyers" fill="#4F83F1" radius={[6, 6, 0, 0]} animationDuration={240} className="cursor-pointer" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassChartCard>

        <GlassChartCard
          title="Spending from lowest to highest buyers"
          subtitle="All 66,088 buyers split into 10 equal groups (10 = highest spenders)"
          footer={`Top 10% of buyers generate ${formatPercent(customersSlice.deciles[9].valueShare, 1)} of all previous spending.`}
        >
          <div className="h-[245px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={customersSlice.deciles}
                margin={{ top: 8, right: 10, left: 0, bottom: 4 }}
                onClick={(st) => {
                  const d = st?.activePayload?.[0]?.payload as (typeof customersSlice.deciles)[number] | undefined;
                  if (d) {
                    openDetail({
                      title: `Spending tier ${d.decile} of 10`,
                      category: "Buyer spending tier",
                      accent: d.decile >= 9 ? "cyan" : "violet",
                      value: formatCurrency(d.avgValue),
                      valueSub: "average previous spend",
                      whatIsIt: `One-tenth of all buying customers ranked from lowest (tier 1) to highest (tier 10) previous spending.`,
                      stats: [
                        { label: "Buyers in tier", value: formatNumber(d.customers), tone: "blue" },
                        { label: "Share of all spending", value: formatPercent(d.valueShare, 1), tone: "mint" },
                        { label: "Median spend", value: formatCurrency(d.medianValue), tone: "default" },
                        { label: "Avg. orders", value: d.avgFrequency.toFixed(2), tone: "default" },
                      ],
                      source: "reports/customer_value_deciles.csv",
                    });
                  }
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="decile" stroke="var(--chart-axis)" fontSize={11} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v) => formatCurrency(v, true)} stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} width={50} />
                <Tooltip content={<ChartTooltip formatLabel={(d) => `Tier ${d} of 10`} formatValue={(v) => formatCurrency(Number(v))} subText={() => "Click bar for details"} />} />
                <Bar dataKey="avgValue" name="Average spend" radius={[6, 6, 0, 0]} animationDuration={240} className="cursor-pointer">
                  {customersSlice.deciles.map((d) => (
                    <Cell key={d.decile} fill={d.decile >= 9 ? "#20BDD6" : "#9272E8"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassChartCard>
      </div>

      {/* Row 3: Concentration + Frequency + Buying Habit Scatter */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <GlassChartCard
          title="How concentrated is revenue?"
          subtitle="Share of buyers behind each share of sales"
        >
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={customersSlice.concentration} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="valueShare" tickFormatter={(v) => `${v}%`} stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v) => `${v}%`} stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} width={40} />
                <Tooltip content={<ChartTooltip formatLabel={(l) => `To reach ${l}% of sales`} formatValue={(v) => `${Number(v).toFixed(1)}% of buyers`} />} />
                <Bar dataKey="populationShare" name="Share of buyers" fill="#35B9A1" radius={[6, 6, 0, 0]} animationDuration={240} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassChartCard>

        <GlassChartCard
          title="How many times did buyers order?"
          subtitle={`Buyers by order count · ${groupFilter === "all" ? "All buyers" : labelGroup(groupFilter)}`}
        >
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={freqDistChart} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="bucket" stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v) => formatNumber(v, true)} stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} width={44} />
                <Tooltip content={<ChartTooltip formatValue={(v) => `${formatNumber(Number(v))} buyers`} />} />
                <Bar dataKey="buyers" name="Buyers" fill="#54B78A" radius={[6, 6, 0, 0]} animationDuration={240} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassChartCard>

        <GlassChartCard
          title="Customer buying behaviour map"
          subtitle="Days since last order vs. spend (both groups shown)"
        >
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                <XAxis type="number" dataKey="recency" unit="d" stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} />
                <YAxis type="number" dataKey="monetary" tickFormatter={(v) => `$${v}`} stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} width={44} />
                <ZAxis range={[26, 26]} />
                <Tooltip content={<ChartTooltip formatValue={(v, item) => (item.dataKey === "monetary" ? formatCurrency(Number(v)) : `${v} days ago`)} />} />
                <Scatter name="Customer Group A" data={scatterSplit.s0} fill="#9272E8" fillOpacity={groupFilter === "1" ? 0.2 : 0.72} isAnimationActive={false} />
                <Scatter name="Customer Group B" data={scatterSplit.s1} fill="#20BDD6" fillOpacity={groupFilter === "0" ? 0.2 : 0.85} isAnimationActive={false} />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </GlassChartCard>
      </div>

      {/* Top Historical Customers Table */}
      <GlassChartCard
        title="Highest-spending customers (past purchases)"
        subtitle="Click any row for a full explanation of that buyer"
        controls={
          <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
            <div className="liquid-glass-subtle w-full rounded-xl px-3 py-1.5 sm:w-auto">
              <DualRangeSlider
                label="Past spend"
                min={CUST_MIN_SPEND}
                max={CUST_MAX_SPEND}
                step={20}
                minSpan={40}
                value={spendRange}
                onChange={(next) => {
                  setSpendRange(next);
                  setPage(1);
                }}
                formatValue={(v) => `$${v.toLocaleString()}`}
                accent="violet"
                ariaLabelStart="Minimum past spend"
                ariaLabelEnd="Maximum past spend"
              />
            </div>
            <label className="relative w-full sm:w-auto">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search country or account..."
                aria-label="Search customers by country or account ID"
                className="liquid-glass-subtle w-full rounded-xl py-2 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none sm:w-52 sm:py-1.5"
              />
            </label>
          </div>
        }
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              {filteredTop.length === 0
                ? "0 matching buyers"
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
          <EmptyGlassState message="No buyers match these filters." onReset={clearAll} />
        ) : (
          <GlassTable>
            <thead className="bg-white/[0.16] text-[var(--text-secondary)]">
              <tr>
                <th className="px-4 py-2.5 font-semibold">
                  <button type="button" onClick={() => toggleSort("rank")} className="inline-flex items-center gap-1">
                    Rank <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-2.5 font-semibold">Customer group</th>
                <th className="px-4 py-2.5 font-semibold">Country</th>
                <th className="px-4 py-2.5 font-semibold">Where they found us</th>
                <th className="px-4 py-2.5 font-semibold text-right">
                  <button type="button" onClick={() => toggleSort("frequency")} className="inline-flex items-center gap-1">
                    Orders <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-2.5 font-semibold text-right">
                  <button type="button" onClick={() => toggleSort("recency")} className="inline-flex items-center gap-1">
                    Last order <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-2.5 font-semibold text-right">
                  <button type="button" onClick={() => toggleSort("historicalValue")} className="inline-flex items-center gap-1">
                    Previous spend <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--divider)]">
              {pageRows.map((c) => (
                <tr
                  key={c.customerId}
                  onClick={() =>
                    openDetail({
                      title: `Top buyer #${c.rank}`,
                      category: "Past customer record",
                      accent: c.cluster === 1 ? "cyan" : "violet",
                      value: formatCurrency(c.historicalValue),
                      valueSub: "previous total spending",
                      whatIsIt: `Historical purchasing summary for account reference ${c.customerId}.`,
                      whatItMeans: `This buyer placed ${c.frequency} order(s) averaging ${formatCurrency(c.avgOrderValue)} each.`,
                      stats: [
                        { label: "Customer group", value: labelGroup(c.cluster), tone: c.cluster === 1 ? "cyan" : "violet" },
                        { label: "Spending tier", value: `Tier ${c.decile} of 10`, tone: "blue" },
                        { label: "Country", value: labelCountry(c.country), tone: "default" },
                        { label: "Where they found us", value: labelSource(c.trafficSource), tone: "default" },
                        { label: "Orders placed", value: String(c.frequency), tone: "default" },
                        { label: "Last purchase", value: `${c.recency} days ago`, tone: "amber" },
                      ],
                      source: "reports/top_100_customers_by_historical_value.csv",
                      limitations: ["Reflects past spending only, not future predicted value."],
                    })
                  }
                  className="cursor-pointer transition hover:bg-[var(--row-hover)]"
                >
                  <td className="px-4 py-2.5 font-medium text-[var(--text-primary)]">Top buyer #{c.rank}</td>
                  <td className="px-4 py-2.5">
                    <GlassBadge tone={c.cluster === 1 ? "cyan" : "violet"}>{labelGroup(c.cluster)}</GlassBadge>
                  </td>
                  <td className="px-4 py-2.5 text-[var(--text-secondary)]">{labelCountry(c.country)}</td>
                  <td className="px-4 py-2.5 text-[var(--text-secondary)]">{labelSource(c.trafficSource)}</td>
                  <td className="px-4 py-2.5 text-right font-mono-tech">{c.frequency}</td>
                  <td className="px-4 py-2.5 text-right font-mono-tech text-[var(--text-secondary)]">{c.recency}d ago</td>
                  <td className="px-4 py-2.5 text-right font-mono-tech font-semibold text-[#2D855E]">{formatCurrency(c.historicalValue)}</td>
                </tr>
              ))}
            </tbody>
          </GlassTable>
        )}
      </GlassChartCard>
    </div>
  );
}
