"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowDown } from "lucide-react";
import { SHOWCASE_PRODUCTS, TIMELINE_SEGMENTS } from "@/lib/showcaseData";
import { ProductScene } from "./ProductScene";
import { preloadShowcaseModel } from "./ProductModel";
import { ProductChapter } from "./ProductChapter";
import { CollectionEnding } from "./CollectionEnding";
import { ShowcaseLoader } from "./ShowcaseLoader";
import { ShowcaseNavigation } from "./ShowcaseNavigation";
import { ShowcaseErrorBoundary, WebGLFallback } from "./ShowcaseErrorBoundary";

gsap.registerPlugin(ScrollTrigger);

function detectWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext("webgl2") || canvas.getContext("webgl"))
    );
  } catch {
    return false;
  }
}

export function ProductShowcase3D() {
  const containerRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<number>(0);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const [activeChapter, setActiveChapter] = useState(0);
  const [heroReady, setHeroReady] = useState(false);
  const [webglOk, setWebglOk] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [canvasKey, setCanvasKey] = useState(0);

  const handleHeroReady = useCallback(() => {
    setHeroReady(true);
    window.requestAnimationFrame(() => {
      ScrollTrigger.refresh();
    });
  }, []);

  useEffect(() => {
    setWebglOk(detectWebGL());
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onMq = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onMq);

    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener("resize", checkMobile, { passive: true });

    // Prioritize hero jacket first, then queue remaining optimized models
    preloadShowcaseModel(SHOWCASE_PRODUCTS[0].modelUrl);
    const preloadTimer = window.setTimeout(() => {
      for (let i = 1; i < SHOWCASE_PRODUCTS.length; i++) {
        preloadShowcaseModel(SHOWCASE_PRODUCTS[i].modelUrl);
      }
    }, 350);

    return () => {
      window.clearTimeout(preloadTimer);
      mq.removeEventListener("change", onMq);
      window.removeEventListener("resize", checkMobile);
    };
  }, []);

  // GSAP ScrollTrigger — scrubs progressRef (0 → 1) with zero React renders per scroll frame
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: root,
        start: "top top",
        end: "bottom bottom",
        scrub: true,
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          const p = self.progress;
          progressRef.current = p;

          if (progressBarRef.current) {
            progressBarRef.current.style.transform = `scaleX(${p.toFixed(4)})`;
          }

          let next = 0;
          if (p >= TIMELINE_SEGMENTS.finaleStart) {
            next = 6;
          } else {
            for (let i = 0; i < TIMELINE_SEGMENTS.chapters.length; i++) {
              const ch = TIMELINE_SEGMENTS.chapters[i];
              if (p >= ch.start && p < ch.end) {
                next = i + 1;
                break;
              }
            }
          }
          setActiveChapter((prev) => (prev === next ? prev : next));
        },
      });
    }, root);

    return () => {
      ctx.revert();
    };
  }, []);

  const jumpToChapter = useCallback(
    (idx: number) => {
      const behavior: ScrollBehavior = reducedMotion ? "auto" : "smooth";
      if (idx === 0) {
        window.scrollTo({ top: 0, behavior });
        return;
      }
      if (idx === 6) {
        document
          .getElementById("collection-finale")
          ?.scrollIntoView({ behavior, block: "start" });
        return;
      }
      const product = SHOWCASE_PRODUCTS[idx - 1];
      if (product) {
        document
          .getElementById(`chapter-${product.id}`)
          ?.scrollIntoView({ behavior, block: "start" });
      }
    },
    [reducedMotion]
  );

  if (!webglOk) {
    return <WebGLFallback />;
  }

  return (
    <div
      ref={containerRef}
      className="relative w-full bg-[#F3F4F7] text-[#1C2029]"
    >
      {/* Non-blocking loading overlay fading out as soon as jacket.glb is ready */}
      <ShowcaseLoader heroReady={heroReady} />

      {/* Ultra-thin scroll progress bar */}
      <div
        ref={progressBarRef}
        aria-hidden="true"
        className="fixed left-0 right-0 top-0 z-50 h-[2px] origin-left bg-[#1C2029]/75"
        style={{ transform: "scaleX(0)" }}
      />

      {/* Minimal frosted top navigation */}
      <ShowcaseNavigation
        activeChapter={activeChapter}
        onSelectChapter={jumpToChapter}
      />

      {/* Single Shared Fixed 3D WebGL Stage — explicit full-viewport dimensions */}
      <div
        className="fixed inset-0 z-0 h-screen w-screen pointer-events-none"
        aria-hidden="true"
      >
        <ShowcaseErrorBoundary onRetry={() => setCanvasKey((k) => k + 1)}>
          <Canvas
            key={canvasKey}
            style={{ width: "100%", height: "100%", display: "block" }}
            dpr={isMobile ? [1, 1] : [1, 1.25]}
            camera={{ position: [0, 0.16, 5.35], fov: 36, near: 0.1, far: 45 }}
            gl={{
              antialias: true,
              powerPreference: "high-performance",
              preserveDrawingBuffer: false,
              alpha: false,
              toneMapping: 4, // THREE.ACESFilmicToneMapping
              toneMappingExposure: 1.0,
            }}
          >
            <ProductScene
              progressRef={progressRef}
              reducedMotion={reducedMotion}
              onHeroReady={handleHeroReady}
            />
          </Canvas>
        </ShowcaseErrorBoundary>
      </div>

      {/* Scrollable Editorial Layers */}
      <div className="relative z-10">
        {/* SCENE 1 — Cinematic Hero Introduction */}
        <section
          id="hero-intro"
          data-chapter-index={0}
          aria-label="The Collection introduction"
          className="relative flex min-h-screen w-full items-end px-5 pb-16 pt-28 sm:px-10 md:items-center md:pb-0 md:pt-0 lg:px-16"
        >
          <div className="mx-auto w-full max-w-6xl">
            <div className="max-w-lg rounded-[26px] border border-white/80 bg-white/62 p-6 shadow-[0_16px_44px_rgba(35,45,68,0.06)] backdrop-blur-xl sm:p-8 md:bg-transparent md:border-transparent md:p-0 md:shadow-none md:backdrop-blur-none">
              <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.28em] text-[#5C6472]">
                THE COLLECTION
              </span>
              <h1 className="mt-4 text-4xl font-semibold leading-[1.03] tracking-[-0.035em] text-[#1C2029] sm:text-5xl lg:text-[60px]">
                CRAFTED TO STAND OUT.
              </h1>
              <p className="mt-5 max-w-md text-[15px] leading-relaxed text-[#4B5563] sm:text-base">
                Discover design, detail and character through an immersive 3D
                experience.
              </p>

              <button
                type="button"
                onClick={() => jumpToChapter(1)}
                className="mt-8 inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#1C2029] transition hover:opacity-70"
              >
                SCROLL TO EXPLORE
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </section>

        {/* SCENE 2 — Five Continuous Scroll-Driven Product Chapters */}
        {SHOWCASE_PRODUCTS.map((product, index) => (
          <ProductChapter key={product.id} product={product} index={index} />
        ))}

        {/* FINAL SCENE — All Five Products Together + CTA to Dashboard */}
        <CollectionEnding onReplay={() => jumpToChapter(0)} />
      </div>
    </div>
  );
}

export default ProductShowcase3D;
