import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ALL_ENVIRONMENT_TYPES } from '../../environmentThemes.ts';
import type { EnvironmentType } from '../../../shared/types.ts';
import { createTeaTable } from '../teaTable.ts';
import { mergeBufferGeometries } from './envWorldCommon.ts';
import { createEnvironmentWorld, ENVIRONMENT_WORLD_CONFIG } from './index.ts';

describe('envWorlds (9 bespoke 3D Environment Worlds)', () => {
  it('merges mixed indexed and non-indexed BufferGeometries with valid attributes', () => {
    const box = new THREE.BoxGeometry(1, 1, 1); // indexed
    const cyl = new THREE.CylinderGeometry(0.3, 0.5, 2, 6).toNonIndexed();
    const expectedVerts = box.toNonIndexed().getAttribute('position').count + cyl.getAttribute('position').count;
    const merged = mergeBufferGeometries([box, cyl]);
    expect(merged.getAttribute('position').count).toBe(expectedVerts);
    expect(merged.getAttribute('normal').count).toBe(expectedVerts);
    merged.dispose();
  });

  it('instantiates sky, ground, named 3D landmarks, lighting config, and disposes cleanly for all 9 environments', () => {
    const landmarkNames: Record<EnvironmentType, string[]> = {
      envTripleDraw: ['env-thunder-pillars', 'env-thunder-runes', 'env-thunder-arcs', 'env-thunder-rain'],
      envBottomDraw: ['env-coral-spires', 'env-kelp-fronds', 'env-sea-arches', 'env-god-rays', 'env-sea-bubbles'],
      envOpenTop: ['env-armillary-rings', 'env-observatory-pillars', 'env-observatory-rails', 'env-star-dust'],
      envSilentValley: ['env-valley-peaks', 'env-lotus-valley', 'env-valley-mist', 'env-lotus-petals'],
      envFrozenSanctum: ['env-ice-spires', 'env-ice-mountains', 'env-ice-snow'],
      envHandLimit: ['env-heaven-pillars', 'env-heaven-halos', 'env-heaven-beams', 'env-heaven-motes'],
      envShuffleOnDraw: ['env-bagua-monoliths', 'env-bagua-cores', 'env-bagua-rings', 'env-bagua-qi'],
      envDiscardTax: ['env-blood-cliffs', 'env-blood-trees', 'env-blood-embers'],
      envEndlessDungeon: ['env-abyss-obelisks', 'env-abyss-magma-veins', 'env-abyss-chains', 'env-abyss-embers'],
    };

    const particleStyles = new Set<string>();
    const teaTable = createTeaTable();

    for (const envType of ALL_ENVIRONMENT_TYPES) {
      const scene = new THREE.Scene();
      const world = createEnvironmentWorld(envType);
      expect(world.envType).toBe(envType);
      expect(world.config).toEqual(ENVIRONMENT_WORLD_CONFIG[envType]);
      scene.add(world.group);

      const skyDome = world.group.getObjectByName('env-sky-dome') as THREE.Mesh;
      expect(skyDome).toBeInstanceOf(THREE.Mesh);
      expect(skyDome.renderOrder).toBe(100);
      expect((skyDome.material as THREE.ShaderMaterial).depthFunc).toBe(THREE.LessEqualDepth);

      expect(world.group.getObjectByName('env-ground-disc')).toBeInstanceOf(THREE.Mesh);

      for (const name of landmarkNames[envType]) {
        expect(world.group.getObjectByName(name)).toBeTruthy();
      }

      const particleObj = world.group.children.find(
        (child) => child instanceof THREE.Points && typeof child.userData.particleStyle === 'string',
      );
      expect(particleObj).toBeTruthy();
      if (particleObj) {
        particleStyles.add(particleObj.userData.particleStyle as string);
      }

      world.update(0.5, false, 'high', true);
      world.update(1.2, false, 'medium', true);
      world.update(2.0, false, 'low', false);
      world.update(2.5, true, 'high', true);

      teaTable.setPalette(world.config.teaTablePalette);
      teaTable.update(1.5, false);

      world.dispose();
      expect(world.group.parent).toBeNull();
    }

    expect(particleStyles.size).toBe(ALL_ENVIRONMENT_TYPES.length);
    teaTable.dispose();
  });
});
