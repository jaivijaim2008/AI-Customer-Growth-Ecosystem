"use client";

import React, { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ArrowUpDown,
  Boxes,
  ChevronLeft,
  ChevronRight,
  Clock,
  DollarSign,
  Info,
  PackageCheck,
  Search,
  TrendingUp,
  Warehouse,
} from "lucide-react";
import inventorySlice from "@/data/slices/inventory.json";
import { formatCurrency, formatNumber, formatPercent } from "@/lib/format";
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

type SortCol =
  | "availableUnits"
  | "costValue"
  | "avgAge"
  | "recentSold"
  | "velocity"
  | "coverage";

type DemandWindow = "30" | "90";
type StockMetric = "units" | "cost";

const AGE_COLORS: Record<string, string> = {
  "0-30": "#54B78A",
  "31-60": "#20BDD6",
  "61-90": "#E6B34D",
  "90+": "#ED8290",
};

const AGE_LABELS: Record<string, string> = {
  "0-30": "0–30 days",
  "31-60": "31–60 days",
  "61-90": "61–90 days",
  "90+": "More than 90 days",
};

const INSIGHT_TONES: Record<string, { border: string; bg: string; dot: string }> = {
  blue: { border: "#4F83F1", bg: "rgba(79,131,241,0.08)", dot: "#4F83F1" },
  cyan: { border: "#20BDD6", bg: "rgba(32,189,214,0.08)", dot: "#20BDD6" },
  violet: { border: "#9272E8", bg: "rgba(146,114,232,0.08)", dot: "#9272E8" },
  amber: { border: "#E6B34D", bg: "rgba(230,179,77,0.10)", dot: "#C98E1F" },
  coral: { border: "#ED8290", bg: "rgba(237,130,144,0.09)", dot: "#D45669" },
  teal: { border: "#35B9A1", bg: "rgba(53,185,161,0.09)", dot: "#1C8C77" },
};

const PAGE_SIZE = 10;

export function InventoryView() {
  const { openDetail } = useDetail();

  const [deptFilter, setDeptFilter] = useState("all");
  const [catFilter, setCatFilter] = useState("all");
  const [dcFilter, setDcFilter] = useState("all");
  const [ageFilter, setAgeFilter] = useState("all");
  const [demandWindow, setDemandWindow] = useState<DemandWindow>("90");
  const [stockMetric, setStockMetric] = useState<StockMetric>("units");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 160);
  const [sortBy, setSortBy] = useState<SortCol>("costValue");
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);

  const isFiltered =
    deptFilter !== "all" ||
    catFilter !== "all" ||
    dcFilter !== "all" ||
    ageFilter !== "all";

  const centerMap = useMemo(() => {
    const m = new Map<number, (typeof inventorySlice.centers)[number]>();
    for (const c of inventorySlice.centers) m.set(c.id, c);
    return m;
  }, []);

  const filteredCube = useMemo(() => {
    return inventorySlice.cube.filter((r) => {
      if (deptFilter !== "all" && r.dept !== deptFilter) return false;
      if (catFilter !== "all" && r.cat !== catFilter) return false;
      if (dcFilter !== "all" && String(r.dc) !== dcFilter) return false;
      if (ageFilter !== "all" && r.age !== ageFilter) return false;
      return true;
    });
  }, [deptFilter, catFilter, dcFilter, ageFilter]);

  const liveKpis = useMemo(() => {
    if (!isFiltered) return inventorySlice.kpis;
    let units = 0;
    let cost = 0;
    let ageSum = 0;
    let aging90 = 0;
    const dcSet = new Set<number>();
    const prodByCat = new Map<string, number>();

    for (const r of filteredCube) {
      units += r.units;
      cost += r.cost;
      ageSum += r.ageSum;
      if (r.age === "90+") aging90 += r.units;
      dcSet.add(r.dc);
      prodByCat.set(r.cat, Math.max(prodByCat.get(r.cat) ?? 0, r.prods));
    }

    const stockedEst = Array.from(prodByCat.values()).reduce((a, b) => a + b, 0);
    return {
      ...inventorySlice.kpis,
      availableUnits: units,
      costValue: cost,
      avgAgeDays: units > 0 ? ageSum / units : 0,
      aging90Units: aging90,
      aging90Pct: units > 0 ? (100 * aging90) / units : 0,
      distributionCenters: dcSet.size,
      stockedProducts: stockedEst,
    };
  }, [isFiltered, filteredCube]);

  const categoryChart = useMemo(() => {
    const map = new Map<string, { category: string; units: number; cost: number; aging90: number }>();
    for (const r of filteredCube) {
      const prev = map.get(r.cat) ?? { category: r.cat, units: 0, cost: 0, aging90: 0 };
      prev.units += r.units;
      prev.cost += r.cost;
      if (r.age === "90+") prev.aging90 += r.units;
      map.set(r.cat, prev);
    }
    return Array.from(map.values())
      .sort((a, b) => (stockMetric === "units" ? b.units - a.units : b.cost - a.cost))
      .slice(0, 10);
  }, [filteredCube, stockMetric]);

  const deptPie = useMemo(() => {
    const map = new Map<string, { name: string; units: number; cost: number }>();
    for (const r of filteredCube) {
      const prev = map.get(r.dept) ?? { name: r.dept, units: 0, cost: 0 };
      prev.units += r.units;
      prev.cost += r.cost;
      map.set(r.dept, prev);
    }
    return Array.from(map.values()).map((d) => ({
      ...d,
      color: d.name === "Women" ? "#9272E8" : "#4F83F1",
    }));
  }, [filteredCube]);

  const agingChart = useMemo(() => {
    const map = new Map<string, { bucket: string; label: string; units: number; cost: number }>();
    for (const b of inventorySlice.ageBuckets) {
      map.set(b, { bucket: b, label: AGE_LABELS[b], units: 0, cost: 0 });
    }
    for (const r of filteredCube) {
      const entry = map.get(r.age);
      if (entry) {
        entry.units += r.units;
        entry.cost += r.cost;
      }
    }
    const total = Array.from(map.values()).reduce((s, e) => s + e.units, 0);
    return Array.from(map.values()).map((e) => ({
      ...e,
      pct: total > 0 ? (100 * e.units) / total : 0,
      color: AGE_COLORS[e.bucket] ?? "#4F83F1",
    }));
  }, [filteredCube]);

  const centerChart = useMemo(() => {
    const map = new Map<number, { id: number; name: string; shortName: string; units: number; cost: number; aging90: number }>();
    for (const r of filteredCube) {
      const meta = centerMap.get(r.dc);
      const prev = map.get(r.dc) ?? {
        id: r.dc,
        name: meta?.name ?? `Center ${r.dc}`,
        shortName: meta?.shortName ?? `DC ${r.dc}`,
        units: 0,
        cost: 0,
        aging90: 0,
      };
      prev.units += r.units;
      prev.cost += r.cost;
      if (r.age === "90+") prev.aging90 += r.units;
      map.set(r.dc, prev);
    }
    return Array.from(map.values()).sort((a, b) => b.units - a.units);
  }, [filteredCube, centerMap]);

  const demandVsStock = useMemo(() => {
    return inventorySlice.categoryDemand
      .filter((c) => (catFilter === "all" ? true : c.category === catFilter))
      .slice(0, 10);
  }, [catFilter]);

  const filteredProducts = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const list = inventorySlice.products
      .filter((p) => {
        if (deptFilter !== "all" && p.department !== deptFilter) return false;
        if (catFilter !== "all" && p.category !== catFilter) return false;
        if (dcFilter !== "all" && String(p.dcId) !== dcFilter) return false;
        if (ageFilter !== "all" && ((p.aging as Record<string, number>)[ageFilter] ?? 0) <= 0) {
          return false;
        }
        if (q) {
          const hay = `${p.name} ${p.brand} ${p.category} ${p.dcName}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .map((p) => ({
        ...p,
        recentSold: demandWindow === "30" ? p.units30 : p.units90,
        velocity: demandWindow === "30" ? p.velocity30 : p.velocity90,
        coverage: demandWindow === "30" ? p.coverage30 : p.coverage90,
      }));

    list.sort((a, b) => {
      const av = a[sortBy] ?? Number.POSITIVE_INFINITY;
      const bv = b[sortBy] ?? Number.POSITIVE_INFINITY;
      return sortAsc ? (av as number) - (bv as number) : (bv as number) - (av as number);
    });
    return list;
  }, [deptFilter, catFilter, dcFilter, ageFilter, demandWindow, debouncedSearch, sortBy, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filteredProducts.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const chips: FilterChipItem[] = [];
  if (deptFilter !== "all") chips.push({ key: "dept", label: deptFilter, onRemove: () => setDeptFilter("all") });
  if (catFilter !== "all") chips.push({ key: "cat", label: catFilter, onRemove: () => setCatFilter("all") });
  if (dcFilter !== "all") {
    const dcName = centerMap.get(Number(dcFilter))?.shortName ?? `Center ${dcFilter}`;
    chips.push({ key: "dc", label: dcName, onRemove: () => setDcFilter("all") });
  }
  if (ageFilter !== "all") chips.push({ key: "age", label: AGE_LABELS[ageFilter], onRemove: () => setAgeFilter("all") });
  if (search.trim()) chips.push({ key: "q", label: `"${search.trim()}"`, onRemove: () => setSearch("") });

  const clearAll = () => {
    setDeptFilter("all");
    setCatFilter("all");
    setDcFilter("all");
    setAgeFilter("all");
    setSearch("");
    setPage(1);
  };

  const toggleSort = (col: SortCol) => {
    if (sortBy === col) setSortAsc((v) => !v);
    else {
      setSortBy(col);
      setSortAsc(col === "coverage");
    }
  };

  const filterScope = `${deptFilter === "all" ? "All departments" : deptFilter} · ${catFilter === "all" ? "All categories" : catFilter} · ${dcFilter === "all" ? "All centers" : centerMap.get(Number(dcFilter))?.shortName ?? dcFilter} · ${ageFilter === "all" ? "All ages" : AGE_LABELS[ageFilter]}`;

  return (
    <div className="space-y-5">
      {/* Synthetic Dataset Banner */}
      <div className="pearl-surface flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#4F83F1]/25 px-4 py-2.5 text-xs">
        <div className="flex items-center gap-2 text-[var(--text-secondary)]">
          <Info className="h-4 w-4 shrink-0 text-[#4F83F1]" />
          <span>
            <strong className="text-[var(--text-primary)]">Synthetic dataset snapshot:</strong>{" "}
            Inventory counts and aging are calculated as of{" "}
            <span className="font-mono-tech font-medium text-[var(--text-primary)]">
              {inventorySlice.meta.asOfDate}
            </span>{" "}
            from public BigQuery sample data — not real-time warehouse stock.
          </span>
        </div>
        <GlassBadge tone="cyan">0 duplicate IDs · 0 missing links</GlassBadge>
      </div>

      {/* Filter Bar */}
      <div className="liquid-glass rounded-[20px] p-3.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <GlassFilterPills
              layoutId="inv-dept"
              ariaLabel="Filter by department"
              value={deptFilter}
              onChange={(v) => { setDeptFilter(v); setPage(1); }}
              options={[
                { value: "all", label: "All" },
                ...inventorySlice.departments.map((d) => ({ value: d, label: d })),
              ]}
            />
            <GlassDropdown
              ariaLabel="Filter by product category"
              value={catFilter}
              onChange={(v) => { setCatFilter(v); setPage(1); }}
              options={[
                { value: "all", label: "All categories" },
                ...inventorySlice.categories.map((c) => ({ value: c, label: c })),
              ]}
            />
            <GlassDropdown
              ariaLabel="Filter by distribution center"
              value={dcFilter}
              onChange={(v) => { setDcFilter(v); setPage(1); }}
              options={[
                { value: "all", label: "All centers (10)" },
                ...inventorySlice.centers.map((c) => ({ value: String(c.id), label: c.name })),
              ]}
            />
            <GlassDropdown
              ariaLabel="Filter by inventory age group"
              value={ageFilter}
              onChange={(v) => { setAgeFilter(v); setPage(1); }}
              options={[
                { value: "all", label: "All ages" },
                ...inventorySlice.ageBuckets.map((b) => ({ value: b, label: AGE_LABELS[b] })),
              ]}
            />
            <FilterInfoButton
              title="Inventory Intelligence Filters"
              accent="cyan"
              whatIsIt="Filters all KPI cards, category breakdowns, aging buckets, distribution center comparisons, and the product table together."
              whatItMeans={`Demand velocity & coverage calculations use qualifying orders (${inventorySlice.meta.qualifyingStatuses.join(", ")}) ending ${inventorySlice.meta.asOfDate}.`}
            />
          </div>

          <GlassFilterPills
            layoutId="inv-win"
            ariaLabel="Demand window"
            value={demandWindow}
            onChange={setDemandWindow}
            options={[
              { value: "30", label: "30d demand" },
              { value: "90", label: "90d demand" },
            ]}
          />
        </div>
        <ActiveFilterChips chips={chips} onClearAll={clearAll} />
      </div>

      {/* Main Inventory KPIs (6 verified metrics) */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <GlassKpiCard
          label="Available Inventory Units"
          value={liveKpis.availableUnits}
          format={(v) => formatNumber(Math.round(v))}
          icon={Boxes}
          accent="blue"
          meta={`Out of ${formatNumber(inventorySlice.meta.totalInventoryRecords)} total records`}
          onExplain={() =>
            openDetail({
              title: "Available Inventory Units",
              category: "Stock availability",
              accent: "blue",
              value: formatNumber(liveKpis.availableUnits),
              valueSub: "unsold units as of 2026-12-18",
              whatIsIt: "Total number of recorded inventory item rows with no sale date (`sold_at` is null) and a valid non-future creation date.",
              formula: "COUNT(inventory_item_id WHERE sold_at IS NULL AND created_at_is_future = FALSE)",
              stats: [
                { label: "Total records", value: formatNumber(inventorySlice.meta.totalInventoryRecords), tone: "default" },
                { label: "Sold records", value: formatNumber(inventorySlice.meta.soldInventoryRecords), tone: "mint" },
              ],
              filterScope,
              period: `Snapshot as of ${inventorySlice.meta.asOfDate}`,
              source: "data/processed/inventory_items.parquet",
              limitations: ["Reflects synthetic BigQuery records, not live warehouse sensors."],
            })
          }
        />

        <GlassKpiCard
          label="Products With Available Stock"
          value={liveKpis.stockedProducts}
          format={(v) => formatNumber(Math.round(v))}
          icon={PackageCheck}
          accent="teal"
          meta={
            isFiltered
              ? "Estimated distinct across filtered categories"
              : `${formatNumber(inventorySlice.kpis.totalCatalogProducts)} total catalog products`
          }
          onExplain={() =>
            openDetail({
              title: "Products With Available Stock",
              category: "Catalog coverage",
              accent: "teal",
              value: formatNumber(inventorySlice.kpis.stockedProducts),
              valueSub: `of ${formatNumber(inventorySlice.kpis.totalCatalogProducts)} catalog products`,
              whatIsIt: "Number of distinct products that have at least one unsold inventory unit recorded.",
              whyImportant: "Shows how broadly the catalog is represented in available stock.",
              filterScope,
              period: `As of ${inventorySlice.meta.asOfDate}`,
              source: "data/processed/inventory_items.parquet & products.parquet",
              limitations: isFiltered ? ["When multiple filters are active, category-level counts are summed conservatively as an estimate."] : undefined,
            })
          }
        />

        <GlassKpiCard
          label="Estimated Inventory Cost Value"
          value={liveKpis.costValue}
          format={(v) => formatCurrency(v)}
          icon={DollarSign}
          accent="violet"
          meta="Recorded unit cost — not sales revenue"
          onExplain={() =>
            openDetail({
              title: "Estimated Inventory Cost Value",
              category: "Stock valuation",
              accent: "violet",
              value: formatCurrency(liveKpis.costValue),
              valueSub: "sum of unit cost for unsold items",
              whatIsIt: "Total recorded acquisition cost tied up in available unsold inventory units.",
              whatItMeans: "This represents cost basis, NOT potential sales revenue or guaranteed profit.",
              formula: "SUM(cost WHERE sold_at IS NULL)",
              stats: [
                { label: "Cost value (unsold)", value: formatCurrency(inventorySlice.kpis.costValue), tone: "violet" },
                { label: "Catalog retail value", value: formatCurrency(inventorySlice.kpis.retailValue), tone: "blue" },
              ],
              filterScope,
              period: `As of ${inventorySlice.meta.asOfDate}`,
              source: "data/processed/inventory_items.parquet",
            })
          }
        />

        <GlassKpiCard
          label="Aging Inventory (90+ days)"
          value={liveKpis.aging90Units}
          format={(v) => formatNumber(Math.round(v))}
          icon={AlertTriangle}
          accent="coral"
          badge={{ text: `${liveKpis.aging90Pct.toFixed(1)}% of stock`, tone: "coral" }}
          meta="Created more than 90 days before snapshot"
          onExplain={() =>
            openDetail({
              title: "Aging Inventory Units (90+ Days)",
              category: "Inventory aging",
              accent: "coral",
              value: formatNumber(liveKpis.aging90Units),
              valueSub: `${liveKpis.aging90Pct.toFixed(1)}% of available units`,
              whatIsIt: "Available inventory units whose recorded creation date is more than 90 days before 2026-12-18.",
              whatItMeans: "In this synthetic dataset, unsold inventory accumulates from 2019 through 2026, so a very high share of units appears aged over 90 days.",
              formula: "COUNT(available units WHERE 2026-12-18 - created_at > 90 days)",
              filterScope,
              period: `Measured against ${inventorySlice.meta.asOfDate}`,
              source: "data/processed/inventory_items.parquet",
            })
          }
        />

        <GlassKpiCard
          label="Average Inventory Age"
          value={liveKpis.avgAgeDays}
          format={(v) => `${Math.round(v).toLocaleString()} days`}
          icon={Clock}
          accent="amber"
          meta={`Median age: ${Math.round(inventorySlice.kpis.medianAgeDays).toLocaleString()} days`}
          onExplain={() =>
            openDetail({
              title: "Average Inventory Age",
              category: "Inventory aging",
              accent: "amber",
              value: `${liveKpis.avgAgeDays.toFixed(1)} days`,
              valueSub: `median ${inventorySlice.kpis.medianAgeDays.toFixed(1)} days overall`,
              whatIsIt: "Average number of days available units have remained unsold since their recorded creation date.",
              formula: "MEAN(2026-12-18 − created_at) across available units",
              whyImportant: "Calculated strictly against the validated dataset snapshot date (2026-12-18), never your computer's current clock.",
              filterScope,
              source: "data/processed/inventory_items.parquet",
            })
          }
        />

        <GlassKpiCard
          label="Distribution Centers"
          value={liveKpis.distributionCenters}
          format={(v) => formatNumber(Math.round(v))}
          icon={Warehouse}
          accent="cyan"
          meta="Warehouses holding matching stock"
          onExplain={() =>
            openDetail({
              title: "Distribution Centers",
              category: "Warehouse footprint",
              accent: "cyan",
              value: String(liveKpis.distributionCenters),
              valueSub: "of 10 centers in dataset",
              whatIsIt: "Count of distinct distribution centers storing at least one available unit in the current filter view.",
              stats: inventorySlice.centers.slice(0, 4).map((c) => ({
                label: c.shortName,
                value: `${formatNumber(c.units)} (${c.sharePct}%)`,
                tone: "cyan" as const,
              })),
              filterScope,
              source: "data/processed/distribution_centers.parquet & inventory_items.parquet",
            })
          }
        />
      </section>

      {/* Stock Composition: Top Categories + Department Split */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <GlassChartCard
          className="xl:col-span-8"
          title="Stock composition by category"
          subtitle="Top 10 categories in the current filter view · click a bar to filter or inspect"
          controls={
            <GlassFilterPills
              layoutId="inv-metric"
              ariaLabel="Choose stock metric"
              value={stockMetric}
              onChange={setStockMetric}
              options={[
                { value: "units", label: "Units" },
                { value: "cost", label: "Cost value" },
              ]}
            />
          }
        >
          {categoryChart.length === 0 ? (
            <EmptyGlassState message="No inventory matches these filters." onReset={clearAll} />
          ) : (
            <div className="h-[290px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={categoryChart}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                  onClick={(st) => {
                    const row = st?.activePayload?.[0]?.payload as (typeof categoryChart)[number] | undefined;
                    if (!row) return;
                    openDetail({
                      title: `${row.category} Inventory`,
                      category: "Category stock breakdown",
                      accent: "blue",
                      value: stockMetric === "units" ? `${formatNumber(row.units)} units` : formatCurrency(row.cost),
                      valueSub: stockMetric === "units" ? formatCurrency(row.cost) + " cost value" : `${formatNumber(row.units)} units`,
                      whatIsIt: `Unsold inventory held in the ${row.category} category under the active filters.`,
                      stats: [
                        { label: "Available units", value: formatNumber(row.units), tone: "blue" },
                        { label: "Est. cost value", value: formatCurrency(row.cost), tone: "violet" },
                        { label: "90+ days aged", value: formatNumber(row.aging90), tone: "coral" },
                      ],
                      filterScope,
                      source: "data/processed/inventory_items.parquet & products.parquet",
                    });
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" horizontal={false} />
                  <XAxis
                    type="number"
                    tickFormatter={(v) => (stockMetric === "units" ? formatNumber(v, true) : formatCurrency(v, true))}
                    stroke="var(--chart-axis)"
                    fontSize={10}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="category"
                    width={142}
                    stroke="var(--chart-axis)"
                    fontSize={10.5}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(79,131,241,0.06)" }}
                    content={
                      <ChartTooltip
                        formatValue={(v) =>
                          stockMetric === "units"
                            ? `${formatNumber(Number(v))} units`
                            : formatCurrency(Number(v))
                        }
                      />
                    }
                  />
                  <Bar
                    dataKey={stockMetric === "units" ? "units" : "cost"}
                    name={stockMetric === "units" ? "Available units" : "Cost value"}
                    fill={stockMetric === "units" ? "#4F83F1" : "#9272E8"}
                    radius={[0, 6, 6, 0]}
                    maxBarSize={18}
                    animationDuration={220}
                    className="cursor-pointer"
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </GlassChartCard>

        <GlassChartCard
          className="xl:col-span-4"
          title="Stock by department"
          subtitle="Share of available units across Men & Women"
        >
          {deptPie.length === 0 ? (
            <EmptyGlassState message="No department data matches." onReset={clearAll} />
          ) : (
            <div className="flex h-[290px] flex-col justify-between">
              <div className="h-[205px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={deptPie}
                      dataKey="units"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={82}
                      paddingAngle={3}
                      stroke="rgba(255,255,255,0.8)"
                      strokeWidth={1.5}
                      animationDuration={240}
                    >
                      {deptPie.map((d) => (
                        <Cell key={d.name} fill={d.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      content={
                        <ChartTooltip
                          formatValue={(v) => `${formatNumber(Number(v))} units`}
                        />
                      }
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {deptPie.map((d) => (
                  <button
                    key={d.name}
                    type="button"
                    onClick={() => {
                      setDeptFilter((cur) => (cur === d.name ? "all" : d.name));
                      setPage(1);
                    }}
                    className="rounded-xl border border-[#20232B]/[0.07] bg-white/60 px-3 py-2 text-left text-xs transition hover:bg-white/90"
                  >
                    <span className="flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: d.color }} />
                      {d.name}
                    </span>
                    <span className="mt-1 block font-mono-tech font-semibold text-[var(--text-primary)]">
                      {formatNumber(d.units, true)} units
                    </span>
                    <span className="block text-[10.5px] text-[var(--text-muted)]">
                      {formatCurrency(d.cost, true)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </GlassChartCard>
      </div>

      {/* Inventory Aging + Distribution Center Intelligence */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <GlassChartCard
          className="xl:col-span-5"
          title="Inventory aging analysis"
          subtitle="Inventory aging shows how long available units have remained unsold since their recorded creation date."
          footer={`Snapshot date: ${inventorySlice.meta.asOfDate} (never uses your computer clock).`}
        >
          <div className="space-y-4">
            <div className="h-[195px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={agingChart}
                  margin={{ top: 8, right: 10, left: 0, bottom: 4 }}
                  onClick={(st) => {
                    const row = st?.activePayload?.[0]?.payload as (typeof agingChart)[number] | undefined;
                    if (!row) return;
                    setAgeFilter((cur) => (cur === row.bucket ? "all" : row.bucket));
                    setPage(1);
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="label" stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(v) => formatNumber(v, true)} stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} width={46} />
                  <Tooltip content={<ChartTooltip formatValue={(v) => `${formatNumber(Number(v))} units`} />} />
                  <Bar dataKey="units" name="Units" radius={[6, 6, 0, 0]} animationDuration={220} className="cursor-pointer">
                    {agingChart.map((a) => (
                      <Cell key={a.bucket} fill={a.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {agingChart.map((a) => (
                <div key={a.bucket} className="rounded-xl border border-[#20232B]/[0.06] bg-white/55 px-3 py-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: a.color }} />
                      {a.label}
                    </span>
                    <span className="font-mono-tech text-[10.5px] text-[var(--text-muted)]">
                      {a.pct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="mt-1 flex items-baseline justify-between font-mono-tech">
                    <span className="font-semibold text-[var(--text-primary)]">{formatNumber(a.units, true)}</span>
                    <span className="text-[10.5px] text-[var(--text-muted)]">{formatCurrency(a.cost, true)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </GlassChartCard>

        <GlassChartCard
          className="xl:col-span-7"
          title="Distribution center comparison"
          subtitle="Click a warehouse bar to view its top categories and stored products"
          footer="Using charts instead of a geographic map to focus on exact stock concentration."
        >
          {centerChart.length === 0 ? (
            <EmptyGlassState message="No distribution centers match." onReset={clearAll} />
          ) : (
            <div className="h-[290px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={centerChart}
                  margin={{ top: 10, right: 12, left: 0, bottom: 32 }}
                  onClick={(st) => {
                    const row = st?.activePayload?.[0]?.payload as (typeof centerChart)[number] | undefined;
                    if (!row) return;
                    const meta = centerMap.get(row.id);
                    openDetail({
                      title: row.name,
                      category: "Distribution center",
                      accent: "cyan",
                      size: "drawer",
                      value: `${formatNumber(row.units)} units`,
                      valueSub: `${formatCurrency(row.cost)} est. cost value`,
                      whatIsIt: `Unsold inventory assigned to ${row.name} under the current filters.`,
                      stats: [
                        { label: "Available units", value: formatNumber(row.units), tone: "cyan" },
                        { label: "Est. cost value", value: formatCurrency(row.cost), tone: "violet" },
                        { label: "90+ days aged", value: formatNumber(row.aging90), tone: "coral" },
                        { label: "Share of all stock", value: formatPercent(meta?.sharePct ?? 0, 1), tone: "blue" },
                      ],
                      observations: meta
                        ? [
                            ...meta.topCategories.map(
                              (c) => `Top category: ${c.category} (${formatNumber(c.units)} units)`
                            ),
                            ...meta.topProducts.map(
                              (p) => `Highest cost item: ${p.name} (${formatCurrency(p.costValue)})`
                            ),
                          ]
                        : undefined,
                      filterScope,
                      source: "data/processed/distribution_centers.parquet & inventory_items.parquet",
                    });
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="shortName" angle={-24} textAnchor="end" interval={0} height={54} stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(v) => formatNumber(v, true)} stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} width={48} />
                  <Tooltip
                    cursor={{ fill: "rgba(32,189,214,0.06)" }}
                    content={
                      <ChartTooltip
                        formatValue={(v) => `${formatNumber(Number(v))} units`}
                        subText={() => "Click center for top products"}
                      />
                    }
                  />
                  <Bar dataKey="units" name="Available units" fill="#20BDD6" radius={[6, 6, 0, 0]} animationDuration={220} className="cursor-pointer" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </GlassChartCard>
      </div>

      {/* Category Stock vs 90-Day Qualifying Demand */}
      <GlassChartCard
        title="Available stock vs. recent 90-day demand (top categories)"
        subtitle="Compares unsold stock against qualifying orders (Complete, Shipped, Processing) from 2026-09-20 to 2026-12-18"
        onExplain={() =>
          openDetail({
            title: "Stock vs. Sales Demand Comparison",
            category: "Demand coverage",
            accent: "teal",
            whatIsIt: "Places each category's unsold inventory side-by-side with qualifying units sold during the last 90 days of the dataset.",
            formula: "Days of Coverage = Available Units ÷ (90-Day Qualifying Units Sold ÷ 90)",
            whyImportant: "Helps spot categories holding relatively large stock buffers compared with recent recorded demand — without claiming real-world overstock or stockout events.",
            source: "data/processed/inventory_items.parquet & order_items.parquet",
          })
        }
      >
        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={demandVsStock} margin={{ top: 8, right: 12, left: 0, bottom: 42 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
              <XAxis dataKey="category" angle={-24} textAnchor="end" interval={0} height={60} stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={(v) => formatNumber(v, true)} stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} width={48} />
              <Tooltip content={<ChartTooltip formatValue={(v) => `${formatNumber(Number(v))} units`} />} />
              <Bar dataKey="units" name="Available stock" fill="#4F83F1" radius={[5, 5, 0, 0]} animationDuration={220} />
              <Bar dataKey="sold90" name="Sold (last 90d)" fill="#35B9A1" radius={[5, 5, 0, 0]} animationDuration={220} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </GlassChartCard>

      {/* Data-Driven Inventory Insights */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
            Inventory Insights
          </h2>
          <span className="text-[11px] text-[var(--text-muted)]">
            Calculated directly from source records · no fictional recommendations
          </span>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {inventorySlice.insights.map((ins) => {
            const t = INSIGHT_TONES[ins.tone] ?? INSIGHT_TONES.blue;
            return (
              <div
                key={ins.id}
                className="pearl-surface rounded-[18px] p-4"
                style={{ borderLeft: `3px solid ${t.border}` }}
              >
                <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: t.dot }} />
                  {ins.title}
                </div>
                <p className="mt-1.5 font-mono-tech text-[17px] font-semibold text-[var(--text-primary)]">
                  {ins.value}
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {ins.detail}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Interactive Product Inventory Detail Table */}
      <GlassChartCard
        title="Product inventory detail"
        subtitle={`Top 151 notable products (highest cost, volume, aging & demand) · click any row for full warehouse & aging breakdown`}
        controls={
          <label className="relative w-full sm:w-auto">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Search product, brand, center..."
              aria-label="Search inventory products"
              className="liquid-glass-subtle w-full rounded-xl py-2 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none sm:w-56 sm:py-1.5"
            />
          </label>
        }
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              {filteredProducts.length === 0
                ? "0 matching products"
                : `${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(safePage * PAGE_SIZE, filteredProducts.length)} of ${filteredProducts.length}`}
              {" · "}Coverage = Available Units ÷ Avg Daily Sales ({demandWindow}d window)
            </span>
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Previous page"
                className="glass-btn rounded-lg border border-white/60 bg-white/45 p-1.5 disabled:opacity-35"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="font-mono-tech px-1.5">{safePage}/{totalPages}</span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Next page"
                className="glass-btn rounded-lg border border-white/60 bg-white/45 p-1.5 disabled:opacity-35"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        }
      >
        {pageRows.length === 0 ? (
          <EmptyGlassState message="No products match the active filters." onReset={clearAll} />
        ) : (
          <GlassTable>
            <thead className="bg-white/40 text-[var(--text-secondary)]">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Product</th>
                <th className="px-4 py-2.5 font-semibold">Category</th>
                <th className="px-4 py-2.5 font-semibold">Dept.</th>
                <th className="px-4 py-2.5 font-semibold text-right">
                  <button type="button" onClick={() => toggleSort("availableUnits")} className="inline-flex items-center gap-1">
                    Units <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-2.5 font-semibold text-right">
                  <button type="button" onClick={() => toggleSort("costValue")} className="inline-flex items-center gap-1">
                    Cost Value <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-2.5 font-semibold text-right">
                  <button type="button" onClick={() => toggleSort("recentSold")} className="inline-flex items-center gap-1">
                    Sold ({demandWindow}d) <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-2.5 font-semibold text-right">
                  <button type="button" onClick={() => toggleSort("velocity")} className="inline-flex items-center gap-1">
                    Units/day <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-2.5 font-semibold text-right">
                  <button type="button" onClick={() => toggleSort("coverage")} className="inline-flex items-center gap-1">
                    Coverage <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--divider)]">
              {pageRows.map((p) => (
                <tr
                  key={p.id}
                  onClick={() =>
                    openDetail({
                      title: p.name,
                      category: `${p.category} · ${p.department}`,
                      accent: "teal",
                      size: "drawer",
                      value: `${formatNumber(p.availableUnits)} units`,
                      valueSub: `${formatCurrency(p.costValue)} estimated cost value`,
                      whatIsIt: `Unsold inventory, aging breakdown, and recent qualifying demand for ${p.brand} — ${p.name}.`,
                      stats: [
                        { label: "Distribution center", value: p.dcName, tone: "cyan" },
                        { label: "Avg. unit cost", value: formatCurrency(p.unitCost), tone: "violet" },
                        { label: "Average stock age", value: `${Math.round(p.avgAge)} days`, tone: "amber" },
                        { label: "Sold (last 30d)", value: formatNumber(p.units30), tone: "mint" },
                        { label: "Sold (last 90d)", value: formatNumber(p.units90), tone: "teal" },
                        {
                          label: `Est. coverage (${demandWindow}d)`,
                          value: p.coverage === null ? "No recent sales" : `${Math.round(p.coverage)} days`,
                          tone: p.coverage === null ? "default" : p.coverage <= 90 ? "coral" : "blue",
                        },
                      ],
                      observations: [
                        `Age 0–30 days: ${p.aging["0-30"]} units`,
                        `Age 31–60 days: ${p.aging["31-60"]} units`,
                        `Age 61–90 days: ${p.aging["61-90"]} units`,
                        `Age 90+ days: ${p.aging["90+"]} units`,
                        `All-time qualifying units sold: ${formatNumber(p.unitsAll)}`,
                      ],
                      formula: "Days of Coverage = Available Units ÷ Average Daily Qualifying Units Sold",
                      period: `Snapshot ${inventorySlice.meta.asOfDate} · Demand window: ${demandWindow === "30" ? inventorySlice.meta.demandWindow30 : inventorySlice.meta.demandWindow90}`,
                      source: "data/processed/inventory_items.parquet, products.parquet & order_items.parquet",
                      limitations: [
                        "Coverage assumes recent sales velocity continues unchanged; products with zero recent sales show no coverage estimate.",
                      ],
                    })
                  }
                  className="cursor-pointer transition hover:bg-[var(--row-hover)]"
                >
                  <td className="max-w-[230px] px-4 py-2.5">
                    <span className="block truncate font-medium text-[var(--text-primary)]">{p.name}</span>
                    <span className="block truncate text-[10.5px] text-[var(--text-muted)]">
                      {p.brand} · {centerMap.get(p.dcId)?.shortName ?? p.dcName}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-[var(--text-secondary)]">{p.category}</td>
                  <td className="px-4 py-2.5 text-[var(--text-secondary)]">{p.department}</td>
                  <td className="px-4 py-2.5 text-right font-mono-tech font-medium text-[var(--text-primary)]">
                    {formatNumber(p.availableUnits)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono-tech text-[#6F4CC4]">
                    {formatCurrency(p.costValue)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono-tech text-[var(--text-secondary)]">
                    {formatNumber(p.recentSold)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono-tech text-[var(--text-secondary)]">
                    {p.velocity.toFixed(2)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono-tech">
                    {p.coverage === null ? (
                      <span className="text-[var(--text-muted)]">—</span>
                    ) : (
                      <span className={p.coverage <= 90 ? "font-semibold text-[#C64558]" : "text-[#1C8C77]"}>
                        {Math.round(p.coverage)}d
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </GlassTable>
        )}
      </GlassChartCard>

      {/* Honest footer note for demand coverage */}
      <div className="flex items-center gap-2 px-1 text-[11px] text-[var(--text-muted)]">
        <TrendingUp className="h-3.5 w-3.5 shrink-0" />
        <span>
          Across all {formatNumber(inventorySlice.kpis.stockedProducts)} stocked products,{" "}
          {formatNumber(inventorySlice.kpis.productsWithSales90)} recorded qualifying sales in the last 90 days (
          {formatNumber(inventorySlice.kpis.lowCoverageProducts90)} with ≤ 90 days of coverage,{" "}
          {formatNumber(inventorySlice.kpis.highCoverageProducts365)} with &gt; 365 days) and{" "}
          {formatNumber(inventorySlice.kpis.productsZeroSales90)} recorded zero qualifying sales.
        </span>
      </div>
    </div>
  );
}
