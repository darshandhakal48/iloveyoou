import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CORE_LANG_COUNT,
  computePortraitFeather,
  deserializeSampledGrid,
  deterministicJitter,
  getRecommendedGridCols,
  getTargetActiveCellCount,
  rgbToLuma,
  sampleImageDataToGrid,
  serializeSampledGrid,
  shapePortraitLuma,
} from './portraitSampler';

test('recommended cols stay within 110–140 and targets stay inside 3,000–7,000', () => {
  for (const w of [320, 390, 440, 488, 600]) {
    const cols = getRecommendedGridCols(w);
    const target = getTargetActiveCellCount(w);
    assert.ok(cols >= 110 && cols <= 140, `cols=${cols} out of range for w=${w}`);
    assert.ok(target >= 3000 && target <= 7000, `target=${target} out of range for w=${w}`);
  }
});

test('feathering preserves center portrait and fades outer corners cleanly', () => {
  assert.equal(computePortraitFeather(0.5, 0.45), 1);
  assert.equal(computePortraitFeather(0.0, 0.0), 0);
  assert.ok(computePortraitFeather(0.02, 0.02) < 0.2);
  assert.ok(computePortraitFeather(0.98, 0.98) < 0.2);
  assert.ok(computePortraitFeather(0.5, 0.99) < 0.35);
});

test('luminance conversion and unsharp contrast shaping sharpen edges', () => {
  assert.equal(rgbToLuma(0, 0, 0), 0);
  assert.ok(Math.abs(rgbToLuma(255, 255, 255) - 1) < 0.001);

  const brightEdge = shapePortraitLuma(0.65, 0.45, 1.45);
  const flatMid = shapePortraitLuma(0.65, 0.65, 1.45);
  assert.ok(brightEdge > flatMid, 'Bright edges should be sharpened above flat regions');
  assert.ok(brightEdge <= 1 && brightEdge >= 0);

  const darkEdge = shapePortraitLuma(0.25, 0.55, 1.45);
  assert.ok(darkEdge < 0.25, 'Dark features like eyes/lashes should deepen on contrast boost');
});

test('deterministic jitter is reproducible and bounded in [0, 1)', () => {
  const a = deterministicJitter(42, 77);
  const b = deterministicJitter(42, 77);
  const c = deterministicJitter(43, 77);
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.ok(a >= 0 && a < 1);
});

test('sampleImageDataToGrid produces aspect-matched cells with valid fields and serializes losslessly', () => {
  const width = 120;
  const height = 160;
  const pixels = new Uint8ClampedArray(width * height * 4);

  // Draw a synthetic portrait silhouette with bright face ellipse and dark eye spots.
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      const dx = (x - width / 2) / (width * 0.36);
      const dy = (y - height * 0.48) / (height * 0.42);
      const inside = dx * dx + dy * dy <= 1;
      if (!inside) {
        pixels[idx + 3] = 0;
        continue;
      }

      const eyeL = Math.hypot(x - width * 0.42, y - height * 0.34) < 5;
      const eyeR = Math.hypot(x - width * 0.58, y - height * 0.34) < 5;
      const base = eyeL || eyeR ? 28 : 210;
      pixels[idx] = base;
      pixels[idx + 1] = eyeL || eyeR ? 24 : 178;
      pixels[idx + 2] = eyeL || eyeR ? 22 : 162;
      pixels[idx + 3] = 255;
    }
  }

  const grid = sampleImageDataToGrid(pixels, width, height, {
    source: '/assets/aistudio/1000155296_88a45455.png',
    cols: 112,
    targetActiveCells: 4800,
    languageCount: CORE_LANG_COUNT,
  });

  assert.equal(grid.cols, 112);
  assert.ok(grid.rows > grid.cols, '3:4 portrait must have more rows than cols');
  assert.ok(grid.activeWordCount > 2500 && grid.activeWordCount <= 5200);
  assert.equal(grid.activeWordCount, grid.cells.length);
  assert.equal(grid.languageCount, 52);

  for (const cell of grid.cells.slice(0, 100)) {
    assert.ok(cell.x >= 0 && cell.x <= 1);
    assert.ok(cell.y >= 0 && cell.y <= 1);
    assert.ok(cell.luma >= 0 && cell.luma <= 1);
    assert.ok(cell.langIndex >= 0 && cell.langIndex < 52);
    assert.ok(cell.jitter >= 0 && cell.jitter < 1);
  }

  // Round-trip sessionStorage serialization check.
  const json = serializeSampledGrid(grid);
  const restored = deserializeSampledGrid(json);
  assert.ok(restored);
  assert.equal(restored.activeWordCount, grid.activeWordCount);
  assert.equal(restored.cols, grid.cols);
  assert.equal(restored.rows, grid.rows);
  assert.equal(restored.languageCount, 52);
});
