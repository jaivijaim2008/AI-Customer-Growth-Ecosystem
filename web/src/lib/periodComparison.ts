import salesSlice from "@/data/slices/sales.json";
import type { ComparisonMode } from "@/components/GlobalFilterContext";
import { formatMonthShort } from "./format";

export interface PeriodComparisonResult {
  mode: ComparisonMode;
  modeLabel: string;
  currentLabel: string;
  previousLabel: string;
  currentGross: number;
  previousGross: number;
  currentNet: number;
  previousNet: number;
  currentOrders: number;
  previousOrders: number;
  grossDelta: number;
  grossPct: number | null;
  netDelta: number;
  netPct: number | null;
  ordersDelta: number;
  ordersPct: number | null;
  note: string;
}

function pctChange(curr: number, prev: number): number | null {
  if (!Number.isFinite(prev) || prev === 0) return null;
  return ((curr - prev) / prev) * 100;
}

/**
 * Computes equivalent complete-period comparisons (MoM / QoQ / YoY) strictly
 * from complete calendar months (excludes partial Dec 2026).
 */
export function computePeriodComparison(mode: ComparisonMode): PeriodComparisonResult {
  const months = salesSlice.monthlyAll; // 94 complete months: 2019-02 to 2026-11
  const n = months.length;

  const span = mode === "mom" ? 1 : mode === "qoq" ? 3 : 12;
  const currSlice = months.slice(n - span, n);
  const prevSlice = months.slice(n - span * 2, n - span);

  const sum = (arr: typeof months, key: "gross" | "net" | "completedOrders") =>
    arr.reduce((acc, r) => acc + r[key], 0);

  const currentGross = sum(currSlice, "gross");
  const previousGross = sum(prevSlice, "gross");
  const currentNet = sum(currSlice, "net");
  const previousNet = sum(prevSlice, "net");
  const currentOrders = sum(currSlice, "completedOrders");
  const previousOrders = sum(prevSlice, "completedOrders");

  const labelFor = (arr: typeof months) =>
    arr.length === 1
      ? formatMonthShort(arr[0].month)
      : `${formatMonthShort(arr[0].month)} – ${formatMonthShort(arr[arr.length - 1].month)}`;

  const modeLabel =
    mode === "mom"
      ? "Month over Month"
      : mode === "qoq"
      ? "Quarter over Quarter (3 mo.)"
      : "Year over Year (12 mo.)";

  return {
    mode,
    modeLabel,
    currentLabel: labelFor(currSlice),
    previousLabel: labelFor(prevSlice),
    currentGross,
    previousGross,
    currentNet,
    previousNet,
    currentOrders,
    previousOrders,
    grossDelta: currentGross - previousGross,
    grossPct: pctChange(currentGross, previousGross),
    netDelta: currentNet - previousNet,
    netPct: pctChange(currentNet, previousNet),
    ordersDelta: currentOrders - previousOrders,
    ordersPct: pctChange(currentOrders, previousOrders),
    note: "Compares equivalent complete calendar months only. Partial December 2026 (18 recorded days) is excluded.",
  };
}
