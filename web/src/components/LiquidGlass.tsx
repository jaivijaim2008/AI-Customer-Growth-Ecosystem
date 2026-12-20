"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useSpring,
} from "framer-motion";
import { ChevronDown, Info, SearchX, X } from "lucide-react";
import { DetailPayload, useDetail } from "./DetailPopup";
import { useToast } from "./Toast";

const FAST_SPRING = { type: "spring" as const, stiffness: 440, damping: 34, mass: 0.7 };
const EASE_FAST = [0.22, 1, 0.36, 1] as const;

/* =====================================================================
   AnimatedNumber — Fast, crisp transition (200–280ms feel)
   ===================================================================== */
export function AnimatedNumber({
  value,
  format,
}: {
  value: number;
  format: (v: number) => string;
}) {
  const reduce = useReducedMotion();
  const motionVal = useMotionValue(value);
  const springVal = useSpring(motionVal, { stiffness: 320, damping: 32, mass: 0.5 });
  const [display, setDisplay] = useState(value);
  const isFirst = useRef(true);

  useEffect(() => {
    if (reduce || isFirst.current) {
      isFirst.current = false;
      motionVal.jump(value);
      setDisplay(value);
      return;
    }
    motionVal.set(value);
  }, [value, motionVal, reduce]);

  useMotionValueEvent(springVal, "change", (latest) => {
    if (!reduce) setDisplay(latest);
  });

  return <span>{format(display)}</span>;
}

/* =====================================================================
   FilterInfoButton — Tiny explanation icon next to filters/labels
   ===================================================================== */
export function FilterInfoButton({
  title,
  whatIsIt,
  whatItMeans,
  accent = "blue",
}: {
  title: string;
  whatIsIt: string;
  whatItMeans?: string;
  accent?: DetailPayload["accent"];
}) {
  const { openDetail } = useDetail();
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        openDetail({
          title,
          category: "Filter explanation",
          accent,
          size: "compact",
          whatIsIt,
          whatItMeans,
        });
      }}
      aria-label={`Explain ${title}`}
      title={`Explain ${title}`}
      className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-white/60 hover:text-[var(--text-primary)] active:scale-95"
    >
      <Info className="h-3.5 w-3.5" />
    </button>
  );
}

/* =====================================================================
   GlassKpiCard — Clickable pearl-glass KPI that opens a Detail Popup
   ===================================================================== */
export type GlassAccent = "blue" | "violet" | "cyan" | "teal" | "mint" | "coral" | "amber";

const ACCENT_HEX: Record<GlassAccent, string> = {
  blue: "#4F83F1",
  violet: "#9272E8",
  cyan: "#20BDD6",
  teal: "#35B9A1",
  mint: "#54B78A",
  coral: "#ED8290",
  amber: "#E6B34D",
};

export const GlassKpiCard = React.memo(function GlassKpiCard({
  label,
  value,
  format,
  icon: Icon,
  meta,
  badge,
  accent = "blue",
  onExplain,
}: {
  label: string;
  value: number;
  format: (v: number) => string;
  icon: React.ComponentType<{ className?: string }>;
  meta?: string;
  badge?: {
    text: string;
    tone?: "blue" | "violet" | "cyan" | "teal" | "mint" | "coral" | "amber" | "neutral";
  };
  accent?: GlassAccent;
  onExplain?: () => void;
}) {
  const hex = ACCENT_HEX[accent];

  const badgeColors: Record<string, { bg: string; color: string; border: string }> = {
    blue: { bg: "rgba(79,131,241,0.12)", color: "#3163CC", border: "rgba(79,131,241,0.26)" },
    violet: { bg: "rgba(146,114,232,0.12)", color: "#6F4CC4", border: "rgba(146,114,232,0.26)" },
    cyan: { bg: "rgba(32,189,214,0.12)", color: "#0D8FA6", border: "rgba(32,189,214,0.26)" },
    teal: { bg: "rgba(53,185,161,0.12)", color: "#1C8C77", border: "rgba(53,185,161,0.26)" },
    mint: { bg: "rgba(84,183,138,0.14)", color: "#2D855E", border: "rgba(84,183,138,0.28)" },
    coral: { bg: "rgba(237,130,144,0.14)", color: "#C64558", border: "rgba(237,130,144,0.3)" },
    amber: { bg: "rgba(230,179,77,0.16)", color: "#9C6E12", border: "rgba(230,179,77,0.32)" },
    neutral: { bg: "rgba(255,255,255,0.20)", color: "#5C6472", border: "rgba(255,255,255,0.48)" },
  };

  const bStyle = badge ? badgeColors[badge.tone ?? "neutral"] : null;

  return (
    <motion.button
      type="button"
      onClick={onExplain}
      whileHover={{ y: -1.5, transition: { duration: 0.14, ease: EASE_FAST } }}
      whileTap={{ scale: 0.99, transition: { duration: 0.1 } }}
      className="pearl-surface pearl-surface-interactive group relative flex h-full w-full flex-col justify-between rounded-[20px] p-4 text-left cursor-pointer sm:p-5"
    >
      <div className="flex w-full items-start justify-between gap-2.5">
        <span className="truncate text-[12.5px] font-medium text-[var(--text-secondary)]">
          {label}
        </span>
        <span
          className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-xl transition-transform duration-150 group-hover:scale-105"
          style={{
            backgroundColor: `${hex}18`,
            color: hex,
            border: `1px solid ${hex}2C`,
          }}
        >
          <Icon className="h-4 w-4" />
        </span>
      </div>

      <div className="mt-3.5 flex w-full flex-wrap items-end justify-between gap-2">
        <div className="min-w-0">
          <p className="font-mono-tech text-[26px] font-semibold leading-none tracking-tight text-[var(--text-primary)]">
            <AnimatedNumber value={value} format={format} />
          </p>
          {meta && (
            <p className="mt-2 truncate text-[11.5px] text-[var(--text-muted)]">{meta}</p>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {badge && bStyle && (
            <span
              className="inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-semibold whitespace-nowrap"
              style={{
                backgroundColor: bStyle.bg,
                color: bStyle.color,
                border: `1px solid ${bStyle.border}`,
              }}
            >
              {badge.text}
            </span>
          )}
        </div>
      </div>

      {onExplain && (
        <span className="mt-2.5 flex items-center gap-1 text-[10.5px] font-medium text-[var(--text-muted)] transition-colors group-hover:text-[var(--text-secondary)]">
          <Info className="h-3 w-3" />
          Click for explanation
        </span>
      )}
    </motion.button>
  );
});

/* =====================================================================
   GlassChartCard — Pearl-glass chart panel with built-in Explain icon
   ===================================================================== */
export function GlassChartCard({
  title,
  subtitle,
  controls,
  badge,
  footer,
  onExplain,
  className = "",
  children,
}: {
  title: string;
  subtitle?: string;
  controls?: React.ReactNode;
  badge?: React.ReactNode;
  footer?: React.ReactNode;
  onExplain?: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`pearl-surface flex flex-col rounded-[20px] p-4 sm:p-6 ${className}`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
              {title}
            </h2>
            {badge}
            {onExplain && (
              <button
                type="button"
                onClick={onExplain}
                aria-label={`Explain ${title}`}
                title={`Explain ${title}`}
                className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-white/50 bg-white/15 text-[var(--text-secondary)] transition hover:bg-white/40 hover:text-[var(--text-primary)] active:scale-95"
              >
                <Info className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          {subtitle && (
            <p className="mt-1 text-xs text-[var(--text-secondary)]">{subtitle}</p>
          )}
        </div>
        {controls && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">{controls}</div>
        )}
      </div>

      <div className="mt-4 w-full flex-1">{children}</div>

      {footer && (
        <div className="mt-3 border-t border-[var(--divider)] pt-3 text-[11px] text-[var(--text-secondary)]">
          {footer}
        </div>
      )}
    </section>
  );
}

/* =====================================================================
   GlassFilterPills — Fast spring segmented control (150–200ms)
   ===================================================================== */
export function GlassFilterPills<T extends string>({
  options,
  value,
  onChange,
  layoutId = "pill",
  ariaLabel,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  layoutId?: string;
  ariaLabel?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="liquid-glass-subtle inline-flex flex-wrap items-center gap-0.5 rounded-2xl p-1"
    >
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`glass-btn relative rounded-xl px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap active:scale-[0.96] ${
              active
                ? "text-[var(--text-primary)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={FAST_SPRING}
                className="active-glass-pill absolute inset-0 rounded-xl"
              />
            )}
            <span className="relative z-10">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* =====================================================================
   GlassDropdown — Pearl-glass select menu
   ===================================================================== */
export function GlassDropdown({
  value,
  onChange,
  options,
  ariaLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  ariaLabel: string;
}) {
  return (
    <div className="relative inline-flex items-center">
      <select
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="liquid-glass-subtle appearance-none rounded-xl pl-3 pr-8 py-1.5 text-xs font-medium text-[var(--text-primary)] cursor-pointer focus:outline-none"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} className="bg-white text-[#20232b]">
            {opt.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-[var(--text-secondary)]" />
    </div>
  );
}

/* =====================================================================
   ActiveFilterChips — Snappy entry/exit filter chips
   ===================================================================== */
export interface FilterChipItem {
  key: string;
  label: string;
  onRemove: () => void;
}

export function ActiveFilterChips({
  chips,
  onClearAll,
}: {
  chips: FilterChipItem[];
  onClearAll: () => void;
}) {
  const { showToast } = useToast();
  return (
    <AnimatePresence initial={false}>
      {chips.length > 0 && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.16, ease: EASE_FAST }}
          className="flex flex-wrap items-center gap-2 overflow-hidden pt-1"
        >
          <span className="text-[11px] font-medium text-[var(--text-muted)]">Filtered by:</span>
          <AnimatePresence mode="popLayout">
            {chips.map((chip) => (
              <motion.button
                key={chip.key}
                type="button"
                layout
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ duration: 0.14 }}
                onClick={chip.onRemove}
                aria-label={`Remove filter ${chip.label}`}
                className="glass-btn inline-flex items-center gap-1.5 rounded-full border border-white/55 bg-white/20 px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-primary)] shadow-sm transition hover:bg-white/45 active:scale-95"
              >
                <span>{chip.label}</span>
                <X className="h-3 w-3 text-[var(--text-secondary)]" />
              </motion.button>
            ))}
          </AnimatePresence>
          <button
            type="button"
            onClick={() => {
              onClearAll();
              showToast("All filters cleared");
            }}
            className="text-[11px] font-semibold text-[#4F83F1] underline underline-offset-2 transition hover:opacity-75"
          >
            Clear All
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* =====================================================================
   GlassTable, GlassBadge, EmptyGlassState, ChartTooltip
   ===================================================================== */
export function GlassTable({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`overflow-x-auto overscroll-x-contain rounded-2xl border border-[#20232B]/[0.07] bg-white/55 [-webkit-overflow-scrolling:touch] ${className}`}>
      <table className="w-full text-left text-xs">{children}</table>
    </div>
  );
}

export function GlassBadge({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: "blue" | "violet" | "cyan" | "teal" | "mint" | "coral" | "amber" | "neutral";
}) {
  const styles: Record<typeof tone, string> = {
    blue: "bg-[#4F83F1]/12 text-[#3163CC] border-[#4F83F1]/25",
    violet: "bg-[#9272E8]/12 text-[#6F4CC4] border-[#9272E8]/25",
    cyan: "bg-[#20BDD6]/12 text-[#0D8FA6] border-[#20BDD6]/25",
    teal: "bg-[#35B9A1]/12 text-[#1C8C77] border-[#35B9A1]/25",
    mint: "bg-[#54B78A]/14 text-[#2D855E] border-[#54B78A]/26",
    coral: "bg-[#ED8290]/14 text-[#C64558] border-[#ED8290]/28",
    amber: "bg-[#E6B34D]/16 text-[#9C6E12] border-[#E6B34D]/32",
    neutral: "bg-white/20 text-[#5C6472] border-white/48",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold whitespace-nowrap ${styles[tone]}`}
    >
      {children}
    </span>
  );
}

export function EmptyGlassState({
  message = "No records match the current filters.",
  onReset,
}: {
  message?: string;
  onReset?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--divider)] bg-white/[0.12] px-4 py-10 text-center">
      <SearchX className="h-5 w-5 text-[var(--text-muted)]" />
      <p className="mt-2 text-xs text-[var(--text-secondary)]">{message}</p>
      {onReset && (
        <button
          type="button"
          onClick={onReset}
          className="glass-btn mt-3 rounded-xl border border-white/55 bg-white/22 px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-white/45"
        >
          Clear All
        </button>
      )}
    </div>
  );
}

interface TooltipItem {
  name?: string;
  value?: number | string;
  color?: string;
  dataKey?: string;
  payload?: Record<string, unknown>;
}

export function ChartTooltip({
  active,
  label,
  payload,
  formatLabel,
  formatValue,
  subText,
}: {
  active?: boolean;
  label?: string | number;
  payload?: TooltipItem[];
  formatLabel?: (l: string | number) => string;
  formatValue?: (v: number | string, item: TooltipItem) => string;
  subText?: (l: string | number, payload: TooltipItem[]) => string | null;
}) {
  if (!active || !payload || !payload.length) return null;
  const title = label !== undefined && formatLabel ? formatLabel(label) : label;
  const note = label !== undefined && subText ? subText(label, payload) : null;

  return (
    <div
      className="rounded-xl border border-white/65 px-3.5 py-2.5 text-xs shadow-lg backdrop-blur-2xl"
      style={{ background: "var(--tooltip-bg)" }}
    >
      {title !== undefined && (
        <p className="mb-1.5 font-semibold text-[var(--text-primary)]">{String(title)}</p>
      )}
      <div className="space-y-1">
        {payload.map((entry, idx) => {
          if (entry.value === null || entry.value === undefined) return null;
          return (
            <div key={`${entry.dataKey ?? idx}`} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: entry.color ?? "#4F83F1" }}
                />
                {entry.name}
              </span>
              <span className="font-mono-tech font-semibold text-[var(--text-primary)]">
                {formatValue ? formatValue(entry.value, entry) : String(entry.value)}
              </span>
            </div>
          );
        })}
      </div>
      {note && (
        <p className="mt-1.5 border-t border-[var(--divider)] pt-1.5 text-[10.5px] text-[var(--text-secondary)]">
          {note}
        </p>
      )}
    </div>
  );
}
