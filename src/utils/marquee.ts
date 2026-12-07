export const DEFAULT_MARQUEE_SPEED_PX_PER_SEC = 30;
export const MIN_MARQUEE_SPEED_PX_PER_SEC = 25;
export const MAX_MARQUEE_SPEED_PX_PER_SEC = 35;

/**
 * Ensures marquee speed stays positive and finite, defaulting to 30 px/s.
 */
export function resolveMarqueeSpeed(
  speedPxPerSec: number = DEFAULT_MARQUEE_SPEED_PX_PER_SEC
): number {
  if (!Number.isFinite(speedPxPerSec) || speedPxPerSec <= 0) {
    return DEFAULT_MARQUEE_SPEED_PX_PER_SEC;
  }
  return speedPxPerSec;
}

/**
 * Computes full-loop animation duration (in seconds) from measured content width
 * and target linear speed in pixels per second.
 */
export function calculateMarqueeDuration(
  unitWidthPx: number,
  speedPxPerSec: number = DEFAULT_MARQUEE_SPEED_PX_PER_SEC
): number {
  if (!Number.isFinite(unitWidthPx) || unitWidthPx <= 0) return 0;
  if (!Number.isFinite(speedPxPerSec) || speedPxPerSec <= 0) return 0;
  return unitWidthPx / speedPxPerSec;
}

/**
 * Formats CSS animation-duration string from measured single-set width.
 */
export function formatMarqueeDurationCss(
  unitWidthPx: number,
  speedPxPerSec: number = DEFAULT_MARQUEE_SPEED_PX_PER_SEC
): string | undefined {
  const seconds = calculateMarqueeDuration(unitWidthPx, speedPxPerSec);
  if (seconds <= 0) return undefined;
  return `${seconds.toFixed(3)}s`;
}
