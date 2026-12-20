"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Download, FileSpreadsheet, FileText, FileType2, Loader2 } from "lucide-react";
import { exportExcelWorkbook, exportPdfReport, exportSummaryCsv } from "@/lib/reportExports";
import { useToast } from "./Toast";

export function ExportReportsMenu({ scopeLabel }: { scopeLabel: string }) {
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  const runExport = async (kind: "csv" | "xlsx" | "pdf") => {
    setBusy(kind);
    try {
      if (kind === "csv") {
        await exportSummaryCsv(scopeLabel);
        showToast("CSV summary downloaded");
      } else if (kind === "xlsx") {
        await exportExcelWorkbook(scopeLabel);
        showToast("Excel workbook (.xlsx) downloaded");
      } else {
        await exportPdfReport(scopeLabel);
        showToast("PDF management report downloaded");
      }
      setOpen(false);
    } catch {
      showToast(`Export failed (${kind.toUpperCase()})`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Export and Reports"
        title="Export & Reports"
        className="glass-btn inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/75 bg-white/48 px-2.5 sm:h-8.5 sm:px-3 text-xs font-semibold text-[var(--text-primary)] shadow-[0_2px_10px_rgba(60,72,98,0.06)] transition hover:bg-white/75 whitespace-nowrap"
      >
        <Download className="h-3.5 w-3.5 shrink-0 text-[#35B9A1]" />
        <span className="hidden lg:inline">Export &amp; Reports</span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.97 }}
            transition={{ duration: 0.14 }}
            className="liquid-glass-modal absolute right-0 top-full z-50 mt-2 w-[min(16rem,calc(100vw-1.5rem))] rounded-2xl p-2"
          >
            <p className="px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B]">
              Download verified report
            </p>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => runExport("csv")}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs text-[#20232B] transition hover:bg-white/70 active:bg-white/80 disabled:opacity-50"
            >
              {busy === "csv" ? <Loader2 className="h-4 w-4 animate-spin text-[#4F83F1]" /> : <FileType2 className="h-4 w-4 text-[#4F83F1]" />}
              <div>
                <p className="font-semibold">Export CSV</p>
                <p className="text-[10.5px] text-[#596273]">Summary metrics (UTF-8)</p>
              </div>
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => runExport("xlsx")}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs text-[#20232B] transition hover:bg-white/70 active:bg-white/80 disabled:opacity-50"
            >
              {busy === "xlsx" ? <Loader2 className="h-4 w-4 animate-spin text-[#217450]" /> : <FileSpreadsheet className="h-4 w-4 text-[#217450]" />}
              <div>
                <p className="font-semibold">Export Excel (.xlsx)</p>
                <p className="text-[10.5px] text-[#596273]">8 structured analytical sheets</p>
              </div>
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => runExport("pdf")}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs text-[#20232B] transition hover:bg-white/70 active:bg-white/80 disabled:opacity-50"
            >
              {busy === "pdf" ? <Loader2 className="h-4 w-4 animate-spin text-[#6A44C9]" /> : <FileText className="h-4 w-4 text-[#6A44C9]" />}
              <div>
                <p className="font-semibold">Export PDF Report</p>
                <p className="text-[10.5px] text-[#596273]">Multi-page executive summary</p>
              </div>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
