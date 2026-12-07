import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  detectWebGLCapabilities,
  prefersReducedMotion,
  RoomEnvironmentSetup,
  SoftwareGlPacer,
} from './webglUtils';
import {
  createBowKnotGeometry,
  createCuppedRosePetalGeometry,
  createFloralLeafGeometry,
  createHollowRoundedWallGeometry,
  createPearlPaperBumpTexture,
  createPleatedTissueGeometry,
  createRoundedPlateGeometry,
  createSatinWeaveTexture,
  createSoftContactShadowTexture,
  createSweptRibbonGeometry,
} from './unboxingGeometry';
import { computeUnboxingStageState } from '../../utils/unboxingAnimation';
import { ErrorBoundary } from '../ErrorBoundary';

// Pre-allocated scratch helpers (zero per-frame GC inside useFrame)
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _lookTarget = new THREE.Vector3();

interface GiftUnboxingStage3DProps {
  scrollProgressRef: React.MutableRefObject<number>;
  className?: string;
}

interface RoseSpec {
  pos: [number, number, number];
  rot: [number, number, number];
  scale: number;
  outerColor: string;
  innerColor: string;
  withStamen?: boolean;
}

const BOUQUET_ROSES: RoseSpec[] = [
  // Centerpiece raspberry-blush bloom
  {
    pos: [0, 0.84, 0.02],
    rot: [0.1, 0.15, 0],
    scale: 1.16,
    outerColor: '#EE8BB1',
    innerColor: '#B51754',
  },
  // Left & right pearl-white garden roses with warm champagne stamens
  {
    pos: [-0.46, 0.68, 0.24],
    rot: [0.26, -0.35, 0.24],
    scale: 1.02,
    outerColor: '#FFF9FB',
    innerColor: '#F3C1D4',
    withStamen: true,
  },
  {
    pos: [0.46, 0.69, 0.22],
    rot: [0.24, 0.40, -0.22],
    scale: 1.0,
    outerColor: '#FFF8FA',
    innerColor: '#EFAFC7',
    withStamen: true,
  },
  // Front blush rose
  {
    pos: [-0.04, 0.58, 0.46],
    rot: [0.40, 0.12, 0.05],
    scale: 0.98,
    outerColor: '#F29CBE',
    innerColor: '#C83B73',
  },
  // Back coral-blush & ivory blooms for full 360° silhouette
  {
    pos: [-0.36, 0.74, -0.26],
    rot: [-0.22, -0.45, 0.18],
    scale: 0.94,
    outerColor: '#E87FA6',
    innerColor: '#B83366',
  },
  {
    pos: [0.37, 0.75, -0.24],
    rot: [-0.20, 0.42, -0.20],
    scale: 0.94,
    outerColor: '#FFF9FB',
    innerColor: '#F3BED2',
    withStamen: true,
  },
  {
    pos: [0.02, 0.80, -0.34],
    rot: [-0.28, 0.1, 0],
    scale: 0.92,
    outerColor: '#EF95B8',
    innerColor: '#C2185B',
  },
];

const LEAF_SPECS: Array<{ pos: [number, number, number]; rot: [number, number, number]; scale: number }> = [
  { pos: [-0.62, 0.34, 0.18], rot: [0.45, -0.4, 0.72], scale: 1.08 },
  { pos: [0.62, 0.36, 0.16], rot: [0.42, 0.45, -0.70], scale: 1.06 },
  { pos: [-0.52, 0.38, -0.34], rot: [-0.45, -0.5, 0.62], scale: 1.02 },
  { pos: [0.54, 0.38, -0.32], rot: [-0.42, 0.48, -0.64], scale: 1.02 },
  { pos: [-0.24, 0.30, 0.58], rot: [0.68, -0.22, 0.34], scale: 0.94 },
  { pos: [0.26, 0.31, 0.56], rot: [0.65, 0.24, -0.36], scale: 0.94 },
  { pos: [-0.14, 0.44, -0.52], rot: [-0.62, 0.12, 0.18], scale: 0.96 },
  { pos: [0.16, 0.44, -0.52], rot: [-0.60, -0.14, -0.18], scale: 0.96 },
];

const BABY_BREATH_OFFSETS: Array<[number, number, number]> = [
  [-0.56, 0.56, 0.04],
  [-0.48, 0.62, 0.12],
  [0.54, 0.58, 0.02],
  [0.46, 0.64, 0.14],
  [-0.22, 0.68, 0.34],
  [0.24, 0.67, 0.32],
  [-0.18, 0.69, -0.28],
  [0.20, 0.69, -0.26],
  [0.02, 0.74, 0.22],
];

function ProceduralRose({
  spec,
  petalGeo,
  stamenGeo,
}: {
  spec: RoseSpec;
  petalGeo: THREE.BufferGeometry;
  stamenGeo: THREE.BufferGeometry;
}) {
  const petalWhorls = useMemo(() => {
    const items: Array<{
      rotY: number;
      tiltX: number;
      dist: number;
      y: number;
      s: number;
      inner: boolean;
    }> = [];
    for (let i = 0; i < 5; i++) {
      items.push({
        rotY: (i / 5) * Math.PI * 2,
        tiltX: 0.32,
        dist: 0.048,
        y: 0.04,
        s: 0.54,
        inner: true,
      });
    }
    for (let i = 0; i < 6; i++) {
      items.push({
        rotY: (i / 6) * Math.PI * 2 + 0.32,
        tiltX: 0.68,
        dist: 0.1,
        y: 0.015,
        s: 0.78,
        inner: false,
      });
    }
    for (let i = 0; i < 7; i++) {
      items.push({
        rotY: (i / 7) * Math.PI * 2 + 0.14,
        tiltX: 1.02,
        dist: 0.14,
        y: -0.01,
        s: 0.98,
        inner: false,
      });
    }
    return items;
  }, []);

  return (
    <group position={spec.pos} rotation={spec.rot} scale={spec.scale}>
      {petalWhorls.map((w, idx) => (
        <group key={idx} rotation={[0, w.rotY, 0]} position={[0, w.y, 0]}>
          <mesh
            geometry={petalGeo}
            position={[0, 0, w.dist]}
            rotation={[w.tiltX, 0, 0]}
            scale={w.s}
            castShadow
            receiveShadow
          >
            <meshPhysicalMaterial
              color={w.inner ? spec.innerColor : spec.outerColor}
              roughness={0.56}
              metalness={0.02}
              sheen={0.85}
              sheenRoughness={0.48}
              sheenColor="#FFF9FB"
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>
      ))}

      {spec.withStamen && (
        <mesh geometry={stamenGeo} position={[0, 0.1, 0]}>
          <meshStandardMaterial color="#E6C364" metalness={0.55} roughness={0.32} />
        </mesh>
      )}
    </group>
  );
}

function UnboxingLuxuryGiftScene({
  scrollProgressRef,
  pointerRef,
  touchDragRef,
  isSoftwareGl,
  isMobile,
}: {
  scrollProgressRef: React.MutableRefObject<number>;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  touchDragRef: React.MutableRefObject<number>;
  isSoftwareGl: boolean;
  isMobile: boolean;
}) {
  const { camera, gl } = useThree();

  const rootGroupRef = useRef<THREE.Group>(null);
  const lidGroupRef = useRef<THREE.Group>(null);
  const bowGroupRef = useRef<THREE.Group>(null);
  const ribbonStrapsGroupRef = useRef<THREE.Group>(null);
  const floralGroupRef = useRef<THREE.Group>(null);
  const innerLightRef = useRef<THREE.PointLight>(null);
  const petalsInstancedRef = useRef<THREE.InstancedMesh>(null);
  const goldDustInstancedRef = useRef<THREE.InstancedMesh>(null);

  const ribbonMaterialsRef = useRef<THREE.MeshPhysicalMaterial[]>([]);
  const registerRibbonMat = (mat: THREE.MeshPhysicalMaterial | null) => {
    if (mat && !ribbonMaterialsRef.current.includes(mat)) {
      ribbonMaterialsRef.current.push(mat);
    }
  };

  // Procedural canvas textures & geometries built once and disposed cleanly
  const assets = useMemo(() => {
    const maxAniso = Math.min(4, gl.capabilities.getMaxAnisotropy() || 1);
    const paperBump = createPearlPaperBumpTexture();
    paperBump.anisotropy = maxAniso;
    const satinBump = createSatinWeaveTexture();
    satinBump.anisotropy = maxAniso;
    const shadowTex = createSoftContactShadowTexture();

    // Box Base Architecture
    const plinthGeo = createRoundedPlateGeometry(2.38, 2.38, 0.28, 0.14, 0.022);
    const boxWallsGeo = createHollowRoundedWallGeometry(2.24, 2.24, 0.24, 0.11, 1.32, 0.018);
    const velvetFloorGeo = createRoundedPlateGeometry(2.0, 2.0, 0.16, 0.14, 0.01);
    const velvetInnerWallGeo = createHollowRoundedWallGeometry(2.02, 2.02, 0.16, 0.03, 1.18, 0.008);
    const goldRimBezelGeo = createHollowRoundedWallGeometry(2.26, 2.26, 0.24, 0.048, 0.055, 0.012);
    const pleatedTissueGeo = createPleatedTissueGeometry();

    // Detachable Lid Architecture
    const lidSkirtGeo = createHollowRoundedWallGeometry(2.38, 2.38, 0.26, 0.068, 0.28, 0.016);
    const lidCrownGeo = createRoundedPlateGeometry(2.40, 2.40, 0.26, 0.11, 0.028);
    const lidGoldInlayGeo = createHollowRoundedWallGeometry(2.06, 2.06, 0.18, 0.028, 0.022, 0.006);

    // Satin Ribbon Straps (wrapping the box & lid seamlessly with clean clearance)
    const strapFrontBackGeo = createSweptRibbonGeometry(
      [
        [0, 0.03, 1.195],
        [0, 0.78, 1.195],
        [0, 1.24, 1.225],
        [0, 1.54, 1.245],
        [0, 1.655, 0.92],
        [0, 1.655, 0],
        [0, 1.655, -0.92],
        [0, 1.54, -1.245],
        [0, 1.24, -1.225],
        [0, 0.78, -1.195],
        [0, 0.03, -1.195],
      ],
      { width: 0.32, segmentsU: 68, segmentsV: 4, camber: 0.015 }
    );
    const strapLeftRightGeo = createSweptRibbonGeometry(
      [
        [1.195, 0.03, 0],
        [1.195, 0.78, 0],
        [1.225, 1.24, 0],
        [1.245, 1.54, 0],
        [0.92, 1.662, 0],
        [0, 1.662, 0],
        [-0.92, 1.662, 0],
        [-1.245, 1.54, 0],
        [-1.225, 1.24, 0],
        [-1.195, 0.78, 0],
        [-1.195, 0.03, 0],
      ],
      { width: 0.32, segmentsU: 68, segmentsV: 4, camber: 0.015 }
    );

    // Sculpted Oversized 4-Loop Satin Bow + 2 Notched Swallowtail Tails
    const bowLoopRight = createSweptRibbonGeometry(
      [
        [0.02, 0.03, 0],
        [0.36, 0.32, 0.18],
        [0.82, 0.29, 0.14],
        [0.86, 0.08, 0.02],
        [0.44, 0.02, -0.05],
        [0.02, 0.02, 0],
      ],
      { width: 0.4, segmentsU: 44, segmentsV: 6, pinchEnds: true, camber: 0.03 }
    );
    const bowLoopLeft = createSweptRibbonGeometry(
      [
        [-0.02, 0.03, 0],
        [-0.36, 0.32, -0.18],
        [-0.82, 0.29, -0.14],
        [-0.86, 0.08, -0.02],
        [-0.44, 0.02, 0.05],
        [-0.02, 0.02, 0],
      ],
      { width: 0.4, segmentsU: 44, segmentsV: 6, pinchEnds: true, camber: 0.03 }
    );
    const bowLoopFrontDiag = createSweptRibbonGeometry(
      [
        [0.01, 0.04, 0.02],
        [0.28, 0.35, 0.35],
        [0.58, 0.25, 0.62],
        [0.48, 0.06, 0.48],
        [0.22, 0.02, 0.24],
        [0.01, 0.03, 0.02],
      ],
      { width: 0.34, segmentsU: 40, segmentsV: 6, pinchEnds: true, camber: 0.026 }
    );
    const bowLoopBackDiag = createSweptRibbonGeometry(
      [
        [-0.01, 0.04, -0.02],
        [-0.28, 0.35, -0.35],
        [-0.58, 0.25, -0.62],
        [-0.48, 0.06, -0.48],
        [-0.22, 0.02, -0.24],
        [-0.01, 0.03, -0.02],
      ],
      { width: 0.34, segmentsU: 40, segmentsV: 6, pinchEnds: true, camber: 0.026 }
    );
    const bowTailLeft = createSweptRibbonGeometry(
      [
        [-0.04, 0.02, 0.04],
        [-0.28, 0.06, 0.38],
        [-0.46, -0.03, 0.94],
        [-0.56, -0.24, 1.27],
        [-0.62, -0.62, 1.30],
      ],
      { width: 0.25, segmentsU: 36, segmentsV: 6, swallowtail: true, camber: 0.016 }
    );
    const bowTailRight = createSweptRibbonGeometry(
      [
        [0.04, 0.02, 0.04],
        [0.29, 0.06, 0.36],
        [0.48, -0.02, 0.92],
        [0.60, -0.22, 1.26],
        [0.68, -0.60, 1.30],
      ],
      { width: 0.25, segmentsU: 36, segmentsV: 6, swallowtail: true, camber: 0.016 }
    );
    const bowKnotGeo = createBowKnotGeometry();

    // Floral & Particle Geometries
    const petalGeo = createCuppedRosePetalGeometry();
    const leafGeo = createFloralLeafGeometry();
    const stamenGeo = new THREE.SphereGeometry(0.055, 10, 10);
    const babyBreathGeo = new THREE.SphereGeometry(0.038, 10, 10);
    const goldDustGeo = new THREE.OctahedronGeometry(0.025, 0);

    return {
      paperBump,
      satinBump,
      shadowTex,
      plinthGeo,
      boxWallsGeo,
      velvetFloorGeo,
      velvetInnerWallGeo,
      goldRimBezelGeo,
      pleatedTissueGeo,
      lidSkirtGeo,
      lidCrownGeo,
      lidGoldInlayGeo,
      strapFrontBackGeo,
      strapLeftRightGeo,
      bowLoopRight,
      bowLoopLeft,
      bowLoopFrontDiag,
      bowLoopBackDiag,
      bowTailLeft,
      bowTailRight,
      bowKnotGeo,
      petalGeo,
      leafGeo,
      stamenGeo,
      babyBreathGeo,
      goldDustGeo,
    };
  }, [gl]);

  const petalCount = isMobile ? 12 : 20;
  const goldDustCount = isMobile ? 14 : 26;

  const petalSeeds = useMemo(
    () =>
      Array.from({ length: petalCount }, (_, i) => {
        const s = (n: number) => {
          const v = Math.sin(i * 91.3 + n * 213.7) * 43758.5453;
          return v - Math.floor(v);
        };
        const angle = (i / petalCount) * Math.PI * 2 + s(1) * 0.5;
        return {
          angle,
          radius: 0.3 + s(2) * 0.92,
          heightOffset: 0.35 + s(3) * 1.45,
          speed: 0.22 + s(4) * 0.24,
          scale: 0.62 + s(5) * 0.56,
          phase: s(6) * Math.PI * 2,
          color:
            i % 4 === 0
              ? '#E87FA6'
              : i % 4 === 1
                ? '#FFF9FB'
                : i % 4 === 2
                  ? '#D86390'
                  : '#F8C8DC',
        };
      }),
    [petalCount]
  );

  const goldDustSeeds = useMemo(
    () =>
      Array.from({ length: goldDustCount }, (_, i) => {
        const s = (n: number) => {
          const v = Math.sin(i * 63.1 + n * 157.9) * 31921.47;
          return v - Math.floor(v);
        };
        return {
          angle: (i / goldDustCount) * Math.PI * 2 + s(1) * 0.7,
          radius: 0.26 + s(2) * 1.12,
          heightOffset: 0.35 + s(3) * 1.55,
          speed: 0.3 + s(4) * 0.35,
          phase: s(5) * Math.PI * 2,
          scale: 0.55 + s(6) * 0.85,
        };
      }),
    [goldDustCount]
  );

  useEffect(() => {
    const mesh = petalsInstancedRef.current;
    if (mesh) {
      petalSeeds.forEach((p, idx) => {
        _color.set(p.color);
        mesh.setColorAt(idx, _color);
      });
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }

    return () => {
      Object.values(assets).forEach((item) => {
        if (item && typeof item.dispose === 'function') {
          item.dispose();
        }
      });
    };
  }, [assets, petalSeeds]);

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const t = state.clock.getElapsedTime();
    const s = computeUnboxingStageState(scrollProgressRef.current);
    const { transforms } = s;

    // 1. Box entrance & subtle breath
    if (rootGroupRef.current) {
      rootGroupRef.current.position.y = THREE.MathUtils.damp(
        rootGroupRef.current.position.y,
        transforms.boxY,
        9.0,
        delta
      );
      const targetScale = transforms.boxScale;
      const curScale = THREE.MathUtils.damp(rootGroupRef.current.scale.x, targetScale, 9.0, delta);
      rootGroupRef.current.scale.setScalar(curScale);
      rootGroupRef.current.rotation.y = THREE.MathUtils.damp(
        rootGroupRef.current.rotation.y,
        transforms.cameraYaw + touchDragRef.current * 0.55 + pointerRef.current.x * 0.14,
        6.5,
        delta
      );
    }

    // 2. Satin ribbon straps & bow untie (20–40%)
    if (bowGroupRef.current) {
      bowGroupRef.current.position.y = THREE.MathUtils.damp(
        bowGroupRef.current.position.y,
        1.67 + transforms.bowY,
        9.5,
        delta
      );
      const bScale = THREE.MathUtils.damp(
        bowGroupRef.current.scale.x,
        transforms.bowScale,
        9.5,
        delta
      );
      bowGroupRef.current.scale.set(bScale, bScale * (1 + s.ribbonOpen * 0.25), bScale);
      bowGroupRef.current.rotation.y = THREE.MathUtils.damp(
        bowGroupRef.current.rotation.y,
        s.ribbonOpen * 0.65,
        8.5,
        delta
      );
      bowGroupRef.current.visible = transforms.ribbonOpacity > 0.02;
    }

    if (ribbonStrapsGroupRef.current) {
      const spreadScale = 1 + transforms.ribbonSpread * 0.14;
      ribbonStrapsGroupRef.current.scale.set(spreadScale, 1 + transforms.ribbonSpread * 0.08, spreadScale);
      ribbonStrapsGroupRef.current.visible = transforms.ribbonOpacity > 0.02;
    }

    for (let i = 0; i < ribbonMaterialsRef.current.length; i++) {
      ribbonMaterialsRef.current[i].opacity = transforms.ribbonOpacity * 0.98;
    }

    // 3. Detachable lid lift & backward tilt (40–60%)
    if (lidGroupRef.current) {
      lidGroupRef.current.position.y = THREE.MathUtils.damp(
        lidGroupRef.current.position.y,
        1.24 + transforms.lidY,
        8.5,
        delta
      );
      lidGroupRef.current.position.z = THREE.MathUtils.damp(
        lidGroupRef.current.position.z,
        transforms.lidZ,
        8.5,
        delta
      );
      lidGroupRef.current.rotation.x = THREE.MathUtils.damp(
        lidGroupRef.current.rotation.x,
        transforms.lidRotX,
        8.5,
        delta
      );
    }

    // 4. Emerging bouquet blooms (60–80%) — rises proudly above the gold rim
    if (floralGroupRef.current) {
      const targetFloralY = 0.86 + transforms.floralY;
      floralGroupRef.current.position.y = THREE.MathUtils.damp(
        floralGroupRef.current.position.y,
        targetFloralY,
        8.0,
        delta
      );
      const fScale = THREE.MathUtils.damp(
        floralGroupRef.current.scale.x,
        transforms.floralScale,
        8.0,
        delta
      );
      floralGroupRef.current.scale.setScalar(fScale);
      floralGroupRef.current.rotation.y = Math.sin(t * 0.45) * 0.05 * s.bloomReveal;
    }

    if (innerLightRef.current) {
      innerLightRef.current.intensity = THREE.MathUtils.damp(
        innerLightRef.current.intensity,
        transforms.innerGlowIntensity,
        7.0,
        delta
      );
    }

    // 5. Floating rose petals emerging cleanly above box (clamped inside box cone)
    if (petalsInstancedRef.current) {
      const activeP = transforms.petalProgress;
      for (let i = 0; i < petalSeeds.length; i++) {
        const p = petalSeeds[i];
        if (activeP <= 0.02) {
          _dummy.position.set(0, 0.85, 0);
          _dummy.scale.setScalar(0.0001);
        } else {
          const rise = 1.45 + activeP * (p.heightOffset + ((t * p.speed + p.phase) % 0.65));
          const rad = p.radius * (0.35 + activeP * 0.65);
          const theta = p.angle + t * 0.32 + activeP * 0.85;
          _dummy.position.set(
            Math.cos(theta) * rad,
            rise + Math.sin(t * 1.1 + p.phase) * 0.08,
            Math.sin(theta) * rad * 0.85
          );
          _dummy.rotation.set(
            t * 0.65 + p.phase,
            t * 0.8 + p.phase,
            Math.sin(t * 0.7 + p.phase) * 0.8
          );
          _dummy.scale.setScalar(p.scale * activeP);
        }
        _dummy.updateMatrix();
        petalsInstancedRef.current.setMatrixAt(i, _dummy.matrix);
      }
      petalsInstancedRef.current.instanceMatrix.needsUpdate = true;
    }

    // 6. Champagne-gold particles ascending softly above open gift
    if (goldDustInstancedRef.current) {
      const activeG = transforms.particleProgress;
      for (let i = 0; i < goldDustSeeds.length; i++) {
        const g = goldDustSeeds[i];
        if (activeG <= 0.02) {
          _dummy.position.set(0, 0.9, 0);
          _dummy.scale.setScalar(0.0001);
        } else {
          const cycle = ((t * g.speed + g.phase) % 1.4) / 1.4;
          const yPos = 1.48 + activeG * (g.heightOffset + cycle * 0.55);
          const rad = g.radius * (0.4 + activeG * 0.6);
          const theta = g.angle + t * 0.25;
          const twinkle = (0.55 + Math.sin(t * 2.6 + g.phase) * 0.45) * activeG;
          _dummy.position.set(Math.cos(theta) * rad, yPos, Math.sin(theta) * rad * 0.85);
          _dummy.rotation.set(t * 0.7, t * 0.9, g.phase);
          _dummy.scale.setScalar(g.scale * twinkle);
        }
        _dummy.updateMatrix();
        goldDustInstancedRef.current.setMatrixAt(i, _dummy.matrix);
      }
      goldDustInstancedRef.current.instanceMatrix.needsUpdate = true;
    }

    // 7. Smooth camera choreography + subtle desktop mouse parallax
    const desktopShift = isMobile ? 0 : transforms.cameraShiftX;
    const targetCamX = desktopShift + pointerRef.current.x * 0.34 + touchDragRef.current * 0.4;
    const targetCamY = transforms.cameraY + pointerRef.current.y * 0.22;
    const targetCamZ = transforms.cameraZ + (isMobile ? 0.85 : 0);

    camera.position.x = THREE.MathUtils.damp(camera.position.x, targetCamX, 6.8, delta);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamY, 6.8, delta);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCamZ, 6.8, delta);

    _lookTarget.set(desktopShift * 0.85, 1.02 + s.lidOpen * 0.22, 0);
    camera.lookAt(_lookTarget);
  });

  return (
    <>
      <RoomEnvironmentSetup />

      {/* Three-Point Luxury Studio Lighting */}
      <hemisphereLight args={['#FFF9FB', '#E4B3C7', 1.1]} />
      <directionalLight
        position={[3.8, 6.2, 4.4]}
        intensity={1.68}
        color="#FFF4E8"
        castShadow={!isSoftwareGl}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={1}
        shadow-camera-far={16}
        shadow-camera-left={-2.8}
        shadow-camera-right={2.8}
        shadow-camera-top={3.6}
        shadow-camera-bottom={-2.2}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
      />
      <directionalLight position={[-4.2, 3.2, -2.6]} intensity={1.05} color="#FCE4EC" />
      <directionalLight position={[0.4, 2.2, -4.5]} intensity={0.7} color="#FFF9FB" />

      {/* Grounding Shadows */}
      {!isSoftwareGl && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]} receiveShadow>
          <planeGeometry args={[7.2, 7.2]} />
          <shadowMaterial transparent opacity={0.18} color="#512D3B" />
        </mesh>
      )}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]} receiveShadow>
        <circleGeometry args={[2.6, 48]} />
        <meshBasicMaterial
          map={assets.shadowTex}
          transparent
          opacity={0.88}
          depthWrite={false}
        />
      </mesh>

      {/* Main Luxury Gift Box Assembly */}
      <group ref={rootGroupRef} position={[0, -0.22, 0]}>
        {/* Stepped Pearl-Blush Plinth */}
        <mesh geometry={assets.plinthGeo} position={[0, 0, 0]} castShadow receiveShadow>
          <meshPhysicalMaterial
            color="#F3E1E8"
            roughness={0.7}
            metalness={0.03}
            clearcoat={0.2}
            clearcoatRoughness={0.45}
            bumpMap={assets.paperBump}
            bumpScale={0.008}
          />
        </mesh>

        {/* Hollow Pearl-White Box Walls */}
        <mesh geometry={assets.boxWallsGeo} position={[0, 0.12, 0]} castShadow receiveShadow>
          <meshPhysicalMaterial
            color="#FDF5F8"
            roughness={0.66}
            metalness={0.02}
            clearcoat={0.24}
            clearcoatRoughness={0.42}
            bumpMap={assets.paperBump}
            bumpScale={0.01}
          />
        </mesh>

        {/* Soft Blush Velvet Interior Lining */}
        <mesh geometry={assets.velvetFloorGeo} position={[0, 0.22, 0]} receiveShadow>
          <meshPhysicalMaterial
            color="#F7CEE0"
            roughness={0.88}
            metalness={0.0}
            sheen={0.95}
            sheenRoughness={0.65}
            sheenColor="#FFF9FB"
          />
        </mesh>
        <mesh geometry={assets.velvetInnerWallGeo} position={[0, 0.24, 0]} receiveShadow>
          <meshPhysicalMaterial
            color="#FCE6EE"
            roughness={0.86}
            metalness={0.0}
            sheen={0.9}
            sheenRoughness={0.62}
            sheenColor="#FFF9FB"
          />
        </mesh>

        {/* Brushed Champagne-Gold Upper Rim Fillet */}
        <mesh geometry={assets.goldRimBezelGeo} position={[0, 1.415, 0]}>
          <meshPhysicalMaterial
            color="#DFBC5D"
            metalness={0.88}
            roughness={0.24}
            clearcoat={0.4}
            clearcoatRoughness={0.2}
          />
        </mesh>

        {/* Pleated Silk Tissue Collar Nestled Inside */}
        <mesh geometry={assets.pleatedTissueGeo} position={[0, 1.24, 0]} receiveShadow>
          <meshPhysicalMaterial
            color="#FFF7FA"
            roughness={0.62}
            metalness={0.0}
            sheen={0.85}
            sheenRoughness={0.48}
            sheenColor="#FFFFFF"
            side={THREE.DoubleSide}
          />
        </mesh>

        {/* Warm Interior Accent Light */}
        <pointLight
          ref={innerLightRef}
          position={[0, 1.85, 0.15]}
          color="#FFD8E7"
          intensity={0}
          distance={3.8}
          decay={2}
        />

        {/* Emerging Pink & White Bouquet (Rises proudly at 60–80%) */}
        <group ref={floralGroupRef} position={[0, 0.48, 0]} scale={0.4}>
          {BOUQUET_ROSES.map((spec, idx) => (
            <ProceduralRose
              key={idx}
              spec={spec}
              petalGeo={assets.petalGeo}
              stamenGeo={assets.stamenGeo}
            />
          ))}

          {LEAF_SPECS.map((leaf, idx) => (
            <mesh
              key={`leaf-${idx}`}
              geometry={assets.leafGeo}
              position={leaf.pos}
              rotation={leaf.rot}
              scale={leaf.scale}
              castShadow
            >
              <meshPhysicalMaterial
                color={idx % 2 === 0 ? '#6E8F70' : '#80A281'}
                roughness={0.58}
                metalness={0.02}
                sheen={0.4}
                side={THREE.DoubleSide}
              />
            </mesh>
          ))}

          {BABY_BREATH_OFFSETS.map((pos, idx) => (
            <mesh key={`bb-${idx}`} geometry={assets.babyBreathGeo} position={pos}>
              <meshStandardMaterial color="#FFF9FB" roughness={0.42} metalness={0.04} />
            </mesh>
          ))}
        </group>

        {/* Detachable Pearl-White Gift Box Lid (Lifts & tilts at 40–60%) */}
        <group ref={lidGroupRef} position={[0, 1.24, 0]}>
          <mesh geometry={assets.lidSkirtGeo} position={[0, 0, 0]} castShadow receiveShadow>
            <meshPhysicalMaterial
              color="#FAF0F4"
              roughness={0.64}
              metalness={0.02}
              clearcoat={0.26}
              clearcoatRoughness={0.4}
              bumpMap={assets.paperBump}
              bumpScale={0.01}
            />
          </mesh>
          <mesh geometry={assets.lidCrownGeo} position={[0, 0.26, 0]} castShadow receiveShadow>
            <meshPhysicalMaterial
              color="#FFF9FB"
              roughness={0.62}
              metalness={0.02}
              clearcoat={0.28}
              clearcoatRoughness={0.36}
              bumpMap={assets.paperBump}
              bumpScale={0.008}
            />
          </mesh>
          <mesh geometry={assets.lidGoldInlayGeo} position={[0, 0.365, 0]}>
            <meshPhysicalMaterial
              color="#E0BF63"
              metalness={0.88}
              roughness={0.22}
              clearcoat={0.45}
            />
          </mesh>
        </group>

        {/* Blush-Pink Satin Cross-Ribbon Straps (Untie at 20–40%) */}
        <group ref={ribbonStrapsGroupRef}>
          <mesh geometry={assets.strapFrontBackGeo} castShadow>
            <meshPhysicalMaterial
              ref={registerRibbonMat}
              color="#E67DA5"
              roughness={0.36}
              metalness={0.05}
              sheen={1}
              sheenRoughness={0.35}
              sheenColor="#FFF4F8"
              clearcoat={0.38}
              clearcoatRoughness={0.3}
              bumpMap={assets.satinBump}
              bumpScale={0.008}
              transparent
              opacity={0.98}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh geometry={assets.strapLeftRightGeo} castShadow>
            <meshPhysicalMaterial
              ref={registerRibbonMat}
              color="#DC6D98"
              roughness={0.36}
              metalness={0.05}
              sheen={1}
              sheenRoughness={0.35}
              sheenColor="#FFF4F8"
              clearcoat={0.38}
              clearcoatRoughness={0.3}
              bumpMap={assets.satinBump}
              bumpScale={0.008}
              transparent
              opacity={0.98}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>

        {/* Sculpted Oversized Blush-Pink Satin Bow + Swallowtail Tails (Unties at 20–40%) */}
        <group ref={bowGroupRef} position={[0, 1.67, 0]}>
          {[
            assets.bowLoopRight,
            assets.bowLoopLeft,
            assets.bowLoopFrontDiag,
            assets.bowLoopBackDiag,
            assets.bowTailLeft,
            assets.bowTailRight,
          ].map((geo, idx) => (
            <mesh key={`bow-part-${idx}`} geometry={geo} castShadow receiveShadow>
              <meshPhysicalMaterial
                ref={registerRibbonMat}
                color={idx % 2 === 0 ? '#E883A9' : '#DC6E97'}
                roughness={0.34}
                metalness={0.04}
                sheen={1}
                sheenRoughness={0.32}
                sheenColor="#FFF9FB"
                clearcoat={0.42}
                clearcoatRoughness={0.28}
                bumpMap={assets.satinBump}
                bumpScale={0.008}
                transparent
                opacity={0.98}
                side={THREE.DoubleSide}
              />
            </mesh>
          ))}
          <mesh geometry={assets.bowKnotGeo} position={[0, 0.05, 0]} castShadow>
            <meshPhysicalMaterial
              ref={registerRibbonMat}
              color="#D15D8A"
              roughness={0.34}
              metalness={0.05}
              sheen={1}
              sheenRoughness={0.32}
              sheenColor="#FFF4F8"
              clearcoat={0.42}
              transparent
              opacity={0.98}
            />
          </mesh>
        </group>

        {/* Floating Rose Petals (60–80% emerging from open box) */}
        <instancedMesh
          ref={petalsInstancedRef}
          args={[assets.petalGeo, undefined, petalCount]}
          frustumCulled={false}
        >
          <meshPhysicalMaterial
            color="#FFFFFF"
            roughness={0.46}
            metalness={0.02}
            sheen={0.85}
            sheenColor="#FFF9FB"
            transparent
            opacity={0.92}
            side={THREE.DoubleSide}
          />
        </instancedMesh>

        {/* Champagne-Gold Particles (60–80% ascending softly above blooms) */}
        <instancedMesh
          ref={goldDustInstancedRef}
          args={[assets.goldDustGeo, undefined, goldDustCount]}
          frustumCulled={false}
        >
          <meshStandardMaterial
            color="#ECCB69"
            emissive="#D4AF37"
            emissiveIntensity={0.55}
            metalness={0.9}
            roughness={0.18}
          />
        </instancedMesh>
      </group>
    </>
  );
}

export function GiftUnboxingStage3D({
  scrollProgressRef,
  className = '',
}: GiftUnboxingStage3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const touchDragRef = useRef(0);
  const touchStartXRef = useRef<number | null>(null);

  const [inView, setInView] = useState(true);
  const [contextLost, setContextLost] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 1024
  );

  const caps = useMemo(() => detectWebGLCapabilities(), []);
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);

  useEffect(() => {
    const onResize = () => setIsMobileViewport(window.innerWidth < 1024);
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Pause WebGL rendering immediately when section scrolls out of viewport
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => setInView(entries[0]?.isIntersecting ?? true),
      { threshold: 0.02 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Subtle mouse-responsive camera parallax on desktop
  useEffect(() => {
    if (reducedMotion) return;
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      pointerRef.current.x = (e.clientX / window.innerWidth - 0.5) * 2;
      pointerRef.current.y = -(e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [reducedMotion]);

  if (!caps.supported || reducedMotion || contextLost) {
    return null;
  }

  return (
    <div
      ref={containerRef}
      data-testid="gift-unboxing-3d-canvas"
      aria-hidden="true"
      // touch-action: pan-y ensures vertical page scrolling on mobile is NEVER blocked
      style={{ touchAction: 'pan-y' }}
      onTouchStart={(e) => {
        if (e.touches.length === 1) {
          touchStartXRef.current = e.touches[0].clientX;
        }
      }}
      onTouchMove={(e) => {
        if (touchStartXRef.current === null || e.touches.length !== 1) return;
        const dx = (e.touches[0].clientX - touchStartXRef.current) / Math.max(window.innerWidth, 320);
        touchDragRef.current = Math.max(-0.9, Math.min(0.9, dx * 2.4));
      }}
      onTouchEnd={() => {
        touchStartXRef.current = null;
      }}
      className={`h-full w-full select-none ${className}`}
    >
      <ErrorBoundary fallback={null}>
        <Canvas
          shadows={!caps.isSoftwareGl}
          dpr={caps.isSoftwareGl || caps.isMobile ? 1 : [1, 1.75]}
          frameloop={!inView ? 'never' : caps.isSoftwareGl ? 'demand' : 'always'}
          camera={{ position: [0, 2.38, 6.15], fov: 36 }}
          gl={{
            antialias: !caps.isSoftwareGl,
            alpha: true,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.08,
          }}
          onCreated={({ gl }) => {
            const canvas = gl.domElement;
            const handleLost = (e: Event) => {
              e.preventDefault();
              setContextLost(true);
            };
            const handleRestored = () => {
              setContextLost(false);
            };
            canvas.addEventListener('webglcontextlost', handleLost, false);
            canvas.addEventListener('webglcontextrestored', handleRestored, false);
          }}
        >
          <SoftwareGlPacer active={inView} isSoftwareGl={caps.isSoftwareGl} />
          <UnboxingLuxuryGiftScene
            scrollProgressRef={scrollProgressRef}
            pointerRef={pointerRef}
            touchDragRef={touchDragRef}
            isSoftwareGl={caps.isSoftwareGl}
            isMobile={isMobileViewport || caps.isMobile}
          />
        </Canvas>
      </ErrorBoundary>
    </div>
  );
}
