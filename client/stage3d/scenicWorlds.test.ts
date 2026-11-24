import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ALL_ENVIRONMENT_TYPES } from '../environmentThemes.ts';
import { isScenic3DTheme, TABLE_THEMES, type ScenicThemeId } from '../themes.ts';
import { isBehindScenicCamera } from './scenicShaderLib.ts';
import { createScenicWorld, SCENIC_WORLD_CONFIG } from './scenicWorlds.ts';
import { createTeaTable } from './teaTable.ts';

const SCENIC_IDS: readonly ScenicThemeId[] = [
  'lavender-teahouse',
  'sakura-moonlight',
  'bamboo-firefly',
  'aurora-snowfield',
  'golden-cloudsea',
];

describe('scenicWorlds', () => {
  it('marks all 5 scenic 3D themes in TABLE_THEMES and rejects classic themes', () => {
    const scenicOptions = TABLE_THEMES.filter((t) => t.category === 'scenic3d');
    expect(scenicOptions.map((t) => t.id)).toEqual(SCENIC_IDS);
    for (const id of SCENIC_IDS) {
      expect(isScenic3DTheme(id)).toBe(true);
    }
    expect(isScenic3DTheme('casino-emerald')).toBe(false);
    expect(isScenic3DTheme(null)).toBe(false);
  });

  it('instantiates, updates across quality tiers, morphs all 9 environments, and disposes cleanly for every scenic world', () => {
    for (const themeId of SCENIC_IDS) {
      const parent = new THREE.Scene();
      const world = createScenicWorld(themeId);
      expect(world.id).toBe(themeId);
      expect(world.group.children.length).toBeGreaterThan(0);
      parent.add(world.group);

      world.update(0.5, false, 'high', true);
      world.update(1.0, false, 'medium', true);
      world.update(1.5, false, 'low', false);

      const skyMesh = world.group.children.find(
        (c) => c instanceof THREE.Mesh && c.renderOrder === 100,
      ) as THREE.Mesh;
      expect(skyMesh).toBeInstanceOf(THREE.Mesh);
      expect((skyMesh.material as THREE.ShaderMaterial).depthFunc).toBe(THREE.LessEqualDepth);

      world.setBackdropVisible(false);
      expect(skyMesh?.visible).toBe(false);
      world.setBackdropVisible(true);
      expect(skyMesh?.visible).toBe(true);

      for (const envType of ALL_ENVIRONMENT_TYPES) {
        world.setEnvironment(envType);
        world.update(2.0, false, 'high', true);
        world.update(2.2, true, 'high', true);
      }

      world.setEnvironment(null);
      world.update(2.5, true, 'high', true);

      world.dispose();
      expect(world.group.parent).toBeNull();
    }
  });

  it('exposes upgraded micro-detail instanced landmarks across the 4 new scenic worlds', () => {
    const expectations: Array<{ id: ScenicThemeId; names: string[] }> = [
      { id: 'sakura-moonlight', names: ['sakura-shore-rocks', 'sakura-shoreline-trees', 'sakura-tree-blossoms', 'sakura-water-lanterns', 'sakura-water-reflections'] },
      { id: 'bamboo-firefly', names: ['bamboo-grove', 'bamboo-canopy-leaves', 'bamboo-hero-fireflies', 'bamboo-ground-mist'] },
      { id: 'aurora-snowfield', names: ['aurora-snow-pines', 'aurora-pine-foliage', 'aurora-frost-meadow', 'aurora-snow-glints'] },
      { id: 'golden-cloudsea', names: ['cloudsea-immortal-peaks', 'cloudsea-cliff-pines', 'cloudsea-3d-banks', 'cloudsea-qi-motes'] },
    ];
    for (const { id, names } of expectations) {
      const world = createScenicWorld(id);
      for (const name of names) {
        expect(world.group.getObjectByName(name)).toBeTruthy();
      }
      world.dispose();
    }
  });

  it('updates live tea table palette cleanly across all 5 scenic configs', () => {
    const table = createTeaTable();
    for (const themeId of SCENIC_IDS) {
      table.setPalette(SCENIC_WORLD_CONFIG[themeId].teaTablePalette);
      table.update(1.2, false);
    }
    table.dispose();
  });

  it('culls only unseen far-rear world points outside gameplay and cutscene camera cones', () => {
    expect(isBehindScenicCamera(0, 20)).toBe(true);
    expect(isBehindScenicCamera(0, -25)).toBe(false);
    expect(isBehindScenicCamera(0, 10)).toBe(false);
    expect(isBehindScenicCamera(2.4, 13.8)).toBe(false);
    expect(isBehindScenicCamera(-12, 12)).toBe(false);
  });
});
