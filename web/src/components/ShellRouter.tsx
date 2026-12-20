"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { DashboardShell } from "./DashboardShell";

/**
 * Keeps the dedicated 3D /showcase experience completely isolated from the
 * analytics dashboard sidebar/toolbar/footer without moving any existing routes.
 */
export function ShellRouter({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname === "/showcase" || pathname.startsWith("/showcase/")) {
    return <>{children}</>;
  }
  return <DashboardShell>{children}</DashboardShell>;
}
