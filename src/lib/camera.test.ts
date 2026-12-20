import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePinchDistance,
  computePinchMidpoint,
  computeZoomColorMix,
  evaluateOpeningIntro,
  formatZoom,
  INTRO_DURATION_MS,
  MAX_ZOOM,
  MIN_ZOOM,
  panCamera,
  RESTING_CAMERA,
  zoomAtPoint,
} from './camera';

test('zoomAtPoint anchors the world point beneath the cursor and clamps bounds', () => {
  const viewW = 480;
  const viewH = 820;
  const focalX = 320;
  const focalY = 260;

  const beforeWorldX = (focalX - viewW / 2 - RESTING_CAMERA.panX) / RESTING_CAMERA.zoom;
  const beforeWorldY = (focalY - viewH / 2 - RESTING_CAMERA.panY) / RESTING_CAMERA.zoom;

  const zoomed = zoomAtPoint(RESTING_CAMERA, 3.0, focalX, focalY, viewW, viewH);
  assert.equal(zoomed.zoom, 3.0);

  const afterWorldX = (focalX - viewW / 2 - zoomed.panX) / zoomed.zoom;
  const afterWorldY = (focalY - viewH / 2 - zoomed.panY) / zoomed.zoom;

  assert.ok(Math.abs(beforeWorldX - afterWorldX) < 0.01);
  assert.ok(Math.abs(beforeWorldY - afterWorldY) < 0.01);

  assert.equal(zoomAtPoint(RESTING_CAMERA, 0.1, 240, 410, viewW, viewH).zoom, MIN_ZOOM);
  assert.equal(zoomAtPoint(RESTING_CAMERA, 20, 240, 410, viewW, viewH).zoom, MAX_ZOOM);
});

test('panCamera moves within bounded viewport limits', () => {
  const zoomed = { zoom: 2.5, panX: 0, panY: 0 };
  const panned = panCamera(zoomed, 40, -60, 480, 820);
  assert.equal(panned.panX, 40);
  assert.equal(panned.panY, -60);

  const extreme = panCamera(zoomed, 99999, -99999, 480, 820);
  assert.ok(Math.abs(extreme.panX) < 2000);
  assert.ok(Math.abs(extreme.panY) < 3000);
});

test('computeZoomColorMix activates smoothly above 2.2x zoom', () => {
  assert.equal(computeZoomColorMix(1.0), 0);
  assert.equal(computeZoomColorMix(2.2), 0);
  assert.ok(computeZoomColorMix(3.2) > 0.25 && computeZoomColorMix(3.2) < 0.85);
  assert.equal(computeZoomColorMix(5.0), 1);
});

test('opening intro starts colorful and zoomed, settles completely still, and respects reducedMotion', () => {
  const start = evaluateOpeningIntro(0, INTRO_DURATION_MS, false);
  assert.equal(start.done, false);
  assert.ok(start.zoom > 3.0);
  assert.equal(start.colorMix, 1);
  assert.equal(start.scatter, 1);

  const end = evaluateOpeningIntro(INTRO_DURATION_MS, INTRO_DURATION_MS, false);
  assert.equal(end.done, true);
  assert.equal(end.zoom, 1);
  assert.equal(end.colorMix, 0);
  assert.equal(end.scatter, 0);

  const reduced = evaluateOpeningIntro(0, INTRO_DURATION_MS, true);
  assert.equal(reduced.done, true);
  assert.equal(reduced.zoom, 1);
  assert.equal(reduced.colorMix, 0);
});

test('pinch helpers and formatZoom compute accurate values', () => {
  assert.equal(computePinchDistance({ x: 0, y: 0 }, { x: 3, y: 4 }), 5);
  assert.deepEqual(computePinchMidpoint({ x: 10, y: 20 }, { x: 30, y: 60 }), {
    x: 20,
    y: 40,
  });
  assert.equal(formatZoom(1), '1.00×');
  assert.equal(formatZoom(3.456), '3.46×');
});
