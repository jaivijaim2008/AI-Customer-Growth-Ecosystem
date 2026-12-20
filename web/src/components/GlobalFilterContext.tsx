"use client";

import React, { createContext, useCallback, useContext, useMemo, useState } from "react";

export type ComparisonMode = "mom" | "qoq" | "yoy";

export interface GlobalFilterState {
  department: string; // "all" | "Men" | "Women"
  category: string; // "all" | category name
  comparison: ComparisonMode;
}

interface GlobalFilterContextValue extends GlobalFilterState {
  setDepartment: (v: string) => void;
  setCategory: (v: string) => void;
  setComparison: (v: ComparisonMode) => void;
  clearGlobalFilters: () => void;
  hasActiveGlobalFilters: boolean;
}

const GlobalFilterContext = createContext<GlobalFilterContextValue | null>(null);

export function GlobalFilterProvider({ children }: { children: React.ReactNode }) {
  const [department, setDepartment] = useState("all");
  const [category, setCategory] = useState("all");
  const [comparison, setComparison] = useState<ComparisonMode>("mom");

  const clearGlobalFilters = useCallback(() => {
    setDepartment("all");
    setCategory("all");
  }, []);

  const hasActiveGlobalFilters = department !== "all" || category !== "all";

  const value = useMemo(
    () => ({
      department,
      category,
      comparison,
      setDepartment,
      setCategory,
      setComparison,
      clearGlobalFilters,
      hasActiveGlobalFilters,
    }),
    [department, category, comparison, clearGlobalFilters, hasActiveGlobalFilters]
  );

  return (
    <GlobalFilterContext.Provider value={value}>
      {children}
    </GlobalFilterContext.Provider>
  );
}

export function useGlobalFilters() {
  const ctx = useContext(GlobalFilterContext);
  if (!ctx) {
    throw new Error("useGlobalFilters must be used inside GlobalFilterProvider");
  }
  return ctx;
}
