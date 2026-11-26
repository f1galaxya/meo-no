import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  instantiateWuxiaCat,
  loadWuxiaCatAsset,
  type LoadedWuxiaCat,
} from './wuxiaCatLoader.ts';

function createMockWuxiaAsset(): {
  asset: LoadedWuxiaCat;
  furMat: THREE.MeshStandardMaterial;
  clothMat: THREE.MeshStandardMaterial;
  trimMat: THREE.MeshStandardMaterial;
} {
  const scene = new THREE.Group();
  const rootBone = new THREE.Bone();
  rootBone.name = 'spine';
  const headBone = new THREE.Bone();
  headBone.name = 'head';
  headBone.position.y = 0.5;
  rootBone.add(headBone);
  scene.add(rootBone);

  const furMat = new THREE.MeshStandardMaterial({ color: 0xd15c14 });
  furMat.name = 'Mat_CatFur';
  const clothMat = new THREE.MeshStandardMaterial({ color: 0x0b1125 });
  clothMat.name = 'Mat_WuxiaCloth';
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x80080e });
  trimMat.name = 'Mat_WuxiaCrimson';

  const geo = new THREE.BoxGeometry(0.4, 0.7, 0.4);
  geo.translate(0, 0.35, 0);
  const skinnedGeo = geo.clone();
  const vertCount = skinnedGeo.attributes.position.count;
  const skinIndices = new Uint16Array(vertCount * 4);
  const skinWeights = new Float32Array(vertCount * 4);
  for (let i = 0; i < vertCount; i += 1) {
    skinWeights[i * 4] = 1;
  }
  skinnedGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  skinnedGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

  const skinned = new THREE.SkinnedMesh(skinnedGeo, furMat);
  const skeleton = new THREE.Skeleton([rootBone, headBone]);
  skinned.add(rootBone);
  skinned.bind(skeleton);

  const robe = new THREE.Mesh(geo, clothMat);
  const sash = new THREE.Mesh(geo, trimMat);

  scene.add(skinned, robe, sash);

  const track = new THREE.QuaternionKeyframeTrack(
    'head.quaternion',
    [0, 0.5, 1.0],
    [0, 0, 0, 1, 0, 0.05, 0, 0.9987, 0, 0, 0, 1],
  );
  const clip = new THREE.AnimationClip('Idle', 1.0, [track]);

  return {
    asset: { scene, animations: [clip] },
    furMat,
    clothMat,
    trimMat,
  };
}

describe('wuxiaCatLoader', () => {
  it('ships a valid binary glTF model at client/public/models/wuxia_cat.glb', () => {
    const glbPath = resolve(process.cwd(), 'client/public/models/wuxia_cat.glb');
    expect(existsSync(glbPath)).toBe(true);
    const bytes = readFileSync(glbPath);
    expect(bytes.byteLength).toBeGreaterThan(50_000);
    expect(bytes.subarray(0, 4).toString('ascii')).toBe('glTF');
  });

  it('returns null safely when loadWuxiaCatAsset runs in Node (no window)', async () => {
    const res = await loadWuxiaCatAsset('/models/wuxia_cat.glb');
    expect(res).toBeNull();
  });

  it('scales, grounds, preserves Seat 0 palette, tints non-Seat-0 palettes, and disables SkinnedMesh frustum culling', () => {
    const { asset, furMat, clothMat, trimMat } = createMockWuxiaAsset();

    const seat0 = instantiateWuxiaCat(asset, {
      seatIndex: 0,
      palette: { fur: 0x112233, cloth: 0x445566, trim: 0x778899 },
      targetHeight: 1.4,
      groundY: 0.11,
    });

    const box = new THREE.Box3().setFromObject(seat0.group);
    const size = new THREE.Vector3();
    box.getSize(size);
    expect(size.y).toBeCloseTo(1.4, 2);
    expect(box.min.y).toBeCloseTo(0.11, 2);

    const clonedMats: THREE.MeshStandardMaterial[] = [];
    let foundSkinned = false;
    seat0.group.traverse((obj) => {
      if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
        foundSkinned = true;
        expect(obj.frustumCulled).toBe(false);
      }
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        clonedMats.push(obj.material);
      }
    });
    expect(foundSkinned).toBe(true);
    expect(clonedMats.find((m) => m.name === 'Mat_CatFur')?.color.getHex()).toBe(0xd15c14);
    expect(clonedMats.find((m) => m.name === 'Mat_WuxiaCloth')?.color.getHex()).toBe(0x0b1125);

    const seat1 = instantiateWuxiaCat(asset, {
      seatIndex: 1,
      palette: { fur: 0x112233, cloth: 0x445566, trim: 0x778899 },
    });
    const seat1Mats: THREE.MeshStandardMaterial[] = [];
    seat1.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        seat1Mats.push(obj.material);
      }
    });
    expect(seat1Mats.find((m) => m.name === 'Mat_CatFur')?.color.getHex()).toBe(0x112233);
    expect(seat1Mats.find((m) => m.name === 'Mat_WuxiaCloth')?.color.getHex()).toBe(0x445566);
    expect(seat1Mats.find((m) => m.name === 'Mat_WuxiaCrimson')?.color.getHex()).toBe(0x778899);

    // Template source materials must remain unmutated.
    expect(furMat.color.getHex()).toBe(0xd15c14);
    expect(clothMat.color.getHex()).toBe(0x0b1125);
    expect(trimMat.color.getHex()).toBe(0x80080e);

    expect(seat1.headBone?.name).toBe('head');
    seat1.update(0.016, 1.5, -1.0, 0.5, true);
    expect(seat1.headBone?.rotation.y).toBeCloseTo(0.38, 4);
    expect(seat1.headBone?.rotation.x).toBeCloseTo(-0.22, 4);

    seat0.dispose();
    seat1.dispose();
  });
});


describe('wardrobe palette lifecycle', () => {
  it('applies colors only for the winning completed asset, restores default, and rejects loads after disposal', async () => {
    vi.stubGlobal('window', {});
    const pending = new Map<string, (value: never) => void>();
    const loader = vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockImplementation(
      (url) => new Promise((resolve) => pending.set(url, resolve as (value: never) => void)),
    );
    const { asset, furMat } = createMockWuxiaAsset();
    const seat = instantiateWuxiaCat(asset, { seatIndex: 1, palette: { fur: 0x112233, cloth: 0x445566, trim: 0x778899 } });
    let fur: THREE.MeshStandardMaterial | undefined;
    seat.group.traverse((object) => {
      if (object instanceof THREE.Mesh && object.material instanceof THREE.MeshStandardMaterial && object.material.name === 'Mat_CatFur') fur = object.material;
    });
    const finish = async (name: string): Promise<void> => {
      const scene = new THREE.Group();
      pending.get('/models/wardrobe/' + name + '.glb')!({ scene, animations: [] } as never);
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    };
    try {
      seat.setOutfit('yone');
      expect(fur!.color.getHex()).toBe(0x112233);
      seat.setOutfit('xayah');
      await finish('xayah');
      const xayahColor = fur!.color.getHex();
      expect(xayahColor).not.toBe(0x112233);
      await finish('yone');
      expect(fur!.color.getHex()).toBe(xayahColor);
      expect(seat.group.getObjectByName('equipped-outfit-xayah')).toBeDefined();
      expect(seat.group.getObjectByName('equipped-outfit-yone')).toBeUndefined();
      expect(furMat.color.getHex()).toBe(0xd15c14);
      seat.setOutfit('default');
      expect(fur!.color.getHex()).toBe(0x112233);
      expect(seat.group.getObjectByName('equipped-outfit-xayah')).toBeUndefined();
      seat.setOutfit('irelia');
      seat.dispose();
      await finish('irelia');
      expect(seat.group.getObjectByName('equipped-outfit-irelia')).toBeUndefined();
    } finally {
      seat.dispose();
      loader.mockRestore();
      vi.unstubAllGlobals();
    }
  });
});
