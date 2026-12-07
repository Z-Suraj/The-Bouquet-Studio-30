import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowRight, Sparkles } from 'lucide-react';
import { detectWebGLCapabilities, prefersReducedMotion } from '../three/webglUtils';
import { computeUnboxingStageState } from '../../utils/unboxingAnimation';
import { GiftUnboxingFallback } from './GiftUnboxingFallback';
import { Magnet } from '../motion/ReactBitsPrimitives';
import { ErrorBoundary } from '../ErrorBoundary';

gsap.registerPlugin(ScrollTrigger);

const GiftUnboxingStage3D = lazy(() =>
  import('../three/GiftUnboxingStage3D').then((m) => ({ default: m.GiftUnboxingStage3D }))
);

const STAGE_STEPS: Array<{ id: 1 | 2 | 3 | 4 | 5; range: string; label: string }> = [
  { id: 1, range: '01', label: 'Sealed Keepsake' },
  { id: 2, range: '02', label: 'Satin Unties' },
  { id: 3, range: '03', label: 'Lid Lifts' },
  { id: 4, range: '04', label: 'Blooms Emerge' },
  { id: 5, range: '05', label: 'Unwrapped' },
];

export function GiftUnboxingSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const scrollProgressRef = useRef<number>(0);
  const editorialPanelRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const stageCueRef = useRef<HTMLDivElement>(null);

  const caps = useMemo(() => detectWebGLCapabilities(), []);
  const [reducedMotion, setReducedMotion] = useState(() => prefersReducedMotion());
  const [shouldLoad3D, setShouldLoad3D] = useState(false);
  const [activeStage, setActiveStage] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [ctaInteractive, setCtaInteractive] = useState(() => prefersReducedMotion() || !caps.supported);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => {
      setReducedMotion(mq.matches);
      if (mq.matches) setCtaInteractive(true);
    };
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const useStaticFallback = reducedMotion || !caps.supported;

  // Lazy-load 3D Canvas only when customer approaches this section
  useEffect(() => {
    if (useStaticFallback) return;
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setShouldLoad3D(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setShouldLoad3D(true);
          observer.disconnect();
        }
      },
      { rootMargin: '450px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [useStaticFallback]);

  // Scrubbed GSAP ScrollTrigger driving the 5-stage 3D unboxing choreography (reversible)
  useEffect(() => {
    if (useStaticFallback || !sectionRef.current) {
      setCtaInteractive(true);
      return;
    }

    const applyProgressToDom = (progress: number) => {
      const state = computeUnboxingStageState(progress);
      scrollProgressRef.current = state.progress;

      if (sectionRef.current) {
        sectionRef.current.dataset.unboxingProgress = state.progress.toFixed(2);
        sectionRef.current.dataset.unboxingStage = String(state.stageIndex);
      }

      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${Math.max(0.03, state.progress)})`;
      }

      // Fade out bottom stage cue gracefully as final editorial composition enters (80-100%)
      if (stageCueRef.current) {
        const cueOpacity = Math.max(0, 1 - state.ctaReveal * 1.4);
        stageCueRef.current.style.opacity = String(cueOpacity);
      }

      // Reveal final heading, supporting copy, and CTAs cleanly at 80-100%
      if (editorialPanelRef.current) {
        const reveal = state.ctaReveal;
        editorialPanelRef.current.style.opacity = String(reveal);
        editorialPanelRef.current.style.transform = `translate3d(0, ${(1 - reveal) * 28}px, 0)`;
      }

      setActiveStage((prev) => (prev !== state.stageIndex ? state.stageIndex : prev));
      setCtaInteractive((prev) => {
        const next = state.ctaReveal > 0.12;
        return prev !== next ? next : prev;
      });
    };

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: sectionRef.current,
        start: 'top top',
        end: 'bottom bottom',
        scrub: 0.12,
        onUpdate: (self) => applyProgressToDom(self.progress),
      });
    }, sectionRef);

    const onResize = () => ScrollTrigger.refresh();
    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('load', onResize, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && document.body) {
      ro = new ResizeObserver(() => ScrollTrigger.refresh());
      ro.observe(document.body);
    }

    applyProgressToDom(0);
    const refreshId = window.setTimeout(() => {
      ScrollTrigger.refresh();
    }, 120);

    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('load', onResize);
      ro?.disconnect();
      window.clearTimeout(refreshId);
      ctx.revert();
    };
  }, [useStaticFallback]);

  if (useStaticFallback) {
    return (
      <section
        id="signature-unboxing"
        data-testid="gift-unboxing-section"
        data-unboxing-stage="5"
        data-unboxing-progress="1.00"
        aria-label="Signature Gift Unboxing Experience"
        className="relative overflow-hidden border-t border-[#D88CA0]/25 bg-gradient-to-b from-[#FFF4F8] via-[#FFF9FB] to-[#FFF4F8] py-20 lg:py-28"
      >
        <div className="mx-auto grid max-w-[1380px] grid-cols-1 items-center gap-12 px-5 sm:px-8 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <GiftUnboxingFallback />
          </div>
          <div className="lg:col-span-6 lg:pl-6">
            <EditorialCopyBlock interactive />
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      ref={sectionRef}
      id="signature-unboxing"
      data-testid="gift-unboxing-section"
      data-unboxing-stage={String(activeStage)}
      data-unboxing-progress="0.00"
      aria-label="Signature Interactive 3D Gift Unboxing"
      className="relative min-h-[210vh] border-t border-[#D88CA0]/25 bg-gradient-to-b from-[#FFF4F8] via-[#FFF9FB] to-[#FFF4F8]"
    >
      {/* Sticky Full-Viewport 3D Showcase Stage (Non-trapping smooth scroll pass-through) */}
      <div className="sticky top-0 flex h-[100svh] w-full flex-col justify-between overflow-hidden">
        {/* Sunlit Pearl-Blush Studio Radial Ambient Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_44%_50%,rgba(248,200,220,0.42)_0%,rgba(255,249,251,0.1)_48%,transparent_76%)]"
        />

        {/* Top Quiet Chapter Eyebrow & 5-Phase Choreography Indicator (clear below fixed Navbar) */}
        <div className="relative z-20 mx-auto flex w-full max-w-[1380px] items-center justify-between gap-4 px-5 pt-[110px] sm:px-8 sm:pt-[122px]">
          <div className="flex items-center gap-3 text-[11px] font-medium tracking-[0.22em] text-[#C2185B] uppercase">
            <span className="h-px w-8 bg-[#D4AF37]" aria-hidden="true" />
            <span>The Magic of Thoughtful Gifting</span>
          </div>

          <div className="hidden items-center gap-4 text-[11px] tracking-wide text-[#512D3B]/65 md:flex">
            {STAGE_STEPS.map((step) => (
              <span
                key={step.id}
                className={`transition-colors duration-300 ${
                  activeStage === step.id
                    ? 'font-semibold text-[#C2185B]'
                    : activeStage > step.id
                      ? 'text-[#512D3B]/80'
                      : 'text-[#512D3B]/40'
                }`}
              >
                {step.range} · {step.label}
              </span>
            ))}
          </div>
        </div>

        {/* Central 3D Canvas Viewport + Right Editorial Overlay Zone */}
        <div className="relative z-10 flex-1">
          {/* Interactive 3D Gift Box Scene (Lazy-Loaded) */}
          <div className="absolute inset-x-0 top-0 h-[50%] w-full lg:inset-0 lg:h-full">
            {shouldLoad3D ? (
              <ErrorBoundary fallback={<GiftUnboxingFallback className="h-full w-full p-6" />}>
                <Suspense fallback={<GiftUnboxingFallback className="h-full w-full p-6" />}>
                  <GiftUnboxingStage3D scrollProgressRef={scrollProgressRef} />
                </Suspense>
              </ErrorBoundary>
            ) : (
              <GiftUnboxingFallback className="h-full w-full p-6" />
            )}
          </div>

          {/* 80–100% Editorial Reveal Column (Never overlaps 3D particles or gift box) */}
          <div className="pointer-events-none relative z-20 mx-auto flex h-full max-w-[1380px] items-end px-4 pb-6 sm:px-8 sm:pb-10 lg:items-center lg:justify-end lg:pb-0">
            <div
              ref={editorialPanelRef}
              data-testid="unboxing-editorial-card"
              style={{ opacity: 0, transform: 'translate3d(0, 28px, 0)' }}
              className={`w-full rounded-[1.75rem] border border-[#D88CA0]/35 bg-[#FFF9FB] p-5 shadow-[0_24px_60px_rgba(81,45,59,0.14)] will-change-[opacity,transform] sm:p-8 lg:max-w-lg lg:p-10 ${
                ctaInteractive ? 'pointer-events-auto' : 'pointer-events-none'
              }`}
            >
              <EditorialCopyBlock interactive={ctaInteractive} />
            </div>
          </div>
        </div>

        {/* Bottom Quiet Progress Hairline & Scroll Cue (0–79%, fades at 80–100%) */}
        <div
          ref={stageCueRef}
          className="relative z-20 mx-auto flex w-full max-w-[1380px] items-center justify-between gap-6 px-5 pb-6 transition-opacity duration-200 sm:px-8"
        >
          <span className="text-[11px] font-medium tracking-[0.18em] text-[#512D3B]/65 uppercase">
            {STAGE_STEPS.find((s) => s.id === activeStage)?.range} ·{' '}
            {STAGE_STEPS.find((s) => s.id === activeStage)?.label}
          </span>

          <div className="relative h-px flex-1 max-w-xs overflow-hidden bg-[#D88CA0]/30">
            <div
              ref={progressBarRef}
              style={{ transform: 'scaleX(0.03)', transformOrigin: 'left center' }}
              className="h-full w-full bg-gradient-to-r from-[#C2185B] to-[#D4AF37] will-change-transform"
            />
          </div>

          <span className="hidden text-[11px] tracking-wide text-[#512D3B]/60 sm:inline">
            Scroll gently to unwrap · Move cursor to inspect
          </span>
        </div>
      </div>
    </section>
  );
}

function EditorialCopyBlock({ interactive }: { interactive: boolean }) {
  return (
    <div>
      <div className="flex items-center gap-3 text-[11px] font-medium tracking-[0.24em] text-[#C2185B] uppercase">
        <span>The Magic of Thoughtful Gifting</span>
        <span className="h-px w-8 bg-[#D4AF37]" aria-hidden="true" />
      </div>

      <h2 className="mt-3 font-editorial text-4xl font-semibold leading-[1.04] tracking-tight text-[#512D3B] [text-wrap:balance] sm:text-5xl">
        Unwrap a Little Happiness.
      </h2>

      <p className="mt-4 max-w-md text-sm leading-relaxed text-[#512D3B]/82 sm:text-base">
        Every gift begins with a thought. Make yours unforgettable.
      </p>

      <div className="mt-7 flex flex-wrap items-center gap-3.5">
        <Magnet strength={0.18}>
          <Link
            to="/custom-bouquet"
            tabIndex={interactive ? 0 : -1}
            className="inline-flex items-center gap-2.5 whitespace-nowrap rounded-full bg-[#C2185B] px-7 py-3.5 text-xs font-medium tracking-wide text-[#FFF9FB] shadow-[0_14px_32px_rgba(194,24,91,0.28)] transition-colors duration-200 hover:bg-[#512D3B] sm:text-sm"
          >
            <Sparkles className="h-4 w-4 text-[#F8C8DC]" />
            <span>Create Your Own Bouquet</span>
          </Link>
        </Magnet>

        <Magnet strength={0.14}>
          <Link
            to="/shop"
            tabIndex={interactive ? 0 : -1}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-[#512D3B]/35 bg-[#FFF9FB] px-6 py-3.5 text-xs font-medium tracking-wide text-[#512D3B] transition-colors duration-200 hover:border-[#C2185B] hover:text-[#C2185B] sm:text-sm"
          >
            <span>Explore Our Collection</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Magnet>
      </div>
    </div>
  );
}
