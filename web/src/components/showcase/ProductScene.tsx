"use client";

import React, { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import {
  SHOWCASE_PRODUCTS,
  TIMELINE_SEGMENTS,
  type ShowcaseProduct,
} from "@/lib/showcaseData";
import { ProductModel } from "./ProductModel";

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Generates a soft studio radial floor shadow texture in memory (zero GPU shadow-map cost).
 */
function useSoftShadowTexture() {
  return useMemo(() => {
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const grad = ctx.createRadialGradient(
        size / 2,
        size / 2,
        size * 0.04,
        size / 2,
        size / 2,
        size * 0.5
      );
      grad.addColorStop(0, "rgba(35, 42, 60, 0.20)");
      grad.addColorStop(0.45, "rgba(35, 42, 60, 0.07)");
      grad.addColorStop(1, "rgba(35, 42, 60, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }, []);
}

export function ProductScene({
  progressRef,
  reducedMotion,
  onHeroReady,
}: {
  progressRef: React.MutableRefObject<number>;
  reducedMotion: boolean;
  onHeroReady: () => void;
}) {
  const { camera, size } = useThree();
  const groupRefs = useRef<(THREE.Group | null)[]>([null, null, null, null, null]);
  const smoothProgressRef = useRef(0);
  const shadowTex = useSoftShadowTexture();

  useEffect(() => {
    return () => {
      shadowTex.dispose();
    };
  }, [shadowTex]);

  const isMobile = size.width < 768;
  const isTablet = size.width >= 768 && size.width < 1120;

  const handleModelReady = (id: ShowcaseProduct["id"]) => {
    if (id === "jacket") onHeroReady();
  };

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const targetP = progressRef.current;

    smoothProgressRef.current = THREE.MathUtils.damp(
      smoothProgressRef.current,
      targetP,
      reducedMotion ? 18 : 7.5,
      dt
    );
    const p = smoothProgressRef.current;
    const elapsed = reducedMotion ? 0 : state.clock.elapsedTime;

    const { heroEnd, chapters, finaleStart } = TIMELINE_SEGMENTS;
    const finaleT = smoothstep(finaleStart, 0.96, p);

    // Responsive camera framing
    const baseCamZ = isMobile ? 7.2 : isTablet ? 6.1 : 5.35;
    const finaleCamZ = isMobile ? 9.4 : isTablet ? 8.1 : 6.85;
    const targetCamZ = THREE.MathUtils.lerp(baseCamZ, finaleCamZ, finaleT);
    const targetCamY = THREE.MathUtils.lerp(0.16, 0.26, finaleT);

    camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCamZ, 6.0, dt);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamY, 6.0, dt);
    camera.lookAt(0, 0, 0);

    for (let idx = 0; idx < SHOWCASE_PRODUCTS.length; idx++) {
      const grp = groupRefs.current[idx];
      if (!grp) continue;

      const product = SHOWCASE_PRODUCTS[idx];
      const ch = chapters[idx];
      const sideX = isMobile
        ? 0
        : product.chapterSide === "right"
        ? isTablet
          ? 0.9
          : 1.35
        : isTablet
        ? -0.9
        : -1.35;
      const baseY = isMobile ? 0.56 : 0.06;

      const idleFloat =
        idx === 0 && p < heroEnd
          ? Math.sin(elapsed * 1.1) * 0.05 * (1 - p / heroEnd)
          : 0;
      const idleYaw =
        idx === 0 && p < heroEnd
          ? Math.sin(elapsed * 0.6) * 0.13 * (1 - p / heroEnd)
          : 0;

      let soloScale = 0;
      let soloX = sideX;
      let soloY = baseY + idleFloat;
      let soloZ = 0;
      let soloRotY = idleYaw;

      if (idx === 0 && p <= ch.end + 0.065) {
        if (p <= heroEnd) {
          const heroT = smoothstep(0, heroEnd, p);
          soloScale = THREE.MathUtils.lerp(
            isMobile ? 0.88 : 1.06,
            isMobile ? 0.92 : 1.12,
            heroT
          );
          soloX = isMobile ? 0 : THREE.MathUtils.lerp(0.95, sideX, heroT);
          soloZ = THREE.MathUtils.lerp(-0.1, 0.25, heroT);
          soloRotY = idleYaw + heroT * 0.35;
        } else if (p <= ch.end) {
          const t = (p - ch.start) / (ch.end - ch.start);
          soloScale = isMobile ? 0.92 : 1.12 - Math.abs(t - 0.5) * 0.08;
          soloX = sideX;
          soloZ = 0.25 + Math.sin(t * Math.PI) * 0.42;
          soloRotY = 0.35 + t * Math.PI * 1.85;
        } else {
          const exitT = smoothstep(ch.end, ch.end + 0.065, p);
          soloScale = THREE.MathUtils.lerp(isMobile ? 0.92 : 1.08, 0.001, exitT);
          soloX = THREE.MathUtils.lerp(sideX, sideX * 1.85, exitT);
          soloY = baseY + exitT * 0.55;
          soloZ = THREE.MathUtils.lerp(0.25, -1.5, exitT);
          soloRotY = 0.35 + Math.PI * 1.85 + exitT * 0.55;
        }
      } else {
        const enterStart = ch.start - 0.065;
        const exitEnd = ch.end + 0.065;
        if (p >= enterStart && p <= exitEnd) {
          if (p < ch.start) {
            const enterT = smoothstep(enterStart, ch.start, p);
            soloScale = THREE.MathUtils.lerp(0.001, isMobile ? 0.9 : 1.06, enterT);
            soloX = THREE.MathUtils.lerp(sideX * 0.35, sideX, enterT);
            soloY = THREE.MathUtils.lerp(baseY - 0.65, baseY, enterT);
            soloZ = THREE.MathUtils.lerp(-1.45, 0.15, enterT);
            soloRotY = THREE.MathUtils.lerp(-0.85, 0, enterT);
          } else if (p <= ch.end) {
            const t = (p - ch.start) / (ch.end - ch.start);
            soloScale = (isMobile ? 0.9 : 1.06) + Math.sin(t * Math.PI) * 0.06;
            soloX = sideX;
            soloY = baseY + Math.sin(t * Math.PI) * 0.07;
            soloZ = 0.15 + Math.sin(t * Math.PI) * 0.4;
            soloRotY = t * Math.PI * 1.95;
          } else if (idx < SHOWCASE_PRODUCTS.length - 1) {
            const exitT = smoothstep(ch.end, exitEnd, p);
            soloScale = THREE.MathUtils.lerp(isMobile ? 0.9 : 1.06, 0.001, exitT);
            soloX = THREE.MathUtils.lerp(sideX, sideX * 1.85, exitT);
            soloY = baseY + exitT * 0.5;
            soloZ = THREE.MathUtils.lerp(0.15, -1.5, exitT);
            soloRotY = Math.PI * 1.95 + exitT * 0.5;
          } else {
            soloScale = isMobile ? 0.9 : 1.06;
            soloX = sideX;
            soloY = baseY;
            soloZ = 0.15;
            soloRotY = Math.PI * 1.95;
          }
        }
      }

      const lineupFactor = isMobile ? 0.56 : isTablet ? 0.78 : 1.0;
      const finX = product.lineupPosition[0] * lineupFactor;
      const finY = product.lineupPosition[1] * (isMobile ? 0.65 : 1) + (isMobile ? 0.35 : -0.1);
      const finZ = product.lineupPosition[2] * lineupFactor;
      const finScale = product.lineupScale * lineupFactor;

      const x = THREE.MathUtils.lerp(soloX, finX, finaleT);
      const y = THREE.MathUtils.lerp(soloY, finY, finaleT);
      const z = THREE.MathUtils.lerp(soloZ, finZ, finaleT);
      const s = THREE.MathUtils.lerp(soloScale, finScale, finaleT);
      const rotY = THREE.MathUtils.lerp(soloRotY, product.lineupRotationY, finaleT);

      const visible = s > 0.015;
      grp.visible = visible;
      if (visible) {
        grp.position.set(x, y, z);
        grp.scale.setScalar(s);
        grp.rotation.y = rotY;
      }
    }
  });

  return (
    <>
      <color attach="background" args={["#F3F4F7"]} />
      <fog attach="fog" args={["#F3F4F7", 11, 20]} />

      {/* Balanced pearl-white studio lighting */}
      <ambientLight intensity={0.45} color="#FFFFFF" />
      <hemisphereLight args={["#FFFFFF", "#E2E5EE", 0.9]} />
      <directionalLight position={[4.5, 6.2, 5.5]} intensity={1.35} color="#FFFBF5" />
      <directionalLight position={[-5.2, 3.0, -3.5]} intensity={0.65} color="#DFE8FF" />

      <Environment resolution={128} frames={1} environmentIntensity={0.68}>
        <Lightformer
          form="rect"
          intensity={1.8}
          color="#FFFFFF"
          position={[0, 6, 2]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[12, 8, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.2}
          color="#FFF7EE"
          position={[6, 2, 3]}
          rotation={[0, -Math.PI / 2.2, 0]}
          scale={[6, 6, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.1}
          color="#DCE7FF"
          position={[-6, 2.5, 1]}
          rotation={[0, Math.PI / 2.2, 0]}
          scale={[6, 5, 1]}
        />
      </Environment>

      {/* Soft baked radial floor shadow plane */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.35, 0]}>
        <planeGeometry args={[12, 6]} />
        <meshBasicMaterial map={shadowTex} transparent depthWrite={false} opacity={0.95} />
      </mesh>

      {/* Individual Suspense boundaries so jacket.glb renders IMMEDIATELY without waiting for the other 4 */}
      {SHOWCASE_PRODUCTS.map((product, idx) => (
        <Suspense key={product.id} fallback={null}>
          <ProductModel
            product={product}
            onReady={handleModelReady}
            ref={(el) => {
              groupRefs.current[idx] = el;
            }}
          />
        </Suspense>
      ))}
    </>
  );
}
