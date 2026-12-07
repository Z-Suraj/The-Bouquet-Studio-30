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
import { BRAND } from '../../data/catalog';

// Pre-allocated scratch helpers (zero GC inside render loop)
const _dummy = new THREE.Object3D();
const _targetCamPos = new THREE.Vector3();

function createPetalGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(0.18, 0.12, 0.24, 0.42, 0, 0.56);
  shape.bezierCurveTo(-0.24, 0.42, -0.18, 0.12, 0, 0);

  const geo = new THREE.ShapeGeometry(shape, 10);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    // Natural cupped rose-petal curvature
    const cupZ = Math.sin((y / 0.56) * Math.PI) * 0.08 - Math.abs(x) * 0.22;
    pos.setZ(i, cupZ);
  }
  geo.computeVertexNormals();
  return geo;
}

function createRibbonCurve(points: [number, number, number][]) {
  return new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
}

interface RoseProps {
  position: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  outerColor: string;
  innerColor: string;
  petalGeo: THREE.BufferGeometry;
}

function ProceduralRose({
  position,
  rotation = [0, 0, 0],
  scale = 1,
  outerColor,
  innerColor,
  petalGeo,
}: RoseProps) {
  const layers = useMemo(() => {
    const items: Array<{
      rotY: number;
      tiltX: number;
      dist: number;
      y: number;
      s: number;
      isInner: boolean;
    }> = [];
    // Inner tight bud (5 petals)
    for (let i = 0; i < 5; i++) {
      items.push({
        rotY: (i / 5) * Math.PI * 2,
        tiltX: 0.35,
        dist: 0.06,
        y: 0.05,
        s: 0.52,
        isInner: true,
      });
    }
    // Mid whorl (6 petals)
    for (let i = 0; i < 6; i++) {
      items.push({
        rotY: (i / 6) * Math.PI * 2 + 0.3,
        tiltX: 0.72,
        dist: 0.12,
        y: 0.02,
        s: 0.74,
        isInner: false,
      });
    }
    // Outer open whorl (7 petals)
    for (let i = 0; i < 7; i++) {
      items.push({
        rotY: (i / 7) * Math.PI * 2 + 0.15,
        tiltX: 1.08,
        dist: 0.16,
        y: -0.02,
        s: 0.92,
        isInner: false,
      });
    }
    return items;
  }, []);

  return (
    <group position={position} rotation={rotation} scale={scale}>
      {/* Golden stamen pearl center */}
      <mesh position={[0, 0.14, 0]}>
        <sphereGeometry args={[0.065, 12, 12]} />
        <meshStandardMaterial color="#D4AF37" metalness={0.78} roughness={0.22} />
      </mesh>
      {layers.map((p, idx) => (
        <group key={idx} rotation={[0, p.rotY, 0]}>
          <mesh
            geometry={petalGeo}
            position={[0, p.y, p.dist]}
            rotation={[p.tiltX, 0, 0]}
            scale={p.s}
            castShadow
          >
            <meshPhysicalMaterial
              color={p.isInner ? innerColor : outerColor}
              roughness={0.44}
              metalness={0.04}
              sheen={0.85}
              sheenColor="#FFE6F0"
              sheenRoughness={0.4}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function SculptedBouquet({
  pointerRef,
  scrollRef,
  reducedMotion,
}: {
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  scrollRef: React.MutableRefObject<number>;
  reducedMotion: boolean;
}) {
  const bouquetRef = useRef<THREE.Group>(null);
  const ribbonsRef = useRef<THREE.Group>(null);
  const petalsInstancedRef = useRef<THREE.InstancedMesh>(null);
  const sparklesInstancedRef = useRef<THREE.InstancedMesh>(null);
  const { camera } = useThree();

  const petalGeo = useMemo(() => createPetalGeometry(), []);

  // Architectural wrap paper geometry (Lathe)
  const { outerConeGeo, innerConeGeo, goldTrimGeo, leftBowGeo, rightBowGeo, tailLeftGeo, tailRightGeo, floatingArc1Geo, floatingArc2Geo } =
    useMemo(() => {
      const outerPts = [
        new THREE.Vector2(0.16, -1.65),
        new THREE.Vector2(0.28, -0.7),
        new THREE.Vector2(0.42, -0.15),
        new THREE.Vector2(1.18, 0.85),
        new THREE.Vector2(1.42, 1.32),
      ];
      const innerPts = [
        new THREE.Vector2(0.14, -1.55),
        new THREE.Vector2(0.26, -0.65),
        new THREE.Vector2(0.4, -0.1),
        new THREE.Vector2(1.06, 0.92),
        new THREE.Vector2(1.26, 1.44),
      ];
      const outerCone = new THREE.LatheGeometry(outerPts, 28);
      const innerCone = new THREE.LatheGeometry(innerPts, 28);
      const goldTrim = new THREE.TorusGeometry(1.32, 0.022, 12, 48);

      const bowL = new THREE.TubeGeometry(
        createRibbonCurve([
          [0, 0, 0],
          [-0.36, 0.24, 0.16],
          [-0.58, 0.06, 0.24],
          [-0.32, -0.16, 0.14],
          [0, 0, 0],
        ]),
        32,
        0.062,
        10,
        false
      );
      const bowR = new THREE.TubeGeometry(
        createRibbonCurve([
          [0, 0, 0],
          [0.36, 0.24, 0.16],
          [0.58, 0.06, 0.24],
          [0.32, -0.16, 0.14],
          [0, 0, 0],
        ]),
        32,
        0.062,
        10,
        false
      );
      const tailL = new THREE.TubeGeometry(
        createRibbonCurve([
          [-0.04, -0.02, 0.05],
          [-0.24, -0.45, 0.2],
          [-0.44, -0.95, 0.15],
          [-0.38, -1.35, 0.24],
        ]),
        24,
        0.042,
        8,
        false
      );
      const tailR = new THREE.TubeGeometry(
        createRibbonCurve([
          [0.04, -0.02, 0.05],
          [0.28, -0.48, 0.18],
          [0.48, -0.92, 0.22],
          [0.42, -1.32, 0.14],
        ]),
        24,
        0.042,
        8,
        false
      );

      // Sweeping floating satin ribbons framing the hero bouquet
      const arc1 = new THREE.TubeGeometry(
        createRibbonCurve([
          [-2.35, -0.9, -0.9],
          [-1.55, 0.65, -0.3],
          [-0.2, 1.85, -0.6],
          [1.45, 1.35, -0.15],
          [2.2, 0.1, -0.8],
        ]),
        56,
        0.036,
        8,
        false
      );
      const arc2 = new THREE.TubeGeometry(
        createRibbonCurve([
          [-2.0, 1.1, -0.6],
          [-0.95, -0.4, 0.7],
          [0.65, -1.25, 0.65],
          [1.95, -0.25, -0.35],
        ]),
        48,
        0.024,
        8,
        false
      );

      return {
        outerConeGeo: outerCone,
        innerConeGeo: innerCone,
        goldTrimGeo: goldTrim,
        leftBowGeo: bowL,
        rightBowGeo: bowR,
        tailLeftGeo: tailL,
        tailRightGeo: tailR,
        floatingArc1Geo: arc1,
        floatingArc2Geo: arc2,
      };
    }, []);

  useEffect(() => {
    return () => {
      petalGeo.dispose();
      outerConeGeo.dispose();
      innerConeGeo.dispose();
      goldTrimGeo.dispose();
      leftBowGeo.dispose();
      rightBowGeo.dispose();
      tailLeftGeo.dispose();
      tailRightGeo.dispose();
      floatingArc1Geo.dispose();
      floatingArc2Geo.dispose();
    };
  }, [
    petalGeo,
    outerConeGeo,
    innerConeGeo,
    goldTrimGeo,
    leftBowGeo,
    rightBowGeo,
    tailLeftGeo,
    tailRightGeo,
    floatingArc1Geo,
    floatingArc2Geo,
  ]);

  // Precomputed floating petals data (36 instances)
  const petalSeeds = useMemo(() => {
    return Array.from({ length: 36 }, (_, i) => {
      const angle = (i / 36) * Math.PI * 2 + (i % 5) * 0.4;
      const radius = 1.45 + (i % 7) * 0.28;
      return {
        x: Math.cos(angle) * radius,
        y: ((i % 9) - 4) * 0.48,
        z: Math.sin(angle) * radius * 0.65 - 0.25,
        speed: 0.32 + (i % 5) * 0.08,
        phase: i * 1.17,
        scale: 0.34 + (i % 4) * 0.08,
        color: i % 3 === 0 ? '#F8C8DC' : i % 3 === 1 ? '#D88CA0' : '#FCE4EC',
      };
    });
  }, []);

  // Precomputed champagne gold sparkles (24 instances)
  const sparkleSeeds = useMemo(() => {
    return Array.from({ length: 24 }, (_, i) => {
      const angle = (i / 24) * Math.PI * 2;
      const radius = 1.2 + (i % 5) * 0.35;
      return {
        x: Math.cos(angle) * radius,
        y: ((i % 7) - 3) * 0.55,
        z: Math.sin(angle) * radius * 0.6 + 0.15,
        phase: i * 0.9,
        scale: 0.032 + (i % 3) * 0.014,
      };
    });
  }, []);

  useEffect(() => {
    const mesh = petalsInstancedRef.current;
    if (!mesh) return;
    const c = new THREE.Color();
    petalSeeds.forEach((seed, i) => {
      c.set(seed.color);
      mesh.setColorAt(i, c);
    });
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [petalSeeds]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.1);
    const t = state.clock.getElapsedTime();
    const scrollP = scrollRef.current;
    const px = pointerRef.current.x;
    const py = pointerRef.current.y;

    // Mouse + scroll damped camera choreography
    _targetCamPos.set(
      px * 0.55 + scrollP * 0.45,
      0.38 - py * 0.28 + scrollP * 0.85,
      5.25 - scrollP * 0.65
    );
    camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetCamPos.x, 3.2, dt);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetCamPos.y, 3.2, dt);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetCamPos.z, 3.2, dt);
    camera.lookAt(0, 0.25, 0);

    if (bouquetRef.current) {
      const floatY = reducedMotion ? 0 : Math.sin(t * 0.9) * 0.11;
      bouquetRef.current.position.y = THREE.MathUtils.damp(
        bouquetRef.current.position.y,
        floatY - scrollP * 0.3,
        4,
        dt
      );
      const targetRotY = (reducedMotion ? 0 : Math.sin(t * 0.35) * 0.18) + px * 0.28 + scrollP * 0.7;
      const targetRotX = 0.08 + py * 0.12;
      bouquetRef.current.rotation.y = THREE.MathUtils.damp(bouquetRef.current.rotation.y, targetRotY, 3.5, dt);
      bouquetRef.current.rotation.x = THREE.MathUtils.damp(bouquetRef.current.rotation.x, targetRotX, 3.5, dt);
    }

    if (ribbonsRef.current && !reducedMotion) {
      ribbonsRef.current.rotation.z = Math.sin(t * 0.45) * 0.08;
      ribbonsRef.current.rotation.y = t * 0.09 + scrollP * 0.5;
    }

    if (petalsInstancedRef.current) {
      for (let i = 0; i < petalSeeds.length; i++) {
        const s = petalSeeds[i];
        const drift = reducedMotion ? 0 : t * s.speed;
        const yLoop = ((s.y - drift * 0.28 + 2.4) % 4.8) - 2.4;
        _dummy.position.set(
          s.x + Math.sin(drift + s.phase) * 0.22,
          yLoop,
          s.z + Math.cos(drift * 0.8 + s.phase) * 0.18
        );
        _dummy.rotation.set(
          s.phase + drift * 0.7,
          s.phase * 0.5 + drift * 0.5,
          Math.sin(drift + s.phase) * 0.6
        );
        _dummy.scale.setScalar(s.scale);
        _dummy.updateMatrix();
        petalsInstancedRef.current.setMatrixAt(i, _dummy.matrix);
      }
      petalsInstancedRef.current.instanceMatrix.needsUpdate = true;
    }

    if (sparklesInstancedRef.current) {
      for (let i = 0; i < sparkleSeeds.length; i++) {
        const s = sparkleSeeds[i];
        const pulse = reducedMotion ? 1 : 0.65 + 0.5 * Math.sin(t * 2.2 + s.phase);
        _dummy.position.set(
          s.x,
          s.y + (reducedMotion ? 0 : Math.sin(t * 0.7 + s.phase) * 0.12),
          s.z
        );
        _dummy.rotation.set(t * 0.4 + s.phase, t * 0.6, 0);
        _dummy.scale.setScalar(s.scale * pulse);
        _dummy.updateMatrix();
        sparklesInstancedRef.current.setMatrixAt(i, _dummy.matrix);
      }
      sparklesInstancedRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <>
      <RoomEnvironmentSetup />

      {/* Warm / Cool Studio 3-Point Lighting */}
      <hemisphereLight args={['#FFF3F8', '#D88CA0', 1.1]} />
      <directionalLight
        position={[4, 6, 5]}
        intensity={1.75}
        color="#FFF5EB"
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-bias={-0.0005}
      />
      <directionalLight position={[-4.5, 3, -2]} intensity={0.85} color="#F8C8DC" />
      <pointLight position={[0, 2.5, 3]} intensity={0.6} color="#FFE9D6" distance={10} />

      {/* Composite Procedural 3D Luxury Bouquet */}
      <group ref={bouquetRef} position={[0, 0.05, 0]} scale={0.92}>
        {/* Outer blush matte Korean wrap cone */}
        <mesh geometry={outerConeGeo} castShadow receiveShadow>
          <meshStandardMaterial
            color="#F8C8DC"
            roughness={0.72}
            metalness={0.04}
            side={THREE.DoubleSide}
          />
        </mesh>

        {/* Inner pearl-white crisp paper liner */}
        <mesh geometry={innerConeGeo} position={[0, 0.05, 0.02]}>
          <meshStandardMaterial
            color="#FFF9FB"
            roughness={0.62}
            metalness={0.03}
            side={THREE.DoubleSide}
          />
        </mesh>

        {/* Champagne gold architectural edge trim */}
        <mesh geometry={goldTrimGeo} position={[0, 1.32, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <meshStandardMaterial color="#D4AF37" metalness={0.9} roughness={0.2} />
        </mesh>

        {/* Satin waist collar band */}
        <mesh position={[0, -0.38, 0]}>
          <cylinderGeometry args={[0.37, 0.32, 0.24, 24]} />
          <meshPhysicalMaterial
            color="#C2185B"
            roughness={0.26}
            metalness={0.12}
            clearcoat={0.75}
            sheen={0.9}
            sheenColor="#F8C8DC"
          />
        </mesh>

        {/* Sculpted Satin Bow (Center knot + twin loops + twin flowing tails) */}
        <group position={[0, -0.38, 0.34]}>
          <mesh>
            <sphereGeometry args={[0.11, 16, 16]} />
            <meshPhysicalMaterial
              color="#C2185B"
              roughness={0.22}
              metalness={0.15}
              clearcoat={0.8}
            />
          </mesh>
          <mesh geometry={leftBowGeo} castShadow>
            <meshPhysicalMaterial
              color="#C2185B"
              roughness={0.24}
              metalness={0.12}
              clearcoat={0.8}
              sheen={1}
              sheenColor="#F8C8DC"
            />
          </mesh>
          <mesh geometry={rightBowGeo} castShadow>
            <meshPhysicalMaterial
              color="#C2185B"
              roughness={0.24}
              metalness={0.12}
              clearcoat={0.8}
              sheen={1}
              sheenColor="#F8C8DC"
            />
          </mesh>
          <mesh geometry={tailLeftGeo}>
            <meshPhysicalMaterial
              color="#B01451"
              roughness={0.28}
              metalness={0.1}
              clearcoat={0.7}
            />
          </mesh>
          <mesh geometry={tailRightGeo}>
            <meshPhysicalMaterial
              color="#B01451"
              roughness={0.28}
              metalness={0.1}
              clearcoat={0.7}
            />
          </mesh>
          {/* Champagne gold charm hanging from bow knot */}
          <mesh position={[0, -0.18, 0.08]}>
            <octahedronGeometry args={[0.06, 0]} />
            <meshStandardMaterial color="#D4AF37" metalness={0.92} roughness={0.16} />
          </mesh>
        </group>

        {/* Cluster of 7 Procedural 3D Velvet & Satin Roses */}
        <group position={[0, 1.05, 0]}>
          <ProceduralRose
            position={[0, 0.34, 0.14]}
            rotation={[0.22, 0, 0]}
            scale={1.22}
            outerColor="#C2185B"
            innerColor="#8E1042"
            petalGeo={petalGeo}
          />
          <ProceduralRose
            position={[-0.56, 0.2, 0.2]}
            rotation={[0.28, 0.4, 0.32]}
            scale={1.06}
            outerColor="#F8C8DC"
            innerColor="#D88CA0"
            petalGeo={petalGeo}
          />
          <ProceduralRose
            position={[0.58, 0.22, 0.18]}
            rotation={[0.25, -0.4, -0.3]}
            scale={1.08}
            outerColor="#E397AE"
            innerColor="#C2185B"
            petalGeo={petalGeo}
          />
          <ProceduralRose
            position={[-0.36, 0.46, -0.28]}
            rotation={[-0.18, 0.25, 0.18]}
            scale={0.98}
            outerColor="#FFF2F6"
            innerColor="#F8C8DC"
            petalGeo={petalGeo}
          />
          <ProceduralRose
            position={[0.38, 0.48, -0.26]}
            rotation={[-0.15, -0.3, -0.22]}
            scale={1.0}
            outerColor="#D88CA0"
            innerColor="#A8245C"
            petalGeo={petalGeo}
          />
          <ProceduralRose
            position={[-0.22, -0.02, 0.56]}
            rotation={[0.62, 0.2, 0.16]}
            scale={0.88}
            outerColor="#FCE4EC"
            innerColor="#D88CA0"
            petalGeo={petalGeo}
          />
          <ProceduralRose
            position={[0.26, 0.0, 0.54]}
            rotation={[0.58, -0.25, -0.18]}
            scale={0.9}
            outerColor="#D84A7F"
            innerColor="#9E164B"
            petalGeo={petalGeo}
          />

          {/* Soft Sage Eucalyptus Leaves */}
          {[
            { pos: [-0.88, 0.32, -0.12] as [number, number, number], rot: [0.2, 0.3, 0.65] as [number, number, number] },
            { pos: [0.88, 0.35, -0.1] as [number, number, number], rot: [0.15, -0.3, -0.68] as [number, number, number] },
            { pos: [0, 0.62, -0.58] as [number, number, number], rot: [-0.45, 0, 0] as [number, number, number] },
            { pos: [-0.55, 0.52, -0.45] as [number, number, number], rot: [-0.35, 0.4, 0.42] as [number, number, number] },
            { pos: [0.58, 0.55, -0.44] as [number, number, number], rot: [-0.3, -0.4, -0.45] as [number, number, number] },
          ].map((leaf, i) => (
            <mesh key={i} position={leaf.pos} rotation={leaf.rot} scale={[0.32, 0.68, 0.12]}>
              <sphereGeometry args={[0.42, 12, 10]} />
              <meshStandardMaterial color="#6D8B74" roughness={0.68} metalness={0.04} />
            </mesh>
          ))}
        </group>

        {/* Grounding soft contact shadow disc below bouquet */}
        <mesh position={[0, -1.78, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[1.15, 32]} />
          <meshBasicMaterial color="#D88CA0" transparent opacity={0.18} depthWrite={false} />
        </mesh>
      </group>

      {/* Sweeping Floating Satin Ribbons */}
      <group ref={ribbonsRef}>
        <mesh geometry={floatingArc1Geo}>
          <meshPhysicalMaterial
            color="#F8C8DC"
            roughness={0.22}
            metalness={0.15}
            clearcoat={0.9}
            sheen={0.9}
            sheenColor="#FFFFFF"
          />
        </mesh>
        <mesh geometry={floatingArc2Geo}>
          <meshStandardMaterial color="#D4AF37" metalness={0.88} roughness={0.22} />
        </mesh>
      </group>

      {/* Instanced Floating Petals */}
      <instancedMesh ref={petalsInstancedRef} args={[petalGeo, undefined, petalSeeds.length]} frustumCulled={false}>
        <meshPhysicalMaterial
          color="#FFFFFF"
          roughness={0.45}
          metalness={0.04}
          sheen={0.75}
          side={THREE.DoubleSide}
        />
      </instancedMesh>

      {/* Instanced Champagne Gold Sparkles */}
      <instancedMesh ref={sparklesInstancedRef} args={[undefined, undefined, sparkleSeeds.length]} frustumCulled={false}>
        <octahedronGeometry args={[1, 0]} />
        <meshStandardMaterial
          color="#D4AF37"
          emissive="#D4AF37"
          emissiveIntensity={0.45}
          metalness={0.92}
          roughness={0.15}
        />
      </instancedMesh>
    </>
  );
}

function StaticHeroFallback() {
  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#FCE4EC] via-[#FFF9FB] to-[#F8C8DC]/40 p-8">
      <div className="relative text-center">
        <img
          src={BRAND.logo}
          alt="The Bouquet Studio 30 Emblem"
          referrerPolicy="no-referrer"
          className="mx-auto h-52 w-52 rounded-full object-contain shadow-xl ring-1 ring-[#D4AF37]/40"
        />
        <p className="mt-5 font-script text-3xl text-[#C2185B]">Handcrafted Floral Artistry</p>
      </div>
    </div>
  );
}

export function HeroBouquet3D({
  scrollProgressRef,
}: {
  scrollProgressRef: React.MutableRefObject<number>;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const [inView, setInView] = useState(true);
  const [contextLost, setContextLost] = useState(false);

  const caps = useMemo(() => detectWebGLCapabilities(), []);
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        setInView(Boolean(entries[0]?.isIntersecting));
      },
      { threshold: 0.05 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reducedMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    pointerRef.current.x = THREE.MathUtils.clamp(nx, -1, 1);
    pointerRef.current.y = THREE.MathUtils.clamp(ny, -1, 1);
  };

  if (!caps.supported || contextLost) {
    return <StaticHeroFallback />;
  }

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={() => {
        pointerRef.current.x = 0;
        pointerRef.current.y = 0;
      }}
      data-testid="hero-3d-canvas"
      data-webgl-mode={caps.isSoftwareGl ? 'software' : 'gpu'}
      className="relative h-full w-full min-h-[420px] select-none"
    >
      <ErrorBoundary fallback={<StaticHeroFallback />}>
        <Canvas
          shadows={!caps.isSoftwareGl && !caps.isMobile}
          dpr={caps.isSoftwareGl || caps.isMobile ? 1 : [1, 2]}
          frameloop={caps.isSoftwareGl || !inView ? 'demand' : 'always'}
          camera={{ position: [0, 0.35, 5.25], fov: 38, near: 0.1, far: 50 }}
          gl={{
            antialias: !caps.isSoftwareGl,
            alpha: true,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.08,
          }}
          onCreated={({ gl }) => {
            gl.domElement.addEventListener('webglcontextlost', (ev) => {
              ev.preventDefault();
              setContextLost(true);
            });
          }}
        >
          <SoftwareGlPacer active={inView && !reducedMotion} isSoftwareGl={caps.isSoftwareGl} />
          <SculptedBouquet
            pointerRef={pointerRef}
            scrollRef={scrollProgressRef}
            reducedMotion={reducedMotion}
          />
        </Canvas>
      </ErrorBoundary>
    </div>
  );
}
