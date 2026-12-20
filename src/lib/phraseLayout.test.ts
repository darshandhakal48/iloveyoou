import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOrderedPhraseSequence,
  layoutPhraseRows,
} from './phraseLayout';

test('buildOrderedPhraseSequence includes intact readable phrases across all 52 languages', () => {
  const units = buildOrderedPhraseSequence(14);
  const langs = new Set(units.map((u) => u.langIndex));
  assert.equal(langs.size, 52);

  const texts = new Set(units.map((u) => u.text));
  assert.ok(texts.has('I love you'));
  assert.ok(texts.has("Je t'aime"));
  assert.ok(texts.has('사랑해'));
  assert.ok(texts.has('愛してる'));
  assert.ok(texts.has('Te amo'));
  assert.ok(texts.has('Ich liebe dich'));
  assert.ok(texts.has('Ti amo'));
  assert.ok(texts.has('Eu te amo'));
  assert.ok(texts.has('أحبك'));

  // Longer sentences split into intact ordered words rather than isolated characters.
  const nepaliWords = units.filter((u) => u.language === 'Nepali').map((u) => u.text);
  assert.deepEqual(nepaliWords, ['म', 'तिमीलाई', 'माया', 'गर्छु']);
});

test('layoutPhraseRows packs non-empty phrases along horizontal baselines matching portrait alpha', () => {
  const w = 120;
  const h = 160;
  const pixels = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const dx = (x - w / 2) / (w * 0.36);
      const dy = (y - h * 0.48) / (h * 0.42);
      if (dx * dx + dy * dy <= 1) {
        const idx = (y * w + x) * 4;
        pixels[idx] = 215;
        pixels[idx + 1] = 180;
        pixels[idx + 2] = 160;
        pixels[idx + 3] = 255;
      }
    }
  }

  const measure = (text: string, fontSizePx: number) =>
    text.length * fontSizePx * 0.56;

  const layout = layoutPhraseRows(pixels, w, h, measure, {
    rows: 72,
    measureWidth: 460,
  });

  assert.equal(layout.languageCount, 52);
  assert.ok(layout.activeWordCount > 400);
  assert.equal(layout.activeWordCount, layout.phrases.length);

  // Verify placed phrases have valid luminance, RGB, and alpha fields.
  for (const p of layout.phrases.slice(0, 80)) {
    assert.ok(p.text.length >= 1);
    assert.ok(p.luma >= 0 && p.luma <= 1);
    assert.ok(p.lumaL >= 0 && p.lumaL <= 1);
    assert.ok(p.lumaR >= 0 && p.lumaR <= 1);
    assert.ok(p.alpha >= 0.14 && p.alpha <= 1);
    assert.ok(p.r >= 0 && p.r <= 255);
  }
});
