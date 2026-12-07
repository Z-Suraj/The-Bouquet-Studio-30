import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { motion } from 'motion/react';
import { ArrowUpRight, Instagram } from 'lucide-react';
import { BRAND } from '../../data/catalog';
import { useStore } from '../../context/StoreContext';
import { prefersReducedMotion } from '../three/webglUtils';
import { Magnet, TiltedCard } from '../motion/ReactBitsPrimitives';
import {
  ChapterRibbonBridge,
  CINEMATIC_ASSETS,
  ParallaxPetalLayer,
} from '../motion/SignatureRibbonAndPetals';

gsap.registerPlugin(ScrollTrigger);

const FOUNDER_STORY_LINES = [
  'Behind every beautiful bouquet is a creative soul who believes that even the smallest gifts can carry the biggest emotions.',
  'Anushka, fondly known as Gulu, brings imagination, creativity and a personal touch to the world of gifting.',
  'Through The Bouquet Studio 30, she turns simple moments into meaningful memories, celebrating the beauty of thoughtful gestures and handcrafted creations.',
  'Because sometimes, a little gift can say everything that words cannot.',
] as const;

const GOLDEN_PARTICLES = [
  { top: '12%', left: '7%', delay: '0s', size: 'h-1.5 w-1.5' },
  { top: '24%', left: '46%', delay: '1.3s', size: 'h-1 w-1' },
  { top: '18%', right: '11%', delay: '0.7s', size: 'h-1.5 w-1.5' },
  { top: '58%', left: '4%', delay: '2.1s', size: 'h-1 w-1' },
  { top: '68%', right: '14%', delay: '1.5s', size: 'h-1.5 w-1.5' },
  { top: '84%', left: '49%', delay: '2.6s', size: 'h-1 w-1' },
] as const;

export function FounderSpotlightSection() {
  const { settings } = useStore();
  const sectionRef = useRef<HTMLElement>(null);
  const portraitMaskRef = useRef<HTMLDivElement>(null);
  const portraitImgRef = useRef<HTMLImageElement>(null);
  const editorialRef = useRef<HTMLDivElement>(null);

  const storyLines = settings.founderDescription?.trim()
    ? settings.founderDescription
        .split(/\n+/)
        .map((line) => line.trim())
        .filter(Boolean)
    : [...FOUNDER_STORY_LINES];

  const [reducedMotion, setReducedMotion] = useState(() => prefersReducedMotion());
  const [imageError, setImageError] = useState(false);
  const [isEditorialInView, setIsEditorialInView] = useState(() => prefersReducedMotion());

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => {
      setReducedMotion(mq.matches);
      if (mq.matches) setIsEditorialInView(true);
    };
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Scroll-controlled vintage arch portrait mask reveal, gentle parallax, and Lenis-synced editorial trigger
  useEffect(() => {
    if (reducedMotion || !sectionRef.current || !portraitMaskRef.current) {
      setIsEditorialInView(true);
      return;
    }
    const isMobile = window.innerWidth < 768;

    const ctx = gsap.context(() => {
      if (editorialRef.current) {
        const rect = editorialRef.current.getBoundingClientRect();
        if (rect.top < window.innerHeight * 0.95) {
          setIsEditorialInView(true);
        }
        ScrollTrigger.create({
          trigger: editorialRef.current,
          start: 'top 92%',
          once: true,
          onEnter: () => setIsEditorialInView(true),
          onEnterBack: () => setIsEditorialInView(true),
        });
      }

      gsap.fromTo(
        portraitMaskRef.current,
        {
          clipPath: 'inset(10% 0% 0% 0% round 999px 999px 28px 28px)',
          opacity: 0.72,
          y: 18,
        },
        {
          clipPath: 'inset(0% 0% 0% 0% round 999px 999px 28px 28px)',
          opacity: 1,
          y: 0,
          duration: 1.15,
          ease: 'power2.out',
          scrollTrigger: {
            trigger: portraitMaskRef.current,
            start: 'top 95%',
            toggleActions: 'play none none none',
          },
        }
      );

      if (!isMobile && portraitImgRef.current) {
        gsap.fromTo(
          portraitImgRef.current,
          { scale: 1.05, yPercent: -2.2 },
          {
            scale: 1,
            yPercent: 2.2,
            ease: 'none',
            scrollTrigger: {
              trigger: sectionRef.current,
              start: 'top bottom',
              end: 'bottom top',
              scrub: 0.85,
            },
          }
        );
      }
    }, sectionRef);

    return () => ctx.revert();
  }, [reducedMotion]);

  return (
    <section
      ref={sectionRef}
      id="heart-behind-every-bloom"
      data-testid="founder-spotlight-section"
      aria-label="Founder Spotlight: The Heart Behind Every Bloom"
      className="relative scroll-mt-24 overflow-x-clip bg-gradient-to-b from-[#FFF4F8]/80 via-[#FFF9FB] to-[#FFF4F8] pt-28 pb-24 text-[#512D3B] lg:pt-36 lg:pb-28"
    >
      {/* Continuous atmospheric pearl-blush gradient transition bridges */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-10 h-20 bg-gradient-to-b from-[#FFF4F8]/95 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-20 bg-gradient-to-b from-transparent to-[#FFF4F8]"
      />

      {/* Soft ambient blush halo & gentle champagne-gold particles */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
      >
        <div className="absolute -left-24 top-1/4 h-[460px] w-[460px] rounded-full bg-radial from-[#F8C8DC]/42 via-[#FCE4EC]/22 to-transparent blur-3xl" />
        <div className="absolute -right-24 bottom-1/4 h-[420px] w-[420px] rounded-full bg-radial from-[#FCE4EC]/50 via-[#FFF9FB]/20 to-transparent blur-3xl" />

        {!reducedMotion &&
          GOLDEN_PARTICLES.map((p, idx) => (
            <span
              key={idx}
              style={{
                top: p.top,
                left: 'left' in p ? p.left : undefined,
                right: 'right' in p ? p.right : undefined,
                animationDelay: p.delay,
              }}
              className={`tbs-gold-mote absolute rounded-full bg-[#D4AF37]/80 shadow-[0_0_12px_rgba(212,175,55,0.45)] ${p.size}`}
            />
          ))}
      </div>

      {/* Margin rose petals & graceful satin ribbon choreography */}
      <ParallaxPetalLayer variant="founder" />
      <ChapterRibbonBridge side="left" flip className="-top-12 opacity-75" />
      <ChapterRibbonBridge side="right" className="bottom-12 opacity-60" />

      <div className="relative z-20 mx-auto max-w-[1380px] px-5 sm:px-8">
        <div className="grid grid-cols-1 items-center gap-14 lg:grid-cols-12 lg:gap-16">
          {/* LEFT: Vintage Arched Founder Portrait with Champagne-Gold Borders & Botanical Filigree */}
          <div className="relative flex flex-col items-center lg:col-span-5">
            <div className="relative w-full max-w-[440px]">
              {/* Subtle floral filigree line-art halo framing the arch */}
              <svg
                aria-hidden="true"
                viewBox="0 0 420 520"
                fill="none"
                className="pointer-events-none absolute -inset-5 h-[calc(100%+2.5rem)] w-[calc(100%+2.5rem)] text-[#D4AF37]/45"
              >
                <path
                  d="M28 480 V215 C28 106 110 24 210 24 C310 24 392 106 392 215 V480"
                  stroke="currentColor"
                  strokeWidth="1"
                  strokeDasharray="3 5"
                />
                {/* Delicate botanical leaf sprigs around top arch */}
                <path
                  d="M72 95 C56 76 58 55 76 48 C84 66 84 82 72 95 Z"
                  stroke="#D88CA0"
                  strokeWidth="1"
                  fill="#FCE4EC"
                  fillOpacity="0.4"
                />
                <path
                  d="M98 68 C86 48 92 30 110 28 C114 46 110 59 98 68 Z"
                  stroke="currentColor"
                  strokeWidth="1"
                />
                <path
                  d="M348 95 C364 76 362 55 344 48 C336 66 336 82 348 95 Z"
                  stroke="#D88CA0"
                  strokeWidth="1"
                  fill="#FCE4EC"
                  fillOpacity="0.4"
                />
                <path
                  d="M322 68 C334 48 328 30 310 28 C306 46 310 59 322 68 Z"
                  stroke="currentColor"
                  strokeWidth="1"
                />
              </svg>

              {/* Subtle 3D perspective vintage arch frame */}
              <TiltedCard
                maxTilt={4.5}
                glare
                className="relative rounded-t-[999px] rounded-b-[2rem] border border-[#D4AF37]/65 bg-[#FFF9FB] p-3.5 shadow-[0_32px_78px_rgba(81,45,59,0.12)] sm:p-4"
              >
                <div className="rounded-t-[999px] rounded-b-[1.5rem] border border-[#D4AF37]/35 p-1.5">
                  <div
                    ref={portraitMaskRef}
                    className="relative aspect-[3/3.85] w-full overflow-hidden rounded-t-[999px] rounded-b-[1.25rem] bg-[#FCE4EC]/50"
                  >
                    {!imageError ? (
                      <img
                        ref={portraitImgRef}
                        src={CINEMATIC_ASSETS.founderPortrait}
                        alt="Anushka, Founder and Creative Heart of The Bouquet Studio 30"
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={() => setImageError(true)}
                        className="h-full w-full object-cover object-[center_16%] will-change-transform"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-b from-[#FCE4EC] to-[#FFF9FB] px-6 text-center">
                        <span className="font-script text-5xl text-[#C2185B]">Anushka</span>
                        <span className="mt-2 text-xs tracking-[0.2em] text-[#512D3B]/75 uppercase">
                          Founder & Creative Heart
                        </span>
                      </div>
                    )}

                    {/* Delicate inner champagne rim vignette */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-t-[999px] rounded-b-[1.25rem] ring-1 ring-inset ring-[#FFF9FB]/40"
                    />
                  </div>
                </div>
              </TiltedCard>
            </div>

            {/* Quiet unboxed portrait provenance below frame */}
            <p className="mt-6 text-xs font-medium tracking-[0.2em] text-[#512D3B]/72 uppercase">
              Anushka (Gulu) <span aria-hidden="true">·</span> {BRAND.name}
            </p>
          </div>

          {/* RIGHT: Asymmetric Luxury Magazine Editorial Storytelling */}
          <div ref={editorialRef} className="lg:col-span-7 lg:pl-4">
            <div className="flex items-center gap-3 text-xs font-medium tracking-[0.24em] text-[#C2185B] uppercase">
              <span>THE CREATIVE SOUL BEHIND THE BRAND</span>
              <span className="h-px w-10 bg-[#D4AF37]" aria-hidden="true" />
            </div>

            <motion.h2
              initial={reducedMotion ? false : { opacity: 0.35, y: 16 }}
              animate={
                reducedMotion || isEditorialInView
                  ? { opacity: 1, y: 0 }
                  : { opacity: 0.35, y: 16 }
              }
              transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
              className="mt-4 font-editorial text-4xl font-semibold leading-[1.04] tracking-tight text-[#512D3B] [text-wrap:balance] will-change-transform sm:text-5xl lg:text-6xl"
            >
              The Heart Behind Every Bloom.
            </motion.h2>

            {/* Name & Designation */}
            <div className="mt-6 flex flex-wrap items-baseline gap-x-3.5 gap-y-1 border-b border-[#D88CA0]/30 pb-5">
              <span className="font-editorial text-3xl font-semibold text-[#512D3B]">
                Anushka
              </span>
              <span className="text-[#D4AF37]" aria-hidden="true">
                ·
              </span>
              <span className="text-xs font-medium tracking-[0.18em] text-[#C2185B] uppercase sm:text-sm">
                Founder & Creative Heart
              </span>
            </div>

            {/* Slow line-by-line editorial prose reveal */}
            <div className="mt-7 max-w-2xl space-y-4">
              {storyLines.map((line, idx) =>
                reducedMotion ? (
                  <p
                    key={idx}
                    className="text-base leading-[1.75] text-[#512D3B]/85 sm:text-[17px]"
                  >
                    {line}
                  </p>
                ) : (
                  <motion.p
                    key={idx}
                    initial={{ opacity: 0.35, y: 10 }}
                    animate={
                      isEditorialInView ? { opacity: 1, y: 0 } : { opacity: 0.35, y: 10 }
                    }
                    transition={{
                      duration: 0.72,
                      delay: 0.1 + idx * 0.09,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    className="text-base leading-[1.75] text-[#512D3B]/85 will-change-transform sm:text-[17px]"
                  >
                    {line}
                  </motion.p>
                )
              )}
            </div>

            {/* Decorative handwritten-style name treatment (stylized display typography, not an official signature) */}
            <div className="mt-8 flex flex-col items-start">
              {reducedMotion ? (
                <span className="font-script text-5xl leading-none text-[#C2185B]">
                  Anushka
                </span>
              ) : (
                <motion.div
                  initial={{ clipPath: 'inset(0% 100% 0% 0%)', opacity: 0.4 }}
                  animate={
                    isEditorialInView
                      ? { clipPath: 'inset(0% 0% 0% 0%)', opacity: 1 }
                      : { clipPath: 'inset(0% 100% 0% 0%)', opacity: 0.4 }
                  }
                  transition={{ duration: 1.05, delay: 0.32, ease: [0.22, 1, 0.36, 1] }}
                  className="will-change-[clip-path,opacity]"
                >
                  <span className="font-script text-5xl leading-none text-[#C2185B] sm:text-[3.35rem]">
                    Anushka
                  </span>
                </motion.div>
              )}

              <svg
                aria-hidden="true"
                viewBox="0 0 180 12"
                fill="none"
                className="mt-1.5 h-2.5 w-36 text-[#D4AF37]"
              >
                {reducedMotion ? (
                  <path
                    d="M2 8 C46 2 118 2 178 7"
                    stroke="currentColor"
                    strokeWidth="1.25"
                    strokeLinecap="round"
                  />
                ) : (
                  <motion.path
                    d="M2 8 C46 2 118 2 178 7"
                    stroke="currentColor"
                    strokeWidth="1.25"
                    strokeLinecap="round"
                    initial={{ pathLength: 0, opacity: 0 }}
                    animate={
                      isEditorialInView
                        ? { pathLength: 1, opacity: 0.9 }
                        : { pathLength: 0, opacity: 0 }
                    }
                    transition={{ duration: 1.0, delay: 0.45, ease: [0.22, 1, 0.36, 1] }}
                  />
                )}
              </svg>
            </div>

            {/* Closing editorial highlight */}
            <p className="mt-7 font-editorial text-xl italic leading-relaxed text-[#512D3B] sm:text-2xl">
              A little creativity. A lot of heart. A touch of Anushka.
            </p>

            {/* Social connection CTA -> Official business Instagram only */}
            <div className="mt-9">
              <Magnet strength={0.18}>
                <a
                  href={BRAND.instagramUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2.5 whitespace-nowrap rounded-full bg-[#512D3B] px-8 py-4 text-xs font-medium tracking-wide text-[#FFF9FB] shadow-[0_14px_34px_rgba(81,45,59,0.22)] transition-colors duration-300 hover:bg-[#C2185B] sm:text-sm"
                >
                  <Instagram className="h-4 w-4 text-[#F8C8DC]" />
                  <span>Discover Our Creations</span>
                  <ArrowUpRight className="h-4 w-4" />
                </a>
              </Magnet>
            </div>
          </div>
        </div>

        {/* Poetic closing line transitioning gently into the footer */}
        <div className="mt-20 border-t border-[#D88CA0]/25 pt-10 text-center">
          <p className="font-editorial text-xl italic text-[#512D3B]/85 sm:text-2xl">
            Behind every beautiful gift is a little piece of her creativity.
          </p>
        </div>
      </div>
    </section>
  );
}
