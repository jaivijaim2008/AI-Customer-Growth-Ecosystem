"use client";

import React, { useEffect, useMemo, useState } from "react";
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
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  DollarSign,
  Package,
  RotateCcw,
  Search,
  Sparkles,
} from "lucide-react";
import productsSlice from "@/data/slices/products.json";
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

type ProdSort = "completedRevenue" | "returnedRevenue" | "estGrossProfit" | "returnedUnitShare";
const PAGE_SIZE = 10;

export function ProductsView() {
  const { openDetail } = useDetail();
  const params = useSearchParams();
  const [dept, setDept] = useState<"all" | "Men" | "Women">("all");
  const [catFilter, setCatFilter] = useState("all");
  const [brandSearch, setBrandSearch] = useState("");
  const debouncedSearch = useDebouncedValue(brandSearch, 160);
  const [sortBy, setSortBy] = useState<ProdSort>("completedRevenue");
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);

  useEffect(() => {
    const d = params.get("dept");
    if (d === "Men" || d === "Women") setDept(d);
    const c = params.get("cat");
    if (c) setCatFilter(c);
    const q = params.get("q");
    if (q) setBrandSearch(q);
  }, [params]);

  const availableCategories = useMemo(() => {
    const list = productsSlice.categories
      .filter((c) => dept === "all" || c.department === dept)
      .map((c) => c.category);
    return ["all", ...Array.from(new Set(list)).sort()];
  }, [dept]);

  const kpis = useMemo(() => {
    const cats = productsSlice.categories.filter((c) => {
      if (dept !== "all" && c.department !== dept) return false;
      if (catFilter !== "all" && c.category !== catFilter) return false;
      return true;
    });
    const completed = cats.reduce((s, c) => s + c.completedRevenue, 0);
    const returned = cats.reduce((s, c) => s + c.returnedRevenue, 0);
    const profit = cats.reduce((s, c) => s + c.estGrossProfit, 0);
    const products = cats.reduce((s, c) => s + c.products, 0);
    return {
      completed,
      returned,
      profit,
      marginPct: completed ? (100 * profit) / completed : 0,
      products,
      categories: cats.length,
    };
  }, [dept, catFilter]);

  const filterScope = `${dept === "all" ? "Both departments" : dept} · ${catFilter === "all" ? "All categories" : catFilter}`;

  const catChart = useMemo(
    () =>
      productsSlice.categories
        .filter((c) => dept === "all" || c.department === dept)
        .slice(0, 12)
        .map((c) => ({
          ...c,
          name: dept === "all" ? `${c.category} (${c.department[0]})` : c.category,
        })),
    [dept]
  );

  const brandChart = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return productsSlice.brandsTop
      .filter((b) => (!q ? true : b.brand.toLowerCase().includes(q)))
      .slice(0, 10);
  }, [debouncedSearch]);

  const filteredProducts = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const list = productsSlice.topProducts120.filter((p) => {
      if (dept !== "all" && p.department !== dept) return false;
      if (catFilter !== "all" && p.category !== catFilter) return false;
      if (q) {
        return `${p.name} ${p.brand} ${p.category}`.toLowerCase().includes(q);
      }
      return true;
    });
    list.sort((a, b) => (sortAsc ? a[sortBy] - b[sortBy] : b[sortBy] - a[sortBy]));
    return list;
  }, [dept, catFilter, debouncedSearch, sortBy, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filteredProducts.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const chips: FilterChipItem[] = [];
  if (dept !== "all") {
    chips.push({ key: "dept", label: dept, onRemove: () => { setDept("all"); setCatFilter("all"); } });
  }
  if (catFilter !== "all") {
    chips.push({ key: "cat", label: catFilter, onRemove: () => setCatFilter("all") });
  }
  if (brandSearch.trim()) {
    chips.push({ key: "q", label: `"${brandSearch.trim()}"`, onRemove: () => setBrandSearch("") });
  }

  const clearAll = () => {
    setDept("all");
    setCatFilter("all");
    setBrandSearch("");
    setPage(1);
  };

  const toggleSort = (k: ProdSort) => {
    if (sortBy === k) setSortAsc((v) => !v);
    else {
      setSortBy(k);
      setSortAsc(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Filter Toolbar */}
      <div className="liquid-glass rounded-[20px] p-3.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1">
              <GlassFilterPills
                layoutId="prod-dept"
                ariaLabel="Choose a department"
                value={dept}
                onChange={(v) => {
                  setDept(v);
                  setCatFilter("all");
                  setPage(1);
                }}
                options={[
                  { value: "all", label: "All departments" },
                  { value: "Men", label: "Men" },
                  { value: "Women", label: "Women" },
                ]}
              />
              <FilterInfoButton
                title="Department & category filters"
                accent="teal"
                whatIsIt="Filters product totals, category views, and the best-selling products table to the department or category you pick."
                whatItMeans="The Department comparison chart keeps both Men and Women visible so you can always compare them."
              />
            </div>
            <GlassDropdown
              ariaLabel="Choose a category"
              value={catFilter}
              onChange={(v) => {
                setCatFilter(v);
                setPage(1);
              }}
              options={availableCategories.map((c) => ({
                value: c,
                label: c === "all" ? "All categories" : c,
              }))}
            />
            <label className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={brandSearch}
                onChange={(e) => {
                  setBrandSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search product or brand..."
                aria-label="Search products or brands"
                className="liquid-glass-subtle w-48 rounded-xl py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
            </label>
          </div>
          <GlassBadge tone="amber">Profit = sales − item cost</GlassBadge>
        </div>
        <ActiveFilterChips chips={chips} onClearAll={clearAll} />
      </div>

      {/* KPIs */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <GlassKpiCard
          label="Total Product Sales"
          value={kpis.completed}
          format={(v) => formatCurrency(v)}
          icon={Package}
          accent="blue"
          meta={`${kpis.categories} product categories`}
          onExplain={() =>
            openDetail({
              title: "Total Product Sales",
              category: "Product revenue",
              accent: "blue",
              value: formatCurrency(kpis.completed),
              whatIsIt: "Completed item sales across the selected department and category scope before subtracting returns.",
              filterScope,
              source: "reports/category_sales_performance.csv",
            })
          }
        />
        <GlassKpiCard
          label="Sales Returned"
          value={kpis.returned}
          format={(v) => formatCurrency(v)}
          icon={RotateCcw}
          accent="coral"
          badge={{
            text: `${formatPercent(kpis.completed ? (100 * kpis.returned) / kpis.completed : 0, 0)} of sales`,
            tone: "coral",
          }}
          onExplain={() =>
            openDetail({
              title: "Sales Returned",
              category: "Return leak",
              accent: "coral",
              value: formatCurrency(kpis.returned),
              whatIsIt: "Dollar value of shipped items that customers sent back.",
              whyImportant: "High return rates erase completed revenue and add extra handling costs.",
              filterScope,
              source: "reports/category_sales_performance.csv",
            })
          }
        />
        <GlassKpiCard
          label="Estimated Product Profit"
          value={kpis.profit}
          format={(v) => formatCurrency(v)}
          icon={DollarSign}
          accent="mint"
          meta={`${formatPercent(kpis.marginPct, 0)} margin (item cost only)`}
          onExplain={() =>
            openDetail({
              title: "Estimated Product Profit",
              category: "Profit estimate",
              accent: "mint",
              value: formatCurrency(kpis.profit),
              valueSub: `${formatPercent(kpis.marginPct, 1)} est. margin`,
              whatIsIt: "Completed sales revenue minus the catalogue cost of those items.",
              formula: "Completed revenue − Completed item cost",
              whyImportant: "Helps compare which products earn more room above cost.",
              filterScope,
              source: "reports/category_sales_performance.csv",
              limitations: ["Does NOT subtract shipping, advertising, payment fees, or salaries. Not final accounting profit."],
            })
          }
        />
        <GlassKpiCard
          label="Items in Catalogue"
          value={kpis.products}
          format={(v) => formatNumber(v)}
          icon={Sparkles}
          accent="violet"
          meta="Across selected scope"
          onExplain={() =>
            openDetail({
              title: "Items in Catalogue",
              category: "Catalogue count",
              accent: "violet",
              value: formatNumber(kpis.products),
              whatIsIt: "Total distinct products listed under your selected department and category.",
              filterScope,
              source: "reports/category_sales_performance.csv",
            })
          }
        />
      </section>

      {/* Department + Category Revenue */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <GlassChartCard
          className="xl:col-span-5"
          title="Which department earns more?"
          subtitle="Click a department bar to view its full breakdown"
        >
          <div className="h-[285px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={productsSlice.departments}
                margin={{ top: 10, right: 12, left: 0, bottom: 4 }}
                onClick={(st) => {
                  const d = st?.activePayload?.[0]?.payload as (typeof productsSlice.departments)[number] | undefined;
                  if (d) {
                    openDetail({
                      title: `${d.department} Department`,
                      category: "Department comparison",
                      accent: d.department === "Men" ? "blue" : "teal",
                      value: formatCurrency(d.completedRevenue),
                      valueSub: `${formatPercent(d.revenueShare, 1)} of store sales`,
                      whatIsIt: `Sales, returns, and estimated product profit across all ${d.department} items.`,
                      stats: [
                        { label: "Total sales", value: formatCurrency(d.completedRevenue), tone: "blue" },
                        { label: "Returned value", value: formatCurrency(d.returnedRevenue), tone: "coral" },
                        { label: "Sales kept", value: formatCurrency(d.netRevenue), tone: "teal" },
                        { label: "Est. product profit", value: formatCurrency(d.estGrossProfit), tone: "mint" },
                        { label: "Return rate (units)", value: formatPercent(d.returnedUnitShare, 1), tone: "coral" },
                        { label: "Products listed", value: formatNumber(d.products), tone: "default" },
                      ],
                      source: "reports/department_sales_performance.csv",
                    });
                  }
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="department" stroke="var(--chart-axis)" fontSize={12} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v) => formatCurrency(v, true)} stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} width={54} />
                <Tooltip content={<ChartTooltip formatValue={(v) => formatCurrency(Number(v))} subText={() => "Click bar for details"} />} />
                <Bar dataKey="completedRevenue" name="Total sales" fill="#4F83F1" radius={[6, 6, 0, 0]} maxBarSize={32} animationDuration={240} className="cursor-pointer" />
                <Bar dataKey="returnedRevenue" name="Returned" fill="#ED8290" radius={[6, 6, 0, 0]} maxBarSize={32} animationDuration={240} className="cursor-pointer" />
                <Bar dataKey="estGrossProfit" name="Est. profit" fill="#54B78A" radius={[6, 6, 0, 0]} maxBarSize={32} animationDuration={240} className="cursor-pointer" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassChartCard>

        <GlassChartCard
          className="xl:col-span-7"
          title="Which categories generate the most revenue?"
          subtitle="Click any bar to inspect that category's sales, returns & profit"
        >
          <div className="h-[285px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={catChart}
                margin={{ top: 10, right: 12, left: 0, bottom: 46 }}
                onClick={(st) => {
                  const c = st?.activePayload?.[0]?.payload as (typeof catChart)[number] | undefined;
                  if (c) {
                    openDetail({
                      title: `${c.category} (${c.department})`,
                      category: "Product category",
                      accent: "teal",
                      value: formatCurrency(c.completedRevenue),
                      valueSub: `${formatPercent(c.revenueShare, 1)} of total store sales`,
                      whatIsIt: `Performance details for the ${c.category} category inside the ${c.department} department.`,
                      stats: [
                        { label: "Total sales", value: formatCurrency(c.completedRevenue), tone: "blue" },
                        { label: "Returned sales", value: formatCurrency(c.returnedRevenue), tone: "coral" },
                        { label: "Sales kept", value: formatCurrency(c.netRevenue), tone: "teal" },
                        { label: "Est. product profit", value: formatCurrency(c.estGrossProfit), tone: "mint" },
                        { label: "Est. margin", value: formatPercent(c.marginPct, 1), tone: "mint" },
                        { label: "Return rate", value: formatPercent(c.returnedUnitShare, 1), tone: "coral" },
                        { label: "Units sold", value: formatNumber(c.units), tone: "default" },
                        { label: "Products listed", value: formatNumber(c.products), tone: "default" },
                      ],
                      source: "reports/category_sales_performance.csv",
                      limitations: ["Profit estimate covers item cost only, not shipping or marketing."],
                    });
                  }
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="name" angle={-28} textAnchor="end" interval={0} height={64} stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v) => formatCurrency(v, true)} stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} width={52} />
                <Tooltip
                  cursor={{ fill: "rgba(79,131,241,0.06)" }}
                  content={<ChartTooltip formatValue={(v) => formatCurrency(Number(v))} subText={() => "Click bar for full explanation"} />}
                />
                <Bar dataKey="completedRevenue" name="Total sales" fill="#20BDD6" radius={[6, 6, 0, 0]} animationDuration={240} className="cursor-pointer" />
                <Bar dataKey="returnedRevenue" name="Returned" fill="#ED8290" radius={[6, 6, 0, 0]} animationDuration={240} className="cursor-pointer" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassChartCard>
      </div>

      {/* Brands + Frequently Bought Together */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <GlassChartCard className="xl:col-span-6" title="Top-selling brands" subtitle="Click any brand bar for sales & return details">
          {brandChart.length === 0 ? (
            <EmptyGlassState message="No top brands match this search." onReset={clearAll} />
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={brandChart}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 8, bottom: 4 }}
                  onClick={(st) => {
                    const b = st?.activePayload?.[0]?.payload as (typeof productsSlice.brandsTop)[number] | undefined;
                    if (b) {
                      openDetail({
                        title: b.brand,
                        category: "Brand summary",
                        accent: "violet",
                        value: formatCurrency(b.completedRevenue),
                        valueSub: "total completed sales",
                        whatIsIt: `Sales, returns, and estimated product profit for ${b.brand} across all departments.`,
                        stats: [
                          { label: "Sales kept", value: formatCurrency(b.netRevenue), tone: "teal" },
                          { label: "Returned value", value: formatCurrency(b.returnedRevenue), tone: "coral" },
                          { label: "Est. product profit", value: formatCurrency(b.estGrossProfit), tone: "mint" },
                          { label: "Return rate", value: formatPercent(b.returnedUnitShare, 1), tone: "coral" },
                        ],
                        source: "reports/brand_sales_performance.csv",
                      });
                    }
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" horizontal={false} />
                  <XAxis type="number" tickFormatter={(v) => formatCurrency(v, true)} stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="brand" width={118} stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} />
                  <Tooltip content={<ChartTooltip formatValue={(v) => formatCurrency(Number(v))} />} />
                  <Bar dataKey="completedRevenue" name="Total sales" fill="#9272E8" radius={[0, 6, 6, 0]} maxBarSize={18} animationDuration={240} className="cursor-pointer" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </GlassChartCard>

        <GlassChartCard className="xl:col-span-6" title="What do shoppers often buy together?" subtitle="Click a pairing to understand why it is suggested">
          <div className="max-h-[260px] space-y-2 overflow-y-auto pr-1">
            {productsSlice.recommendations.slice(0, 8).map((r, i) => (
              <button
                key={`${r.bought}-${r.recommend}-${i}`}
                type="button"
                onClick={() =>
                  openDetail({
                    title: `${r.bought} → ${r.recommend}`,
                    category: "Product pairing",
                    accent: "teal",
                    value: formatPercent(r.confidencePct, 1),
                    valueSub: "of orders also included the suggested category",
                    whatIsIt: "Shows two categories that appeared together inside the same completed customer orders.",
                    whatItMeans: `A strength score (lift) of ${r.lift.toFixed(2)}× means shoppers bought these together ${r.lift.toFixed(2)} times as often as pure chance.`,
                    stats: [
                      { label: "Orders paired", value: formatNumber(r.supportCount), tone: "blue" },
                      { label: "Pairing rate", value: formatPercent(r.confidencePct, 1), tone: "teal" },
                      { label: "Strength vs. chance", value: `${r.lift.toFixed(2)}×`, tone: "mint" },
                    ],
                    observations: r.products.length > 0 ? r.products.map((p) => `Suggested item: ${p}`) : undefined,
                    source: "reports/category_product_recommendations.csv",
                    limitations: ["Co-occurrence shows shopping patterns, not proof that one item causes someone to buy the other."],
                  })
                }
                className="block w-full rounded-xl border border-white/45 bg-white/[0.14] px-3.5 py-2.5 text-left text-xs transition hover:bg-white/[0.28] active:scale-[0.99]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[var(--text-primary)]">
                    Bought <strong>{r.bought}</strong> <span className="text-[var(--text-muted)]">→ suggest</span>{" "}
                    <span className="font-medium text-[#1C8C77]">{r.recommend}</span>
                  </span>
                  <span className="font-mono-tech text-[11px] text-[var(--text-secondary)]">
                    {formatNumber(r.supportCount)} orders · {formatPercent(r.confidencePct, 0)}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </GlassChartCard>
      </div>

      {/* Top Products Table */}
      <GlassChartCard
        title="Which products sell the most?"
        subtitle="Top 120 products · click any row for full breakdown"
        footer={
          <div className="flex items-center justify-between">
            <span>
              {filteredProducts.length === 0
                ? "0 matching products"
                : `${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(safePage * PAGE_SIZE, filteredProducts.length)} of ${filteredProducts.length}`}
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
          <EmptyGlassState message="No products match these filters." onReset={clearAll} />
        ) : (
          <GlassTable>
            <thead className="bg-white/[0.16] text-[var(--text-secondary)]">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Product</th>
                <th className="px-4 py-2.5 font-semibold">Category</th>
                <th className="px-4 py-2.5 font-semibold">Brand</th>
                <th className="px-4 py-2.5 font-semibold text-right">
                  <button type="button" onClick={() => toggleSort("completedRevenue")} className="inline-flex items-center gap-1">Sold <ArrowUpDown className="h-3 w-3" /></button>
                </th>
                <th className="px-4 py-2.5 font-semibold text-right">
                  <button type="button" onClick={() => toggleSort("returnedRevenue")} className="inline-flex items-center gap-1">Returned <ArrowUpDown className="h-3 w-3" /></button>
                </th>
                <th className="px-4 py-2.5 font-semibold text-right">
                  <button type="button" onClick={() => toggleSort("estGrossProfit")} className="inline-flex items-center gap-1">Est. profit <ArrowUpDown className="h-3 w-3" /></button>
                </th>
                <th className="px-4 py-2.5 font-semibold text-right">
                  <button type="button" onClick={() => toggleSort("returnedUnitShare")} className="inline-flex items-center gap-1">Return % <ArrowUpDown className="h-3 w-3" /></button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--divider)]">
              {pageRows.map((p) => (
                <tr
                  key={p.productId}
                  onClick={() =>
                    openDetail({
                      title: p.name,
                      category: `${p.department} · ${p.category}`,
                      accent: "teal",
                      value: formatCurrency(p.completedRevenue),
                      valueSub: `${p.completedUnits} items sold`,
                      whatIsIt: `Sales, returns, and estimated product profit for this item (${p.brand}).`,
                      stats: [
                        { label: "Total sales", value: formatCurrency(p.completedRevenue), tone: "blue" },
                        { label: "Returned value", value: formatCurrency(p.returnedRevenue), tone: "coral" },
                        { label: "Sales kept", value: formatCurrency(p.netRevenue), tone: "teal" },
                        { label: "Est. product profit", value: formatCurrency(p.estGrossProfit), tone: "mint" },
                        { label: "Return rate", value: formatPercent(p.returnedUnitShare, 1), tone: "coral" },
                        { label: "Est. margin", value: p.marginPct === null ? "Unavailable" : formatPercent(p.marginPct, 1), tone: "mint" },
                      ],
                      source: "reports/product_sales_performance.csv",
                      limitations: ["Profit reflects item cost only, not shipping, marketing, or staff overhead."],
                    })
                  }
                  className="cursor-pointer transition hover:bg-[var(--row-hover)]"
                >
                  <td className="px-4 py-2.5 max-w-[240px] truncate font-medium text-[var(--text-primary)]" title={p.name}>{p.name}</td>
                  <td className="px-4 py-2.5 text-[var(--text-secondary)]">{p.category} · {p.department}</td>
                  <td className="px-4 py-2.5 text-[var(--text-secondary)]">{p.brand}</td>
                  <td className="px-4 py-2.5 text-right font-mono-tech">{formatCurrency(p.completedRevenue)}</td>
                  <td className="px-4 py-2.5 text-right font-mono-tech text-[#C64558]">{formatCurrency(p.returnedRevenue)}</td>
                  <td className="px-4 py-2.5 text-right font-mono-tech text-[#2D855E]">{formatCurrency(p.estGrossProfit)}</td>
                  <td className="px-4 py-2.5 text-right font-mono-tech text-[var(--text-secondary)]">{formatPercent(p.returnedUnitShare, 0)}</td>
                </tr>
              ))}
            </tbody>
          </GlassTable>
        )}
      </GlassChartCard>
    </div>
  );
}
