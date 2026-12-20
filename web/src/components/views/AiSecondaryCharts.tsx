"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import { ChevronDown } from "lucide-react";
import aiDetails from "@/data/slices/ai-details.json";
import { formatCurrency, formatNumber, formatPercent } from "@/lib/format";
import { labelFeature } from "@/lib/labels";
import {
  ChartTooltip,
  GlassChartCard,
  GlassFilterPills,
  GlassTable,
} from "@/components/LiquidGlass";
import { useDetail } from "@/components/DetailPopup";

const AiSecondaryChartsImpl = () => {
  const { openDetail } = useDetail();
  const [featureTab, setFeatureTab] = useState<"classifier" | "regressor">("classifier");
  const [evalOpen, setEvalOpen] = useState(false);

  const featureRows = useMemo(() => {
    const src =
      featureTab === "classifier"
        ? aiDetails.featureImportance.classifier
        : aiDetails.featureImportance.regressor;
    return src.slice(0, 7).map((f) => ({
      feature: labelFeature(f.feature),
      raw: f.feature,
      pct: Number((f.importance * 100).toFixed(1)),
    }));
  }, [featureTab]);

  return (
    <div className="space-y-5">
      {/* Reliability + Scatter + Factors Influencing Predictions */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <GlassChartCard
          title="How reliable are buyer chances?"
          subtitle="Estimated vs. actual % who bought (10 groups)"
        >
          <div className="h-[235px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={aiDetails.calibration} margin={{ top: 8, right: 10, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="decile" stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v) => `${v}%`} stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} width={40} />
                <Tooltip
                  content={
                    <ChartTooltip
                      formatLabel={(l) => `Priority group ${l} of 10`}
                      formatValue={(v) => `${Number(v).toFixed(1)}%`}
                    />
                  }
                />
                <Line
                  type="monotone"
                  dataKey="predRatePct"
                  name="Estimated %"
                  stroke="#4F83F1"
                  strokeWidth={2.2}
                  dot={{ r: 3, fill: "#4F83F1" }}
                  animationDuration={200}
                />
                <Line
                  type="monotone"
                  dataKey="actualRatePct"
                  name="Actually bought %"
                  stroke="#20BDD6"
                  strokeWidth={2.2}
                  dot={{ r: 3, fill: "#20BDD6" }}
                  animationDuration={220}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </GlassChartCard>

        <GlassChartCard
          title="Estimated vs. actual spending"
          subtitle="400 sampled accounts — wide spread shows uncertainty"
        >
          <div className="h-[235px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 8, right: 10, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                <XAxis type="number" dataKey="predicted" tickFormatter={(v) => `$${v}`} stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} />
                <YAxis type="number" dataKey="actual" tickFormatter={(v) => `$${v}`} stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} width={44} />
                <ZAxis range={[24, 24]} />
                <Tooltip content={<ChartTooltip formatValue={(v) => formatCurrency(Number(v))} />} />
                <Scatter
                  name="Customers"
                  data={aiDetails.scatter}
                  fill="#ED8290"
                  fillOpacity={0.62}
                  isAnimationActive={false}
                />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </GlassChartCard>

        <GlassChartCard
          title="Factors influencing predictions"
          subtitle="Click a bar to explain that factor (clues, not causes)"
          controls={
            <GlassFilterPills
              layoutId="ai-fi"
              ariaLabel="Choose prediction type"
              value={featureTab}
              onChange={setFeatureTab}
              options={[
                { value: "classifier", label: "Buy chance" },
                { value: "regressor", label: "Spend size" },
              ]}
            />
          }
        >
          <div className="h-[235px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={featureRows}
                layout="vertical"
                margin={{ top: 4, right: 12, left: 4, bottom: 4 }}
                onClick={(st) => {
                  const f = st?.activePayload?.[0]?.payload as (typeof featureRows)[number] | undefined;
                  if (f) {
                    openDetail({
                      title: f.feature,
                      category: "Factor influencing predictions",
                      accent: featureTab === "classifier" ? "cyan" : "violet",
                      size: "compact",
                      value: `${f.pct.toFixed(1)}% weight`,
                      whatIsIt: `Relative importance of this input inside the ${featureTab === "classifier" ? "purchase-likelihood" : "spending-amount"} model.`,
                      whatItMeans:
                        "Higher weight means the model relied on this clue more heavily when ordering customers — it does NOT prove cause and effect.",
                      source: "reports/predictive_clv_feature_importance.csv",
                    });
                  }
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" horizontal={false} />
                <XAxis type="number" tickFormatter={(v) => `${v}%`} stroke="var(--chart-axis)" fontSize={10} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="feature" width={144} stroke="var(--chart-axis)" fontSize={9.5} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip formatValue={(v) => `${Number(v).toFixed(1)}% weight`} />} />
                <Bar
                  dataKey="pct"
                  name="Influence"
                  fill={featureTab === "classifier" ? "#20BDD6" : "#9272E8"}
                  radius={[0, 6, 6, 0]}
                  maxBarSize={16}
                  animationDuration={200}
                  className="cursor-pointer"
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassChartCard>
      </div>

      {/* Expandable Technical Details — click ANY metric row to explain! */}
      <section className="pearl-surface overflow-hidden rounded-[20px]">
        <button
          type="button"
          onClick={() => setEvalOpen((v) => !v)}
          aria-expanded={evalOpen}
          className="flex w-full items-center justify-between gap-3 px-6 py-4 text-left transition hover:bg-white/[0.16]"
        >
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Technical details (optional)</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Click any row to explain its exact machine-learning accuracy metrics
            </p>
          </div>
          <ChevronDown
            className={`h-4 w-4 text-[var(--text-secondary)] transition-transform duration-150 ${evalOpen ? "rotate-180" : ""}`}
          />
        </button>

        <AnimatePresence initial={false}>
          {evalOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.16 }}
              className="overflow-hidden border-t border-[var(--divider)]"
            >
              <div className="space-y-4 p-6">
                <GlassTable>
                  <thead className="bg-white/[0.16] text-[var(--text-secondary)]">
                    <tr>
                      <th className="px-3 py-2.5 font-semibold">Test Set</th>
                      <th className="px-3 py-2.5 font-semibold">Model</th>
                      <th className="px-3 py-2.5 font-semibold text-right">ROC-AUC</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Avg Prec.</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Brier</th>
                      <th className="px-3 py-2.5 font-semibold text-right">MAE</th>
                      <th className="px-3 py-2.5 font-semibold text-right">RMSE</th>
                      <th className="px-3 py-2.5 font-semibold text-right">WAPE</th>
                      <th className="px-3 py-2.5 font-semibold text-right">R²</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Bias</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--divider)] font-mono-tech">
                    {aiDetails.metrics.map((m, idx) => (
                      <tr
                        key={`${m.split}-${m.model}-${idx}`}
                        onClick={() =>
                          openDetail({
                            title: `${m.model} (${m.split.replace("_", " ")})`,
                            category: "Model evaluation row",
                            accent: "cyan",
                            whatIsIt: `Held-out evaluation score measured on ${formatNumber(m.customers)} customers.`,
                            stats: [
                              ...(m.roc_auc !== null ? [{ label: "ROC-AUC", value: m.roc_auc.toFixed(4), tone: "cyan" as const }] : []),
                              ...(m.average_precision !== null ? [{ label: "Average Precision", value: m.average_precision.toFixed(4), tone: "blue" as const }] : []),
                              ...(m.brier_score !== null ? [{ label: "Brier Score", value: m.brier_score.toFixed(4), tone: "default" as const }] : []),
                              ...(m.mae !== null ? [{ label: "MAE", value: formatCurrency(m.mae), tone: "amber" as const }] : []),
                              ...(m.wape_pct !== null ? [{ label: "WAPE", value: formatPercent(m.wape_pct, 2), tone: "coral" as const }] : []),
                              ...(m.r2 !== null ? [{ label: "R²", value: m.r2.toFixed(4), tone: "default" as const }] : []),
                            ],
                            source: "reports/predictive_clv_model_metrics.csv",
                          })
                        }
                        className="cursor-pointer hover:bg-[var(--row-hover)]"
                      >
                        <td className="px-3 py-2 font-sans text-[var(--text-secondary)]">{m.split.replace("_", " ")}</td>
                        <td className="px-3 py-2 font-sans font-medium text-[var(--text-primary)]">{m.model}</td>
                        <td className="px-3 py-2 text-right">{m.roc_auc === null ? "—" : m.roc_auc.toFixed(4)}</td>
                        <td className="px-3 py-2 text-right">{m.average_precision === null ? "—" : m.average_precision.toFixed(4)}</td>
                        <td className="px-3 py-2 text-right">{m.brier_score === null ? "—" : m.brier_score.toFixed(4)}</td>
                        <td className="px-3 py-2 text-right">{m.mae === null ? "—" : formatCurrency(m.mae)}</td>
                        <td className="px-3 py-2 text-right">{m.rmse === null ? "—" : formatCurrency(m.rmse)}</td>
                        <td className="px-3 py-2 text-right">{m.wape_pct === null ? "—" : formatPercent(m.wape_pct, 2)}</td>
                        <td className="px-3 py-2 text-right">{m.r2 === null ? "—" : m.r2.toFixed(4)}</td>
                        <td className="px-3 py-2 text-right">{m.total_prediction_bias_pct === null ? "—" : formatPercent(m.total_prediction_bias_pct, 2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </GlassTable>

                <div className="flex flex-wrap gap-2 text-xs">
                  {aiDetails.kmeans.map((k) => (
                    <button
                      key={k.k}
                      type="button"
                      onClick={() =>
                        openDetail({
                          title: `Testing ${k.k} customer groups`,
                          category: "Group separation score",
                          accent: k.k === 2 ? "mint" : "violet",
                          size: "compact",
                          value: k.silhouette_score.toFixed(3),
                          valueSub: "higher = cleaner separation",
                          whatIsIt:
                            "Silhouette score measures how neatly buyers fit inside their assigned group vs. neighboring groups (-1 to +1).",
                          whatItMeans:
                            k.k === 2
                              ? "2 groups achieved the cleanest separation and are easiest to explain to business teams."
                              : "Splitting into more groups reduced separation quality.",
                          source: "reports/kmeans_evaluation.csv",
                        })
                      }
                      className={`rounded-xl border px-3 py-1 font-mono-tech transition hover:bg-white/36 ${
                        k.k === 2
                          ? "border-white/72 bg-white/36 font-semibold text-[var(--text-primary)]"
                          : "border-white/45 bg-white/[0.14] text-[var(--text-secondary)]"
                      }`}
                    >
                      {k.k} groups · {k.silhouette_score.toFixed(3)}
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    </div>
  );
};

export const AiSecondaryCharts = React.memo(AiSecondaryChartsImpl);
export default AiSecondaryCharts;
