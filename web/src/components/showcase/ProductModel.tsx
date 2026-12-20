"use client";

import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useGLTF } from "@react-three/drei";
import type { ShowcaseProduct } from "@/lib/showcaseData";

/**
 * Loads an optimized GLB product model and normalizes its pivot center and
 * visual height using THREE.Box3 WITHOUT duplicating geometry or replacing
 * original PBR materials/textures.
 */
export const ProductModel = React.forwardRef<
  THREE.Group,
  {
    product: ShowcaseProduct;
    onReady?: (id: ShowcaseProduct["id"]) => void;
  }
>(function ProductModel({ product, onReady }, ref) {
  const { scene } = useGLTF(product.modelUrl);

  const normalization = useMemo(() => {
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scene);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxAxis = Math.max(size.y, 0.001);
    const scale = product.targetHeight / maxAxis;

    return {
      offset: [-center.x, -center.y, -center.z] as [number, number, number],
      scale,
    };
  }, [scene, product.targetHeight]);

  useEffect(() => {
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = false;
        obj.receiveShadow = false;
        obj.frustumCulled = false;
        const mat = obj.material;
        if (mat instanceof THREE.MeshStandardMaterial) {
          if (mat.map) mat.map.anisotropy = 4;
          if (mat.normalMap) mat.normalMap.anisotropy = 4;
          mat.envMapIntensity = 0.85;
          mat.needsUpdate = true;
        }
      }
    });
    onReady?.(product.id);
  }, [scene, product.id, onReady]);

  return (
    <group ref={ref} name={`pivot-${product.id}`} visible={product.id === "jacket"}>
      <group
        scale={normalization.scale}
        rotation={[
          product.baseTiltX ?? 0,
          product.baseRotationY,
          product.baseTiltZ ?? 0,
        ]}
      >
        <group position={normalization.offset}>
          <primitive object={scene} />
        </group>
      </group>
    </group>
  );
});

export function preloadShowcaseModel(url: string) {
  useGLTF.preload(url);
}
