import { useCallback, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { prefersReducedMotion } from './webglUtils';
import { CINEMATIC_ASSETS } from '../motion/SignatureRibbonAndPetals';

const BRAND_INTRO_VIDEO_SRC = '/videos/brand-intro.mp4';

/**
 * Full-screen brand introduction video overlay (/videos/brand-intro.mp4).
 * Plays once per session on `/`, preloads the homepage hero video in the background,
 * locks background scrolling while active, and crossfades seamlessly into the homepage.
 */
export function CinematicIntro({
  visible,
  onComplete,
}: {
  visible: boolean;
  onComplete: () => void;
}) {
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const completedRef = useRef(false);

  const finishIntro = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  }, [onComplete]);

  // Respect reduced-motion accessibility preferences
  useEffect(() => {
    if (!visible || !reducedMotion) return;
    const t = window.setTimeout(finishIntro, 150);
    return () => window.clearTimeout(t);
  }, [visible, reducedMotion, finishIntro]);

  // Lock background scrolling during the intro and restore immediately afterward
  useEffect(() => {
    if (!visible) return;
    completedRef.current = false;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [visible]);

  // Trigger muted autoplay & guarantee homepage never stays blocked if video stalls
  useEffect(() => {
    if (!visible || reducedMotion) return;
    const el = videoRef.current;
    if (el) {
      el.play().catch(() => {
        // Autoplay blocked by browser policy -> gracefully transition to homepage
        finishIntro();
      });
    }
    const safetyTimer = window.setTimeout(finishIntro, 12000);
    return () => window.clearTimeout(safetyTimer);
  }, [visible, reducedMotion, finishIntro]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="cinematic-intro"
          initial={{ opacity: 1 }}
          exit={{
            opacity: 0,
            filter: reducedMotion ? 'none' : 'blur(8px)',
            scale: reducedMotion ? 1 : 1.02,
            transition: {
              duration: reducedMotion ? 0.25 : 0.95,
              ease: [0.22, 1, 0.36, 1],
            },
          }}
          className="fixed inset-0 z-[100] h-[100dvh] w-full overflow-hidden bg-[#FFF9FB]"
          role="dialog"
          aria-modal="true"
          aria-label="The Bouquet Studio 30 Brand Introduction"
        >
          {/* Preload existing homepage hero video silently while intro plays */}
          <video
            src={CINEMATIC_ASSETS.heroVideo}
            preload="auto"
            muted
            playsInline
            aria-hidden="true"
            className="pointer-events-none absolute h-0 w-0 opacity-0"
          />

          {/* Full-screen brand introduction video (no controls, no loop, no extra overlays) */}
          {!reducedMotion && (
            <video
              ref={videoRef}
              src={BRAND_INTRO_VIDEO_SRC}
              autoPlay
              muted
              playsInline
              preload="auto"
              controls={false}
              disablePictureInPicture
              onEnded={finishIntro}
              onError={finishIntro}
              className="h-full w-full object-cover"
            />
          )}

          {/* Minimal, elegant Skip Intro button at bottom-right */}
          <button
            type="button"
            onClick={finishIntro}
            aria-label="Skip brand introduction"
            className="fixed bottom-6 right-6 z-30 rounded-full border border-white/45 bg-[#512D3B]/45 px-5 py-2 text-[11px] font-medium tracking-[0.22em] text-[#FFF9FB] uppercase backdrop-blur-md transition-colors hover:border-[#F8C8DC] hover:bg-[#512D3B]/70 sm:bottom-8 sm:right-8"
          >
            Skip Intro
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
