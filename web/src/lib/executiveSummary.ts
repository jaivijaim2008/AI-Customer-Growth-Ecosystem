import overviewSlice from "@/data/slices/overview.json";
import salesSlice from "@/data/slices/sales.json";
import productsSlice from "@/data/slices/products.json";
import inventorySlice from "@/data/slices/inventory.json";
import retentionSlice from "@/data/slices/retention.json";
import aiCore from "@/data/slices/ai-core.json";
import { formatCurrency, formatNumber, formatPercent } from "./format";

export interface ExecutiveSection {
  number: string;
  title: string;
  summary: string;
  metrics: string[];
}

export interface ExecutiveReport {
  title: string;
  generatedAt: string;
  period: string;
  datasetNotice: string;
  sections: ExecutiveSection[];
}

export function buildExecutiveReport(): ExecutiveReport {
  const k = overviewSlice.kpis;
  const gA = overviewSlice.segments[0];
  const gB = overviewSlice.segments[1];
  const ret = retentionSlice.retentionComplete;
  const inv = inventorySlice.kpis;
  const fc = salesSlice.forecastKpis;
  const ai = aiCore.kpis;
  const topCat = productsSlice.categories[0];
  const topDc = inventorySlice.centers[0];

  return {
    title: "Executive Business Intelligence Summary",
    generatedAt: new Date().toISOString().slice(0, 10),
    period: `${overviewSlice.dataStart} to ${overviewSlice.dataEnd} (complete months through Nov 2026 for trends)`,
    datasetNotice:
      "Synthetic public dataset (Google BigQuery: bigquery-public-data.thelook_ecommerce). All values are calculated from processed project files and do not represent a real company.",
    sections: [
      {
        number: "01",
        title: "Overall Sales Performance",
        summary: `Completed gross revenue reached ${formatCurrency(k.grossCompletedRevenue)}, with ${formatCurrency(k.returnedRevenue)} (${formatPercent(k.returnShareOfGross, 1)}) returned, leaving ${formatCurrency(k.netRevenue)} in net revenue.`,
        metrics: [
          `Estimated gross profit (item cost only): ${formatCurrency(k.estimatedGrossProfit)}`,
          `Qualifying orders (complete months): ${formatNumber(k.qualifyingOrders)}`,
          `Partial December 2026 (${k.partialMonth.recordedDays} days): ${formatCurrency(k.partialMonth.gross)} gross (excluded from trend comparisons)`,
        ],
      },
      {
        number: "02",
        title: "Customer Intelligence",
        summary: `Out of ${formatNumber(k.totalCustomers)} total customer accounts, ${formatNumber(k.qualifyingBuyers)} placed qualifying purchases totaling ${formatCurrency(k.totalHistoricalValue)} in historical retained sales.`,
        metrics: [
          `Customer Group B (higher-frequency buyers): ${formatNumber(gB.customers)} buyers (${gB.share}%), avg spend ${formatCurrency(gB.avgValue)}, driving ${gB.valueShare}% of past spend`,
          `Customer Group A (occasional buyers): ${formatNumber(gA.customers)} buyers (${gA.share}%), avg spend ${formatCurrency(gA.avgValue)}, driving ${gA.valueShare}% of past spend`,
        ],
      },
      {
        number: "03",
        title: "Retention Performance",
        summary: `In the complete-month retention window (${ret.window}), ${formatPercent(ret.repeatPurchaseRatePct, 2)} of buyers returned to purchase more than once.`,
        metrics: [
          `Repeat buyers: ${formatNumber(ret.repeatCustomers)} | One-time buyers: ${formatNumber(ret.oneTimeCustomers)}`,
          `Median interval between repeat orders: ${Math.round(retentionSlice.intervalMetrics.medianDays)} days`,
          `Full RFM-period repeat rate: ${formatPercent(overviewSlice.rfmRepeat.repeatBuyerSharePct, 2)} (${formatNumber(overviewSlice.rfmRepeat.repeatBuyers)} buyers)`,
        ],
      },
      {
        number: "04",
        title: "Product Performance",
        summary: `${topCat.category} (${topCat.department}) is the highest-revenue category at ${formatCurrency(topCat.completedRevenue)} (${formatPercent(topCat.revenueShare, 1)} of completed revenue).`,
        metrics: [
          `Total departments analyzed: ${productsSlice.departments.length} (Men & Women)`,
          `Total categories analyzed: ${productsSlice.categories.length}`,
          `Estimated product profit covers item cost only — excludes shipping, marketing & overhead`,
        ],
      },
      {
        number: "05",
        title: "Inventory Observations",
        summary: `As of ${inventorySlice.meta.asOfDate}, ${formatNumber(inv.availableUnits)} unsold units are recorded across ${formatNumber(inv.stockedProducts)} products and ${inv.distributionCenters} distribution centers.`,
        metrics: [
          `Estimated inventory cost value (unsold): ${formatCurrency(inv.costValue)}`,
          `Largest center: ${topDc.name} (${formatNumber(topDc.units)} units, ${topDc.sharePct}%)`,
          `Aging > 90 days: ${formatNumber(inv.aging90Units)} units (${inv.aging90Pct}%) — avg age ${Math.round(inv.avgAgeDays).toLocaleString()} days`,
          `Qualifying demand (last 90d): ${formatNumber(inv.sold90Units)} units sold; ${formatNumber(inv.productsZeroSales90)} stocked products had zero recent sales`,
        ],
      },
      {
        number: "06",
        title: "Six-Month Forecast Outlook",
        summary: `Using ${fc.model}, estimated gross completed sales for Jan–Jun 2027 total ${formatCurrency(fc.nextSixTotal)} (${formatCurrency(fc.nextSixAvg)}/month average).`,
        metrics: [
          `Hold-out test accuracy (${fc.testMonths} months): WAPE ${formatPercent(fc.wape, 2)}, MAE ${formatCurrency(fc.mae)}`,
          `Forecasts are statistical estimates, not guaranteed revenue`,
        ],
      },
      {
        number: "07",
        title: "Key Opportunities (Analytical Observations)",
        summary: "Derived strictly from measured concentrations in historical records:",
        metrics: [
          `High return share (${formatPercent(k.returnShareOfGross, 1)}) represents a measurable net-revenue gap to investigate by category`,
          `Converting occasional buyers (Group A: ${formatNumber(gA.customers)}) toward repeat orders could expand long-term revenue`,
          `Review aging inventory categories and zero-recent-sales products when evaluating assortment health`,
        ],
      },
      {
        number: "08",
        title: "Data & Model Limitations",
        summary: "Important transparency caveats for academic and executive review:",
        metrics: [
          `Synthetic dataset — do not treat findings as real-world company performance`,
          `Experimental predictive CLV model (2025 unseen test): ROC-AUC ${ai.rocAuc.toFixed(4)}, revenue WAPE ${formatPercent(ai.regressorWape, 2)}, R² ${ai.regressorR2.toFixed(4)} — useful for directional ranking only, NOT reliable dollar lifetime profit`,
          `Inventory aging reflects cumulative synthetic records from 2019–2026 rather than live warehouse replenishment`,
        ],
      },
    ],
  };
}
