import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Pause, Play } from 'lucide-react';
import { prefersReducedMotion } from '../three/webglUtils';
import {
  resolveVideoPreloadMode,
  shouldLoadCinematicVideo,
  shouldPlayCinematicVideo,
} from '../../utils/videoPlayback';

gsap.registerPlugin(ScrollTrigger);

export interface CinematicVideoSectionProps {
  id?: string;
  testId?: string;
  ariaLabel: string;
  videoSrc: string;
  posterSrc: string;
  posterAlt: string;
  controlLabel: string;
  controlVariant?: 'dark' | 'light';
  loop?: boolean;
  objectPositionClass?: string;
  mediaOpacityClass?: string;
  scrimClassName?: string;
  topBridgeClassName?: string;
  bottomBridgeClassName?: string;
  sectionClassName?: string;
  enableScrollScale?: boolean;
  decorations?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Intelligent viewport-aware cinematic video backdrop section.
 * - Lazy-loads video source when approaching the viewport (preload="metadata")
 * - Plays muted inline video strictly while intersecting viewport and browser tab is active
 * - Pauses automatically when outside viewport or backgrounded
 * - Falls back cleanly to static WebP poster on error, unsupported autoplay, or reduced motion
 * - Exposes an accessible Pause/Play toggle for keyboard and touch users
 */
export function CinematicVideoSection({
  id,
  testId,
  ariaLabel,
  videoSrc,
  posterSrc,
  posterAlt,
  controlLabel,
  controlVariant = 'light',
  loop = true,
  objectPositionClass = 'object-center',
  mediaOpacityClass = 'opacity-100',
  scrimClassName = 'bg-gradient-to-b from-[#FFF9FB]/75 via-[#FFF9FB]/55 to-[#FFF9FB]/85',
  topBridgeClassName,
  bottomBridgeClassName,
  sectionClassName = '',
  enableScrollScale = true,
  decorations,
  children,
}: CinematicVideoSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const mediaWrapRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const [reducedMotion, setReducedMotion] = useState(() => prefersReducedMotion());
  const [hasEnteredPreloadZone, setHasEnteredPreloadZone] = useState(false);
  const [isIntersecting, setIsIntersecting] = useState(false);
  const [isTabHidden, setIsTabHidden] = useState(
    () => typeof document !== 'undefined' && document.hidden
  );
  const [isUserPaused, setIsUserPaused] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [isActuallyPlaying, setIsActuallyPlaying] = useState(false);

  // Respect runtime changes to prefers-reduced-motion
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReducedMotion(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Pause automatically when browser tab becomes inactive
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibilityChange = () => setIsTabHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  // Lazy-load observer (mounts <source> with preload="metadata" before scroll arrival)
  // + active viewport observer (plays strictly while visible)
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setHasEnteredPreloadZone(true);
      setIsIntersecting(true);
      return;
    }

    const preloadObserver = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setHasEnteredPreloadZone(true);
          preloadObserver.disconnect();
        }
      },
      { rootMargin: '400px 0px', threshold: 0 }
    );

    const activeObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setIsIntersecting(entry.isIntersecting);
        if (entry.isIntersecting) {
          setHasEnteredPreloadZone(true);
        }
      },
      { threshold: 0.12 }
    );

    preloadObserver.observe(el);
    activeObserver.observe(el);

    return () => {
      preloadObserver.disconnect();
      activeObserver.disconnect();
    };
  }, []);

  const shouldLoad = shouldLoadCinematicVideo({
    hasEnteredPreloadZone,
    isReducedMotion: reducedMotion,
    hasError,
  });

  const shouldPlay = shouldPlayCinematicVideo({
    isIntersecting,
    isTabHidden,
    isReducedMotion: reducedMotion,
    isUserPaused,
    hasError,
  });

  const preloadMode = resolveVideoPreloadMode('chapter', hasEnteredPreloadZone);

  // Sync HTMLVideoElement play/pause state smoothly
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !shouldLoad) return;

    video.muted = true;
    video.playsInline = true;

    if (shouldPlay) {
      const playPromise = video.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => setIsActuallyPlaying(true))
          .catch(() => {
            // Autoplay blocked cleanly: poster background remains visible
            setIsActuallyPlaying(false);
          });
      }
    } else {
      if (!video.paused) {
        video.pause();
      }
      setIsActuallyPlaying(false);
    }
  }, [shouldLoad, shouldPlay]);

  // Subtle scroll-controlled background scaling & depth movement
  useEffect(() => {
    if (!enableScrollScale || reducedMotion || !sectionRef.current || !mediaWrapRef.current) return;
    if (window.innerWidth < 768) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        mediaWrapRef.current,
        { scale: 1.09, yPercent: -3 },
        {
          scale: 1.015,
          yPercent: 3,
          ease: 'none',
          scrollTrigger: {
            trigger: sectionRef.current,
            start: 'top bottom',
            end: 'bottom top',
            scrub: true,
          },
        }
      );
    }, sectionRef);

    return () => ctx.revert();
  }, [enableScrollScale, reducedMotion]);

  const toggleUserPause = () => {
    setIsUserPaused((prev) => !prev);
  };

  return (
    <section
      ref={sectionRef}
      id={id}
      aria-label={ariaLabel}
      data-testid={testId}
      data-video-loaded={shouldLoad ? 'true' : 'false'}
      data-video-active={shouldPlay ? 'true' : 'false'}
      data-video-playing={isActuallyPlaying ? 'true' : 'false'}
      data-video-paused-by-user={isUserPaused ? 'true' : 'false'}
      className={`relative scroll-mt-24 overflow-x-clip ${sectionClassName}`}
    >
      {/* Full-bleed responsive cinematic video backdrop + static WebP poster fallback */}
      <div
        ref={mediaWrapRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden will-change-transform"
      >
        <img
          src={posterSrc}
          alt={posterAlt}
          loading="lazy"
          referrerPolicy="no-referrer"
          className={`h-full w-full scale-[1.02] object-cover ${objectPositionClass} ${mediaOpacityClass}`}
        />

        {shouldLoad && (
          <video
            ref={videoRef}
            muted
            loop={loop}
            playsInline
            preload={preloadMode}
            poster={posterSrc}
            onError={() => setHasError(true)}
            onPlay={() => setIsActuallyPlaying(true)}
            onPause={() => setIsActuallyPlaying(false)}
            className={`absolute inset-0 h-full w-full scale-[1.02] object-cover transition-opacity duration-700 ${objectPositionClass} ${mediaOpacityClass} ${
              isActuallyPlaying || isIntersecting ? 'opacity-100' : 'opacity-90'
            }`}
          >
            <source src={videoSrc} type="video/mp4" />
          </video>
        )}

        {/* Measured directional scrim ensuring WCAG AA readability across moving footage */}
        <div className={`absolute inset-0 ${scrimClassName}`} />
      </div>

      {/* Continuous feathered crossfade transition bridges between adjacent chapters */}
      {topBridgeClassName && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 top-0 z-10 h-16 sm:h-20 ${topBridgeClassName}`}
        />
      )}
      {bottomBridgeClassName && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 bottom-0 z-10 h-24 sm:h-28 ${bottomBridgeClassName}`}
        />
      )}

      {/* Layered foreground cinematic particles, petals, polaroids & satin ribbons */}
      {decorations}

      {/* Accessible Pause/Play control positioned clear of the fixed site header */}
      {!reducedMotion && !hasError && (
        <div className="absolute right-4 top-28 z-30 sm:right-8 sm:top-32">
          <button
            type="button"
            onClick={toggleUserPause}
            aria-pressed={isUserPaused}
            aria-label={isUserPaused ? `Play ${controlLabel}` : `Pause ${controlLabel}`}
            className={`inline-flex h-10 items-center gap-2 rounded-full border px-3.5 text-xs font-medium backdrop-blur-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${
              controlVariant === 'dark'
                ? 'border-[#F8C8DC]/35 bg-[#241118]/70 text-[#FFF9FB] hover:border-[#D4AF37] hover:text-[#F8C8DC] focus-visible:outline-[#D4AF37]'
                : 'border-[#D88CA0]/45 bg-[#FFF9FB]/88 text-[#512D3B] hover:border-[#C2185B] hover:text-[#C2185B] focus-visible:outline-[#C2185B]'
            }`}
          >
            {isUserPaused ? (
              <>
                <Play className="h-3.5 w-3.5 fill-current" />
                <span className="hidden sm:inline">Play Scene</span>
              </>
            ) : (
              <>
                <Pause className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Pause Scene</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Primary editorial & interactive product layer */}
      <div className="relative z-20">{children}</div>
    </section>
  );
}
