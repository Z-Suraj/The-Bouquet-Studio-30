import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveVideoPreloadMode,
  shouldLoadCinematicVideo,
  shouldPlayCinematicVideo,
} from './videoPlayback';

test('shouldPlayCinematicVideo enforces viewport, active tab, reduced motion, and user pause', () => {
  const base = {
    isIntersecting: true,
    isTabHidden: false,
    isReducedMotion: false,
    isUserPaused: false,
    hasError: false,
  };

  assert.equal(shouldPlayCinematicVideo(base), true);
  assert.equal(shouldPlayCinematicVideo({ ...base, isIntersecting: false }), false);
  assert.equal(shouldPlayCinematicVideo({ ...base, isTabHidden: true }), false);
  assert.equal(shouldPlayCinematicVideo({ ...base, isReducedMotion: true }), false);
  assert.equal(shouldPlayCinematicVideo({ ...base, isUserPaused: true }), false);
  assert.equal(shouldPlayCinematicVideo({ ...base, hasError: true }), false);
});

test('shouldLoadCinematicVideo defers loading until preload zone and skips under reduced motion', () => {
  assert.equal(
    shouldLoadCinematicVideo({
      hasEnteredPreloadZone: false,
      isReducedMotion: false,
      hasError: false,
    }),
    false
  );
  assert.equal(
    shouldLoadCinematicVideo({
      hasEnteredPreloadZone: true,
      isReducedMotion: false,
      hasError: false,
    }),
    true
  );
  assert.equal(
    shouldLoadCinematicVideo({
      hasEnteredPreloadZone: true,
      isReducedMotion: true,
      hasError: false,
    }),
    false
  );
});

test('resolveVideoPreloadMode keeps hero auto and non-hero sections metadata-lazy', () => {
  assert.equal(resolveVideoPreloadMode('hero', false), 'auto');
  assert.equal(resolveVideoPreloadMode('chapter', false), 'none');
  assert.equal(resolveVideoPreloadMode('chapter', true), 'metadata');
});
