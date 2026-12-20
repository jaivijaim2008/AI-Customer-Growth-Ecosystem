import overviewSlice from "@/data/slices/overview.json";
import salesSlice from "@/data/slices/sales.json";
import productsSlice from "@/data/slices/products.json";
import inventorySlice from "@/data/slices/inventory.json";
import retentionSlice from "@/data/slices/retention.json";
import aiCore from "@/data/slices/ai-core.json";
import { buildExecutiveReport } from "./executiveSummary";
import { formatCurrency, formatNumber, formatPercent } from "./format";

export async function exportSummaryCsv(scopeLabel: string) {
  const k = overviewSlice.kpis;
  const rows: string[][] = [
    ["Section", "Metric", "Value", "Notes"],
    ["Report Scope", "Filter / View", scopeLabel, "Synthetic BigQuery dataset (thelook_ecommerce)"],
    ["Sales", "Completed Gross Revenue (USD)", String(k.grossCompletedRevenue), "Before returns"],
    ["Sales", "Returned Revenue (USD)", String(k.returnedRevenue), `${k.returnShareOfGross}% of gross`],
    ["Sales", "Net Revenue (USD)", String(k.netRevenue), "Completed minus returned"],
    ["Sales", "Estimated Gross Profit (USD)", String(k.estimatedGrossProfit), "Item cost only"],
    ["Customers", "Total Accounts", String(k.totalCustomers), "All customer records"],
    ["Customers", "Qualifying Buyers", String(k.qualifyingBuyers), "With qualifying purchase"],
    ["Retention", "Repeat Purchase Rate (Complete Months %)", String(retentionSlice.retentionComplete.repeatPurchaseRatePct), retentionSlice.retentionComplete.window],
    ["Forecast", "Jan-Jun 2027 Gross Forecast (USD)", String(salesSlice.forecastKpis.nextSixTotal), salesSlice.forecastKpis.model],
    ["Inventory", "Available Units", String(inventorySlice.kpis.availableUnits), `As of ${inventorySlice.meta.asOfDate}`],
    ["Inventory", "Estimated Cost Value (USD)", String(inventorySlice.kpis.costValue), "Unit cost basis, not revenue"],
    ["Inventory", "Distribution Centers", String(inventorySlice.kpis.distributionCenters), "All centers in dataset"],
    ["AI Model", "2025 Test ROC-AUC", String(aiCore.kpis.rocAuc), "Experimental ranking reliability"],
    ["AI Model", "2025 Test Revenue WAPE (%)", String(aiCore.kpis.regressorWape), "High dollar prediction error"],
  ];

  const csv = "\uFEFF" + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `executive_analytics_summary_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function exportExcelWorkbook(scopeLabel: string) {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();
  const report = buildExecutiveReport();

  // Sheet 1: Executive Summary
  const execRows = [
    ["Metric / Section", "Details"],
    ["Report Title", report.title],
    ["Generated", report.generatedAt],
    ["Active Scope", scopeLabel],
    ["Period", report.period],
    ["Disclaimer", report.datasetNotice],
    [],
    ["Section", "Summary"],
    ...report.sections.map((s) => [`${s.number}. ${s.title}`, `${s.summary} ${s.metrics.join(" | ")}`]),
  ];
  const wsExec = XLSX.utils.aoa_to_sheet(execRows);
  wsExec["!cols"] = [{ wch: 30 }, { wch: 95 }];
  XLSX.utils.book_append_sheet(wb, wsExec, "Executive Summary");

  // Sheet 2: Sales Analysis (monthly)
  const wsSales = XLSX.utils.json_to_sheet(
    salesSlice.monthlyAll.map((m) => ({
      Month: m.month,
      "Completed Gross Revenue (USD)": m.gross,
      "Returned Revenue (USD)": m.returned,
      "Net Revenue (USD)": m.net,
      "Completed Orders": m.completedOrders,
    }))
  );
  XLSX.utils.book_append_sheet(wb, wsSales, "Sales Analysis");

  // Sheet 3: Forecasting
  const wsFc = XLSX.utils.json_to_sheet(
    salesSlice.forecast.map((f) => ({
      Month: f.month,
      Period: f.label,
      "Forecasted Gross Sales (USD)": f.forecast,
      Model: salesSlice.forecastKpis.model,
      "Test WAPE (%)": salesSlice.forecastKpis.wape,
    }))
  );
  XLSX.utils.book_append_sheet(wb, wsFc, "Forecasting");

  // Sheet 4: Customer Intelligence
  const wsCust = XLSX.utils.json_to_sheet(
    overviewSlice.segments.map((s) => ({
      Group: s.cluster === 1 ? "Customer Group B" : "Customer Group A",
      Buyers: s.customers,
      "Share of Buyers (%)": s.share,
      "Avg Frequency (Orders)": s.avgFrequency,
      "Avg Historical Spend (USD)": s.avgValue,
      "Total Historical Spend (USD)": s.totalValue,
      "Spend Share (%)": s.valueShare,
      "Repeat Share (%)": s.repeatShare,
    }))
  );
  XLSX.utils.book_append_sheet(wb, wsCust, "Customer Intelligence");

  // Sheet 5: Product Performance
  const wsProd = XLSX.utils.json_to_sheet(
    productsSlice.categories.map((c) => ({
      Category: c.category,
      Department: c.department,
      "Completed Revenue (USD)": c.completedRevenue,
      "Returned Revenue (USD)": c.returnedRevenue,
      "Net Revenue (USD)": c.netRevenue,
      "Est. Gross Profit (USD)": c.estGrossProfit,
      "Margin (%)": c.marginPct,
      "Units Sold": c.units,
    }))
  );
  XLSX.utils.book_append_sheet(wb, wsProd, "Product Performance");

  // Sheet 6: Inventory Intelligence
  const wsInv = XLSX.utils.json_to_sheet(
    inventorySlice.centers.map((c) => ({
      "Distribution Center": c.name,
      "Available Units": c.units,
      "Share (%)": c.sharePct,
      "Est. Cost Value (USD)": c.costValue,
      "Avg Age (Days)": c.avgAge,
      "Aged 90+ Units": c.aging90,
      "Stocked Products": c.products,
    }))
  );
  XLSX.utils.book_append_sheet(wb, wsInv, "Inventory Intelligence");

  // Sheet 7: Retention Analysis
  const wsRet = XLSX.utils.json_to_sheet([
    { Metric: "Window", Value: retentionSlice.retentionComplete.window },
    { Metric: "Qualifying Customers", Value: retentionSlice.retentionComplete.qualifyingCustomers },
    { Metric: "Repeat Customers", Value: retentionSlice.retentionComplete.repeatCustomers },
    { Metric: "One-Time Customers", Value: retentionSlice.retentionComplete.oneTimeCustomers },
    { Metric: "Repeat Purchase Rate (%)", Value: retentionSlice.retentionComplete.repeatPurchaseRatePct },
    { Metric: "Median Days Between Repeat Orders", Value: retentionSlice.intervalMetrics.medianDays },
  ]);
  XLSX.utils.book_append_sheet(wb, wsRet, "Retention Analysis");

  // Sheet 8: Data Definitions
  const wsDef = XLSX.utils.json_to_sheet([
    { Term: "Dataset Source", Definition: "Google BigQuery public synthetic dataset: bigquery-public-data.thelook_ecommerce" },
    { Term: "Net Revenue", Definition: "Completed sales revenue minus returned sales revenue." },
    { Term: "Estimated Gross Profit", Definition: "Completed sale price minus recorded item cost (excludes shipping/marketing/overhead)." },
    { Term: "Available Inventory", Definition: "Inventory item records where sold_at IS NULL and created_at_is_future = FALSE." },
    { Term: "Inventory Cost Value", Definition: "Sum of recorded unit cost for available unsold units (not sales revenue)." },
    { Term: "Days of Coverage", Definition: "Available Units / Average Daily Qualifying Units Sold." },
    { Term: "Predictive CLV", Definition: "Experimental 12-month expected sales model (ROC-AUC 0.693, WAPE 131.95%). Ranking use only." },
  ]);
  XLSX.utils.book_append_sheet(wb, wsDef, "Data Definitions");

  XLSX.writeFile(wb, `customer_growth_intelligence_report_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export async function exportPdfReport(scopeLabel: string) {
  const { jsPDF } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const report = buildExecutiveReport();
  const k = overviewSlice.kpis;
  const inv = inventorySlice.kpis;

  // Cover Header
  doc.setFillColor(243, 245, 250);
  doc.rect(0, 0, 595, 165, "F");
  doc.setTextColor(31, 35, 44);
  doc.setFontSize(10);
  doc.text("AI-POWERED CUSTOMER GROWTH ECOSYSTEM", 40, 48);
  doc.setFontSize(22);
  doc.text("Executive Management Report", 40, 82);
  doc.setFontSize(10);
  doc.setTextColor(92, 100, 114);
  doc.text(`Generated: ${report.generatedAt}   |   Scope: ${scopeLabel}`, 40, 108);
  doc.text(`Data Period: ${report.period}`, 40, 124);
  doc.text("Synthetic public dataset (thelook_ecommerce) — not a real company.", 40, 144);

  // Executive KPI Table
  autoTable(doc, {
    startY: 185,
    head: [["Key Metric", "Value", "Context"]],
    body: [
      ["Completed Gross Revenue", formatCurrency(k.grossCompletedRevenue), "Before returns"],
      ["Net Revenue", formatCurrency(k.netRevenue), `After ${formatPercent(k.returnShareOfGross, 1)} returns`],
      ["Total Customers", formatNumber(k.totalCustomers), `${formatNumber(k.qualifyingBuyers)} placed qualifying orders`],
      ["Repeat Purchase Rate", formatPercent(retentionSlice.retentionComplete.repeatPurchaseRatePct, 2), "Complete-month window"],
      ["6-Month Forecast (Jan–Jun 2027)", formatCurrency(salesSlice.forecastKpis.nextSixTotal), `${salesSlice.forecastKpis.model} (estimate)`],
      ["Available Inventory", `${formatNumber(inv.availableUnits)} units`, `Cost value ${formatCurrency(inv.costValue)}`],
      ["CLV Model (2025 Test)", `ROC-AUC ${aiCore.kpis.rocAuc.toFixed(3)}`, `WAPE ${formatPercent(aiCore.kpis.regressorWape, 1)} — experimental`],
    ],
    headStyles: { fillColor: [31, 35, 44] },
    styles: { fontSize: 9, cellPadding: 6 },
    margin: { left: 40, right: 40 },
  });

  // Narrative Sections
  let y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 360) + 26;
  for (const sec of report.sections) {
    if (y > 720) {
      doc.addPage();
      y = 48;
    }
    doc.setFontSize(12);
    doc.setTextColor(31, 35, 44);
    doc.text(`${sec.number}. ${sec.title}`, 40, y);
    y += 16;
    doc.setFontSize(9.5);
    doc.setTextColor(65, 72, 86);
    const wrapped = doc.splitTextToSize(sec.summary, 515) as string[];
    doc.text(wrapped, 40, y);
    y += wrapped.length * 13 + 4;
    for (const m of sec.metrics) {
      const mLines = doc.splitTextToSize(`• ${m}`, 505) as string[];
      if (y + mLines.length * 12 > 790) {
        doc.addPage();
        y = 48;
      }
      doc.setFontSize(8.8);
      doc.setTextColor(92, 100, 114);
      doc.text(mLines, 48, y);
      y += mLines.length * 12 + 2;
    }
    y += 10;
  }

  // Distribution Centers Summary Page
  doc.addPage();
  doc.setFontSize(14);
  doc.setTextColor(31, 35, 44);
  doc.text("Distribution Centers Overview", 40, 48);
  autoTable(doc, {
    startY: 66,
    head: [["Center", "Available Units", "Share %", "Est. Cost Value", "Aged 90+ Units"]],
    body: inventorySlice.centers.map((c) => [
      c.name,
      formatNumber(c.units),
      `${c.sharePct.toFixed(1)}%`,
      formatCurrency(c.costValue),
      formatNumber(c.aging90),
    ]),
    headStyles: { fillColor: [32, 143, 166] },
    styles: { fontSize: 9, cellPadding: 6 },
    margin: { left: 40, right: 40 },
  });

  // Top Categories Page Table
  const catStartY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 300) + 32;
  doc.setFontSize(14);
  doc.setTextColor(31, 35, 44);
  doc.text("Top Product Categories (Completed Sales)", 40, catStartY);
  autoTable(doc, {
    startY: catStartY + 14,
    head: [["Category", "Dept.", "Completed Sales", "Returned", "Est. Profit"]],
    body: productsSlice.categories.slice(0, 10).map((c) => [
      c.category,
      c.department,
      formatCurrency(c.completedRevenue),
      formatCurrency(c.returnedRevenue),
      formatCurrency(c.estGrossProfit),
    ]),
    headStyles: { fillColor: [79, 131, 241] },
    styles: { fontSize: 9, cellPadding: 6 },
    margin: { left: 40, right: 40 },
  });

  doc.save(`executive_report_${new Date().toISOString().slice(0, 10)}.pdf`);
}
