import * as THREE from 'three';
import type { CardType } from '../../shared/types.ts';

export type CatCardActionKind = 'play' | 'slam' | 'draw' | 'recoil' | 'channel';

export interface CatCardMotion {
  paw: THREE.Object3D;
  offPaw: THREE.Object3D;
  body: THREE.Object3D;
  head: THREE.Object3D;
  tail: THREE.Object3D;
  handFan: THREE.Object3D;
  pawSide: 1 | -1;
  pawPos: THREE.Vector3;
  pawScale: THREE.Vector3;
  offPawPos: THREE.Vector3;
  tailRestX: number;
  handFanRestY: number;
  handFanRestRotX: number;
  active: {
    kind: CatCardActionKind;
    elapsed: number;
    duration: number;
    intensity: number;
  } | null;
}

export interface CatCardMotionPose {
  bodyOffsetY: number;
  bodyOffsetZ: number;
  bodyYawOffset: number;
}

const SLAM_EXACT_CARDS = new Set<CardType>([
  'attack',
  'targetedAttack',
  'personalAttack',
  'attackDead',
  'noDefuseAttack',
  'lowHandAttack',
  'nope',
  'counterNope',
  'lowHandNope',
  'noDefuseNope',
  'reflect',
  'divinePower',
  'catomicBomb',
  'heavenlyInferno',
  'rpsAllIn',
  'barking',
  'massRevive',
]);

export function getCardPlayIntensity(cardType: CardType): {
  kind: 'play' | 'slam';
  intensity: number;
} {
  if (
    SLAM_EXACT_CARDS.has(cardType) ||
    cardType.startsWith('ritual') ||
    cardType.startsWith('env')
  ) {
    return { kind: 'slam', intensity: 1.25 };
  }
  return { kind: 'play', intensity: 1.0 };
}

export function createCatCardMotion(params: {
  paw: THREE.Object3D;
  offPaw: THREE.Object3D;
  body: THREE.Object3D;
  head: THREE.Object3D;
  tail: THREE.Object3D;
  handFan: THREE.Object3D;
  pawSide: 1 | -1;
}): CatCardMotion {
  return {
    paw: params.paw,
    offPaw: params.offPaw,
    body: params.body,
    head: params.head,
    tail: params.tail,
    handFan: params.handFan,
    pawSide: params.pawSide,
    pawPos: params.paw.position.clone(),
    pawScale: params.paw.scale.clone(),
    offPawPos: params.offPaw.position.clone(),
    tailRestX: params.tail.rotation.x,
    handFanRestY: params.handFan.position.y,
    handFanRestRotX: params.handFan.rotation.x,
    active: null,
  };
}

export function triggerCatCardMotion(
  motion: CatCardMotion,
  kind: CatCardActionKind,
  intensity = 1,
): void {
  const duration =
    kind === 'slam'
      ? 0.62
      : kind === 'channel'
        ? 0.72
        : kind === 'recoil'
          ? 0.50
          : kind === 'play'
            ? 0.56
            : 0.48;
  motion.active = {
    kind,
    elapsed: 0,
    duration,
    intensity: Math.max(0.6, Math.min(1.6, intensity)),
  };
}

function resetRestingJoints(motion: CatCardMotion, resetHandFan: boolean): void {
  motion.paw.position.copy(motion.pawPos);
  motion.paw.scale.copy(motion.pawScale);
  motion.offPaw.position.copy(motion.offPawPos);
  motion.body.rotation.x = 0;
  motion.body.rotation.z = 0;
  motion.body.scale.set(1, 1, 1);
  motion.tail.rotation.x = motion.tailRestX;
  if (resetHandFan) {
    motion.handFan.position.y = motion.handFanRestY;
    motion.handFan.rotation.x = motion.handFanRestRotX;
  }
}

export function applyCatCardMotion(
  motion: CatCardMotion,
  dt: number,
  reducedMotion: boolean,
  teaGardenActive = true,
): CatCardMotionPose {
  const resetHandFan = !teaGardenActive;
  if (reducedMotion || !motion.active) {
    if (reducedMotion) motion.active = null;
    resetRestingJoints(motion, resetHandFan);
    return { bodyOffsetY: 0, bodyOffsetZ: 0, bodyYawOffset: 0 };
  }

  motion.active.elapsed += Math.max(0, dt);
  const { kind, elapsed, duration, intensity: s } = motion.active;
  const t = Math.min(1, elapsed / duration);

  resetRestingJoints(motion, resetHandFan);

  if (t >= 1) {
    motion.active = null;
    return { bodyOffsetY: 0, bodyOffsetZ: 0, bodyYawOffset: 0 };
  }

  const side = motion.pawSide;
  let bodyOffsetY = 0;
  let bodyOffsetZ = 0;
  let bodyYawOffset = 0;

  if (kind === 'draw') {
    if (t < 0.45) {
      const p = t / 0.45;
      const reach = Math.sin(p * Math.PI * 0.5);
      bodyOffsetZ = 0.24 * reach;
      motion.body.rotation.x = 0.16 * reach;
      motion.paw.position.z += 0.52 * reach;
      motion.paw.position.y += 0.24 * reach;
      motion.head.rotation.x += 0.12 * reach;
    } else {
      const p = (t - 0.45) / 0.55;
      const pull = 1 - p;
      const easePull = pull * pull;
      bodyOffsetZ = 0.24 * easePull;
      bodyOffsetY = 0.1 * Math.sin(p * Math.PI);
      motion.body.rotation.x = 0.16 * easePull;
      motion.paw.position.z += 0.52 * easePull;
      motion.paw.position.y += 0.24 * easePull;
      motion.head.rotation.x += 0.12 * easePull;
      motion.handFan.position.y += 0.08 * Math.sin(p * Math.PI);
    }
    return { bodyOffsetY, bodyOffsetZ, bodyYawOffset };
  }

  if (kind === 'recoil') {
    const peak = t < 0.35 ? Math.sin((t / 0.35) * (Math.PI * 0.5)) : Math.pow(1 - (t - 0.35) / 0.65, 2);
    bodyOffsetZ = -0.26 * peak * s;
    bodyOffsetY = 0.08 * peak * s;
    bodyYawOffset = -0.14 * side * peak;
    motion.body.rotation.x = -0.22 * peak * s;
    motion.paw.position.y += 0.32 * peak * s;
    motion.paw.position.z -= 0.12 * peak * s;
    motion.offPaw.position.y += 0.28 * peak * s;
    motion.offPaw.position.z -= 0.10 * peak * s;
    motion.head.rotation.x -= 0.16 * peak;
    motion.tail.rotation.x = motion.tailRestX + 0.32 * peak;
    return { bodyOffsetY, bodyOffsetZ, bodyYawOffset };
  }

  if (kind === 'channel') {
    const curve = t < 0.5 ? Math.sin((t / 0.5) * (Math.PI * 0.5)) : Math.pow(1 - (t - 0.5) / 0.5, 1.8);
    bodyOffsetY = 0.12 * curve * s;
    motion.body.rotation.x = -0.09 * curve;
    motion.paw.position.y += 0.34 * curve * s;
    motion.paw.position.z += 0.24 * curve * s;
    motion.offPaw.position.y += 0.34 * curve * s;
    motion.offPaw.position.z += 0.24 * curve * s;
    motion.head.rotation.x -= 0.14 * curve;
    motion.handFan.position.y += 0.12 * curve;
    return { bodyOffsetY, bodyOffsetZ, bodyYawOffset };
  }

  // 'play' & 'slam': Beat 1 Wind-up -> Beat 2 Snap Forward Throw -> Beat 3 Elastic Settle
  if (t < 0.28) {
    const p = t / 0.28;
    const w = 1 - (1 - p) * (1 - p);
    bodyYawOffset = -0.24 * side * w * s;
    motion.body.rotation.x = -0.14 * w * s;
    motion.body.scale.set(1 + 0.04 * w, 1 - 0.05 * w, 1 + 0.04 * w);

    motion.paw.position.y += 0.36 * w * s;
    motion.paw.position.z += 0.14 * w * s;
    motion.paw.position.x += 0.12 * side * w * s;

    motion.handFan.position.y += 0.11 * w;
    motion.handFan.rotation.x -= 0.18 * w;
    motion.head.rotation.x -= 0.09 * w;
    motion.head.rotation.z -= 0.11 * side * w;
  } else if (t < 0.56) {
    const p = (t - 0.28) / 0.28;
    const thrust = 1 - (1 - p) * (1 - p);
    const peak = Math.sin(p * Math.PI);

    bodyOffsetZ = 0.38 * thrust * s;
    bodyOffsetY = 0.1 * peak * s;
    bodyYawOffset = (-0.24 * (1 - p) + 0.30 * thrust) * side * s;
    motion.body.rotation.x = 0.28 * thrust * s;
    motion.body.scale.set(1 - 0.04 * peak, 1 + 0.07 * peak, 1 - 0.04 * peak);

    motion.paw.position.z += 0.64 * thrust * s;
    motion.paw.position.y += (0.28 * (1 - p) + 0.04) * s;
    motion.paw.position.x -= 0.08 * side * thrust * s;
    motion.paw.scale.multiplyScalar(1 + 0.18 * peak);

    if (side === 1) motion.offPaw.position.z -= 0.08 * thrust;
    motion.tail.rotation.x = motion.tailRestX - 0.38 * thrust * s;
    motion.head.rotation.x += 0.14 * thrust;
  } else {
    const p = (t - 0.56) / 0.44;
    const rem = (1 - p) * (1 - p);

    bodyOffsetZ = 0.38 * rem * s;
    bodyYawOffset = 0.30 * side * rem * s;
    motion.body.rotation.x = 0.28 * rem * s;
    motion.paw.position.z += 0.64 * rem * s;
    motion.paw.position.y += 0.04 * rem * s;
    motion.paw.position.x -= 0.08 * side * rem * s;
    if (side === 1) motion.offPaw.position.z -= 0.08 * rem;
    motion.tail.rotation.x = motion.tailRestX - 0.38 * rem * s;
    motion.head.rotation.x += 0.14 * rem;
  }

  return { bodyOffsetY, bodyOffsetZ, bodyYawOffset };
}
