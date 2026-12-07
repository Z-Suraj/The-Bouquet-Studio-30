import React, { useEffect, useRef, useState } from 'react';
import { motion, useInView, useMotionValue, useSpring } from 'motion/react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Pause, Play } from 'lucide-react';
import { prefersReducedMotion } from '../three/webglUtils';
import {
  DEFAULT_MARQUEE_SPEED_PX_PER_SEC,
  calculateMarqueeDuration,
  formatMarqueeDurationCss,
  resolveMarqueeSpeed,
} from '../../utils/marquee';

/**
 * React Bits-inspired kinetic motion primitives (inspired by reactbits.dev, MIT + Commons Clause)
 * Tailored specifically for The Bouquet Studio 30 — The Blooming Wonderland aesthetic.
 * Compositor-only transforms & opacity, prefers-reduced-motion aware, zero heavy third-party deps.
 */

/* -------------------------------------------------------------------------- */
/* 1. SplitText — Masked editorial typography reveal (word / line stagger)    */
/* -------------------------------------------------------------------------- */
interface SplitTextProps {
  text: string;
  className?: string;
  as?: 'h1' | 'h2' | 'h3' | 'p' | 'span';
  delay?: number;
  stagger?: number;
  inView?: boolean;
}

export function SplitText({
  text,
  className = '',
  as: Tag = 'h1',
  delay = 0.08,
  stagger = 0.065,
  inView = false,
}: SplitTextProps) {
  const reduced = prefersReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const isVisibleInView = useInView(containerRef, { once: true, amount: 0.05 });
  const shouldReveal = !inView || isVisibleInView;
  const words = text.split(' ');

  if (reduced) {
    return <Tag className={className}>{text}</Tag>;
  }

  return (
    <div ref={containerRef}>
      <Tag className={className} aria-label={text}>
        {words.map((word, idx) => (
          <span
            key={`${word}-${idx}`}
            className="inline-block overflow-hidden align-bottom pb-[0.08em] -mb-[0.08em]"
          >
            <motion.span
              className="inline-block will-change-transform"
              initial={{ y: '95%', opacity: 0, rotateZ: 1.2 }}
              animate={
                shouldReveal
                  ? { y: '0%', opacity: 1, rotateZ: 0 }
                  : { y: '95%', opacity: 0, rotateZ: 1.2 }
              }
              transition={{
                duration: 0.78,
                delay: delay + idx * stagger,
                ease: [0.16, 1, 0.3, 1],
              }}
            >
              {word}
            </motion.span>
            {idx < words.length - 1 ? '\u00A0' : ''}
          </span>
        ))}
      </Tag>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. BlurText — Dreamy soft-focus-to-crisp editorial copy entrance           */
/* -------------------------------------------------------------------------- */
interface BlurTextProps {
  text: string;
  className?: string;
  delay?: number;
  inView?: boolean;
}

export function BlurText({ text, className = '', delay = 0.32, inView = false }: BlurTextProps) {
  const reduced = prefersReducedMotion();
  const containerRef = useRef<HTMLParagraphElement>(null);
  const isVisibleInView = useInView(containerRef, { once: true, amount: 0.05 });
  const shouldReveal = !inView || isVisibleInView;
  const words = text.split(' ');

  if (reduced) {
    return <p className={className}>{text}</p>;
  }

  return (
    <p ref={containerRef} className={className} aria-label={text}>
      {words.map((word, idx) => (
        <motion.span
          key={`${word}-${idx}`}
          className="inline-block will-change-[transform,opacity,filter]"
          initial={{ opacity: 0, y: 10, filter: 'blur(6px)' }}
          animate={
            shouldReveal
              ? { opacity: 1, y: 0, filter: 'blur(0px)' }
              : { opacity: 0, y: 10, filter: 'blur(6px)' }
          }
          transition={{
            duration: 0.68,
            delay: delay + idx * 0.04,
            ease: [0.16, 1, 0.3, 1],
          }}
        >
          {word}
          {idx < words.length - 1 ? '\u00A0' : ''}
        </motion.span>
      ))}
    </p>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Magnet — Physics-damped magnetic attraction for luxury CTA controls     */
/* -------------------------------------------------------------------------- */
interface MagnetProps {
  children: React.ReactNode;
  strength?: number;
  className?: string;
}

export function Magnet({ children, strength = 0.24, className = '' }: MagnetProps) {
  const ref = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const springX = useSpring(x, { stiffness: 260, damping: 20, mass: 0.5 });
  const springY = useSpring(y, { stiffness: 260, damping: 20, mass: 0.5 });
  const [disabled, setDisabled] = useState(false);

  useEffect(() => {
    if (
      prefersReducedMotion() ||
      (typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches)
    ) {
      setDisabled(true);
    }
  }, []);

  if (disabled) {
    return <div className={`inline-block ${className}`}>{children}</div>;
  }

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    x.set(dx * strength);
    y.set(dy * strength);
  };

  const handleMouseLeave = () => {
    x.set(0);
    y.set(0);
  };

  return (
    <motion.div
      ref={ref}
      style={{ x: springX, y: springY }}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`inline-block will-change-transform ${className}`}
    >
      {children}
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. TiltedCard — Sculptural 3D perspective card with champagne sheen glare  */
/* -------------------------------------------------------------------------- */
interface TiltedCardProps {
  children: React.ReactNode;
  className?: string;
  maxTilt?: number;
  glare?: boolean;
}

export function TiltedCard({
  children,
  className = '',
  maxTilt = 7,
  glare = true,
}: TiltedCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [transform, setTransform] = useState('perspective(1000px) rotateX(0deg) rotateY(0deg)');
  const [glarePos, setGlarePos] = useState({ x: 50, y: 50, opacity: 0 });
  const reduced = prefersReducedMotion();

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (reduced || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rx = (0.5 - py) * maxTilt * 2;
    const ry = (px - 0.5) * maxTilt * 2;
    setTransform(`perspective(1000px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`);
    if (glare) {
      setGlarePos({ x: px * 100, y: py * 100, opacity: 0.22 });
    }
  };

  const handleMouseLeave = () => {
    setTransform('perspective(1000px) rotateX(0deg) rotateY(0deg)');
    setGlarePos((prev) => ({ ...prev, opacity: 0 }));
  };

  return (
    <div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{
        transform,
        transition: 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1)',
      }}
      className={`relative will-change-transform ${className}`}
    >
      {children}
      {glare && !reduced && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-300"
          style={{
            opacity: glarePos.opacity,
            background: `radial-gradient(circle 280px at ${glarePos.x}% ${glarePos.y}%, rgba(255, 249, 251, 0.72), rgba(212, 175, 55, 0.14) 45%, transparent 72%)`,
          }}
        />
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. MaskReveal — Cinematic clip-path + inner zoom reveal on scroll          */
/* -------------------------------------------------------------------------- */
interface MaskRevealProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}

export function MaskReveal({ children, className = '', delay = 0 }: MaskRevealProps) {
  const reduced = prefersReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const isVisible = useInView(containerRef, { once: true, amount: 0.05 });

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div ref={containerRef} className={className}>
      <motion.div
        initial={{ clipPath: 'inset(6% 0% 6% 0% round 24px)', opacity: 0.72, scale: 0.985 }}
        animate={
          isVisible
            ? { clipPath: 'inset(0% 0% 0% 0% round 24px)', opacity: 1, scale: 1 }
            : { clipPath: 'inset(6% 0% 6% 0% round 24px)', opacity: 0.72, scale: 0.985 }
        }
        transition={{ duration: 0.85, delay, ease: [0.16, 1, 0.3, 1] }}
        className="will-change-[clip-path,transform,opacity]"
      >
        {children}
      </motion.div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. ScrollVelocityRibbon — Calm linear luxury silk editorial marquee        */
/* -------------------------------------------------------------------------- */
interface ScrollVelocityRibbonProps {
  items: string[];
  speedPxPerSec?: number;
  className?: string;
}

export function ScrollVelocityRibbon({
  items,
  speedPxPerSec = DEFAULT_MARQUEE_SPEED_PX_PER_SEC,
  className = '',
}: ScrollVelocityRibbonProps) {
  const [reduced, setReduced] = useState(() => prefersReducedMotion());
  const [isHovered, setIsHovered] = useState(false);
  const [isUserPaused, setIsUserPaused] = useState(false);
  const [unitWidthPx, setUnitWidthPx] = useState(0);

  const unitRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Measure actual rendered single-set width (including webfont metrics) for exact linear duration
  useEffect(() => {
    const el = unitRef.current;
    if (!el) return;

    const measure = () => {
      const measured = el.getBoundingClientRect().width;
      if (measured > 0) {
        setUnitWidthPx(measured);
      }
    };

    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (ro) ro.observe(el);

    let cancelled = false;
    if (typeof document !== 'undefined' && 'fonts' in document && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!cancelled) measure();
      });
    }

    return () => {
      cancelled = true;
      ro?.disconnect();
    };
  }, [items]);

  const effectiveSpeed = resolveMarqueeSpeed(speedPxPerSec);
  const isPaused = reduced || isHovered || isUserPaused;
  const durationSeconds = calculateMarqueeDuration(unitWidthPx, effectiveSpeed);
  const durationCss = formatMarqueeDurationCss(unitWidthPx, effectiveSpeed);

  if (reduced) {
    return (
      <div
        role="region"
        aria-label="The Bouquet Studio 30 Highlights"
        data-testid="hero-marquee"
        className={`relative z-20 border-y border-[#D88CA0]/25 bg-[#FFF4F8] px-5 py-4 ${className}`}
      >
        <div className="mx-auto flex max-w-[1380px] flex-wrap items-center justify-center gap-x-8 gap-y-2">
          {items.map((label, idx) => (
            <span key={idx} className="flex items-center gap-8">
              <span className="font-editorial text-lg font-medium tracking-[0.14em] text-[#512D3B]/85 uppercase sm:text-xl">
                {label}
              </span>
              {idx < items.length - 1 && (
                <span className="h-1.5 w-1.5 rotate-45 bg-[#D4AF37]" aria-hidden="true" />
              )}
            </span>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      role="region"
      aria-label="The Bouquet Studio 30 Highlights"
      data-testid="hero-marquee"
      data-paused={isPaused ? 'true' : 'false'}
      data-speed-px-per-sec={effectiveSpeed}
      data-duration-seconds={durationSeconds.toFixed(2)}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`relative z-20 overflow-hidden border-y border-[#D88CA0]/25 bg-[#FFF4F8] py-4 select-none ${className}`}
    >
      <div
        data-testid="hero-marquee-track"
        className={`flex w-max items-center whitespace-nowrap ${durationCss ? 'tbs-marquee-track' : ''}`}
        style={
          durationCss
            ? {
                animationDuration: durationCss,
                animationPlayState: isPaused ? 'paused' : 'running',
              }
            : undefined
        }
      >
        {/* Primary measured unit */}
        <div ref={unitRef} className="flex shrink-0 items-center gap-10 pr-10">
          {items.map((label, idx) => (
            <span key={`primary-${idx}`} className="flex items-center gap-10">
              <span className="font-editorial text-lg font-medium tracking-[0.14em] text-[#512D3B]/85 uppercase sm:text-xl">
                {label}
              </span>
              <span className="h-1.5 w-1.5 rotate-45 bg-[#D4AF37]" aria-hidden="true" />
            </span>
          ))}
        </div>

        {/* Exact duplicate unit so -50% translate3d loops seamlessly without jumps */}
        <div aria-hidden="true" className="flex shrink-0 items-center gap-10 pr-10">
          {items.map((label, idx) => (
            <span key={`dup-${idx}`} className="flex items-center gap-10">
              <span className="font-editorial text-lg font-medium tracking-[0.14em] text-[#512D3B]/85 uppercase sm:text-xl">
                {label}
              </span>
              <span className="h-1.5 w-1.5 rotate-45 bg-[#D4AF37]" aria-hidden="true" />
            </span>
          ))}
        </div>
      </div>

      {/* Soft edge fade + accessible Pause/Resume toggle layered above decorative ribbons */}
      <div className="pointer-events-none absolute inset-y-0 right-0 z-30 flex items-center bg-gradient-to-l from-[#FFF4F8] via-[#FFF4F8]/95 to-transparent pl-10 pr-3 sm:pr-5">
        <button
          type="button"
          onClick={() => setIsUserPaused((prev) => !prev)}
          aria-pressed={isUserPaused}
          aria-label={isUserPaused ? 'Resume scrolling highlights' : 'Pause scrolling highlights'}
          className="pointer-events-auto inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#D88CA0]/45 bg-[#FFF9FB] text-[#512D3B] shadow-sm transition-colors hover:border-[#C2185B] hover:text-[#C2185B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C2185B]"
        >
          {isUserPaused ? <Play className="h-3.5 w-3.5 fill-current" /> : <Pause className="h-3.5 w-3.5" />}
        </button>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 7. FlowingMenu — Awwwards-style hover-reveal occasion gallery rows         */
/* -------------------------------------------------------------------------- */
export interface FlowingMenuItem {
  id: string;
  chapterNote: string;
  title: string;
  subtitle: string;
  to: string;
  image: string;
}

export function FlowingMenu({ items }: { items: FlowingMenuItem[] }) {
  const [activeId, setActiveId] = useState<string | null>(null);

  return (
    <div className="divide-y divide-[#D88CA0]/30 border-y border-[#D88CA0]/30">
      {items.map((item, idx) => {
        const isActive = activeId === item.id;
        return (
          <Link
            key={item.id}
            to={item.to}
            onMouseEnter={() => setActiveId(item.id)}
            onMouseLeave={() => setActiveId(null)}
            onFocus={() => setActiveId(item.id)}
            onBlur={() => setActiveId(null)}
            className="group relative block overflow-hidden py-7 transition-colors duration-300 sm:py-9"
          >
            {/* Hover Silk Curtain Background */}
            <motion.div
              aria-hidden="true"
              initial={false}
              animate={{
                y: isActive ? '0%' : '100%',
                opacity: isActive ? 1 : 0,
              }}
              transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#512D3B] via-[#662642] to-[#512D3B]"
            />

            <div className="relative z-10 grid grid-cols-1 items-center gap-5 px-3 sm:px-6 lg:grid-cols-12">
              {/* Editorial Index + Kicker */}
              <div className="flex items-center gap-4 lg:col-span-3">
                <span
                  className={`font-editorial text-2xl italic transition-colors duration-300 ${
                    isActive ? 'text-[#D4AF37]' : 'text-[#D88CA0]'
                  }`}
                >
                  0{idx + 1}
                </span>
                <span
                  className={`text-[11px] font-medium tracking-[0.2em] uppercase transition-colors duration-300 ${
                    isActive ? 'text-[#F8C8DC]' : 'text-[#C2185B]'
                  }`}
                >
                  {item.chapterNote}
                </span>
              </div>

              {/* Monumental Serif Title */}
              <div className="lg:col-span-5">
                <h3
                  className={`font-editorial text-3xl font-semibold tracking-tight transition-all duration-300 sm:text-4xl ${
                    isActive ? 'translate-x-2 text-[#FFF9FB]' : 'text-[#512D3B]'
                  }`}
                >
                  {item.title}
                </h3>
                <p
                  className={`mt-1.5 max-w-md text-xs leading-relaxed transition-colors duration-300 sm:text-sm ${
                    isActive ? 'text-[#FCE4EC]/85' : 'text-[#512D3B]/68'
                  }`}
                >
                  {item.subtitle}
                </p>
              </div>

              {/* Studio Photo Preview Window + Arrow */}
              <div className="flex items-center justify-between gap-4 lg:col-span-4 lg:justify-end">
                <div className="h-20 w-32 overflow-hidden rounded-full border border-[#D4AF37]/45 bg-[#FCE4EC] shadow-md transition-transform duration-500 group-hover:scale-105 sm:h-24 sm:w-44">
                  <img
                    src={item.image}
                    alt={item.title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-110"
                  />
                </div>
                <span
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full border transition-all duration-300 ${
                    isActive
                      ? 'border-[#D4AF37] bg-[#FFF9FB] text-[#512D3B] rotate-45'
                      : 'border-[#D88CA0]/45 text-[#512D3B]'
                  }`}
                >
                  <ArrowUpRight className="h-5 w-5" />
                </span>
              </div>
            </div>
          </Link>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 8. CurvedStamp — Luxury circular SVG stamp accent                          */
/* -------------------------------------------------------------------------- */
export function CurvedStamp({
  text = 'THE BOUQUET STUDIO 30 · HANDCRAFTED IN INDIA · ',
  className = 'h-28 w-28',
}: {
  text?: string;
  className?: string;
}) {
  return (
    <div className={`relative select-none ${className}`} aria-hidden="true">
      <svg viewBox="0 0 120 120" className="h-full w-full animate-[spin_22s_linear_infinite]">
        <defs>
          <path
            id="tbs30-curved-circle"
            d="M 60, 60 m -44, 0 a 44,44 0 1,1 88,0 a 44,44 0 1,1 -88,0"
          />
        </defs>
        <text
          fill="#512D3B"
          fontSize="7.4"
          fontWeight="600"
          letterSpacing="2.2"
          className="uppercase"
        >
          <textPath href="#tbs30-curved-circle" startOffset="0%">
            {text}
          </textPath>
        </text>
      </svg>
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <span className="font-script text-xl text-[#C2185B]">30</span>
      </div>
    </div>
  );
}
