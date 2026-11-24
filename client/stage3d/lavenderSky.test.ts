import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createLavenderSky } from './lavenderSky.ts';

describe('createLavenderSky', () => {
  it('builds unified sky dome, dense flower sea, and responds to quality tiers and backdrop visibility', () => {
    const sky = createLavenderSky();
    expect(sky.group.name).toBe('lavender-cosmic-garden');

    const flowerSea = sky.group.getObjectByName('lavender-flower-sea') as THREE.InstancedMesh;
    const motes = sky.group.getObjectByName('lavender-horizon-motes') as THREE.Points;
    expect(flowerSea).toBeInstanceOf(THREE.InstancedMesh);
    expect(motes).toBeInstanceOf(THREE.Points);

    sky.update(1.5, false, 'high', true);
    expect(flowerSea.count).toBe(42000);
    expect(motes.visible).toBe(true);

    sky.update(2.0, false, 'medium', true);
    expect(flowerSea.count).toBe(26000);
    expect(motes.visible).toBe(true);

    sky.update(2.5, false, 'low', false);
    expect(flowerSea.count).toBe(10000);
    expect(motes.visible).toBe(false);

    // Backdrop visibility toggles sky dome cleanly when an environment card activates
    sky.setBackdropVisible(false);
    const skyMesh = sky.group.children.find(
      (c) => c instanceof THREE.Mesh && c.renderOrder === -100,
    );
    expect(skyMesh?.visible).toBe(false);
    sky.setBackdropVisible(true);
    expect(skyMesh?.visible).toBe(true);

    sky.dispose();
  });
});
