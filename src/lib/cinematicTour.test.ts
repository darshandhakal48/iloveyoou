import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CINEMATIC_CYCLE_MS,
  CINEMATIC_SEQUENCE,
  evaluateCinematicTour,
  smootherstep,
} from './cinematicTour';

test('CINEMATIC_SEQUENCE includes only portrait, eye, lips, and neck (never hair or ring)', () => {
  const ids = CINEMATIC_SEQUENCE.map((s) => s.id);
  assert.deepEqual(ids, ['portrait', 'eye', 'lips', 'neck']);
  assert.equal(ids.includes('hair' as never), false);
  assert.equal(ids.includes('ring' as never), false);
});

test('smootherstep hits 0, 0.5, and 1 monotonically with smooth ends', () => {
  assert.equal(smootherstep(0), 0);
  assert.equal(smootherstep(0.5), 0.5);
  assert.equal(smootherstep(1), 1);
  assert.ok(smootherstep(0.1) < 0.02);
  assert.ok(smootherstep(0.9) > 0.98);
});

test('evaluateCinematicTour visits eye, lips, and neck continuously and loops cleanly', () => {
  const seen = new Set<string>();
  const samples = 120;
  let prevAnchorX = evaluateCinematicTour(0).anchorX;
  let prevZoom = evaluateCinematicTour(0).zoom;

  for (let i = 0; i <= samples; i += 1) {
    const t = (CINEMATIC_CYCLE_MS * i) / samples;
    const s = evaluateCinematicTour(t);
    seen.add(s.stopId);
    assert.ok(s.zoom >= 1.0 && s.zoom <= 3.5, `unexpected zoom ${s.zoom}`);
    assert.ok(s.bloomStrength >= 0 && s.bloomStrength <= 1.01);
    assert.ok(
      Math.abs(s.anchorX - prevAnchorX) < 0.05,
      `jump detected in anchorX at t=${t}: ${prevAnchorX} -> ${s.anchorX}`
    );
    assert.ok(
      Math.abs(s.zoom - prevZoom) < 0.65,
      `jump detected in zoom at t=${t}: ${prevZoom} -> ${s.zoom}`
    );
    prevAnchorX = s.anchorX;
    prevZoom = s.zoom;
  }

  assert.ok(seen.has('portrait'));
  assert.ok(seen.has('eye'));
  assert.ok(seen.has('lips'));
  assert.ok(seen.has('neck'));
});
