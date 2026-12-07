export interface VideoPlaybackConditions {
  isIntersecting: boolean;
  isTabHidden: boolean;
  isReducedMotion: boolean;
  isUserPaused: boolean;
  hasError: boolean;
}

export interface VideoLoadConditions {
  hasEnteredPreloadZone: boolean;
  isReducedMotion: boolean;
  hasError: boolean;
}

/**
 * Determines whether a cinematic background video should actively play.
 * Ensures videos only run while visible in the viewport, tab is active,
 * reduced motion is off, and user has not paused playback.
 */
export function shouldPlayCinematicVideo({
  isIntersecting,
  isTabHidden,
  isReducedMotion,
  isUserPaused,
  hasError,
}: VideoPlaybackConditions): boolean {
  return (
    isIntersecting &&
    !isTabHidden &&
    !isReducedMotion &&
    !isUserPaused &&
    !hasError
  );
}

/**
 * Determines whether a non-hero cinematic video should mount its <source>
 * for lazy-loading with metadata preloading.
 */
export function shouldLoadCinematicVideo({
  hasEnteredPreloadZone,
  isReducedMotion,
  hasError,
}: VideoLoadConditions): boolean {
  return hasEnteredPreloadZone && !isReducedMotion && !hasError;
}

/**
 * Returns the HTMLVideoElement preload strategy for hero vs lazy section videos.
 */
export function resolveVideoPreloadMode(
  priority: 'hero' | 'chapter',
  hasEnteredPreloadZone: boolean
): 'auto' | 'metadata' | 'none' {
  if (priority === 'hero') return 'auto';
  return hasEnteredPreloadZone ? 'metadata' : 'none';
}
