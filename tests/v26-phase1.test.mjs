import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.js';
import {isPerfectDraw, PERFECT_DRAW_START, PERFECT_DRAW_END} from '../dist/controls.js';
import {offscreenRadarAngle, estimateRoomLight} from '../dist/tracking.js';

test('V26 Phase 1: isPerfectDraw triggers cleanly inside the Kritika sweet-spot window', () => {
  assert.equal(isPerfectDraw(0.1), false);
  assert.equal(isPerfectDraw(PERFECT_DRAW_START - 0.02), false);
  assert.equal(isPerfectDraw(PERFECT_DRAW_START + 0.05), true);
  assert.equal(isPerfectDraw(PERFECT_DRAW_END - 0.02), true);
  assert.equal(isPerfectDraw(PERFECT_DRAW_END + 0.05), false);
  assert.equal(isPerfectDraw(0.25, 2.0), true);
  assert.equal(isPerfectDraw(-1), false);
  assert.equal(isPerfectDraw(NaN), false);
});

test('V26 Phase 1: offscreenRadarAngle distinguishes in-view vs left, right, and behind-camera targets', () => {
  const cam = new T.PerspectiveCamera(58, 0.5, 0.04, 50);
  cam.position.set(0, 1.54, 0);
  cam.updateMatrixWorld(true);

  assert.equal(offscreenRadarAngle(cam, new T.Vector3(0, 1.54, -5)).offscreen, false);

  const right = offscreenRadarAngle(cam, new T.Vector3(6, 1.54, -2));
  assert.equal(right.offscreen, true);
  assert.ok(right.angleDeg > 45 && right.angleDeg < 135);

  const left = offscreenRadarAngle(cam, new T.Vector3(-6, 1.54, -2));
  assert.equal(left.offscreen, true);
  assert.ok(left.angleDeg < -45 && left.angleDeg > -135);

  const behind=offscreenRadarAngle(cam,new T.Vector3(0,1.54,5));
  assert.equal(behind.offscreen,true);
  assert.equal(behind.angleDeg,90);
  assert.equal(offscreenRadarAngle(cam,new T.Vector3(-3,4,5)).angleDeg,-90);
});

test('V26 Phase 1: estimateRoomLight adapts color temperature and luminance safely', () => {
  const warmPixels = new Uint8ClampedArray(16 * 16 * 4);
  for (let i = 0; i < warmPixels.length; i += 4) {
    warmPixels[i] = 240; warmPixels[i + 1] = 175; warmPixels[i + 2] = 105; warmPixels[i + 3] = 255;
  }
  const warm = estimateRoomLight(warmPixels);
  assert.ok(warm.r > warm.b);
  assert.ok(warm.intensity > 1.3 && warm.intensity <= 1.85);

  const coolPixels = new Uint8ClampedArray(16 * 16 * 4);
  for (let i = 0; i < coolPixels.length; i += 4) {
    coolPixels[i] = 150; coolPixels[i + 1] = 190; coolPixels[i + 2] = 245; coolPixels[i + 3] = 255;
  }
  assert.ok(estimateRoomLight(coolPixels).b > estimateRoomLight(coolPixels).r);

  const fallback = estimateRoomLight(null);
  assert.ok(Number.isFinite(fallback.intensity) && fallback.intensity > 0);
});
