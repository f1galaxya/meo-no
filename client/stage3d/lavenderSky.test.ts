import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ALL_ENVIRONMENT_TYPES } from '../environmentThemes.ts';
import { createLavenderSky } from './lavenderSky.ts';

describe('createLavenderSky', () => {
  it('builds unified sky dome, dense flower sea, and responds to quality tiers and backdrop visibility', () => {
    const sky = createLavenderSky();
    expect(sky.group.name).toBe('lavender-cosmic-garden');

    const flowerSea = sky.group.getObjectByName('lavender-flower-sea') as THREE.InstancedMesh;
    const sparkles = sky.group.getObjectByName('lavender-field-sparkles') as THREE.Points;
    const motes = sky.group.getObjectByName('lavender-horizon-motes') as THREE.Points;
    const bokeh = sky.group.getObjectByName('lavender-foreground-bokeh') as THREE.Group;
    expect(flowerSea).toBeInstanceOf(THREE.InstancedMesh);
    expect(sparkles).toBeInstanceOf(THREE.Points);
    expect(motes).toBeInstanceOf(THREE.Points);
    expect(bokeh).toBeInstanceOf(THREE.Group);

    sky.update(1.5, false, 'high', true);
    expect(flowerSea.count).toBe(48000);
    expect(motes.visible).toBe(true);
    expect(bokeh.visible).toBe(true);

    sky.update(2.0, false, 'medium', true);
    expect(flowerSea.count).toBe(28000);
    expect(motes.visible).toBe(true);

    sky.update(2.5, false, 'low', false);
    expect(flowerSea.count).toBe(11000);
    expect(motes.visible).toBe(false);
    expect(bokeh.visible).toBe(false);

    // Backdrop visibility toggles sky dome cleanly when needed
    sky.setBackdropVisible(false);
    const skyMesh = sky.group.children.find(
      (c) => c instanceof THREE.Mesh && c.renderOrder === 100,
    ) as THREE.Mesh;
    expect(skyMesh).toBeInstanceOf(THREE.Mesh);
    expect((skyMesh.material as THREE.ShaderMaterial).depthFunc).toBe(THREE.LessEqualDepth);
    expect(skyMesh.visible).toBe(false);
    sky.setBackdropVisible(true);
    expect(skyMesh.visible).toBe(true);

    sky.dispose();
  });

  it('morphs smoothly across all 9 environment presets and snaps immediately under reduced motion', () => {
    const sky = createLavenderSky();
    const skyMesh = sky.group.children.find(
      (c) => c instanceof THREE.Mesh && c.renderOrder === 100,
    ) as THREE.Mesh;
    const mat = skyMesh.material as THREE.ShaderMaterial;
    const initialRingR = (mat.uniforms.uRingDeep.value as THREE.Color).r;

    for (const envType of ALL_ENVIRONMENT_TYPES) {
      sky.setEnvironment(envType);
      sky.update(0.1, false, 'high', true);
      sky.update(0.35, false, 'high', true);
    }

    // Reduced motion jumps straight to target environment preset
    sky.setEnvironment('envFrozenSanctum');
    sky.update(0.4, true, 'high', true);
    const frozenRingR = (mat.uniforms.uRingDeep.value as THREE.Color).r;
    expect(frozenRingR).not.toBeCloseTo(initialRingR, 2);

    sky.setEnvironment(null);
    sky.update(0.5, true, 'high', true);
    expect((mat.uniforms.uRingDeep.value as THREE.Color).r).toBeCloseTo(initialRingR, 4);

    sky.dispose();
  });
});
