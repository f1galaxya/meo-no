import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export interface LoadedWuxiaCat {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

export interface WuxiaSeatPalette {
  fur: number;
  cloth: number;
  trim: number;
}

export interface WuxiaCatInstantiateOptions {
  seatIndex: number;
  palette?: WuxiaSeatPalette;
  targetHeight?: number;
  groundY?: number;
}

export interface WuxiaCatInstance {
  group: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  headBone: THREE.Bone | null;
  update: (
    dt: number,
    headYaw: number,
    headPitch: number,
    headRoll: number,
    reducedMotion: boolean,
  ) => void;
  dispose: () => void;
}

const DEFAULT_MODEL_URL = '/models/wuxia_cat.glb';
const cachedAssets = new Map<string, Promise<LoadedWuxiaCat | null>>();

/**
 * Loads and caches the rigged Wuxia Swordsman Cat GLB once per session.
 * Returns null in non-browser environments (e.g. Node unit tests) or on load error.
 */
export function loadWuxiaCatAsset(url = DEFAULT_MODEL_URL): Promise<LoadedWuxiaCat | null> {
  if (typeof window === 'undefined') {
    return Promise.resolve(null);
  }
  const existing = cachedAssets.get(url);
  if (existing) return existing;

  const loader = new GLTFLoader();
  const promise = loader
    .loadAsync(url)
    .then((gltf) => ({
      scene: gltf.scene,
      animations: gltf.animations ?? [],
    }))
    .catch(() => {
      cachedAssets.delete(url);
      return null;
    });

  cachedAssets.set(url, promise);
  return promise;
}

function cloneMaterialWithSeatPalette(
  source: THREE.Material,
  seatIndex: number,
  palette: WuxiaSeatPalette | undefined,
  materialCache: Map<THREE.Material, THREE.Material>,
): THREE.Material {
  const cached = materialCache.get(source);
  if (cached) return cached;

  const cloned = source.clone();
  if (seatIndex > 0 && palette && cloned instanceof THREE.MeshStandardMaterial) {
    if (cloned.name === 'Mat_CatFur') {
      cloned.color.setHex(palette.fur);
    } else if (cloned.name === 'Mat_WuxiaCloth') {
      cloned.color.setHex(palette.cloth);
    } else if (cloned.name === 'Mat_WuxiaCrimson') {
      cloned.color.setHex(palette.trim);
    }
  }
  materialCache.set(source, cloned);
  return cloned;
}

/**
 * Instantiates an animated, seat-tinted clone of the Wuxia Cat scaled and grounded
 * flush on top of a table seat cushion.
 */
export function instantiateWuxiaCat(
  asset: LoadedWuxiaCat,
  options: WuxiaCatInstantiateOptions,
): WuxiaCatInstance {
  const {
    seatIndex,
    palette,
    targetHeight = 1.38,
    groundY = 0.11,
  } = options;

  const wrapper = new THREE.Group();
  wrapper.name = 'wuxia-cat-glb';

  const clonedRoot = SkeletonUtils.clone(asset.scene) as THREE.Group;
  wrapper.add(clonedRoot);

  const clonedMaterials = new Map<THREE.Material, THREE.Material>();
  let headBone: THREE.Bone | null = null;

  clonedRoot.traverse((obj) => {
    if ((obj as THREE.Bone).isBone && obj.name === 'head' && !headBone) {
      headBone = obj as THREE.Bone;
    }
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
        // Skinned bounding spheres stay at bind pose and can cull animated limbs.
        obj.frustumCulled = false;
      }
      if (Array.isArray(obj.material)) {
        obj.material = obj.material.map((mat) =>
          cloneMaterialWithSeatPalette(mat, seatIndex, palette, clonedMaterials),
        );
      } else if (obj.material) {
        obj.material = cloneMaterialWithSeatPalette(
          obj.material,
          seatIndex,
          palette,
          clonedMaterials,
        );
      }
    }
  });

  let mixer: THREE.AnimationMixer | null = null;
  if (asset.animations.length > 0) {
    mixer = new THREE.AnimationMixer(clonedRoot);
    const clip = asset.animations[0];
    const action = mixer.clipAction(clip);
    action.setLoop(THREE.LoopRepeat, Infinity);
    action.play();
    const duration = clip.duration > 0.05 ? clip.duration : 1;
    mixer.update((seatIndex * 0.43) % duration);
  }

  clonedRoot.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(clonedRoot);
  if (!box.isEmpty()) {
    const size = new THREE.Vector3();
    box.getSize(size);
    const height = Math.max(size.y, 0.01);
    const scale = targetHeight / height;
    clonedRoot.scale.multiplyScalar(scale);

    clonedRoot.updateMatrixWorld(true);
    const scaledBox = new THREE.Box3().setFromObject(clonedRoot);
    const center = new THREE.Vector3();
    scaledBox.getCenter(center);
    clonedRoot.position.x -= center.x;
    clonedRoot.position.y += groundY - scaledBox.min.y;
    clonedRoot.position.z -= center.z;
  } else {
    clonedRoot.position.y = groundY;
  }

  let disposed = false;

  return {
    group: wrapper,
    mixer,
    headBone,
    update(dt, headYaw, headPitch, headRoll, reducedMotion) {
      if (disposed) return;
      if (mixer && !reducedMotion) {
        mixer.update(Math.min(dt, 0.08));
      }
      if (headBone) {
        const yaw = THREE.MathUtils.clamp(headYaw, -0.38, 0.38);
        const pitch = THREE.MathUtils.clamp(headPitch, -0.22, 0.22);
        const roll = THREE.MathUtils.clamp(headRoll, -0.2, 0.2);
        if (mixer && !reducedMotion) {
          headBone.rotation.y += yaw;
          headBone.rotation.x += pitch;
          headBone.rotation.z += roll;
        } else {
          headBone.rotation.set(pitch, yaw, roll);
        }
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      mixer?.stopAllAction();
      mixer?.uncacheRoot(clonedRoot);
      for (const mat of clonedMaterials.values()) {
        mat.dispose();
      }
      clonedMaterials.clear();
    },
  };
}
