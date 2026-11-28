import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CARD_CATALOG } from '../shared/cards.ts';
import { AVAILABLE_CARD_IMAGES } from './generatedCardImages.ts';

const CARDS_PUBLIC_DIR = path.resolve(import.meta.dirname, 'public', 'cards');

describe('Card Artwork Manifest & WebP Assets', () => {
  it('registers every catalog card type with a compact non-empty WebP file', () => {
    const validTypes = new Set(CARD_CATALOG.map((c) => c.type));
    expect(AVAILABLE_CARD_IMAGES).toEqual(validTypes);

    for (const cardType of AVAILABLE_CARD_IMAGES) {
      const webpPath = path.join(CARDS_PUBLIC_DIR, `${cardType}.webp`);
      expect(fs.existsSync(webpPath)).toBe(true);
      const stat = fs.statSync(webpPath);
      expect(stat.size).toBeGreaterThan(1024);
      expect(stat.size).toBeLessThan(150 * 1024);
    }
  });

  it('includes all 6 Style-A pilot cards and all 9 environment card artworks', () => {
    const expected = [
      'exploding',
      'defuse',
      'attack',
      'nope',
      'ritualSecretArt',
      'dawnSolarShield',
      'envBottomDraw',
      'envOpenTop',
      'envSilentValley',
      'envFrozenSanctum',
      'envHandLimit',
      'envShuffleOnDraw',
      'envDiscardTax',
      'envTripleDraw',
      'envEndlessDungeon',
    ] as const;

    for (const type of expected) {
      expect(AVAILABLE_CARD_IMAGES.has(type)).toBe(true);
    }
  });
});
