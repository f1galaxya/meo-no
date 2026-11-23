import { describe, expect, it } from 'vitest';
import {
  ATTACK_CUTSCENE_DURATION_SEC,
  generateLightningPolyline,
  getAttackCutscenePhase,
} from './attackCutscene3d.ts';

describe('Full-screen Attack Cutscene 3D helpers', () => {
  it('maps elapsed time cleanly across ascent, charge, unleash, and outro phases', () => {
    const start = getAttackCutscenePhase(0);
    expect(start.phase).toBe('ascent');
    expect(start.phaseProgress).toBe(0);
    expect(start.overallProgress).toBe(0);

    const ascentMid = getAttackCutscenePhase(0.325);
    expect(ascentMid.phase).toBe('ascent');
    expect(ascentMid.phaseProgress).toBeCloseTo(0.5, 4);

    const chargeMid = getAttackCutscenePhase(0.975);
    expect(chargeMid.phase).toBe('charge');
    expect(chargeMid.phaseProgress).toBeCloseTo(0.5, 4);

    const unleashMid = getAttackCutscenePhase(1.7);
    expect(unleashMid.phase).toBe('unleash');
    expect(unleashMid.phaseProgress).toBeCloseTo(0.5, 4);

    const outroMid = getAttackCutscenePhase(2.275);
    expect(outroMid.phase).toBe('outro');
    expect(outroMid.phaseProgress).toBeCloseTo(0.5, 4);

    const negative = getAttackCutscenePhase(-3);
    expect(negative.phase).toBe('ascent');
    expect(negative.phaseProgress).toBe(0);
    expect(negative.overallProgress).toBe(0);

    const overflow = getAttackCutscenePhase(ATTACK_CUTSCENE_DURATION_SEC + 10);
    expect(overflow.phase).toBe('outro');
    expect(overflow.phaseProgress).toBe(1);
    expect(overflow.overallProgress).toBe(1);
  });

  it('generates deterministic lightning polylines preserving exact endpoints', () => {
    const start: [number, number] = [10, 20];
    const end: [number, number] = [310, 420];

    const boltA = generateLightningPolyline(start, end, 10, 32, 42);
    const boltASameSeed = generateLightningPolyline(start, end, 10, 32, 42);
    const boltB = generateLightningPolyline(start, end, 10, 32, 99);

    expect(boltA).toHaveLength(11);
    expect(boltA[0]).toEqual(start);
    expect(boltA[boltA.length - 1]).toEqual(end);
    expect(boltA).toEqual(boltASameSeed);
    expect(boltA).not.toEqual(boltB);

    for (const [x, y] of boltA) {
      expect(Number.isFinite(x)).toBe(true);
      expect(Number.isFinite(y)).toBe(true);
    }

    // Segments < 1 clamp gracefully to 1 segment (2 endpoints)
    const minBolt = generateLightningPolyline(start, end, 0, 20, 1);
    expect(minBolt).toEqual([start, end]);
  });
});
