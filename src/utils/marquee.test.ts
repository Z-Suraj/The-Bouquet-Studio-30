import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_MARQUEE_SPEED_PX_PER_SEC,
  MIN_MARQUEE_SPEED_PX_PER_SEC,
  MAX_MARQUEE_SPEED_PX_PER_SEC,
  calculateMarqueeDuration,
  formatMarqueeDurationCss,
  resolveMarqueeSpeed,
} from './marquee';

test('default marquee speed targets calm 25-35 px/s range', () => {
  assert.ok(
    DEFAULT_MARQUEE_SPEED_PX_PER_SEC >= MIN_MARQUEE_SPEED_PX_PER_SEC &&
      DEFAULT_MARQUEE_SPEED_PX_PER_SEC <= MAX_MARQUEE_SPEED_PX_PER_SEC
  );
});

test('calculateMarqueeDuration derives exact seconds from measured content width', () => {
  assert.equal(calculateMarqueeDuration(1800, 30), 60);
  assert.equal(calculateMarqueeDuration(2751, 30), 91.7);
  assert.equal(calculateMarqueeDuration(0, 30), 0);
  assert.equal(calculateMarqueeDuration(1800, 0), 0);
});

test('formatMarqueeDurationCss and resolveMarqueeSpeed handle valid and fallback inputs', () => {
  assert.equal(formatMarqueeDurationCss(1800, 30), '60.000s');
  assert.equal(formatMarqueeDurationCss(0, 30), undefined);
  assert.equal(resolveMarqueeSpeed(28), 28);
  assert.equal(resolveMarqueeSpeed(-5), DEFAULT_MARQUEE_SPEED_PX_PER_SEC);
});
