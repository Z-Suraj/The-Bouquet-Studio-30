import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  detectWebGLCapabilities,
  prefersReducedMotion,
  RoomEnvironmentSetup,
  SoftwareGlPacer,
} from './webglUtils';
import { ErrorBoundary } from '../ErrorBoundary';

// Pre-allocated scratch objects (zero per-frame GC)
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

/**
 * Procedural silk ribbon mesh built as a sculpted 2D strip extruded along a flowing 3D S-curve.
 * Gently undulates in real time with wave harmonics and scroll progress.
 */
function FlowingSilkRibbon3D({
  scrollProgressRef,
  pointerRef,
}: {
  scrollProgressRef: React.MutableRefObject<number>;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const goldTrimRef = useRef<THREE.Mesh>(null);
  const segmentsU = 72;
  const segmentsV = 4;

  const { ribbonGeo, basePositions } = useMemo(() => {
    const geo = new THREE.PlaneGeometry(7.2, 0.38, segmentsU, segmentsV);
    const pos = geo.attributes.position;
    const base = new Float32Array(pos.array.length);

    for (let i = 0; i < pos.count; i++) {
      const u = (pos.getX(i) + 3.6) / 7.2; // 0..1 along ribbon
      const v = pos.getY(i); // -0.19..0.19 across width
      const t = u * Math.PI * 1.85;

      // Delicate silk sweep confined to the right floral frame (never crossing center-left text or CTAs)
      const cx = 1.05 + u * 4.5 + Math.sin(t * 1.1) * 0.42;
      const cy = -1.65 + Math.sin(t * 0.95 + 0.4) * 1.0 + u * 2.45;
      const cz = -1.15 + Math.cos(t * 1.05) * 0.55;

      // Soft organic twist along silk length
      const twist = Math.sin(t * 1.2) * 0.7 + u * 1.2;
      const ny = Math.cos(twist) * v;
      const nz = Math.sin(twist) * v;

      pos.setXYZ(i, cx, cy + ny, cz + nz);
      base[i * 3] = cx;
      base[i * 3 + 1] = cy + ny;
      base[i * 3 + 2] = cz + nz;
    }

    geo.computeVertexNormals();
    return { ribbonGeo: geo, basePositions: base };
  }, []);

  // Matching whisper-thin Champagne Gold filament edge ribbon
  const goldCurveGeo = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 48; i++) {
      const u = i / 48;
      const t = u * Math.PI * 1.85;
      pts.push(
        new THREE.Vector3(
          1.05 + u * 4.5 + Math.sin(t * 1.1) * 0.42,
          -1.65 + Math.sin(t * 0.95 + 0.4) * 1.0 + u * 2.45 + 0.19,
          -1.15 + Math.cos(t * 1.05) * 0.55 + 0.04
        )
      );
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, 0.006, 6, false);
  }, []);

  useEffect(() => {
    return () => {
      ribbonGeo.dispose();
      goldCurveGeo.dispose();
    };
  }, [ribbonGeo, goldCurveGeo]);

  useFrame((state) => {
    const t = state.clock.getElapsedTime();
    const scrollP = scrollProgressRef.current;
    const px = pointerRef.current.x;
    const py = pointerRef.current.y;

    // Gentle silk ripple along ribbon vertices
    const pos = ribbonGeo.attributes.position as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    for (let i = 0; i < pos.count; i++) {
      const ix = i * 3;
      const bx = basePositions[ix];
      const by = basePositions[ix + 1];
      const bz = basePositions[ix + 2];
      const wave = Math.sin(bx * 0.85 - t * 1.1 + scrollP * 4.0) * 0.12;
      const waveZ = Math.cos(bx * 0.65 - t * 0.8) * 0.1;
      arr[ix] = bx + px * 0.2;
      arr[ix + 1] = by + wave + py * 0.15 - scrollP * 0.8;
      arr[ix + 2] = bz + waveZ;
    }
    pos.needsUpdate = true;
    ribbonGeo.computeVertexNormals();

    if (goldTrimRef.current) {
      goldTrimRef.current.position.x = px * 0.2;
      goldTrimRef.current.position.y = Math.sin(t * 0.85) * 0.06 + py * 0.15 - scrollP * 0.8;
    }
  });

  return (
    <group>
      <mesh ref={meshRef} geometry={ribbonGeo}>
        <meshPhysicalMaterial
          color="#F7C2D5"
          roughness={0.34}
          metalness={0.06}
          clearcoat={0.55}
          clearcoatRoughness={0.28}
          sheen={0.95}
          sheenRoughness={0.42}
          sheenColor="#FFF9FB"
          transparent
          opacity={0.34}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh ref={goldTrimRef} geometry={goldCurveGeo}>
        <meshStandardMaterial
          color="#E6CA7E"
          metalness={0.85}
          roughness={0.28}
          transparent
          opacity={0.32}
        />
      </mesh>
    </group>
  );
}

/**
 * Instanced 3D cupped rose petals + subtle champagne gold motes
 * with smooth pointer breeze & scroll depth parallax.
 */
function WonderlandPetalsAndDust({
  isMobile,
  scrollProgressRef,
  pointerRef,
}: {
  isMobile: boolean;
  scrollProgressRef: React.MutableRefObject<number>;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
}) {
  const petalsRef = useRef<THREE.InstancedMesh>(null);
  const dustRef = useRef<THREE.InstancedMesh>(null);

  const petalCount = isMobile ? 14 : 30;
  const dustCount = isMobile ? 16 : 36;

  // Sculpted cupped rose petal BufferGeometry
  const petalGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(0.28, 0.34, 4, 5);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      // Taper bottom into rose petal base, round top, cup smoothly in Z
      const normY = (y + 0.17) / 0.34; // 0..1
      const widthScale = Math.sin(normY * Math.PI * 0.88 + 0.18) * (0.55 + normY * 0.6);
      const sx = x * widthScale;
      const cupZ = -(sx * sx) * 2.2 - Math.pow(normY - 0.55, 2) * 0.12;
      pos.setXYZ(i, sx, y, cupZ);
    }
    geo.computeVertexNormals();
    return geo;
  }, []);

  const dustGeo = useMemo(() => new THREE.OctahedronGeometry(0.026, 0), []);

  const petalSeeds = useMemo(
    () =>
      Array.from({ length: petalCount }, (_, i) => {
        const s = (n: number) => {
          const v = Math.sin(i * 127.1 + n * 311.7) * 43758.5453;
          return v - Math.floor(v);
        };
        return {
          x: (s(1) - 0.38) * 9.5, // bias slightly toward right/edges so headline stays crystal clear
          y: (s(2) - 0.5) * 6.5,
          z: (s(3) - 0.5) * 4.2,
          fallSpeed: 0.18 + s(4) * 0.24,
          swayAmp: 0.28 + s(5) * 0.45,
          phase: s(6) * Math.PI * 2,
          scale: 0.72 + s(7) * 0.85,
          color: i % 4 === 0 ? '#F8C8DC' : i % 4 === 1 ? '#E68CAE' : i % 4 === 2 ? '#FCE4EC' : '#D46A92',
        };
      }),
    [petalCount]
  );

  const dustSeeds = useMemo(
    () =>
      Array.from({ length: dustCount }, (_, i) => {
        const s = (n: number) => {
          const v = Math.sin(i * 93.7 + n * 179.3) * 29311.31;
          return v - Math.floor(v);
        };
        return {
          x: (s(1) - 0.5) * 10.5,
          y: (s(2) - 0.5) * 6.2,
          z: (s(3) - 0.5) * 3.5,
          speed: 0.12 + s(4) * 0.22,
          phase: s(5) * Math.PI * 2,
          scale: 0.45 + s(6) * 0.9,
        };
      }),
    [dustCount]
  );

  useEffect(() => {
    const mesh = petalsRef.current;
    if (mesh) {
      petalSeeds.forEach((p, idx) => {
        _color.set(p.color);
        mesh.setColorAt(idx, _color);
      });
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    return () => {
      petalGeo.dispose();
      dustGeo.dispose();
    };
  }, [petalGeo, dustGeo, petalSeeds]);

  useFrame((state) => {
    const t = state.clock.getElapsedTime();
    const scrollP = scrollProgressRef.current;
    const px = pointerRef.current.x;
    const py = pointerRef.current.y;

    if (petalsRef.current) {
      for (let i = 0; i < petalSeeds.length; i++) {
        const p = petalSeeds[i];
        const yLoop = ((((p.y - t * p.fallSpeed - scrollP * 2.4 + 3.4) % 6.8) + 6.8) % 6.8) - 3.4;
        const xPos = p.x + Math.sin(t * 0.65 + p.phase) * p.swayAmp + px * (0.35 + (p.z + 2) * 0.08);
        const zPos = p.z + Math.cos(t * 0.45 + p.phase) * 0.22;

        _dummy.position.set(xPos, yLoop + py * 0.22, zPos);
        _dummy.rotation.set(
          t * 0.55 + p.phase,
          t * 0.72 + p.phase * 1.2,
          Math.sin(t * 0.5 + p.phase) * 0.9
        );
        _dummy.scale.setScalar(p.scale);
        _dummy.updateMatrix();
        petalsRef.current.setMatrixAt(i, _dummy.matrix);
      }
      petalsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (dustRef.current) {
      for (let i = 0; i < dustSeeds.length; i++) {
        const d = dustSeeds[i];
        const yLoop = ((((d.y + t * d.speed + 3.1) % 6.2) + 6.2) % 6.2) - 3.1;
        const twinkle = 0.55 + Math.sin(t * 2.1 + d.phase) * 0.45;
        _dummy.position.set(
          d.x + Math.sin(t * 0.4 + d.phase) * 0.25 + px * 0.18,
          yLoop + scrollP * 1.2,
          d.z
        );
        _dummy.rotation.set(t * 0.4, t * 0.6, d.phase);
        _dummy.scale.setScalar(d.scale * twinkle);
        _dummy.updateMatrix();
        dustRef.current.setMatrixAt(i, _dummy.matrix);
      }
      dustRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <>
      <instancedMesh ref={petalsRef} args={[petalGeo, undefined, petalCount]} frustumCulled={false}>
        <meshPhysicalMaterial
          color="#FFFFFF"
          roughness={0.42}
          metalness={0.02}
          sheen={0.85}
          sheenColor="#FFF9FB"
          transparent
          opacity={0.88}
          side={THREE.DoubleSide}
        />
      </instancedMesh>

      <instancedMesh ref={dustRef} args={[dustGeo, undefined, dustCount]} frustumCulled={false}>
        <meshStandardMaterial
          color="#E5C35C"
          emissive="#D4AF37"
          emissiveIntensity={0.45}
          metalness={0.92}
          roughness={0.18}
        />
      </instancedMesh>
    </>
  );
}

function WonderlandCameraRig({
  scrollProgressRef,
  pointerRef,
}: {
  scrollProgressRef: React.MutableRefObject<number>;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
}) {
  const { camera } = useThree();
  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const s = scrollProgressRef.current;
    const targetX = pointerRef.current.x * 0.42;
    const targetY = pointerRef.current.y * 0.26 - s * 0.55;
    const targetZ = 5.4 - s * 0.65;

    camera.position.x = THREE.MathUtils.damp(camera.position.x, targetX, 3.2, delta);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, targetY, 3.2, delta);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, targetZ, 3.0, delta);
    camera.lookAt(0, -s * 0.25, 0);
  });
  return null;
}

export function WonderlandStage3D({
  scrollProgressRef,
  className = '',
}: {
  scrollProgressRef: React.MutableRefObject<number>;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const [inView, setInView] = useState(true);
  const [isDesktopViewport, setIsDesktopViewport] = useState(
    () => typeof window !== 'undefined' && window.innerWidth >= 1024
  );
  const caps = useMemo(() => detectWebGLCapabilities(), []);
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);

  useEffect(() => {
    const onResize = () => setIsDesktopViewport(window.innerWidth >= 1024);
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => setInView(entries[0]?.isIntersecting ?? true),
      { threshold: 0.05 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (reducedMotion || caps.isMobile) return;
    const onMove = (e: MouseEvent) => {
      pointerRef.current.x = (e.clientX / window.innerWidth - 0.5) * 2;
      pointerRef.current.y = -(e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => window.removeEventListener('mousemove', onMove);
  }, [reducedMotion, caps.isMobile]);

  if (!caps.supported || reducedMotion) {
    return null;
  }

  return (
    <div
      ref={containerRef}
      data-testid="hero-3d-canvas"
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
    >
      <ErrorBoundary fallback={null}>
        <Canvas
          dpr={caps.isSoftwareGl || caps.isMobile ? 1 : [1, 1.75]}
          frameloop={!inView ? 'never' : caps.isSoftwareGl ? 'demand' : 'always'}
          camera={{ position: [0, 0, 5.4], fov: 40 }}
          gl={{
            antialias: !caps.isSoftwareGl,
            alpha: true,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.08,
          }}
        >
          <SoftwareGlPacer active={inView} isSoftwareGl={caps.isSoftwareGl} />
          <RoomEnvironmentSetup />
          <hemisphereLight args={['#FFF8FA', '#D88CA0', 1.1]} />
          <directionalLight position={[4, 5, 4]} intensity={1.5} color="#FFF3E6" />
          <directionalLight position={[-4, 2, 2]} intensity={0.95} color="#F8C8DC" />

          <WonderlandCameraRig scrollProgressRef={scrollProgressRef} pointerRef={pointerRef} />
          {isDesktopViewport && !caps.isMobile && (
            <FlowingSilkRibbon3D scrollProgressRef={scrollProgressRef} pointerRef={pointerRef} />
          )}
          <WonderlandPetalsAndDust
            isMobile={caps.isMobile || !isDesktopViewport}
            scrollProgressRef={scrollProgressRef}
            pointerRef={pointerRef}
          />
        </Canvas>
      </ErrorBoundary>
    </div>
  );
}
