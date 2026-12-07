export interface UnboxingStageState {
  progress: number;
  stageIndex: 1 | 2 | 3 | 4 | 5;
  stageLabel: string;
  /** 0..1 entrance glide of the closed gift box (0–20%) */
  boxReveal: number;
  /** 0..1 untying & separation of satin ribbon and bow (20–40%) */
  ribbonOpen: number;
  /** 0..1 lift & backward tilt of detachable lid (40–60%) */
  lidOpen: number;
  /** 0..1 blooms, rose petals & gold particles emerging from inside (60–80%) */
  bloomReveal: number;
  /** 0..1 final heading, supporting copy & CTA reveal (80–100%) */
  ctaReveal: number;
  /** Derived transforms for Three.js scene choreography */
  transforms: {
    boxY: number;
    boxScale: number;
    bowY: number;
    bowScale: number;
    ribbonSpread: number;
    ribbonOpacity: number;
    lidY: number;
    lidZ: number;
    lidRotX: number;
    floralY: number;
    floralScale: number;
    petalProgress: number;
    particleProgress: number;
    innerGlowIntensity: number;
    cameraShiftX: number;
    cameraY: number;
    cameraZ: number;
    cameraYaw: number;
  };
}

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function smoothstep01(t: number): number {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}

export function smoothRange(progress: number, start: number, end: number): number {
  if (end <= start) return progress >= end ? 1 : 0;
  return smoothstep01((progress - start) / (end - start));
}

const STAGE_LABELS: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: '01 · Sealed Keepsake',
  2: '02 · Blush Satin Unties',
  3: '03 · Pearl Lid Lifts',
  4: '04 · Forever Blooms Emerge',
  5: '05 · Ready to Personalize',
};

export function getUnboxingStageIndex(progress: number): 1 | 2 | 3 | 4 | 5 {
  const p = clamp01(progress);
  if (p < 0.2) return 1;
  if (p < 0.4) return 2;
  if (p < 0.6) return 3;
  if (p < 0.8) return 4;
  return 5;
}

/**
 * Pure deterministic scroll-choreography solver for the 5-stage 3D gift unboxing:
 * 0–20%  : Reveal closed gift box with gentle camera glide
 * 20–40% : Gradually untie & separate satin ribbon and bow
 * 40–60% : Slowly lift & rotate the detachable lid
 * 60–80% : Reveal flowers, floating rose petals & champagne-gold particles
 * 80–100%: Shift framing & reveal final editorial headline and CTAs
 */
export function computeUnboxingStageState(rawProgress: number): UnboxingStageState {
  const p = clamp01(rawProgress);
  const stageIndex = getUnboxingStageIndex(p);

  const boxReveal = smoothRange(p, 0.0, 0.2);
  const ribbonOpen = smoothRange(p, 0.2, 0.4);
  const lidOpen = smoothRange(p, 0.4, 0.6);
  const bloomReveal = smoothRange(p, 0.6, 0.8);
  const ctaReveal = smoothRange(p, 0.72, 0.82);

  // Subtle camera shift during the final 80-100% stage so the open box sits cleanly
  // opposite the editorial typography on desktop without clipping.
  const desktopShift = smoothRange(p, 0.72, 0.88);

  return {
    progress: p,
    stageIndex,
    stageLabel: STAGE_LABELS[stageIndex],
    boxReveal,
    ribbonOpen,
    lidOpen,
    bloomReveal,
    ctaReveal,
    transforms: {
      boxY: -0.22 + boxReveal * 0.22 - bloomReveal * 0.06,
      boxScale: 0.88 + boxReveal * 0.12,
      bowY: ribbonOpen * 0.62 + lidOpen * 0.35,
      bowScale: Math.max(0.001, 1 - ribbonOpen * 0.88),
      ribbonSpread: ribbonOpen * 0.28,
      ribbonOpacity: Math.max(0, 1 - ribbonOpen * 1.15),
      lidY: lidOpen * 1.48,
      lidZ: -lidOpen * 1.12,
      lidRotX: -lidOpen * 0.78,
      floralY: -0.34 + bloomReveal * 0.68,
      floralScale: 0.4 + bloomReveal * 0.76,
      petalProgress: bloomReveal,
      particleProgress: smoothRange(p, 0.56, 0.86),
      innerGlowIntensity: lidOpen * 0.55 + bloomReveal * 1.35,
      cameraShiftX: desktopShift * 1.12,
      cameraY: 2.48 - boxReveal * 0.24 + lidOpen * 0.16 + bloomReveal * 0.2,
      cameraZ: 6.25 - boxReveal * 0.8 + lidOpen * 0.24 + desktopShift * 0.32,
      cameraYaw: -0.26 + boxReveal * 0.26 - ribbonOpen * 0.1 + bloomReveal * 0.08,
    },
  };
}
