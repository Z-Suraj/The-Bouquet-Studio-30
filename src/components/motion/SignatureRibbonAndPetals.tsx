import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { prefersReducedMotion } from '../three/webglUtils';

gsap.registerPlugin(ScrollTrigger);

export const CINEMATIC_ASSETS = {
  heroVideo: '/assets/cinematic/hero-wonderland-v2.mp4',
  heroPoster: '/assets/cinematic/hero-poster-v2.webp',
  chocolateVideo: '/assets/cinematic/chocolate-dreams.mp4',
  chocolatePoster: '/assets/cinematic/chocolate-dreams-poster.webp',
  gardenVideo: '/assets/cinematic/forever-garden.mp4',
  gardenPoster: '/assets/cinematic/forever-garden-poster.webp',
  memoriesVideo: '/assets/cinematic/memories-in-motion.mp4',
  memoriesPoster: '/assets/cinematic/memories-in-motion-poster.webp',
  founderPortrait: '/assets/aistudio/founder-anushka.webp',
  satinRibbon: '/assets/cinematic/satin-ribbon.webp',
  rosePetalsSheet: '/assets/cinematic/rose-petals.webp',
  petals: [
    '/assets/cinematic/petal-1.webp',
    '/assets/cinematic/petal-2.webp',
    '/assets/cinematic/petal-3.webp',
    '/assets/cinematic/petal-4.webp',
    '/assets/cinematic/petal-5.webp',
    '/assets/cinematic/petal-6.webp',
  ],
  giftBox: '/assets/cinematic/gift-box.webp',
  chocolateBg: '/assets/cinematic/chocolate-background.webp',
  floralGardenBg: '/assets/cinematic/floral-garden.webp',
  memoriesBg: '/assets/cinematic/memories-background.webp',
} as const;

interface PetalPlacement {
  src: string;
  top: string;
  left?: string;
  right?: string;
  size: string;
  depth: 'far' | 'mid' | 'near';
  rotate: number;
  speedY: number;
}

const GARDEN_PETALS: PetalPlacement[] = [
  { src: CINEMATIC_ASSETS.petals[0], top: '6%', left: '4%', size: 'w-14 sm:w-20', depth: 'near', rotate: -18, speedY: -95 },
  { src: CINEMATIC_ASSETS.petals[1], top: '18%', right: '5%', size: 'w-16 sm:w-24', depth: 'mid', rotate: 24, speedY: -65 },
  { src: CINEMATIC_ASSETS.petals[2], top: '42%', left: '2%', size: 'w-12 sm:w-16', depth: 'far', rotate: 42, speedY: -40 },
  { src: CINEMATIC_ASSETS.petals[3], top: '66%', right: '3%', size: 'w-14 sm:w-20', depth: 'near', rotate: -34, speedY: -110 },
  { src: CINEMATIC_ASSETS.petals[4], top: '82%', left: '9%', size: 'w-12 sm:w-16', depth: 'mid', rotate: 16, speedY: -70 },
];

const HERO_PETALS: PetalPlacement[] = [
  { src: CINEMATIC_ASSETS.petals[0], top: '14%', right: '7%', size: 'w-14 sm:w-20', depth: 'near', rotate: -22, speedY: -80 },
  { src: CINEMATIC_ASSETS.petals[2], top: '74%', right: '14%', size: 'w-12 sm:w-16', depth: 'mid', rotate: 31, speedY: -55 },
  { src: CINEMATIC_ASSETS.petals[4], top: '80%', left: '44%', size: 'w-10 sm:w-14', depth: 'far', rotate: -14, speedY: -35 },
];

const FOUNDER_PETALS: PetalPlacement[] = [
  { src: CINEMATIC_ASSETS.petals[1], top: '10%', left: '3%', size: 'w-12 sm:w-16', depth: 'mid', rotate: -16, speedY: -55 },
  { src: CINEMATIC_ASSETS.petals[3], top: '5%', right: '3%', size: 'w-12 sm:w-16', depth: 'near', rotate: 22, speedY: -55 },
  { src: CINEMATIC_ASSETS.petals[5], top: '72%', left: '5%', size: 'w-10 sm:w-14', depth: 'far', rotate: 28, speedY: -40 },
  { src: CINEMATIC_ASSETS.petals[0], top: '78%', right: '6%', size: 'w-12 sm:w-16', depth: 'mid', rotate: -26, speedY: -60 },
];

/**
 * Multi-depth parallax rose petal overlay using the uploaded transparent rose-petals asset.
 * Keeps pointer-events disabled and stays strictly along scenic margins.
 */
export function ParallaxPetalLayer({
  variant = 'garden',
}: {
  variant?: 'hero' | 'garden' | 'founder';
}) {
  const layerRef = useRef<HTMLDivElement>(null);
  const items =
    variant === 'hero' ? HERO_PETALS : variant === 'founder' ? FOUNDER_PETALS : GARDEN_PETALS;

  useEffect(() => {
    if (prefersReducedMotion() || !layerRef.current) return;
    const isMobile = window.innerWidth < 768;
    const ctx = gsap.context(() => {
      const nodes = gsap.utils.toArray<HTMLElement>('.parallax-petal-node');
      nodes.forEach((node, idx) => {
        const cfg = items[idx];
        if (!cfg) return;

        // Gentle organic floating sway
        gsap.to(node, {
          x: idx % 2 === 0 ? 12 : -12,
          rotation: cfg.rotate + (idx % 2 === 0 ? 14 : -14),
          duration: 4.5 + idx * 0.7,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
        });

        // Scroll-coupled depth parallax
        if (!isMobile) {
          gsap.to(node, {
            y: cfg.speedY,
            ease: 'none',
            scrollTrigger: {
              trigger: layerRef.current,
              start: 'top bottom',
              end: 'bottom top',
              scrub: 0.75,
            },
          });
        }
      });
    }, layerRef);

    return () => ctx.revert();
  }, [items]);

  return (
    <div
      ref={layerRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {items.map((petal, idx) => (
        <img
          key={`${variant}-${idx}`}
          src={petal.src}
          alt=""
          loading={variant === 'hero' ? 'eager' : 'lazy'}
          referrerPolicy="no-referrer"
          style={{
            top: petal.top,
            left: petal.left,
            right: petal.right,
            transform: `rotate(${petal.rotate}deg)`,
          }}
          className={`parallax-petal-node absolute select-none object-contain will-change-transform ${petal.size} ${
            petal.depth === 'far'
              ? 'opacity-55 blur-[1.2px]'
              : petal.depth === 'mid'
              ? 'opacity-80'
              : 'opacity-95 drop-shadow-[0_12px_20px_rgba(81,45,59,0.16)]'
          } ${idx > 2 ? 'hidden sm:block' : ''}`}
        />
      ))}
    </div>
  );
}

/**
 * Signature Flowing Pink Satin Ribbon connecting homepage chapters with GSAP ScrollTrigger.
 * Uses the real uploaded transparent satin-ribbon asset styled with silk motion and depth layering.
 */
export function ChapterRibbonBridge({
  side = 'right',
  flip = false,
  className = '',
}: {
  side?: 'left' | 'right';
  flip?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (prefersReducedMotion() || !ref.current || !imgRef.current) return;
    const isMobile = window.innerWidth < 768;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        imgRef.current,
        {
          y: isMobile ? 16 : 45,
          x: side === 'right' ? 28 : -28,
          rotation: flip ? -16 : 12,
          scale: 0.94,
        },
        {
          y: isMobile ? -16 : -55,
          x: side === 'right' ? -18 : 18,
          rotation: flip ? 8 : -10,
          scale: 1.04,
          ease: 'none',
          scrollTrigger: {
            trigger: ref.current,
            start: 'top bottom',
            end: 'bottom top',
            scrub: 0.9,
          },
        }
      );
    }, ref);
    return () => ctx.revert();
  }, [side, flip]);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={`pointer-events-none absolute z-10 overflow-visible select-none ${
        side === 'right' ? '-right-12 sm:-right-6' : '-left-12 sm:-left-6'
      } ${className}`}
    >
      <img
        ref={imgRef}
        src={CINEMATIC_ASSETS.satinRibbon}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        className={`w-44 opacity-80 drop-shadow-[0_18px_32px_rgba(81,45,59,0.16)] will-change-transform sm:w-64 lg:w-80 ${
          flip ? '-scale-x-100' : ''
        }`}
      />
    </div>
  );
}
