"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, X } from "lucide-react";

const METHODOLOGY_ITEMS = [
  {
    title: "Dataset Source & Synthetic Disclaimer",
    body: "All analytics derive from the public Google BigQuery synthetic dataset (bigquery-public-data.thelook_ecommerce). Findings are academic/demonstration outputs and do NOT represent a real company or live warehouse.",
  },
  {
    title: "Data Coverage & Date Boundaries",
    body: "Historical orders span Jan 2019 – Dec 2026 (2026-12-18 validated snapshot). Trend analyses and period comparisons use complete calendar months only (Feb 2019 – Nov 2026), excluding partial December 2026 (18 recorded days).",
  },
  {
    title: "Revenue, Returns & Estimated Profit",
    body: "Gross Completed Revenue counts valid completed item sales. Net Revenue subtracts returned sales revenue. Estimated Gross Profit equals sale price minus recorded item cost only (excludes shipping, marketing, taxes, and overhead).",
  },
  {
    title: "Customer Segmentation & Historical Value",
    body: "K-means clustering (k=2, silhouette 0.406) groups 66,088 qualifying buyers by recency, frequency, and monetary spend into Customer Group A (occasional buyers) and Customer Group B (higher-frequency buyers). Historical value is past spend, not predicted future profit.",
  },
  {
    title: "Retention & Repeat Purchase Definitions",
    body: "Repeat Purchase Rate measures the share of qualifying buyers with more than one qualifying order. Reported separately for complete calendar months (30.24%) and full RFM history (30.91%).",
  },
  {
    title: "Sales Forecasting Methodology",
    body: "Exponential Smoothing was selected over SARIMA and baselines using a 75-month training / 19-month hold-out test split (WAPE 29.41%, MAE $20,075). The Jan–Jun 2027 forecast is an estimate before returns, not guaranteed revenue.",
  },
  {
    title: "Inventory Aging & Demand Coverage",
    body: "Available inventory counts unsold inventory_items rows (sold_at IS NULL, non-future created_at). Aging uses the validated snapshot date (2026-12-18), never your computer clock. Days of Coverage = Available Units ÷ Average Daily Qualifying Units Sold.",
  },
  {
    title: "Predictive CLV Model Limitations",
    body: "Two-stage experimental 12-month expected sales model evaluated on 2025 unseen records (84,570 customers). Classifier ROC-AUC is 0.6930 (modest ranking signal), while revenue regression WAPE is 131.95% (R² 0.03). Use for directional ranking only.",
  },
];

export function MethodologyModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Data and Methodology"
          className="modal-scrim fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4"
        >
          <motion.div
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.975, y: 6 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="liquid-glass-modal flex max-h-[85dvh] w-full max-w-2xl flex-col overflow-hidden rounded-[24px]"
          >
            <div className="flex items-center justify-between border-b border-[#20232B]/10 bg-white/55 px-4 py-4 sm:px-6">
              <div className="flex items-center gap-2.5">
                <BookOpen className="h-4 w-4 text-[#4F83F1]" />
                <h2 className="text-[17px] font-semibold text-[#20232B]">
                  Data &amp; Methodology
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close methodology dialog"
                className="glass-btn rounded-xl border border-[#20232B]/12 bg-white/80 p-1.5 text-[#4B5563] hover:text-[#20232B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6">
              {METHODOLOGY_ITEMS.map((item) => (
                <div
                  key={item.title}
                  className="rounded-2xl border border-white/90 bg-white/76 p-4 shadow-[0_2px_10px_rgba(55,68,90,0.04)]"
                >
                  <h3 className="text-[13px] font-semibold text-[#20232B]">{item.title}</h3>
                  <p className="mt-1 text-[13.5px] leading-relaxed text-[#4B5563]">{item.body}</p>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#20232B]/10 bg-white/60 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
              <span className="text-[11px] text-[#64748B]">
                Actuals, estimates, forecasts, and experimental outputs are always distinguished.
              </span>
              <button
                type="button"
                onClick={onClose}
                className="glass-btn rounded-xl border border-[#20232B]/12 bg-white px-4 py-2 text-xs font-semibold text-[#20232B]"
              >
                Done
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
