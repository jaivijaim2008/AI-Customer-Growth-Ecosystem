"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  Calendar,
  ChevronDown,
  Database,
  HelpCircle,
  Lightbulb,
  X,
} from "lucide-react";

export interface DetailStat {
  label: string;
  value: string;
  tone?: "default" | "blue" | "violet" | "cyan" | "teal" | "mint" | "coral" | "amber";
}

export interface DetailPayload {
  /** 1. Title & category badge */
  title: string;
  category?: string;
  accent?: "blue" | "violet" | "cyan" | "teal" | "mint" | "coral" | "amber";
  /** 3. Current result */
  value?: string;
  valueSub?: string;
  /** Compact popup for short items vs drawer/modal for deep items */
  size?: "compact" | "drawer";
  /** 2. What is this? */
  whatIsIt: string;
  /** 4. What does it mean? */
  whatItMeans?: string;
  /** 5. How is it calculated? */
  formula?: string;
  /** 6. Why is it important? */
  whyImportant?: string;
  /** 7. What does the data show? */
  stats?: DetailStat[];
  observations?: string[];
  /** 8. Data source */
  source?: string;
  /** 9. Observation period */
  period?: string;
  /** Active filter scope if relevant */
  filterScope?: string;
  /** 10. Important limitations */
  limitations?: string[];
  /** Optional navigation action */
  action?: { label: string; href: string };
}

interface DetailContextValue {
  detail: DetailPayload | null;
  openDetail: (payload: DetailPayload) => void;
  closeDetail: () => void;
}

const DetailContext = createContext<DetailContextValue | null>(null);

const ACCENT_HEX: Record<NonNullable<DetailPayload["accent"]>, string> = {
  blue: "#2B5ED7",
  violet: "#6A44C9",
  cyan: "#0B7F96",
  teal: "#157B68",
  mint: "#217450",
  coral: "#BE3C50",
  amber: "#996A12",
};

const STAT_COLOR: Record<NonNullable<DetailStat["tone"]>, string> = {
  default: "#20232B",
  blue: "#2B5ED7",
  violet: "#6A44C9",
  cyan: "#0B7F96",
  teal: "#157B68",
  mint: "#217450",
  coral: "#B8374B",
  amber: "#8D6110",
};

export function DetailProvider({ children }: { children: React.ReactNode }) {
  const [detail, setDetail] = useState<DetailPayload | null>(null);
  const [advOpen, setAdvOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const openDetail = useCallback((payload: DetailPayload) => {
    if (document.activeElement instanceof HTMLElement) {
      prevFocusRef.current = document.activeElement;
    }
    setAdvOpen(false);
    setDetail(payload);
  }, []);

  const closeDetail = useCallback(() => {
    setDetail(null);
    const prev = prevFocusRef.current;
    prevFocusRef.current = null;
    if (prev && prev.isConnected) {
      window.requestAnimationFrame(() => prev.focus());
    }
  }, []);

  useEffect(() => {
    if (!detail) return;
    const raf = window.requestAnimationFrame(() => closeBtnRef.current?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeDetail();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKey);
    };
  }, [detail, closeDetail]);

  const accentHex = detail?.accent ? ACCENT_HEX[detail.accent] : "#4F83F1";
  const isDrawer = detail?.size === "drawer";

  return (
    <DetailContext.Provider value={{ detail, openDetail, closeDetail }}>
      {children}

      {mounted &&
        createPortal(
          <AnimatePresence>
            {detail && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                onClick={closeDetail}
                role="dialog"
                aria-modal="true"
                aria-label={detail.title}
                className={`modal-scrim fixed inset-0 z-[100] flex p-3 sm:p-5 ${
                  isDrawer ? "items-stretch justify-end" : "items-center justify-center"
                }`}
              >
            <motion.div
              onClick={(e) => e.stopPropagation()}
              initial={
                isDrawer
                  ? { opacity: 0, x: 28 }
                  : { opacity: 0, scale: 0.96, y: 12 }
              }
              animate={
                isDrawer
                  ? { opacity: 1, x: 0 }
                  : { opacity: 1, scale: 1, y: 0 }
              }
              exit={
                isDrawer
                  ? { opacity: 0, x: 20 }
                  : { opacity: 0, scale: 0.975, y: 6 }
              }
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className={`flex flex-col overflow-hidden rounded-[24px] ${
                isDrawer
                  ? "liquid-glass-drawer h-full w-full max-w-lg"
                  : "liquid-glass-modal max-h-[86dvh] w-full max-w-xl"
              }`}
            >
              {/* Fixed Header */}
              <div className="shrink-0 flex items-start justify-between gap-3 border-b border-[#20232B]/10 bg-white/50 px-4 py-4 sm:px-6">
                <div className="min-w-0 space-y-1">
                  {detail.category && (
                    <span
                      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                      style={{
                        color: accentHex,
                        backgroundColor: `${accentHex}16`,
                        border: `1px solid ${accentHex}38`,
                      }}
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: accentHex }}
                      />
                      {detail.category}
                    </span>
                  )}
                  <h3 className="text-[17px] font-semibold leading-snug text-[#20232B] sm:text-[18px]">
                    {detail.title}
                  </h3>
                </div>
                <button
                  ref={closeBtnRef}
                  type="button"
                  onClick={closeDetail}
                  aria-label="Close details"
                  className="glass-btn shrink-0 rounded-xl border border-[#20232B]/12 bg-white/75 p-2 text-[#4B5563] shadow-sm hover:bg-white hover:text-[#20232B]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Scrollable body — high-contrast 15px readable text */}
              <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-5 text-[15px] leading-[1.6] text-[#303744] sm:px-6">
                {/* 3. Current result */}
                {detail.value && (
                  <div className="rounded-2xl border border-white/90 bg-white/76 px-4.5 py-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_4px_14px_rgba(55,68,90,0.06)]">
                    <span className="block text-[12px] font-medium text-[#596273]">
                      Current result
                    </span>
                    <div className="mt-1.5 flex flex-wrap items-baseline gap-2.5">
                      <span
                        className="font-mono-tech text-[28px] font-semibold leading-none tracking-tight"
                        style={{ color: accentHex }}
                      >
                        {detail.value}
                      </span>
                      {detail.valueSub && (
                        <span className="text-[13.5px] font-medium text-[#4B5563]">
                          {detail.valueSub}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* 2. What is this? */}
                <div className="space-y-1.5">
                  <h4 className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wider text-[#596273]">
                    <HelpCircle className="h-3.5 w-3.5" style={{ color: accentHex }} />
                    What is this?
                  </h4>
                  <p className="text-[15px] text-[#303744]">{detail.whatIsIt}</p>
                </div>

                {/* 4. What does it mean? */}
                {detail.whatItMeans && (
                  <div className="space-y-1.5">
                    <h4 className="text-[12px] font-semibold uppercase tracking-wider text-[#596273]">
                      What does this result mean?
                    </h4>
                    <p className="text-[15px] text-[#303744]">{detail.whatItMeans}</p>
                  </div>
                )}

                {/* 7. Breakdown stats grid */}
                {detail.stats && detail.stats.length > 0 && (
                  <div className="grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-2">
                    {detail.stats.map((st) => (
                      <div
                        key={st.label}
                        className="rounded-xl border border-white/90 bg-white/76 px-3.5 py-3 shadow-[0_2px_10px_rgba(55,68,90,0.04)]"
                      >
                        <span className="block text-[12px] font-medium text-[#596273]">
                          {st.label}
                        </span>
                        <span
                          className="mt-1 block font-mono-tech text-[15px] font-semibold"
                          style={{ color: STAT_COLOR[st.tone ?? "default"] }}
                        >
                          {st.value}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Observed findings */}
                {detail.observations && detail.observations.length > 0 && (
                  <div className="space-y-2 rounded-2xl border border-white/90 bg-white/74 p-4">
                    <h4 className="text-[12px] font-semibold uppercase tracking-wider text-[#596273]">
                      What the data shows
                    </h4>
                    <ul className="space-y-1.5 text-[14.5px] leading-[1.55] text-[#303744]">
                      {detail.observations.map((obs) => (
                        <li key={obs} className="flex items-start gap-2.5">
                          <span
                            className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full"
                            style={{ backgroundColor: accentHex }}
                          />
                          <span>{obs}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* 6. Why is it important? */}
                {detail.whyImportant && (
                  <div
                    className="flex items-start gap-3 rounded-2xl px-4 py-3.5 text-[14.5px] leading-[1.55]"
                    style={{
                      backgroundColor: `${accentHex}14`,
                      border: `1px solid ${accentHex}34`,
                    }}
                  >
                    <Lightbulb
                      className="mt-0.5 h-4 w-4 shrink-0"
                      style={{ color: accentHex }}
                    />
                    <div className="text-[#303744]">
                      <strong className="font-semibold text-[#20232B]">
                        Why this matters:{" "}
                      </strong>
                      <span>{detail.whyImportant}</span>
                    </div>
                  </div>
                )}

                {/* 5. Formula & 8-9. Source / Period */}
                {(detail.formula || detail.source || detail.period || detail.filterScope) && (
                  <div className="space-y-2.5 rounded-2xl border border-white/90 bg-white/72 p-4 text-[13.5px] leading-[1.55]">
                    {detail.formula && (
                      <div className="flex items-start gap-2.5">
                        <Calculator className="mt-1 h-4 w-4 shrink-0 text-[#596273]" />
                        <div>
                          <span className="font-semibold text-[#20232B]">
                            How it is calculated:{" "}
                          </span>
                          <span className="selectable-text text-[#4B5563]">{detail.formula}</span>
                        </div>
                      </div>
                    )}
                    {detail.period && (
                      <div className="flex items-start gap-2.5">
                        <Calendar className="mt-1 h-4 w-4 shrink-0 text-[#596273]" />
                        <div>
                          <span className="font-semibold text-[#20232B]">
                            Observation period:{" "}
                          </span>
                          <span className="text-[#4B5563]">{detail.period}</span>
                        </div>
                      </div>
                    )}
                    {detail.filterScope && (
                      <div className="flex items-start gap-2.5">
                        <Database className="mt-1 h-4 w-4 shrink-0 text-[#596273]" />
                        <div>
                          <span className="font-semibold text-[#20232B]">
                            Current filter scope:{" "}
                          </span>
                          <span className="text-[#4B5563]">
                            {detail.filterScope}
                          </span>
                        </div>
                      </div>
                    )}
                    {detail.source && (
                      <div className="flex items-start gap-2.5">
                        <Database className="mt-1 h-4 w-4 shrink-0 text-[#596273]" />
                        <div>
                          <span className="font-semibold text-[#20232B]">
                            Data source:{" "}
                          </span>
                          <span className="selectable-text font-mono-tech text-[12.5px] text-[#4B5563]">
                            {detail.source}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 10. Expandable limitations */}
                {detail.limitations && detail.limitations.length > 0 && (
                  <div className="overflow-hidden rounded-2xl border border-[#D8A235]/50 bg-[#FEF6E2]/90">
                    <button
                      type="button"
                      onClick={() => setAdvOpen((v) => !v)}
                      aria-expanded={advOpen}
                      className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-[13px] font-semibold text-[#6E4D0E] transition hover:bg-[#FDF0CC]/60"
                    >
                      <span className="inline-flex items-center gap-2">
                        <AlertTriangle className="h-4 w-4 text-[#B57B11]" />
                        Important limitations &amp; notes ({detail.limitations.length})
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 transition-transform duration-150 ${
                          advOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {advOpen && (
                        <motion.ul
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.16 }}
                          className="space-y-1.5 overflow-hidden border-t border-[#D8A235]/30 px-4 py-3 text-[13px] leading-[1.5] text-[#4F370B]"
                        >
                          {detail.limitations.map((lim) => (
                            <li key={lim}>• {lim}</li>
                          ))}
                        </motion.ul>
                      )}
                    </AnimatePresence>
                  </div>
                )}
              </div>

              {/* Fixed Footer */}
              <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 border-t border-[#20232B]/10 bg-white/58 px-4 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-6">
                <span className="hidden text-[12px] text-[#64748B] sm:inline">
                  Press Esc or click outside to close
                </span>
                {detail.action ? (
                  <Link
                    href={detail.action.href}
                    onClick={closeDetail}
                    className="glass-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-[13px] font-semibold text-white"
                    style={{
                      backgroundColor: accentHex,
                      boxShadow: `0 6px 16px -4px ${accentHex}66`,
                    }}
                  >
                    {detail.action.label}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={closeDetail}
                    className="glass-btn rounded-xl border border-[#20232B]/14 bg-white/82 px-4 py-2 text-[13px] font-semibold text-[#20232B] shadow-sm hover:bg-white"
                  >
                    Done
                  </button>
                )}
              </div>
            </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </DetailContext.Provider>
  );
}

export function useDetail() {
  const ctx = useContext(DetailContext);
  if (!ctx) throw new Error("useDetail must be used within DetailProvider");
  return ctx;
}
