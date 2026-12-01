import * as THREE from 'three';
import { isCatOutfitId } from '../../shared/types.ts';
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
    expression?: number,
  ) => void;
  setOutfit: (id: string | undefined) => void;
  dispose: () => void;
}

const DEFAULT_MODEL_URL = '/models/wuxia_cat.glb';
const cachedAssets = new Map<string, Promise<LoadedWuxiaCat | null>>();
const boneChainScratch: THREE.Object3D[] = [];

function updateBoneWorldChain(node: THREE.Object3D, stopAt: THREE.Object3D): void {
  boneChainScratch.length = 0;
  for (let cur: THREE.Object3D | null = node; cur; cur = cur.parent) {
    boneChainScratch.push(cur);
    if (cur === stopAt) break;
  }
  for (let i = boneChainScratch.length - 2; i >= 0; i -= 1) {
    const item = boneChainScratch[i];
    item.updateMatrix();
    const p = item.parent;
    if (p) item.matrixWorld.multiplyMatrices(p.matrixWorld, item.matrix);
  }
}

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
  const faceParts: { object: THREE.Mesh; morphIndex: number }[] = [];
  const expressiveGeometry: THREE.BufferGeometry[] = [];
  const expressionBrows: { object: THREE.Mesh; morphIndex: number }[] = [];
  const earParts: { object: THREE.Object3D; rotation: THREE.Euler; delta: number }[] = [];
  const originalClothes: THREE.Object3D[] = [];


  clonedRoot.traverse((obj) => {
    if ((obj as THREE.Bone).isBone && /^ear[.]/i.test(obj.name)) earParts.push({ object: obj, rotation: obj.rotation.clone(), delta: 0 });
    if ((obj as THREE.Bone).isBone && obj.name === 'head' && !headBone) {
      headBone = obj as THREE.Bone;
    }
    if (obj instanceof THREE.Mesh) {
      if (obj.name.startsWith('Wuxia_')) originalClothes.push(obj);
      const focusIndex = obj.morphTargetDictionary?.Focus;
      if (obj.name.startsWith('Cat_ExpressionBrow') && focusIndex !== undefined) {
        expressionBrows.push({ object: obj, morphIndex: focusIndex });
      }
      if (/^Cat_(Eye_|Catchlight)/.test(obj.name)) {
        const geometry = obj.geometry.clone();
        expressiveGeometry.push(geometry);
        geometry.computeBoundingBox();
        const centerY = (geometry.boundingBox!.min.y + geometry.boundingBox!.max.y) * .5;
        const position = geometry.getAttribute('position');
        const blink = position.clone();
        for (let i = 0; i < blink.count; i += 1) {
          blink.setY(i, centerY + (position.getY(i) - centerY) * .06);
        }
        blink.name = 'expressive-blink';
        geometry.morphAttributes.position = [...(geometry.morphAttributes.position ?? []), blink];
        obj.geometry = geometry;
        obj.updateMorphTargets();
        faceParts.push({ object: obj, morphIndex: geometry.morphAttributes.position.length - 1 });
      }

      const isTinyFaceDetail = /^Cat_(Eye_|Catchlight|Whisker|ExpressionBrow|Nose)/.test(obj.name);
      obj.castShadow = !isTinyFaceDetail;
      obj.receiveShadow = !isTinyFaceDetail;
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

  const defaultColors = new Map<THREE.MeshStandardMaterial, THREE.Color>();
  for (const material of clonedMaterials.values()) {
    if (material instanceof THREE.MeshStandardMaterial) defaultColors.set(material, material.color.clone());
  }
  const outfitTones: Record<string, { fur: number; cream: number; dark: number; marks: number; iris: number }> = {
    yone: { fur: 0xece8f4, cream: 0xfbf7ff, dark: 0x2a2238, marks: 0x8a7fa6, iris: 0xb03868 },
    irelia: { fur: 0xd8d2ec, cream: 0xf6f2ff, dark: 0x282448, marks: 0x7a70a0, iris: 0x38d8f0 },
    'master-yi': { fur: 0xc8ccd8, cream: 0xf0f2f8, dark: 0x22263c, marks: 0x666d88, iris: 0xdcb438 },
    xayah: { fur: 0xf4ece8, cream: 0xfff7f0, dark: 0x462228, marks: 0xb67074, iris: 0xd63646 },
    yasuo: { fur: 0xcbc6be, cream: 0xf4eee4, dark: 0x262c38, marks: 0x686e74, iris: 0x2ed886 },
  };
  const applyOutfitColors = (key: string): void => {
    const tones = outfitTones[key];
    for (const [material, original] of defaultColors) {
      material.color.copy(original);
      if (!tones) continue;
      if (material.name === 'Mat_CatFur') material.color.setHex(tones.fur);
      else if (material.name === 'Mat_CatCream') material.color.setHex(tones.cream);
      else if (material.name === 'Mat_CatDark') material.color.setHex(tones.dark);
      else if (material.name === 'Mat_CatCinnamon') material.color.setHex(tones.marks);
      else if (material.name === 'Mat_CatEyeIris') material.color.setHex(tones.iris);
    }
  };

  let disposed = false;
  let outfitVersion = 0;
  let requestedOutfit = '';
  let outfitRoot: THREE.Group | null = null;
  const chestBone = clonedRoot.getObjectByName('chest');
  clonedRoot.updateMatrixWorld(true);
  const inverseRoot = new THREE.Matrix4().copy(clonedRoot.matrixWorld).invert();
  const chestRestInverse = chestBone ? new THREE.Matrix4().multiplyMatrices(inverseRoot, chestBone.matrixWorld).invert() : new THREE.Matrix4();
  const headRestInverse = headBone ? new THREE.Matrix4().multiplyMatrices(inverseRoot, (headBone as THREE.Bone).matrixWorld).invert() : new THREE.Matrix4();
  let outfitHead: THREE.Group | null = null;
  let outfitBody: THREE.Group | null = null;
  let outfitDrape: THREE.Group | null = null;
  const drapePivot = new THREE.Matrix4().makeTranslation(0, .30, -.13);
  const drapeUnpivot = new THREE.Matrix4().makeTranslation(0, -.30, .13);
  const drapeRotation = new THREE.Matrix4();

  const outfitMaterials = new Set<THREE.Material>();
  let expressionTime = seatIndex * 1.71;
  const clearOutfit = (): void => {
    outfitRoot?.removeFromParent();
    outfitRoot = null;
    outfitHead = null;
    outfitBody = null;
    outfitDrape = null;
    for (const material of outfitMaterials) material.dispose();
    outfitMaterials.clear();
  };
  const setOutfit = (id: string | undefined): void => {
    const key = isCatOutfitId(id) && id !== 'default' ? id : '';
    if (disposed || key === requestedOutfit) return;
    requestedOutfit = key;
    const version = ++outfitVersion;
    if (!key) {
      clearOutfit();
      applyOutfitColors('');
      for (const object of originalClothes) object.visible = true;
      return;
    }
    void loadWuxiaCatAsset('/models/wardrobe/' + key + '.glb').then((outfit) => {
      if (disposed || version !== outfitVersion || !outfit) return;
      const next = SkeletonUtils.clone(outfit.scene) as THREE.Group;
      next.name = 'equipped-outfit-' + key;
      const nextMaterials = new Set<THREE.Material>();
      next.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.castShadow = true;
        object.receiveShadow = false;
        const cloneMat = (source: THREE.Material): THREE.Material => {
          const copy = source.clone();
          nextMaterials.add(copy);
          return copy;
        };
        object.material = Array.isArray(object.material) ? object.material.map(cloneMat) : cloneMat(object.material);
      });
      clearOutfit();
      outfitRoot = next;
      for (const material of nextMaterials) outfitMaterials.add(material);
      clonedRoot.add(next);
      const headWardrobe = new THREE.Group();
      const bodyWardrobe = new THREE.Group();
      const drapeWardrobe = new THREE.Group();
      drapeWardrobe.name = 'outfit-drape-motion';
      next.add(headWardrobe, bodyWardrobe, drapeWardrobe);
      next.updateMatrixWorld(true);
      const meshes: { object: THREE.Mesh; onHead: boolean; isDrape: boolean }[] = [];
      next.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        let node: THREE.Object3D | null = object;
        let onHead = false;
        let isDrape = false;
        while (node && node !== next) {
          if (node.name.startsWith('Crest')) onHead = true;
          if (node.name.startsWith('Drape_')) isDrape = true;
          node = node.parent;
        }
        meshes.push({ object, onHead, isDrape });
      });
      for (const { object, onHead, isDrape } of meshes) {
        (onHead ? headWardrobe : isDrape ? drapeWardrobe : bodyWardrobe).attach(object);
      }
      headWardrobe.matrixAutoUpdate = false;
      bodyWardrobe.matrixAutoUpdate = false;
      outfitHead = headWardrobe;
      outfitBody = bodyWardrobe;
      drapeWardrobe.matrixAutoUpdate = false;
      outfitDrape = drapeWardrobe;
      applyOutfitColors(key);
      for (const object of originalClothes) object.visible = false;
    });
  };


  return {
    group: wrapper,
    mixer,
    headBone,
    setOutfit,
    update(dt, headYaw, headPitch, headRoll, reducedMotion, expression = 0) {
      if (disposed) return;
      for (const part of earParts) part.object.rotation.z -= part.delta;
      expressionTime += Math.min(dt, 0.08);
      if (mixer && !reducedMotion) {
        mixer.update(Math.min(dt, 0.08));
      }
      const blinkPhase = expressionTime % (4.1 + seatIndex * .17);
      const eyelid = reducedMotion ? 1 : blinkPhase < .18 ? Math.max(.06, Math.abs(blinkPhase - .09) / .09) : 1;
      for (const part of faceParts) {
        if (part.object.morphTargetInfluences) part.object.morphTargetInfluences[part.morphIndex] = Math.max(1 - eyelid, THREE.MathUtils.clamp(expression, 0, 1) * .55);
      }
      for (const part of expressionBrows) {
        const influences = part.object.morphTargetInfluences;
        if (influences) {
          const target = THREE.MathUtils.clamp(expression, 0, 1);
          influences[part.morphIndex] = reducedMotion ? target : THREE.MathUtils.damp(influences[part.morphIndex] ?? 0, target, 12, Math.min(dt, .08));
        }
      }
      for (const part of earParts) {
        if (!mixer || reducedMotion) part.object.rotation.copy(part.rotation);
        part.delta = reducedMotion ? 0 : Math.sin(expressionTime * 1.7 + seatIndex) * .028;
        part.object.rotation.z += part.delta;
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
      if (outfitRoot) {
        clonedRoot.updateWorldMatrix(true, false);
        inverseRoot.copy(clonedRoot.matrixWorld).invert();
        if (outfitHead && headBone) {
          updateBoneWorldChain(headBone, clonedRoot);
          outfitHead.matrix.multiplyMatrices(inverseRoot, headBone.matrixWorld).multiply(headRestInverse);
          outfitHead.matrixWorldNeedsUpdate = true;
        }
        if (outfitBody && chestBone) {
          updateBoneWorldChain(chestBone, clonedRoot);
          outfitBody.matrix.multiplyMatrices(inverseRoot, chestBone.matrixWorld).multiply(chestRestInverse);
          outfitBody.matrixWorldNeedsUpdate = true;
        }
        if (outfitDrape) {
          outfitDrape.matrix.copy(outfitBody?.matrix ?? drapeRotation.identity());
          const sway = reducedMotion ? 0 : Math.sin(expressionTime * 1.8 + seatIndex) * .035;
          drapeRotation.makeRotationX(sway);
          outfitDrape.matrix.multiply(drapePivot).multiply(drapeRotation).multiply(drapeUnpivot);
          outfitDrape.matrixWorldNeedsUpdate = true;
        }
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      ++outfitVersion;
      clearOutfit();
      mixer?.stopAllAction();
      mixer?.uncacheRoot(clonedRoot);
      for (const mat of clonedMaterials.values()) {
        mat.dispose();
      }
      clonedMaterials.clear();
      for (const geometry of expressiveGeometry) geometry.dispose();
    },
  };
}
