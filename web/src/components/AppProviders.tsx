"use client";

import React from "react";
import { MotionConfig } from "framer-motion";
import { DetailProvider } from "./DetailPopup";
import { PointerSheen } from "./PointerSheen";
import { ScrollProgress } from "./ScrollProgress";
import { ToastProvider } from "./Toast";
import { GlobalFilterProvider } from "./GlobalFilterContext";

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <ScrollProgress />
      <PointerSheen />
      <ToastProvider>
        <GlobalFilterProvider>
          <DetailProvider>{children}</DetailProvider>
        </GlobalFilterProvider>
      </ToastProvider>
    </MotionConfig>
  );
}
