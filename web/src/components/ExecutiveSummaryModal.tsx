"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Copy, FileDown, FileText, X } from "lucide-react";
import { buildExecutiveReport } from "@/lib/executiveSummary";
import { exportPdfReport } from "@/lib/reportExports";
import { useToast } from "./Toast";

export function ExecutiveSummaryModal({
  open,
  onClose,
  scopeLabel,
}: {
  open: boolean;
  onClose: () => void;
  scopeLabel: string;
}) {
  const { showToast } = useToast();
  const [mounted, setMounted] = useState(false);
  const report = useMemo(() => buildExecutiveReport(), []);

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

  const handleCopy = async () => {
    const text = [
      report.title,
      `Generated: ${report.generatedAt} | Period: ${report.period}`,
      report.datasetNotice,
      "",
      ...report.sections.flatMap((s) => [
        `${s.number}. ${s.title}`,
        s.summary,
        ...s.metrics.map((m) => `  - ${m}`),
        "",
      ]),
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      showToast("Executive summary copied");
    } catch {
      showToast("Unable to copy — browser denied clipboard access");
    }
  };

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
          aria-label="Executive Summary Report"
          className="modal-scrim fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4"
        >
          <motion.div
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.975, y: 6 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="liquid-glass-modal flex max-h-[86dvh] w-full max-w-2xl flex-col overflow-hidden rounded-[24px]"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#20232B]/10 bg-white/55 px-4 py-4 sm:px-6">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#4F83F1]">
                  <FileText className="h-3.5 w-3.5" />
                  Management Report
                </div>
                <h2 className="mt-1 text-[18px] font-semibold text-[#20232B]">{report.title}</h2>
                <p className="mt-0.5 text-[11.5px] text-[#596273]">
                  Generated {report.generatedAt} · {report.period}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close executive summary"
                className="glass-btn rounded-xl border border-[#20232B]/12 bg-white/80 p-1.5 text-[#4B5563] hover:text-[#20232B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3.5 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6">
              <div className="rounded-xl border border-[#E6B34D]/45 bg-[#FEF6E2]/90 px-4 py-2.5 text-xs text-[#6E4D0E]">
                {report.datasetNotice}
              </div>

              {report.sections.map((sec) => (
                <div
                  key={sec.number}
                  className="rounded-2xl border border-white/90 bg-white/78 p-4 shadow-[0_2px_10px_rgba(55,68,90,0.04)]"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tech text-[11px] font-semibold text-[#4F83F1]">
                      {sec.number}
                    </span>
                    <h3 className="text-[14px] font-semibold text-[#20232B]">{sec.title}</h3>
                  </div>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#303744]">
                    {sec.summary}
                  </p>
                  <ul className="mt-2 space-y-1 text-[12.5px] text-[#4B5563]">
                    {sec.metrics.map((m) => (
                      <li key={m}>• {m}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#20232B]/10 bg-white/60 px-4 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-6">
              <button
                type="button"
                onClick={handleCopy}
                className="glass-btn inline-flex items-center gap-1.5 rounded-xl border border-[#20232B]/12 bg-white px-3.5 py-2 text-xs font-semibold text-[#20232B]"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy Text
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await exportPdfReport(scopeLabel);
                      showToast("PDF report downloaded");
                    } catch {
                      showToast("PDF export failed");
                    }
                  }}
                  className="glass-btn inline-flex items-center gap-1.5 rounded-xl bg-[#1F232C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#313745]"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  Download PDF
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="glass-btn rounded-xl border border-[#20232B]/12 bg-white px-4 py-2 text-xs font-semibold text-[#20232B]"
                >
                  Close
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
