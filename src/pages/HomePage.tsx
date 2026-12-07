import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { ArrowRight, ChevronLeft, ChevronRight, Eye, Instagram, ShoppingBag, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import { useStore } from '../context/StoreContext';
import { BRAND, OCCASION_COLLECTIONS } from '../data/catalog';
import { ProductCard } from '../components/storefront/ProductCard';
import { SatinBowAccent } from '../components/storefront/SatinRibbonDivider';
import { GiftUnboxingSection } from '../components/storefront/GiftUnboxingSection';
import { FounderSpotlightSection } from '../components/storefront/FounderSpotlightSection';
import { CUSTOM_BASE_STYLES, formatINR } from '../utils/commerce';
import { prefersReducedMotion } from '../components/three/webglUtils';
import {
  BlurText,
  CurvedStamp,
  FlowingMenu,
  Magnet,
  MaskReveal,
  ScrollVelocityRibbon,
  SplitText,
  TiltedCard,
} from '../components/motion/ReactBitsPrimitives';
import {
  ChapterRibbonBridge,
  CINEMATIC_ASSETS,
  ParallaxPetalLayer,
} from '../components/motion/SignatureRibbonAndPetals';
import { CinematicVideoSection } from '../components/motion/CinematicVideoSection';
import { shouldPlayCinematicVideo } from '../utils/videoPlayback';

gsap.registerPlugin(ScrollTrigger);

const WonderlandStage3D = lazy(() =>
  import('../components/three/WonderlandStage3D').then((m) => ({ default: m.WonderlandStage3D }))
);

const WRAP_PALETTES = [
  { name: 'Blush & Pearl', swatch: '#F8C8DC', ring: '#D88CA0' },
  { name: 'Noir & Champagne Gold', swatch: '#241B20', ring: '#D4AF37' },
  { name: 'Royal Burgundy', swatch: '#6A1B3A', ring: '#D4AF37' },
  { name: 'Porcelain Ivory', swatch: '#FFF5F8', ring: '#D88CA0' },
];

export function HomePage() {
  const { products, settings, addToCart, setQuickViewProduct } = useStore();
  const navigate = useNavigate();
  const pageRef = useRef<HTMLDivElement>(null);
  const heroSectionRef = useRef<HTMLElement>(null);
  const heroVideoRef = useRef<HTMLVideoElement>(null);
  const heroMediaWrapRef = useRef<HTMLDivElement>(null);
  const heroRibbonRef = useRef<HTMLImageElement>(null);
  const heroScrollRef = useRef<number>(0);
  const chocolateRailRef = useRef<HTMLDivElement>(null);
  const memoriesRevealRef = useRef<HTMLDivElement>(null);
  const giftBoxRef = useRef<HTMLImageElement>(null);

  const reducedMotion = useMemo(() => prefersReducedMotion(), []);
  const [videoFailed, setVideoFailed] = useState(false);

  // Interactive bespoke teaser state (Chapter 05 -> /custom-bouquet)
  const [teaserStyle, setTeaserStyle] = useState(CUSTOM_BASE_STYLES[0].id);
  const [teaserWrap, setTeaserWrap] = useState(WRAP_PALETTES[0].name);
  const [teaserOccasion, setTeaserOccasion] = useState('Birthday');

  const spotlightProduct = useMemo(
    () => products.find((p) => p.id === 'BQ020') || products[0],
    [products]
  );

  const exhibitionTriad = useMemo(
    () => products.filter((p) => ['BQ002', 'BQ008', 'BQ001'].includes(p.id)).slice(0, 3),
    [products]
  );

  const chocolateProducts = useMemo(
    () =>
      products.filter(
        (p) => p.category === 'Chocolate Bouquets' || p.category === 'Luxury Hampers'
      ),
    [products]
  );

  const foreverFlowerProducts = useMemo(
    () => products.filter((p) => p.category === 'Forever Flowers').slice(0, 6),
    [products]
  );

  const personalizedProducts = useMemo(
    () => products.filter((p) => p.category === 'Personalized Gifts'),
    [products]
  );

  const instagramGallery = useMemo(
    () =>
      products
        .filter((p) => ['BQ013', 'BQ020', 'BQ008', 'BQ019', 'BQ022', 'BQ002'].includes(p.id))
        .slice(0, 6),
    [products]
  );

  const flowingOccasionItems = useMemo(
    () =>
      OCCASION_COLLECTIONS.map((occ) => ({
        id: occ.id,
        chapterNote: occ.chapterNote,
        title: occ.title,
        subtitle: occ.subtitle,
        to: `/shop?occasion=${encodeURIComponent(occ.id)}`,
        image: occ.image,
      })),
    []
  );

  // Intelligent viewport + tab-visibility playback for the hero video
  // so no two background videos play simultaneously.
  useEffect(() => {
    const v = heroVideoRef.current;
    const section = heroSectionRef.current;
    if (!v || !section || reducedMotion || videoFailed) return;

    let isHeroVisible = true;
    let isTabHidden = typeof document !== 'undefined' && document.hidden;

    const syncHeroPlayback = () => {
      const canPlay = shouldPlayCinematicVideo({
        isIntersecting: isHeroVisible,
        isTabHidden,
        isReducedMotion: reducedMotion,
        isUserPaused: false,
        hasError: videoFailed,
      });

      v.muted = true;
      v.playsInline = true;

      if (canPlay) {
        const playPromise = v.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            // Static poster fallback handles strict autoplay policies cleanly
          });
        }
      } else if (!v.paused) {
        v.pause();
      }
    };

    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              isHeroVisible = entries[0]?.isIntersecting ?? true;
              syncHeroPlayback();
            },
            { threshold: 0.12 }
          )
        : null;

    observer?.observe(section);

    const onVisibilityChange = () => {
      isTabHidden = document.hidden;
      syncHeroPlayback();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    syncHeroPlayback();

    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [reducedMotion, videoFailed]);

  // Mouse-responsive parallax for the foreground hero satin ribbon
  useEffect(() => {
    if (reducedMotion || window.innerWidth < 1024) return;
    const onMove = (e: MouseEvent) => {
      if (!heroRibbonRef.current) return;
      const nx = (e.clientX / window.innerWidth - 0.5) * 2;
      const ny = (e.clientY / window.innerHeight - 0.5) * 2;
      gsap.to(heroRibbonRef.current, {
        x: nx * -24,
        y: ny * -18,
        rotation: -6 + nx * 5,
        duration: 1.1,
        ease: 'power2.out',
        overwrite: 'auto',
      });
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => window.removeEventListener('mousemove', onMove);
  }, [reducedMotion]);

  // Unified GSAP ScrollTrigger + Desktop-only Lenis Smooth Scrolling (native momentum on mobile/touch)
  useEffect(() => {
    if (reducedMotion) return;

    const isMobile = window.innerWidth < 768;
    const isTouchOrSmall =
      window.innerWidth < 1024 || window.matchMedia('(pointer: coarse)').matches;

    let lenis: Lenis | null = null;
    let onTicker: ((time: number) => void) | null = null;

    if (!isTouchOrSmall) {
      lenis = new Lenis({
        duration: 1.05,
        smoothWheel: true,
      });
      lenis.on('scroll', ScrollTrigger.update);
      onTicker = (time: number) => {
        lenis?.raf(time * 1000);
      };
      gsap.ticker.add(onTicker);
      gsap.ticker.lagSmoothing(0);
    }

    const ctx = gsap.context(() => {
      // 1. Hero scroll-controlled zoom & 3D WebGL camera progress
      if (heroSectionRef.current) {
        ScrollTrigger.create({
          trigger: heroSectionRef.current,
          start: 'top top',
          end: 'bottom top',
          scrub: true,
          onUpdate: (self) => {
            heroScrollRef.current = self.progress;
          },
        });

        if (heroMediaWrapRef.current && !isMobile) {
          gsap.to(heroMediaWrapRef.current, {
            scale: 1.1,
            yPercent: 9,
            ease: 'none',
            scrollTrigger: {
              trigger: heroSectionRef.current,
              start: 'top top',
              end: 'bottom top',
              scrub: true,
            },
          });
        }
      }

      // 2. Parallax environmental backdrops (Chocolate Dreams, Forever Garden, Memories)
      if (!isMobile) {
        gsap.utils.toArray<HTMLElement>('.cinematic-bg-parallax').forEach((bg) => {
          gsap.fromTo(
            bg,
            { yPercent: -8, scale: 1.12 },
            {
              yPercent: 8,
              scale: 1.04,
              ease: 'none',
              scrollTrigger: {
                trigger: bg.parentElement,
                start: 'top bottom',
                end: 'bottom top',
                scrub: true,
              },
            }
          );
        });
      }

      // 3. Forever Garden staggered parallax columns
      if (!isMobile) {
        gsap.utils.toArray<HTMLElement>('.garden-stagger-col').forEach((el, idx) => {
          gsap.fromTo(
            el,
            { y: idx % 2 === 0 ? 28 : -16 },
            {
              y: idx % 2 === 0 ? -24 : 26,
              ease: 'none',
              scrollTrigger: {
                trigger: el,
                start: 'top bottom',
                end: 'bottom top',
                scrub: 0.7,
              },
            }
          );
        });
      }

      // 4. Memories in Motion — GPU-composited transform & opacity reveal (no clip-path repaints)
      if (memoriesRevealRef.current) {
        gsap.fromTo(
          memoriesRevealRef.current,
          { scale: 0.97, opacity: 0.85, y: 16 },
          {
            scale: 1,
            opacity: 1,
            y: 0,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: memoriesRevealRef.current,
              start: 'top 95%',
              end: 'top 60%',
              scrub: 0.5,
            },
          }
        );
      }

      // 5. Chapter 05 Luxury Gift Box floating levitation (desktop only)
      if (giftBoxRef.current && !isTouchOrSmall) {
        gsap.to(giftBoxRef.current, {
          y: -14,
          rotation: 1.8,
          duration: 3.4,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
        });
      }
    }, pageRef);

    return () => {
      if (onTicker) gsap.ticker.remove(onTicker);
      ctx.revert();
      lenis?.destroy();
    };
  }, [reducedMotion]);

  const scrollChocolateRail = (dir: -1 | 1) => {
    if (!chocolateRailRef.current) return;
    chocolateRailRef.current.scrollBy({ left: dir * 350, behavior: 'smooth' });
  };

  const selectedStyleObj =
    CUSTOM_BASE_STYLES.find((s) => s.id === teaserStyle) || CUSTOM_BASE_STYLES[0];

  return (
    <div ref={pageRef} className="overflow-x-clip bg-[#FFF9FB] text-[#512D3B]">
      {/* ===================================================================== */}
      {/* FULL-SCREEN CINEMATIC HERO — THE BLOOMING WONDERLAND                  */}
      {/* ===================================================================== */}
      <section
        ref={heroSectionRef}
        data-testid="hero-section"
        aria-label="The Blooming Wonderland Hero"
        className="relative flex min-h-[100svh] w-full items-center overflow-hidden bg-[#FCE4EC]"
      >
        {/* Edge-to-Edge Autoplaying Floral Wonderland Video + Static Poster Fallback */}
        <div ref={heroMediaWrapRef} className="absolute inset-0 will-change-transform">
          {!reducedMotion && !videoFailed ? (
            <video
              key={CINEMATIC_ASSETS.heroVideo}
              ref={heroVideoRef}
              autoPlay
              muted
              loop
              playsInline
              preload="auto"
              poster={CINEMATIC_ASSETS.heroPoster}
              onError={() => setVideoFailed(true)}
              className="h-full w-full object-cover object-[72%_center] sm:object-center"
            >
              <source src={CINEMATIC_ASSETS.heroVideo} type="video/mp4" />
            </video>
          ) : (
            <img
              src={CINEMATIC_ASSETS.heroPoster}
              alt="The Bouquet Studio 30 Blooming Wonderland"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-[72%_center] sm:object-center"
            />
          )}

          {/* Measured Editorial Sunlit Scrim: protects left serif typography while showcasing roses on right */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#FFF9FB]/94 via-[#FFF9FB]/68 via-[48%] to-[#FFF9FB]/10"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-[#FFF9FB]/40 via-transparent to-[#FFF9FB]/85"
          />
        </div>

        {/* Shared Interactive Three.js WebGL Layer (3D Silk Ribbon, 3D Petals, Gold Dust) */}
        <Suspense fallback={null}>
          <WonderlandStage3D scrollProgressRef={heroScrollRef} className="z-10" />
        </Suspense>

        {/* Real Uploaded Transparent Rose Petals (Depth Layer) */}
        <div className="pointer-events-none absolute inset-0 z-10">
          <ParallaxPetalLayer variant="hero" />
        </div>

        {/* Real Uploaded Transparent Pink Satin Ribbon Accent (Bottom-Right Margin, Never Blocks Text) */}
        <img
          ref={heroRibbonRef}
          src={CINEMATIC_ASSETS.satinRibbon}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute -bottom-14 -right-10 z-20 hidden w-72 select-none object-contain opacity-90 drop-shadow-[0_24px_40px_rgba(81,45,59,0.2)] will-change-transform lg:block xl:w-88"
        />

        {/* Hero Editorial Content (Left-Aligned Luxury Perfume House Composition) */}
        <div className="relative z-30 mx-auto w-full max-w-[1380px] px-5 pb-20 pt-28 sm:px-8 sm:pt-32 lg:py-28">
          <div className="max-w-2xl">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
              className="flex items-center gap-3"
            >
              <SatinBowAccent className="h-6 w-12 shrink-0" />
              <span className="font-script text-2xl text-[#C2185B] sm:text-3xl">
                {BRAND.tagline}
              </span>
            </motion.div>

            {/* React Bits SplitText Monumental Serif Reveal */}
            <SplitText
              as="h1"
              text="Some feelings bloom forever."
              delay={0.1}
              stagger={0.075}
              className="mt-5 font-editorial text-5xl font-semibold leading-[0.99] tracking-tight text-[#512D3B] [text-wrap:balance] sm:text-7xl xl:text-[5.25rem]"
            />

            {/* React Bits BlurText Supporting Prose */}
            <BlurText
              text="Handcrafted with care. Gifted with love."
              delay={0.38}
              className="mt-6 max-w-lg text-base font-normal leading-relaxed text-[#512D3B]/85 sm:text-xl"
            />

            {/* Magnetic Primary & Secondary CTAs */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.52, ease: [0.16, 1, 0.3, 1] }}
              className="mt-10 flex flex-wrap items-center gap-4"
            >
              <Magnet strength={0.22}>
                <Link
                  to="/shop"
                  className="inline-flex items-center gap-2.5 whitespace-nowrap rounded-full bg-[#512D3B] px-8 py-4 text-sm font-medium tracking-wide text-[#FFF9FB] shadow-[0_16px_38px_rgba(81,45,59,0.28)] transition-all duration-300 hover:bg-[#C2185B] hover:shadow-[0_20px_44px_rgba(194,24,91,0.34)]"
                >
                  <span>Explore Collection</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Magnet>

              <Magnet strength={0.18}>
                <Link
                  to="/custom-bouquet"
                  className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-[#512D3B]/35 bg-[#FFF9FB]/90 px-8 py-4 text-sm font-medium tracking-wide text-[#512D3B] transition-all duration-300 hover:border-[#C2185B] hover:bg-[#FFF9FB] hover:text-[#C2185B]"
                >
                  <Sparkles className="h-4 w-4 text-[#D4AF37]" />
                  <span>Customize Your Gift</span>
                </Link>
              </Magnet>
            </motion.div>

            {/* Quiet Unboxed Provenance Line */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.8, delay: 0.72 }}
              className="mt-12 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#512D3B]/15 pt-5 text-xs tracking-wide text-[#512D3B]/75"
            >
              <span>{BRAND.name}</span>
              <span aria-hidden="true">·</span>
              <span>{products.length} Handcrafted Editions</span>
              <span aria-hidden="true">·</span>
              <span>Pan-India Gifting in INR (₹)</span>
            </motion.div>
          </div>
        </div>

        {/* Delicate Editorial Scroll Cue */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-6 left-1/2 z-30 hidden -translate-x-1/2 flex-col items-center gap-2 sm:flex"
        >
          <span className="text-[10px] font-medium tracking-[0.28em] text-[#512D3B]/65 uppercase">
            Scroll to Enter
          </span>
          <span className="h-7 w-px bg-gradient-to-b from-[#C2185B] to-transparent" />
        </div>
      </section>

      {/* Scroll-Velocity Silk Ticker */}
      <ScrollVelocityRibbon
        items={
          settings.marqueeItems && settings.marqueeItems.length >= 2
            ? settings.marqueeItems
            : [
                'The Blooming Wonderland',
                'Handcrafted Bouquets',
                'Artisanal Chocolate Hampers',
                'Forever Velvet Flowers',
                'Personalized Polaroid Memories',
                'Little Gifts, Endless Feelings',
              ]
        }
      />

      {/* ===================================================================== */}
      {/* CHAPTER 01 — THE BLOOMING WONDERLAND (ASYMMETRIC EXHIBITION SPREAD)   */}
      {/* ===================================================================== */}
      <section className="relative py-24 lg:py-32">
        <ChapterRibbonBridge side="right" className="-top-16" />

        <div className="relative z-20 mx-auto max-w-[1380px] px-5 sm:px-8">
          <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <div className="flex items-center gap-3 text-xs font-medium tracking-[0.24em] text-[#C2185B] uppercase">
                <span>Chapter 01</span>
                <span className="h-px w-10 bg-[#D4AF37]" aria-hidden="true" />
                <span>The Blooming Wonderland</span>
              </div>
              <SplitText
                as="h2"
                inView
                text="Signature editions from our floral table"
                className="mt-3 font-editorial text-4xl font-semibold leading-[1.04] tracking-tight text-[#512D3B] [text-wrap:balance] sm:text-5xl lg:text-6xl"
              />
            </div>

            <Link
              to="/shop"
              className="inline-flex items-center gap-2 border-b border-[#512D3B]/40 pb-1 text-sm font-medium text-[#512D3B] transition-colors hover:border-[#C2185B] hover:text-[#C2185B]"
            >
              <span>Explore all {products.length} designs</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {/* Asymmetric Luxury Exhibition Grid */}
          <div className="mt-14 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
            {/* Left Dominant Editorial Feature (7 cols) */}
            {spotlightProduct && (
              <div className="relative lg:col-span-7">
                <MaskReveal>
                  <TiltedCard
                    maxTilt={3.5}
                    className="group relative overflow-hidden rounded-[2rem] border border-[#D88CA0]/30 bg-white shadow-[0_28px_70px_rgba(81,45,59,0.1)]"
                  >
                    <Link
                      to={`/product/${spotlightProduct.id}`}
                      className="relative block aspect-[4/4.6] w-full overflow-hidden bg-[#FCE4EC]/30"
                    >
                      <img
                        src={spotlightProduct.image}
                        alt={spotlightProduct.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-1000 ease-out group-hover:scale-[1.05]"
                      />
                      <div className="pointer-events-none absolute bottom-5 right-5 z-20 hidden rounded-full bg-[#FFF9FB]/95 p-1.5 shadow-lg ring-1 ring-[#D4AF37]/45 sm:block">
                        <CurvedStamp className="h-20 w-20" />
                      </div>
                    </Link>

                    {/* Editorial Bottom Bar Overlay */}
                    <div className="flex flex-col justify-between gap-4 border-t border-[#D88CA0]/20 bg-[#FFF9FB] p-6 sm:flex-row sm:items-end sm:p-8">
                      <div>
                        <p className="text-[11px] font-medium tracking-[0.2em] text-[#C2185B] uppercase">
                          Atelier Spotlight · {spotlightProduct.id}
                        </p>
                        <Link to={`/product/${spotlightProduct.id}`}>
                          <h3 className="mt-1.5 font-editorial text-3xl font-semibold text-[#512D3B] transition-colors hover:text-[#C2185B]">
                            {spotlightProduct.name}
                          </h3>
                        </Link>
                        <p className="mt-2 max-w-md text-xs leading-relaxed text-[#512D3B]/72 sm:text-sm">
                          {spotlightProduct.shortDescription}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-3 sm:flex-col sm:items-end">
                        <span className="font-editorial text-3xl font-semibold text-[#512D3B] tabular-nums">
                          {formatINR(spotlightProduct.price)}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setQuickViewProduct(spotlightProduct)}
                            aria-label={`Quick view ${spotlightProduct.name}`}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[#D88CA0]/50 px-4 py-2 text-xs font-medium text-[#512D3B] transition-colors hover:border-[#C2185B] hover:text-[#C2185B]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Inspect</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => addToCart(spotlightProduct, 1)}
                            aria-label={`Add ${spotlightProduct.name} to bag`}
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#C2185B] px-5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#512D3B]"
                          >
                            <ShoppingBag className="h-3.5 w-3.5" />
                            <span>Add to Bag</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </TiltedCard>
                </MaskReveal>
              </div>
            )}

            {/* Right Curated Triad + Editorial Note (5 cols) */}
            <div className="flex flex-col gap-7 lg:col-span-5 lg:pt-8">
              <div className="border-b border-[#D88CA0]/25 pb-6">
                <p className="font-script text-2xl text-[#C2185B]">Hand-folded with intention</p>
                <p className="mt-2 text-sm leading-relaxed text-[#512D3B]/78">
                  Every bouquet photographed on this website comes directly from our studio table—layered in matte Korean sheets, gold-rimmed folds, and satin ribbon knots tailored to your occasion.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-1">
                {exhibitionTriad.map((item, idx) => (
                  <MaskReveal key={item.id} delay={idx * 0.08}>
                    <article className="group flex items-center gap-5 rounded-[1.5rem] border border-[#D88CA0]/25 bg-white p-3.5 shadow-[0_12px_32px_rgba(81,45,59,0.05)] transition-all duration-300 hover:border-[#C2185B]/40 hover:shadow-[0_18px_40px_rgba(81,45,59,0.1)]">
                      <Link
                        to={`/product/${item.id}`}
                        className="h-28 w-24 shrink-0 overflow-hidden rounded-2xl bg-[#FCE4EC]/30 sm:h-32 sm:w-28"
                      >
                        <img
                          src={item.image}
                          alt={item.name}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-108"
                        />
                      </Link>
                      <div className="min-w-0 flex-1 pr-2">
                        <p className="text-[11px] text-[#512D3B]/58">
                          {item.category} · {item.id}
                        </p>
                        <Link to={`/product/${item.id}`}>
                          <h3 className="mt-1 font-display text-lg font-medium leading-snug text-[#512D3B] transition-colors group-hover:text-[#C2185B]">
                            {item.name}
                          </h3>
                        </Link>
                        <div className="mt-3 flex items-center justify-between gap-2">
                          <span className="text-base font-semibold text-[#512D3B] tabular-nums">
                            {formatINR(item.price)}
                          </span>
                          <button
                            type="button"
                            onClick={() => addToCart(item, 1)}
                            aria-label={`Add ${item.name} to bag`}
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#FCE4EC] px-3.5 py-1.5 text-xs font-medium text-[#512D3B] transition-colors hover:bg-[#C2185B] hover:text-white"
                          >
                            <ShoppingBag className="h-3.5 w-3.5" />
                            <span>Add</span>
                          </button>
                        </div>
                      </div>
                    </article>
                  </MaskReveal>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* CHAPTER 02 — CHOCOLATE DREAMS (CINEMATIC VIDEO + HORIZONTAL GALLERY)  */}
      {/* ===================================================================== */}
      <CinematicVideoSection
        id="chocolate-dreams"
        testId="chapter-chocolate-dreams"
        ariaLabel="Chocolate Dreams Collection"
        videoSrc={CINEMATIC_ASSETS.chocolateVideo}
        posterSrc={CINEMATIC_ASSETS.chocolatePoster}
        posterAlt="Tempered artisan chocolates floating above a blush stone pedestal with satin ribbons and golden sparkles"
        controlLabel="Chocolate Dreams background video"
        controlVariant="dark"
        objectPositionClass="object-center"
        mediaOpacityClass="opacity-85"
        scrimClassName="bg-gradient-to-b from-[#241118]/86 via-[#2A131C]/50 to-[#241118]/94"
        topBridgeClassName="bg-gradient-to-b from-[#FFF9FB] via-[#4A2230]/30 to-transparent"
        bottomBridgeClassName="bg-gradient-to-b from-transparent via-[#241118]/75 to-[#FFF9FB]"
        sectionClassName="bg-[#241118] pt-36 pb-28 text-[#FFF9FB] sm:pt-40 lg:pt-44 lg:pb-36"
        decorations={
          <>
            {/* Floating champagne-gold particle motes */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
              {[
                { top: '16%', left: '8%', delay: '0s', size: 'h-1.5 w-1.5' },
                { top: '26%', left: '22%', delay: '1.1s', size: 'h-1 w-1' },
                { top: '19%', right: '14%', delay: '0.6s', size: 'h-2 w-2' },
                { top: '38%', right: '28%', delay: '1.8s', size: 'h-1 w-1' },
                { top: '54%', left: '12%', delay: '2.4s', size: 'h-1.5 w-1.5' },
                { top: '62%', right: '10%', delay: '0.9s', size: 'h-1.5 w-1.5' },
              ].map((mote, i) => (
                <span
                  key={i}
                  style={{
                    top: mote.top,
                    left: mote.left,
                    right: mote.right,
                    animationDelay: mote.delay,
                  }}
                  className={`tbs-gold-mote absolute rounded-full bg-[#E5C35C] shadow-[0_0_10px_rgba(212,175,55,0.65)] ${mote.size}`}
                />
              ))}
            </div>

            {/* Subtle satin ribbon foreground drift */}
            <ChapterRibbonBridge side="right" className="top-12 opacity-75" />
          </>
        }
      >
        <div className="mx-auto max-w-[1380px] px-5 sm:px-8">
          <div className="flex flex-col justify-between gap-8 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <div className="flex items-center gap-3 text-xs font-medium tracking-[0.24em] text-[#F8C8DC] uppercase">
                <span>Chapter 02</span>
                <span className="h-px w-10 bg-[#D4AF37]" aria-hidden="true" />
                <span>Chocolate Dreams</span>
              </div>
              <SplitText
                as="h2"
                inView
                text="Sweetness, Beautifully Wrapped."
                className="mt-3 font-editorial text-4xl font-semibold leading-[1.03] text-[#FFF9FB] [text-wrap:balance] sm:text-6xl"
              />
              <BlurText
                text="A little chocolate. A lot of happiness."
                delay={0.2}
                className="mt-4 max-w-xl text-base leading-relaxed text-[#FCE4EC]/92 sm:text-xl"
              />

              <div className="mt-7 flex flex-wrap items-center gap-4">
                <Magnet strength={0.2}>
                  <Link
                    to="/shop?category=Chocolate+Bouquets"
                    className="inline-flex items-center gap-2.5 whitespace-nowrap rounded-full bg-[#FFF9FB] px-7 py-3.5 text-xs font-semibold tracking-wide text-[#512D3B] shadow-[0_14px_34px_rgba(0,0,0,0.28)] transition-colors hover:bg-[#F8C8DC] sm:text-sm"
                  >
                    <span>Explore Chocolate Gifts</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Magnet>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => scrollChocolateRail(-1)}
                aria-label="Scroll chocolate bouquets left"
                className="flex h-12 w-12 items-center justify-center rounded-full border border-[#F8C8DC]/40 bg-[#241118]/75 text-[#FFF9FB] transition-colors hover:border-[#D4AF37] hover:bg-[#C2185B]"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => scrollChocolateRail(1)}
                aria-label="Scroll chocolate bouquets right"
                className="flex h-12 w-12 items-center justify-center rounded-full border border-[#F8C8DC]/40 bg-[#241118]/75 text-[#FFF9FB] transition-colors hover:border-[#D4AF37] hover:bg-[#C2185B]"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Smooth transition into horizontal chocolate bouquet & hamper gallery */}
          <div
            ref={chocolateRailRef}
            className="mt-14 flex snap-x snap-mandatory gap-6 overflow-x-auto pb-5"
          >
            {chocolateProducts.map((product) => (
              <div key={product.id} className="w-[285px] shrink-0 snap-start sm:w-[320px]">
                <ProductCard product={product} compact variant="dark" />
              </div>
            ))}
          </div>

          <div className="mt-8 flex items-center justify-between border-t border-[#F8C8DC]/20 pt-6">
            <span className="text-xs tracking-wide text-[#F8C8DC]/80">
              {chocolateProducts.length} handcrafted chocolate bouquets & hampers available
            </span>
            <Link
              to="/shop?category=Chocolate+Bouquets"
              className="inline-flex items-center gap-2 text-sm font-medium text-[#F8C8DC] transition-colors hover:text-[#D4AF37]"
            >
              <span>View full chocolate edit</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </CinematicVideoSection>

      {/* ===================================================================== */}
      {/* CHAPTER 03 — THE FOREVER GARDEN (FLORAL CINEMATIC VIDEO + PARALLAX)   */}
      {/* ===================================================================== */}
      <CinematicVideoSection
        id="forever-garden"
        testId="chapter-forever-garden"
        ariaLabel="The Forever Garden Collection"
        videoSrc={CINEMATIC_ASSETS.gardenVideo}
        posterSrc={CINEMATIC_ASSETS.gardenPoster}
        posterAlt="Sunlit blush rose and white lily garden archway with drifting rose petals"
        controlLabel="Forever Garden background video"
        controlVariant="light"
        objectPositionClass="object-center"
        mediaOpacityClass="opacity-60"
        scrimClassName="bg-gradient-to-r from-[#FFF9FB]/92 via-[#FFF9FB]/74 via-[44%] to-[#FFF9FB]/48"
        topBridgeClassName="bg-gradient-to-b from-[#FFF9FB] via-[#FFF9FB]/75 to-transparent"
        bottomBridgeClassName="bg-gradient-to-b from-transparent via-[#FFF9FB]/72 to-[#FFF9FB]"
        sectionClassName="bg-[#FFF9FB] pt-36 pb-28 sm:pt-40 lg:pt-44 lg:pb-36"
        decorations={
          <>
            <ParallaxPetalLayer variant="garden" />
            <ChapterRibbonBridge side="left" flip className="top-20" />
          </>
        }
      >
        <div className="mx-auto max-w-[1380px] px-5 sm:px-8">
          <div className="grid grid-cols-1 gap-14 lg:grid-cols-12">
            {/* Sticky Editorial Manifesto (4 cols) */}
            <div className="lg:sticky lg:top-32 lg:col-span-4 lg:self-start">
              <div className="flex items-center gap-3 text-xs font-medium tracking-[0.24em] text-[#C2185B] uppercase">
                <span>Chapter 03</span>
                <span className="h-px w-10 bg-[#D4AF37]" aria-hidden="true" />
                <span>The Forever Garden</span>
              </div>
              <SplitText
                as="h2"
                inView
                text="Flowers That Never Fade."
                className="mt-3 font-editorial text-4xl font-semibold leading-[1.03] text-[#512D3B] [text-wrap:balance] sm:text-5xl lg:text-6xl"
              />
              <p className="mt-5 text-base font-medium leading-relaxed text-[#512D3B]/90 sm:text-lg">
                Beautiful blooms, made to hold your memories.
              </p>
              <p className="mt-3 text-sm leading-relaxed text-[#512D3B]/78">
                Each petal is shaped by hand from plush velvet chenille and lustrous double-faced satin ribbon—crafted to live gracefully on a desk, vanity, or bedside long after the celebration ends.
              </p>

              {/* Editorial Provenance Details */}
              <div className="mt-7 space-y-2.5 border-t border-[#D88CA0]/40 pt-5 text-xs tracking-wide text-[#512D3B]/80">
                <p>01. Hand-sculpted velvet lilies, daisies & sunflowers</p>
                <p>02. Individually folded blush & crimson satin roses</p>
                <p>03. Frosted translucent & scalloped Korean wrapping</p>
              </div>

              <div className="mt-9">
                <Magnet strength={0.2}>
                  <Link
                    to="/shop?category=Forever+Flowers"
                    className="inline-flex items-center gap-2.5 whitespace-nowrap rounded-full bg-[#512D3B] px-7 py-3.5 text-xs font-medium tracking-wide text-[#FFF9FB] shadow-[0_12px_28px_rgba(81,45,59,0.22)] transition-colors hover:bg-[#C2185B] sm:text-sm"
                  >
                    <span>Explore Flower Collection</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Magnet>
              </div>
            </div>

            {/* Staggered Masked Bouquet Gallery (8 cols) */}
            <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:col-span-8">
              {foreverFlowerProducts.map((product, idx) => (
                <div
                  key={product.id}
                  className={`garden-stagger-col ${idx % 2 === 1 ? 'sm:mt-14' : ''}`}
                >
                  <MaskReveal delay={(idx % 2) * 0.08}>
                    <ProductCard product={product} />
                  </MaskReveal>
                </div>
              ))}
            </div>
          </div>
        </div>
      </CinematicVideoSection>

      {/* ===================================================================== */}
      {/* CHAPTER 04 — MEMORIES IN MOTION (GIFT-BOX REVEAL + POLAROID KEEPSAKES)*/}
      {/* ===================================================================== */}
      <CinematicVideoSection
        id="memories-in-motion"
        testId="chapter-memories-in-motion"
        ariaLabel="Personalized Memories Collection"
        videoSrc={CINEMATIC_ASSETS.memoriesVideo}
        posterSrc={CINEMATIC_ASSETS.memoriesPoster}
        posterAlt="Blush white gift box opening with floating Polaroid frames, wax-sealed love letters, and pastel roses"
        controlLabel="Memories in Motion background video"
        controlVariant="light"
        objectPositionClass="object-center"
        mediaOpacityClass="opacity-85"
        scrimClassName="bg-gradient-to-b from-[#FFF9FB]/88 via-[#FFF9FB]/45 to-[#FFF9FB]/92"
        topBridgeClassName="bg-gradient-to-b from-[#FFF9FB] via-[#FFF9FB]/70 to-transparent"
        bottomBridgeClassName="bg-gradient-to-b from-transparent via-[#FFF9FB]/80 to-[#FFF9FB]"
        sectionClassName="bg-[#FFF9FB] pt-36 pb-28 sm:pt-40 lg:pt-44 lg:pb-36"
        decorations={
          <>
            {/* Layered floating decorative studio Polaroid frames + wax-sealed envelope accent (no private customer images) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-10 hidden overflow-hidden xl:block"
            >
              <div className="tbs-polaroid-drift absolute left-8 top-36 w-28 -rotate-9 rounded-sm border border-[#D88CA0]/45 bg-[#FFF9FB]/95 p-2 pb-6 shadow-[0_18px_38px_rgba(81,45,59,0.12)]">
                <div className="aspect-square w-full bg-gradient-to-br from-[#FCE4EC] via-[#FFF9FB] to-[#F8C8DC]/60 p-2">
                  <div className="flex h-full w-full items-center justify-center border border-[#D4AF37]/40">
                    <span className="font-script text-lg text-[#C2185B]">Memories</span>
                  </div>
                </div>
              </div>

              <div
                style={{ animationDelay: '1.8s' }}
                className="tbs-polaroid-drift absolute right-10 top-44 w-28 rotate-8 rounded-sm border border-[#D88CA0]/45 bg-[#FFF9FB]/95 p-2 pb-6 shadow-[0_18px_38px_rgba(81,45,59,0.12)]"
              >
                <div className="aspect-square w-full bg-gradient-to-tr from-[#FFF4F8] via-[#FCE4EC] to-[#F8C8DC]/55 p-2">
                  <div className="flex h-full w-full items-center justify-center border border-[#D4AF37]/40">
                    <span className="font-script text-lg text-[#512D3B]">With Love</span>
                  </div>
                </div>
              </div>
            </div>

            <ChapterRibbonBridge side="right" className="bottom-10" />
          </>
        }
      >
        <div className="mx-auto max-w-[1380px] px-5 sm:px-8">
          {/* Open Atmospheric Gift-Box Header letting floating Polaroids & envelopes breathe behind */}
          <div className="mx-auto max-w-2xl pb-12 text-center lg:pb-16">
            <div className="flex items-center justify-center gap-3 text-xs font-medium tracking-[0.24em] text-[#C2185B] uppercase">
              <span className="h-px w-8 bg-[#D4AF37]" aria-hidden="true" />
              <span>Chapter 04 — Memories in Motion</span>
              <span className="h-px w-8 bg-[#D4AF37]" aria-hidden="true" />
            </div>
            <SplitText
              as="h2"
              inView
              text="Little Moments. Forever Memories."
              className="mt-3 font-editorial text-4xl font-semibold leading-[1.04] text-[#512D3B] [text-wrap:balance] sm:text-5xl lg:text-6xl"
            />
            <p className="mt-4 text-base font-medium leading-relaxed text-[#512D3B] sm:text-xl">
              Turn your favourite memories into something beautiful.
            </p>
            <p className="mt-2.5 text-sm leading-relaxed text-[#512D3B]/80">
              Every personalized bouquet is sealed like a private love letter—combining studio-printed keepsakes, pearl-trimmed parchment notes, and handcrafted blooms prepared exclusively for your recipient.
            </p>

            <div className="mt-8 flex justify-center">
              <Magnet strength={0.2}>
                <Link
                  to="/custom-bouquet"
                  className="inline-flex items-center gap-2.5 whitespace-nowrap rounded-full bg-[#C2185B] px-7 py-3.5 text-xs font-medium tracking-wide text-white shadow-[0_14px_32px_rgba(194,24,91,0.28)] transition-colors hover:bg-[#512D3B] sm:text-sm"
                >
                  <Sparkles className="h-4 w-4 text-[#F8C8DC]" />
                  <span>Personalize Your Gift</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Magnet>
            </div>
          </div>

          {/* Scroll-Controlled Masked Keepsake Product Showcase Tray */}
          <div
            ref={memoriesRevealRef}
            className="rounded-[2.25rem] border border-[#D88CA0]/35 bg-[#FFF9FB]/90 p-5 shadow-[0_32px_80px_rgba(81,45,59,0.12)] backdrop-blur-[2px] sm:p-8 lg:p-10"
          >
            <div className="grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-4">
              {personalizedProducts.map((product, idx) => (
                <MaskReveal key={product.id} delay={idx * 0.08}>
                  <ProductCard product={product} />
                </MaskReveal>
              ))}
            </div>
          </div>
        </div>
      </CinematicVideoSection>

      {/* ===================================================================== */}
      {/* CHAPTER 05 — CREATE SOMETHING BEAUTIFUL (FLOATING LUXURY GIFT BOX)    */}
      {/* ===================================================================== */}
      <section className="relative overflow-hidden py-24 lg:py-32">
        <ChapterRibbonBridge side="right" className="-top-10" />

        <div className="relative z-20 mx-auto max-w-[1380px] px-5 sm:px-8">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            {/* Left Floating 3D-Perspective Luxury Gift Box Sculpture */}
            <div className="relative flex flex-col items-center lg:col-span-5">
              <div className="relative w-full max-w-md">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-6 rounded-full bg-radial from-[#F8C8DC]/55 via-[#FCE4EC]/30 to-transparent blur-2xl"
                />
                <TiltedCard maxTilt={8} glare={false} className="relative z-10 p-4">
                  <img
                    ref={giftBoxRef}
                    src={CINEMATIC_ASSETS.giftBox}
                    alt="Handcrafted luxury white keepsake gift box tied with pink satin ribbon"
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="mx-auto w-full max-w-[380px] object-contain drop-shadow-[0_32px_48px_rgba(81,45,59,0.2)] will-change-transform"
                  />
                </TiltedCard>
              </div>
              <p className="mt-2 font-script text-2xl text-[#C2185B]">
                Wrapped by hand, sealed with satin
              </p>
              <p className="mt-1 text-center text-xs text-[#512D3B]/65">
                Every bespoke order is confirmed personally before crafting begins.
              </p>
            </div>

            {/* Right Interactive Custom Bouquet Atelier */}
            <div className="lg:col-span-7">
              <div className="flex items-center gap-3 text-xs font-medium tracking-[0.24em] text-[#C2185B] uppercase">
                <span>Chapter 05</span>
                <span className="h-px w-10 bg-[#D4AF37]" aria-hidden="true" />
                <span>Create Something Beautiful</span>
              </div>
              <SplitText
                as="h2"
                inView
                text="Compose a bespoke bouquet in minutes"
                className="mt-3 font-editorial text-4xl font-semibold leading-[1.06] text-[#512D3B] [text-wrap:balance] sm:text-5xl"
              />
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#512D3B]/78 sm:text-base">
                Select your floral or chocolate foundation, signature Korean paper palette, and occasion—then add chocolates, Polaroids, or a vintage handwritten letter in our Custom Studio.
              </p>

              <div className="mt-8 space-y-6 border-y border-[#D88CA0]/28 py-7">
                <div>
                  <span className="block text-[11px] font-medium tracking-[0.2em] text-[#512D3B]/70 uppercase">
                    01. Foundation Style
                  </span>
                  <div className="mt-3 flex flex-wrap gap-2.5">
                    {CUSTOM_BASE_STYLES.slice(0, 4).map((style) => (
                      <button
                        key={style.id}
                        type="button"
                        onClick={() => setTeaserStyle(style.id)}
                        className={`rounded-full px-4 py-2 text-xs font-medium transition-all ${
                          teaserStyle === style.id
                            ? 'bg-[#512D3B] text-[#FFF9FB] shadow-sm'
                            : 'border border-[#D88CA0]/45 bg-white text-[#512D3B] hover:border-[#C2185B]'
                        }`}
                      >
                        {style.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-[11px] font-medium tracking-[0.2em] text-[#512D3B]/70 uppercase">
                    02. Wrapping Palette
                  </span>
                  <div className="mt-3 flex flex-wrap gap-2.5">
                    {WRAP_PALETTES.map((w) => (
                      <button
                        key={w.name}
                        type="button"
                        onClick={() => setTeaserWrap(w.name)}
                        className={`flex items-center gap-2 rounded-full border px-4 py-2 text-xs transition-all ${
                          teaserWrap === w.name
                            ? 'border-[#C2185B] bg-[#FCE4EC]/75 font-medium text-[#512D3B]'
                            : 'border-[#D88CA0]/35 bg-white text-[#512D3B]/80 hover:border-[#C2185B]'
                        }`}
                      >
                        <span
                          className="h-3.5 w-3.5 rounded-full border"
                          style={{ backgroundColor: w.swatch, borderColor: w.ring }}
                        />
                        <span>{w.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-[11px] font-medium tracking-[0.2em] text-[#512D3B]/70 uppercase">
                    03. Occasion
                  </span>
                  <div className="mt-3 flex flex-wrap gap-2.5">
                    {['Birthday', 'Anniversary', 'Best Friend', 'Just Because'].map((occ) => (
                      <button
                        key={occ}
                        type="button"
                        onClick={() => setTeaserOccasion(occ)}
                        className={`rounded-full px-4 py-2 text-xs transition-all ${
                          teaserOccasion === occ
                            ? 'bg-[#C2185B] font-medium text-white'
                            : 'border border-[#D88CA0]/40 bg-white text-[#512D3B]/80 hover:border-[#512D3B]'
                        }`}
                      >
                        {occ}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Estimate + Magnetic Launch CTA */}
              <div className="mt-7 flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-center">
                <div>
                  <p className="text-[11px] tracking-[0.2em] text-[#512D3B]/65 uppercase">
                    Starting Atelier Estimate
                  </p>
                  <p className="mt-1 font-editorial text-4xl font-semibold text-[#512D3B] tabular-nums">
                    {formatINR(selectedStyleObj.price)}
                  </p>
                </div>

                <Magnet strength={0.2}>
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        `/custom-bouquet?style=${encodeURIComponent(teaserStyle)}&wrap=${encodeURIComponent(
                          teaserWrap
                        )}&occasion=${encodeURIComponent(teaserOccasion)}`
                      )
                    }
                    className="inline-flex items-center gap-2.5 rounded-full bg-[#C2185B] px-8 py-4 text-sm font-medium text-white shadow-[0_14px_34px_rgba(194,24,91,0.26)] transition-colors hover:bg-[#512D3B]"
                  >
                    <span>Open Custom Bouquet Studio</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </Magnet>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* CHAPTER 06 — DISCOVER YOUR PERFECT GIFT (FLOWING MENU + STUDIO STORY) */}
      {/* ===================================================================== */}
      <section className="relative border-t border-[#D88CA0]/25 bg-[#FFF4F8]/80 py-24 lg:py-32">
        <div className="mx-auto max-w-[1380px] px-5 sm:px-8">
          <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <div className="flex items-center gap-3 text-xs font-medium tracking-[0.24em] text-[#C2185B] uppercase">
                <span>Chapter 06</span>
                <span className="h-px w-10 bg-[#D4AF37]" aria-hidden="true" />
                <span>Discover Your Perfect Gift</span>
              </div>
              <SplitText
                as="h2"
                inView
                text="Curated by moment & emotion"
                className="mt-3 font-editorial text-4xl font-semibold leading-[1.05] text-[#512D3B] [text-wrap:balance] sm:text-5xl"
              />
            </div>

            <Link
              to="/collections"
              className="inline-flex items-center gap-2 border-b border-[#512D3B]/40 pb-1 text-sm font-medium text-[#512D3B] transition-colors hover:border-[#C2185B] hover:text-[#C2185B]"
            >
              <span>Browse all collections</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {/* React Bits-Inspired Interactive Flowing Menu */}
          <div className="mt-14">
            <FlowingMenu items={flowingOccasionItems} />
          </div>

          {/* Official Studio Crest & Editorial Philosophy */}
          <div className="mt-24 grid grid-cols-1 items-center gap-12 border-t border-[#D88CA0]/25 pt-20 md:grid-cols-12">
            <div className="flex justify-center md:col-span-5">
              <div className="relative flex items-center justify-center rounded-full border border-[#D4AF37]/45 bg-[#FFF9FB] p-6 shadow-[0_24px_60px_rgba(81,45,59,0.09)]">
                <img
                  src={BRAND.logo}
                  alt="The Bouquet Studio 30 Official Brand Crest"
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="h-52 w-52 rounded-full object-contain sm:h-64 sm:w-64"
                />
              </div>
            </div>

            <div className="md:col-span-7">
              <p className="font-script text-3xl text-[#C2185B]">{BRAND.tagline}</p>
              <h2 className="mt-2 font-editorial text-4xl font-semibold leading-tight text-[#512D3B] sm:text-5xl">
                Slow craft, wrapped like an heirloom
              </h2>
              <p className="mt-5 text-sm leading-relaxed text-[#512D3B]/80 sm:text-base">
                {BRAND.name} was founded on a quiet conviction: thoughtful gifting should never feel factory-packed. Every arrangement—whether a velvety forever lily trio, a golden-topped birthday hamper, or a Polaroid memories bouquet—is crafted by hand to order.
              </p>
              <p className="mt-4 text-sm leading-relaxed text-[#512D3B]/80 sm:text-base">
                We obsess over paper texture, satin ribbon drape, colour harmony, and protective boxing so your parcel arrives ready to gift straight from the studio.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-6">
                <Link
                  to="/about"
                  className="inline-flex items-center gap-2 text-sm font-medium text-[#C2185B] underline-offset-4 hover:underline"
                >
                  <span>Read our full studio story</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <a
                  href={BRAND.instagramUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 text-sm font-medium text-[#512D3B] underline-offset-4 hover:text-[#C2185B] hover:underline"
                >
                  <Instagram className="h-4 w-4 text-[#C2185B]" />
                  <span>{BRAND.instagramHandle}</span>
                </a>
              </div>
            </div>
          </div>

          {/* Studio Instagram Exhibition Strip */}
          <div className="mt-20">
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-[11px] font-medium tracking-[0.22em] text-[#C2185B] uppercase">
                  Studio Journal
                </p>
                <h3 className="mt-1 font-editorial text-3xl font-semibold text-[#512D3B]">
                  From {BRAND.instagramHandle}
                </h3>
              </div>
              <a
                href={BRAND.instagramUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-[#C2185B]/40 bg-[#FFF9FB] px-5 py-2.5 text-xs font-medium text-[#C2185B] transition-colors hover:bg-[#C2185B] hover:text-white"
              >
                <Instagram className="h-4 w-4" />
                <span>Follow Studio Updates</span>
              </a>
            </div>

            <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              {instagramGallery.map((item) => (
                <a
                  key={item.id}
                  href={BRAND.instagramUrl}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`View ${item.name} on Instagram ${BRAND.instagramHandle}`}
                  className="group relative aspect-[4/5] overflow-hidden rounded-2xl border border-[#D88CA0]/25 bg-[#FCE4EC]/30"
                >
                  <img
                    src={item.image}
                    alt={item.name}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-108"
                  />
                  <div className="absolute inset-0 flex items-end bg-gradient-to-t from-[#512D3B]/72 via-transparent to-transparent p-3.5 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
                    <span className="line-clamp-1 text-[11px] font-medium text-white">
                      {item.name}
                    </span>
                  </div>
                </a>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* SIGNATURE INTERACTIVE 3D GIFT UNBOXING                                */}
      {/* ===================================================================== */}
      <GiftUnboxingSection />

      {/* ===================================================================== */}
      {/* CHAPTER 07 — THE HEART BEHIND EVERY BLOOM (FOUNDER SPOTLIGHT)         */}
      {/* ===================================================================== */}
      <FounderSpotlightSection />
    </div>
  );
}
