import { describe, expect, it } from 'vitest';
import { ALL_CARD_TYPES } from '../../shared/cards.ts';
import {
  getEnvImpactProfile,
  resolveEnvImpactKind,
  type EnvImpactKind,
} from './environmentFx.ts';
import { SKILLS_BY_TYPE } from './skills.ts';

const VALID_KINDS = new Set<EnvImpactKind>([
  'inferno',
  'tempest',
  'thunder',
  'eclipse',
  'vortex',
  'sanctuary',
  'oracle',
  'quake',
]);

describe('3D Environmental Impact Engine', () => {
  it('resolves all 108 card skills into valid, finite environmental impact profiles', () => {
    expect(Object.keys(SKILLS_BY_TYPE).length).toBe(108);
    for (const cardType of ALL_CARD_TYPES) {
      const skill = SKILLS_BY_TYPE[cardType];
      const kind = resolveEnvImpactKind(skill.kieu, cardType);
      expect(VALID_KINDS.has(kind)).toBe(true);

      const profile = getEnvImpactProfile(kind, skill.color);
      expect(profile.kind).toBe(kind);
      expect(profile.duration).toBeGreaterThan(0.5);
      expect(Number.isFinite(profile.fogDensityMult)).toBe(true);
      expect(Number.isFinite(profile.keyIntensityScale)).toBe(true);
      expect(Number.isFinite(profile.leaves.swirlBoost)).toBe(true);
      expect(Number.isFinite(profile.leaves.timeScale)).toBe(true);
    }
  });

  it('maps flagship Wuxia archetypes to distinct whole-arena effects', () => {
    expect(resolveEnvImpactKind(SKILLS_BY_TYPE.exploding.kieu, 'exploding')).toBe('inferno');
    expect(resolveEnvImpactKind(SKILLS_BY_TYPE.imploding.kieu, 'imploding')).toBe('inferno');
    expect(resolveEnvImpactKind(SKILLS_BY_TYPE.catomicBomb.kieu, 'catomicBomb')).toBe('thunder');
    expect(resolveEnvImpactKind(SKILLS_BY_TYPE.nope.kieu, 'nope')).toBe('thunder');
    expect(resolveEnvImpactKind(SKILLS_BY_TYPE.attack.kieu, 'attack')).toBe('tempest');
    expect(resolveEnvImpactKind(SKILLS_BY_TYPE.curseCatButt.kieu, 'curseCatButt')).toBe('eclipse');
    expect(resolveEnvImpactKind(SKILLS_BY_TYPE.shuffle.kieu, 'shuffle')).toBe('vortex');
    expect(resolveEnvImpactKind(SKILLS_BY_TYPE.defuse.kieu, 'defuse')).toBe('sanctuary');
    expect(resolveEnvImpactKind(SKILLS_BY_TYPE.future.kieu, 'future')).toBe('oracle');
  });

  it('produces dramatic lighting & leaf contrast across eclipse, sanctuary, inferno, and oracle', () => {
    const eclipse = getEnvImpactProfile('eclipse', 0xd946ef);
    const sanctuary = getEnvImpactProfile('sanctuary', 0x22c55e);
    const inferno = getEnvImpactProfile('inferno', 0xef4444);
    const oracle = getEnvImpactProfile('oracle', 0x818cf8);

    expect(eclipse.keyIntensityScale).toBeLessThan(0.4);
    expect(eclipse.fogDensityMult).toBeGreaterThan(2.0);
    expect(sanctuary.keyIntensityScale).toBeGreaterThan(1.8);
    expect(sanctuary.fogDensityMult).toBeLessThan(0.8);
    expect(inferno.leaves.radialImpulse).toBeGreaterThan(7);
    expect(oracle.leaves.timeScale).toBeLessThan(0.2);
  });
});
