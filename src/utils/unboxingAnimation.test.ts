import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clamp01,
  computeUnboxingStageState,
  getUnboxingStageIndex,
  smoothRange,
} from './unboxingAnimation';

test('clamp01 clamps out-of-range and non-finite inputs safely', () => {
  assert.equal(clamp01(-0.5), 0);
  assert.equal(clamp01(0.42), 0.42);
  assert.equal(clamp01(1.8), 1);
  assert.equal(clamp01(Number.NaN), 0);
});

test('smoothRange transitions cleanly across stage boundaries', () => {
  assert.equal(smoothRange(0.1, 0.2, 0.4), 0);
  assert.equal(smoothRange(0.2, 0.2, 0.4), 0);
  assert.ok(Math.abs(smoothRange(0.3, 0.2, 0.4) - 0.5) < 1e-12);
  assert.equal(smoothRange(0.4, 0.2, 0.4), 1);
  assert.equal(smoothRange(0.9, 0.2, 0.4), 1);
});

test('getUnboxingStageIndex maps 5 scroll phases accurately', () => {
  assert.equal(getUnboxingStageIndex(0.05), 1);
  assert.equal(getUnboxingStageIndex(0.25), 2);
  assert.equal(getUnboxingStageIndex(0.45), 3);
  assert.equal(getUnboxingStageIndex(0.65), 4);
  assert.equal(getUnboxingStageIndex(0.95), 5);
});

test('computeUnboxingStageState advances sequentially and reverses deterministically', () => {
  const closed = computeUnboxingStageState(0);
  assert.equal(closed.boxReveal, 0);
  assert.equal(closed.ribbonOpen, 0);
  assert.equal(closed.lidOpen, 0);
  assert.equal(closed.bloomReveal, 0);
  assert.equal(closed.ctaReveal, 0);
  assert.equal(closed.transforms.ribbonOpacity, 1);

  const ribbonPhase = computeUnboxingStageState(0.3);
  assert.equal(ribbonPhase.boxReveal, 1);
  assert.ok(ribbonPhase.ribbonOpen > 0 && ribbonPhase.ribbonOpen < 1);
  assert.equal(ribbonPhase.lidOpen, 0);

  const lidPhase = computeUnboxingStageState(0.5);
  assert.equal(lidPhase.ribbonOpen, 1);
  assert.ok(lidPhase.lidOpen > 0 && lidPhase.lidOpen < 1);
  assert.ok(lidPhase.transforms.lidY > 0);
  assert.ok(lidPhase.transforms.lidRotX < 0);
  assert.equal(lidPhase.bloomReveal, 0);

  const bloomPhase = computeUnboxingStageState(0.7);
  assert.equal(bloomPhase.lidOpen, 1);
  assert.ok(bloomPhase.bloomReveal > 0 && bloomPhase.bloomReveal < 1);
  assert.ok(bloomPhase.transforms.floralScale > closed.transforms.floralScale);
  assert.equal(bloomPhase.ctaReveal, 0);

  const finalReveal = computeUnboxingStageState(1.0);
  assert.equal(finalReveal.bloomReveal, 1);
  assert.equal(finalReveal.ctaReveal, 1);
  assert.ok(finalReveal.transforms.cameraShiftX > 0.5);

  // Scrolling back up returns exact initial closed state
  const reversed = computeUnboxingStageState(0);
  assert.deepEqual(reversed, closed);
});
