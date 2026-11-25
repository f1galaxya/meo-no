import * as THREE from 'three';
import type { CardType, EffectFxMeta, EnvironmentType, PlayerView } from '../../shared/types.ts';
import {
  FACTION_SIGNATURES,
  type CardChoreographySpec,
  type ChoreographyCatMotion,
} from './cardChoreography.ts';

export interface PropAnimHandle {
  obj: THREE.Object3D;
  elapsed: number;
  duration: number;
  onUpdate: (t: number) => void;
  onDone?: () => void;
}

export interface ParticleEmitterLike {
  emit(
    origin: THREE.Vector3,
    colorHex: number,
    count: number,
    speed: number,
    life: number,
    gravity: number,
    spread?: number,
  ): void;
}

export interface CardChoreographyContext {
  fxGroup: THREE.Group;
  propAnims: PropAnimHandle[];
  particlePool: ParticleEmitterLike;
  spawnFlyingCard: (
    tex: THREE.Texture,
    start: THREE.Vector3,
    end: THREE.Vector3,
    peakY: number,
    duration: number,
    endRotZ: number,
    spinY?: number,
    delay?: number,
  ) => void;
  spawnShockRing: (pos: THREE.Vector3, color: number, maxScale: number, duration: number) => void;
  flashSceneLight: (color: number, intensity: number, pos: THREE.Vector3) => void;
  addCameraShake: (duration: number, intensity: number) => void;
  triggerHitStop: (durationSec: number) => void;
  triggerCatAction: (playerId: string, motion: ChoreographyCatMotion, intensity?: number) => void;
  actorId: string;
  actorPos: THREE.Vector3;
  targetId?: string;
  targetPos: THREE.Vector3;
  targetId2?: string;
  target2Pos?: THREE.Vector3;
  allAliveSeatPositions: Array<{ id: string; pos: THREE.Vector3 }>;
  deadSeatPositions: Array<{ id: string; pos: THREE.Vector3 }>;
  deckPos: THREE.Vector3;
  discardPos: THREE.Vector3;
  qualityTier: 'high' | 'medium' | 'low';
  reducedMotion: boolean;
  fxMeta?: EffectFxMeta;
  direction: 1 | -1;
  createCardTexture: (cardType: CardType) => THREE.Texture;
  cardBackTex: THREE.Texture;
  displayLabel?: string;
}

function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((node) => {
    if (node instanceof THREE.Mesh || node instanceof THREE.Line || node instanceof THREE.Points) {
      node.geometry?.dispose();
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const mat of mats) {
        if (!mat) continue;
        const stdMat = mat as THREE.MeshStandardMaterial;
        if (stdMat.map) stdMat.map.dispose();
        mat.dispose();
      }
    } else if (node instanceof THREE.Sprite) {
      node.material.map?.dispose();
      node.material.dispose();
    }
  });
}

function trackProp(
  ctx: CardChoreographyContext,
  obj: THREE.Object3D,
  durationSec: number,
  onUpdate: (t: number) => void,
  extraDispose?: () => void,
): void {
  ctx.fxGroup.add(obj);
  ctx.propAnims.push({
    obj,
    elapsed: 0,
    duration: Math.max(0.18, durationSec),
    onUpdate,
    onDone: () => {
      disposeObjectTree(obj);
      extraDispose?.();
    },
  });
}

function makeCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): THREE.Texture {
  if (typeof document === 'undefined') {
    const fallback = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    fallback.needsUpdate = true;
    return fallback;
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    draw(ctx, width, height);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Sleek modern faction-accented callout pill floating over action point. */
export function spawnModernCallout(
  ctx: CardChoreographyContext,
  text: string,
  pos: THREE.Vector3,
  primaryHex: number,
  accentCss: string,
  durationSec = 1.05,
): void {
  const hexStr = `#${primaryHex.toString(16).padStart(6, '0')}`;
  const tex = makeCanvasTexture(512, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.beginPath();
    c.roundRect(22, 22, w - 44, h - 44, 30);
    const bg = c.createLinearGradient(0, 22, 0, h - 22);
    bg.addColorStop(0, 'rgba(9, 13, 28, 0.92)');
    bg.addColorStop(1, 'rgba(2, 6, 23, 0.88)');
    c.fillStyle = bg;
    c.fill();
    c.lineWidth = 4;
    c.strokeStyle = hexStr;
    c.stroke();

    c.font = '800 38px "Be Vietnam Pro", system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = accentCss;
    c.shadowColor = hexStr;
    c.shadowBlur = 12;
    c.fillText(text, w / 2, h / 2 + 2, w - 84);
  });

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.position.copy(pos);
  sprite.scale.set(2.45, 0.62, 1);

  const startY = pos.y;
  trackProp(ctx, sprite, durationSec, (t) => {
    const ease = 1 - Math.pow(1 - t, 3);
    sprite.position.y = startY + ease * 0.42;
    const pop = t < 0.16 ? 0.65 + (t / 0.16) * 0.42 : t < 0.28 ? 1.07 - ((t - 0.16) / 0.12) * 0.07 : 1;
    sprite.scale.set(2.45 * pop, 0.62 * pop, 1);
    mat.opacity = t > 0.72 ? Math.max(0, (1 - t) / 0.28) : 1;
  });
}

function makeCardMesh(tex: THREE.Texture, width = 0.66, height = 0.94): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(width, height);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    side: THREE.DoubleSide,
    roughness: 0.38,
    metalness: 0.08,
  });
  return new THREE.Mesh(geo, mat);
}

/** 6-sided 3D cube die whose material array shows exact pips 1..6 and lands with targetFace UP (+Y = index 2). */
function createDieMesh(
  bodyColor: number,
  pipColor: string,
  borderColor: string,
  size = 0.42,
): THREE.Mesh {
  // Three.js BoxGeometry material indices: +X(0), -X(1), +Y(2), -Y(3), +Z(4), -Z(5)
  const faceValues = [3, 4, 1, 6, 2, 5];
  const pipCoords: Record<number, Array<[number, number]>> = {
    1: [[0.5, 0.5]],
    2: [[0.28, 0.28], [0.72, 0.72]],
    3: [[0.26, 0.26], [0.5, 0.5], [0.74, 0.74]],
    4: [[0.28, 0.28], [0.72, 0.28], [0.28, 0.72], [0.72, 0.72]],
    5: [[0.26, 0.26], [0.74, 0.26], [0.5, 0.5], [0.26, 0.74], [0.74, 0.74]],
    6: [[0.28, 0.24], [0.72, 0.24], [0.28, 0.5], [0.72, 0.5], [0.28, 0.76], [0.72, 0.76]],
  };
  const bodyHex = `#${bodyColor.toString(16).padStart(6, '0')}`;
  const mats = faceValues.map((val) => {
    const tex = makeCanvasTexture(128, 128, (c, w, h) => {
      c.fillStyle = bodyHex;
      c.fillRect(0, 0, w, h);
      c.strokeStyle = borderColor;
      c.lineWidth = 8;
      c.strokeRect(6, 6, w - 12, h - 12);
      c.fillStyle = val === 1 || val === 6 ? '#fbbf24' : pipColor;
      for (const [nx, ny] of pipCoords[val]) {
        c.beginPath();
        c.arc(nx * w, ny * h, val === 1 ? 15 : 10, 0, Math.PI * 2);
        c.fill();
      }
    });
    return new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.28,
      metalness: 0.45,
    });
  });
  return new THREE.Mesh(new THREE.BoxGeometry(size, size, size), mats);
}

/** Rotation angles (euler X, Z) placing the requested die value [1..6] cleanly on TOP (+Y). */
function getDieTopRotation(face: number): { x: number; z: number } {
  switch (face) {
    case 1: return { x: 0, z: 0 };
    case 6: return { x: Math.PI, z: 0 };
    case 2: return { x: -Math.PI / 2, z: 0 };
    case 5: return { x: Math.PI / 2, z: 0 };
    case 3: return { x: 0, z: Math.PI / 2 };
    case 4:
    default: return { x: 0, z: -Math.PI / 2 };
  }
}

/** Golden / Skull double-sided coin cylinder for gambleDefuseCoin. */
function createCoinMesh(radius = 0.42): THREE.Mesh {
  const headsTex = makeCanvasTexture(256, 256, (c, w, h) => {
    c.fillStyle = '#eab308';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#fef08a';
    c.lineWidth = 14;
    c.beginPath();
    c.arc(w / 2, h / 2, w * 0.42, 0, Math.PI * 2);
    c.stroke();
    c.font = 'bold 116px system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#78350f';
    c.fillText('★', w / 2, h / 2 + 4);
  });
  const tailsTex = makeCanvasTexture(256, 256, (c, w, h) => {
    c.fillStyle = '#991b1b';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#fda4af';
    c.lineWidth = 14;
    c.beginPath();
    c.arc(w / 2, h / 2, w * 0.42, 0, Math.PI * 2);
    c.stroke();
    c.font = 'bold 116px system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#fee2e2';
    c.fillText('✕', w / 2, h / 2 + 4);
  });
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0xfde047, metalness: 0.85, roughness: 0.25 });
  const topMat = new THREE.MeshStandardMaterial({ map: headsTex, metalness: 0.72, roughness: 0.28 });
  const botMat = new THREE.MeshStandardMaterial({ map: tailsTex, metalness: 0.72, roughness: 0.28 });
  return new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.06, 28), [edgeMat, topMat, botMat]);
}

function createRpsPlaque(choice: string | undefined, hex: number): THREE.Mesh {
  const glyph = choice === 'rock' ? '✊' : choice === 'paper' ? '🖐️' : '✌️';
  const label = choice === 'rock' ? 'BÚA' : choice === 'paper' ? 'BAO' : 'KÉO';
  const tex = makeCanvasTexture(192, 192, (c, w, h) => {
    c.fillStyle = '#0f172a';
    c.beginPath();
    c.roundRect(10, 10, w - 20, h - 20, 26);
    c.fill();
    c.strokeStyle = `#${hex.toString(16).padStart(6, '0')}`;
    c.lineWidth = 8;
    c.stroke();
    c.font = '68px system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#ffffff';
    c.fillText(glyph, w / 2, h / 2 - 14);
    c.font = 'bold 28px "Be Vietnam Pro", system-ui, sans-serif';
    c.fillStyle = '#fde047';
    c.fillText(label, w / 2, h - 38);
  });
  return new THREE.Mesh(
    new THREE.PlaneGeometry(0.75, 0.75),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide }),
  );
}

function spawnBeamLine(
  ctx: CardChoreographyContext,
  start: THREE.Vector3,
  end: THREE.Vector3,
  color: number,
  duration: number,
  radius = 0.045,
): void {
  const dir = new THREE.Vector3().subVectors(end, start);
  const len = Math.max(0.1, dir.length());
  const geo = new THREE.CylinderGeometry(radius, radius, len, 8);
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(start).lerp(end, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  trackProp(ctx, mesh, duration, (t) => {
    mat.opacity = Math.sin(t * Math.PI) * 0.92;
    mesh.scale.set(1 + Math.sin(t * Math.PI) * 0.45, 1, 1 + Math.sin(t * Math.PI) * 0.45);
  });
}

function spawnFactionIntro(ctx: CardChoreographyContext, spec: CardChoreographySpec): void {
  const sig = FACTION_SIGNATURES[spec.faction];
  const baseFloor = ctx.actorPos.clone().setY(Math.max(0.55, ctx.deckPos.y + 0.04));
  if (spec.faction === 'noDefuse') {
    ctx.spawnShockRing(baseFloor, sig.primaryHex, 2.8, 0.42);
    ctx.particlePool.emit(ctx.actorPos, sig.primaryHex, ctx.qualityTier === 'low' ? 6 : 16, 3.2, 0.55, -0.8);
    ctx.flashSceneLight(sig.primaryHex, 2.6, ctx.actorPos);
  } else if (spec.faction === 'lowHand') {
    ctx.spawnShockRing(baseFloor, sig.secondaryHex, 2.6, 0.32);
    ctx.particlePool.emit(ctx.actorPos, sig.secondaryHex, ctx.qualityTier === 'low' ? 6 : 14, 4.2, 0.4, 0.2);
    if (spec.hitStopSec && !ctx.reducedMotion) {
      ctx.triggerHitStop(spec.hitStopSec);
    }
  } else if (spec.faction === 'trap') {
    const trapPos = ctx.actorPos.clone().setY(1.25);
    ctx.spawnShockRing(trapPos, sig.primaryHex, 2.4, 0.36);
    ctx.particlePool.emit(trapPos, sig.secondaryHex, ctx.qualityTier === 'low' ? 6 : 14, 3.0, 0.5, 1.5);
  } else if (spec.faction === 'gamble') {
    ctx.flashSceneLight(sig.secondaryHex, 2.4, new THREE.Vector3(0, 1.6, 0));
  } else if (spec.faction === 'environment') {
    ctx.spawnShockRing(new THREE.Vector3(0, ctx.deckPos.y + 0.05, 0), spec.primaryHex, 9.5, 0.95);
  } else if (spec.hitStopSec && !ctx.reducedMotion) {
    ctx.triggerHitStop(spec.hitStopSec);
  }
}

/**
 * Spawns bespoke 3D card choreography directly on the live tea table stage.
 * Every branch builds short-lived props tracked in ctx.propAnims and disposes all GPU resources cleanly.
 */
export function spawnCardChoreographyFx(
  ctx: CardChoreographyContext,
  spec: CardChoreographySpec,
): void {
  const dur = Math.max(0.35, spec.durationMs / 1000);
  const tableY = Math.max(0.55, ctx.deckPos.y + 0.05);
  const center = new THREE.Vector3(0, tableY + 0.45, 0);
  const isLow = ctx.qualityTier === 'low';
  const pScale = isLow ? 0.45 : ctx.qualityTier === 'medium' ? 0.75 : 1;
  const emitP = (pos: THREE.Vector3, color: number, count: number, spd: number, life: number, grav: number, spread = 1) => {
    ctx.particlePool.emit(pos, color, Math.max(2, Math.round(count * pScale)), spd, life, grav, spread);
  };

  spawnFactionIntro(ctx, spec);
  ctx.triggerCatAction(ctx.actorId, spec.catMotion, spec.tier >= 2 ? 1.2 : 1.0);

  const labelPos = (
    spec.cameraShot === 'cauldron'
      ? ctx.deckPos
      : spec.cameraShot === 'target' && ctx.targetId
        ? ctx.targetPos
        : spec.cameraShot === 'wide'
          ? center
          : ctx.actorPos
  ).clone().setY(2.25);
  spawnModernCallout(ctx, ctx.displayLabel ?? spec.stampText, labelPos, spec.primaryHex, spec.accentCss, Math.min(1.3, dur * 0.85));

  switch (spec.effectKind) {
    case 'bombExplode': {
      const origin = spec.variant === 'megaWave' ? center.clone() : ctx.actorPos.clone().setY(1.05);
      const grp = new THREE.Group();
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.45, 16, 12),
        new THREE.MeshBasicMaterial({ color: spec.primaryHex, transparent: true, opacity: 0.92 }),
      );
      const fuseSpark = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xfef08a }),
      );
      fuseSpark.position.set(0.28, 0.38, 0);
      grp.add(sphere, fuseSpark);
      grp.position.copy(origin);
      let detonated = false;
      trackProp(ctx, grp, dur, (t) => {
        if (t < 0.25) {
          const p = t / 0.25;
          sphere.scale.setScalar(0.75 + Math.sin(p * Math.PI * 6) * 0.14);
          fuseSpark.scale.setScalar(1 + 0.5 * Math.sin(p * 30));
          fuseSpark.position.set(0.28 * (1 - p * 0.5), 0.38 * (1 - p * 0.4), 0);
        } else {
          if (!detonated) {
            detonated = true;
            fuseSpark.visible = false;
            ctx.addCameraShake(0.65, spec.variant === 'megaWave' ? 0.26 : 0.2);
            ctx.flashSceneLight(0xef4444, 6.0, origin);
            ctx.spawnShockRing(origin.clone().setY(tableY), 0xef4444, spec.variant === 'megaWave' ? 8.2 : 5.2, 0.78);
            emitP(origin, 0xef4444, 34, 5.4, 1.0, 4.8);
            emitP(origin, 0x18181b, 18, 3.6, 1.15, 2.2);
            if (spec.variant === 'megaWave') {
              for (const s of ctx.allAliveSeatPositions) {
                ctx.spawnShockRing(s.pos.clone().setY(tableY), 0xf97316, 2.8, 0.55);
              }
            }
          }
          const b = (t - 0.25) / 0.75;
          sphere.scale.setScalar(1 + b * (spec.variant === 'megaWave' ? 4.4 : 2.8));
          (sphere.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - b);
        }
      });
      break;
    }

    case 'implodeHole': {
      const origin = ctx.actorPos.clone().setY(1.1);
      const grp = new THREE.Group();
      const hole = new THREE.Mesh(
        new THREE.SphereGeometry(0.36, 18, 14),
        new THREE.MeshBasicMaterial({ color: 0x090414 }),
      );
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.55, 0.055, 10, 32),
        new THREE.MeshBasicMaterial({ color: spec.primaryHex, transparent: true, opacity: 0.92 }),
      );
      halo.rotation.x = Math.PI * 0.35;
      grp.add(hole, halo);
      grp.position.copy(origin);
      let burst = false;
      trackProp(ctx, grp, dur, (t) => {
        halo.rotation.z = t * Math.PI * 5;
        if (t < 0.58) {
          const p = t / 0.58;
          hole.scale.setScalar(0.5 + p * 1.45);
          halo.scale.setScalar(1.35 - p * 0.55);
        } else {
          if (!burst) {
            burst = true;
            ctx.addCameraShake(0.6, 0.22);
            ctx.flashSceneLight(spec.primaryHex, 5.2, origin);
            ctx.spawnShockRing(origin.clone().setY(tableY), spec.secondaryHex, 5.4, 0.68);
            emitP(origin, spec.primaryHex, 28, 5.0, 0.95, 2.5);
          }
          const b = (t - 0.58) / 0.42;
          hole.scale.setScalar(Math.max(0.01, 1.95 * (1 - b)));
          halo.scale.setScalar(0.8 + b * 3.2);
          (halo.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - b);
        }
      });
      break;
    }

    case 'defuseLaser': {
      const grp = new THREE.Group();
      const bomb = new THREE.Mesh(
        new THREE.SphereGeometry(0.3, 14, 10),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, emissive: 0xef4444, emissiveIntensity: 0.9 }),
      );
      const laser = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.028, 1.6, 8),
        new THREE.MeshBasicMaterial({ color: spec.secondaryHex, transparent: true, opacity: 0.95 }),
      );
      laser.rotation.z = Math.PI / 2;
      laser.position.y = 0.2;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.54, 0.035, 8, 28),
        new THREE.MeshBasicMaterial({ color: spec.primaryHex, transparent: true, opacity: 0.85 }),
      );
      ring.rotation.x = Math.PI / 2;
      grp.add(bomb, laser, ring);
      grp.position.copy(ctx.actorPos).setY(1.0);

      if (spec.variant === 'crimsonRescue' && ctx.targetId) {
        spawnBeamLine(ctx, ctx.actorPos.clone().setY(1.1), ctx.targetPos.clone().setY(1.1), 0xe11d48, dur * 0.55);
      }
      if (spec.variant === 'luckyClover' && ctx.targetId) {
        ctx.spawnFlyingCard(ctx.createCardTexture('luckyDefuse'), ctx.actorPos.clone().setY(1.1), ctx.targetPos.clone().setY(1.0), 2.1, dur * 0.55, 0.2, 2, dur * 0.42);
      } else if (spec.variant === 'phoenix4Draw') {
        const wingGeo = new THREE.ConeGeometry(0.28, 1.25, 5);
        for (const s of [-1, 1]) {
          const w = new THREE.Mesh(wingGeo.clone(), new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.8 }));
          w.position.set(s * 0.55, 0.25, -0.15);
          w.rotation.z = -s * 0.95;
          grp.add(w);
        }
        wingGeo.dispose();
        for (let i = 0; i < 4; i += 1) {
          ctx.spawnFlyingCard(ctx.cardBackTex, ctx.deckPos.clone().setY(tableY + 0.35), ctx.actorPos.clone().setY(0.95), 1.65, 0.42, 0.1 * i, 0, dur * (0.35 + i * 0.08));
        }
      } else if (spec.variant === 'sacrificeBurn') {
        for (const s of [-1, 1]) {
          ctx.spawnFlyingCard(ctx.cardBackTex, ctx.actorPos.clone().setY(0.9), grp.position.clone().add(new THREE.Vector3(s * 0.35, 0.2, 0)), 1.6, dur * 0.42, s * 0.5, 2, 0.05);
        }
      }

      ctx.spawnFlyingCard(ctx.createCardTexture(spec.cardType), ctx.actorPos.clone().setY(1.0), ctx.deckPos.clone().setY(tableY + 0.25), 1.9, dur * 0.5, 0.15, 1, dur * 0.38);
      trackProp(ctx, grp, dur, (t) => {
        bomb.rotation.y = t * Math.PI * 3;
        ring.rotation.z = t * Math.PI * 4;
        if (t < 0.42) {
          const s = t / 0.42;
          laser.position.y = 0.42 - s * 0.45;
          (bomb.material as THREE.MeshStandardMaterial).emissive.setHex(0xef4444);
        } else {
          laser.visible = false;
          const settle = (t - 0.42) / 0.58;
          (bomb.material as THREE.MeshStandardMaterial).emissive.setHex(spec.primaryHex);
          bomb.scale.setScalar(Math.max(0.05, 1 - settle));
          ring.scale.setScalar(1 + settle * 0.9);
          (ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - settle);
        }
      });
      emitP(ctx.actorPos.clone().setY(1.0), spec.primaryHex, 20, 3.2, 0.75, 1.5);
      break;
    }

    case 'energySlash': {
      const n = spec.count ?? 2;
      if (spec.variant === 'selfBeats3') {
        for (let i = 0; i < 3; i += 1) {
          const delayRing = new THREE.Mesh(
            new THREE.RingGeometry(0.4, 0.62, 24),
            new THREE.MeshBasicMaterial({ color: spec.primaryHex, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
          );
          delayRing.rotation.x = -Math.PI / 2;
          delayRing.position.copy(ctx.actorPos).setY(tableY + 0.15 + i * 0.18);
          trackProp(ctx, delayRing, dur, (t) => {
            const p = Math.max(0, (t - i * 0.18) / (1 - i * 0.18));
            delayRing.scale.setScalar(0.5 + p * 2.2);
            (delayRing.material as THREE.MeshBasicMaterial).opacity = p > 0 ? Math.max(0, 1 - p) : 0;
          });
        }
        emitP(ctx.actorPos.clone().setY(1.0), spec.primaryHex, 18, 3.2, 0.7, 2.0);
        break;
      }

      const endPos =
        spec.variant === 'skyHoming' && ctx.allAliveSeatPositions.length > 1
          ? ctx.targetPos
          : ctx.targetId
            ? ctx.targetPos
            : center;

      if (spec.variant === 'sniperLance') {
        const ret = new THREE.Mesh(
          new THREE.RingGeometry(0.48, 0.62, 24),
          new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
        );
        ret.rotation.x = -Math.PI / 2;
        ret.position.copy(endPos).setY(tableY + 0.08);
        trackProp(ctx, ret, dur, (t) => {
          ret.rotation.z = t * Math.PI * 3;
          ret.scale.setScalar(t < 0.35 ? 1.8 - (t / 0.35) * 0.8 : 1);
          (ret.material as THREE.MeshBasicMaterial).opacity = t > 0.78 ? Math.max(0, (1 - t) / 0.22) : 0.92;
        });
      }

      if (spec.variant === 'tigerClaw') {
        for (let i = -1; i <= 1; i += 1) {
          const slash = new THREE.Mesh(
            new THREE.BoxGeometry(0.06, 0.04, 1.35),
            new THREE.MeshBasicMaterial({ color: spec.primaryHex, transparent: true, opacity: 0.92 }),
          );
          slash.position.copy(ctx.actorPos).add(new THREE.Vector3(i * 0.24, 0.95, 0));
          slash.rotation.y = Math.PI * 0.2 * i;
          trackProp(ctx, slash, dur, (t) => {
            slash.scale.z = Math.sin(t * Math.PI);
            (slash.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t);
          });
        }
        break;
      }

      for (let i = 0; i < n; i += 1) {
        const bolt = new THREE.Mesh(
          new THREE.ConeGeometry(0.14, 0.78, 6),
          new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? spec.primaryHex : spec.secondaryHex }),
        );
        bolt.rotation.x = Math.PI / 2;
        const wrap = new THREE.Group();
        wrap.add(bolt);
        wrap.position.copy(ctx.actorPos).setY(1.0);
        const startLag = i * 0.16;
        let hit = false;
        trackProp(ctx, wrap, dur, (t) => {
          const p = Math.max(0, Math.min(1, (t - startLag) / Math.max(0.25, 1 - startLag)));
          if (spec.variant === 'skyHoming') {
            wrap.position.lerpVectors(ctx.actorPos.clone().setY(1.0), endPos.clone().setY(1.0), p);
            wrap.position.y += Math.sin(p * Math.PI) * 2.4;
          } else {
            wrap.position.lerpVectors(ctx.actorPos.clone().setY(1.0), endPos.clone().setY(1.0), p);
            wrap.position.y += Math.sin(p * Math.PI) * 0.65;
            wrap.position.x += Math.sin(p * Math.PI) * (i === 0 ? -0.45 : 0.45);
          }
          wrap.lookAt(endPos.clone().setY(1.0));
          if (p >= 0.95 && !hit) {
            hit = true;
            ctx.spawnShockRing(endPos.clone().setY(tableY), spec.primaryHex, 2.5, 0.45);
            emitP(endPos.clone().setY(1.0), spec.primaryHex, 14, 3.8, 0.65, 2.2);
          }
        });
      }
      break;
    }

    case 'mirageDash': {
      if (spec.variant === 'reverseRing') {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(2.75, 0.055, 8, 42),
          new THREE.MeshBasicMaterial({ color: spec.primaryHex, transparent: true, opacity: 0.92 }),
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.set(0, tableY + 0.12, 0);
        trackProp(ctx, ring, dur, (t) => {
          ring.rotation.z = -t * ctx.direction * Math.PI * 3.5;
          ring.scale.setScalar(1 + Math.sin(t * Math.PI) * 0.12);
          (ring.material as THREE.MeshBasicMaterial).opacity = t > 0.7 ? Math.max(0, (1 - t) / 0.3) : 0.9;
        });
      } else if (spec.variant === 'zapDraw') {
        spawnBeamLine(ctx, ctx.actorPos.clone().setY(1.0), ctx.deckPos.clone().setY(tableY + 0.35), spec.primaryHex, dur * 0.6, 0.05);
        ctx.spawnFlyingCard(ctx.cardBackTex, ctx.deckPos.clone().setY(tableY + 0.3), ctx.actorPos.clone().setY(1.0), 1.4, dur * 0.65, 0.1, 0, 0.08);
      } else {
        for (let i = 0; i < 2; i += 1) {
          const ghost = new THREE.Mesh(
            new THREE.CapsuleGeometry(0.24, 0.42, 4, 10),
            new THREE.MeshBasicMaterial({ color: i === 0 ? spec.primaryHex : spec.secondaryHex, transparent: true, opacity: 0.55 }),
          );
          ghost.position.copy(ctx.actorPos).setY(0.95);
          trackProp(ctx, ghost, dur, (t) => {
            const p = Math.min(1, t + i * 0.12);
            ghost.position.x = ctx.actorPos.x + (i === 0 ? -1 : 1) * Math.sin(p * Math.PI) * 0.9;
            ghost.position.y = 0.95 + Math.sin(p * Math.PI) * 0.55;
            (ghost.material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - t);
          });
        }
        emitP(ctx.actorPos.clone().setY(0.95), spec.primaryHex, 14, 3.4, 0.6, 0.6);
      }
      break;
    }

    case 'chainSteal': {
      const endP = ctx.targetId ? ctx.targetPos.clone().setY(1.05) : center;
      const startP = ctx.actorPos.clone().setY(1.05);
      spawnBeamLine(ctx, startP, endP, spec.primaryHex, dur * 0.72, 0.042);

      if (spec.variant === 'trade1For2') {
        ctx.spawnFlyingCard(ctx.cardBackTex, startP, endP, 1.85, dur * 0.42, 0.2);
        ctx.spawnFlyingCard(ctx.cardBackTex, endP, startP, 2.0, dur * 0.48, -0.2, 1, dur * 0.25);
        ctx.spawnFlyingCard(ctx.cardBackTex, endP, startP, 2.2, dur * 0.48, 0.18, -1, dur * 0.35);
      } else if (spec.variant === 'giftReveal') {
        ctx.spawnFlyingCard(ctx.createCardTexture('birthdayGift'), ctx.deckPos.clone().setY(tableY + 0.35), center.clone().setY(1.4), 1.9, dur * 0.45, 0);
        for (const s of ctx.allAliveSeatPositions) {
          if (s.id !== ctx.actorId) {
            ctx.spawnFlyingCard(ctx.cardBackTex, s.pos.clone().setY(1.0), startP, 1.85, dur * 0.5, 0.15, 0, dur * 0.3);
          }
        }
      } else {
        const copies = spec.variant === 'crimsonClaws2' || spec.variant === 'corpseClaws' || spec.variant === 'counterSnap' || spec.variant === 'bypassShield' ? 2 : 1;
        for (let i = 0; i < copies; i += 1) {
          ctx.spawnFlyingCard(ctx.cardBackTex, endP, startP, 1.8 + i * 0.2, dur * 0.55, (i === 0 ? 0.15 : -0.15), 1, i * 0.14);
        }
      }
      ctx.spawnShockRing(endP.clone().setY(tableY), spec.primaryHex, 2.2, 0.5);
      break;
    }

    case 'deckShuffle': {
      if (spec.variant === 'selfCyclone' || spec.variant === 'globalCyclone' || spec.variant === 'defuseRecall') {
        const origins = spec.variant === 'selfCyclone' ? [ctx.actorPos] : ctx.allAliveSeatPositions.map((s) => s.pos);
        const dest = spec.variant === 'defuseRecall' ? ctx.deckPos.clone().setY(tableY + 0.3) : ctx.discardPos.clone().setY(tableY + 0.3);
        const tex = spec.variant === 'defuseRecall' ? ctx.createCardTexture('defuse') : ctx.cardBackTex;
        origins.forEach((p, idx) => {
          ctx.spawnFlyingCard(tex, p.clone().setY(1.0), dest, 1.85, dur * 0.45, idx * 0.25, 2, idx * 0.06);
          if (spec.variant !== 'defuseRecall') {
            ctx.spawnFlyingCard(ctx.cardBackTex, ctx.deckPos.clone().setY(tableY + 0.3), p.clone().setY(1.0), 1.75, dur * 0.45, -idx * 0.2, 0, dur * 0.46 + idx * 0.06);
          }
        });
        ctx.spawnShockRing(center.clone().setY(tableY), spec.primaryHex, 4.8, dur * 0.8);
      } else if (spec.variant === 'potluckArcs' || spec.variant === 'tableVortex') {
        ctx.allAliveSeatPositions.forEach((s, idx) => {
          ctx.spawnFlyingCard(ctx.cardBackTex, s.pos.clone().setY(1.0), ctx.deckPos.clone().setY(tableY + 0.35), 1.9, dur * 0.5, idx * 0.18, 1, idx * 0.1);
        });
      } else {
        // Riffle-shuffle 3D twin half-decks over draw pile
        const grp = new THREE.Group();
        const halfGeo = new THREE.BoxGeometry(0.92, 0.16, 1.3);
        const mL = new THREE.Mesh(halfGeo, new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.45 }));
        const mR = new THREE.Mesh(halfGeo.clone(), new THREE.MeshStandardMaterial({ color: spec.primaryHex, roughness: 0.45 }));
        grp.add(mL, mR);
        grp.position.copy(ctx.deckPos).setY(tableY + 0.38);
        trackProp(ctx, grp, dur, (t) => {
          const split = Math.sin(t * Math.PI);
          mL.position.x = -split * 0.68;
          mR.position.x = split * 0.68;
          mL.position.y = Math.sin(t * Math.PI * 2) * 0.22;
          mR.position.y = Math.cos(t * Math.PI * 2) * 0.22;
          grp.rotation.y = t * Math.PI * 2;
        });
        emitP(ctx.deckPos.clone().setY(tableY + 0.5), spec.primaryHex, 16, 2.8, 0.7, 1.4);
      }
      break;
    }

    case 'cardScan': {
      const scanAnchor = spec.variant === 'inspectTarget' && ctx.targetId ? ctx.targetPos.clone().setY(tableY + 0.55) : ctx.deckPos.clone().setY(tableY + 0.65);
      const count = spec.count ?? 3;
      const grp = new THREE.Group();
      grp.position.copy(scanAnchor);
      const cards: THREE.Mesh[] = [];
      for (let i = 0; i < count; i += 1) {
        const c = makeCardMesh(ctx.cardBackTex, 0.52, 0.74);
        const offset = i - (count - 1) / 2;
        c.position.set(offset * 0.56, 0.25 + Math.abs(offset) * -0.05, 0);
        c.rotation.y = -offset * 0.18;
        cards.push(c);
        grp.add(c);
      }
      const laserBar = new THREE.Mesh(
        new THREE.BoxGeometry(count * 0.58, 0.04, 0.08),
        new THREE.MeshBasicMaterial({ color: spec.secondaryHex, transparent: true, opacity: 0.9 }),
      );
      grp.add(laserBar);
      trackProp(ctx, grp, dur, (t) => {
        const lift = Math.sin(t * Math.PI);
        grp.position.y = scanAnchor.y + lift * 0.45;
        laserBar.position.y = -0.35 + ((t * 2) % 1) * 0.7;
        if (spec.variant === 'swap3' || spec.variant === 'swap5' || spec.variant === 'shareBridge') {
          cards.forEach((c, idx) => {
            const swapPhase = t * Math.PI * 2 + idx * 1.25;
            c.position.z = Math.sin(swapPhase) * 0.34;
          });
        } else if (spec.variant === 'burnFuture5') {
          cards.forEach((c, idx) => {
            if (idx % 2 === 1 && t > 0.45) {
              c.scale.setScalar(Math.max(0.05, 1 - (t - 0.45) * 1.8));
            }
          });
        }
      });
      if (spec.variant === 'shareBridge' && ctx.targetId) {
        spawnBeamLine(ctx, scanAnchor, ctx.targetPos.clone().setY(1.1), spec.primaryHex, dur);
      } else if (spec.variant === 'xrayDeck' || spec.variant === 'xrayLaser') {
        emitP(ctx.deckPos.clone().setY(tableY + 0.45), 0xef4444, 10, 1.8, 0.75, -0.4);
      }
      break;
    }

    case 'deckSlide': {
      const start = ctx.deckPos.clone().setY(tableY + 0.18);
      if (spec.variant === 'figureEight') {
        ctx.spawnFlyingCard(ctx.cardBackTex, start.clone().setY(tableY + 0.45), ctx.discardPos.clone().setY(tableY + 0.3), 1.75, dur * 0.65, 0.2);
        ctx.spawnFlyingCard(ctx.createCardTexture('swapTopBottom'), start, ctx.deckPos.clone().setY(tableY + 0.52), 1.9, dur * 0.72, -0.1, 2, 0.08);
      } else if (spec.variant === 'drawStream5' || spec.variant === 'crimsonRush' || spec.variant === 'overdriveDraw') {
        const n = spec.count ?? 4;
        for (let i = 0; i < n; i += 1) {
          ctx.spawnFlyingCard(ctx.cardBackTex, start.clone().setY(tableY + 0.32), ctx.actorPos.clone().setY(1.0), 1.55, 0.36, i * 0.08, 0, i * 0.12);
        }
        if (spec.variant === 'overdriveDraw') {
          ctx.spawnFlyingCard(ctx.createCardTexture('exploding'), ctx.actorPos.clone().setY(1.1), start, 2.0, 0.48, 0.4, 2, dur * 0.48);
        }
      } else if (spec.variant === 'draw3Put1') {
        for (let i = 0; i < 2; i += 1) {
          ctx.spawnFlyingCard(ctx.cardBackTex, start.clone().setY(tableY + 0.32), ctx.actorPos.clone().setY(1.0), 1.6, 0.45, i * 0.12, 0, i * 0.12);
        }
        ctx.spawnFlyingCard(ctx.cardBackTex, ctx.actorPos.clone().setY(1.05), start, 1.4, 0.48, -0.15, 0, dur * 0.42);
      } else {
        ctx.spawnFlyingCard(ctx.createCardTexture(spec.cardType), start, ctx.actorPos.clone().setY(1.0), 1.55, dur * 0.72, 0.1, 1);
      }
      ctx.spawnShockRing(ctx.deckPos.clone().setY(tableY + 0.05), spec.primaryHex, 2.4, 0.55);
      break;
    }

    case 'crystalShield': {
      const shieldPos = spec.variant === 'nopeX' || spec.variant === 'shatterNope' || spec.variant === 'fireWallNope' || spec.variant === 'empCrush'
        ? center.clone().setY(1.25)
        : ctx.actorPos.clone().setY(1.15);

      if (spec.variant === 'goldenCrown') {
        const crown = new THREE.Group();
        for (let i = 0; i < 6; i += 1) {
          const a = (i / 6) * Math.PI * 2;
          const m = makeCardMesh(ctx.cardBackTex, 0.32, 0.46);
          m.position.set(Math.cos(a) * 0.72, 0.25, Math.sin(a) * 0.72);
          m.rotation.y = -a + Math.PI / 2;
          crown.add(m);
        }
        crown.position.copy(ctx.actorPos).setY(1.4);
        trackProp(ctx, crown, dur, (t) => {
          crown.rotation.y = t * Math.PI * 3;
          crown.position.y = 1.75 - Math.sin(t * Math.PI) * 0.35;
        });
        break;
      }

      const geo = spec.variant === 'hexMirror'
        ? new THREE.CircleGeometry(0.95, 6)
        : spec.variant === 'amberShell' || spec.variant === 'empCrush'
          ? new THREE.SphereGeometry(0.92, 16, 12)
          : new THREE.BoxGeometry(1.45, 1.05, 0.08);
      const mat = new THREE.MeshStandardMaterial({
        color: spec.primaryHex,
        emissive: spec.primaryHex,
        emissiveIntensity: 0.75,
        transparent: true,
        opacity: 0.72,
        roughness: 0.15,
        metalness: 0.35,
        side: THREE.DoubleSide,
      });
      const shield = new THREE.Mesh(geo, mat);
      shield.position.copy(shieldPos);
      if (ctx.actorId && ctx.targetId && spec.variant === 'hexMirror') {
        shield.lookAt(ctx.targetPos.clone().setY(1.25));
        spawnBeamLine(ctx, ctx.actorPos.clone().setY(1.15), ctx.targetPos.clone().setY(1.15), spec.primaryHex, dur * 0.85, 0.055);
      }
      trackProp(ctx, shield, dur, (t) => {
        const pop = t < 0.25 ? 0.4 + (t / 0.25) * 0.75 : 1.15 - (t - 0.25) * 0.2;
        shield.scale.setScalar(pop);
        mat.opacity = t > 0.7 ? Math.max(0, (1 - t) / 0.3) * 0.72 : 0.72;
      });
      ctx.spawnShockRing(shieldPos.clone().setY(tableY), spec.primaryHex, 3.6, dur * 0.75);
      break;
    }

    case 'beastBurst': {
      const origin = spec.variant === 'sonicRoar' || spec.variant === 'fourEmblems' ? center : ctx.actorPos.clone().setY(1.1);
      if (spec.variant === 'aquaClone') {
        const mirror = new THREE.Mesh(
          new THREE.CircleGeometry(0.72, 24),
          new THREE.MeshBasicMaterial({ color: spec.primaryHex, transparent: true, opacity: 0.75, side: THREE.DoubleSide }),
        );
        mirror.rotation.x = -Math.PI / 2;
        mirror.position.copy(ctx.discardPos).setY(tableY + 0.45);
        trackProp(ctx, mirror, dur, (t) => {
          mirror.scale.setScalar(Math.sin(t * Math.PI) * 1.25);
          mirror.rotation.z = t * Math.PI * 2;
        });
      } else if (spec.variant === 'sonicRoar') {
        for (let i = 0; i < 3; i += 1) {
          const r = new THREE.Mesh(
            new THREE.RingGeometry(0.45, 0.62, 28),
            new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? spec.primaryHex : spec.secondaryHex, transparent: true, opacity: 0.88, side: THREE.DoubleSide }),
          );
          r.rotation.x = -Math.PI / 2;
          r.position.copy(ctx.actorPos).setY(tableY + 0.1 + i * 0.16);
          trackProp(ctx, r, dur, (t) => {
            const p = Math.max(0, (t - i * 0.16) / (1 - i * 0.16));
            r.scale.setScalar(0.6 + p * 4.2);
            (r.material as THREE.MeshBasicMaterial).opacity = p > 0 ? Math.max(0, 1 - p) : 0;
          });
        }
        ctx.addCameraShake(0.42, 0.14);
      } else if (spec.variant === 'fourEmblems') {
        const ring = new THREE.Group();
        const emblemColors = [0xef4444, 0x818cf8, 0x22c55e, 0xfacc15];
        for (let i = 0; i < 4; i += 1) {
          const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), new THREE.MeshBasicMaterial({ color: emblemColors[i] }));
          const a = (i / 4) * Math.PI * 2;
          orb.position.set(Math.cos(a) * 0.95, 0, Math.sin(a) * 0.95);
          ring.add(orb);
        }
        ring.position.copy(center).setY(tableY + 0.75);
        trackProp(ctx, ring, dur, (t) => {
          ring.rotation.y = t * Math.PI * 4;
          ring.scale.setScalar(Math.sin(t * Math.PI) * 1.15);
        });
      } else {
        ctx.spawnShockRing(origin.clone().setY(tableY), spec.primaryHex, 2.8, dur * 0.75);
        emitP(origin, spec.primaryHex, 18, 3.4, 0.7, 1.8);
        emitP(origin, spec.secondaryHex, 12, 3.0, 0.7, 1.8);
      }
      break;
    }

    case 'iceAndCurse': {
      const targetAnchor = ctx.targetId ? ctx.targetPos : ctx.actorPos;
      if (spec.variant === 'icePrison') {
        const grp = new THREE.Group();
        const shardGeo = new THREE.ConeGeometry(0.24, 1.35, 5);
        for (let i = 0; i < 6; i += 1) {
          const a = (i / 6) * Math.PI * 2;
          const m = new THREE.Mesh(
            shardGeo.clone(),
            new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.45, transparent: true, opacity: 0.65, roughness: 0.1 }),
          );
          m.position.set(Math.cos(a) * 0.62, 0.55, Math.sin(a) * 0.62);
          m.rotation.z = Math.cos(a) * 0.25;
          m.rotation.x = -Math.sin(a) * 0.25;
          grp.add(m);
        }
        shardGeo.dispose();
        grp.position.copy(targetAnchor).setY(tableY);
        trackProp(ctx, grp, dur, (t) => {
          grp.scale.setScalar(t < 0.35 ? t / 0.35 : 1 - (t - 0.35) * 0.2);
          grp.rotation.y = t * 0.8;
        });
        emitP(targetAnchor.clone().setY(1.1), 0xe0f2fe, 22, 3.6, 0.85, 2.2);
      } else if (spec.variant === 'spotlightReveal') {
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(1.1, 3.2, 20, 1, true),
          new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false }),
        );
        cone.position.copy(targetAnchor).setY(2.1);
        trackProp(ctx, cone, dur, (t) => {
          (cone.material as THREE.MeshBasicMaterial).opacity = Math.sin(t * Math.PI) * 0.36;
          cone.rotation.y = t * Math.PI * 2;
        });
      } else if (spec.variant === 'portalSwap') {
        const destPos = ctx.target2Pos ?? ctx.targetPos;
        for (const pt of [ctx.actorPos, destPos]) {
          ctx.spawnShockRing(pt.clone().setY(tableY + 0.08), spec.primaryHex, 2.4, dur * 0.75);
        }
        ctx.spawnFlyingCard(ctx.cardBackTex, ctx.actorPos.clone().setY(1.0), destPos.clone().setY(1.0), 2.1, dur * 0.65, 0.2, 1);
        ctx.spawnFlyingCard(ctx.cardBackTex, destPos.clone().setY(1.0), ctx.actorPos.clone().setY(1.0), 1.8, dur * 0.65, -0.2, -1);
      } else if (spec.variant === 'twinFuseWipe') {
        const destPos = ctx.targetPos;
        spawnBeamLine(ctx, ctx.actorPos.clone().setY(0.95), destPos.clone().setY(0.95), 0xef4444, dur * 0.55);
        emitP(ctx.actorPos.clone().setY(1.0), spec.primaryHex, 16, 4.0, 0.8, 2.5);
        emitP(destPos.clone().setY(1.0), spec.secondaryHex, 16, 4.0, 0.8, 2.5);
      } else {
        ctx.spawnShockRing(targetAnchor.clone().setY(tableY + 0.06), spec.primaryHex, 2.6, dur * 0.7);
        emitP(targetAnchor.clone().setY(1.1), spec.primaryHex, 20, 3.2, 0.8, 1.5);
      }
      break;
    }

    case 'spiritRevive': {
      const deadList = spec.variant === 'massAll' && ctx.deadSeatPositions.length > 0
        ? ctx.deadSeatPositions
        : [{ id: ctx.targetId ?? ctx.actorId, pos: ctx.targetId ? ctx.targetPos : ctx.actorPos }];
      for (const d of deadList) {
        ctx.spawnShockRing(d.pos.clone().setY(tableY), spec.primaryHex, 3.2, dur * 0.8);
        emitP(d.pos.clone().setY(0.8), spec.primaryHex, 20, 3.8, 0.95, -1.5);
      }
      if (spec.variant === 'feedStreams') {
        for (const s of ctx.allAliveSeatPositions) {
          spawnBeamLine(ctx, s.pos.clone().setY(1.0), (ctx.targetId ? ctx.targetPos : center).clone().setY(1.0), spec.primaryHex, dur * 0.72, 0.035);
        }
      } else if (spec.variant === 'ghostClaw') {
        spawnBeamLine(ctx, ctx.actorPos.clone().setY(0.55), ctx.targetPos.clone().setY(1.05), spec.primaryHex, dur * 0.68, 0.085);
      }
      break;
    }

    case 'skyInferno': {
      if (spec.variant === 'hourglassPulse') {
        const hg = new THREE.Group();
        const coneGeo = new THREE.ConeGeometry(0.45, 0.65, 16, 1, true);
        const mTop = new THREE.Mesh(coneGeo, new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xd97706, emissiveIntensity: 0.65, transparent: true, opacity: 0.78, side: THREE.DoubleSide }));
        mTop.position.y = 0.34;
        mTop.rotation.x = Math.PI;
        const mBot = new THREE.Mesh(coneGeo.clone(), new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.7, transparent: true, opacity: 0.78, side: THREE.DoubleSide }));
        mBot.position.y = -0.34;
        hg.add(mTop, mBot);
        hg.position.copy(center).setY(tableY + 1.25);
        trackProp(ctx, hg, dur, (t) => {
          hg.rotation.z = t < 0.3 ? (t / 0.3) * Math.PI : Math.PI;
          hg.rotation.y = t * Math.PI * 2;
          hg.scale.setScalar(Math.sin(t * Math.PI) * 1.15);
        });
      } else {
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.55, 0.85, 4.2, 16, 1, true),
          new THREE.MeshBasicMaterial({ color: spec.primaryHex, transparent: true, opacity: 0.7, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
        );
        pillar.position.copy(ctx.deckPos).setY(tableY + 1.9);
        trackProp(ctx, pillar, dur, (t) => {
          pillar.rotation.y = t * Math.PI * 4;
          (pillar.material as THREE.MeshBasicMaterial).opacity = Math.sin(t * Math.PI) * 0.75;
        });
        emitP(ctx.deckPos.clone().setY(tableY + 0.5), spec.primaryHex, 26, 4.0, 0.95, -2.0);
      }
      ctx.spawnShockRing(ctx.deckPos.clone().setY(tableY + 0.05), spec.primaryHex, 4.4, dur * 0.8);
      break;
    }

    case 'gambleDice': {
      const diceVals = ctx.fxMeta?.dice && ctx.fxMeta.dice.length > 0
        ? ctx.fxMeta.dice
        : spec.variant === 'duelDice' ? [6, 3] : [5];
      const isWin = ctx.fxMeta?.won ?? diceVals[0] >= 4;
      const bodyHex = spec.variant === 'bronze' ? 0xb45309 : spec.variant === 'silver' ? 0xcbd5e1 : 0x991b1b;
      const borderHex = spec.variant === 'silver' ? '#ffffff' : '#fde047';

      let phase2Done = false;
      diceVals.forEach((faceVal, idx) => {
        const die = createDieMesh(bodyHex, '#ffffff', borderHex, spec.variant === 'silver' ? 0.48 : 0.42);
        const startPos = idx === 0 ? ctx.actorPos.clone().setY(1.35) : ctx.targetPos.clone().setY(1.35);
        const landPos = diceVals.length === 1
          ? center.clone().setY(tableY + 0.24)
          : center.clone().add(new THREE.Vector3(idx === 0 ? -0.58 : 0.58, 0.24, 0)).setY(tableY + 0.24);
        const targetRot = getDieTopRotation(faceVal);

        trackProp(ctx, die, dur, (t) => {
          if (t < 0.58) {
            const p = t / 0.58;
            die.position.lerpVectors(startPos, landPos, Math.min(1, p * 1.15));
            const bounce = Math.abs(Math.sin(p * Math.PI * 2.5)) * (1 - p) * 1.25;
            die.position.y = landPos.y + bounce;
            die.rotation.set(
              targetRot.x + (1 - p) * Math.PI * 6,
              (1 - p) * Math.PI * (idx === 0 ? 5 : -5),
              targetRot.z + (1 - p) * Math.PI * 4,
            );
          } else {
            die.position.copy(landPos);
            die.rotation.set(targetRot.x, 0, targetRot.z);
            if (!phase2Done && idx === 0) {
              phase2Done = true;
              ctx.spawnShockRing(landPos.clone().setY(tableY + 0.04), isWin ? 0xfacc15 : 0xef4444, 3.2, 0.55);
              emitP(landPos, isWin ? 0xfde047 : 0x71717a, 24, 4.0, 0.85, 2.5);
              if (spec.variant === 'magic' && isWin && ctx.targetId) {
                spawnBeamLine(ctx, landPos, ctx.targetPos.clone().setY(1.0), 0xef4444, dur * 0.42);
              }
            }
          }
        });
      });
      break;
    }

    case 'gambleCoin': {
      const coinResult = ctx.fxMeta?.coin ?? 'heads';
      const isHeads = coinResult === 'heads';
      const coin = createCoinMesh(0.45);
      const start = ctx.actorPos.clone().setY(1.3);
      const apexCenter = center.clone().setY(tableY + 0.08);
      let resolved = false;
      trackProp(ctx, coin, dur, (t) => {
        if (t < 0.65) {
          const p = t / 0.65;
          coin.position.lerpVectors(start, apexCenter, p);
          coin.position.y = apexCenter.y + Math.sin(p * Math.PI) * 2.35;
          coin.rotation.x = (isHeads ? 0 : Math.PI) + (1 - p) * Math.PI * 10;
        } else {
          coin.position.copy(apexCenter);
          coin.rotation.set(isHeads ? 0 : Math.PI, 0, 0);
          if (!resolved) {
            resolved = true;
            ctx.addCameraShake(0.4, isHeads ? 0.1 : 0.22);
            ctx.spawnShockRing(apexCenter, isHeads ? 0xfacc15 : 0xef4444, 3.8, 0.65);
            emitP(apexCenter, isHeads ? 0xfde047 : 0xef4444, 28, 4.6, 0.9, 2.8);
          }
        }
      });
      break;
    }

    case 'rpsClash': {
      const rps = ctx.fxMeta?.rps ?? { a: 'rock', b: 'scissors' };
      const pA = createRpsPlaque(rps.a, spec.primaryHex);
      const pB = createRpsPlaque(rps.b, spec.secondaryHex);
      const sA = ctx.actorPos.clone().setY(1.3);
      const sB = (ctx.targetId ? ctx.targetPos : center.clone().add(new THREE.Vector3(0, 0, -2.5))).clone().setY(1.3);
      let clashed = false;
      trackProp(ctx, pA, dur, (t) => {
        const meet = t < 0.5 ? t / 0.5 : 1 - (t - 0.5) * 0.2;
        pA.position.lerpVectors(sA, center.clone().add(new THREE.Vector3(-0.48, 0.55, 0)), meet);
        pA.lookAt(0, 5.5, 8.2);
      });
      trackProp(ctx, pB, dur, (t) => {
        const meet = t < 0.5 ? t / 0.5 : 1 - (t - 0.5) * 0.2;
        pB.position.lerpVectors(sB, center.clone().add(new THREE.Vector3(0.48, 0.55, 0)), meet);
        pB.lookAt(0, 5.5, 8.2);
        if (t >= 0.5 && !clashed) {
          clashed = true;
          ctx.addCameraShake(0.45, 0.16);
          ctx.spawnShockRing(center.clone().setY(tableY + 0.05), 0xfacc15, 3.6, 0.6);
          emitP(center.clone().setY(1.25), 0xfde047, 26, 4.4, 0.85, 2.2);
        }
      });
      break;
    }

    case 'ritualCast': {
      // Act 1: Crystalline rotating rune ring on tea table + converging sacrifice shards
      const runeGroup = new THREE.Group();
      const outerRing = new THREE.Mesh(
        new THREE.RingGeometry(1.75, 1.92, 36),
        new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.88, side: THREE.DoubleSide }),
      );
      outerRing.rotation.x = -Math.PI / 2;
      const innerStar = new THREE.Mesh(
        new THREE.RingGeometry(0.95, 1.08, 6),
        new THREE.MeshBasicMaterial({ color: spec.secondaryHex, transparent: true, opacity: 0.82, side: THREE.DoubleSide }),
      );
      innerStar.rotation.x = -Math.PI / 2;
      runeGroup.add(outerRing, innerStar);
      runeGroup.position.set(0, tableY + 0.04, 0);

      const sacCount = Math.max(1, Math.min(6, ctx.fxMeta?.sacrificeCount ?? 3));
      for (let i = 0; i < sacCount; i += 1) {
        const shard = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.14, 0),
          new THREE.MeshBasicMaterial({ color: 0xe0f2fe }),
        );
        const startS = ctx.actorPos.clone().add(new THREE.Vector3((i - (sacCount - 1) / 2) * 0.25, 1.0, 0));
        trackProp(ctx, shard, dur * 0.48, (t) => {
          shard.position.lerpVectors(startS, center.clone().setY(tableY + 0.5), t);
          shard.rotation.y = t * Math.PI * 4;
          shard.scale.setScalar(1 - t * 0.5);
        });
      }

      trackProp(ctx, runeGroup, dur, (t) => {
        outerRing.rotation.z = t * Math.PI * 1.5;
        innerStar.rotation.z = -t * Math.PI * 2.5;
        const fade = t < 0.15 ? t / 0.15 : t > 0.78 ? Math.max(0, (1 - t) / 0.22) : 1;
        (outerRing.material as THREE.MeshBasicMaterial).opacity = 0.88 * fade;
        (innerStar.material as THREE.MeshBasicMaterial).opacity = 0.82 * fade;
      });

      // Act 2: Variant-specific ritual manifestation
      if (spec.variant === 'decayArrows') {
        const nArrows = Math.max(2, sacCount + 1);
        for (let i = 0; i < nArrows; i += 1) {
          spawnBeamLine(ctx, center.clone().add(new THREE.Vector3((i - 1) * 0.25, 1.6, 0)), ctx.targetPos.clone().setY(1.0), 0xbe123c, dur * 0.65, 0.045);
        }
      } else if (spec.variant === 'tributeBeams') {
        for (const s of ctx.allAliveSeatPositions) {
          if (s.id !== ctx.actorId) {
            spawnBeamLine(ctx, center.clone().setY(1.0), s.pos.clone().setY(1.0), 0xfacc15, dur * 0.72, 0.035);
            ctx.spawnFlyingCard(ctx.cardBackTex, s.pos.clone().setY(1.0), ctx.actorPos.clone().setY(1.0), 1.9, dur * 0.55, 0.1, 1, dur * 0.35);
          }
        }
      } else if (spec.variant === 'soulLink' && ctx.target2Pos) {
        spawnBeamLine(ctx, ctx.targetPos.clone().setY(1.05), ctx.target2Pos.clone().setY(1.05), 0x8b5cf6, dur * 0.88, 0.065);
      } else if (spec.variant === 'ultimateRecall') {
        for (let i = 0; i < 3; i += 1) {
          ctx.spawnFlyingCard(ctx.createCardTexture('ritualUltimate'), ctx.discardPos.clone().setY(tableY + 0.3), ctx.actorPos.clone().setY(1.05), 2.1, dur * 0.55, 0.1 * i, 2, dur * (0.28 + i * 0.08));
        }
      } else {
        ctx.spawnShockRing(center.clone().setY(tableY + 0.06), spec.secondaryHex, 4.8, dur * 0.8);
        emitP(center.clone().setY(1.15), spec.secondaryHex, 24, 3.6, 0.9, -0.6);
      }
      break;
    }

    case 'envDomain': {
      const wave = new THREE.Mesh(
        new THREE.RingGeometry(0.4, 0.75, 42),
        new THREE.MeshBasicMaterial({ color: spec.primaryHex, transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
      );
      wave.rotation.x = -Math.PI / 2;
      wave.position.set(0, tableY + 0.08, 0);
      trackProp(ctx, wave, dur, (t) => {
        wave.scale.setScalar(0.5 + t * 14.0);
        (wave.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t) * 0.85;
      });
      emitP(center.clone().setY(tableY + 0.5), spec.secondaryHex, 26, 4.2, 1.05, -0.8, 1.8);
      ctx.flashSceneLight(spec.primaryHex, 3.8, center);
      break;
    }
  }
}

/**
 * Lightweight persistent tabletop indicators for Active Environment cards,
 * Supreme Order shields, Frozen cages, Exposed spotlights, and Soul Link chains.
 */
export class PersistentTableEffects {
  public readonly group = new THREE.Group();
  private envGroup = new THREE.Group();
  private statusGroup = new THREE.Group();
  private currentEnv: EnvironmentType | null = null;
  private tableSpinMeshes: THREE.Object3D[] = [];
  private dungeonDie: THREE.Mesh | null = null;
  private lastDungeonRollKey = '';
  private silentRingMat: THREE.MeshBasicMaterial | null = null;
  private envRimLightMat: THREE.MeshBasicMaterial | null = null;
  private statusKey = '';
  private seatOrbs: Array<{ orb: THREE.Object3D; angle: number }> = [];
  private seatLines: THREE.Mesh[] = [];

  constructor() {
    this.group.name = 'persistent-table-effects';
    this.group.add(this.envGroup, this.statusGroup);
  }

  private rebuildEnvProp(env: EnvironmentType | null, tableY: number): void {
    this.currentEnv = env;
    this.tableSpinMeshes = [];
    this.dungeonDie = null;
    this.silentRingMat = null;
    this.envRimLightMat = null;
    while (this.envGroup.children.length > 0) {
      const ch = this.envGroup.children[0];
      this.envGroup.remove(ch);
      disposeObjectTree(ch);
    }
    if (!env) return;

    const addRing = (radius: number, thick: number, color: number, y: number, x = 0, z = 0, opacity = 0.55) => {
      const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false });
      const mesh = new THREE.Mesh(new THREE.RingGeometry(radius, radius + thick, 40), m);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, y, z);
      this.envGroup.add(mesh);
      return { mesh, mat: m };
    };

    switch (env) {
      case 'envBottomDraw': {
        addRing(0.65, 0.25, 0x0ea5e9, tableY + 0.02, -0.95, -0.35, 0.55);
        break;
      }
      case 'envOpenTop': {
        const ring = addRing(0.75, 0.05, 0xa855f7, tableY + 0.58, -0.95, -0.35, 0.72).mesh;
        this.tableSpinMeshes.push(ring);
        break;
      }
      case 'envSilentValley': {
        const { mat } = addRing(3.48, 0.09, 0x10b981, tableY + 0.02, 0, 0, 0.58);
        this.silentRingMat = mat;
        break;
      }
      case 'envFrozenSanctum': {
        addRing(3.48, 0.08, 0x38bdf8, tableY + 0.02, 0, 0, 0.48);
        const geo = new THREE.ConeGeometry(0.11, 0.34, 5);
        for (let i = 0; i < 8; i += 1) {
          const a = (i / 8) * Math.PI * 2;
          const crystal = new THREE.Mesh(
            geo.clone(),
            new THREE.MeshStandardMaterial({ color: 0xbae6fd, emissive: 0x0284c7, emissiveIntensity: 0.4, transparent: true, opacity: 0.7 }),
          );
          crystal.position.set(Math.cos(a) * 3.5, tableY + 0.14, Math.sin(a) * 3.5);
          this.envGroup.add(crystal);
        }
        geo.dispose();
        break;
      }
      case 'envHandLimit': {
        addRing(3.48, 0.08, 0xf59e0b, tableY + 0.02, 0, 0, 0.52);
        const pipGeo = new THREE.SphereGeometry(0.08, 8, 8);
        for (let i = 0; i < 5; i += 1) {
          const a = -0.35 + i * 0.175;
          const pip = new THREE.Mesh(pipGeo.clone(), new THREE.MeshBasicMaterial({ color: 0xfde047 }));
          pip.position.set(Math.sin(a) * 3.4, tableY + 0.1, Math.cos(a) * 3.4);
          this.envGroup.add(pip);
        }
        pipGeo.dispose();
        break;
      }
      case 'envShuffleOnDraw': {
        const swirl = addRing(0.75, 0.12, 0x8b5cf6, tableY + 0.03, -0.95, -0.35, 0.68).mesh;
        this.tableSpinMeshes.push(swirl);
        break;
      }
      case 'envDiscardTax': {
        const { mat } = addRing(0.72, 0.1, 0xe11d48, tableY + 0.02, 0.95, 0.35, 0.65);
        this.envRimLightMat = mat;
        break;
      }
      case 'envTripleDraw': {
        const { mat } = addRing(0.82, 0.08, 0xfacc15, tableY + 0.03, -0.95, -0.35, 0.72);
        this.envRimLightMat = mat;
        break;
      }
      case 'envEndlessDungeon': {
        addRing(3.46, 0.11, 0x991b1b, tableY + 0.02, 0, 0, 0.52);
        this.dungeonDie = createDieMesh(0x7f1d1d, '#fef08a', '#fb923c', 0.34);
        this.dungeonDie.position.set(0, tableY + 0.72, 0);
        this.envGroup.add(this.dungeonDie);
        break;
      }
    }
  }

  public sync(
    game: PlayerView,
    effectiveEnv: EnvironmentType | null,
    tableY: number,
    seatPosById: Map<string, THREE.Vector3>,
  ): { deckLiftY: number } {
    if (effectiveEnv !== this.currentEnv) {
      this.rebuildEnvProp(effectiveEnv, tableY);
    }

    if (this.silentRingMat) {
      this.silentRingMat.opacity = (game.turnActionCardsPlayed ?? 0) >= 1 ? 0.16 : 0.62;
    }

    if (this.dungeonDie && game.dungeonRoll) {
      const k = `${game.dungeonRoll.playerId}|${game.dungeonRoll.roll}`;
      if (k !== this.lastDungeonRollKey) {
        this.lastDungeonRollKey = k;
        const r = getDieTopRotation(game.dungeonRoll.roll);
        this.dungeonDie.rotation.set(r.x, 0, r.z);
      }
    }

    // Rebuild lightweight status overlays only when changed
    const nextStatusKey = [
      game.soulLink ? `${game.soulLink.playerIds[0]}-${game.soulLink.playerIds[1]}` : '',
      ...game.players
        .filter((p) => p.alive && (p.frozen || (p.supremeOrderTurns ?? 0) > 0 || (p.exposedRounds ?? 0) > 0 || p.undeadShieldFor))
        .map((p) => `${p.id}:${p.frozen ? 1 : 0}:${p.supremeOrderTurns ?? 0}:${p.exposedRounds ?? 0}:${p.undeadShieldFor ?? ''}`),
    ].join('|');

    if (nextStatusKey !== this.statusKey) {
      this.statusKey = nextStatusKey;
      this.seatOrbs = [];
      this.seatLines = [];
      while (this.statusGroup.children.length > 0) {
        const ch = this.statusGroup.children[0];
        this.statusGroup.remove(ch);
        disposeObjectTree(ch);
      }

      for (const p of game.players) {
        if (!p.alive) continue;
        const pos = seatPosById.get(p.id);
        if (!pos) continue;

        if (p.frozen) {
          const cage = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.95, 0),
            new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.35, transparent: true, opacity: 0.32, roughness: 0.1 }),
          );
          cage.position.set(pos.x, pos.y + 0.85, pos.z);
          this.statusGroup.add(cage);
        }

        if ((p.supremeOrderTurns ?? 0) > 0) {
          const dome = new THREE.Mesh(
            new THREE.SphereGeometry(0.98, 12, 10),
            new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.16, wireframe: true }),
          );
          dome.position.set(pos.x, pos.y + 0.9, pos.z);
          this.statusGroup.add(dome);
          const count = Math.min(5, Math.max(1, p.supremeOrderTurns ?? 1));
          const orbGeo = new THREE.SphereGeometry(0.08, 8, 8);
          for (let i = 0; i < count; i += 1) {
            const orb = new THREE.Mesh(orbGeo.clone(), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
            orb.userData = { cx: pos.x, cy: pos.y + 1.45, cz: pos.z };
            this.statusGroup.add(orb);
            this.seatOrbs.push({ orb, angle: (i / count) * Math.PI * 2 });
          }
          orbGeo.dispose();
        }

        if ((p.exposedRounds ?? 0) > 0) {
          const cone = new THREE.Mesh(
            new THREE.ConeGeometry(0.92, 2.2, 18, 1, true),
            new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }),
          );
          cone.position.set(pos.x, pos.y + 1.65, pos.z);
          this.statusGroup.add(cone);
        }

        if (p.undeadShieldFor) {
          const masterPos = seatPosById.get(p.undeadShieldFor);
          if (masterPos) {
            const start = pos.clone().setY(pos.y + 0.8);
            const end = masterPos.clone().setY(masterPos.y + 0.8);
            const dir = new THREE.Vector3().subVectors(end, start);
            const tether = new THREE.Mesh(
              new THREE.CylinderGeometry(0.02, 0.02, Math.max(0.1, dir.length()), 6),
              new THREE.MeshBasicMaterial({ color: 0x84cc16, transparent: true, opacity: 0.45 }),
            );
            tether.position.copy(start).lerp(end, 0.5);
            tether.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
            this.statusGroup.add(tether);
            this.seatLines.push(tether);
          }
        }
      }

      if (game.soulLink) {
        const pA = seatPosById.get(game.soulLink.playerIds[0]);
        const pB = seatPosById.get(game.soulLink.playerIds[1]);
        if (pA && pB) {
          const start = pA.clone().setY(pA.y + 0.88);
          const end = pB.clone().setY(pB.y + 0.88);
          const dir = new THREE.Vector3().subVectors(end, start);
          const link = new THREE.Mesh(
            new THREE.CylinderGeometry(0.038, 0.038, Math.max(0.1, dir.length()), 8),
            new THREE.MeshBasicMaterial({ color: 0x8b5cf6, transparent: true, opacity: 0.72 }),
          );
          link.position.copy(start).lerp(end, 0.5);
          link.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
          this.statusGroup.add(link);
          this.seatLines.push(link);
        }
      }
    }

    return { deckLiftY: effectiveEnv === 'envBottomDraw' ? 0.14 : 0 };
  }

  public update(elapsed: number, reducedMotion: boolean): void {
    if (reducedMotion) return;
    for (const m of this.tableSpinMeshes) {
      m.rotation.z = elapsed * 0.9;
    }
    if (this.envRimLightMat) {
      this.envRimLightMat.opacity = 0.48 + Math.sin(elapsed * 4.2) * 0.24;
    }
    if (this.dungeonDie) {
      this.dungeonDie.position.y += Math.sin(elapsed * 2.5) * 0.0012;
    }
    for (const entry of this.seatOrbs) {
      const a = entry.angle + elapsed * 1.6;
      const { cx, cy, cz } = entry.orb.userData as { cx: number; cy: number; cz: number };
      entry.orb.position.set(cx + Math.cos(a) * 0.82, cy, cz + Math.sin(a) * 0.82);
    }
    for (const line of this.seatLines) {
      const mat = line.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.45 + 0.28 * Math.sin(elapsed * 3.8);
    }
  }

  public dispose(): void {
    this.rebuildEnvProp(null, 0);
    while (this.statusGroup.children.length > 0) {
      const ch = this.statusGroup.children[0];
      this.statusGroup.remove(ch);
      disposeObjectTree(ch);
    }
  }
}
