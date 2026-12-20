"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, RotateCcw } from "lucide-react";

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ShowcaseErrorBoundary extends React.Component<
  { children: React.ReactNode; onRetry?: () => void },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode; onRetry?: () => void }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || "Unable to initialize the 3D scene.",
    };
  }

  componentDidCatch(error: Error) {
    // Log to development console for diagnosing GLB or WebGL issues
    if (process.env.NODE_ENV !== "production") {
      console.error("[ShowcaseErrorBoundary]", error);
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-[70vh] w-full items-center justify-center p-6">
          <div className="max-w-md rounded-[28px] border border-white/80 bg-white/75 p-7 text-center shadow-[0_20px_60px_rgba(40,50,70,0.12)] backdrop-blur-2xl">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E6B34D]/18 text-[#9C6E12]">
              <AlertTriangle className="h-6 w-6" />
            </span>
            <h2 className="mt-4 text-lg font-semibold text-[#1F232C]">
              3D preview unavailable
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#4B5563]">
              {this.state.message} You can retry loading the 3D models or go
              straight to the analytics dashboard.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, message: "" });
                  this.props.onRetry?.();
                }}
                className="inline-flex items-center gap-2 rounded-full border border-[#1F232C]/15 bg-white px-4 py-2 text-xs font-semibold text-[#1F232C] transition hover:bg-[#F3F4F6]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Retry 3D View
              </button>
              <Link
                href="/"
                className="inline-flex items-center gap-2 rounded-full bg-[#1F232C] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#313745]"
              >
                Explore Dashboard
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export function WebGLFallback() {
  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-gradient-to-br from-[#F4F5F8] via-[#ECEEF4] to-[#E9F0EF] p-6">
      <div className="max-w-lg rounded-[28px] border border-white/80 bg-white/80 p-8 text-center shadow-[0_20px_60px_rgba(40,50,70,0.1)] backdrop-blur-2xl">
        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#5C6472]">
          THE COLLECTION
        </p>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-[#1F232C]">
          Interactive 3D requires WebGL
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[#4B5563]">
          Your browser or graphics driver does not currently have WebGL enabled.
          You can still explore the complete analytics dashboard directly.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#1F232C] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#313745]"
        >
          Explore Dashboard
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}
