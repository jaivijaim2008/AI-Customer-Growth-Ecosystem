import overviewSlice from "@/data/slices/overview.json";
import salesSlice from "@/data/slices/sales.json";
import productsSlice from "@/data/slices/products.json";
import inventorySlice from "@/data/slices/inventory.json";
import retentionSlice from "@/data/slices/retention.json";
import aiCore from "@/data/slices/ai-core.json";
import { formatCurrency, formatNumber, formatPercent } from "./format";

export interface AssistantResponse {
  answer: string;
  evidence: string[];
  interpretation: string;
  limitations: string[];
  link?: { label: string; href: string };
  sourceLabel: string;
}

export const SUGGESTED_QUESTIONS: string[] = [
  "Which customer segment has the highest average historical purchase value?",
  "What is the repeat purchase rate?",
  "Which products generate the highest completed revenue?",
  "What is the upcoming six-month sales forecast?",
  "Which product categories have the most available inventory?",
  "Which distribution centre has the greatest available inventory?",
  "What proportion of customers make repeat purchases?",
  "What are the major limitations of the predictive customer value model?",
  "Which products show high available inventory relative to recent sales?",
  "Summarize the overall business performance.",
];

const SYNTHETIC_NOTE =
  "Calculated from synthetic public e-commerce data (thelook_ecommerce) — not a real company.";

export function askBusinessAssistant(question: string): AssistantResponse {
  const q = question.trim().toLowerCase();
  const k = overviewSlice.kpis;
  const gA = overviewSlice.segments[0];
  const gB = overviewSlice.segments[1];
  const ret = retentionSlice.retentionComplete;
  const inv = inventorySlice.kpis;
  const fc = salesSlice.forecastKpis;
  const ai = aiCore.kpis;

  // 1. Customer segment value
  if (q.includes("segment") || q.includes("group a") || q.includes("group b") || q.includes("cluster")) {
    return {
      answer: `Customer Group B (higher-frequency repeat buyers) has the highest average historical purchase value at ${formatCurrency(gB.avgValue)} per buyer, compared with ${formatCurrency(gA.avgValue)} for Customer Group A.`,
      evidence: [
        `Customer Group B: ${formatNumber(gB.customers)} buyers (${gB.share}%), avg ${gB.avgFrequency.toFixed(2)} orders, total spend ${formatCurrency(gB.totalValue)} (${gB.valueShare}% share)`,
        `Customer Group A: ${formatNumber(gA.customers)} buyers (${gA.share}%), avg ${gA.avgFrequency.toFixed(2)} orders, total spend ${formatCurrency(gA.totalValue)} (${gA.valueShare}% share)`,
        `Total qualifying buyers analyzed: ${formatNumber(overviewSlice.rfmRepeat.qualifyingBuyers)}`,
      ],
      interpretation:
        "Although Group B represents roughly 3 in 10 buyers, it generates more than half (54.2%) of all recorded historical customer spending.",
      limitations: [
        SYNTHETIC_NOTE,
        "Historical customer value is past recorded spend, not future profit or guaranteed lifetime value.",
      ],
      link: { label: "Explore Customers", href: "/customers" },
      sourceLabel: "customer_segments.parquet & customer_historical_value_profiles.parquet",
    };
  }

  // 2. Repeat purchase rate / proportion of repeat customers
  if (q.includes("repeat") || q.includes("retention") || q.includes("return to buy") || q.includes("proportion")) {
    return {
      answer: `In the complete-month retention window (Feb 2019 – Nov 2026), ${formatPercent(ret.repeatPurchaseRatePct, 2)} of buying customers placed more than one qualifying purchase. Across the full RFM observation record, it is ${formatPercent(overviewSlice.rfmRepeat.repeatBuyerSharePct, 2)}.`,
      evidence: [
        `Complete-month window: ${formatNumber(ret.repeatCustomers)} repeat buyers out of ${formatNumber(ret.qualifyingCustomers)} qualifying buyers (${formatNumber(ret.oneTimeCustomers)} one-time)`,
        `Full RFM record: ${formatNumber(overviewSlice.rfmRepeat.repeatBuyers)} repeat buyers out of ${formatNumber(overviewSlice.rfmRepeat.qualifyingBuyers)} buyers`,
        `Median wait between repeat orders: ${Math.round(retentionSlice.intervalMetrics.medianDays)} days`,
      ],
      interpretation:
        "Roughly 30 out of every 100 purchasing customers return for another order, making retention a meaningful lever for repeat revenue.",
      limitations: [
        SYNTHETIC_NOTE,
        "Partial December 2026 (18 recorded days) is excluded from the complete-month retention calculation.",
      ],
      link: { label: "Open Retention Analysis", href: "/retention" },
      sourceLabel: "repeat_purchase_summary.csv & purchase_interval_summary.csv",
    };
  }

  // 3. Top products / categories by completed revenue
  if ((q.includes("product") || q.includes("categor")) && (q.includes("revenue") || q.includes("sales") || q.includes("highest") || q.includes("top"))) {
    const topCats = productsSlice.categories.slice(0, 5);
    const topProds = productsSlice.topProducts120.slice(0, 3);
    return {
      answer: `${topCats[0].category} (${topCats[0].department}) leads all categories with ${formatCurrency(topCats[0].completedRevenue)} in completed sales (${formatPercent(topCats[0].revenueShare, 1)} of store completed revenue).`,
      evidence: [
        ...topCats.map(
          (c, i) => `${i + 1}. ${c.category} (${c.department}): ${formatCurrency(c.completedRevenue)} completed | ${formatCurrency(c.estGrossProfit)} est. profit`
        ),
        `Top individual product: ${topProds[0].name} (${formatCurrency(topProds[0].completedRevenue)})`,
      ],
      interpretation:
        "A small set of outerwear, denim, and apparel categories drives a disproportionate share of completed revenue.",
      limitations: [
        SYNTHETIC_NOTE,
        "Estimated gross profit reflects sale price minus item cost only — excludes shipping, marketing, and overhead.",
      ],
      link: { label: "Open Products", href: "/products" },
      sourceLabel: "category_sales_performance.csv & products.parquet",
    };
  }

  // 4. Six-month sales forecast
  if (q.includes("forecast") || q.includes("next 6") || q.includes("six-month") || q.includes("future sales") || q.includes("2027")) {
    return {
      answer: `The projected Jan–Jun 2027 gross completed sales forecast is ${formatCurrency(fc.nextSixTotal)} total (averaging ${formatCurrency(fc.nextSixAvg)} per month), generated using ${fc.model}.`,
      evidence: [
        ...salesSlice.forecast.map(
          (f) => `${f.label}: ${formatCurrency(f.forecast)} (estimated before returns)`
        ),
        `Hold-out test accuracy (${fc.testMonths} months, ${fc.testStart} to ${fc.testEnd}): WAPE ${formatPercent(fc.wape, 2)}, MAE ${formatCurrency(fc.mae)}, RMSE ${formatCurrency(fc.rmse)}`,
      ],
      interpretation:
        "The model projects a steady monthly run rate, though past test error (~29%) means real outcomes can vary materially.",
      limitations: [
        SYNTHETIC_NOTE,
        "Forecasts are statistical estimates before returns, NOT guaranteed revenue.",
      ],
      link: { label: "Open Sales & Forecast", href: "/sales" },
      sourceLabel: "monthly_sales_forecast_next_6_months.csv & forecast_model_comparison.csv",
    };
  }

  // 5. Distribution centre
  if (q.includes("distribution") || q.includes("center") || q.includes("centre") || q.includes("warehouse")) {
    const top3 = inventorySlice.centers.slice(0, 3);
    return {
      answer: `${top3[0].name} holds the greatest available inventory with ${formatNumber(top3[0].units)} unsold units (${top3[0].sharePct}% of total stock, ${formatCurrency(top3[0].costValue)} cost value).`,
      evidence: top3.map(
        (c, i) => `${i + 1}. ${c.name}: ${formatNumber(c.units)} units (${c.sharePct}%) | ${formatCurrency(c.costValue)} cost | ${formatNumber(c.products)} products`
      ),
      interpretation:
        `Inventory is spread across all ${inv.distributionCenters} distribution centers with meaningful concentration in the top hubs.`,
      limitations: [SYNTHETIC_NOTE, `Snapshot as of ${inventorySlice.meta.asOfDate}; not live warehouse telemetry.`],
      link: { label: "Open Inventory", href: "/inventory" },
      sourceLabel: "distribution_centers.parquet & inventory_items.parquet",
    };
  }

  // 6. High available inventory relative to recent sales
  if (q.includes("high available") || q.includes("relative to") || q.includes("coverage") || q.includes("overstock") || q.includes("slow")) {
    const highCov = inventorySlice.categoryDemand
      .filter((c) => c.coverageDays90 !== null)
      .sort((a, b) => (b.coverageDays90 ?? 0) - (a.coverageDays90 ?? 0))
      .slice(0, 4);
    return {
      answer: `Across all ${formatNumber(inv.stockedProducts)} stocked products, ${formatNumber(inv.highCoverageProducts365)} have more than 365 days of estimated coverage based on last-90-day qualifying sales, and ${formatNumber(inv.productsZeroSales90)} recorded zero qualifying sales in those 90 days.`,
      evidence: [
        ...highCov.map(
          (c) => `${c.category}: ${formatNumber(c.units)} available vs ${formatNumber(c.sold90)} sold in 90d (~${Math.round(c.coverageDays90 ?? 0)} days coverage)`
        ),
      ],
      interpretation:
        "Coverage reflects unsold units divided by recent average daily qualifying sales. High coverage is common here because unsold synthetic inventory records accumulate from 2019–2026.",
      limitations: [
        SYNTHETIC_NOTE,
        "High coverage should NOT be treated as a confirmed real-world overstock alert without supplier and replenishment records.",
      ],
      link: { label: "Inspect Inventory Coverage", href: "/inventory" },
      sourceLabel: "inventory_items.parquet & order_items.parquet",
    };
  }

  // 7. Available inventory categories
  if (q.includes("inventory") || q.includes("stock") || q.includes("aging") || q.includes("aged")) {
    const topCats = inventorySlice.categoryDemand.slice(0, 4);
    return {
      answer: `As of ${inventorySlice.meta.asOfDate}, there are ${formatNumber(inv.availableUnits)} available unsold units (${formatCurrency(inv.costValue)} estimated cost value) across ${inventorySlice.categories.length} categories. ${topCats[0].category} holds the largest stock.`,
      evidence: [
        ...topCats.map(
          (c, i) => `${i + 1}. ${c.category}: ${formatNumber(c.units)} units | ${formatCurrency(c.costValue)} cost | ${formatNumber(c.aging90)} aged 90+d`
        ),
        `Average inventory age: ${Math.round(inv.avgAgeDays).toLocaleString()} days (${inv.aging90Pct}% older than 90 days)`,
      ],
      interpretation:
        "Inventory cost value represents recorded unit cost of unsold records, distinct from retail price or sales revenue.",
      limitations: [SYNTHETIC_NOTE, `Aging measured strictly against ${inventorySlice.meta.asOfDate}.`],
      link: { label: "Open Inventory", href: "/inventory" },
      sourceLabel: "inventory_items.parquet & products.parquet",
    };
  }

  // 8. Predictive CLV model limitations
  if (q.includes("limitation") || q.includes("model") || q.includes("clv") || q.includes("accurate") || q.includes("reliable") || q.includes("ai")) {
    return {
      answer: `The experimental predictive customer value model provides useful ranking signal for who may buy next year (ROC-AUC ${ai.rocAuc.toFixed(4)}), but has weak dollar-amount accuracy (WAPE ${formatPercent(ai.regressorWape, 2)}, R² ${ai.regressorR2.toFixed(4)}).`,
      evidence: [
        `2025 unseen test set: ${formatNumber(ai.customersScored)} customers (${formatPercent(ai.actualBuyerShare, 2)} actually bought)`,
        `Purchase-propensity classifier: ROC-AUC ${ai.rocAuc.toFixed(4)}, Avg Precision ${ai.averagePrecision.toFixed(4)}, Brier ${ai.brier.toFixed(4)}`,
        `Expected 12-month sales regressor: WAPE ${formatPercent(ai.regressorWape, 2)}, R² ${ai.regressorR2.toFixed(4)}, Bias ${formatPercent(ai.regressorBias, 2)}`,
      ],
      interpretation:
        "Use the score to prioritize directional outreach ranking, NOT to budget exact revenue or claim proven lifetime profitability.",
      limitations: [
        SYNTHETIC_NOTE,
        "Only slightly outperforms a simple historical baseline (WAPE ~134.47%) for dollar predictions.",
      ],
      link: { label: "Inspect AI Insights", href: "/ai-insights" },
      sourceLabel: "predictive_clv_model_metrics.csv & customer_clv_predictions_2025.csv",
    };
  }

  // 9. Overall business summary
  if (q.includes("summary") || q.includes("overall") || q.includes("overview") || q.includes("business") || q.includes("perform")) {
    return {
      answer: `Overall business performance shows ${formatCurrency(k.grossCompletedRevenue)} in completed gross sales (${formatCurrency(k.netRevenue)} net after ${formatPercent(k.returnShareOfGross, 1)} returns), ${formatNumber(k.qualifyingBuyers)} buying customers, a ${formatPercent(ret.repeatPurchaseRatePct, 2)} complete-month repeat rate, and ${formatNumber(inv.availableUnits)} unsold inventory units.`,
      evidence: [
        `Net revenue: ${formatCurrency(k.netRevenue)} | Est. gross profit: ${formatCurrency(k.estimatedGrossProfit)}`,
        `Qualifying orders: ${formatNumber(k.qualifyingOrders)} | Customers: ${formatNumber(k.totalCustomers)} total`,
        `Jan–Jun 2027 forecast: ${formatCurrency(fc.nextSixTotal)} (${fc.model})`,
        `Inventory cost value: ${formatCurrency(inv.costValue)} across ${inv.distributionCenters} centers`,
      ],
      interpretation:
        "The highest-leverage analytical themes are the 41.1% return share, repeat-buyer concentration (Group B drives 54.2% of spend), and large aged synthetic inventory balances.",
      limitations: [
        SYNTHETIC_NOTE,
        "Combines historical actuals (through Nov 2026 complete months), forecast estimates (2027 H1), and snapshot inventory (2026-12-18).",
      ],
      link: { label: "Go to Executive Overview", href: "/" },
      sourceLabel: "Verified project slices across all 7 modules",
    };
  }

  // Honest grounded fallback
  return {
    answer:
      "I can only answer questions supported by the verified datasets in this project (sales, customers, retention, products, inventory, forecasts, and predictive model evaluation).",
    evidence: [
      "Try asking about customer segments, repeat purchase rate, top products/categories, the 6-month forecast, distribution centers, aged inventory, or model limitations.",
    ],
    interpretation:
      "Restricting answers strictly to verified project data ensures no invented revenue, stock, or customer figures are ever presented.",
    limitations: [SYNTHETIC_NOTE],
    link: { label: "View Overview", href: "/" },
    sourceLabel: "Grounded analytics query engine",
  };
}
