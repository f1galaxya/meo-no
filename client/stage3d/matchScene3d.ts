import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import {
  createScenicWorld,
  SCENIC_WORLD_CONFIG,
  type ScenicWorld,
} from './scenicWorlds.ts';
import type {
  EnvironmentWorld,
  EnvironmentWorldLighting,
} from './envWorlds/index.ts';
import {
  applyCatCardMotion,
  createCatCardMotion,
  getCardPlayIntensity,
  triggerCatCardMotion,
  type CatCardMotion,
} from './catCardMotion.ts';
import { createTeaSeatMotion, updateTeaSeatMotion, type TeaSeatMotion } from './teaSeatMotion.ts';
import { createTeaTable } from './teaTable.ts';
import { addCatFaceDetails, createCatTailGeometry } from './catSculpt.ts';
import { ALL_CARD_TYPES } from '../../shared/cards.ts';
import type { CardEffectKind, CardType, EnvironmentType, PlayerView, PublicPlayer } from '../../shared/types.ts';
import { getCardName, getCardNameStyle, type CardNameStyle } from '../cardNaming.ts';
import { getEnvironmentTheme, isEnvironmentType } from '../environmentThemes.ts';
import {
  isScenic3DTheme,
  type Quality3DSetting,
  type ScenicThemeId,
  type TableThemeId,
} from '../themes.ts';
import { StageAudioEngine } from './audio3d.ts';
import {
  AnimationQueue,
  ArenaEventBus,
  ArenaStateAdapter,
  type ArenaEvent,
  type QueueStatus,
  type QueuedAnimation,
} from './arenaEvents.ts';
import { getCardAnimationSpec, type ArenaSfxKind, type CardAnimSpec } from './cardAnimations.ts';
import {
  getCardChoreography,
  resolveCardChoreography,
} from './cardChoreography.ts';
import {
  PersistentTableEffects,
  spawnCardChoreographyFx,
} from './cardProps3d.ts';
import {
  createSkyLightningBolts,
  getEnvImpactProfile,
  resolveEnvImpactKind,
  type EnvImpactProfile,
  type EnvLeafForces,
} from './environmentFx.ts';
import { createCardBackTexture, createGameCardTexture } from './gameCardTextures.ts';
import {
  instantiateWuxiaCat,
  loadWuxiaCatAsset,
  type LoadedWuxiaCat,
  type WuxiaCatInstance,
} from './wuxiaCatLoader.ts';

export interface Match3DSyncInput {
  game: PlayerView;
  myId: string;
  theme: TableThemeId;
  qualityMode?: Quality3DSetting;
  canDraw: boolean;
  dragActive?: boolean;
  avatarsById?: Record<string, string>;
  muted?: boolean;
  musicEnabled?: boolean;
  previewEnvironment?: EnvironmentType | null;
  cardNameStyle?: CardNameStyle;
}

export interface Match3DQtePrompt {
  id: number;
  kind: 'parry' | 'nopeQi' | 'acupoint';
  cardType: CardType;
  actorId: string;
  targetId?: string;
  expiresAt: number;
}

export interface Match3DPerfSample {
  fps: number;
  tier: QualityTier;
  drawCalls: number;
}

export interface Match3DCallbacks {
  onDrawClick: () => void;
  onDiscardClick?: () => void;
  onBackgroundClick?: () => void;
  onQueueChange?: (status: QueueStatus) => void;
  onComboChange?: (comboCount: number) => void;
  onQtePrompt?: (prompt: Match3DQtePrompt | null) => void;
  onDrawHoverChange?: (hovered: boolean) => void;
  onOrbitChange?: (isRotated: boolean) => void;
  onPerfSample?: (sample: Match3DPerfSample) => void;
}

/**
 * Computes a smooth, continuous 360-degree orbited camera position & lookAt target
 * around `pivot`. When yawOffset === 0 and pitchOffset === 0, matches restingPose exactly.
 */
export function computeOrbitedCameraPose(
  restingPos: THREE.Vector3,
  restingTarget: THREE.Vector3,
  pivot: THREE.Vector3,
  yawOffset: number,
  pitchOffset: number,
  outPos: THREE.Vector3,
  outTarget: THREE.Vector3,
): void {
  const dx = restingPos.x - pivot.x;
  const dy = restingPos.y - pivot.y;
  const dz = restingPos.z - pivot.z;
  const radius = Math.max(1, Math.hypot(dx, dy, dz));
  const baseYaw = Math.atan2(dx, dz);
  const basePitch = Math.asin(THREE.MathUtils.clamp(dy / radius, -0.95, 0.95));

  const yaw = baseYaw + yawOffset;
  const pitch = THREE.MathUtils.clamp(basePitch + pitchOffset, 0.12, 1.18);
  const cosP = Math.cos(pitch);

  outPos.set(
    pivot.x + radius * cosP * Math.sin(yaw),
    pivot.y + radius * Math.sin(pitch),
    pivot.z + radius * cosP * Math.cos(yaw),
  );

  const blend = Math.min(1, Math.hypot(yawOffset, pitchOffset) / 0.35);
  outTarget.lerpVectors(restingTarget, pivot, blend);
}

type QualityTier = 'high' | 'medium' | 'low';

interface ThemeColors {
  bg: number;
  feltOuter: string;
  feltInner: string;
  rim: number;
  accent: number;
  ember: number;
}

const THEME_PALETTE: Record<TableThemeId, ThemeColors> = {
  'lavender-teahouse': {
    bg: 0x221736, feltOuter: '#3c2a44', feltInner: '#6b548f', rim: 0x764332,
    accent: 0xf8d59c, ember: 0xffbd76,
  },
  'sakura-moonlight': {
    bg: 0x1b122c, feltOuter: '#341e38', feltInner: '#6b3b5d', rim: 0x5c2b3d,
    accent: 0xf9b4cb, ember: 0xff9eb5,
  },
  'bamboo-firefly': {
    bg: 0x0c1e1d, feltOuter: '#143329', feltInner: '#245845', rim: 0x3b4828,
    accent: 0xbef264, ember: 0xfde047,
  },
  'aurora-snowfield': {
    bg: 0x0d1b32, feltOuter: '#172b47', feltInner: '#284a6e', rim: 0x3a4861,
    accent: 0x67e8f9, ember: 0xffba69,
  },
  'golden-cloudsea': {
    bg: 0x241424, feltOuter: '#3d2224', feltInner: '#704431', rim: 0x6d3b21,
    accent: 0xfcd34d, ember: 0xffaa44,
  },
  'casino-emerald': {
    bg: 0x0f1916,
    feltOuter: '#1b2e26',
    feltInner: '#28493b',
    rim: 0x5c361c,
    accent: 0xd97706,
    ember: 0xf59e0b,
  },
  'crimson-velvet': {
    bg: 0x1c0a0e,
    feltOuter: '#4c111b',
    feltInner: '#7f1d1d',
    rim: 0x451a13,
    accent: 0xfbbf24,
    ember: 0xef4444,
  },
  'master-duel': {
    bg: 0x0a1022,
    feltOuter: '#172554',
    feltInner: '#1e3a8a',
    rim: 0x334155,
    accent: 0x38bdf8,
    ember: 0xa855f7,
  },
  'midnight-nebula': {
    bg: 0x130924,
    feltOuter: '#2e1065',
    feltInner: '#4c1d95',
    rim: 0x312e81,
    accent: 0xc084fc,
    ember: 0xf472b6,
  },
  'tavern-wood': {
    bg: 0x1a1109,
    feltOuter: '#452815',
    feltInner: '#784421',
    rim: 0x2e1709,
    accent: 0xfbbf24,
    ember: 0xea580c,
  },
  'volcano-cat': {
    bg: 0x190907,
    feltOuter: '#45120c',
    feltInner: '#7c1d10',
    rim: 0x27120d,
    accent: 0xf97316,
    ember: 0xef4444,
  },
};

const CAT_COLORS = [
  0xf97316,
  0x38bdf8,
  0xfbbf24,
  0xc084fc,
  0x34d399,
  0xf43f5e,
  0x60a5fa,
  0xfb923c,
];

const SECT_ROBES = [
  { robe: 0xf1f5f9, sash: 0xd97706 }, // Hoa Sơn
  { robe: 0x0284c7, sash: 0xfbbf24 }, // Võ Đang
  { robe: 0xdc2626, sash: 0x1e293b }, // Hiệp Khách
  { robe: 0xf43f5e, sash: 0xfde047 }, // Nga Mi
  { robe: 0x10b981, sash: 0xfef3c7 }, // Tiêu Dao
  { robe: 0x92400e, sash: 0xf59e0b }, // Cái Bang
  { robe: 0xea580c, sash: 0x7c2d12 }, // Thiếu Lâm
  { robe: 0x1e1b4b, sash: 0xfacc15 }, // Minh Giáo
];

interface ParticleSlot {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  color: THREE.Color;
  life: number;
  maxLife: number;
  gravity: number;
  scale0: number;
}

class ParticlePool {
  public readonly mesh: THREE.InstancedMesh;
  private slots: ParticleSlot[] = [];
  private cursor = 0;
  private capacity: number;
  private dummy = new THREE.Object3D();
  private geo: THREE.SphereGeometry;
  private mat: THREE.MeshBasicMaterial;
  private colorDirty = false;
  public densityScale = 1.0;

  constructor(capacity = 260) {
    this.capacity = capacity;
    this.geo = new THREE.SphereGeometry(0.085, 7, 7);
    this.mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;

    const zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
    const white = new THREE.Color(0xffffff);
    for (let i = 0; i < capacity; i += 1) {
      this.slots.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        color: new THREE.Color(0xffffff),
        life: 0,
        maxLife: 1,
        gravity: 3,
        scale0: 1,
      });
      this.mesh.setMatrixAt(i, zeroMatrix);
      this.mesh.setColorAt(i, white);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  emit(
    origin: THREE.Vector3,
    colorHex: number,
    count: number,
    speed: number,
    life: number,
    gravity: number,
    spread = 1.0,
  ): void {
    const scaledCount = Math.max(1, Math.round(count * this.densityScale));
    for (let i = 0; i < scaledCount; i += 1) {
      const idx = this.cursor;
      this.cursor = (this.cursor + 1) % this.capacity;
      const s = this.slots[idx];
      s.active = true;
      s.pos.copy(origin);
      s.pos.x += (Math.random() - 0.5) * 0.16 * spread;
      s.pos.z += (Math.random() - 0.5) * 0.16 * spread;
      const theta = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.85) * speed;
      s.vel.set(
        Math.cos(theta) * spd * spread,
        (0.45 + Math.random() * 1.1) * speed * 0.72,
        Math.sin(theta) * spd * spread,
      );
      s.color.setHex(colorHex);
      s.life = 0;
      s.maxLife = life * (0.7 + Math.random() * 0.5);
      s.gravity = gravity;
      s.scale0 = 0.65 + Math.random() * 0.85;
      this.mesh.setColorAt(idx, s.color);
      this.colorDirty = true;
    }
  }

  update(dt: number): void {
    let anyActive = false;
    for (let i = 0; i < this.capacity; i += 1) {
      const s = this.slots[i];
      if (!s.active) continue;
      anyActive = true;
      s.life += dt;
      const t = Math.min(1, s.life / s.maxLife);
      if (t >= 1) {
        s.active = false;
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      s.vel.y -= s.gravity * dt;
      s.pos.addScaledVector(s.vel, dt);
      this.dummy.position.copy(s.pos);
      this.dummy.scale.setScalar(s.scale0 * (1 - t * 0.85));
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (anyActive) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }
    if (this.colorDirty && this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
      this.colorDirty = false;
    }
  }

  dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
    this.mesh.dispose();
  }
}

interface MapleLeafState {
  pos: THREE.Vector3;
  rot: THREE.Vector3;
  speed: number;
  phase: number;
  baseColor: THREE.Color;
}

class MapleLeafPool {
  public readonly mesh: THREE.InstancedMesh;
  private leaves: MapleLeafState[] = [];
  private count: number;
  private dummy = new THREE.Object3D();
  private geo: THREE.PlaneGeometry;
  private mat: THREE.MeshBasicMaterial;
  private tmpColor = new THREE.Color();
  private tintColorObj = new THREE.Color();
  private needsColorReset = false;

  constructor(count = 64) {
    this.count = count;
    this.geo = new THREE.PlaneGeometry(0.16, 0.16);
    this.mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.86,
    });
    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, count);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;

    const palette = [0xdc2626, 0xea580c, 0xd97706, 0xb91c1c];
    for (let i = 0; i < count; i += 1) {
      const baseColor = new THREE.Color(palette[i % palette.length]);
      this.leaves.push({
        pos: new THREE.Vector3(
          (Math.random() - 0.5) * 11,
          0.4 + Math.random() * 5.2,
          (Math.random() - 0.5) * 9,
        ),
        rot: new THREE.Vector3(Math.random() * 3, Math.random() * 3, Math.random() * 3),
        speed: 0.4 + Math.random() * 0.45,
        phase: Math.random() * Math.PI * 2,
        baseColor,
      });
      this.mesh.setColorAt(i, baseColor);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(
    dt: number,
    elapsed: number,
    direction: 1 | -1,
    envForces?: EnvLeafForces,
    impulseOrigin?: THREE.Vector3,
    envStrength = 0,
  ): void {
    const activeEnv = envForces && envStrength > 0.01 ? envForces : null;
    const effDt =
      dt * (activeEnv ? THREE.MathUtils.lerp(1, activeEnv.timeScale, envStrength) : 1);
    const ox = impulseOrigin?.x ?? 0;
    const oz = impulseOrigin?.z ?? 0;
    const swirlVel = activeEnv ? activeEnv.swirlBoost * envStrength : 0;
    const radialVel = activeEnv ? activeEnv.radialImpulse * envStrength : 0;
    const liftVel = activeEnv ? activeEnv.verticalLift * envStrength : 0;
    const tintAmt = activeEnv ? activeEnv.tintMix * envStrength : 0;
    if (tintAmt > 0 && activeEnv) {
      this.tintColorObj.setHex(activeEnv.tintColor);
    }

    for (let i = 0; i < this.count; i += 1) {
      const lf = this.leaves[i];
      lf.pos.y += (liftVel - lf.speed) * effDt;
      lf.pos.x += Math.cos(elapsed * 0.9 + lf.phase) * 0.48 * effDt * direction;
      lf.pos.z += Math.sin(elapsed * 0.7 + lf.phase) * 0.25 * effDt;

      if (Math.abs(swirlVel) > 0.01) {
        const dist = Math.hypot(lf.pos.x, lf.pos.z) + 0.25;
        const tx = (-lf.pos.z / dist) * direction;
        const tz = (lf.pos.x / dist) * direction;
        lf.pos.x += tx * swirlVel * dt;
        lf.pos.z += tz * swirlVel * dt;
      }

      if (Math.abs(radialVel) > 0.01) {
        const rx = lf.pos.x - ox;
        const rz = lf.pos.z - oz;
        const rLen = Math.hypot(rx, rz) + 0.35;
        lf.pos.x += (rx / rLen) * radialVel * dt;
        lf.pos.z += (rz / rLen) * radialVel * dt;
      }

      if (lf.pos.y < 0.05) {
        lf.pos.y = 5.4;
        lf.pos.x = (Math.random() - 0.5) * 11;
        lf.pos.z = (Math.random() - 0.5) * 9;
      } else if (lf.pos.y > 6.8) {
        lf.pos.y = 0.25 + Math.random() * 0.8;
      }
      if (Math.abs(lf.pos.x) > 6.8 || Math.abs(lf.pos.z) > 6.0) {
        lf.pos.x = (Math.random() - 0.5) * 9;
        lf.pos.z = (Math.random() - 0.5) * 7.5;
      }

      this.dummy.position.copy(lf.pos);
      this.dummy.rotation.set(
        lf.rot.x + elapsed * (1.4 + Math.abs(swirlVel) * 0.25),
        lf.rot.y + elapsed * (1.1 + Math.abs(swirlVel) * 0.2) * direction,
        lf.rot.z,
      );
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);

      if (tintAmt > 0) {
        this.tmpColor.copy(lf.baseColor).lerp(this.tintColorObj, tintAmt);
        this.mesh.setColorAt(i, this.tmpColor);
      } else if (this.needsColorReset) {
        this.mesh.setColorAt(i, lf.baseColor);
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (tintAmt > 0) {
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
      this.needsColorReset = true;
    } else if (this.needsColorReset) {
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
      this.needsColorReset = false;
    }
  }

  dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
    this.mesh.dispose();
  }
}

interface FlyingCardAnim {
  mesh: THREE.Mesh;
  start: THREE.Vector3;
  end: THREE.Vector3;
  peakY: number;
  elapsed: number;
  duration: number;
  startRotZ: number;
  endRotZ: number;
  spinY: number;
  delay?: number;
  startAnchor?: THREE.Object3D;
  onLand?: () => void;
}

interface ShockRingAnim {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  elapsed: number;
  duration: number;
  maxScale: number;
}

interface FloatingBannerAnim {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  startY: number;
  elapsed: number;
  duration: number;
}

interface PropVisualAnim {
  obj: THREE.Object3D;
  elapsed: number;
  duration: number;
  onUpdate: (t: number) => void;
  onDone?: () => void;
}

interface DashStrikeAnim {
  elapsed: number;
  duration: number;
  startPos: THREE.Vector3;
  strikePos: THREE.Vector3;
  impactDone: boolean;
  color: number;
  intensity: number;
  targetSeat: CatSeat;
  stampText?: string;
}

interface CatSeat {
  playerId: string;
  seatIndex: number;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  tailMesh: THREE.Mesh;
  bodyMat: THREE.MeshStandardMaterial;
  turnRing: THREE.Mesh;
  turnRingMat: THREE.MeshBasicMaterial;
  ghostGroup: THREE.Group;
  ghostOrbitAngle: number;
  scorchMesh: THREE.Mesh;
  blindProp: THREE.Group;
  towerProp: THREE.Group;
  cicadaProp: THREE.Mesh;
  thiefProp: THREE.Group;
  markProp: THREE.Mesh;
  handFanGroup: THREE.Group;
  teaMotion: TeaSeatMotion;
  cardMotion: CatCardMotion;
  nameSprite: THREE.Sprite;
  labelKey: string;
  basePos: THREE.Vector3;
  baseYaw: number;
  hopTimer: number;
  hopAmp: number;
  recoilZ: number;
  lungeTimer: number;
  dizzySpin: number;
  explodeFlyTimer: number;
  throneLift: number;
  hitFlashTimer: number;
  qiChargeTimer: number;
  dashAnim: DashStrikeAnim | null;
  proceduralNodes: THREE.Object3D[];
  wuxiaCat: WuxiaCatInstance | null;
}

function hashTilt(seed: number): number {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  const frac = s - Math.floor(s);
  return (frac * 2 - 1) * ((12 * Math.PI) / 180);
}

function createFeltTexture(outer: string, inner: string): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;
  const grad = ctx.createRadialGradient(cx, cy, 30, cx, cy, 256);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.75, outer);
  grad.addColorStop(1, '#090c10');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Wooden plank & Bagua octagon lines
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.14)';
  ctx.lineWidth = 3;
  for (const r of [110, 175, 232]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 110, cy + Math.sin(a) * 110);
    ctx.lineTo(cx + Math.cos(a) * 232, cy + Math.sin(a) * 232);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createTaijiTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;
  const r = 210;

  ctx.clearRect(0, 0, size, size);

  // Outer gold & cinnabar ring
  ctx.beginPath();
  ctx.arc(cx, cy, r + 18, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
  ctx.lineWidth = 8;
  ctx.stroke();

  // Yang half (warm Dó-paper gold-cream)
  ctx.beginPath();
  ctx.arc(cx, cy, r, -Math.PI / 2, Math.PI / 2, false);
  ctx.fillStyle = 'rgba(254, 243, 199, 0.28)';
  ctx.fill();

  // Yin half (deep ink/cinnabar)
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI / 2, -Math.PI / 2, false);
  ctx.fillStyle = 'rgba(153, 27, 27, 0.34)';
  ctx.fill();

  // S-curve lobes
  ctx.beginPath();
  ctx.arc(cx, cy - r / 2, r / 2, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(254, 243, 199, 0.28)';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy + r / 2, r / 2, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(153, 27, 27, 0.34)';
  ctx.fill();

  // Eyes
  ctx.beginPath();
  ctx.arc(cx, cy - r / 2, 24, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(153, 27, 27, 0.65)';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy + r / 2, 24, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(254, 243, 199, 0.65)';
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createNameplateSprite(
  name: string,
  avatar: string,
  handCount: number,
  alive: boolean,
  isTurn: boolean,
  isMe: boolean,
  blind?: boolean,
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 360;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  ctx.beginPath();
  ctx.roundRect(8, 12, 344, 72, 36);
  ctx.fillStyle = !alive
    ? 'rgba(15, 23, 42, 0.72)'
    : isTurn
      ? 'rgba(124, 45, 18, 0.94)'
      : 'rgba(24, 18, 16, 0.88)';
  ctx.fill();

  ctx.lineWidth = isTurn ? 5 : 3;
  ctx.strokeStyle = !alive
    ? '#64748b'
    : isTurn
      ? '#fbbf24'
      : isMe
        ? '#34d399'
        : 'rgba(250, 204, 21, 0.32)';
  ctx.stroke();

  ctx.font = '34px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(alive ? avatar || '🐱' : '👻', 24, 49);

  const label = `${isMe ? '★ ' : ''}${name}`;
  ctx.font = '700 24px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = alive ? '#fef3c7' : '#94a3b8';
  let clipped = label;
  while (clipped.length > 2 && ctx.measureText(clipped).width > 185) {
    clipped = `${clipped.slice(0, -2)}…`;
  }
  ctx.fillText(clipped, 72, 48);

  const badgeText = alive ? `${blind ? '🙈 ' : ''}🃏${handCount}` : 'VỌNG';
  ctx.font = '800 22px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillStyle = !alive ? '#f87171' : isTurn ? '#fde047' : '#fed7aa';
  ctx.fillText(badgeText, 332, 48);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.56, 0.42, 1);
  return sprite;
}

/** Calligraphy brush-stroke banner on Dó-paper scroll with ink bleed & red seal */
function createCalligraphyBannerSprite(text: string, accentColor: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 176;
  const ctx = canvas.getContext('2d')!;

  // Dó-paper scroll body with cinnabar & gold frame
  ctx.beginPath();
  ctx.roundRect(24, 28, 592, 120, 22);
  const paperGrad = ctx.createLinearGradient(24, 28, 616, 148);
  paperGrad.addColorStop(0, 'rgba(38, 22, 16, 0.94)');
  paperGrad.addColorStop(0.5, 'rgba(62, 27, 19, 0.96)');
  paperGrad.addColorStop(1, 'rgba(28, 16, 12, 0.94)');
  ctx.fillStyle = paperGrad;
  ctx.fill();

  ctx.lineWidth = 5;
  ctx.strokeStyle = '#facc15';
  ctx.stroke();

  // Ink-bleed brush splatter dots
  ctx.fillStyle = 'rgba(250, 204, 21, 0.16)';
  for (let i = 0; i < 14; i += 1) {
    ctx.beginPath();
    ctx.arc(52 + i * 40, 36 + ((i * 29) % 100), 4 + (i % 5), 0, Math.PI * 2);
    ctx.fill();
  }

  // Red Cinnabar Seal square on left
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(44, 52, 72, 72);
  ctx.strokeStyle = '#fca5a5';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(48, 56, 64, 64);
  ctx.font = '900 32px "Georgia", "Times New Roman", serif';
  ctx.fillStyle = '#fef2f2';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('VÕ', 80, 88);

  // Brush calligraphy title
  let fontSize = 52;
  ctx.font = `900 ${fontSize}px "Georgia", "Times New Roman", serif`;
  while (fontSize > 28 && ctx.measureText(text).width > 456) {
    fontSize -= 2;
    ctx.font = `900 ${fontSize}px "Georgia", "Times New Roman", serif`;
  }
  ctx.lineWidth = 11;
  ctx.strokeStyle = '#09090b';
  ctx.strokeText(text, 362, 90);
  ctx.fillStyle = accentColor;
  ctx.fillText(text, 362, 90);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(3.25, 0.92, 1);
  return sprite;
}

/** Phase-D Red Cinnabar Seal Stamp ("+2 LƯỢT!", "BẾ NHÃN!", "HÓA GIẢI!") */
function createRedSealSprite(stampText: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.beginPath();
  ctx.roundRect(14, 16, 292, 96, 16);
  ctx.fillStyle = 'rgba(153, 27, 27, 0.94)';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#fde047';
  ctx.stroke();

  ctx.font = '900 36px "Georgia", "Segoe UI", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fef08a';
  ctx.fillText(stampText, 160, 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.85, 0.74, 1);
  return sprite;
}

function createCauldronCountSprite(deckCount: number, dangerTop: boolean, teaGarden = false): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 240;
  canvas.height = 80;
  const ctx = canvas.getContext('2d')!;

  ctx.beginPath();
  ctx.roundRect(10, 10, 220, 60, 30);
  ctx.fillStyle = dangerTop ? 'rgba(127, 29, 29, 0.92)' : 'rgba(28, 25, 23, 0.88)';
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = dangerTop ? '#f87171' : '#f59e0b';
  ctx.stroke();

  ctx.font = '800 26px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = dangerTop ? '#fecaca' : '#fef3c7';
  const label = teaGarden ? `${deckCount} lá` : `ĐAN LÔ: ${deckCount}`;
  ctx.fillText(dangerTop ? `🔥 ${label}` : label, 120, 41);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.94, 0.32, 1);
  return sprite;
}

function createEmoteBubbleSprite(emote: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  ctx.beginPath();
  ctx.arc(80, 74, 54, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#fbbf24';
  ctx.stroke();

  ctx.font = '68px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(emote, 80, 77);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.05, 1.05, 1);
  return sprite;
}

function mapEffectToCardType(effect: CardEffectKind, explicitType?: CardType): string {
  if (explicitType) return explicitType;
  switch (effect) {
    case 'reverse':
      return 'reverse';
    case 'alterFuture':
      return 'alterFuture';
    case 'swapTopBottom':
      return 'swapTopBottom';
    case 'catomicBomb':
      return 'catomicBomb';
    case 'superSkip':
      return 'superSkip';
    case 'future':
      return 'future';
    case 'clairvoyance':
      return 'clairvoyance';
    case 'shuffle':
      return 'shuffle';
    case 'skip':
      return 'skip';
    case 'revive':
      return 'zombieKitten';
    case 'garbage':
      return 'garbageCollection';
    case 'potluck':
      return 'potluck';
    case 'feedDead':
      return 'feedTheDead';
    case 'towerOfPower':
      return 'towerOfPower';
    case 'mark':
      return 'mark';
    case 'curseCatButt':
      return 'curseCatButt';
    case 'bury':
      return 'bury';
    case 'digDeeper':
      return 'digDeeper';
    case 'drawBottom':
      return 'drawBottom';
    case 'illTakeThat':
      return 'illTakeThat';
    case 'five':
      return 'clone';
    case 'gambleDice':
      return 'gambleMagicDice';
    case 'gambleCoin':
      return 'gambleDefuseCoin';
    case 'rpsDuel':
      return 'rpsAllIn';
    case 'ritual':
      return 'ritualSupremeOrder';
    case 'trap':
      return 'qiDispersion';
    case 'environment':
      return 'envSilentValley';
    default:
      return effect;
  }
}

export class Match3DController {
  private container: HTMLElement;
  private callbacks: Match3DCallbacks;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private composerTarget: THREE.WebGLRenderTarget | null = null;
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();

  private bus = new ArenaEventBus();
  private adapter = new ArenaStateAdapter();
  private queue = new AnimationQueue();
  private audio = new StageAudioEngine();
  private particlePool = new ParticlePool(260);
  private maplePool = new MapleLeafPool(64);
  private persistentFx = new PersistentTableEffects();
  private readonly eventViews = new WeakMap<ArenaEvent, { before: PlayerView; after: PlayerView }>();
  private pendingEventBatch: ArenaEvent[] = [];

  private traditionalTable = new THREE.Group();
  private drawOrnaments = new THREE.Group();
  private discardOrnaments = new THREE.Group();
  private scenicWorld?: ScenicWorld;
  private activeEnvWorld: EnvironmentWorld | null = null;
  private envWorldModulePromise: Promise<typeof import('./envWorlds/index.ts')> | null = null;
  private envWorldLoadSeq = 0;
  private envTransition: {
    elapsed: number;
    duration: number;
    swapAt: number;
    swapped: boolean;
    mesh: THREE.Group;
    ringGeo: THREE.RingGeometry;
    haloGeo: THREE.TorusGeometry;
    domeGeo: THREE.SphereGeometry;
    ringMat: THREE.MeshBasicMaterial;
    haloMat: THREE.MeshBasicMaterial;
    domeMat: THREE.MeshBasicMaterial;
    onSwap: () => void;
  } | null = null;
  private teaTable?: ReturnType<typeof createTeaTable>;
  private restingCamera = new THREE.Vector3();
  private restingTarget = new THREE.Vector3();
  private readonly gardenOpeningCamera = new THREE.Vector3(2.8, 4.4, 14.4);
  private gardenOpeningStartedAt: number | null = null;
  private gardenLastActor: { id: string; time: number } | null = null;
  private gardenDeckTension = 0;
  private tableFeltMesh!: THREE.Mesh;
  private tableRimMesh!: THREE.Mesh;
  private tableFeltMat!: THREE.MeshStandardMaterial;
  private tableRimMat!: THREE.MeshStandardMaterial;
  private taijiMesh!: THREE.Mesh;
  private taijiTex!: THREE.CanvasTexture;
  private pitGlowMat!: THREE.MeshBasicMaterial;
  private hemiLight!: THREE.HemisphereLight;
  private keyLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private pitLight!: THREE.PointLight;
  private fxLight!: THREE.PointLight;
  private dirRingGroup = new THREE.Group();
  private dirRingMat!: THREE.MeshBasicMaterial;
  private pavilionGroup = new THREE.Group();
  private lanternGroups: THREE.Group[] = [];
  private lanternMats: THREE.MeshStandardMaterial[] = [];

  private themeBgColor = new THREE.Color(0x0f1916);
  private themeRimColor = new THREE.Color(0x5c361c);
  private get baseFogDensity(): number {
    return isScenic3DTheme(this.currentTheme) ? 0.014 : 0.028;
  }
  private readonly baseHemiSky = new THREE.Color(0xfef3c7);
  private readonly baseKeyColor = new THREE.Color(0xfffbeb);
  private readonly baseRimColor = new THREE.Color(0xfda4af);
  private readonly baseLanternColor = new THREE.Color(0xea580c);
  private readonly tmpColorA = new THREE.Color();
  private readonly tmpColorB = new THREE.Color();
  private envImpact: {
    profile: EnvImpactProfile;
    elapsed: number;
    duration: number;
    origin: THREE.Vector3;
  } | null = null;

  private drawGroup = new THREE.Group();
  private cauldronLidGroup = new THREE.Group();
  private cauldronLidPopTimer = 0;
  private cauldronCountSprite!: THREE.Sprite;
  private cauldronCountKey = '';
  private drawStackLayers: THREE.Mesh[] = [];
  private drawTopCardMesh!: THREE.Mesh;
  private drawTopMat!: THREE.MeshStandardMaterial;
  private drawHaloMesh!: THREE.Mesh;
  private drawHaloMat!: THREE.MeshBasicMaterial;

  private discardGroup = new THREE.Group();
  private discardMeshes: THREE.Mesh[] = [];
  private discardSlotMat!: THREE.MeshBasicMaterial;

  private throneGroup = new THREE.Group();
  private seatsGroup = new THREE.Group();
  private fxGroup = new THREE.Group();
  private seatByPlayerId = new Map<string, CatSeat>();
  private seatSignature = '';
  private wuxiaAsset: LoadedWuxiaCat | null = null;
  private disposed = false;

  private cardBackTex: THREE.CanvasTexture;
  private drawTopCardKey = 'back';
  private cardGeo = new THREE.BoxGeometry(0.92, 0.025, 1.3);
  private planeCardGeo = new THREE.PlaneGeometry(0.92, 1.3);
  private ringGeo = new THREE.RingGeometry(0.35, 0.48, 32);

  private flyingCards: FlyingCardAnim[] = [];
  private shockRings: ShockRingAnim[] = [];
  private floatingBanners: FloatingBannerAnim[] = [];
  private propAnims: PropVisualAnim[] = [];

  private currentTheme: TableThemeId | null = null;
  private activeEnvironmentType: EnvironmentType | null = null;
  private envTextureLoader = new THREE.TextureLoader();
  private envTextureCache = new Map<EnvironmentType, THREE.Texture>();
  private ambientEnvBoltTimer = 1.6;
  private ambientEnvParticleTimer = 0.25;
  private latestInput: Match3DSyncInput | null = null;
  private prevWinnerId = '';
  private drawHovered = false;
  private lastQueueStatusKey = '';

  private comboTimestamps: number[] = [];
  private qteSeq = 1;

  private qualityTier: QualityTier = 'high';
  private qualityMode: Quality3DSetting = 'auto';
  private highDprCap = 1.5;
  private composerInitFailed = false;
  private isMobile = false;
  private lastRenderTs = 0;
  private externalVfxActive = false;
  private reducedMotion = false;
  private mediaQuery: MediaQueryList | null = null;
  private fpsAccumSec = 0;
  private fpsFrames = 0;
  private highFpsStreakSec = 0;
  private lastUpgradeAtSec = -999;
  private perfSampleAccumSec = 0;
  private perfSampleFrames = 0;
  private readonly tmpVec3 = new THREE.Vector3();
  private cachedCanvasRect: DOMRect | null = null;
  private lastHoverRaycastTs = 0;

  private rafId = 0;
  private lastTs = 0;
  private elapsed = 0;
  private emberTimer = 0;
  private lanternSweepTimer = 0;
  private reverseSpinBoost = 0;
  private hitStopTimer = 0;
  private cameraFocusTarget = new THREE.Vector3(0, 0.35, 0.25);
  private cameraDesiredPos = new THREE.Vector3(0, 6.2, 8.6);
  private orbitYaw = 0;
  private orbitPitch = 0;
  private orbitRotatedNotified = false;
  private orbitPointerId: number | null = null;
  private orbitStartX = 0;
  private orbitStartY = 0;
  private orbitLastX = 0;
  private orbitLastY = 0;
  private orbitDragging = false;
  private pointerDownTarget: 'draw' | 'discard' | 'bg' = 'bg';
  private orbitDesiredPos = new THREE.Vector3();
  private orbitDesiredTarget = new THREE.Vector3();
  private orbitPivot = new THREE.Vector3();
  private zoomTimer = 0;
  private slowMoTimer = 0;
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private confettiTimer = 0;

  private onResizeBound: () => void;
  private onScrollBound: () => void;
  private resizeObserver: ResizeObserver | null = null;
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerUpBound: (e: PointerEvent) => void;
  private onPointerCancelBound: (e: PointerEvent) => void;
  private onMotionChangeBound: (e: MediaQueryListEvent) => void;

  constructor(container: HTMLElement, callbacks: Match3DCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0f1916);
    this.scene.fog = new THREE.FogExp2(0x0f1916, 0.028);

    const w = Math.max(container.clientWidth, 320);
    const h = Math.max(container.clientHeight, 240);
    this.camera = new THREE.PerspectiveCamera(44, w / h, 0.1, 130);
    this.camera.position.set(0, 6.2, 8.6);
    this.camera.lookAt(0, 0.35, 0.25);

    this.isMobile =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(max-width: 768px), (pointer: coarse)').matches);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isMobile,
      powerPreference: this.isMobile ? 'default' : 'high-performance',
    });
    this.renderer.setSize(w, h);
    if (this.isMobile) {
      this.qualityTier = 'low';
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.particlePool.densityScale = 0.35;
    } else {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.highDprCap));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
    }
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.container.appendChild(this.renderer.domElement);

    if (!this.isMobile) {
      this.ensureComposer();
    }

    this.cardBackTex = createCardBackTexture();
    this.audio.setMusicEnabled(false);

    this.setupLights();
    this.setupTable();
    this.setupPavilionAndLanterns();
    this.setupPiles();
    this.setupThrone();
    this.scene.add(this.seatsGroup);
    this.scene.add(this.fxGroup);
    this.scene.add(this.persistentFx.group);
    this.scene.add(this.particlePool.mesh);
    this.scene.add(this.maplePool.mesh);

    this.bindBus();

    this.mediaQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null;
    this.reducedMotion = Boolean(this.mediaQuery?.matches);
    this.queue.setReducedMotion(this.reducedMotion);
    this.onMotionChangeBound = (e) => {
      this.reducedMotion = e.matches;
      this.queue.setReducedMotion(e.matches);
    };
    this.mediaQuery?.addEventListener?.('change', this.onMotionChangeBound);

    this.onResizeBound = () => this.handleResize();
    this.onScrollBound = () => {
      this.cachedCanvasRect = null;
    };
    this.onPointerMoveBound = (e) => this.handlePointerMove(e);
    this.onPointerDownBound = (e) => this.handlePointerDown(e);
    this.onPointerUpBound = (e) => this.handlePointerEnd(e, false);
    this.onPointerCancelBound = (e) => this.handlePointerEnd(e, true);

    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('scroll', this.onScrollBound, { passive: true, capture: true });
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.style.cursor = 'grab';
    this.renderer.domElement.addEventListener('pointermove', this.onPointerMoveBound);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDownBound);
    this.renderer.domElement.addEventListener('pointerup', this.onPointerUpBound);
    this.renderer.domElement.addEventListener('pointercancel', this.onPointerCancelBound);

    void loadWuxiaCatAsset().then((asset) => {
      if (this.disposed || !asset) return;
      this.wuxiaAsset = asset;
      this.seatByPlayerId.forEach((seat) => this.attachWuxiaCatToSeat(seat));
    });

    this.lastTs = performance.now();
    this.loop(this.lastTs);
  }

  private attachWuxiaCatToSeat(seat: CatSeat): void {
    if (!this.wuxiaAsset || seat.wuxiaCat) return;
    const sect = SECT_ROBES[seat.seatIndex % SECT_ROBES.length];
    const fur = CAT_COLORS[seat.seatIndex % CAT_COLORS.length];
    seat.wuxiaCat = instantiateWuxiaCat(this.wuxiaAsset, {
      seatIndex: seat.seatIndex,
      palette: { fur, cloth: sect.robe, trim: sect.sash },
    });
    const player = this.latestInput?.game.players.find((candidate) => candidate.id === seat.playerId);
    seat.wuxiaCat.setOutfit((player as PublicPlayer & { outfitId?: string } | undefined)?.outfitId);
    seat.bodyGroup.add(seat.wuxiaCat.group);
    for (const node of seat.proceduralNodes) {
      node.visible = false;
    }
  }

  private bindBus(): void {
    this.bus.on((event) => {
      this.pendingEventBatch.push(event);
    });
  }

  private setupLights(): void {
    this.hemiLight = new THREE.HemisphereLight(0xfef3c7, 0x1c1917, 0.9);
    this.scene.add(this.hemiLight);

    const key = new THREE.DirectionalLight(0xfffbeb, 1.85);
    key.position.set(4.5, 9.5, 5.5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 24;
    key.shadow.camera.left = -5.2;
    key.shadow.camera.right = 5.2;
    key.shadow.camera.top = 5.2;
    key.shadow.camera.bottom = -5.2;
    key.shadow.bias = -0.0005;
    this.keyLight = key;
    this.scene.add(key);

    this.rimLight = new THREE.DirectionalLight(0xfda4af, 0.68);
    this.rimLight.position.set(-5.5, 5.0, -6.0);
    this.scene.add(this.rimLight);

    this.pitLight = new THREE.PointLight(0xf59e0b, 1.6, 8.5, 1.5);
    this.pitLight.position.set(-0.98, 0.95, 0);
    this.scene.add(this.pitLight);

    this.fxLight = new THREE.PointLight(0xffffff, 0, 12, 1.2);
    this.fxLight.position.set(0, 2.4, 0);
    this.scene.add(this.fxLight);
  }

  private setupTable(): void {
    const baseGeo = new THREE.CylinderGeometry(4.3, 3.85, 0.7, 48);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x1e140d,
      roughness: 0.78,
      metalness: 0.12,
    });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.y = -0.36;
    baseMesh.receiveShadow = true;
    this.traditionalTable.add(baseMesh);

    const rimGeo = new THREE.TorusGeometry(4.34, 0.24, 18, 64);
    this.tableRimMat = new THREE.MeshStandardMaterial({
      color: 0x5c361c,
      roughness: 0.45,
      metalness: 0.2,
    });
    this.tableRimMesh = new THREE.Mesh(rimGeo, this.tableRimMat);
    this.tableRimMesh.rotation.x = Math.PI / 2;
    this.tableRimMesh.position.y = 0.04;
    this.tableRimMesh.castShadow = true;
    this.tableRimMesh.receiveShadow = true;
    this.traditionalTable.add(this.tableRimMesh);

    const feltGeo = new THREE.CylinderGeometry(4.26, 4.26, 0.14, 64);
    this.tableFeltMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.86,
      metalness: 0.04,
    });
    this.tableFeltMesh = new THREE.Mesh(feltGeo, this.tableFeltMat);
    this.tableFeltMesh.position.y = 0.01;
    this.tableFeltMesh.receiveShadow = true;
    this.traditionalTable.add(this.tableFeltMesh);

    // Vòng Âm Dương (Taijitu Yin-Yang floor disc rotating with play direction)
    this.taijiTex = createTaijiTexture();
    const taijiMat = new THREE.MeshBasicMaterial({
      map: this.taijiTex,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    });
    this.taijiMesh = new THREE.Mesh(new THREE.CircleGeometry(2.05, 48), taijiMat);
    this.taijiMesh.rotation.x = -Math.PI / 2;
    this.taijiMesh.position.y = 0.086;
    this.traditionalTable.add(this.taijiMesh);

    const pitGeo = new THREE.RingGeometry(0.45, 0.88, 36);
    this.pitGlowMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.3,
      side: THREE.DoubleSide,
    });
    const pitMesh = new THREE.Mesh(pitGeo, this.pitGlowMat);
    pitMesh.rotation.x = -Math.PI / 2;
    pitMesh.position.set(-0.98, 0.095, 0);
    this.traditionalTable.add(pitMesh);

    this.dirRingMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.58,
    });
    const chevronGeo = new THREE.ConeGeometry(0.11, 0.26, 4);
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      const cone = new THREE.Mesh(chevronGeo, this.dirRingMat);
      cone.position.set(Math.cos(a) * 2.18, 0.11, Math.sin(a) * 2.18);
      cone.rotation.z = -Math.PI / 2;
      cone.rotation.y = -a;
      this.dirRingGroup.add(cone);
    }
    this.traditionalTable.add(this.dirRingGroup);
    this.scene.add(this.traditionalTable);
  }

  /** Mountain pavilion pillars, curved roof eaves (mái đình cong), and hanging red lanterns */
  private setupPavilionAndLanterns(): void {
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x7f1d1d,
      roughness: 0.55,
      metalness: 0.1,
    });
    const roofMat = new THREE.MeshStandardMaterial({
      color: 0x1c1917,
      roughness: 0.65,
      metalness: 0.2,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.3,
      metalness: 0.65,
    });

    const angles = [-Math.PI * 0.84, -Math.PI * 0.62, -Math.PI * 0.38, -Math.PI * 0.16];
    angles.forEach((a) => {
      const r = 5.15;
      const px = Math.cos(a) * r;
      const pz = Math.sin(a) * r;

      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 4.2, 12), pillarMat);
      pillar.position.set(px, 1.85, pz);
      this.pavilionGroup.add(pillar);

      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.26, 12), goldMat);
      plinth.position.set(px, 0.02, pz);
      this.pavilionGroup.add(plinth);
    });

    // Curved back pavilion beam & roof eaves (mái đình cong)
    const eaveBeam = new THREE.Mesh(
      new THREE.TorusGeometry(5.15, 0.13, 10, 36, Math.PI * 0.72),
      roofMat,
    );
    eaveBeam.rotation.x = Math.PI / 2;
    eaveBeam.rotation.z = -Math.PI * 0.86;
    eaveBeam.position.y = 3.85;
    this.pavilionGroup.add(eaveBeam);

    // Upturned pagoda roof tips (đầu đao mái đình)
    for (const side of [-1, 1]) {
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.75, 6), goldMat);
      tip.position.set(side * 4.65, 4.18, -2.1);
      tip.rotation.z = -side * 0.68;
      this.pavilionGroup.add(tip);
    }

    // 6 hanging Red Lanterns (đèn lồng đỏ) around the martial stage
    const lanternAngles = [
      -Math.PI * 0.9,
      -Math.PI * 0.72,
      -Math.PI * 0.54,
      -Math.PI * 0.46,
      -Math.PI * 0.28,
      -Math.PI * 0.1,
    ];
    lanternAngles.forEach((a) => {
      const lx = Math.cos(a) * 4.85;
      const lz = Math.sin(a) * 4.85;
      const lanternGroup = new THREE.Group();
      lanternGroup.position.set(lx, 3.35, lz);

      const lMat = new THREE.MeshStandardMaterial({
        color: 0xdc2626,
        emissive: 0xea580c,
        emissiveIntensity: 0.55,
        roughness: 0.4,
      });
      this.lanternMats.push(lMat);

      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), lMat);
      globe.scale.set(1, 1.22, 1);
      lanternGroup.add(globe);

      const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.06, 10), goldMat);
      capTop.position.y = 0.28;
      const capBot = capTop.clone();
      capBot.position.y = -0.28;
      lanternGroup.add(capTop, capBot);

      this.lanternGroups.push(lanternGroup);
      this.pavilionGroup.add(lanternGroup);
    });

    this.scene.add(this.pavilionGroup);
  }

  private setupPiles(): void {
    // Chồng rút = Đan Lô Đồng (Bronze Alchemy Cauldron) at (-0.98, 0.09, 0)
    this.drawGroup.position.set(-0.98, 0.09, 0);
    this.scene.add(this.drawGroup);

    const bronzeMat = new THREE.MeshStandardMaterial({
      color: 0x92400e,
      roughness: 0.35,
      metalness: 0.72,
    });
    const goldRimMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.28,
      metalness: 0.8,
    });

    // Cauldron tripod legs
    for (let i = 0; i < 3; i += 1) {
      const a = (i / 3) * Math.PI * 2 + 0.3;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.05, 0.22, 8), bronzeMat);
      leg.position.set(Math.cos(a) * 0.72, 0.1, Math.sin(a) * 0.72);
      this.drawOrnaments.add(leg);
    }

    // Cauldron bronze belly wall & golden lip
    const cauldronWall = new THREE.Mesh(
      new THREE.CylinderGeometry(0.88, 0.74, 0.26, 24, 1, true),
      bronzeMat,
    );
    cauldronWall.position.y = 0.16;
    this.drawOrnaments.add(cauldronWall);

    const cauldronLip = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.085, 10, 28), goldRimMat);
    cauldronLip.rotation.x = Math.PI / 2;
    cauldronLip.position.y = 0.28;
    cauldronLip.castShadow = true;
    this.drawOrnaments.add(cauldronLip);

    // Cauldron ears/handles
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(
        new THREE.TorusGeometry(0.18, 0.04, 8, 16, Math.PI),
        goldRimMat,
      );
      ear.position.set(s * 0.92, 0.28, 0);
      ear.rotation.z = -s * 0.35;
      this.drawOrnaments.add(ear);
    }

    // Removable domed bronze lid (bật nắp khi nổ!)
    const lidDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.56, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.42),
      goldRimMat,
    );
    const lidKnob = new THREE.Mesh(new THREE.OctahedronGeometry(0.11), goldRimMat);
    lidKnob.position.y = 0.28;
    this.cauldronLidGroup.add(lidDome, lidKnob);
    this.cauldronLidGroup.position.set(-0.62, 0.32, -0.58);
    this.cauldronLidGroup.rotation.set(0.32, 0.4, 0.48);
    this.drawOrnaments.add(this.cauldronLidGroup);

    const coalMat = new THREE.MeshBasicMaterial({
      color: 0x9a3412,
      transparent: true,
      opacity: 0.76,
    });
    const coalDisc = new THREE.Mesh(new THREE.CircleGeometry(0.82, 24), coalMat);
    coalDisc.rotation.x = -Math.PI / 2;
    coalDisc.position.y = 0.012;
    this.drawOrnaments.add(coalDisc);

    this.drawGroup.add(this.drawOrnaments);

    const haloGeo = new THREE.RingGeometry(0.94, 1.15, 32);
    this.drawHaloMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    });
    this.drawHaloMesh = new THREE.Mesh(haloGeo, this.drawHaloMat);
    this.drawHaloMesh.rotation.x = -Math.PI / 2;
    this.drawHaloMesh.position.y = 0.018;
    this.drawGroup.add(this.drawHaloMesh);

    const sideMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });
    const backMat = new THREE.MeshStandardMaterial({ map: this.cardBackTex, roughness: 0.48 });

    for (let i = 0; i < 12; i += 1) {
      const layer = new THREE.Mesh(this.cardGeo, [
        sideMat,
        sideMat,
        backMat,
        sideMat,
        sideMat,
        sideMat,
      ]);
      layer.position.y = 0.04 + i * 0.028;
      layer.castShadow = true;
      layer.receiveShadow = true;
      this.drawGroup.add(layer);
      this.drawStackLayers.push(layer);
    }

    this.drawTopMat = new THREE.MeshStandardMaterial({ map: this.cardBackTex, roughness: 0.42 });
    this.drawTopCardMesh = new THREE.Mesh(this.cardGeo, [
      sideMat,
      sideMat,
      this.drawTopMat,
      sideMat,
      sideMat,
      sideMat,
    ]);
    this.drawTopCardMesh.castShadow = true;
    this.drawTopCardMesh.receiveShadow = true;
    this.drawGroup.add(this.drawTopCardMesh);

    this.cauldronCountSprite = createCauldronCountSprite(0, false);
    this.cauldronCountSprite.position.set(-0.74, 0.22, -0.34);
    this.drawGroup.add(this.cauldronCountSprite);

    // Chồng bỏ = Giá Kiếm (Wuxia Wooden Sword Rack) at (+0.98, 0.09, 0)
    this.discardGroup.position.set(0.98, 0.09, 0);
    this.scene.add(this.discardGroup);

    const woodRackMat = new THREE.MeshStandardMaterial({
      color: 0x451a03,
      roughness: 0.65,
      metalness: 0.15,
    });
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.65, 0.12), woodRackMat);
      post.position.set(side * 0.62, 0.32, -0.74);
      this.discardOrnaments.add(post);
    }
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.08, 0.1), goldRimMat);
    crossBar.position.set(0, 0.56, -0.74);
    this.discardOrnaments.add(crossBar);

    // Decorative swords resting on the rack back
    for (const s of [-0.28, 0.28]) {
      const decSword = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.015, 0.92, 6),
        bronzeMat,
      );
      decSword.position.set(s, 0.42, -0.7);
      decSword.rotation.z = s * 0.45;
      this.discardOrnaments.add(decSword);
    }

    this.discardGroup.add(this.discardOrnaments);

    const slotGeo = new THREE.PlaneGeometry(1.14, 1.52);
    this.discardSlotMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
    });
    const slotMesh = new THREE.Mesh(slotGeo, this.discardSlotMat);
    slotMesh.rotation.x = -Math.PI / 2;
    slotMesh.position.y = 0.012;
    this.discardGroup.add(slotMesh);
  }

  private setupThrone(): void {
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.25,
      metalness: 0.72,
    });
    const velvetMat = new THREE.MeshStandardMaterial({
      color: 0xbe123c,
      roughness: 0.65,
    });
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.88, 0.28, 8), goldMat);
    dais.position.y = 0.14;
    this.throneGroup.add(dais);

    const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.56, 0.12, 16), velvetMat);
    cushion.position.y = 0.34;
    this.throneGroup.add(cushion);

    const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.05, 0.14), goldMat);
    backrest.position.set(0, 0.78, -0.42);
    this.throneGroup.add(backrest);

    const crownTop = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.36, 6), goldMat);
    crownTop.position.set(0, 1.44, -0.42);
    this.throneGroup.add(crownTop);

    // Cờ phướn "Minh Chủ Võ Lâm" flanking the throne
    for (const side of [-1, 1]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.1, 8), goldMat);
      pole.position.set(side * 0.85, 1.05, -0.35);
      const flag = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.92, 0.02), velvetMat);
      flag.position.set(side * 0.98, 1.42, -0.35);
      this.throneGroup.add(pole, flag);
    }

    this.throneGroup.visible = false;
    this.scene.add(this.throneGroup);
  }

  public sync(input: Match3DSyncInput): void {
    const previousView = this.latestInput?.game;
    const firstSync = this.latestInput === null;
    this.latestInput = input;

    if (input.muted !== undefined) {
      this.audio.setMuted(input.muted);
    }
    if (input.musicEnabled !== undefined) {
      this.audio.setMusicEnabled(input.musicEnabled);
    }

    if (this.currentTheme !== input.theme) {
      this.applyTheme(input.theme);
    }
    this.setQualityMode(input.qualityMode ?? 'auto');

    const gameEnv = isEnvironmentType(input.game.activeEnvironment?.card.type)
      ? input.game.activeEnvironment.card.type
      : null;
    const effectiveEnv = input.previewEnvironment ?? gameEnv;
    this.syncEnvironmentBackdrop(effectiveEnv);
    if (
      firstSync && isScenic3DTheme(input.theme) && !effectiveEnv &&
      !this.reducedMotion && input.game.log.length === 1 && input.game.discard.length === 0
    ) {
      this.gardenOpeningStartedAt = performance.now();
    }

    this.rebuildSeatsIfNeeded(input.game.players, input.myId, input.avatarsById ?? {});
    this.updateSeatStates(input.game, input.myId, input.avatarsById ?? {});
    const seatPosMap = new Map<string, THREE.Vector3>();
    this.seatByPlayerId.forEach((seat, id) => {
      seatPosMap.set(id, seat.basePos);
    });
    const baseTableY = isScenic3DTheme(input.theme) ? 0.52 : 0.09;
    const { deckLiftY } = this.persistentFx.sync(
      input.game,
      effectiveEnv,
      baseTableY,
      seatPosMap,
      this.drawGroup.position,
      this.discardGroup.position,
    );
    this.drawGroup.position.y = baseTableY + deckLiftY;
    const nameStyle = input.cardNameStyle ?? getCardNameStyle();
    this.updateDrawPile(input.game, nameStyle);
    this.updateDiscardPile(input.game, nameStyle);

    const danger = input.game.topDeckFaceUp
      ? 0.92
      : input.game.phase.kind === 'nope' || input.game.phase.kind === 'defuse'
        ? 0.84
        : input.game.deckCount <= 6
          ? 0.68
          : 0.2;
    this.audio.setTension(danger);

    this.pendingEventBatch = [];
    this.adapter.ingest(input.game, this.bus);
    if (!firstSync && this.pendingEventBatch.length > 0) {
      this.gardenOpeningStartedAt = null;
      if (previousView) {
        for (const event of this.pendingEventBatch) {
          this.eventViews.set(event, { before: previousView, after: input.game });
        }
      }
      this.processBatch(this.pendingEventBatch, input.game);
    }

    if (input.game.phase.kind === 'over' && input.game.phase.winnerId) {
      this.prevWinnerId = input.game.phase.winnerId;
      this.placeThroneForWinner(input.game.phase.winnerId);
    } else if (this.prevWinnerId) {
      this.prevWinnerId = '';
      this.throneGroup.visible = false;
      this.seatByPlayerId.forEach((s) => {
        s.throneLift = 0;
      });
    }
  }

  private localizedCardSpec(cardType: CardType | string): CardAnimSpec {
    const spec = getCardAnimationSpec(cardType);
    const choreo = resolveCardChoreography(cardType);
    const nameStyle = this.latestInput?.cardNameStyle ?? getCardNameStyle();
    const base: CardAnimSpec = choreo
      ? {
          ...spec,
          durationMs: choreo.durationMs,
          color: choreo.primaryHex,
          stampText: choreo.stampText,
          cameraShot: choreo.cameraShot,
          sfx: choreo.sfx,
        }
      : spec;
    if (nameStyle === 'classic' && ALL_CARD_TYPES.includes(cardType as CardType)) {
      return {
        ...base,
        label: `${getCardName(cardType as CardType, 'classic').toUpperCase()}!`,
      };
    }
    return base;
  }

  /** Chế độ "Thử Skill": preview any of the 108 card skills directly on the live 3D arena */
  public previewSkill(cardType: CardType): void {
    const game = this.latestInput?.game;
    const actorId = this.latestInput?.myId || game?.players[0]?.id || 'p1';
    const targetSeat = this.resolveNextAliveSeat(actorId);
    const targetId = targetSeat?.playerId;
    const secondTarget = Array.from(this.seatByPlayerId.values()).find(
      (s) => s.playerId !== actorId && s.playerId !== targetId,
    );

    this.spawnDiscardFlyArc(cardType, actorId);
    const choreo = getCardChoreography(cardType);
    const spec = this.localizedCardSpec(cardType);
    // Preview the cue for a resolved action, including its public card counts.
    const previewCounts: Partial<Record<CardType, number>> = {
      drawToFive: Math.max(0, 5 - (game?.players.find(p => p.id === actorId)?.handCount ?? 3)),
      drawThreePutOneBottom: 3, dawnSolarPower: 6, lowHandAttack: 3, noDefuseAttack: 2,
      dawnSunbathe: 2, duskLunarRecall: 2, dawnScorchedEarth: 1,
    };
    const mockFxMeta =
      choreo.effectKind === 'gambleDice'
        ? { dice: choreo.variant === 'duelDice' ? [6, 3] : [5], won: true, movedCount: 2 }
        : choreo.effectKind === 'gambleCoin'
          ? { coin: 'heads' as const, won: true }
          : choreo.effectKind === 'rpsClash'
            ? { rps: { a: 'rock' as const, b: 'scissors' as const }, won: true }
            : choreo.faction === 'ritual'
              ? { sacrificeCount: 3, movedCount: 3 }
              : previewCounts[cardType] !== undefined
                ? { movedCount: previewCounts[cardType], returnedToBottom: cardType === 'drawThreePutOneBottom' }
                : cardType === 'heavenlyInferno'
                  ? { discardedCount: 5 }
                  : undefined;

    const ev: ArenaEvent =
      cardType === 'exploding' || cardType === 'imploding'
        ? {
            kind: 'exploded',
            victimId: targetId || actorId,
            cause: cardType === 'imploding' ? 'imploding' : 'exploding',
          }
        : cardType === 'defuse' || cardType === 'zombieKitten'
          ? {
              kind: 'defused',
              actorId,
              isZombie: cardType === 'zombieKitten',
              cardType,
            }
          : cardType === 'attack' ||
              cardType === 'targetedAttack' ||
              cardType === 'personalAttack' ||
              cardType === 'attackDead'
            ? {
                kind: 'attackApplied',
                actorId,
                targetId: cardType === 'personalAttack' ? actorId : targetId,
                turnsCount: cardType === 'personalAttack' || cardType === 'attackDead' ? 3 : 2,
                attackKind: cardType,
              }
            : cardType === 'nope'
              ? {
                  kind: 'nopeChain',
                  actorId,
                  targetId,
                  count: 2,
                  blocked: false,
                  cardType,
                }
              : mockFxMeta
                ? {
                    kind: 'reactionPlayed',
                    actorId,
                    effect: choreo.faction === 'ritual' ? 'ritual' : choreo.effectKind === 'gambleDice' ? 'gambleDice' : 'customSkill',
                    targetIds: [targetId || actorId, ...(secondTarget ? [secondTarget.playerId] : [])],
                    cardType,
                    fxMeta: mockFxMeta,
                  }
                : {
                    kind: 'cardPlayed',
                    cardId: -Date.now(),
                    cardType,
                    actorId,
                    targetId,
                    ...(secondTarget ? { targetId2: secondTarget.playerId } : {}),
                  };

    this.queue.enqueue(ev, spec);
    this.notifyQueueStatus();
  }

  /** Cosmetic QTE: "ĐỠ CHIÊU!" bullet-time golden parry */
  public triggerCosmeticParry(playerId: string): void {
    const seat = this.seatByPlayerId.get(playerId);
    const pos = seat ? seat.basePos.clone().setY(1.0) : new THREE.Vector3(0, 1, 2.5);
    if (!this.reducedMotion) {
      this.slowMoTimer = 0.45;
    }
    if (seat) {
      seat.hopTimer = 0.5;
      seat.hopAmp = 0.4;
    }
    this.audio.playClang();
    this.spawnShockRing(pos.clone().setY(0.25), 0xfacc15, 3.6, 0.5);
    this.particlePool.emit(pos, 0xfef08a, 24, 4.2, 0.65, 2.5);
    this.spawnRedSeal('ĐỠ CHIÊU HOÀN HẢO!', pos.clone().setY(2.2));
    this.triggerEnvironmentImpact(
      { preset: 'tower', durationMs: 750, color: 0xfacc15, label: '' },
      pos,
      { actorId: playerId, scaleDuration: 0.75 },
    );
  }

  /** Cosmetic QTE: Nope inner-qi green zone / Defuse acupoint release */
  public triggerCosmeticQiBurst(playerId: string, stampText: string): void {
    const seat = this.seatByPlayerId.get(playerId);
    const pos = seat ? seat.basePos.clone().setY(1.05) : new THREE.Vector3(0, 1.05, 0);
    if (!this.reducedMotion) {
      this.slowMoTimer = 0.35;
    }
    this.audio.playZither();
    this.spawnShockRing(pos.clone().setY(0.25), 0x34d399, 4.2, 0.55);
    this.particlePool.emit(pos, 0xfde047, 26, 4.5, 0.75, 2.0);
    this.spawnRedSeal(stampText, pos.clone().setY(2.25));
    this.triggerEnvironmentImpact(
      { preset: 'defuse', durationMs: 800, color: 0x34d399, label: '' },
      pos,
      { actorId: playerId, scaleDuration: 0.8 },
    );
  }

  private recordComboAndEmit(): void {
    const now = performance.now();
    this.comboTimestamps = this.comboTimestamps.filter((t) => now - t <= 3000);
    this.comboTimestamps.push(now);
    const count = this.comboTimestamps.length;
    this.callbacks.onComboChange?.(count);
    if (count >= 2) {
      this.spawnRedSeal(`LIÊN HOÀN x${count}!`, new THREE.Vector3(0, 2.45, 0));
    }
  }

  private processBatch(batch: ArenaEvent[], game: PlayerView): void {
    const hasRichEffect = batch.some(
      (e) =>
        e.kind === 'exploded' ||
        e.kind === 'defused' ||
        e.kind === 'nopeChain' ||
        e.kind === 'attackApplied' ||
        e.kind === 'reactionPlayed' ||
        e.kind === 'cardStolen',
    );
    const hasDefuse = batch.some((e) => e.kind === 'defused');

    for (const ev of batch) {
      switch (ev.kind) {
        case 'cardPlayed': {
          if (isScenic3DTheme(this.currentTheme)) {
            this.gardenLastActor = { id: ev.actorId, time: this.elapsed };
          }
          this.recordComboAndEmit();
          this.spawnDiscardFlyArc(ev.cardType, ev.actorId);

          // Bắc Minh Đoạt Ảnh (clone): replay the cloned card's skill from registry!
          const effectiveType =
            ev.cardType === 'clone' && ev.extra?.clonedType
              ? ev.extra.clonedType
              : ev.cardType;

          if (!hasRichEffect) {
            const nameStyle = this.latestInput?.cardNameStyle ?? getCardNameStyle();
            const spec = this.localizedCardSpec(effectiveType);
            this.queue.enqueue(ev, {
              ...spec,
              label:
                ev.cardType === 'clone' && ev.extra?.clonedType
                  ? `${getCardName('clone', nameStyle).toUpperCase()}: ${getCardName(ev.extra.clonedType, nameStyle).toUpperCase()}!`
                  : spec.label,
            });
          }
          break;
        }
        case 'cardDrawn': {
          this.cauldronLidPopTimer = 0.45;
          this.spawnDrawArc(ev.actorId);
          if (ev.dangerTop) {
            this.particlePool.emit(
              this.drawGroup.position.clone().setY(0.6),
              0xef4444,
              14,
              2.6,
              0.7,
              2.2,
            );
          }
          break;
        }
        case 'bombDrawn': {
          this.cauldronLidPopTimer = 0.9;
          if (!hasDefuse) {
            const nameStyle = this.latestInput?.cardNameStyle ?? getCardNameStyle();
            this.queue.enqueue(ev, {
              preset: ev.cause === 'imploding' ? 'doubleKitten' : 'fuse',
              durationMs: 1150,
              color: 0xef4444,
              label:
                ev.cause === 'imploding'
                  ? `${getCardName('imploding', nameStyle).toUpperCase()}!`
                  : `${getCardName('exploding', nameStyle).toUpperCase()}!`,
              stampText: 'NGUY CẤP!',
              zoom: true,
              sfx: 'sizzle',
            });
          }
          break;
        }
        case 'defused': {
          this.callbacks.onQtePrompt?.({
            id: this.qteSeq++,
            kind: 'acupoint',
            cardType: ev.cardType ?? (ev.isZombie ? 'zombieKitten' : 'defuse'),
            actorId: ev.actorId,
            expiresAt: Date.now() + 1400,
          });
          this.queue.enqueue(
            ev,
            this.localizedCardSpec(ev.cardType ?? (ev.isZombie ? 'zombieKitten' : 'defuse')),
          );
          break;
        }
        case 'exploded': {
          this.cauldronLidPopTimer = 1.4;
          const cardKey =
            ev.cardType ??
            (ev.cause === 'imploding'
              ? 'imploding'
              : ev.cause === 'megaBomb'
                ? 'megaBomb'
                : 'exploding');
          const spec = this.localizedCardSpec(cardKey);
          this.queue.enqueue(ev, {
            ...spec,
            preset: 'explode',
            slowMo: true,
          });
          break;
        }
        case 'nopeChain': {
          const nopeType = ev.cardType ?? 'nope';
          const nopeSeat = this.seatByPlayerId.get(ev.actorId);
          if (nopeSeat && !this.reducedMotion) {
            triggerCatCardMotion(nopeSeat.cardMotion, 'slam', 1.35);
          }
          this.spawnDiscardFlyArc(nopeType, ev.actorId);
          const nameStyle = this.latestInput?.cardNameStyle ?? getCardNameStyle();
          const nopeUpper = getCardName(nopeType, nameStyle).toUpperCase();
          this.callbacks.onQtePrompt?.({
            id: this.qteSeq++,
            kind: 'nopeQi',
            cardType: nopeType,
            actorId: ev.actorId,
            targetId: ev.targetId,
            expiresAt: Date.now() + 1150,
          });
          const baseSpec = this.localizedCardSpec(nopeType);
          this.queue.enqueue(ev, {
            ...baseSpec,
            preset: ev.count >= 2 && !ev.blocked ? 'nopeBrawl' : 'nope',
            color: ev.blocked ? 0xe11d48 : baseSpec.color,
            label: ev.blocked
              ? `PHÁ CHIÊU: ${nopeUpper}!`
              : ev.count >= 2
                ? `${nopeUpper} LIÊN KÍCH x${ev.count}!`
                : `${nopeUpper}!`,
            stampText: baseSpec.stampText ?? 'KHÔNG!',
            zoom: ev.count >= 2,
          });
          break;
        }
        case 'attackApplied': {
          if (ev.attackKind !== 'personalAttack') {
            this.callbacks.onQtePrompt?.({
              id: this.qteSeq++,
              kind: 'parry',
              cardType: ev.attackKind,
              actorId: ev.actorId,
              targetId: ev.targetId,
              expiresAt: Date.now() + 1000,
            });
          }
          const spec = this.localizedCardSpec(ev.attackKind);
          this.queue.enqueue(ev, {
            ...spec,
            stampText: `+${ev.turnsCount} LƯỢT!`,
          });
          break;
        }
        case 'reactionPlayed': {
          if (ev.effect === 'potluck') {
            this.lanternSweepTimer = 1.4;
          }
          const cardKey = mapEffectToCardType(ev.effect, ev.cardType);
          const spec = this.localizedCardSpec(cardKey);
          this.queue.enqueue(ev, {
            ...spec,
            label: ev.label ? `${spec.label} (${ev.label})` : spec.label,
          });
          break;
        }
        case 'cardStolen': {
          const spec = this.localizedCardSpec(
            ev.source === 'illTakeThat' ? 'illTakeThat' : 'favor',
          );
          this.queue.enqueue(ev, {
            ...spec,
            label:
              ev.source === 'pair'
                ? 'SONG KIẾM HỢP BÍCH!'
                : ev.source === 'triple'
                  ? 'TAM TUYỆT BÚT PHÁP!'
                  : spec.label,
            stampText: ev.source === 'triple' ? 'CHỈ ĐỊNH ĐOẠT!' : 'ĐOẠT BÀI!',
          });
          break;
        }
        case 'directionChanged': {
          this.reverseSpinBoost = 1.3;
          break;
        }
        case 'playerRevived': {
          const seat = this.seatByPlayerId.get(ev.playerId);
          if (seat) {
            seat.hopTimer = 0.9;
            seat.hopAmp = 0.55;
            this.particlePool.emit(seat.basePos.clone().setY(1.1), 0x4ade80, 26, 4.0, 1.0, -1.2);
            this.spawnRedSeal('HOÀN HỒN!', seat.basePos.clone().setY(2.2));
          }
          break;
        }
        case 'gameWon': {
          this.queue.enqueue(ev, {
            preset: 'victory',
            durationMs: 2300,
            color: 0xfacc15,
            label: `MINH CHỦ VÕ LÂM: ${(game.players.find((p) => p.id === ev.winnerId)?.name ?? 'Đại Hiệp').toUpperCase()}!`,
            stampText: 'MINH CHỦ VÕ LÂM!',
            zoom: true,
            sfx: 'zither',
          });
          break;
        }
        case 'playerEliminated':
        case 'turnChanged':
        case 'statusAttached':
        case 'statusResolved':
        case 'emoteSent':
          break;
      }
    }

    this.notifyQueueStatus();
  }

  public emitEmote(playerId: string, emote: string): void {
    const seat = this.seatByPlayerId.get(playerId);
    if (!seat) return;
    seat.hopTimer = 0.65;
    seat.hopAmp = 0.42;

    const bubblePos = seat.ghostGroup.visible
      ? seat.ghostGroup.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.85, 0))
      : seat.basePos.clone().setY(1.95);

    const sprite = createEmoteBubbleSprite(emote);
    sprite.position.copy(bubblePos);
    this.fxGroup.add(sprite);
    this.floatingBanners.push({
      sprite,
      mat: sprite.material as THREE.SpriteMaterial,
      startY: bubblePos.y,
      elapsed: 0,
      duration: 1.35,
    });
    this.particlePool.emit(bubblePos.clone().setY(bubblePos.y - 0.35), 0xfef08a, 10, 2.0, 0.55, 1.8);
  }

  public triggerEmoteHop(playerId: string): void {
    this.emitEmote(playerId, '😸');
  }

  private resetAllDashes(): void {
    this.seatByPlayerId.forEach((seat) => {
      if (seat.dashAnim) {
        seat.dashAnim = null;
        seat.root.position.copy(seat.basePos);
        seat.root.rotation.y = seat.baseYaw;
      }
    });
  }

  public skipCurrentAnimation(): void {
    this.queue.skipCurrent();
    this.resetAllDashes();
    this.slowMoTimer = 0;
    this.zoomTimer = 0;
    this.hitStopTimer = 0;
    this.envImpact = null;
    this.pavilionGroup.position.set(0, 0, 0);
    this.notifyQueueStatus();
  }

  public skipAllAnimations(): void {
    this.queue.skipAll();
    this.resetAllDashes();
    this.slowMoTimer = 0;
    this.zoomTimer = 0;
    this.hitStopTimer = 0;
    this.envImpact = null;
    this.pavilionGroup.position.set(0, 0, 0);
    this.notifyQueueStatus();
  }

  public setMuted(muted: boolean): void {
    this.audio.setMuted(muted);
  }

  public setMusicEnabled(enabled: boolean): void {
    this.audio.setMusicEnabled(enabled);
  }

  private notifyQueueStatus(): void {
    const st = this.queue.getStatus();
    const key = `${st.active ? 1 : 0}|${st.label}|${st.pendingCount}`;
    if (key !== this.lastQueueStatusKey) {
      this.lastQueueStatusKey = key;
      this.callbacks.onQueueChange?.(st);
    }
  }

  private placeThroneForWinner(winnerId: string): void {
    const winSeat = this.seatByPlayerId.get(winnerId);
    if (!winSeat) return;
    this.throneGroup.position.set(winSeat.basePos.x, 0.08, winSeat.basePos.z);
    this.throneGroup.rotation.y = winSeat.root.rotation.y;
    this.throneGroup.visible = true;
    winSeat.throneLift = 0.34;
  }

  private applyTheme(theme: TableThemeId): void {
    this.currentTheme = theme;
    this.cauldronCountKey = '';
    const teaGarden = isScenic3DTheme(theme);
    const scenicConfig = teaGarden ? SCENIC_WORLD_CONFIG[theme] : null;
    if (teaGarden) {
      if (!this.teaTable) {
        this.teaTable = createTeaTable();
        this.scene.add(this.teaTable.group);
      }
      if (!this.scenicWorld || this.scenicWorld.id !== theme) {
        if (this.scenicWorld) {
          this.scene.remove(this.scenicWorld.group);
          this.scenicWorld.dispose();
        }
        this.scenicWorld = createScenicWorld(theme);
        this.scene.add(this.scenicWorld.group);
      }
    }
    if (this.teaTable && this.scenicWorld) {
      this.teaTable.group.visible = teaGarden;
      if (teaGarden && scenicConfig) {
        if (this.activeEnvWorld) {
          this.scenicWorld.group.visible = false;
          this.activeEnvWorld.group.visible = true;
          this.applyWorldVisualConfig(this.activeEnvWorld.config);
        } else {
          this.scenicWorld.group.visible = true;
          this.teaTable.setPalette(scenicConfig.teaTablePalette);
          this.scenicWorld.setBackdropVisible(true);
          this.scenicWorld.setEnvironment(this.activeEnvironmentType);
          if (this.activeEnvironmentType) {
            this.loadAndSwapEnvWorld(this.activeEnvironmentType, ++this.envWorldLoadSeq);
          }
        }
      } else {
        this.scenicWorld.group.visible = false;
      }
      this.teaTable.group.position.y = 0.43;
    }
    if (!teaGarden) {
      this.clearEnvTransition();
      this.disposeActiveEnvWorld();
    }
    this.traditionalTable.visible = !teaGarden;
    this.maplePool.mesh.visible = !teaGarden;
    this.pavilionGroup.visible = !teaGarden;
    this.drawOrnaments.visible = !teaGarden;
    this.discardOrnaments.visible = !teaGarden;
    this.drawGroup.position.y = this.discardGroup.position.y = teaGarden ? 0.52 : 0.09;
    this.baseHemiSky.setHex(scenicConfig ? scenicConfig.hemiSkyHex : 0xfef3c7);
    this.baseKeyColor.setHex(scenicConfig ? scenicConfig.keyColorHex : 0xfffbeb);
    this.baseRimColor.setHex(scenicConfig ? scenicConfig.rimColorHex : 0xfda4af);
    if (scenicConfig) {
      this.rimLight.position.set(...scenicConfig.rimPosition);
    } else {
      this.rimLight.position.set(-5.5, 5, -6);
    }
    if (!teaGarden) {
      this.gardenOpeningStartedAt = null;
      this.gardenLastActor = null;
      this.gardenDeckTension = 0;
      this.seatByPlayerId.forEach((seat) => updateTeaSeatMotion(seat.teaMotion, 0, 0, 0, 0, 0, true));
    }
    this.syncPostProcessing();
    this.handleResize();
    const p = THEME_PALETTE[theme] ?? THEME_PALETTE['casino-emerald'];
    this.themeBgColor.setHex(p.bg);
    this.themeRimColor.setHex(p.rim);
    if (teaGarden || !this.activeEnvironmentType) {
      this.scene.background = new THREE.Color(p.bg);
    } else {
      this.applyClassicEnvironmentBackground(this.activeEnvironmentType);
    }
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(p.bg);
      this.scene.fog.density = this.baseFogDensity;
    }
    const prevMap = this.tableFeltMat.map;
    this.tableFeltMat.map = createFeltTexture(p.feltOuter, p.feltInner);
    this.tableFeltMat.needsUpdate = true;
    prevMap?.dispose();
    this.tableRimMat.color.setHex(p.rim);
    this.pitGlowMat.color.setHex(p.ember);
    this.pitLight.color.setHex(p.ember);
    this.dirRingMat.color.setHex(p.accent);
  }

  private syncPostProcessing(): void {
    const scenic = isScenic3DTheme(this.currentTheme);
    const scenicConfig = scenic ? SCENIC_WORLD_CONFIG[this.currentTheme as ScenicThemeId] : null;
    const activeCfg = scenic && this.activeEnvWorld ? this.activeEnvWorld.config : scenicConfig;
    const hasEnv = Boolean(this.activeEnvironmentType);
    this.renderer.toneMappingExposure = activeCfg ? activeCfg.exposure : 1.1;
    if (!this.bloomPass) return;
    if (activeCfg) {
      this.bloomPass.threshold = activeCfg.bloomThreshold;
      this.bloomPass.strength =
        this.activeEnvWorld || !hasEnv ? activeCfg.bloomStrength : activeCfg.bloomStrength + 0.03;
      this.bloomPass.radius =
        this.activeEnvWorld || !hasEnv ? activeCfg.bloomRadius : activeCfg.bloomRadius + 0.02;
    } else if (hasEnv) {
      this.bloomPass.threshold = 1.04;
      this.bloomPass.strength = 0.24;
      this.bloomPass.radius = 0.46;
    } else {
      this.bloomPass.threshold = 1.06;
      this.bloomPass.strength = 0.22;
      this.bloomPass.radius = 0.44;
    }
  }

  private fitBackgroundTexture(tex: THREE.Texture, w: number, h: number): void {
    const img = tex.image as { width?: number; height?: number } | undefined;
    if (!img?.width || !img?.height) return;
    const canvasAspect = Math.max(0.1, w / Math.max(1, h));
    const imgAspect = img.width / img.height;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.center.set(0, 0);
    if (canvasAspect > imgAspect) {
      tex.repeat.set(1, imgAspect / canvasAspect);
    } else {
      tex.repeat.set(canvasAspect / imgAspect, 1);
    }
    tex.offset.set((1 - tex.repeat.x) * 0.5, (1 - tex.repeat.y) * 0.5);
  }

  private applyClassicEnvironmentBackground(envType: EnvironmentType | null): void {
    if (!envType) {
      this.scene.background = this.themeBgColor.clone();
      return;
    }
    const meta = getEnvironmentTheme(envType);
    if (!meta) return;

    const w = Math.max(this.container.clientWidth, 320);
    const h = Math.max(this.container.clientHeight, 240);
    const cached = this.envTextureCache.get(envType);
    if (cached) {
      this.fitBackgroundTexture(cached, w, h);
      this.scene.background = cached;
      return;
    }

    // Immediate atmospheric tint while PNG loads
    this.scene.background = new THREE.Color(meta.fogHex);
    this.envTextureLoader.load(meta.imageUrl, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      this.envTextureCache.set(envType, tex);
      if (this.activeEnvironmentType === envType && !isScenic3DTheme(this.currentTheme)) {
        const cw = Math.max(this.container.clientWidth, 320);
        const ch = Math.max(this.container.clientHeight, 240);
        this.fitBackgroundTexture(tex, cw, ch);
        this.scene.background = tex;
      }
    });
  }

  private clearEnvTransition(): void {
    if (!this.envTransition) return;
    this.fxGroup.remove(this.envTransition.mesh);
    this.envTransition.ringGeo.dispose();
    this.envTransition.haloGeo.dispose();
    this.envTransition.domeGeo.dispose();
    this.envTransition.ringMat.dispose();
    this.envTransition.haloMat.dispose();
    this.envTransition.domeMat.dispose();
    this.envTransition = null;
  }

  private disposeActiveEnvWorld(): void {
    if (!this.activeEnvWorld) return;
    this.scene.remove(this.activeEnvWorld.group);
    this.activeEnvWorld.dispose();
    this.activeEnvWorld = null;
  }

  private applyWorldVisualConfig(
    cfg: Pick<
      EnvironmentWorldLighting,
      | 'bgHex'
      | 'fogHex'
      | 'fogDensity'
      | 'hemiSkyHex'
      | 'keyColorHex'
      | 'rimColorHex'
      | 'rimPosition'
      | 'teaTablePalette'
    >,
  ): void {
    this.teaTable?.setPalette(cfg.teaTablePalette);
    this.baseHemiSky.setHex(cfg.hemiSkyHex);
    this.baseKeyColor.setHex(cfg.keyColorHex);
    this.baseRimColor.setHex(cfg.rimColorHex);
    this.rimLight.position.set(...cfg.rimPosition);
    this.themeBgColor.setHex(cfg.bgHex);
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.setHex(cfg.bgHex);
    }
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(cfg.fogHex);
      this.scene.fog.density = cfg.fogDensity;
    }
    this.syncPostProcessing();
  }

  private triggerEnvWorldTransition(accentHex: number, onSwap: () => void): void {
    this.clearEnvTransition();
    if (this.reducedMotion) {
      onSwap();
      return;
    }

    const group = new THREE.Group();
    group.position.set(0, 0.56, 0);

    // Layer 1: Razor-bright white-gold leading wavefront torus
    const haloGeo = new THREE.TorusGeometry(0.68, 0.065, 12, 64);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xfffbeb,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.rotation.x = Math.PI / 2;

    // Layer 2: Wide colored plasma trailing curtain ring
    const ringGeo = new THREE.RingGeometry(0.26, 0.94, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;

    // Layer 3: Expanding translucent hemispherical energy dome
    const domeGeo = new THREE.SphereGeometry(0.68, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.52);
    const domeMat = new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const dome = new THREE.Mesh(domeGeo, domeMat);

    group.add(ring, halo, dome);
    group.scale.setScalar(0.6);
    this.fxGroup.add(group);

    this.particlePool.emit(new THREE.Vector3(0, 0.65, 0), accentHex, 36, 7.2, 0.65, 2.6);
    this.particlePool.emit(new THREE.Vector3(0, 0.72, 0), 0xfffbeb, 18, 5.4, 0.45, 2.0);

    this.shakeTimer = Math.max(this.shakeTimer, 0.54);
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.28);
    this.fxLight.color.setHex(accentHex);
    this.fxLight.intensity = 5.0;

    this.envTransition = {
      elapsed: 0,
      duration: 0.78,
      swapAt: 0.24,
      swapped: false,
      mesh: group,
      ringGeo,
      haloGeo,
      domeGeo,
      ringMat,
      haloMat,
      domeMat,
      onSwap,
    };
  }

  private loadAndSwapEnvWorld(envType: EnvironmentType, seq: number): void {
    this.envWorldModulePromise ??= import('./envWorlds/index.ts');
    void this.envWorldModulePromise.then((mod) => {
      if (this.disposed || seq !== this.envWorldLoadSeq || !isScenic3DTheme(this.currentTheme)) {
        return;
      }
      const cfg = mod.ENVIRONMENT_WORLD_CONFIG[envType];
      this.triggerEnvWorldTransition(cfg.accentHex, () => {
        if (this.disposed || seq !== this.envWorldLoadSeq || !isScenic3DTheme(this.currentTheme)) {
          return;
        }
        this.disposeActiveEnvWorld();
        this.activeEnvWorld = mod.createEnvironmentWorld(envType);
        this.scene.add(this.activeEnvWorld.group);
        if (this.scenicWorld) {
          this.scenicWorld.group.visible = false;
        }
        this.applyWorldVisualConfig(this.activeEnvWorld.config);
      });
    });
  }

  private syncEnvironmentBackdrop(envType: EnvironmentType | null): void {
    if (this.activeEnvironmentType === envType) return;
    this.activeEnvironmentType = envType;
    this.ambientEnvBoltTimer = 0.65;
    this.ambientEnvParticleTimer = 0.1;

    if (!isScenic3DTheme(this.currentTheme)) {
      this.syncPostProcessing();
      this.applyClassicEnvironmentBackground(envType);
      return;
    }

    const seq = ++this.envWorldLoadSeq;
    if (envType === null) {
      const scenicConfig = SCENIC_WORLD_CONFIG[this.currentTheme as ScenicThemeId];
      if (this.activeEnvWorld) {
        this.triggerEnvWorldTransition(scenicConfig.rimColorHex, () => {
          if (this.disposed || seq !== this.envWorldLoadSeq || !isScenic3DTheme(this.currentTheme)) {
            return;
          }
          this.disposeActiveEnvWorld();
          if (this.scenicWorld) {
            this.scenicWorld.group.visible = true;
            this.scenicWorld.setBackdropVisible(true);
            this.scenicWorld.setEnvironment(null);
          }
          this.applyWorldVisualConfig({
            ...scenicConfig,
            fogHex: scenicConfig.bgHex,
            fogDensity: this.baseFogDensity,
          });
        });
      } else {
        this.clearEnvTransition();
        if (this.scenicWorld) {
          this.scenicWorld.group.visible = true;
          this.scenicWorld.setBackdropVisible(true);
          this.scenicWorld.setEnvironment(null);
        }
        this.syncPostProcessing();
      }
      return;
    }

    this.scenicWorld?.setBackdropVisible(true);
    this.scenicWorld?.setEnvironment(envType);
    this.syncPostProcessing();
    this.loadAndSwapEnvWorld(envType, seq);
  }

  private ensureComposer(): void {
    if (this.composer || this.composerInitFailed) return;
    const w = Math.max(this.container.clientWidth, 320);
    const h = Math.max(this.container.clientHeight, 240);
    const pr = this.renderer.getPixelRatio();

    const attempts: Array<() => EffectComposer> = [
      () => {
        const target = new THREE.WebGLRenderTarget(w, h, {
          type: THREE.HalfFloatType,
          samples: this.isMobile ? 0 : 2,
        });
        this.composerTarget = target;
        return new EffectComposer(this.renderer, target);
      },
      () => {
        const target = new THREE.WebGLRenderTarget(w, h, {
          type: THREE.HalfFloatType,
          samples: 0,
        });
        this.composerTarget = target;
        return new EffectComposer(this.renderer, target);
      },
      () => new EffectComposer(this.renderer),
    ];

    for (const createComposer of attempts) {
      try {
        const composer = createComposer();
        composer.setPixelRatio(pr);
        composer.setSize(w, h);
        composer.addPass(new RenderPass(this.scene, this.camera));
        const bloom = new UnrealBloomPass(
          new THREE.Vector2(Math.max(128, Math.round(w * 0.5)), Math.max(128, Math.round(h * 0.5))),
          0.42,
          0.52,
          1.02,
        );
        const origBloomSetSize = bloom.setSize.bind(bloom);
        bloom.setSize = (bw: number, bh: number) => {
          origBloomSetSize(
            Math.max(128, Math.round(bw * 0.5)),
            Math.max(128, Math.round(bh * 0.5)),
          );
        };
        composer.addPass(bloom);
        composer.addPass(new OutputPass());
        this.composer = composer;
        this.bloomPass = bloom;
        this.syncPostProcessing();
        return;
      } catch {
        this.composerTarget?.dispose();
        this.composerTarget = null;
        this.composer = null;
        this.bloomPass = null;
      }
    }
    this.composerInitFailed = true;
  }

  private setQualityMode(mode: Quality3DSetting): void {
    if (this.qualityMode === mode) return;
    this.qualityMode = mode;
    this.highDprCap = mode === 'high' ? 1.75 : 1.5;
    this.fpsAccumSec = 0;
    this.fpsFrames = 0;
    this.highFpsStreakSec = 0;
    const prevTier = this.qualityTier;
    this.applyQuality(mode === 'auto' ? (this.isMobile ? 'low' : 'high') : mode);
    if (prevTier === 'high' && this.qualityTier === 'high') {
      const nextDpr = Math.min(window.devicePixelRatio || 1, this.highDprCap);
      this.renderer.setPixelRatio(nextDpr);
      this.composer?.setPixelRatio(nextDpr);
    }
  }

  private applyQuality(tier: QualityTier): void {
    if (this.qualityTier === tier) return;
    this.qualityTier = tier;
    const dpr = window.devicePixelRatio || 1;
    if (tier === 'high') {
      const nextDpr = Math.min(dpr, this.highDprCap);
      this.renderer.setPixelRatio(nextDpr);
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.renderer.shadowMap.needsUpdate = true;
      this.ensureComposer();
      this.composer?.setPixelRatio(nextDpr);
      this.particlePool.densityScale = 1;
    } else if (tier === 'medium') {
      const nextDpr = Math.min(dpr, 1.25);
      this.renderer.setPixelRatio(nextDpr);
      this.renderer.shadowMap.enabled = false;
      this.particlePool.densityScale = 0.6;
    } else {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.particlePool.densityScale = 0.35;
    }
  }

  private rebuildSeatsIfNeeded(
    players: PublicPlayer[],
    myId: string,
    avatarsById: Record<string, string>,
  ): void {
    const sig = players.map((p) => p.id).join('|');
    if (sig === this.seatSignature) return;
    this.seatSignature = sig;

    this.seatByPlayerId.forEach((seat) => seat.wuxiaCat?.dispose());
    while (this.seatsGroup.children.length > 0) {
      this.seatsGroup.remove(this.seatsGroup.children[0]);
    }
    this.seatByPlayerId.clear();

    const n = players.length;
    const myIdx = Math.max(
      0,
      players.findIndex((p) => p.id === myId),
    );
    const ordered = [...players.slice(myIdx), ...players.slice(0, myIdx)];

    ordered.forEach((player, visualIdx) => {
      let angle: number;
      if (visualIdx === 0) {
        angle = Math.PI * 0.56;
      } else {
        const oppCount = n - 1;
        const frac = oppCount === 1 ? 0.5 : (visualIdx - 1) / (oppCount - 1);
        angle = -Math.PI * 0.88 + frac * (Math.PI * 0.76);
      }

      const radius = visualIdx === 0 ? 3.55 : 3.45;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const seat = this.buildCatSeat(
        player,
        visualIdx,
        new THREE.Vector3(x, 0.09, z),
        avatarsById[player.id] ?? '🐱',
        player.id === myId,
        n >= 6 ? 0.88 : 1.0,
      );
      this.seatsGroup.add(seat.root);
      this.seatByPlayerId.set(player.id, seat);
    });
  }

  private buildWuxiaCostume(seatIndex: number, headGroup: THREE.Group): THREE.Group {
    const acc = new THREE.Group();
    const kind = seatIndex % 8;
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25, metalness: 0.65 });
    const darkMat = new THREE.MeshStandardMaterial({ color: [0x778f9c, 0xaf7897, 0x8c9b7c, 0xb99370][seatIndex % 4], roughness: 0.9 });

    // A low folded scarf leaves the cheeks and muzzle visible above the collar.
    const scarf = new THREE.Mesh(
      new THREE.TorusGeometry(0.235, 0.065, 8, 20),
      darkMat,
    );
    scarf.name = 'folded-neck-scarf';
    scarf.rotation.x = Math.PI / 2;
    scarf.position.set(0, 0.69, 0.03);
    acc.add(scarf);

    if (kind === 0) {
      const hatMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.72 });
      const hat = new THREE.Mesh(new THREE.LatheGeometry([
        new THREE.Vector2(0.54, 0.025),
        new THREE.Vector2(0.56, 0.005),
        new THREE.Vector2(0.53, -0.025),
        new THREE.Vector2(0.4, -0.015),
        new THREE.Vector2(0.28, 0.04),
        new THREE.Vector2(0.23, 0.12),
        new THREE.Vector2(0.13, 0.19),
        new THREE.Vector2(0, 0.2),
      ], 28), hatMat);
      hat.name = 'curved-traveler-hat';
      hat.scale.setScalar(0.78);
      hat.position.set(0, 0.34, -0.08);
      hat.rotation.x = -0.18;
      hat.castShadow = true;
      headGroup.add(hat);
      const ribbon = new THREE.Mesh(
        new THREE.TorusGeometry(0.275, 0.025, 6, 24),
        new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.45 }),
      );
      ribbon.rotation.x = Math.PI / 2;
      ribbon.position.set(0, 0.045, 0);
      hat.add(ribbon);
    } else if (kind === 1) {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), darkMat);
      bun.position.set(0, 1.38, -0.02);
      acc.add(bun);
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.52, 8), goldMat);
      pin.rotation.z = Math.PI / 2;
      pin.position.set(0, 1.39, -0.02);
      acc.add(pin);
    } else if (kind === 2) {
      const crimsonMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.48 });
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.044, 8, 20), crimsonMat);
      band.rotation.x = Math.PI / 2 - 0.1;
      band.position.y = 1.15;
      acc.add(band);
      for (const s of [-1, 1]) {
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.32, 0.02), crimsonMat);
        tail.position.set(s * 0.12, 1.03, -0.39);
        tail.rotation.z = s * 0.28;
        tail.rotation.x = 0.25;
        acc.add(tail);
      }
    } else if (kind === 3) {
      const crown = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.028, 6, 16), goldMat);
      crown.rotation.x = Math.PI / 2;
      crown.position.set(0, 1.33, 0);
      acc.add(crown);
      const lotusMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.35 });
      for (let i = -1; i <= 1; i += 1) {
        const petal = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.19, 5), lotusMat);
        petal.position.set(i * 0.1, 1.42, 0.04);
        petal.rotation.z = -i * 0.28;
        acc.add(petal);
      }
    } else if (kind === 4) {
      const jadeMat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.25, metalness: 0.35 });
      const coronet = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.16, 8), jadeMat);
      coronet.position.set(0, 1.38, 0);
      acc.add(coronet);
      const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.04, 0.03, 7, 1, false, 0, Math.PI * 0.8), jadeMat);
      fan.position.set(0.41, 0.35, 0.31);
      fan.rotation.set(Math.PI / 2.2, 0.3, -0.35);
      acc.add(fan);
    } else if (kind === 5) {
      const straw = new THREE.Mesh(
        new THREE.ConeGeometry(0.58, 0.22, 16),
        new THREE.MeshStandardMaterial({ color: 0xca8a04, roughness: 0.78 }),
      );
      straw.position.set(0.06, 1.32, -0.02);
      straw.rotation.z = -0.18;
      acc.add(straw);
      const gourdMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3, metalness: 0.2 });
      const botBulb = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 10), gourdMat);
      botBulb.position.set(0.38, 0.29, 0.22);
      const topBulb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), gourdMat);
      topBulb.position.set(0.38, 0.44, 0.22);
      acc.add(botBulb, topBulb);
    } else if (kind === 6) {
      const beadMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.35 });
      for (let i = 0; i < 10; i += 1) {
        const a = (i / 10) * Math.PI * 2;
        const bead = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), beadMat);
        bead.position.set(Math.cos(a) * 0.31, 0.65, Math.sin(a) * 0.31);
        acc.add(bead);
      }
    } else {
      const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.23, 0.26, 8), goldMat);
      hat.position.set(0, 1.41, 0);
      acc.add(hat);
      const jewel = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.07),
        new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.45 }),
      );
      jewel.position.set(0, 1.43, 0.22);
      acc.add(jewel);
      const cape = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.62, 0.04),
        new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.65 }),
      );
      cape.position.set(0, 0.42, -0.36);
      cape.rotation.x = 0.22;
      acc.add(cape);
    }
    return acc;
  }

  private buildCatSeat(
    player: PublicPlayer,
    seatIndex: number,
    pos: THREE.Vector3,
    avatar: string,
    isMe: boolean,
    seatScale: number,
  ): CatSeat {
    const root = new THREE.Group();
    root.position.copy(pos);
    const yaw = Math.atan2(-pos.x, -pos.z);
    root.rotation.y = yaw;

    const coatColor = CAT_COLORS[seatIndex % CAT_COLORS.length];
    const sect = SECT_ROBES[seatIndex % SECT_ROBES.length];
    const bodyMat = new THREE.MeshStandardMaterial({
      color: coatColor,
      roughness: 0.78,
      metalness: 0.01,
    });
    const inkOutlineMat = new THREE.MeshBasicMaterial({
      color: 0x09090b,
      side: THREE.BackSide,
    });
    const robeMat = new THREE.MeshStandardMaterial({ color: sect.robe, roughness: 0.55 });
    const sashMat = new THREE.MeshStandardMaterial({ color: sect.sash, roughness: 0.38, metalness: 0.2 });
    const jadeMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x059669,
      emissiveIntensity: 0.28,
      roughness: 0.22,
    });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.5 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25 });
    const pinkMat = new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.45 });

    const turnRing = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.78, 32),
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
      }),
    );
    turnRing.rotation.x = -Math.PI / 2;
    turnRing.position.y = 0.02;
    root.add(turnRing);
    const turnRingMat = turnRing.material as THREE.MeshBasicMaterial;

    const scorchMesh = new THREE.Mesh(
      new THREE.CircleGeometry(0.65, 24),
      new THREE.MeshBasicMaterial({ color: 0x09090b, transparent: true, opacity: 0.78 }),
    );
    scorchMesh.rotation.x = -Math.PI / 2;
    scorchMesh.position.y = 0.015;
    scorchMesh.visible = false;
    root.add(scorchMesh);

    // The cushion belongs to the seat so hit reactions do not lift it with the cat.
    const cushionMat = new THREE.MeshStandardMaterial({
      color: [0x8e709f, 0xb58c9e, 0x7a9790, 0xb39a75][seatIndex % 4],
      roughness: 0.96,
    });
    const cushion = new THREE.Mesh(new THREE.SphereGeometry(0.62, 20, 12), cushionMat);
    cushion.name = 'plush-tea-cushion';
    cushion.scale.set(1.12 * seatScale, 0.21, seatScale);
    cushion.position.y = 0.04;
    cushion.receiveShadow = true;
    root.add(cushion);
    const cushionSeam = new THREE.Mesh(
      new THREE.TorusGeometry(0.59, 0.012, 5, 28),
      new THREE.MeshStandardMaterial({ color: 0xdac6d5, roughness: 0.9 }),
    );
    cushionSeam.rotation.x = Math.PI / 2;
    cushionSeam.scale.set(1.12 * seatScale, seatScale, 1);
    cushionSeam.position.y = 0.05;
    root.add(cushionSeam);

    const bodyGroup = new THREE.Group();
    bodyGroup.scale.setScalar(seatScale);
    root.add(bodyGroup);

    const robeGeo = new THREE.LatheGeometry([
      new THREE.Vector2(0, 0.06),
      new THREE.Vector2(0.46, 0.06),
      new THREE.Vector2(0.5, 0.09),
      new THREE.Vector2(0.47, 0.17),
      new THREE.Vector2(0.38, 0.32),
      new THREE.Vector2(0.3, 0.43),
      new THREE.Vector2(0.33, 0.57),
      new THREE.Vector2(0.39, 0.65),
      new THREE.Vector2(0.24, 0.71),
      new THREE.Vector2(0.19, 0.72),
    ], 32);
    const robePositions = robeGeo.getAttribute('position');
    for (let i = 0; i < robePositions.count; i += 1) {
      const x = robePositions.getX(i);
      const y = robePositions.getY(i);
      const z = robePositions.getZ(i);
      const hemWeight = THREE.MathUtils.clamp((0.36 - y) / 0.3, 0, 1);
      const pleat = 1 + Math.cos(Math.atan2(x, z) * 12) * hemWeight * 0.035;
      robePositions.setXYZ(i, x * pleat, y, z * pleat);
    }
    robeGeo.computeVertexNormals();
    const robeMesh = new THREE.Mesh(robeGeo, robeMat);
    robeMesh.name = 'tailored-pleated-robe';
    robeMesh.castShadow = true;
    bodyGroup.add(robeMesh);

    // Thick ink outline shell around robe
    const robeInk = new THREE.Mesh(robeGeo, inkOutlineMat);
    robeInk.scale.setScalar(1.018);
    bodyGroup.add(robeInk);

    const mantleGeo = new THREE.LatheGeometry([
      new THREE.Vector2(0.2, 0.72),
      new THREE.Vector2(0.34, 0.7),
      new THREE.Vector2(0.49, 0.63),
      new THREE.Vector2(0.53, 0.53),
      new THREE.Vector2(0.49, 0.43),
    ], 24, 0.6, Math.PI * 2 - 1.2);
    const mantleMat = new THREE.MeshStandardMaterial({
      color: sect.sash, roughness: 0.62, side: THREE.DoubleSide,
    });
    const mantle = new THREE.Mesh(mantleGeo, mantleMat);
    mantle.name = 'layered-shoulder-mantle';
    mantle.castShadow = true;
    bodyGroup.add(mantle);
    const mantleHemPoints: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i += 1) {
      const angle = 0.6 + (i / 24) * (Math.PI * 2 - 1.2);
      mantleHemPoints.push(new THREE.Vector3(Math.sin(angle) * 0.49, 0.43, Math.cos(angle) * 0.49));
    }
    const mantleHem = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(mantleHemPoints), 32, 0.018, 5, false),
      new THREE.MeshStandardMaterial({ color: 0xe9c56b, metalness: 0.55, roughness: 0.36 }),
    );
    mantleHem.name = 'gilt-mantle-hem';
    bodyGroup.add(mantleHem);

    const sashMesh = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.052, 8, 20), sashMat);
    sashMesh.rotation.x = Math.PI / 2;
    sashMesh.position.y = 0.44;
    bodyGroup.add(sashMesh);

    const jadePendant = new THREE.Mesh(new THREE.OctahedronGeometry(0.068), jadeMat);
    jadePendant.position.set(0, 0.36, 0.41);
    bodyGroup.add(jadePendant);

    for (const s of [-1, 1]) {
      const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.31, 0.035), sashMat);
      lapel.name = 'crossover-chest-lapel';
      lapel.position.set(s * 0.055, 0.565, 0.335 + (s === 1 ? 0.012 : 0));
      lapel.rotation.z = s * 0.57;
      lapel.rotation.x = -0.16;
      bodyGroup.add(lapel);
    }

    const swordGroup = new THREE.Group();
    swordGroup.position.set(0, 0.6, -0.33);
    swordGroup.rotation.z = -0.5;
    const scabbard = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.026, 1.02, 8),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 }),
    );
    const guard = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.042, 0.065),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.7, roughness: 0.25 }),
    );
    guard.position.y = 0.44;
    const hilt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.024, 0.2, 8),
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.6 }),
    );
    hilt.position.y = 0.54;
    const tassel = new THREE.Mesh(
      new THREE.SphereGeometry(0.042, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 }),
    );
    tassel.position.y = 0.66;
    swordGroup.add(scabbard, guard, hilt, tassel);
    bodyGroup.add(swordGroup);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.33, 18, 12), bodyMat);
    belly.name = 'cozy-rounded-belly';
    belly.position.set(0, 0.29, 0.29);
    belly.scale.set(1.12, 0.87, 0.52);
    bodyGroup.add(belly);

    const pawGeo = new THREE.SphereGeometry(0.13, 12, 10);
    const pawLeft = new THREE.Mesh(pawGeo, creamMat);
    pawLeft.position.set(-0.26, 0.28, 0.36);
    bodyGroup.add(pawLeft);

    const pawRight = new THREE.Mesh(pawGeo, creamMat);
    pawRight.position.set(0.26, 0.28, 0.36);
    bodyGroup.add(pawRight);

    // Each real seat gets a quiet social pose, while cards remain managed by handCount.
    const socialPose = seatIndex % 4;
    if (socialPose === 1) {
      pawRight.position.set(0.2, 0.78, 0.37);
      pawRight.scale.set(0.85, 1.12, 0.85);
    } else if (socialPose === 2) {
      pawRight.position.set(0.24, 0.66, 0.43);
      const cupMat = new THREE.MeshStandardMaterial({ color: 0xe0d8cd, roughness: 0.32 });
      const cup = new THREE.Mesh(
        new THREE.LatheGeometry([
          new THREE.Vector2(0.025, 0),
          new THREE.Vector2(0.065, 0.015),
          new THREE.Vector2(0.09, 0.105),
          new THREE.Vector2(0.076, 0.105),
          new THREE.Vector2(0.054, 0.025),
        ], 16), cupMat,
      );
      const sip = new THREE.Group();
      sip.name = 'sipping-tea-cup';
      sip.position.set(0.19, 0.69, 0.44);
      pawRight.position.sub(sip.position);
      cup.rotation.z = -0.16;
      sip.add(cup, pawRight);
      bodyGroup.add(sip);
      const tea = new THREE.Mesh(
        new THREE.CircleGeometry(0.067, 16),
        new THREE.MeshStandardMaterial({ color: 0x97623c, roughness: 0.22 }),
      );
      tea.rotation.x = -Math.PI / 2;
      tea.position.y = 0.087;
      cup.add(tea);
    } else if (socialPose === 3) {
      pawLeft.position.set(-0.31, 0.33, 0.39);
      pawRight.position.set(0.31, 0.33, 0.39);
    }

    const tailMesh = new THREE.Mesh(createCatTailGeometry(0.62, 0.075), bodyMat);
    tailMesh.position.set(0, 0.26, -0.45);
    tailMesh.rotation.x = -0.85;
    bodyGroup.add(tailMesh);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.96, 0.04);
    headGroup.rotation.z = socialPose === 1 ? -0.1 : socialPose === 3 ? 0.07 : 0;
    headGroup.rotation.x = socialPose === 1 ? 0.08 : socialPose === 2 ? -0.05 : 0;
    bodyGroup.add(headGroup);

    const headGeo = new THREE.SphereGeometry(0.38, 22, 18);
    const head = new THREE.Mesh(headGeo, bodyMat);
    head.scale.set(1.08, 0.95, 0.98);
    head.castShadow = true;
    headGroup.add(head);

    // Thick ink outline shell around head
    const headInk = new THREE.Mesh(headGeo, inkOutlineMat);
    headInk.scale.set(1.095, 0.963, 0.993);
    headGroup.add(headInk);

    const earGeo = new THREE.ConeGeometry(0.15, 0.28, 4);
    const earInnerGeo = new THREE.ConeGeometry(0.08, 0.17, 4);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(earGeo, bodyMat);
      ear.position.set(side * 0.24, 0.33, 0);
      ear.rotation.z = -side * 0.32;
      ear.rotation.y = Math.PI / 4;
      headGroup.add(ear);

      const inner = new THREE.Mesh(earInnerGeo, pinkMat);
      inner.position.set(side * 0.24, 0.32, 0.04);
      inner.rotation.z = -side * 0.32;
      inner.rotation.y = Math.PI / 4;
      headGroup.add(inner);
    }

    const eyeGeo = new THREE.SphereGeometry(0.068, 12, 10);
    const eyeSocketGeo = new THREE.SphereGeometry(0.095, 12, 10);
    const glintGeo = new THREE.SphereGeometry(0.025, 8, 8);
    for (const side of [-1, 1]) {
      const eyeSocket = new THREE.Mesh(eyeSocketGeo, creamMat);
      eyeSocket.position.set(side * 0.15, 0.04, 0.32);
      eyeSocket.scale.set(1, 1.13, 0.6);
      headGroup.add(eyeSocket);

      const eye = new THREE.Mesh(eyeGeo, darkMat);
      eye.position.set(side * 0.15, 0.04, 0.34);
      eye.scale.set(0.78, socialPose === 2 ? 0.62 : socialPose === 3 ? 0.85 : 1.04, 0.68);
      headGroup.add(eye);

      const glint = new THREE.Mesh(glintGeo, creamMat);
      glint.position.set(side * 0.165, 0.065, 0.39);
      headGroup.add(glint);
    }

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), pinkMat);
    nose.position.set(0, -0.04, 0.42);
    headGroup.add(nose);
    addCatFaceDetails(headGroup, 1, creamMat, darkMat);

    bodyGroup.add(this.buildWuxiaCostume(seatIndex, headGroup));

    const proceduralNodes: THREE.Object3D[] = [
      ...bodyGroup.children.filter((child) => child !== headGroup),
      ...headGroup.children,
    ];

    // Điểm Huyệt Bế Nhãn: Black silk blindfold band across eyes
    const blindProp = new THREE.Group();
    const blindBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.41, 0.41, 0.19, 16),
      new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.8 }),
    );
    blindBand.position.y = 0.04;
    blindProp.add(blindBand);
    blindProp.visible = false;
    headGroup.add(blindProp);

    // Kim Chung Trạo: Translucent bronze bell dome + 6 orbiting cards
    const towerProp = new THREE.Group();
    const bellDome = new THREE.Mesh(
      new THREE.CylinderGeometry(0.48, 0.68, 1.48, 18, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xd97706,
        emissiveIntensity: 0.3,
        transparent: true,
        opacity: 0.32,
        roughness: 0.25,
        metalness: 0.75,
        side: THREE.DoubleSide,
      }),
    );
    bellDome.position.y = 0.74;
    towerProp.add(bellDome);
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      const orbCard = new THREE.Mesh(
        new THREE.PlaneGeometry(0.18, 0.26),
        new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide }),
      );
      orbCard.position.set(Math.cos(a) * 0.72, 0.85, Math.sin(a) * 0.72);
      orbCard.lookAt(0, 0.85, 0);
      towerProp.add(orbCard);
    }
    towerProp.visible = false;
    root.add(towerProp);

    // Kim Thiền Thoát Xác: Golden translucent cicada shell aura when holding secret bomb
    const cicadaProp = new THREE.Mesh(
      new THREE.SphereGeometry(0.68, 16, 14),
      new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.4,
        transparent: true,
        opacity: 0.22,
        wireframe: true,
      }),
    );
    cicadaProp.position.y = 0.72;
    cicadaProp.visible = false;
    root.add(cicadaProp);

    // Diệu Thủ Không Không: Black silk thread + spectral phantom hand
    const thiefProp = new THREE.Group();
    const threadRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.36, 0.03, 8, 20),
      new THREE.MeshBasicMaterial({ color: 0xec4899 }),
    );
    threadRing.rotation.x = Math.PI / 2;
    const phantomClaw = new THREE.Mesh(
      new THREE.ConeGeometry(0.12, 0.28, 5),
      new THREE.MeshBasicMaterial({ color: 0xf43f5e, wireframe: true }),
    );
    phantomClaw.rotation.x = Math.PI;
    phantomClaw.position.y = 0.22;
    thiefProp.add(threadRing, phantomClaw);
    thiefProp.position.set(0, 1.62, 0);
    thiefProp.visible = false;
    root.add(thiefProp);

    // Thiên Lý Truy Tung: Red cinnabar seal above hand
    const markProp = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.2, 0.05),
      new THREE.MeshBasicMaterial({ color: 0xef4444 }),
    );
    markProp.position.set(0, 1.58, 0.3);
    markProp.visible = false;
    root.add(markProp);

    const handFanGroup = new THREE.Group();
    handFanGroup.position.set(0, 0.42, 0.61);
    handFanGroup.visible = !isMe || isScenic3DTheme(this.currentTheme);
    root.add(handFanGroup);

    const ghostGroup = new THREE.Group();
    const ghostMat = new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.46,
      roughness: 0.2,
    });
    const ghostBody = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 14), ghostMat);
    ghostBody.scale.set(0.95, 1.2, 0.95);
    ghostGroup.add(ghostBody);
    const ghostHead = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 14), ghostMat);
    ghostHead.position.y = 0.4;
    ghostGroup.add(ghostHead);
    for (const side of [-1, 1]) {
      const gear = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.19, 4), ghostMat);
      gear.position.set(side * 0.16, 0.64, 0);
      ghostGroup.add(gear);
    }
    ghostGroup.position.y = 1.2;
    ghostGroup.visible = false;
    root.add(ghostGroup);

    const nameSprite = createNameplateSprite(
      player.name,
      avatar,
      player.handCount,
      player.alive,
      false,
      isMe,
      player.blind,
    );
    nameSprite.position.set(0, 2.06, 0);
    root.add(nameSprite);

    const playPaw = socialPose === 2 ? pawLeft : pawRight;
    const offPaw = socialPose === 2 ? pawRight : pawLeft;
    const pawSide: 1 | -1 = socialPose === 2 ? -1 : 1;

    const seat: CatSeat = {
      playerId: player.id,
      seatIndex,
      root,
      bodyGroup,
      headGroup,
      tailMesh,
      bodyMat,
      turnRing,
      turnRingMat,
      ghostGroup,
      ghostOrbitAngle: seatIndex * 1.1,
      scorchMesh,
      blindProp,
      towerProp,
      cicadaProp,
      thiefProp,
      markProp,
      handFanGroup,
      teaMotion: createTeaSeatMotion(headGroup, handFanGroup, bodyGroup.getObjectByName('sipping-tea-cup')),
      cardMotion: createCatCardMotion({
        paw: playPaw,
        offPaw,
        body: bodyGroup,
        head: headGroup,
        tail: tailMesh,
        handFan: handFanGroup,
        pawSide,
      }),
      nameSprite,
      labelKey: '',
      basePos: pos.clone(),
      baseYaw: yaw,
      hopTimer: 0,
      hopAmp: 0.2,
      recoilZ: 0,
      lungeTimer: 0,
      dizzySpin: 0,
      explodeFlyTimer: 0,
      throneLift: 0,
      hitFlashTimer: 0,
      qiChargeTimer: 0,
      dashAnim: null,
      proceduralNodes,
      wuxiaCat: null,
    };
    this.attachWuxiaCatToSeat(seat);
    return seat;
  }

  private updateSeatStates(
    game: PlayerView,
    myId: string,
    avatarsById: Record<string, string>,
  ): void {
    const activePlayer = game.players[game.turnIndex];
    const myHoldingSecretBomb =
      game.hand.some((c) => c.type === 'streaking') &&
      game.hand.some((c) => c.type === 'exploding');

    game.players.forEach((p) => {
      const seat = this.seatByPlayerId.get(p.id);
      if (!seat) return;
      seat.wuxiaCat?.setOutfit((p as PublicPlayer & { outfitId?: string }).outfitId);
      const isTurn = Boolean(activePlayer && activePlayer.id === p.id && game.phase.kind !== 'over');
      const isMe = p.id === myId;
      const avatar = avatarsById[p.id] ?? '🐱';

      seat.turnRingMat.opacity = isTurn && p.alive ? 0.85 : 0;
      seat.scorchMesh.visible = !p.alive;
      seat.ghostGroup.visible = !p.alive;
      if (seat.explodeFlyTimer <= 0) {
        seat.bodyGroup.visible = p.alive;
      }

      seat.blindProp.visible = Boolean(p.blind && p.alive);
      seat.towerProp.visible = Boolean(p.towerCount > 0 && p.alive);
      seat.cicadaProp.visible = Boolean(isMe && myHoldingSecretBomb && p.alive);
      seat.thiefProp.visible = Boolean(p.illTakeThatBy && p.alive);
      seat.markProp.visible = Boolean(p.markedCards.length > 0 && p.alive);

      const showHandFan = !isMe || isScenic3DTheme(this.currentTheme);
      seat.handFanGroup.visible = showHandFan && p.alive;
      if (showHandFan) {
        const visualCards = p.alive ? Math.min(7, Math.max(0, p.handCount)) : 0;
        if (seat.handFanGroup.children.length !== visualCards) {
          const previousCard = seat.handFanGroup.children[0] as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial> | undefined;
          previousCard?.geometry.dispose();
          previousCard?.material.dispose();
          seat.handFanGroup.clear();
        }
        if (visualCards > 0 && seat.handFanGroup.children.length === 0) {
          const miniGeo = new THREE.PlaneGeometry(0.24, 0.34);
          const miniMat = new THREE.MeshStandardMaterial({
            map: this.cardBackTex,
            side: THREE.DoubleSide,
            roughness: 0.5,
          });
          for (let i = 0; i < visualCards; i += 1) {
            const card = new THREE.Mesh(miniGeo, miniMat);
            const offset = i - (visualCards - 1) / 2;
            card.position.set(offset * 0.14, 0.05 + Math.abs(offset) * -0.01, i * 0.008);
            card.rotation.z = -offset * 0.14;
            card.rotation.x = -0.25;
            seat.handFanGroup.add(card);
          }
        }
      }

      const nextKey = `${p.name}|${avatar}|${p.handCount}|${p.alive ? 1 : 0}|${isTurn ? 1 : 0}|${p.blind ? 1 : 0}`;
      if (seat.labelKey !== nextKey) {
        seat.labelKey = nextKey;
        seat.root.remove(seat.nameSprite);
        (seat.nameSprite.material as THREE.SpriteMaterial).map?.dispose();
        seat.nameSprite.material.dispose();
        seat.nameSprite = createNameplateSprite(
          p.name,
          avatar,
          p.handCount,
          p.alive,
          isTurn,
          isMe,
          p.blind,
        );
        seat.root.add(seat.nameSprite);
      }
      // The nearest seat projects onto the piles; put its label at the cushion instead.
      if (isMe && isScenic3DTheme(this.currentTheme)) {
        seat.nameSprite.position.set(0, 0.05, -0.86);
      } else {
        seat.nameSprite.position.set(0, 2.06, 0);
      }
    });
  }

  private updateDrawPile(game: PlayerView, nameStyle: CardNameStyle = getCardNameStyle()): void {
    const visibleLayers =
      game.deckCount <= 1 ? 0 : Math.min(this.drawStackLayers.length, Math.ceil(game.deckCount / 4));
    this.drawStackLayers.forEach((layer, idx) => {
      layer.visible = idx < visibleLayers;
    });

    this.drawTopCardMesh.visible = game.deckCount > 0;
    const topY = 0.04 + visibleLayers * 0.028;
    this.drawTopCardMesh.position.y = topY;

    const visibleTop = game.topDeckFaceUp ?? game.revealedTopCard;
    const nextTopKey = visibleTop ? `${nameStyle}:${visibleTop.type}` : 'back';
    if (nextTopKey !== this.drawTopCardKey) {
      this.drawTopMat.map = visibleTop ? createGameCardTexture(visibleTop.type, nameStyle) : this.cardBackTex;
      this.drawTopMat.needsUpdate = true;
      this.drawTopCardKey = nextTopKey;
    }

    const isBombOnTop = Boolean(
      game.topDeckFaceUp ||
        visibleTop?.type === 'exploding' ||
        (visibleTop?.type === 'imploding' && visibleTop.faceUp) ||
        visibleTop?.type === 'megaBomb',
    );
    if (game.topDeckFaceUp) {
      this.drawHaloMat.color.setHex(0x9333ea);
    } else if (visibleTop) {
      this.drawHaloMat.color.setHex(isBombOnTop ? 0xef4444 : 0xfbbf24);
    } else if (game.deckCount <= 5 && game.deckCount > 0) {
      this.drawHaloMat.color.setHex(0xf97316);
    } else {
      this.drawHaloMat.color.setHex(0x34d399);
    }

    const nextCountKey = `${game.deckCount}|${game.topDeckFaceUp ? 1 : 0}|${isBombOnTop ? 1 : 0}`;
    if (nextCountKey !== this.cauldronCountKey) {
      this.cauldronCountKey = nextCountKey;
      this.drawGroup.remove(this.cauldronCountSprite);
      (this.cauldronCountSprite.material as THREE.SpriteMaterial).map?.dispose();
      this.cauldronCountSprite.material.dispose();
      this.cauldronCountSprite = createCauldronCountSprite(
        game.deckCount,
        Boolean(game.topDeckFaceUp),
        isScenic3DTheme(this.currentTheme),
      );
      this.cauldronCountSprite.position.set(-0.74, 0.22, -0.34);
      this.drawGroup.add(this.cauldronCountSprite);
    }
  }

  private updateDiscardPile(game: PlayerView, nameStyle: CardNameStyle = getCardNameStyle()): void {
    const recent = game.discard.slice(-8);
    while (this.discardMeshes.length > 0) {
      const m = this.discardMeshes.pop()!;
      this.discardGroup.remove(m);
    }

    const sideMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });
    recent.forEach((card, idx) => {
      const faceMat = new THREE.MeshStandardMaterial({
        map: createGameCardTexture(card.type, nameStyle),
        roughness: 0.42,
      });
      const mesh = new THREE.Mesh(this.cardGeo, [
        sideMat,
        sideMat,
        faceMat,
        sideMat,
        sideMat,
        sideMat,
      ]);
      mesh.position.set(
        ((idx % 3) - 1) * 0.025,
        0.022 + idx * 0.026,
        (((idx * 7) % 3) - 1) * 0.02,
      );
      mesh.rotation.y = hashTilt(card.id);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.discardGroup.add(mesh);
      this.discardMeshes.push(mesh);
    });
  }

  private playAudioCue(sfx: ArenaSfxKind | undefined, chain = 1): void {
    this.audio.playCue(sfx, chain);
  }

  private resolveNextAliveSeat(actorId: string): CatSeat | undefined {
    const game = this.latestInput?.game;
    if (!game || game.players.length < 2) return undefined;
    const idx = game.players.findIndex((p) => p.id === actorId);
    if (idx === -1) return undefined;
    const len = game.players.length;
    for (let offset = 1; offset < len; offset += 1) {
      const nextIdx = (((idx + game.direction * offset) % len) + len) % len;
      const cand = game.players[nextIdx];
      if (cand.alive && cand.id !== actorId) {
        return this.seatByPlayerId.get(cand.id);
      }
    }
    return undefined;
  }

  private spawnSwordSlashFx(
    targetSeat: CatSeat,
    color: number,
    intensity: number,
    stampText?: string,
  ): void {
    const hitPos = targetSeat.basePos.clone().setY(0.9);
    const slashes = intensity >= 1.45 ? 2 : 1;
    const slashGeo = new THREE.TorusGeometry(0.68, 0.068, 8, 24, Math.PI * 1.15);

    // Phase C 0.1s Hit-Stop at impact!
    if (!this.reducedMotion) {
      this.hitStopTimer = 0.095;
    }

    for (let s = 0; s < slashes; s += 1) {
      const slashMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
      });
      const slashMesh = new THREE.Mesh(slashGeo, slashMat);
      slashMesh.position.copy(hitPos);
      slashMesh.rotation.set(0.35, targetSeat.baseYaw + Math.PI / 2, s === 0 ? 0.65 : -0.65);
      this.fxGroup.add(slashMesh);
      this.propAnims.push({
        obj: slashMesh,
        elapsed: 0,
        duration: 0.42,
        onUpdate: (t) => {
          const ease = 1 - Math.pow(1 - t, 2);
          slashMesh.scale.setScalar(0.7 + ease * 0.9 * Math.min(1.5, intensity));
          slashMesh.rotation.z += 0.14 * (s === 0 ? 1 : -1);
          slashMat.opacity = 1 - t;
        },
        onDone: () => {
          slashMat.dispose();
          if (s === slashes - 1) slashGeo.dispose();
        },
      });
    }

    targetSeat.recoilZ = -0.45 * Math.min(2.1, intensity);
    targetSeat.dizzySpin = Math.max(targetSeat.dizzySpin, 0.45 * Math.min(1.8, intensity));
    targetSeat.hitFlashTimer = 0.45;

    if (!this.reducedMotion) {
      this.shakeTimer = Math.max(this.shakeTimer, 0.25);
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.1 * Math.min(1.8, intensity));
    }

    this.audio.playSlap();
    this.spawnShockRing(targetSeat.basePos.clone().setY(0.24), color, 2.8 * Math.min(1.6, intensity), 0.48);
    this.particlePool.emit(hitPos, color, Math.round(18 * Math.min(1.8, intensity)), 4.4, 0.65, 3.8);
    this.particlePool.emit(hitPos, 0xfef08a, 10, 3.6, 0.55, 2.8);

    // Phase D: Consequence Red Seal Stamp ("+2 LƯỢT!", "BẾ NHÃN!", etc.)
    if (stampText) {
      this.spawnRedSeal(stampText, targetSeat.basePos.clone().setY(2.28));
    }
  }

  private triggerMartialStrike(
    actorSeat: CatSeat,
    targetSeat: CatSeat,
    color: number,
    style: 'melee' | 'ranged',
    intensity = 1.0,
    stampText?: string,
  ): void {
    if (actorSeat.playerId === targetSeat.playerId) return;

    if (this.reducedMotion) {
      this.spawnSwordSlashFx(targetSeat, color, intensity, stampText);
      return;
    }

    if (style === 'melee') {
      const dirToTarget = new THREE.Vector3()
        .subVectors(targetSeat.basePos, actorSeat.basePos)
        .setY(0);
      const dist = dirToTarget.length();
      if (dist > 0.01) dirToTarget.normalize();
      const strikePos = targetSeat.basePos
        .clone()
        .addScaledVector(dirToTarget, -0.95);
      strikePos.y = actorSeat.basePos.y;

      actorSeat.dashAnim = {
        elapsed: 0,
        duration: 0.92,
        startPos: actorSeat.basePos.clone(),
        strikePos,
        impactDone: false,
        color,
        intensity,
        targetSeat,
        stampText,
      };
      return;
    }

    // Ranged flying spirit sword / Qi wave
    actorSeat.lungeTimer = 0.45;
    const swordGroup = new THREE.Group();
    const bladeMat = new THREE.MeshBasicMaterial({ color });
    const bladeGeo = new THREE.ConeGeometry(0.11, 0.95, 6);
    const guardGeo = new THREE.BoxGeometry(0.32, 0.06, 0.08);
    const guardMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.7, roughness: 0.2 });

    const blade = new THREE.Mesh(bladeGeo, bladeMat);
    blade.rotation.x = Math.PI / 2;
    const guard = new THREE.Mesh(guardGeo, guardMat);
    guard.position.z = -0.35;
    swordGroup.add(blade, guard);

    const startPos = actorSeat.basePos.clone().setY(1.0);
    const endPos = targetSeat.basePos.clone().setY(0.95);
    swordGroup.position.copy(startPos);
    swordGroup.lookAt(endPos);
    this.fxGroup.add(swordGroup);

    this.propAnims.push({
      obj: swordGroup,
      elapsed: 0,
      duration: 0.44,
      onUpdate: (t) => {
        swordGroup.position.lerpVectors(startPos, endPos, t);
        swordGroup.position.y += Math.sin(t * Math.PI) * 0.65;
        swordGroup.rotation.z = t * Math.PI * 5;
        if (Math.random() < 0.7) {
          this.particlePool.emit(swordGroup.position, color, 2, 1.4, 0.35, 1.5, 0.4);
        }
      },
      onDone: () => {
        bladeGeo.dispose();
        bladeMat.dispose();
        guardGeo.dispose();
        guardMat.dispose();
        this.spawnSwordSlashFx(targetSeat, color, intensity, stampText);
      },
    });
  }

  /**
   * 4-Phase Wuxia Skill Execution:
   * a) Vận khí (0.3s): stance + qi aura around actor + camera tilt
   * b) Xuất chiêu (0.4s): calligraphy brush-stroke banner + screen tremor
   * c) Thực hiện (0.5-1.5s): preset choreography + 0.1s hit-stop
   * d) Hậu quả (0.5s): target reaction + red seal stamp ("+2 LƯỢT!") + camera reset
   */
  private executeQueuedAnimation(item: QueuedAnimation): void {
    const { event, spec } = item;
    const resolvedCardType = this.extractEventCardType(event);
    const choreo = resolveCardChoreography(resolvedCardType);
    const effectiveSfx = choreo?.sfx ?? spec.sfx;
    this.playAudioCue(
      effectiveSfx,
      event.kind === 'nopeChain' ? event.count : 1,
    );

    if (
      typeof window !== 'undefined' &&
      (spec.slowMo ||
        effectiveSfx === 'boom' ||
        effectiveSfx === 'gong' ||
        effectiveSfx === 'ritualChime' ||
        effectiveSfx === 'glassShatter')
    ) {
      window.dispatchEvent(
        new CustomEvent('meo-no:sfx-duck', {
          detail: { durationMs: Math.round(Math.max(450, item.durationSec * 850)), factor: 0.36 },
        }),
      );
    }

    if (!this.reducedMotion) {
      if (spec.slowMo) {
        this.slowMoTimer = Math.min(1.4, item.durationSec * 0.72);
      }
      this.shakeTimer = Math.max(this.shakeTimer, 0.18);
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.08);
    }

    this.runPresetChoreography(event, spec);
  }

  private extractEventCardType(ev: ArenaEvent): string | undefined {
    switch (ev.kind) {
      case 'cardPlayed':
        return ev.cardType === 'clone' && ev.extra?.clonedType
          ? ev.extra.clonedType
          : ev.cardType;
      case 'attackApplied':
        return ev.attackKind;
      case 'defused':
        return ev.cardType ?? (ev.isZombie ? 'zombieKitten' : 'defuse');
      case 'exploded':
        return ev.cardType ?? (ev.cause === 'imploding'
          ? 'imploding'
          : ev.cause === 'megaBomb'
            ? 'megaBomb'
            : 'exploding');
      case 'nopeChain':
        return ev.cardType ?? 'nope';
      case 'reactionPlayed':
        return mapEffectToCardType(ev.effect, ev.cardType);
      case 'cardStolen':
        return ev.source === 'illTakeThat' ? 'illTakeThat' : 'favor';
      case 'bombDrawn':
        return ev.cause === 'imploding' ? 'imploding' : 'exploding';
      default:
        return undefined;
    }
  }

  private triggerEnvironmentImpact(
    spec: Pick<CardAnimSpec, 'preset' | 'durationMs' | 'color' | 'label'>,
    origin: THREE.Vector3,
    opts?: {
      cardType?: string;
      actorId?: string;
      actorPos?: THREE.Vector3;
      targetPos?: THREE.Vector3;
      scaleDuration?: number;
      skipLegacySetPieces?: boolean;
    },
  ): void {
    const kind = resolveEnvImpactKind(spec.preset, opts?.cardType);
    const profile = getEnvImpactProfile(kind, spec.color);
    const duration = opts?.scaleDuration ?? profile.duration;

    this.envImpact = {
      profile,
      elapsed: 0,
      duration,
      origin: origin.clone(),
    };

    if (!this.reducedMotion && profile.cameraShake > 0) {
      this.shakeTimer = Math.max(this.shakeTimer, 0.34);
      this.shakeIntensity = Math.max(this.shakeIntensity, profile.cameraShake);
    }

    // Whole-stage shockwave ripple (kept selective for modern card choreography so props stay crisp)
    if (
      !opts?.skipLegacySetPieces ||
      kind === 'thunder' ||
      opts?.cardType === 'megaBomb' ||
      opts?.cardType?.startsWith('env')
    ) {
      this.spawnShockRing(
        new THREE.Vector3(origin.x * 0.45, 0.16, origin.z * 0.45),
        spec.color,
        kind === 'inferno' || kind === 'thunder' ? 10.2 : 8.2,
        0.85,
      );
    }

    if (
      kind === 'inferno' ||
      kind === 'thunder' ||
      kind === 'vortex' ||
      kind === 'quake'
    ) {
      this.cauldronLidPopTimer = Math.max(this.cauldronLidPopTimer, 0.65);
    }

    // Bystander cat flinch/startle across all non-actor alive seats
    if (!this.reducedMotion && profile.bystanderFlinch > 0) {
      this.seatByPlayerId.forEach((seat) => {
        if (seat.playerId === opts?.actorId || !seat.bodyGroup.visible) return;
        seat.recoilZ = Math.min(seat.recoilZ, -0.24 * profile.bystanderFlinch);
        if (profile.bystanderFlinch >= 0.7 && seat.hopTimer <= 0) {
          seat.hopTimer = 0.38;
          seat.hopAmp = 0.22 * profile.bystanderFlinch;
        }
      });
    }

    if (this.reducedMotion) return;

    const isLow = this.qualityTier === 'low';
    const pieces: ReturnType<typeof createSkyLightningBolts>[] = [];

    if (
      opts?.cardType === 'catomicBomb' ||
      opts?.cardType === 'envTripleDraw' ||
      (!opts?.skipLegacySetPieces && kind === 'thunder')
    ) {
      pieces.push(createSkyLightningBolts(origin, spec.color, isLow ? 2 : 3));
    }

    for (const p of pieces) {
      this.fxGroup.add(p.obj);
      this.propAnims.push({
        obj: p.obj,
        elapsed: 0,
        duration: p.duration,
        onUpdate: p.onUpdate,
        onDone: p.onDone,
      });
    }
  }

  private runPresetChoreography(event: ArenaEvent, spec: CardAnimSpec): void {
    const actorId: string =
      'actorId' in event && event.actorId
        ? event.actorId
        : 'toId' in event
          ? event.toId
          : 'victimId' in event
            ? event.victimId
            : 'winnerId' in event
              ? event.winnerId
              : '';
    const targetId: string =
      'targetId' in event && event.targetId
        ? event.targetId
        : 'targetIds' in event && event.targetIds.length > 0
          ? event.targetIds[0]
          : 'fromId' in event && event.fromId
            ? event.fromId
            : '';
    const targetId2: string | undefined =
      'targetId2' in event && event.targetId2
        ? event.targetId2
        : 'targetIds' in event && event.targetIds.length > 1
          ? event.targetIds[1]
          : undefined;

    const actorSeat = this.seatByPlayerId.get(actorId);
    const explicitTargetSeat = targetId ? this.seatByPlayerId.get(targetId) : undefined;
    const isPersonalAttack =
      event.kind === 'attackApplied' && event.attackKind === 'personalAttack';
    const targetSeat =
      explicitTargetSeat ??
      (event.kind === 'attackApplied' && !isPersonalAttack
        ? this.resolveNextAliveSeat(actorId)
        : undefined);
    const target2Seat = targetId2 ? this.seatByPlayerId.get(targetId2) : undefined;
    const actorPos = actorSeat ? actorSeat.basePos.clone().setY(0.95) : new THREE.Vector3(0, 0.95, 2.5);
    const targetPos = targetSeat
      ? targetSeat.basePos.clone().setY(0.95)
      : new THREE.Vector3(0, 0.95, -2.5);
    const target2Pos = target2Seat ? target2Seat.basePos.clone().setY(0.95) : undefined;
    const center = new THREE.Vector3(0, 0.85, 0);
    const deckPos = this.drawGroup.position.clone().setY(0.6);
    const discardPos = this.discardGroup.position.clone().setY(0.6);

    const resolvedCardType = this.extractEventCardType(event);
    const choreo = resolveCardChoreography(resolvedCardType);
    const useModernChoreo = Boolean(choreo && spec.preset !== 'victory');
    const impactOrigin = targetSeat
      ? targetPos
      : spec.cameraShot === 'cauldron'
        ? deckPos
        : spec.cameraShot === 'wide'
          ? center
          : actorPos;
    this.triggerEnvironmentImpact(spec, impactOrigin, {
      cardType: resolvedCardType,
      actorId,
      actorPos,
      targetPos,
      skipLegacySetPieces: useModernChoreo,
    });

    // Phase A: Vận khí (0.25s) — Actor stance & Qi aura ring + camera tilt
    if (actorSeat) {
      actorSeat.qiChargeTimer = 0.45;
      if (!useModernChoreo) {
        this.spawnShockRing(actorPos.clone().setY(0.18), spec.color, 2.2, 0.35);
      }
      this.particlePool.emit(actorPos.clone().setY(0.45), spec.color, 10, 2.2, 0.45, -1.2, 0.7);
    }

    if (!this.reducedMotion) {
      const shot = spec.cameraShot ?? (spec.zoom ? 'actor' : 'orbit');
      const zoomDur = Math.max(1.35, Math.min(2.35, (spec.durationMs / 1000) * 0.92));
      if (shot === 'actor') {
        this.zoomTimer = zoomDur;
        this.cameraFocusTarget.copy(actorPos);
        this.cameraDesiredPos.set(actorPos.x * 0.42, 4.35, actorPos.z * 0.42 + 5.4);
      } else if (shot === 'target' && targetSeat) {
        this.zoomTimer = zoomDur;
        this.cameraFocusTarget.copy(targetPos);
        this.cameraDesiredPos.set(targetPos.x * 0.42, 4.35, targetPos.z * 0.42 + 5.4);
      } else if (shot === 'cauldron') {
        this.zoomTimer = zoomDur;
        this.cameraFocusTarget.copy(deckPos);
        this.cameraDesiredPos.set(-0.55, 4.2, 5.1);
      } else if (shot === 'duel') {
        this.zoomTimer = zoomDur;
        this.cameraFocusTarget.copy(center);
        this.cameraDesiredPos.set(0, 5.1, 7.1);
      }
    }

    if (choreo && spec.preset !== 'victory') {
      if (choreo.effectKind === 'bombExplode' && actorSeat) {
        actorSeat.explodeFlyTimer = 1.45;
        actorSeat.bodyGroup.visible = true;
      }
      const aliveList: Array<{ id: string; pos: THREE.Vector3 }> = [];
      const deadList: Array<{ id: string; pos: THREE.Vector3 }> = [];
      this.seatByPlayerId.forEach((s, id) => {
        if (seatIsDead(s)) {
          deadList.push({ id, pos: s.basePos.clone() });
        } else {
          aliveList.push({ id, pos: s.basePos.clone() });
        }
      });
      const views = this.eventViews.get(event);
      const countAt = (view: PlayerView | undefined, id: string) => view?.players.find(player => player.id === id)?.handCount;
      spawnCardChoreographyFx(
        {
          fxGroup: this.fxGroup,
          propAnims: this.propAnims,
          particlePool: this.particlePool,
          spawnFlyingCard: (tex, st, en, pk, d, rz, sy, dl) =>
            this.spawnFlyingCard(tex, st, en, pk, d, rz, sy, dl),
          spawnShockRing: (p, c, ms, d) => this.spawnShockRing(p, c, ms, d),
          flashSceneLight: (c, i, p) => this.flashSceneLight(c, i, p),
          addCameraShake: (d, i) => {
            if (!this.reducedMotion) {
              this.shakeTimer = Math.max(this.shakeTimer, d);
              this.shakeIntensity = Math.max(this.shakeIntensity, i);
            }
          },
          triggerHitStop: (d) => {
            if (!this.reducedMotion) {
              this.hitStopTimer = Math.max(this.hitStopTimer, d);
            }
          },
          triggerCatAction: (pid, motion, intensity) => {
            const seat = this.seatByPlayerId.get(pid);
            if (seat && !this.reducedMotion) {
              triggerCatCardMotion(seat.cardMotion, motion, intensity);
            }
          },
          actorId,
          actorPos,
          targetId: targetSeat?.playerId,
          targetPos,
          targetId2: target2Seat?.playerId,
          target2Pos,
          allAliveSeatPositions: aliveList,
          deadSeatPositions: deadList,
          deckPos,
          discardPos,
          qualityTier: this.qualityTier,
          reducedMotion: this.reducedMotion,
          fxMeta: event.kind === 'reactionPlayed' ? event.fxMeta : undefined,
          outcome: {
            actorBefore: countAt(views?.before, actorId),
            actorAfter: countAt(views?.after, actorId),
            targetBefore: countAt(views?.before, targetId),
            targetAfter: countAt(views?.after, targetId),
            discardCount: event.kind === 'reactionPlayed' ? event.fxMeta?.discardedCount : undefined,
            targets: event.kind === 'reactionPlayed' && event.targetIds.length ? event.targetIds : undefined,
          },
          direction: this.latestInput?.game.direction ?? 1,
          createCardTexture: (ct) => createGameCardTexture(ct),
          cardBackTex: this.cardBackTex,
          displayLabel: spec.stampText ?? choreo.stampText,
        },
        choreo,
      );
      return;
    }

    switch (spec.preset) {
      case 'explode': {
        this.shakeTimer = this.reducedMotion ? 0 : 0.85;
        this.shakeIntensity = 0.24;
        this.flashSceneLight(0xef4444, 5.8, actorPos.clone().setY(1.8));
        if (actorSeat) {
          actorSeat.explodeFlyTimer = 1.45;
          actorSeat.bodyGroup.visible = true;
        }
        this.spawnShockRing(actorPos.clone().setY(0.22), 0xef4444, 5.4, 0.85);
        this.spawnShockRing(deckPos.clone().setY(0.22), 0xf97316, 4.0, 0.7);
        this.particlePool.emit(actorPos, 0xef4444, 34, 5.5, 1.15, 5.5);
        this.particlePool.emit(actorPos, 0x18181b, 20, 3.6, 1.35, 2.5);
        this.spawnBanner(spec.label, actorPos.clone().setY(2.2), '#f87171');
        if (spec.stampText) {
          this.spawnRedSeal(spec.stampText, actorPos.clone().setY(2.7));
        }
        break;
      }
      case 'defuse':
      case 'cutWire': {
        if (actorSeat) {
          actorSeat.hopTimer = 0.85;
          actorSeat.hopAmp = 0.4;
        }
        // Golden Cửu Dương Chân Kinh scroll unfurling around meditating cat
        const scroll = new THREE.Mesh(
          new THREE.CylinderGeometry(0.32, 0.32, 0.62, 16, 1, true),
          new THREE.MeshStandardMaterial({
            color: 0xfacc15,
            emissive: 0xd97706,
            emissiveIntensity: 0.45,
            side: THREE.DoubleSide,
          }),
        );
        scroll.position.copy(actorPos).add(new THREE.Vector3(0, 0.35, 0));
        this.fxGroup.add(scroll);
        this.propAnims.push({
          obj: scroll,
          elapsed: 0,
          duration: 1.05,
          onUpdate: (t) => {
            scroll.rotation.y = t * Math.PI * 4;
            scroll.scale.setScalar(0.9 + Math.sin(t * Math.PI) * 0.45);
          },
        });
        this.spawnShockRing(actorPos.clone().setY(0.2), 0x10b981, 3.4, 0.75);
        this.particlePool.emit(actorPos, 0x34d399, 26, 3.8, 0.9, 2.5);
        this.spawnFlyingCard(createGameCardTexture('defuse'), actorPos, deckPos, 2.0, 0.72, 0);
        this.spawnBanner(spec.label, actorPos.clone().setY(2.2), '#34d399');
        if (spec.stampText) {
          this.spawnRedSeal(spec.stampText, actorPos.clone().setY(2.75));
        }
        this.flashSceneLight(0x10b981, 4.0, actorPos);
        break;
      }
      case 'nope':
      case 'nopeBrawl': {
        if (actorSeat) {
          actorSeat.hopTimer = 0.55;
          actorSeat.hopAmp = 0.42;
          actorSeat.lungeTimer = 0.45;
        }
        // If played by a dead ghost player in Zombie mode, pulse their ghost soul!
        if (actorSeat && seatIsDead(actorSeat)) {
          this.particlePool.emit(
            actorSeat.basePos.clone().setY(1.35),
            0x67e8f9,
            18,
            3.2,
            0.75,
            1.2,
          );
        }
        if (actorSeat && targetSeat && actorSeat !== targetSeat) {
          this.triggerMartialStrike(
            actorSeat,
            targetSeat,
            spec.color,
            'ranged',
            1.0,
            spec.stampText ?? 'KHÔNG!',
          );
        }
        if (spec.preset === 'nopeBrawl') {
          const brawlGroup = new THREE.Group();
          brawlGroup.position.set(0, 0.85, 0);
          const cloudMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.75 });
          for (let i = 0; i < 6; i += 1) {
            const puff = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 10), cloudMat);
            const a = (i / 6) * Math.PI * 2;
            puff.position.set(Math.cos(a) * 0.42, (i % 2) * 0.22, Math.sin(a) * 0.42);
            brawlGroup.add(puff);
          }
          this.fxGroup.add(brawlGroup);
          this.propAnims.push({
            obj: brawlGroup,
            elapsed: 0,
            duration: 1.05,
            onUpdate: (t) => {
              brawlGroup.rotation.y = t * Math.PI * 6;
              brawlGroup.scale.setScalar(0.8 + Math.sin(t * Math.PI) * 0.7);
            },
          });
          this.particlePool.emit(center, 0xfbbf24, 24, 4.5, 0.75, 2.5);
        }
        this.spawnShockRing(center.clone().setY(0.25), spec.color, 4.3, 0.55);
        this.particlePool.emit(center, 0xf87171, 20, 4.2, 0.65, 3.0);
        this.spawnBanner(spec.label, new THREE.Vector3(0, 2.1, 0), '#fde047');
        this.flashSceneLight(0xeab308, 3.5, center);
        break;
      }
      case 'attack': {
        const turns = event.kind === 'attackApplied' ? event.turnsCount : 2;
        const mult = Math.min(2.2, 0.9 + turns * 0.35);
        const stamp = spec.stampText ?? `+${turns} LƯỢT!`;
        if (actorSeat && targetSeat && targetSeat !== actorSeat) {
          this.triggerMartialStrike(actorSeat, targetSeat, spec.color, 'melee', mult, stamp);
          this.spawnBanner(spec.label, targetPos.clone().setY(2.2), '#fb923c');
        } else {
          if (actorSeat) {
            actorSeat.dizzySpin = 0.95;
            actorSeat.hitFlashTimer = 0.45;
          }
          this.spawnShockRing(actorPos.clone().setY(0.25), spec.color, 2.8 * mult, 0.55);
          this.particlePool.emit(actorPos, spec.color, Math.round(16 * mult), 4.0, 0.65, 3.5);
          this.spawnBanner(spec.label, actorPos.clone().setY(2.15), '#fb923c');
          this.spawnRedSeal(stamp, actorPos.clone().setY(2.65));
        }
        break;
      }
      case 'selfPunch': {
        // Thất Thương Quyền: self-strike 3 times + "+3 LƯỢT!"
        if (actorSeat) {
          actorSeat.hopTimer = 0.9;
          actorSeat.hopAmp = 0.48;
          actorSeat.dizzySpin = 0.95;
          actorSeat.hitFlashTimer = 0.55;
        }
        for (let i = 0; i < 3; i += 1) {
          this.spawnShockRing(actorPos.clone().setY(0.22 + i * 0.15), 0xfb7185, 2.6 + i * 0.6, 0.5 + i * 0.12);
        }
        this.particlePool.emit(actorPos, 0xf43f5e, 26, 4.2, 0.85, 3.2);
        this.spawnBanner(spec.label, actorPos.clone().setY(2.15), '#fb7185');
        this.spawnRedSeal(spec.stampText ?? '+3 LƯỢT!', actorPos.clone().setY(2.68));
        break;
      }
      case 'ghostClaw': {
        // U Minh Quỷ Trảo: giant skeletal ghost claw rises from under target seat
        const turns = event.kind === 'attackApplied' ? event.turnsCount : 3;
        const stamp = `+${turns} LƯỢT!`;
        const hitPos = targetSeat ? targetPos : center;
        const clawGroup = new THREE.Group();
        const boneMat = new THREE.MeshStandardMaterial({
          color: 0x4ade80,
          emissive: 0x15803d,
          emissiveIntensity: 0.5,
          roughness: 0.3,
        });
        for (let f = -1.5; f <= 1.5; f += 1) {
          const finger = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.88, 5), boneMat);
          finger.position.set(f * 0.18, 0.44, 0.12);
          finger.rotation.x = -0.35;
          clawGroup.add(finger);
        }
        clawGroup.position.copy(hitPos).setY(0.05);
        this.fxGroup.add(clawGroup);
        this.propAnims.push({
          obj: clawGroup,
          elapsed: 0,
          duration: 1.05,
          onUpdate: (t) => {
            clawGroup.position.y = Math.sin(t * Math.PI) * 1.15;
            clawGroup.scale.setScalar(0.8 + Math.sin(t * Math.PI) * 0.5);
          },
        });
        if (actorSeat && targetSeat && actorSeat !== targetSeat) {
          this.triggerMartialStrike(actorSeat, targetSeat, 0x4ade80, 'ranged', 1.6, stamp);
        } else {
          this.spawnRedSeal(stamp, hitPos.clone().setY(2.4));
        }
        this.spawnBanner(spec.label, hitPos.clone().setY(2.1), '#4ade80');
        break;
      }
      case 'graveCrack': {
        // Đoạt Bảo Cổ Mộ: stone tombstones crack open around the stage & ghosts toss cards into cauldron
        const stoneMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 });
        const tombGroup = new THREE.Group();
        for (let i = 0; i < 4; i += 1) {
          const a = (i / 4) * Math.PI * 2 + 0.4;
          const slab = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.65, 0.12), stoneMat);
          slab.position.set(Math.cos(a) * 2.55, 0.32, Math.sin(a) * 2.55);
          slab.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.22;
          tombGroup.add(slab);
        }
        this.fxGroup.add(tombGroup);
        this.propAnims.push({
          obj: tombGroup,
          elapsed: 0,
          duration: 1.15,
          onUpdate: (t) => {
            tombGroup.position.y = Math.sin(t * Math.PI) * 0.28;
          },
        });
        this.seatByPlayerId.forEach((s) => {
          this.spawnFlyingCard(this.cardBackTex, s.basePos.clone().setY(1.1), deckPos, 1.6, 0.62, 0.25);
        });
        this.spawnShockRing(deckPos.clone().setY(0.2), 0x94a3b8, 4.2, 0.75);
        this.spawnBanner(spec.label, deckPos.clone().setY(2.2), '#cbd5e1');
        break;
      }
      case 'cicadaShell': {
        // Kim Thiền Thoát Xác: golden cicada shell forms around actor
        if (actorSeat) {
          actorSeat.hopTimer = 0.75;
          actorSeat.hopAmp = 0.5;
          actorSeat.cicadaProp.visible = true;
        }
        this.spawnShockRing(actorPos.clone().setY(0.22), 0xfacc15, 3.6, 0.7);
        this.particlePool.emit(actorPos, 0xfde047, 26, 3.8, 0.9, -1.2);
        this.spawnBanner(spec.label, actorPos.clone().setY(2.2), '#fde047');
        if (spec.stampText) {
          this.spawnRedSeal(spec.stampText, actorPos.clone().setY(2.68));
        }
        break;
      }
      case 'cloneMirror': {
        // Bắc Minh Phục Chế: water mirror reflects top discard card
        const mirror = new THREE.Mesh(
          new THREE.CircleGeometry(0.95, 24),
          new THREE.MeshBasicMaterial({
            color: 0x06b6d4,
            transparent: true,
            opacity: 0.65,
            side: THREE.DoubleSide,
          }),
        );
        mirror.position.copy(actorPos).setY(1.15);
        this.fxGroup.add(mirror);
        this.propAnims.push({
          obj: mirror,
          elapsed: 0,
          duration: 0.95,
          onUpdate: (t) => {
            mirror.rotation.y = t * Math.PI * 3;
            mirror.scale.setScalar(0.7 + Math.sin(t * Math.PI) * 0.6);
          },
        });
        this.spawnShockRing(actorPos.clone().setY(0.22), 0x06b6d4, 3.6, 0.68);
        this.particlePool.emit(actorPos, 0x67e8f9, 22, 3.8, 0.8, 1.5);
        this.spawnBanner(spec.label, actorPos.clone().setY(2.2), '#22d3ee');
        break;
      }
      case 'lotusSword':
      case 'azureDragon':
      case 'crimsonPhoenix':
      case 'whiteTiger':
      case 'blackTortoise':
      case 'formless': {
        // 5 Sacred Beasts / Lotus Sword Qi + Formless Feral
        if (actorSeat && targetSeat && actorSeat !== targetSeat) {
          this.triggerMartialStrike(
            actorSeat,
            targetSeat,
            spec.color,
            'melee',
            1.1,
            spec.stampText,
          );
        } else if (actorSeat) {
          actorSeat.hopTimer = 0.55;
          actorSeat.hopAmp = 0.42;
        }
        const totem = new THREE.Group();
        const totemMat = new THREE.MeshBasicMaterial({
          color: spec.color,
          wireframe: spec.preset === 'formless',
          transparent: true,
          opacity: 0.88,
        });
        for (let i = 0; i < 5; i += 1) {
          const a = (i / 5) * Math.PI * 2;
          const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), totemMat);
          shard.position.set(Math.cos(a) * 0.78, 0.4, Math.sin(a) * 0.78);
          totem.add(shard);
        }
        totem.position.copy(actorPos);
        this.fxGroup.add(totem);
        this.propAnims.push({
          obj: totem,
          elapsed: 0,
          duration: 0.9,
          onUpdate: (t) => {
            totem.rotation.y = t * Math.PI * 3;
            totem.position.y = 0.8 + t * 0.75;
          },
        });
        this.spawnShockRing(actorPos.clone().setY(0.22), spec.color, 3.2, 0.6);
        this.particlePool.emit(actorPos, spec.color, 20, 3.6, 0.75, 2.0);
        this.spawnBanner(spec.label, new THREE.Vector3(0, 2.15, 0), '#fde047');
        break;
      }
      case 'fuse': {
        const spark = new THREE.Mesh(
          new THREE.SphereGeometry(0.18, 12, 10),
          new THREE.MeshBasicMaterial({ color: 0xf97316 }),
        );
        this.fxGroup.add(spark);
        this.propAnims.push({
          obj: spark,
          elapsed: 0,
          duration: 1.35,
          onUpdate: (t) => {
            const ang = t * Math.PI * 3.5;
            spark.position.set(Math.cos(ang) * 4.15, 0.34, Math.sin(ang) * 4.15);
            if (Math.random() < 0.65) {
              this.particlePool.emit(spark.position, 0xfef08a, 2, 1.8, 0.4, 3.0, 0.6);
            }
          },
        });
        this.spawnBanner(spec.label, new THREE.Vector3(0, 2.15, 0), '#fb923c');
        if (spec.stampText) {
          this.spawnRedSeal(spec.stampText, deckPos.clone().setY(2.55));
        }
        break;
      }
      case 'hotPotato': {
        const potato = new THREE.Mesh(
          new THREE.SphereGeometry(0.26, 12, 10),
          new THREE.MeshStandardMaterial({ color: 0xd97706, emissive: 0xef4444, emissiveIntensity: 0.45 }),
        );
        potato.scale.set(1.25, 0.9, 1.0);
        this.fxGroup.add(potato);
        this.propAnims.push({
          obj: potato,
          elapsed: 0,
          duration: 1.15,
          onUpdate: (t) => {
            potato.position.lerpVectors(actorPos, targetPos, t);
            potato.position.y += Math.sin(t * Math.PI) * 2.1;
            potato.rotation.z = t * Math.PI * 4;
            if (Math.random() < 0.5) {
              this.particlePool.emit(potato.position, 0x94a3b8, 2, 1.4, 0.45, -1.2);
            }
          },
        });
        this.particlePool.emit(targetPos.clone().setY(1.35), 0x38bdf8, 12, 2.4, 0.7, 3.5);
        this.spawnBanner(spec.label, targetPos.clone().setY(2.2), '#f87171');
        break;
      }
      case 'fateSwap': {
        const m1 = new THREE.Mesh(
          this.planeCardGeo,
          new THREE.MeshStandardMaterial({ map: this.cardBackTex, side: THREE.DoubleSide }),
        );
        const m2 = m1.clone();
        this.fxGroup.add(m1, m2);
        this.propAnims.push({
          obj: m1,
          elapsed: 0,
          duration: 1.05,
          onUpdate: (t) => {
            const ang = t * Math.PI * 2;
            m1.position.set(Math.cos(ang) * 1.4, 1.35, Math.sin(ang) * 1.4);
            m2.position.set(Math.cos(ang + Math.PI) * 1.4, 1.35, Math.sin(ang + Math.PI) * 1.4);
            m1.rotation.y = ang;
            m2.rotation.y = -ang;
          },
          onDone: () => {
            this.fxGroup.remove(m2);
          },
        });
        this.spawnShockRing(center.clone().setY(0.25), 0xa855f7, 4.0, 0.7);
        this.spawnBanner(spec.label, new THREE.Vector3(0, 2.2, 0), '#d8b4fe');
        break;
      }
      case 'deathBet': {
        this.shakeTimer = this.reducedMotion ? 0 : 0.45;
        this.shakeIntensity = 0.14;
        if (actorSeat) actorSeat.hopTimer = 0.65;
        if (actorSeat && targetSeat && actorSeat !== targetSeat) {
          this.triggerMartialStrike(
            actorSeat,
            targetSeat,
            0xf97316,
            'ranged',
            1.25,
            spec.stampText,
          );
        } else if (targetSeat) {
          targetSeat.recoilZ = -0.35;
        }
        this.spawnShockRing(deckPos.clone().setY(0.22), 0xf97316, 4.5, 0.75);
        this.particlePool.emit(deckPos, 0xfbbf24, 24, 4.2, 0.85, 3.0);
        this.spawnBanner(spec.label, center.clone().setY(2.2), '#fb923c');
        break;
      }
      case 'mirrorReflect': {
        this.reverseSpinBoost = 1.35;
        const shield = new THREE.Mesh(
          new THREE.BoxGeometry(1.5, 1.25, 0.08),
          new THREE.MeshStandardMaterial({
            color: 0x67e8f9,
            transparent: true,
            opacity: 0.68,
            metalness: 0.85,
            roughness: 0.1,
          }),
        );
        shield.position.set(0, 1.1, 0);
        this.fxGroup.add(shield);
        this.propAnims.push({
          obj: shield,
          elapsed: 0,
          duration: 0.95,
          onUpdate: (t) => {
            shield.rotation.y = t * Math.PI * 1.5;
            shield.scale.setScalar(Math.sin(t * Math.PI) * 1.15);
          },
        });
        this.spawnShockRing(center.clone().setY(0.25), 0x22d3ee, 4.8, 0.72);
        this.particlePool.emit(center, 0x67e8f9, 24, 4.5, 0.75, 1.2);
        this.spawnBanner(spec.label, new THREE.Vector3(0, 2.15, 0), '#22d3ee');
        if (spec.stampText) {
          this.spawnRedSeal(spec.stampText, new THREE.Vector3(0, 2.68, 0));
        }
        break;
      }
      case 'hourglass': {
        const hg = new THREE.Group();
        const hgMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.6, roughness: 0.25 });
        const topCone = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.68, 12), hgMat);
        topCone.rotation.x = Math.PI;
        topCone.position.y = 0.34;
        const botCone = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.68, 12), hgMat);
        botCone.position.y = -0.34;
        hg.add(topCone, botCone);
        hg.position.set(0, 1.65, 0);
        this.fxGroup.add(hg);
        this.propAnims.push({
          obj: hg,
          elapsed: 0,
          duration: 1.45,
          onUpdate: (t) => {
            hg.position.y = 2.6 - Math.min(1, t * 2.5) * 1.15;
            hg.rotation.y = t * Math.PI * 2;
            if (Math.random() < 0.5) {
              this.particlePool.emit(new THREE.Vector3(0, 1.3, 0), 0xfde047, 2, 1.2, 0.55, 3.0, 0.3);
            }
          },
        });
        this.spawnBanner(spec.label, new THREE.Vector3(0, 2.35, 0), '#fde047');
        break;
      }
      case 'lastStand': {
        if (actorSeat) {
          actorSeat.hopTimer = 0.95;
          actorSeat.hopAmp = 0.72;
          actorSeat.dizzySpin = 0.95;
        }
        this.spawnShockRing(actorPos.clone().setY(0.22), 0xfde047, 4.0, 0.7);
        this.particlePool.emit(actorPos, 0xfde047, 28, 4.0, 0.95, -1.8);
        this.spawnBanner(spec.label, actorPos.clone().setY(2.25), '#fde047');
        if (spec.stampText) {
          this.spawnRedSeal(spec.stampText, actorPos.clone().setY(2.72));
        }
        this.flashSceneLight(0xfacc15, 4.2, actorPos);
        break;
      }
      case 'doubleKitten': {
        this.cauldronLidPopTimer = 1.1;
        const titan = new THREE.Group();
        const tMat = new THREE.MeshStandardMaterial({ color: 0x581c87, emissive: 0x3b0764, roughness: 0.35 });
        for (const s of [-0.32, 0.32]) {
          const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), tMat);
          head.position.set(s, 0.45, 0);
          titan.add(head);
        }
        titan.position.copy(deckPos);
        this.fxGroup.add(titan);
        this.propAnims.push({
          obj: titan,
          elapsed: 0,
          duration: 1.25,
          onUpdate: (t) => {
            titan.position.y = 0.25 + Math.sin(t * Math.PI) * 1.45;
            titan.rotation.y = t * Math.PI * 2;
          },
        });
        this.spawnShockRing(deckPos.clone().setY(0.22), 0x9333ea, 4.6, 0.8);
        this.particlePool.emit(deckPos, 0x581c87, 28, 4.4, 0.9, 2.8);
        this.spawnBanner(spec.label, deckPos.clone().setY(2.2), '#e879f9');
        if (spec.stampText) {
          this.spawnRedSeal(spec.stampText, deckPos.clone().setY(2.7));
        }
        break;
      }
      case 'dudBomb': {
        const dud = new THREE.Mesh(
          new THREE.SphereGeometry(0.28, 12, 10),
          new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 }),
        );
        dud.position.copy(deckPos).setY(0.95);
        this.fxGroup.add(dud);
        this.propAnims.push({
          obj: dud,
          elapsed: 0,
          duration: 1.0,
          onUpdate: (t) => {
            const s = t < 0.5 ? 1 + t * 2.2 : Math.max(0.1, (1 - t) * 4);
            dud.scale.setScalar(s);
          },
          onDone: () => {
            this.particlePool.emit(deckPos.clone().setY(1.0), 0x34d399, 14, 3.8, 0.9, 3.5);
            this.particlePool.emit(deckPos.clone().setY(1.0), 0xfbbf24, 14, 3.8, 0.9, 3.5);
          },
        });
        this.spawnBanner(spec.label, deckPos.clone().setY(2.15), '#34d399');
        break;
      }
      case 'steal': {
        if (actorSeat && targetSeat && actorSeat !== targetSeat) {
          this.triggerMartialStrike(
            actorSeat,
            targetSeat,
            0xfbbf24,
            'melee',
            1.0,
            spec.stampText ?? 'ĐOẠT BÀI!',
          );
        } else {
          if (actorSeat) {
            actorSeat.lungeTimer = 0.45;
            actorSeat.hopTimer = 0.5;
          }
          if (targetSeat) targetSeat.recoilZ = -0.35;
        }
        const cardTex =
          event.kind === 'cardStolen' && event.cardType
            ? createGameCardTexture(event.cardType)
            : this.cardBackTex;
        this.spawnFlyingCard(cardTex, targetPos, actorPos, 1.85, 0.72, 0.15, Math.PI * 2);
        this.spawnShockRing(targetPos.clone().setY(0.25), 0xfbbf24, 2.4, 0.55);
        this.particlePool.emit(targetPos, 0xfbbf24, 18, 3.0, 0.65, 3.2);
        this.spawnBanner(spec.label, actorPos.clone().setY(2.2), '#fde047');
        break;
      }
      case 'shuffle': {
        this.cauldronLidPopTimer = 0.8;
        for (let i = 0; i < 6; i += 1) {
          const ang = (i / 6) * Math.PI * 2;
          const end = new THREE.Vector3(deckPos.x + Math.cos(ang) * 0.9, 0.9, deckPos.z + Math.sin(ang) * 0.9);
          this.spawnFlyingCard(this.cardBackTex, deckPos, end, 1.3, 0.45, ang, Math.PI * 2);
        }
        this.spawnShockRing(deckPos.clone().setY(0.2), 0xfbbf24, 3.5, 0.65);
        this.particlePool.emit(deckPos, 0xfbbf24, 22, 3.6, 0.8, 3.0);
        this.spawnBanner(spec.label, deckPos.clone().setY(2.15), '#fcd34d');
        break;
      }
      case 'future': {
        for (let i = -1; i <= 1; i += 1) {
          const cm = new THREE.Mesh(
            this.planeCardGeo,
            new THREE.MeshStandardMaterial({ map: this.cardBackTex, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
          );
          cm.scale.setScalar(0.62);
          cm.position.set(deckPos.x + i * 0.5, 1.45, deckPos.z);
          this.fxGroup.add(cm);
          this.propAnims.push({
            obj: cm,
            elapsed: 0,
            duration: 1.0,
            onUpdate: (t) => {
              cm.position.y = 1.4 + Math.sin(t * Math.PI) * 0.42;
              cm.rotation.y = 0.45 * Math.sin(t * Math.PI) + i * 0.25;
            },
          });
        }
        this.spawnShockRing(deckPos.clone().setY(0.2), 0xa855f7, 3.2, 0.72);
        this.particlePool.emit(deckPos, 0xd8b4fe, 18, 2.8, 0.85, -0.8);
        this.spawnBanner(spec.label, deckPos.clone().setY(2.25), '#d8b4fe');
        break;
      }
      case 'skip': {
        if (actorSeat) {
          actorSeat.hopTimer = 0.65;
          actorSeat.hopAmp = 0.5;
          actorSeat.dizzySpin = 0.45;
        }
        this.spawnShockRing(actorPos.clone().setY(0.22), 0x60a5fa, 2.7, 0.55);
        this.particlePool.emit(actorPos, 0xdc2626, 16, 3.2, 0.65, 2.5);
        this.spawnBanner(spec.label, actorPos.clone().setY(2.1), '#60a5fa');
        if (spec.stampText) {
          this.spawnRedSeal(spec.stampText, actorPos.clone().setY(2.6));
        }
        break;
      }
      case 'revive': {
        if (actorSeat) {
          actorSeat.hopTimer = 1.0;
          actorSeat.hopAmp = 0.52;
        }
        this.spawnShockRing(actorPos.clone().setY(0.22), 0x4ade80, 4.2, 0.95);
        this.particlePool.emit(actorPos, 0x4ade80, 30, 4.5, 1.1, -1.5);
        this.spawnBanner(spec.label, actorPos.clone().setY(2.3), '#4ade80');
        if (spec.stampText) {
          this.spawnRedSeal(spec.stampText, actorPos.clone().setY(2.75));
        }
        this.flashSceneLight(0x4ade80, 4.5, actorPos);
        break;
      }
      case 'vortex': {
        const dest = targetSeat ? targetPos : deckPos;
        if (actorSeat && targetSeat && actorSeat !== targetSeat) {
          this.triggerMartialStrike(
            actorSeat,
            targetSeat,
            0x14b8a6,
            'ranged',
            0.9,
            spec.stampText,
          );
        }
        this.seatByPlayerId.forEach((s) => {
          this.spawnFlyingCard(this.cardBackTex, s.basePos.clone().setY(0.9), dest, 1.5, 0.58, 0.3);
        });
        this.spawnShockRing(dest.clone().setY(0.2), 0x14b8a6, 3.4, 0.7);
        this.spawnBanner(spec.label, dest.clone().setY(2.2), '#2dd4bf');
        break;
      }
      case 'tower': {
        if (actorSeat) actorSeat.hopTimer = 0.65;
        this.spawnShockRing(actorPos.clone().setY(0.25), 0xfacc15, 3.4, 0.75);
        this.particlePool.emit(actorPos.clone().setY(1.3), 0xfef08a, 24, 3.2, 0.9, 2.2);
        this.spawnBanner(spec.label, actorPos.clone().setY(2.25), '#fde047');
        if (spec.stampText) {
          this.spawnRedSeal(spec.stampText, actorPos.clone().setY(2.72));
        }
        break;
      }
      case 'mark': {
        const eyePos = targetSeat ? targetPos : actorPos;
        if (actorSeat && targetSeat && actorSeat !== targetSeat) {
          this.triggerMartialStrike(
            actorSeat,
            targetSeat,
            0x38bdf8,
            'ranged',
            0.9,
            spec.stampText ?? 'TRUY TUNG!',
          );
        }
        this.spawnShockRing(eyePos.clone().setY(0.25), 0x38bdf8, 2.6, 0.65);
        this.particlePool.emit(eyePos.clone().setY(1.3), 0x38bdf8, 16, 2.6, 0.75, 1.5);
        this.spawnBanner(spec.label, eyePos.clone().setY(2.15), '#38bdf8');
        break;
      }
      case 'curse': {
        const curPos = targetSeat ? targetPos : actorPos;
        if (actorSeat && targetSeat && actorSeat !== targetSeat) {
          this.triggerMartialStrike(
            actorSeat,
            targetSeat,
            0xd97706,
            'melee',
            1.1,
            spec.stampText ?? 'BẾ NHÃN!',
          );
        } else if (targetSeat) {
          targetSeat.dizzySpin = 0.85;
        }
        this.particlePool.emit(curPos.clone().setY(1.3), 0xd97706, 20, 3.0, 0.9, 2.5);
        this.spawnBanner(spec.label, curPos.clone().setY(2.2), '#fbbf24');
        break;
      }
      case 'bury': {
        this.particlePool.emit(deckPos, 0xf472b6, 18, 3.0, 0.7, 3.0);
        this.spawnShockRing(deckPos.clone().setY(0.2), 0xfbbf24, 2.8, 0.6);
        this.spawnBanner(spec.label, deckPos.clone().setY(2.1), '#fcd34d');
        if (spec.stampText) {
          this.spawnRedSeal(spec.stampText, deckPos.clone().setY(2.58));
        }
        break;
      }
      case 'victory': {
        this.spawnShockRing(actorPos.clone().setY(0.22), 0xfacc15, 4.8, 0.95);
        this.particlePool.emit(actorPos.clone().setY(1.8), 0xfbbf24, 24, 4.4, 1.3, 3.2);
        this.particlePool.emit(actorPos.clone().setY(1.8), 0x34d399, 20, 4.4, 1.3, 3.2);
        this.spawnBanner(spec.label, new THREE.Vector3(0, 2.35, 0), '#fde047');
        if (spec.stampText) {
          this.spawnRedSeal(spec.stampText, actorPos.clone().setY(2.8));
        }
        break;
      }
      case 'draw':
      case 'default': {
        if (actorSeat && targetSeat && targetSeat !== actorSeat) {
          this.triggerMartialStrike(
            actorSeat,
            targetSeat,
            spec.color,
            'melee',
            0.9,
            spec.stampText,
          );
        } else if (actorSeat) {
          actorSeat.hopTimer = 0.35;
        }
        this.spawnShockRing(center.clone().setY(0.22), spec.color, 2.4, 0.5);
        this.particlePool.emit(center, spec.color, 12, 2.8, 0.6, 2.5);
        this.spawnBanner(spec.label, new THREE.Vector3(0, 2.0, 0), '#fde047');
        break;
      }
    }
  }

  private spawnDiscardFlyArc(
    cardType: Parameters<typeof createGameCardTexture>[0],
    actorId: string,
  ): void {
    const seat = this.seatByPlayerId.get(actorId);
    const { kind, intensity } = getCardPlayIntensity(cardType);
    if (seat && !this.reducedMotion) {
      triggerCatCardMotion(seat.cardMotion, kind, intensity);
    }

    const startPos = new THREE.Vector3();
    if (seat) {
      seat.cardMotion.paw.getWorldPosition(startPos);
      startPos.y = Math.max(startPos.y, 0.72);
    } else if (actorId === this.latestInput?.myId) {
      startPos.set(0, 1.15, 3.85);
    } else {
      startPos.set(0, 1.1, -3);
    }

    const count = this.latestInput?.game.discard.length ?? 1;
    const discardEnd = new THREE.Vector3(
      this.discardGroup.position.x,
      this.discardGroup.position.y + 0.09 + Math.min(8, count) * 0.026,
      this.discardGroup.position.z,
    );
    const pawSide = seat?.cardMotion.pawSide ?? 1;
    const slamRingColor = kind === 'slam' ? 0xfbbf24 : 0xfde68a;
    this.spawnFlyingCard(
      createGameCardTexture(cardType),
      startPos,
      discardEnd,
      kind === 'slam' ? 1.95 : 1.7,
      0.44,
      hashTilt(count),
      pawSide * 0.65,
      this.reducedMotion ? 0 : 0.13,
      seat?.cardMotion.paw,
      () => {
        this.spawnShockRing(
          discardEnd.clone().setY(this.discardGroup.position.y + 0.06),
          slamRingColor,
          kind === 'slam' ? 1.55 : 1.15,
          0.3,
        );
      },
    );
  }

  private spawnDrawArc(actorId: string): void {
    const seat = this.seatByPlayerId.get(actorId);
    const end =
      actorId === this.latestInput?.myId
        ? new THREE.Vector3(0, 1.15, 3.9)
        : (seat?.basePos.clone().setY(1.0) ?? new THREE.Vector3(0, 1.0, -3));
    if (seat) {
      seat.hopTimer = 0.35;
      seat.hopAmp = 0.18;
      if (!this.reducedMotion) {
        triggerCatCardMotion(seat.cardMotion, 'draw', 1);
      }
    }
    this.spawnFlyingCard(
      this.cardBackTex,
      this.drawGroup.position.clone().setY(this.drawGroup.position.y + 0.36),
      end,
      1.5,
      0.42,
      0.1,
      0,
      this.reducedMotion ? 0 : 0.1,
    );
  }

  private spawnFlyingCard(
    tex: THREE.Texture,
    start: THREE.Vector3,
    end: THREE.Vector3,
    peakY: number,
    duration: number,
    endRotZ: number,
    spinY = 0,
    delay = 0,
    startAnchor?: THREE.Object3D,
    onLand?: () => void,
  ): void {
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      side: THREE.DoubleSide,
      roughness: 0.4,
    });
    const mesh = new THREE.Mesh(this.planeCardGeo, mat);
    mesh.position.copy(start);
    mesh.rotation.x = -Math.PI / 2;
    mesh.visible = delay <= 0;
    this.fxGroup.add(mesh);
    this.flyingCards.push({
      mesh,
      start: start.clone(),
      end: end.clone(),
      peakY,
      elapsed: 0,
      duration,
      startRotZ: 0,
      endRotZ,
      spinY,
      ...(delay > 0 ? { delay } : {}),
      ...(startAnchor ? { startAnchor } : {}),
      ...(onLand ? { onLand } : {}),
    });
  }

  private spawnShockRing(pos: THREE.Vector3, color: number, maxScale: number, duration: number): void {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.position.copy(pos);
    mesh.rotation.x = -Math.PI / 2;
    this.fxGroup.add(mesh);
    this.shockRings.push({ mesh, mat, elapsed: 0, duration, maxScale });
  }

  private spawnBanner(text: string, pos: THREE.Vector3, color: string): void {
    const sprite = createCalligraphyBannerSprite(text, color);
    sprite.position.copy(pos);
    this.fxGroup.add(sprite);
    this.floatingBanners.push({
      sprite,
      mat: sprite.material as THREE.SpriteMaterial,
      startY: pos.y,
      elapsed: 0,
      duration: 1.25,
    });
  }

  private spawnRedSeal(stampText: string, pos: THREE.Vector3): void {
    const sprite = createRedSealSprite(stampText);
    sprite.position.copy(pos);
    this.fxGroup.add(sprite);
    this.floatingBanners.push({
      sprite,
      mat: sprite.material as THREE.SpriteMaterial,
      startY: pos.y,
      elapsed: 0,
      duration: 1.15,
    });
  }

  private flashSceneLight(color: number, intensity: number, pos: THREE.Vector3): void {
    this.fxLight.color.setHex(color);
    this.fxLight.intensity = intensity;
    this.fxLight.position.copy(pos);
  }

  public setExternalVfxActive(active: boolean): void {
    this.externalVfxActive = active;
  }

  private loop = (ts: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    if (typeof document !== 'undefined' && document.hidden) {
      this.lastTs = ts;
      this.lastRenderTs = ts;
      return;
    }
    if (this.externalVfxActive && this.lastRenderTs > 0 && ts - this.lastRenderTs < 66) {
      return;
    }
    if (this.isMobile && this.qualityTier === 'low' && this.lastRenderTs > 0 && ts - this.lastRenderTs < 32) {
      return;
    }
    this.lastRenderTs = ts;
    const rawDt = Math.min((ts - this.lastTs) / 1000, 0.05);
    this.lastTs = ts;

    if (this.callbacks.onPerfSample && !this.externalVfxActive) {
      this.perfSampleAccumSec += rawDt;
      this.perfSampleFrames += 1;
      if (this.perfSampleAccumSec >= 1.0) {
        this.callbacks.onPerfSample({
          fps: Math.round(this.perfSampleFrames / this.perfSampleAccumSec),
          tier: this.qualityTier,
          drawCalls: this.renderer.info.render.calls,
        });
        this.perfSampleAccumSec = 0;
        this.perfSampleFrames = 0;
      }
    } else {
      this.perfSampleAccumSec = 0;
      this.perfSampleFrames = 0;
    }

    if (this.qualityMode === 'auto' && this.elapsed >= 2.0 && !this.externalVfxActive) {
      this.fpsAccumSec += rawDt;
      this.fpsFrames += 1;
      if (this.fpsAccumSec >= 1.2) {
        const windowSec = this.fpsAccumSec;
        const avgFps = this.fpsFrames / windowSec;
        this.fpsAccumSec = 0;
        this.fpsFrames = 0;
        if (avgFps < 34) {
          this.highFpsStreakSec = 0;
          this.applyQuality('low');
        } else if (avgFps < 45 && this.qualityTier === 'high') {
          this.highFpsStreakSec = 0;
          const currentDpr = this.renderer.getPixelRatio();
          if (currentDpr > 1.26) {
            this.highDprCap = 1.25;
            this.renderer.setPixelRatio(this.highDprCap);
            this.composer?.setPixelRatio(this.highDprCap);
          } else {
            this.applyQuality('medium');
          }
        } else if (avgFps < 40 && this.qualityTier === 'medium') {
          this.highFpsStreakSec = 0;
          this.applyQuality('low');
        } else if (avgFps >= 57 && this.qualityTier !== 'high' && !this.isMobile) {
          this.highFpsStreakSec += windowSec;
          if (this.highFpsStreakSec >= 6.0 && this.elapsed - this.lastUpgradeAtSec >= 60) {
            this.highFpsStreakSec = 0;
            this.lastUpgradeAtSec = this.elapsed;
            this.applyQuality(this.qualityTier === 'low' ? 'medium' : 'high');
          }
        } else if (avgFps < 55) {
          this.highFpsStreakSec = 0;
        }
      }
    } else {
      this.fpsAccumSec = 0;
      this.fpsFrames = 0;
    }

    // Phase C 0.1s Hit-Stop freeze at impact
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - rawDt);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    const dt = !this.reducedMotion && this.slowMoTimer > 0 ? rawDt * 0.36 : rawDt;
    if (this.slowMoTimer > 0) this.slowMoTimer = Math.max(0, this.slowMoTimer - rawDt);

    this.elapsed += rawDt;

    this.queue.tick(rawDt, (item) => this.executeQueuedAnimation(item));
    this.notifyQueueStatus();

    const dir = this.latestInput?.game.direction ?? 1;

    // Advance active 3D Environmental Impact envelope
    let envStrength = 0;
    let envProfile: EnvImpactProfile | null = null;
    let envOrigin: THREE.Vector3 | undefined;
    if (this.envImpact) {
      this.envImpact.elapsed += rawDt;
      const t = this.envImpact.elapsed / Math.max(0.01, this.envImpact.duration);
      if (t >= 1) {
        this.envImpact = null;
      } else {
        envProfile = this.envImpact.profile;
        envOrigin = this.envImpact.origin;
        const attackEnd = 0.14;
        const releaseStart = 0.55;
        envStrength =
          t < attackEnd
            ? t / attackEnd
            : t > releaseStart
              ? Math.max(0, 1 - (t - releaseStart) / (1 - releaseStart))
              : 1;
        if (envProfile.kind === 'thunder' && t < 0.42 && !this.reducedMotion) {
          envStrength *= Math.floor(t * 28) % 2 === 0 ? 1.15 : 0.45;
        }
      }
    }

    const persistentEnv = getEnvironmentTheme(this.activeEnvironmentType);

    // Periodic ambient 3D effects when a Trận Pháp (Environment) is active
    if (persistentEnv && !this.reducedMotion) {
      if (persistentEnv.type === 'envTripleDraw') {
        this.ambientEnvBoltTimer -= rawDt;
        if (this.ambientEnvBoltTimer <= 0) {
          this.ambientEnvBoltTimer = 1.4 + Math.random() * 1.9;
          const angle = Math.random() * Math.PI * 2;
          const dist = 3.1 + Math.random() * 1.6;
          const strikePt = new THREE.Vector3(
            Math.cos(angle) * dist,
            0.2,
            Math.sin(angle) * dist,
          );
          const bolt = createSkyLightningBolts(strikePt, persistentEnv.accentHex, 2);
          this.fxGroup.add(bolt.obj);
          this.propAnims.push({
            obj: bolt.obj,
            elapsed: 0,
            duration: bolt.duration,
            onUpdate: bolt.onUpdate,
            onDone: bolt.onDone,
          });
          this.keyLight.intensity = 3.2;
        }
      }

      if (!this.activeEnvWorld) {
        this.ambientEnvParticleTimer -= rawDt;
        if (this.ambientEnvParticleTimer <= 0) {
          const isRisingEmber =
            persistentEnv.type === 'envDiscardTax' ||
            persistentEnv.type === 'envEndlessDungeon';
          this.ambientEnvParticleTimer =
            persistentEnv.type === 'envFrozenSanctum' || isRisingEmber ? 0.18 : 0.28;
          const a = Math.random() * Math.PI * 2;
          const r = 1.8 + Math.random() * 3.4;
          const px = Math.cos(a) * r;
          const pz = Math.sin(a) * r;
          const py =
            persistentEnv.type === 'envBottomDraw' || isRisingEmber ? 0.25 : 3.4;
          const vy =
            persistentEnv.type === 'envBottomDraw' || isRisingEmber ? 1.5 : -0.9;
          this.particlePool.emit(
            this.tmpVec3.set(px, py, pz),
            persistentEnv.accentHex,
            2,
            Math.abs(vy),
            1.35,
            isRisingEmber ? -0.4 : 0.15,
          );
        }
      }
    }

    // Apply atmospheric & structural transformations across sky, fog, lights, table rim, pavilion & lanterns
    if (envProfile && envStrength > 0.005) {
      this.tmpColorA.setHex(envProfile.skyColor);
      if (this.scene.background instanceof THREE.Color) {
        this.scene.background
          .copy(this.themeBgColor)
          .lerp(this.tmpColorA, Math.min(1, envProfile.skyMix * envStrength));
      }
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color
          .copy(this.themeBgColor)
          .lerp(this.tmpColorA, Math.min(1, envProfile.skyMix * envStrength));
        this.scene.fog.density =
          this.baseFogDensity *
          THREE.MathUtils.lerp(1, envProfile.fogDensityMult, Math.min(1, envStrength));
      }

      this.tmpColorB.setHex(envProfile.keyTint);
      this.keyLight.color.copy(this.baseKeyColor).lerp(this.tmpColorB, Math.min(1, envStrength));
      this.keyLight.intensity =
        1.85 * THREE.MathUtils.lerp(1, envProfile.keyIntensityScale, Math.min(1, envStrength));

      this.tmpColorB.setHex(envProfile.hemiTint);
      this.hemiLight.color.copy(this.baseHemiSky).lerp(this.tmpColorB, Math.min(1, envStrength));
      this.hemiLight.intensity =
        0.9 * THREE.MathUtils.lerp(1, envProfile.hemiIntensityScale, Math.min(1, envStrength));

      this.tmpColorB.setHex(envProfile.rimColor);
      this.rimLight.color.copy(this.baseRimColor).lerp(this.tmpColorB, Math.min(1, envStrength));
      this.rimLight.intensity =
        THREE.MathUtils.lerp(0.68, envProfile.rimIntensity, Math.min(1, envStrength));

      this.tableRimMat.emissive.setHex(envProfile.rimEmissiveColor);
      this.tableRimMat.emissiveIntensity = envProfile.rimEmissiveIntensity * envStrength;

      const taijiScale = 1 + envProfile.taijiScaleBoost * envStrength;
      this.taijiMesh.scale.setScalar(taijiScale);

      if (!this.reducedMotion && envProfile.pavilionShudder > 0) {
        const s = envProfile.pavilionShudder * envStrength;
        this.pavilionGroup.position.set(
          (Math.random() - 0.5) * s,
          (Math.random() - 0.5) * s * 0.6,
          (Math.random() - 0.5) * s,
        );
      } else {
        this.pavilionGroup.position.set(0, 0, 0);
      }
    } else if (persistentEnv && this.activeEnvWorld && isScenic3DTheme(this.currentTheme)) {
      const cfg = this.activeEnvWorld.config;
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.setHex(cfg.fogHex);
        this.scene.fog.density = cfg.fogDensity;
      }
      this.keyLight.color.copy(this.baseKeyColor);
      this.keyLight.intensity = THREE.MathUtils.lerp(this.keyLight.intensity, 1.15, 0.14);
      this.hemiLight.color.copy(this.baseHemiSky);
      this.hemiLight.intensity = 0.65;
      this.rimLight.color.copy(this.baseRimColor);
      this.rimLight.intensity = 1.95;
      this.tableRimMat.emissive.setHex(cfg.accentHex);
      this.tableRimMat.emissiveIntensity = 0.24 + 0.08 * Math.sin(this.elapsed * 2.2);
      this.taijiMesh.scale.setScalar(1);
      this.pavilionGroup.position.set(0, 0, 0);
    } else if (persistentEnv) {
      const teaGardenEnv = isScenic3DTheme(this.currentTheme);
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.setHex(persistentEnv.fogHex);
        this.scene.fog.density = teaGardenEnv ? this.baseFogDensity : 0.015;
      }
      this.tmpColorB.setHex(persistentEnv.accentHex);
      this.keyLight.color
        .copy(this.baseKeyColor)
        .lerp(this.tmpColorB, teaGardenEnv ? 0.35 : 0.25);
      this.keyLight.intensity = THREE.MathUtils.lerp(
        this.keyLight.intensity,
        teaGardenEnv ? 1.08 : 1.95,
        0.14,
      );
      this.hemiLight.color
        .copy(this.baseHemiSky)
        .lerp(this.tmpColorB, teaGardenEnv ? 0.45 : 0.35);
      this.hemiLight.intensity = teaGardenEnv ? 0.58 : 1.05;
      this.rimLight.color.setHex(persistentEnv.accentHex);
      this.rimLight.intensity = teaGardenEnv ? 2.15 : 1.15;
      this.tableRimMat.emissive.setHex(persistentEnv.accentHex);
      this.tableRimMat.emissiveIntensity = 0.24 + 0.08 * Math.sin(this.elapsed * 2.2);
      this.taijiMesh.scale.setScalar(1);
      this.pavilionGroup.position.set(0, 0, 0);
    } else {
      if (this.scene.background instanceof THREE.Color) {
        this.scene.background.copy(this.themeBgColor);
      }
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.copy(this.themeBgColor);
        this.scene.fog.density = this.baseFogDensity;
      }
      this.keyLight.color.copy(this.baseKeyColor);
      this.keyLight.intensity = isScenic3DTheme(this.currentTheme) ? 0.92 : 1.85;
      this.hemiLight.color.copy(this.baseHemiSky);
      this.hemiLight.intensity = isScenic3DTheme(this.currentTheme) ? 0.52 : 0.9;
      this.rimLight.color.copy(this.baseRimColor);
      this.rimLight.intensity = isScenic3DTheme(this.currentTheme) ? 1.85 : 0.68;
      this.tableRimMat.emissiveIntensity = 0;
      this.taijiMesh.scale.setScalar(1);
      this.pavilionGroup.position.set(0, 0, 0);
    }

    const envTaijiBoost = envProfile
      ? envProfile.taijiSpinBoost * envStrength
      : persistentEnv?.type === 'envShuffleOnDraw'
        ? 1.8
        : 0;
    const spinMult = Math.max(0.15, 1 + this.reverseSpinBoost * 5.0 + envTaijiBoost);
    if (this.reverseSpinBoost > 0) {
      this.reverseSpinBoost = Math.max(0, this.reverseSpinBoost - rawDt * 1.4);
    }
    this.dirRingGroup.rotation.y += rawDt * 0.42 * dir * spinMult;
    this.taijiMesh.rotation.z -= rawDt * 0.35 * dir * spinMult;

    // Falling maple leaves blown, sucked, lifted, frozen, and tinted by card impacts
    if (this.maplePool.mesh.visible && !this.reducedMotion && this.qualityTier !== 'low') {
      this.maplePool.update(
        rawDt,
        this.elapsed,
        dir,
        envProfile?.leaves,
        envOrigin,
        envStrength,
      );
    }

    // Lantern glow & physical pendulum sway (combining Potluck sweep + env impact)
    let sweepActiveIdx = -1;
    if (this.lanternSweepTimer > 0) {
      this.lanternSweepTimer = Math.max(0, this.lanternSweepTimer - rawDt);
      sweepActiveIdx = Math.floor(
        (1 - this.lanternSweepTimer / 1.4) * this.lanternMats.length,
      );
    }
    this.lanternMats.forEach((m, idx) => {
      if (envProfile && envStrength > 0.01) {
        this.tmpColorB.setHex(envProfile.lanternColor);
        m.emissive
          .copy(this.baseLanternColor)
          .lerp(this.tmpColorB, Math.min(1, envStrength));
        const baseInt = idx === sweepActiveIdx ? 1.55 : 0.55;
        m.emissiveIntensity = THREE.MathUtils.lerp(
          baseInt,
          envProfile.lanternEmissive,
          Math.min(1, envStrength),
        );
      } else {
        m.emissive.copy(this.baseLanternColor);
        m.emissiveIntensity = idx === sweepActiveIdx ? 1.55 : 0.55;
      }
    });
    this.lanternGroups.forEach((lg, idx) => {
      if (!this.reducedMotion && envProfile && envStrength > 0.01 && envProfile.lanternSway > 0) {
        const phase = this.elapsed * 11 + idx * 1.15;
        lg.rotation.z = Math.sin(phase) * envProfile.lanternSway * envStrength;
        lg.rotation.x = Math.cos(phase * 0.85) * envProfile.lanternSway * 0.7 * envStrength;
      } else {
        lg.rotation.z *= Math.pow(0.02, rawDt);
        lg.rotation.x *= Math.pow(0.02, rawDt);
      }
    });

    // Bronze cauldron lid pop animation
    if (this.cauldronLidPopTimer > 0) {
      this.cauldronLidPopTimer = Math.max(0, this.cauldronLidPopTimer - rawDt);
      const p = Math.sin((this.cauldronLidPopTimer / 1.1) * Math.PI);
      this.cauldronLidGroup.position.y = 0.32 + Math.max(0, p) * 0.95;
      this.cauldronLidGroup.rotation.z = 0.48 + p * 1.2;
    } else {
      this.cauldronLidGroup.position.y = 0.32;
      this.cauldronLidGroup.rotation.z = 0.48;
    }

    const isDangerTop = Boolean(this.latestInput?.game.topDeckFaceUp);
    this.pitLight.intensity =
      (isDangerTop ? 1.85 : 1.25) + Math.sin(this.elapsed * (isDangerTop ? 8 : 4.5)) * 0.32;
    this.pitLight.color.setHex(isDangerTop ? 0x9333ea : 0xf59e0b);
    if (this.fxLight.intensity > 0) {
      this.fxLight.intensity = Math.max(0, this.fxLight.intensity - rawDt * 4.5);
    }

    // Cauldron embers & continuous black flame when Imploding Kitten is face-up on top!
    if (!this.reducedMotion && this.qualityTier !== 'low') {
      this.emberTimer -= rawDt;
      const interval = isDangerTop ? 0.14 : 0.45;
      if (this.emberTimer <= 0) {
        this.emberTimer = interval;
        this.particlePool.emit(
          this.tmpVec3.copy(this.drawGroup.position).setY(0.24),
          isDangerTop ? 0x581c87 : 0xf97316,
          isDangerTop ? 3 : 1,
          isDangerTop ? 1.65 : 0.9,
          0.9,
          -0.85,
          1.1,
        );
      }
    }

    const canDraw = Boolean(this.latestInput?.canDraw);
    const isLowDeck = (this.latestInput?.game.deckCount ?? 99) <= 5;
    const targetHaloOpacity = canDraw
      ? this.drawHovered
        ? 0.9
        : 0.42 + Math.sin(this.elapsed * 5) * 0.22
      : isLowDeck || isDangerTop
        ? 0.36 + Math.sin(this.elapsed * 6) * 0.22
        : 0;
    this.drawHaloMat.opacity += (targetHaloOpacity - this.drawHaloMat.opacity) * Math.min(1, rawDt * 12);

    const liftTarget = canDraw && this.drawHovered ? 0.14 : 0;
    const baseTopY =
      0.04 + Math.min(this.drawStackLayers.length, Math.ceil((this.latestInput?.game.deckCount ?? 0) / 4)) * 0.028;
    this.drawTopCardMesh.position.y +=
      (baseTopY + liftTarget - this.drawTopCardMesh.position.y) * Math.min(1, rawDt * 12);

    const dragActive = Boolean(this.latestInput?.dragActive);
    const targetDiscardOp = dragActive ? 0.72 + Math.sin(this.elapsed * 9) * 0.22 : 0.16;
    this.discardSlotMat.opacity += (targetDiscardOp - this.discardSlotMat.opacity) * Math.min(1, rawDt * 12);
    this.discardSlotMat.color.setHex(dragActive ? 0x38bdf8 : 0xfacc15);
    const targetRingScale = dragActive ? 1.05 + Math.sin(this.elapsed * 8) * 0.015 : 1;
    this.dirRingGroup.scale.setScalar(
      this.dirRingGroup.scale.x + (targetRingScale - this.dirRingGroup.scale.x) * Math.min(1, rawDt * 10),
    );

    if (this.prevWinnerId && !this.reducedMotion) {
      this.confettiTimer -= rawDt;
      if (this.confettiTimer <= 0) {
        this.confettiTimer = 0.38;
        const winSeat = this.seatByPlayerId.get(this.prevWinnerId);
        if (winSeat) {
          this.tmpVec3.copy(winSeat.basePos).setY(1.9);
        } else {
          this.tmpVec3.set(0, 1.9, 0);
        }
        const palette = [0xfbbf24, 0x34d399, 0xf472b6, 0x38bdf8, 0xfb923c];
        this.particlePool.emit(this.tmpVec3, palette[Math.floor(Math.random() * palette.length)], 12, 3.6, 1.3, 3.5);
        if (winSeat && winSeat.hopTimer <= 0) {
          winSeat.hopTimer = 0.6;
          winSeat.hopAmp = 0.32;
        }
      }
    }

    const turnPlayer = this.latestInput?.game.players[this.latestInput.game.turnIndex];
    const turnSeat = turnPlayer ? this.seatByPlayerId.get(turnPlayer.id) : undefined;
    const teaGarden = isScenic3DTheme(this.currentTheme);
    const gardenActor = teaGarden && this.gardenLastActor &&
      this.elapsed - this.gardenLastActor.time < 1.35 ? this.gardenLastActor : null;
    const eventGlanceSeat = gardenActor ? this.seatByPlayerId.get(gardenActor.id) : undefined;
    const eventGlanceWeight = gardenActor
      ? 1 - THREE.MathUtils.smoothstep(this.elapsed - gardenActor.time, 0.27, 1.35)
      : 0;
    const glanceSeat = eventGlanceSeat ?? turnSeat;
    const glanceWeight = eventGlanceSeat ? eventGlanceWeight : turnSeat ? 0.52 : 0;
    if (teaGarden) {
      this.gardenDeckTension = THREE.MathUtils.lerp(
        this.gardenDeckTension, isLowDeck || isDangerTop ? 1 : 0, Math.min(1, rawDt * 5),
      );
    }
    this.seatByPlayerId.forEach((seat) => {
      const breath = this.reducedMotion ? 0 : Math.sin(this.elapsed * 2.6 + seat.seatIndex * 1.4) * 0.03;
      seat.tailMesh.rotation.y = this.reducedMotion ? 0 : Math.sin(this.elapsed * 4.2 + seat.seatIndex) * 0.45;
      if (teaGarden) {
        let glanceYaw = 0;
        if (glanceSeat && glanceSeat !== seat) {
          const yaw = Math.atan2(glanceSeat.basePos.x - seat.basePos.x, glanceSeat.basePos.z - seat.basePos.z);
          glanceYaw = THREE.MathUtils.euclideanModulo(yaw - seat.baseYaw + Math.PI, 2 * Math.PI) - Math.PI;
        }
        const pressured =
          turnPlayer?.id === seat.playerId && (this.latestInput?.game.turnsRemaining ?? 1) >= 2;
        const seatDanger = Math.max(this.gardenDeckTension, pressured ? 0.85 : 0);
        updateTeaSeatMotion(
          seat.teaMotion, this.elapsed, seat.seatIndex, glanceYaw,
          glanceWeight, seatDanger, this.reducedMotion,
        );
        if (!this.reducedMotion) seat.headGroup.rotation.y += this.reverseSpinBoost * 0.45 * dir;
      } else {
        seat.headGroup.rotation.y = this.reducedMotion
          ? 0
          : Math.sin(this.elapsed * 1.3 + seat.seatIndex) * 0.14 + this.reverseSpinBoost * 0.45 * dir;
      }
      const cardPose = applyCatCardMotion(
        seat.cardMotion,
        dt,
        this.reducedMotion || seat.explodeFlyTimer > 0,
        teaGarden,
      );
      if (seat.wuxiaCat) {
        seat.wuxiaCat.update(
          dt,
          seat.headGroup.rotation.y,
          seat.headGroup.rotation.x,
          seat.headGroup.rotation.z,
          this.reducedMotion || seat.explodeFlyTimer > 0,
          seat.hitFlashTimer * 3 + seat.qiChargeTimer * .35 + seat.turnRingMat.opacity * .12,
        );
      }

      if (seat.ghostGroup.visible) {
        seat.ghostOrbitAngle += rawDt * (this.reducedMotion ? 0 : 0.75);
        seat.ghostGroup.position.set(
          Math.cos(seat.ghostOrbitAngle) * 0.52,
          1.22 + (this.reducedMotion ? 0 : Math.sin(this.elapsed * 3.1 + seat.seatIndex) * 0.16),
          Math.sin(seat.ghostOrbitAngle) * 0.52,
        );
        seat.ghostGroup.rotation.y = -seat.ghostOrbitAngle + Math.PI / 2;
      }

      if (seat.turnRingMat.opacity > 0.05 && !this.reducedMotion) {
        seat.turnRing.scale.setScalar(1 + Math.sin(this.elapsed * 5) * 0.07);
      }
      if (seat.towerProp.visible && !this.reducedMotion) {
        seat.towerProp.rotation.y += rawDt * 1.1;
      }
      if (seat.cicadaProp.visible && !this.reducedMotion) {
        seat.cicadaProp.rotation.y -= rawDt * 1.4;
      }
      if (seat.thiefProp.visible && !this.reducedMotion) {
        seat.thiefProp.position.y = 1.62 + Math.sin(this.elapsed * 5) * 0.08;
      }
      if (seat.markProp.visible) seat.markProp.rotation.y += rawDt * 2.5;

      let posY = seat.throneLift;
      let posZ = 0;
      let spinY = 0;
      if (seat.explodeFlyTimer > 0) {
        seat.explodeFlyTimer = Math.max(0, seat.explodeFlyTimer - dt);
        const progress = 1 - seat.explodeFlyTimer / 1.45;
        posY = Math.sin(progress * Math.PI) * 4.4;
        posZ = -progress * 2.8;
        spinY = progress * Math.PI * 6;
        if (seat.explodeFlyTimer === 0 && this.latestInput) {
          const p = this.latestInput.game.players.find((pl) => pl.id === seat.playerId);
          seat.bodyGroup.visible = Boolean(p?.alive);
        }
      } else {
        if (seat.qiChargeTimer > 0) {
          seat.qiChargeTimer = Math.max(0, seat.qiChargeTimer - dt);
          posY += Math.sin((1 - seat.qiChargeTimer / 0.45) * Math.PI) * 0.14;
        }
        if (seat.hopTimer > 0) {
          seat.hopTimer = Math.max(0, seat.hopTimer - dt);
          posY += Math.abs(Math.sin(seat.hopTimer * Math.PI * 3.5)) * seat.hopAmp;
        } else if (turnPlayer?.id === seat.playerId && seat.bodyGroup.visible && !this.reducedMotion) {
          posY += teaGarden ? Math.sin(this.elapsed * 2.1) * 0.014 : Math.abs(Math.sin(this.elapsed * 4.2)) * 0.08;
        }
        if (seat.lungeTimer > 0) {
          seat.lungeTimer = Math.max(0, seat.lungeTimer - dt);
          posZ = Math.sin((seat.lungeTimer / 0.55) * Math.PI) * 0.65;
        }
        if (Math.abs(seat.recoilZ) > 0.01) {
          posZ += seat.recoilZ;
          seat.recoilZ *= Math.pow(0.06, dt);
        }
        if (seat.dizzySpin > 0) {
          seat.dizzySpin = Math.max(0, seat.dizzySpin - dt);
          spinY = seat.dizzySpin * Math.PI * 4;
        }
      }

      if (seat.hitFlashTimer > 0) {
        seat.hitFlashTimer = Math.max(0, seat.hitFlashTimer - rawDt);
        seat.bodyMat.emissive.setHex(seat.hitFlashTimer > 0 ? 0xef4444 : 0x000000);
        seat.bodyMat.emissiveIntensity =
          seat.hitFlashTimer > 0 ? 0.68 * (seat.hitFlashTimer / 0.45) : 0;
      }

      let dashJumpY = 0;
      let dashSpinY = 0;
      if (seat.dashAnim) {
        const d = seat.dashAnim;
        d.elapsed += dt;
        const t = Math.min(1, d.elapsed / d.duration);
        const strikeYaw = Math.atan2(
          d.targetSeat.basePos.x - d.startPos.x,
          d.targetSeat.basePos.z - d.startPos.z,
        );

        if (t < 0.42) {
          const p = t / 0.42;
          const ease = 1 - Math.pow(1 - p, 2);
          seat.root.position.lerpVectors(d.startPos, d.strikePos, ease);
          dashJumpY = Math.sin(p * Math.PI) * 1.15;
          dashSpinY = p * Math.PI * 2;
          seat.root.rotation.y = strikeYaw;
        } else {
          if (!d.impactDone) {
            d.impactDone = true;
            this.spawnSwordSlashFx(d.targetSeat, d.color, d.intensity, d.stampText);
          }
          if (t < 0.55) {
            seat.root.position.copy(d.strikePos);
            seat.root.rotation.y = strikeYaw;
          } else {
            const p = (t - 0.55) / 0.45;
            seat.root.position.lerpVectors(d.strikePos, d.startPos, p);
            dashJumpY = Math.sin(p * Math.PI) * 0.9;
            dashSpinY = p * Math.PI * 2;
            seat.root.rotation.y = strikeYaw + (seat.baseYaw - strikeYaw) * p;
          }
        }

        if (t >= 1) {
          seat.root.position.copy(seat.basePos);
          seat.root.rotation.y = seat.baseYaw;
          seat.dashAnim = null;
        }
      }

      seat.bodyGroup.position.set(
        0,
        posY + dashJumpY + breath + cardPose.bodyOffsetY,
        posZ + cardPose.bodyOffsetZ,
      );
      seat.bodyGroup.rotation.y = spinY + dashSpinY + cardPose.bodyYawOffset;
    });

    for (let i = this.flyingCards.length - 1; i >= 0; i -= 1) {
      const f = this.flyingCards[i];
      if (f.delay && f.delay > 0) {
        f.delay -= dt;
        if (f.delay > 0) continue;
        if (f.startAnchor) {
          f.startAnchor.getWorldPosition(f.start);
          f.start.y = Math.max(f.start.y, 0.72);
        }
        f.mesh.position.copy(f.start);
        f.mesh.visible = true;
      }
      f.elapsed += dt;
      const t = Math.min(1, f.elapsed / f.duration);
      const ease = 1 - Math.pow(1 - t, 3);
      f.mesh.position.lerpVectors(f.start, f.end, ease);
      f.mesh.position.y += Math.sin(t * Math.PI) * f.peakY;
      f.mesh.rotation.z = f.startRotZ + (f.endRotZ - f.startRotZ) * ease;
      f.mesh.rotation.y = f.spinY * ease;
      if (t >= 1) {
        f.onLand?.();
        this.fxGroup.remove(f.mesh);
        (f.mesh.material as THREE.Material).dispose();
        this.flyingCards.splice(i, 1);
      }
    }

    for (let i = this.shockRings.length - 1; i >= 0; i -= 1) {
      const r = this.shockRings[i];
      r.elapsed += dt;
      const t = Math.min(1, r.elapsed / r.duration);
      r.mesh.scale.setScalar(1 + t * r.maxScale);
      r.mat.opacity = 0.88 * (1 - t);
      if (t >= 1) {
        this.fxGroup.remove(r.mesh);
        r.mat.dispose();
        this.shockRings.splice(i, 1);
      }
    }

    this.particlePool.update(dt);

    for (let i = this.floatingBanners.length - 1; i >= 0; i -= 1) {
      const b = this.floatingBanners[i];
      b.elapsed += dt;
      const t = Math.min(1, b.elapsed / b.duration);
      b.sprite.position.y = b.startY + t * 0.7;
      b.mat.opacity = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      if (t >= 1) {
        this.fxGroup.remove(b.sprite);
        b.mat.map?.dispose();
        b.mat.dispose();
        this.floatingBanners.splice(i, 1);
      }
    }

    for (let i = this.propAnims.length - 1; i >= 0; i -= 1) {
      const pa = this.propAnims[i];
      pa.elapsed += dt;
      const t = Math.min(1, pa.elapsed / pa.duration);
      pa.onUpdate(t);
      if (t >= 1) {
        pa.onDone?.();
        this.fxGroup.remove(pa.obj);
        this.propAnims.splice(i, 1);
      }
    }

    if (this.envTransition) {
      const tr = this.envTransition;
      tr.elapsed += rawDt;
      const t = Math.min(1, tr.elapsed / tr.duration);
      const ease = 1 - Math.pow(1 - t, 3);
      tr.mesh.scale.setScalar(0.6 + ease * 46);
      tr.ringMat.opacity = (1 - t) * 0.92;
      tr.haloMat.opacity = (1 - t) * 0.94;
      tr.domeMat.opacity = Math.pow(1 - t, 1.4) * 0.28;
      if (!tr.swapped && tr.elapsed >= tr.swapAt) {
        tr.swapped = true;
        tr.onSwap();
        this.fxLight.intensity = 6.2;
      }
      if (t >= 1) {
        this.clearEnvTransition();
      }
    }

    const preDrawTension = canDraw && (isLowDeck || isDangerTop) && !this.reducedMotion;
    const useComposer = Boolean(this.composer && this.qualityTier === 'high');
    if (teaGarden) {
      this.teaTable?.update(this.elapsed, this.reducedMotion);
      if (this.activeEnvWorld) {
        this.activeEnvWorld.update(this.elapsed, this.reducedMotion, this.qualityTier, useComposer);
      } else {
        this.scenicWorld?.update(this.elapsed, this.reducedMotion, this.qualityTier, useComposer);
      }
    }
    this.persistentFx.update(this.elapsed, this.reducedMotion);
    const sway = this.reducedMotion ? 0 : Math.sin(this.elapsed * 0.25) * 0.16;
    if (preDrawTension) {
      this.restingCamera.set(-0.35, 5.4, 7.2);
      this.restingTarget.set(-0.45, teaGarden ? 0.7 : 0.35, 0.1);
    } else if (teaGarden) {
      this.restingCamera.set(0.22 + sway, 3.62, 10.65);
      this.restingTarget.set(0, 1.42, -2.5);
    } else {
      this.restingCamera.set(sway, 6.2, 8.6);
      this.restingTarget.set(0, 0.35, 0.25);
    }

    const isOrbited =
      this.orbitDragging ||
      Math.abs(this.orbitYaw) > 0.002 ||
      Math.abs(this.orbitPitch) > 0.002;

    if (this.reducedMotion || preDrawTension || this.zoomTimer > 0 || isOrbited) {
      this.gardenOpeningStartedAt = null;
    }
    if (this.gardenOpeningStartedAt !== null) {
      const progress = THREE.MathUtils.smoothstep(ts - this.gardenOpeningStartedAt, 0, 1550);
      this.camera.position.lerpVectors(this.gardenOpeningCamera, this.restingCamera, progress);
      this.cameraFocusTarget.copy(this.restingTarget);
      if (progress >= 1) this.gardenOpeningStartedAt = null;
    } else if (this.zoomTimer > 0 && !this.reducedMotion && !this.orbitDragging) {
      this.zoomTimer = Math.max(0, this.zoomTimer - rawDt);
      this.camera.position.lerp(this.cameraDesiredPos, Math.min(1, rawDt * 4.5));
    } else if (isOrbited) {
      this.orbitPivot.set(0, teaGarden ? 1.05 : 0.35, 0);
      computeOrbitedCameraPose(
        this.restingCamera,
        this.restingTarget,
        this.orbitPivot,
        this.orbitYaw,
        this.orbitPitch,
        this.orbitDesiredPos,
        this.orbitDesiredTarget,
      );
      const damping = this.reducedMotion ? 1 : Math.min(1, rawDt * (this.orbitDragging ? 14 : 6.5));
      this.cameraFocusTarget.lerp(this.orbitDesiredTarget, damping);
      this.camera.position.lerp(this.orbitDesiredPos, damping);
    } else {
      this.cameraFocusTarget.lerp(this.restingTarget, Math.min(1, rawDt * 3.5));
      this.camera.position.lerp(this.restingCamera, Math.min(1, rawDt * 3.5));
    }

    if (this.shakeTimer > 0 && !this.reducedMotion) {
      this.shakeTimer = Math.max(0, this.shakeTimer - rawDt);
      const decay = this.shakeTimer * this.shakeIntensity * 2.5;
      this.camera.position.x += (Math.random() - 0.5) * decay;
      this.camera.position.y += (Math.random() - 0.5) * decay;
    }

    this.camera.lookAt(this.cameraFocusTarget);
    if (useComposer && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  };

  public resetCameraOrbit(): void {
    this.orbitYaw = 0;
    this.orbitPitch = 0;
    this.orbitDragging = false;
    if (this.orbitRotatedNotified) {
      this.orbitRotatedNotified = false;
      this.callbacks.onOrbitChange?.(false);
    }
  }

  private raycastInteractiveTarget(e: PointerEvent): 'draw' | 'discard' | 'bg' {
    const rect =
      this.cachedCanvasRect ?? (this.cachedCanvasRect = this.renderer.domElement.getBoundingClientRect());
    if (rect.width === 0 || rect.height === 0) return 'bg';
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const overDraw = isScenic3DTheme(this.currentTheme)
      ? this.drawTopCardMesh.visible &&
        this.raycaster.intersectObject(this.drawTopCardMesh, false).length > 0
      : this.raycaster.intersectObject(this.drawGroup, true).length > 0;
    if (overDraw) return 'draw';
    if (this.raycaster.intersectObject(this.discardGroup, true).length > 0) {
      return 'discard';
    }
    return 'bg';
  }

  private handlePointerMove(e: PointerEvent): void {
    if (this.orbitPointerId === e.pointerId) {
      const dx = e.clientX - this.orbitLastX;
      const dy = e.clientY - this.orbitLastY;
      if (
        !this.orbitDragging &&
        Math.hypot(e.clientX - this.orbitStartX, e.clientY - this.orbitStartY) >= 6
      ) {
        this.orbitDragging = true;
        this.zoomTimer = 0;
        this.gardenOpeningStartedAt = null;
        if (this.drawHovered) {
          this.drawHovered = false;
          this.callbacks.onDrawHoverChange?.(false);
        }
      }
      if (this.orbitDragging) {
        this.orbitYaw -= dx * 0.0068;
        this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + dy * 0.0042, -0.32, 0.58);
        this.orbitLastX = e.clientX;
        this.orbitLastY = e.clientY;
        this.renderer.domElement.style.cursor = 'grabbing';
        if (!this.orbitRotatedNotified) {
          this.orbitRotatedNotified = true;
          this.callbacks.onOrbitChange?.(true);
        }
      }
      return;
    }

    const now = performance.now();
    if (now - this.lastHoverRaycastTs < 50) return;
    this.lastHoverRaycastTs = now;

    const hit = this.raycastInteractiveTarget(e);
    const overDraw = hit === 'draw';
    if (this.drawHovered !== overDraw) {
      this.drawHovered = overDraw;
      this.callbacks.onDrawHoverChange?.(overDraw);
    }
    this.renderer.domElement.style.cursor =
      (overDraw && this.latestInput?.canDraw) || hit === 'discard' ? 'pointer' : 'grab';
  }

  private handlePointerDown(e: PointerEvent): void {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (this.orbitPointerId !== null) return;
    this.orbitPointerId = e.pointerId;
    this.orbitStartX = e.clientX;
    this.orbitStartY = e.clientY;
    this.orbitLastX = e.clientX;
    this.orbitLastY = e.clientY;
    this.orbitDragging = false;
    this.pointerDownTarget = this.raycastInteractiveTarget(e);
    this.gardenOpeningStartedAt = null;
    try {
      this.renderer.domElement.setPointerCapture(e.pointerId);
    } catch {
      // ignore synthetic events without active pointer capture
    }
  }

  private handlePointerEnd(e: PointerEvent, cancelled: boolean): void {
    if (this.orbitPointerId !== e.pointerId) return;
    try {
      if (this.renderer.domElement.hasPointerCapture(e.pointerId)) {
        this.renderer.domElement.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    this.orbitPointerId = null;
    const wasDragging = this.orbitDragging;
    this.orbitDragging = false;
    this.renderer.domElement.style.cursor = 'grab';
    if (cancelled || wasDragging) return;
    if (this.pointerDownTarget === 'draw' && this.latestInput?.canDraw) {
      this.callbacks.onDrawClick();
      return;
    }
    if (this.pointerDownTarget === 'discard') {
      this.callbacks.onDiscardClick?.();
      return;
    }
    this.callbacks.onBackgroundClick?.();
  }

  private handleResize(): void {
    this.cachedCanvasRect = null;
    const w = Math.max(this.container.clientWidth, 320);
    const h = Math.max(this.container.clientHeight, 240);
    this.camera.aspect = w / h;
    this.camera.zoom = isScenic3DTheme(this.currentTheme) ? Math.min(1, this.camera.aspect / 1.06) : 1;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer?.setSize(w, h);
    if (this.scene.background instanceof THREE.Texture) {
      this.fitBackgroundTexture(this.scene.background, w, h);
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('scroll', this.onScrollBound, { capture: true });
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.mediaQuery?.removeEventListener?.('change', this.onMotionChangeBound);
    this.renderer.domElement.removeEventListener('pointermove', this.onPointerMoveBound);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDownBound);
    this.renderer.domElement.removeEventListener('pointerup', this.onPointerUpBound);
    this.renderer.domElement.removeEventListener('pointercancel', this.onPointerCancelBound);

    this.seatByPlayerId.forEach((seat) => {
      if (seat.wuxiaCat) {
        seat.wuxiaCat.dispose();
        seat.bodyGroup.remove(seat.wuxiaCat.group);
        seat.wuxiaCat = null;
      }
    });

    this.bus.clear();
    this.audio.dispose();
    this.particlePool.dispose();
    this.maplePool.dispose();
    this.persistentFx.dispose();

    this.clearEnvTransition();
    this.disposeActiveEnvWorld();

    for (const decor of [this.teaTable, this.scenicWorld]) {
      if (decor) {
        this.scene.remove(decor.group);
        decor.dispose();
      }
    }
    this.scene.traverse((obj) => {
      if (obj === this.particlePool.mesh || obj === this.maplePool.mesh) return;
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Sprite) {
        if (obj instanceof THREE.Mesh) obj.geometry.dispose();
        if (obj instanceof THREE.Sprite) {
          (obj.material as THREE.SpriteMaterial).map?.dispose();
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          m.dispose();
        }
      }
    });

    this.tableFeltMat.map?.dispose();
    this.taijiTex.dispose();
    this.envTextureCache.forEach((tex) => tex.dispose());
    this.envTextureCache.clear();
    this.cardGeo.dispose();
    this.planeCardGeo.dispose();
    this.ringGeo.dispose();
    this.cardBackTex.dispose();
    this.bloomPass?.dispose();
    this.composer?.dispose();
    this.composerTarget?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

function seatIsDead(seat: CatSeat): boolean {
  return seat.ghostGroup.visible;
}
