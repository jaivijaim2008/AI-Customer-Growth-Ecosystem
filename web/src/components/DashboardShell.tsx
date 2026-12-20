"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Box,
  LayoutGrid,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Repeat,
  Search,
  Sparkles,
  TrendingUp,
  Users,
  Warehouse,
  X,
} from "lucide-react";
import metaSlice from "@/data/slices/meta.json";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { ExportReportsMenu } from "./ExportReportsMenu";
import { useGlobalFilters } from "./GlobalFilterContext";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: LayoutGrid, color: "#4F83F1" },
  { href: "/customers", label: "Customers", icon: Users, color: "#9272E8" },
  { href: "/sales", label: "Sales", icon: TrendingUp, color: "#E6B34D" },
  { href: "/products", label: "Products", icon: Package, color: "#35B9A1" },
  { href: "/inventory", label: "Inventory", icon: Warehouse, color: "#0D8FA6" },
  { href: "/retention", label: "Retention", icon: Repeat, color: "#54B78A" },
  { href: "/ai-insights", label: "AI Insights", icon: Sparkles, color: "#20BDD6" },
] as const;

interface SearchEntry {
  t: string;
  k: string;
  s: string;
  h: string;
  q: string;
}

interface SearchHit {
  t: string;
  k: string;
  s: string;
  h: string;
}

function SearchBox({
  query,
  onQueryChange,
  results,
  showResults,
  loading,
  onPick,
  inputClassName,
  resultsClassName,
  inputRef,
  autoFocus,
}: {
  query: string;
  onQueryChange: (v: string) => void;
  results: SearchHit[];
  showResults: boolean;
  loading: boolean;
  onPick: (href: string) => void;
  inputClassName: string;
  resultsClassName: string;
  inputRef?: React.Ref<HTMLInputElement>;
  autoFocus?: boolean;
}) {
  return (
    <>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
      <input
        ref={inputRef}
        type="search"
        inputMode="search"
        enterKeyHint="search"
        autoFocus={autoFocus}
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        placeholder="Search products, countries..."
        aria-label="Search across dashboard"
        className={inputClassName}
      />
      {query && (
        <button
          type="button"
          onClick={() => onQueryChange("")}
          aria-label="Clear search"
          className="absolute right-2 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}

      <AnimatePresence>
        {showResults && (
          <motion.div
            initial={{ opacity: 0, y: 5, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 3, scale: 0.98 }}
            transition={{ duration: 0.13 }}
            className={`liquid-glass-modal absolute z-50 mt-2 max-h-[60vh] overflow-y-auto rounded-2xl p-1.5 ${resultsClassName}`}
          >
            {results.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-[var(--text-secondary)]">
                {loading
                  ? "Loading search index..."
                  : `No matching results for "${query.trim()}"`}
              </p>
            ) : (
              results.map((hit, i) => (
                <button
                  key={`${hit.t}-${hit.k}-${i}`}
                  type="button"
                  onClick={() => onPick(hit.h)}
                  className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-xs transition hover:bg-white/60 active:bg-white/70"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-[#20232B]">{hit.k}</p>
                    <p className="truncate text-[10.5px] text-[#4B5563]">{hit.s}</p>
                  </div>
                  <span className="shrink-0 rounded-md border border-[#20232B]/10 bg-white/70 px-1.5 py-0.5 text-[10px] font-medium text-[#4B5563]">
                    {hit.t}
                  </span>
                </button>
              ))
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

const BrandMark = React.memo(function BrandMark({ compact }: { compact: boolean }) {
  return (
    <Link href="/" prefetch className="flex items-center gap-2.5 min-w-0">
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-md"
        style={{
          background: "linear-gradient(135deg, #4F83F1 0%, #9272E8 55%, #20BDD6 100%)",
          boxShadow: "0 6px 16px -4px rgba(79, 131, 241, 0.42)",
        }}
      >
        <svg
          viewBox="0 0 24 24"
          className="h-4.5 w-4.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          aria-hidden="true"
        >
          <path d="M4 16l5-5 4 4 7-8" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="20" cy="7" r="1.5" fill="currentColor" stroke="none" />
        </svg>
      </span>
      {!compact && (
        <div className="min-w-0 overflow-hidden whitespace-nowrap">
          <span className="block truncate text-[13.5px] font-semibold tracking-tight text-[var(--text-primary)]">
            Customer Growth
          </span>
          <span className="block truncate text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--text-muted)]">
            Business Insights
          </span>
        </div>
      )}
    </Link>
  );
});

const NavLinks = React.memo(function NavLinks({
  pathname,
  compact,
}: {
  pathname: string;
  compact: boolean;
}) {
  return (
    <nav aria-label="Main navigation" className="space-y-1">
      {NAV_ITEMS.map((item) => {
        const isActive = pathname === item.href;
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            prefetch
            aria-label={item.label}
            className={`sidebar-link relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-colors duration-150 ${
              compact ? "justify-center px-2" : ""
            } ${
              isActive
                ? "active-glass-pill text-[var(--text-primary)]"
                : "text-[var(--text-secondary)] hover:bg-white/24 hover:text-[var(--text-primary)]"
            }`}
          >
            <Icon
              className="relative z-10 h-4 w-4 shrink-0"
              style={{ color: isActive ? item.color : undefined }}
            />
            {compact ? (
              <span
                role="tooltip"
                className="sidebar-tooltip absolute left-full top-1/2 z-50 ml-3 whitespace-nowrap rounded-lg border border-white/80 px-2.5 py-1 text-[11.5px] font-medium text-[#20232B] shadow-md backdrop-blur-xl"
                style={{ background: "var(--tooltip-bg)" }}
              >
                {item.label}
              </span>
            ) : (
              <span className="relative z-10 truncate whitespace-nowrap">
                {item.label}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
});

/**
 * Stable independent Flexbox Sidebar.
 * - Collapsed: 76px icon rail.
 * - Expanded: 236px sidebar with labels.
 * - Never overlays, hides, unmounts, or clips the main dashboard.
 * - Switches cleanly in one frame (no continuous width reflow / chart redraw storm).
 */
const DesktopSidebar = React.memo(function DesktopSidebar({
  pathname,
  collapsed,
  onToggle,
}: {
  pathname: string;
  collapsed: boolean;
  onToggle: () => void;
}) {
  return (
    <aside
      aria-label="Sidebar navigation"
      data-collapsed={collapsed ? "true" : "false"}
      className="sticky top-5 z-40 hidden h-[calc(100vh-2.5rem)] shrink-0 lg:block"
      style={{ width: collapsed ? 76 : 236 }}
    >
      <div className="liquid-glass-chrome flex h-full w-full flex-col justify-between rounded-[22px] p-3.5">
        <div className="space-y-6">
          <div className={`flex items-center ${collapsed ? "justify-center" : "px-1"}`}>
            <BrandMark compact={collapsed} />
          </div>
          <NavLinks pathname={pathname} compact={collapsed} />
        </div>

        <div className="space-y-2 border-t border-[var(--divider)] pt-3">
          {!collapsed && (
            <div className="overflow-hidden whitespace-nowrap rounded-xl border border-white/48 bg-white/14 px-3 py-2 text-[10.5px] text-[var(--text-secondary)]">
              <span className="flex items-center gap-1.5 font-semibold text-[#2D855E]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#54B78A]" />
                Simulated store data
              </span>
              <span className="mt-0.5 block font-mono-tech text-[10px] text-[var(--text-muted)]">
                {metaSlice.dataStart.slice(0, 7)} to {metaSlice.dataEnd.slice(0, 7)}
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={onToggle}
            aria-label={collapsed ? "Show menu labels" : "Hide menu labels"}
            title={collapsed ? "Expand menu" : "Collapse menu"}
            className={`glass-btn flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-white/24 hover:text-[var(--text-primary)] ${
              collapsed ? "justify-center px-2" : ""
            }`}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4 shrink-0" />
            ) : (
              <>
                <PanelLeftClose className="h-4 w-4 shrink-0" />
                <span className="whitespace-nowrap">Hide menu</span>
              </>
            )}
          </button>
        </div>
      </div>
    </aside>
  );
});

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query, 130);
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchIndex, setSearchIndex] = useState<SearchEntry[] | null>(null);
  const searchLoadingRef = useRef(false);
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const mobileSearchRef = useRef<HTMLDivElement>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);

  const toggleSidebar = useCallback(() => {
    setCollapsed((prev) => !prev);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    setMobileSearchOpen(false);
    setSearchFocused(false);
  }, [pathname]);

  // Lock page scroll while the mobile drawer or mobile search is open
  useEffect(() => {
    if (!mobileOpen && !mobileSearchOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileOpen, mobileSearchOpen]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchWrapRef.current && !searchWrapRef.current.contains(target)) {
        setSearchFocused(false);
      }
      if (mobileSearchRef.current && !mobileSearchRef.current.contains(target)) {
        // Keep open when tapping the toggle button itself
        if (!(target instanceof Element && target.closest("[data-mobile-search-toggle]"))) {
          setMobileSearchOpen(false);
        }
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  // Lazy-fetch compact search index ONLY on first search focus (cached in memory)
  const ensureSearchIndex = useCallback(() => {
    if (searchIndex || searchLoadingRef.current) return;
    searchLoadingRef.current = true;
    fetch("/search-index.json")
      .then((res) => (res.ok ? res.json() : []))
      .then((data: SearchEntry[]) => {
        setSearchIndex(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        setSearchIndex([]);
      })
      .finally(() => {
        searchLoadingRef.current = false;
      });
  }, [searchIndex]);

  const searchResults = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    if (!q) return [];
    const hits: SearchHit[] = [];
    for (const nav of NAV_ITEMS) {
      if (nav.label.toLowerCase().includes(q)) {
        hits.push({ t: "Page", k: nav.label, s: `Open ${nav.label}`, h: nav.href });
      }
    }
    if (searchIndex) {
      for (const entry of searchIndex) {
        if (entry.q.includes(q)) {
          hits.push(entry);
          if (hits.length >= 8) break;
        }
      }
    }
    return hits.slice(0, 8);
  }, [debouncedQuery, searchIndex]);

  const activeItem = NAV_ITEMS.find((n) => n.href === pathname) ?? NAV_ITEMS[0];
  const { department, category } = useGlobalFilters();
  const exportScope = `${activeItem.label} · ${department === "all" ? "All departments" : department} · ${category === "all" ? "All categories" : category}`;

  const handlePick = useCallback(
    (href: string) => {
      setSearchFocused(false);
      setMobileSearchOpen(false);
      setQuery("");
      router.push(href);
    },
    [router]
  );

  const showSearchResults = searchFocused && debouncedQuery.trim().length > 0;

  return (
    <div className="app-shell relative min-h-screen w-full">
      {/* Persistent Light Pearl ambient backdrop */}
      <div className="pearl-stage" aria-hidden="true">
        <div className="pearl-mesh" />
        <div className="pearl-bands" />
      </div>

      {/* Independent Flexbox Shell: Sidebar + Main Content side-by-side */}
      <div className="relative z-10 flex min-h-screen w-full items-start gap-3 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:gap-4 sm:p-4 lg:gap-5 lg:p-5">
        <DesktopSidebar pathname={pathname} collapsed={collapsed} onToggle={toggleSidebar} />

        {/* Mobile Drawer */}
        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
              className="fixed inset-0 z-50 flex bg-[#1F232C]/18 backdrop-blur-[4px] lg:hidden"
              onClick={() => setMobileOpen(false)}
            >
              <motion.aside
                initial={{ x: -268 }}
                animate={{ x: 0 }}
                exit={{ x: -268 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                onClick={(e) => e.stopPropagation()}
                className="liquid-glass-drawer m-3 flex max-h-[calc(100dvh-1.5rem)] w-64 flex-col justify-between overflow-y-auto rounded-[24px] p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
              >
                <div className="space-y-6">
                  <div className="flex items-center justify-between">
                    <BrandMark compact={false} />
                    <button
                      type="button"
                      onClick={() => setMobileOpen(false)}
                      aria-label="Close menu"
                      className="glass-btn rounded-xl p-1.5 text-[var(--text-secondary)] hover:bg-white/40"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <NavLinks pathname={pathname} compact={false} />
                </div>

                <div className="rounded-xl border border-white/48 bg-white/16 px-3 py-2 text-[10.5px] text-[var(--text-secondary)]">
                  Simulated store data (demonstration sample, not a real company).
                </div>
              </motion.aside>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main Content Column — ALWAYS mounted, ALWAYS occupies remaining width */}
        <div className="flex min-w-0 flex-1 flex-col gap-5">
          {/* Persistent Floating Glass Top Toolbar */}
          <header className="liquid-glass-chrome sticky top-2 z-50 rounded-[18px] px-3.5 py-2.5 sm:top-4 sm:px-5 lg:top-5">
            <div className="flex items-center justify-between gap-2 sm:gap-3">
            <div className="flex items-center gap-2 min-w-0 sm:gap-2.5">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open menu"
                className="glass-btn inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/60 bg-white/35 text-[var(--text-primary)] lg:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>
              <span
                className="hidden h-2.5 w-2.5 shrink-0 rounded-full shadow-sm sm:block"
                style={{ backgroundColor: activeItem.color }}
              />
              <h1 className="truncate text-[15px] font-semibold tracking-tight text-[var(--text-primary)] sm:text-[17px]">
                {activeItem.label}
              </h1>
              <Link
                href="/sales"
                prefetch
                title="View complete sales period and forecast"
                className="glass-btn hidden md:inline-flex items-center gap-1.5 rounded-full border border-white/70 bg-white/45 px-2.5 py-0.5 font-mono-tech text-[10.5px] font-medium text-[var(--text-secondary)] hover:bg-white/70 hover:text-[var(--text-primary)]"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#54B78A]" />
                {metaSlice.dataStart.slice(0, 7)} – {metaSlice.dataEnd.slice(0, 7)}
              </Link>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <ExportReportsMenu scopeLabel={exportScope} />
              <Link
                href="/showcase"
                prefetch
                aria-label="Open 3D Showcase"
                title="Open 3D Showcase"
                className="glass-btn inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/75 bg-white/48 px-2.5 sm:h-8.5 sm:px-3 text-xs font-semibold text-[var(--text-primary)] shadow-[0_2px_10px_rgba(60,72,98,0.06)] transition hover:bg-white/75 hover:-translate-y-[1px] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4F83F1]"
              >
                <Box className="h-3.5 w-3.5 shrink-0 text-[#4F83F1]" />
                <span className="hidden sm:inline">3D Showcase</span>
              </Link>

              {/* Mobile search toggle */}
              <button
                type="button"
                data-mobile-search-toggle
                onClick={() => {
                  setMobileSearchOpen((v) => {
                    const next = !v;
                    if (next) {
                      window.requestAnimationFrame(() => {
                        mobileSearchInputRef.current?.focus();
                      });
                      ensureSearchIndex();
                    }
                    return next;
                  });
                }}
                aria-label={mobileSearchOpen ? "Close search" : "Open search"}
                aria-expanded={mobileSearchOpen}
                className="glass-btn inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/75 bg-white/48 text-[var(--text-primary)] sm:hidden"
              >
                <Search className="h-4 w-4" />
              </button>

              <div ref={searchWrapRef} className="relative hidden shrink-0 sm:block">
                <SearchBox
                  query={query}
                  onQueryChange={(v) => {
                    setQuery(v);
                    setSearchFocused(true);
                    ensureSearchIndex();
                  }}
                  results={searchResults}
                  showResults={showSearchResults}
                  loading={searchIndex === null}
                  onPick={handlePick}
                  inputClassName="liquid-glass-subtle w-44 rounded-xl py-1.5 pl-8 pr-7 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none md:w-64"
                  resultsClassName="right-0 top-full w-80"
                />
              </div>
            </div>
            </div>

            {/* Mobile full-width search row */}
            {mobileSearchOpen && (
              <div ref={mobileSearchRef} className="relative mt-2.5 sm:hidden">
                <SearchBox
                  query={query}
                  onQueryChange={(v) => {
                    setQuery(v);
                    ensureSearchIndex();
                  }}
                  results={searchResults}
                  showResults={debouncedQuery.trim().length > 0}
                  loading={searchIndex === null}
                  onPick={handlePick}
                  inputRef={mobileSearchInputRef}
                  autoFocus
                  inputClassName="liquid-glass-subtle w-full rounded-xl py-2.5 pl-9 pr-9 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                  resultsClassName="left-0 right-0 top-full w-full"
                />
              </div>
            )}
          </header>

          {/* Route Content */}
          <main className="flex-1 space-y-5 pb-4">{children}</main>

          {/* Footer */}
          <footer className="flex flex-wrap items-center justify-between gap-2 px-2 pb-2 text-[11px] text-[var(--text-muted)]">
            <span>
              Simulated e-commerce dataset (public Google BigQuery sample — not a real company).
            </span>
            <span>Click any metric, chart, or table row for a plain-English explanation.</span>
          </footer>
        </div>
      </div>
    </div>
  );
}
