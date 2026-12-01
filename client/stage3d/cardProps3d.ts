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
  outcome?: {
    actorBefore?: number;
    actorAfter?: number;
    targetBefore?: number;
    targetAfter?: number;
    discardCount?: number;
    targets?: string[];
  };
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
        if (mat instanceof THREE.ShaderMaterial && mat.uniforms) {
          for (const u of Object.values(mat.uniforms)) {
            if (u?.value instanceof THREE.Texture) {
              u.value.dispose();
            }
          }
        }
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

// =============================================================================
// REUSABLE GLSL SHADER MATERIALS (Node & WebGL2/WebGL1 safe)
// =============================================================================

function createFireballShaderMat(coreHex: number, rimHex: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 1 },
      uBoil: { value: 1 },
      uCoreColor: { value: new THREE.Color(coreHex) },
      uRimColor: { value: new THREE.Color(rimHex) },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      uniform float uTime;
      uniform float uBoil;
      void main() {
        vUv = uv;
        vLocalPos = position;
        float disp = sin(position.x * 7.0 + uTime * 11.0) * cos(position.y * 7.0 - uTime * 9.0) * sin(position.z * 7.0 + uTime * 8.0);
        vec3 displaced = position + normal * (disp * 0.085 * uBoil);
        vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uCoreColor;
      uniform vec3 uRimColor;

      float hash3(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }
      float vnoise(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash3(i + vec3(0,0,0)), hash3(i + vec3(1,0,0)), f.x),
              mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x),
              mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y),
          f.z
        );
      }
      float fbm(vec3 p) {
        float v = 0.0;
        float a = 0.55;
        for (int i = 0; i < 3; i++) {
          v += a * vnoise(p);
          p = p * 2.05 + vec3(0.4, -uTime * 1.4, 0.2);
          a *= 0.5;
        }
        return v;
      }
      void main() {
        float n = fbm(vLocalPos * 3.8 + vec3(0.0, -uTime * 2.4, uTime * 0.9));
        float rim = pow(1.0 - max(0.0, dot(normalize(vNormal), normalize(vViewDir))), 1.7);
        float heat = clamp(n * 1.25 - rim * 0.38, 0.0, 1.0);
        vec3 hotWhite = vec3(1.0, 0.97, 0.82);
        vec3 charDark = vec3(0.14, 0.04, 0.03);
        vec3 col = mix(charDark, uRimColor, smoothstep(0.12, 0.45, heat));
        col = mix(col, uCoreColor, smoothstep(0.42, 0.72, heat));
        col = mix(col, hotWhite, smoothstep(0.75, 0.98, heat));
        float alpha = smoothstep(0.08, 0.36, heat + (1.0 - rim) * 0.35) * uOpacity;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
      }
    `,
  });
}

function createVortexShaderMat(innerHex: number, outerHex: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 1 },
      uInner: { value: new THREE.Color(innerHex) },
      uOuter: { value: new THREE.Color(outerHex) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uInner;
      uniform vec3 uOuter;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        float ang = atan(p.y, p.x);
        float arms = 0.5 + 0.5 * sin(ang * 5.0 - r * 11.0 + uTime * 9.0);
        float arms2 = 0.5 + 0.5 * cos(ang * 3.0 - r * 7.0 + uTime * 6.0);
        float mask = smoothstep(0.14, 0.32, r) * (1.0 - smoothstep(0.68, 1.0, r));
        float streak = mix(arms, arms2, 0.45);
        vec3 col = mix(uInner, uOuter, clamp(r * 0.9, 0.0, 1.0)) * (0.65 + streak * 0.85);
        float alpha = mask * (0.35 + streak * 0.65) * uOpacity;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

function createIceCrystalShaderMat(tintHex: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.78 },
      uTint: { value: new THREE.Color(tintHex) },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uTint;
      void main() {
        float fresnel = pow(1.0 - max(0.0, dot(normalize(vNormal), normalize(vViewDir))), 2.1);
        float glint = pow(max(0.0, sin((vUv.x * 8.0 + vUv.y * 10.0) + uTime * 2.2)), 6.0);
        vec3 frostWhite = vec3(0.92, 0.98, 1.0);
        vec3 col = mix(uTint * 0.75, frostWhite, clamp(fresnel * 0.85 + glint * 0.45, 0.0, 1.0));
        float alpha = clamp(0.28 + fresnel * 0.66 + glint * 0.25, 0.0, 1.0) * uOpacity;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

function createEnergyRibbonShaderMat(primaryHex: number, secondaryHex: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 1 },
      uPrimary: { value: new THREE.Color(primaryHex) },
      uSecondary: { value: new THREE.Color(secondaryHex) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uPrimary;
      uniform vec3 uSecondary;
      void main() {
        float across = 1.0 - abs(vUv.y - 0.5) * 2.0;
        float core = pow(clamp(across, 0.0, 1.0), 1.8);
        float along = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.72, vUv.x);
        float shimmer = 0.75 + 0.25 * sin(vUv.x * 16.0 - uTime * 14.0);
        vec3 col = mix(uSecondary, uPrimary, vUv.x) + vec3(0.35) * pow(core, 3.0);
        gl_FragColor = vec4(col, core * along * shimmer * uOpacity);
      }
    `,
  });
}

function createShieldGlassShaderMat(primaryHex: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.82 },
      uCrack: { value: 0 },
      uColor: { value: new THREE.Color(primaryHex) },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      uniform float uTime;
      uniform float uOpacity;
      uniform float uCrack;
      uniform vec3 uColor;
      void main() {
        float fresnel = pow(1.0 - max(0.0, dot(normalize(vNormal), normalize(vViewDir))), 1.85);
        float grid = smoothstep(0.92, 0.99, abs(sin((vUv.x + vUv.y * 0.6) * 20.0)) + abs(sin((vUv.x - vUv.y * 0.6) * 20.0)) * 0.5);
        vec2 p = vUv - 0.5;
        float ang = atan(p.y, p.x);
        float crackLine = smoothstep(0.94, 0.995, abs(sin(ang * 7.0 + length(p) * 14.0))) * uCrack;
        vec3 col = mix(uColor, vec3(1.0), clamp(fresnel * 0.65 + grid * 0.35 + crackLine, 0.0, 1.0));
        float alpha = clamp(0.24 + fresnel * 0.62 + grid * 0.2 + crackLine * 0.5, 0.0, 1.0) * uOpacity;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

function createSoulChainShaderMat(primaryHex: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.9 },
      uColor: { value: new THREE.Color(primaryHex) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uColor;
      void main() {
        float links = pow(0.5 + 0.5 * sin(vUv.x * 28.0 - uTime * 8.0), 2.2);
        float pulse = 0.55 + 0.45 * sin(vUv.x * 8.0 - uTime * 5.0);
        vec3 col = mix(uColor, vec3(0.96, 0.98, 1.0), links * 0.55);
        float alpha = (0.35 + links * 0.65) * pulse * uOpacity;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

function createRuneCircleShaderMat(primaryHex: number, secondaryHex: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.92 },
      uPrimary: { value: new THREE.Color(primaryHex) },
      uSecondary: { value: new THREE.Color(secondaryHex) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uPrimary;
      uniform vec3 uSecondary;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        float ang = atan(p.y, p.x);
        float ringOuter = exp(-abs(r - 0.92) * 34.0);
        float ringMid = exp(-abs(r - 0.66) * 36.0);
        float ringInner = exp(-abs(r - 0.36) * 30.0);
        float ticks = smoothstep(0.84, 0.98, abs(sin(ang * 12.0 + uTime * 1.4))) * smoothstep(0.67, 0.72, r) * (1.0 - smoothstep(0.88, 0.92, r));
        float starA = exp(-abs(cos(ang * 3.0 + uTime * 1.1) * r - 0.44) * 20.0) * step(r, 0.68);
        float glow = clamp(ringOuter + ringMid * 0.9 + ringInner * 0.8 + ticks * 0.95 + starA * 0.75, 0.0, 1.0);
        vec3 col = mix(uSecondary, uPrimary, clamp(ringOuter + ticks, 0.0, 1.0));
        gl_FragColor = vec4(col, glow * uOpacity * (1.0 - smoothstep(0.95, 1.0, r)));
      }
    `,
  });
}

// =============================================================================
// CALLOUTS, DICE, COINS, ROCK-PAPER-SCISSORS & CURVED RIBBONS
// =============================================================================

function resolveDynamicCallout(
  ctx: CardChoreographyContext,
  spec: CardChoreographySpec,
): string {
  if (spec.effectKind === 'gambleDice') {
    const diceVals = ctx.fxMeta?.dice;
    const isWin = ctx.fxMeta?.won;
    if (!diceVals?.length || isWin === undefined) return spec.stampText;
    if (spec.variant === 'magic') {
      const f = diceVals[0];
      return `${f >= 4 ? 'TÀI' : 'XỈU'}: ${f} · ${isWin ? 'THẮNG!' : 'THUA!'}`;
    }
    if (spec.variant === 'duelDice' && diceVals.length >= 2) {
      return `CƯỢC: ${diceVals[0]} vs ${diceVals[1]}${diceVals[0] === diceVals[1] ? ' · HÒA' : ''}`;
    }
    return `XÚC XẮC: ${diceVals[0]} · ${isWin ? 'THẮNG!' : 'THUA!'}`;
  }
  if (spec.effectKind === 'gambleCoin') {
    if (!ctx.fxMeta?.coin) return spec.stampText;
    const isHeads = ctx.fxMeta.coin === 'heads';
    return isHeads ? '★ NGỬA · GỠ BOM!' : '✕ SẤP · NỔ TUNG!';
  }
  if (spec.effectKind === 'rpsClash' && ctx.fxMeta?.rps) {
    const mapLabel = (c: 'rock' | 'paper' | 'scissors') =>
      c === 'rock' ? 'BÚA' : c === 'paper' ? 'BAO' : 'KÉO';
    return `${mapLabel(ctx.fxMeta.rps.a)} vs ${mapLabel(ctx.fxMeta.rps.b)}`;
  }
  if (spec.effectKind === 'ritualCast' && ctx.fxMeta?.sacrificeCount !== undefined) {
    const sacCount = ctx.fxMeta.sacrificeCount;
    return `${ctx.displayLabel ?? spec.stampText} · HIẾN TẾ x${sacCount}`;
  }
  return ctx.displayLabel ?? spec.stampText;
}

/** Snappy rise -> sustained hold plateau -> smooth fade so 3D card props stay legible at full size. */
function holdEnvelope(t: number, rise = 0.16, holdEnd = 0.78): number {
  if (t <= 0 || t >= 1) return 0;
  if (t < rise) {
    const u = t / rise;
    return 1 - Math.pow(1 - u, 3);
  }
  if (t <= holdEnd) return 1;
  return Math.max(0, 1 - (t - holdEnd) / Math.max(0.02, 1 - holdEnd));
}

/** Sleek modern faction-accented callout pill floating clearly ABOVE props & HTML HUD. */
export function spawnModernCallout(
  ctx: CardChoreographyContext,
  text: string,
  pos: THREE.Vector3,
  primaryHex: number,
  accentCss: string,
  durationSec = 1.25,
): void {
  const hexStr = `#${primaryHex.toString(16).padStart(6, '0')}`;
  const tex = makeCanvasTexture(512, 112, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.beginPath();
    c.roundRect(16, 16, w - 32, h - 32, 28);
    const bg = c.createLinearGradient(0, 16, 0, h - 16);
    bg.addColorStop(0, 'rgba(9, 13, 28, 0.96)');
    bg.addColorStop(1, 'rgba(2, 6, 23, 0.92)');
    c.fillStyle = bg;
    c.fill();
    c.lineWidth = 4;
    c.strokeStyle = hexStr;
    c.stroke();

    c.font = '800 34px "Be Vietnam Pro", system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = accentCss;
    c.shadowColor = hexStr;
    c.shadowBlur = 10;
    c.fillText(text, w / 2, h / 2 + 1, w - 68);
  });

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.renderOrder = 999;
  sprite.position.copy(pos);
  sprite.scale.set(2.05, 0.48, 1);

  const startY = pos.y;
  trackProp(ctx, sprite, durationSec, (t) => {
    const env = holdEnvelope(t, 0.12, 0.8);
    const ease = 1 - Math.pow(1 - Math.min(1, t * 1.4), 3);
    sprite.position.y = startY + ease * 0.22;
    const pop = t < 0.14 ? 0.65 + (t / 0.14) * 0.42 : t < 0.24 ? 1.07 - ((t - 0.14) / 0.1) * 0.07 : 1;
    sprite.scale.set(2.05 * pop, 0.48 * pop, 1);
    mat.opacity = env;
  });
}

function makeCardMesh(tex: THREE.Texture, width = 0.78, height = 1.1): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(width, height);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    side: THREE.DoubleSide,
    roughness: 0.35,
    metalness: 0.08,
  });
  return new THREE.Mesh(geo, mat);
}

/** 3D textured half-deck or full-deck block using cardBackTex on top for Shuffle / DrawBottom / DigDeeper. */
function createDeckStackMesh(cardBackTex: THREE.Texture, w = 1.05, h = 0.22, d = 1.45): THREE.Mesh {
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55 });
  const topMat = new THREE.MeshStandardMaterial({ map: cardBackTex, roughness: 0.36, metalness: 0.08 });
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [edgeMat, edgeMat.clone(), topMat, edgeMat.clone(), edgeMat.clone(), edgeMat.clone()]);
}

/** Sculpted split stone gravestone with skull seal + glowing fissure core for GraveRobber. */
function createGravestoneGroup(glowHex: number): {
  group: THREE.Group;
  leftHalf: THREE.Group;
  rightHalf: THREE.Group;
  core: THREE.Mesh;
} {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.82, metalness: 0.12 });
  const trimMat = new THREE.MeshStandardMaterial({ color: glowHex, emissive: glowHex, emissiveIntensity: 0.55, roughness: 0.35 });

  const leftHalf = new THREE.Group();
  const lSlab = new THREE.Mesh(new THREE.BoxGeometry(0.48, 1.32, 0.26), stoneMat);
  lSlab.position.set(-0.26, 0.66, 0);
  const lCap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.26, 12, 1, false, 0, Math.PI), stoneMat.clone());
  lCap.rotation.x = Math.PI / 2;
  lCap.rotation.z = Math.PI / 2;
  lCap.position.set(-0.26, 1.32, 0);
  leftHalf.add(lSlab, lCap);

  const rightHalf = new THREE.Group();
  const rSlab = new THREE.Mesh(new THREE.BoxGeometry(0.48, 1.32, 0.26), stoneMat.clone());
  rSlab.position.set(0.26, 0.66, 0);
  const rCap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.26, 12, 1, false, 0, Math.PI), stoneMat.clone());
  rCap.rotation.x = Math.PI / 2;
  rCap.rotation.z = -Math.PI / 2;
  rCap.position.set(0.26, 1.32, 0);
  rightHalf.add(rSlab, rCap);

  const core = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.15, 0.18), trimMat);
  core.position.set(0, 0.65, 0);
  group.add(leftHalf, rightHalf, core);
  return { group, leftHalf, rightHalf, core };
}

/** 3-prong glowing spectral or crimson claw slash fan. */
function createClawGroup(color: number, scale = 1.25): THREE.Group {
  const g = new THREE.Group();
  for (let i = -1; i <= 1; i += 1) {
    const blade = new THREE.Mesh(
      new THREE.ConeGeometry(0.14 * scale, 1.45 * scale, 5),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.94 }),
    );
    blade.rotation.x = Math.PI / 2;
    blade.position.set(i * 0.28 * scale, Math.abs(i) * -0.06 * scale, 0);
    g.add(blade);
  }
  return g;
}

/** Floating glowing mystic eye emblem for Future / IllTakeThat / Clairvoyance. */
function createMysticEyeMesh(hex: number, size = 0.78): THREE.Mesh {
  const hexStr = `#${hex.toString(16).padStart(6, '0')}`;
  const tex = makeCanvasTexture(220, 140, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.beginPath();
    c.moveTo(16, h / 2);
    c.quadraticCurveTo(w / 2, 10, w - 16, h / 2);
    c.quadraticCurveTo(w / 2, h - 10, 16, h / 2);
    c.closePath();
    c.fillStyle = 'rgba(15, 23, 42, 0.85)';
    c.fill();
    c.lineWidth = 7;
    c.strokeStyle = hexStr;
    c.stroke();
    c.beginPath();
    c.arc(w / 2, h / 2, 28, 0, Math.PI * 2);
    c.fillStyle = hexStr;
    c.fill();
    c.beginPath();
    c.arc(w / 2, h / 2, 12, 0, Math.PI * 2);
    c.fillStyle = '#020617';
    c.fill();
  });
  return new THREE.Mesh(
    new THREE.PlaneGeometry(size * 1.45, size * 0.92),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false }),
  );
}

/** 3D wrapped gift box with pop-open lid for BirthdayGift. */
function createGiftBoxGroup(): { group: THREE.Group; lid: THREE.Group } {
  const group = new THREE.Group();
  const boxMat = new THREE.MeshStandardMaterial({ color: 0xec4899, roughness: 0.35, metalness: 0.2 });
  const ribMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.45, metalness: 0.65, roughness: 0.2 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.62, 0.84), boxMat);
  const ribA = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.64, 0.16), ribMat);
  const ribB = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.64, 0.88), ribMat.clone());
  const lid = new THREE.Group();
  const lidMesh = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.18, 0.92), boxMat.clone());
  const bow = new THREE.Mesh(new THREE.TorusKnotGeometry(0.18, 0.045, 24, 6), ribMat.clone());
  bow.position.y = 0.16;
  lid.add(lidMesh, bow);
  lid.position.y = 0.38;
  group.add(base, ribA, ribB, lid);
  return { group, lid };
}

/** Glowing golden-purple magnifying lens for InspectHand. */
function createMagnifierGroup(hex: number): THREE.Group {
  const g = new THREE.Group();
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.56, 0.075, 10, 28),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: hex, emissiveIntensity: 0.55, metalness: 0.75, roughness: 0.2 }),
  );
  const glass = new THREE.Mesh(
    new THREE.CircleGeometry(0.52, 24),
    createShieldGlassShaderMat(hex),
  );
  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.065, 0.72, 10),
    new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.55 }),
  );
  handle.position.set(0.48, -0.58, 0);
  handle.rotation.z = 0.65;
  g.add(rim, glass, handle);
  return g;
}

/** 6-sided 3D cube die whose material array shows exact pips 1..6 and lands with targetFace UP (+Y = index 2). */
function createDieMesh(
  bodyColor: number,
  pipColor: string,
  borderColor: string,
  size = 0.54,
): THREE.Mesh {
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
    const tex = makeCanvasTexture(160, 160, (c, w, h) => {
      c.fillStyle = bodyHex;
      c.fillRect(0, 0, w, h);
      c.strokeStyle = borderColor;
      c.lineWidth = 10;
      c.strokeRect(8, 8, w - 16, h - 16);
      c.fillStyle = val === 1 || val === 6 ? '#fbbf24' : pipColor;
      c.shadowColor = 'rgba(0,0,0,0.45)';
      c.shadowBlur = 4;
      for (const [nx, ny] of pipCoords[val]) {
        c.beginPath();
        c.arc(nx * w, ny * h, val === 1 ? 19 : 13, 0, Math.PI * 2);
        c.fill();
      }
    });
    return new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.24,
      metalness: 0.48,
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
function createCoinMesh(radius = 0.5): THREE.Mesh {
  const headsTex = makeCanvasTexture(256, 256, (c, w, h) => {
    c.fillStyle = '#eab308';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#fef08a';
    c.lineWidth = 14;
    c.beginPath();
    c.arc(w / 2, h / 2, w * 0.42, 0, Math.PI * 2);
    c.stroke();
    c.font = 'bold 124px system-ui, sans-serif';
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
    c.font = 'bold 124px system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#fee2e2';
    c.fillText('✕', w / 2, h / 2 + 4);
  });
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0xfde047, metalness: 0.85, roughness: 0.25 });
  const topMat = new THREE.MeshStandardMaterial({ map: headsTex, metalness: 0.72, roughness: 0.26 });
  const botMat = new THREE.MeshStandardMaterial({ map: tailsTex, metalness: 0.72, roughness: 0.26 });
  return new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.075, 32), [edgeMat, topMat, botMat]);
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
    new THREE.PlaneGeometry(0.82, 0.82),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide }),
  );
}

/** Curved catenary TubeGeometry energy tether using SoulChain GLSL shader. */
function spawnCurvedTether(
  ctx: CardChoreographyContext,
  start: THREE.Vector3,
  end: THREE.Vector3,
  color: number,
  duration: number,
  arcLift = 0.72,
  radius = 0.042,
): void {
  const mid = start.clone().lerp(end, 0.5);
  mid.y += arcLift;
  const curve = new THREE.QuadraticBezierCurve3(start.clone(), mid, end.clone());
  const geo = new THREE.TubeGeometry(curve, 24, radius, 8, false);
  const mat = createSoulChainShaderMat(color);
  const mesh = new THREE.Mesh(geo, mat);
  trackProp(ctx, mesh, duration, (t) => {
    mat.uniforms.uTime.value = t * duration * 2.2;
    mat.uniforms.uOpacity.value = Math.sin(t * Math.PI) * 0.95;
  });
}

/** Tapered arched crescent slash ribbon geometry + EnergyRibbon shader. */
function createCrescentSlashMesh(
  radius: number,
  width: number,
  arcAngle: number,
  primaryHex: number,
  secondaryHex: number,
): { mesh: THREE.Mesh; mat: THREE.ShaderMaterial } {
  const segs = 24;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= segs; i += 1) {
    const frac = i / segs;
    const ang = (frac - 0.5) * arcAngle;
    const taper = Math.sin(frac * Math.PI);
    const halfW = width * (0.15 + 0.85 * taper);
    const rIn = radius - halfW * 0.45;
    const rOut = radius + halfW * 0.55;
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    positions.push(c * rIn, 0, s * rIn);
    positions.push(c * rOut, 0, s * rOut);
    uvs.push(frac, 0);
    uvs.push(frac, 1);
    if (i < segs) {
      const b = i * 2;
      indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mat = createEnergyRibbonShaderMat(primaryHex, secondaryHex);
  return { mesh: new THREE.Mesh(geo, mat), mat };
}

/** 3D crystal arrow mesh (shaft + arrowhead + tail fin) for Decay & sniper lances. */
function createCrystalArrowMesh(color: number, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.72,
    roughness: 0.22,
    metalness: 0.35,
  });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.032 * scale, 0.032 * scale, 0.72 * scale, 6), mat);
  shaft.rotation.x = Math.PI / 2;
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.11 * scale, 0.28 * scale, 5), mat.clone());
  head.rotation.x = Math.PI / 2;
  head.position.z = 0.45 * scale;
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18 * scale, 0.025 * scale, 0.18 * scale), mat.clone());
  fin.position.z = -0.32 * scale;
  g.add(shaft, head, fin);
  return g;
}

/** Glowing ✕ / ✕✕ crystalline glass shield texture for Nope & CounterNope. */
function createNopeShieldTexture(symbol: string, borderHex: number): THREE.Texture {
  const borderStr = `#${borderHex.toString(16).padStart(6, '0')}`;
  return makeCanvasTexture(256, 192, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, 'rgba(15, 23, 42, 0.85)');
    g.addColorStop(0.5, 'rgba(30, 41, 59, 0.7)');
    g.addColorStop(1, 'rgba(15, 23, 42, 0.85)');
    c.fillStyle = g;
    c.beginPath();
    c.roundRect(10, 10, w - 20, h - 20, 22);
    c.fill();
    c.lineWidth = 8;
    c.strokeStyle = borderStr;
    c.stroke();

    c.font = '900 92px system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.shadowColor = borderStr;
    c.shadowBlur = 18;
    c.fillStyle = '#fef08a';
    c.fillText(symbol, w / 2, h / 2 + 4);
  });
}

/** Multi-shard translucent glacial crystal cluster using Fresnel IceShader. */
function createGlacialCluster(scale = 1, tintHex = 0x38bdf8): {
  group: THREE.Group;
  mats: THREE.ShaderMaterial[];
} {
  const group = new THREE.Group();
  const mats: THREE.ShaderMaterial[] = [];
  const shardAngles = [0, 1.05, 2.1, 3.15, 4.2, 5.25];
  shardAngles.forEach((a, i) => {
    const h = (0.95 + (i % 3) * 0.25) * scale;
    const mat = createIceCrystalShaderMat(tintHex);
    mats.push(mat);
    const shard = new THREE.Mesh(new THREE.ConeGeometry(0.19 * scale, h, 5), mat);
    shard.position.set(Math.cos(a) * 0.56 * scale, h * 0.45, Math.sin(a) * 0.56 * scale);
    shard.rotation.z = Math.cos(a) * 0.28;
    shard.rotation.x = -Math.sin(a) * 0.28;
    group.add(shard);
  });
  return { group, mats };
}

/** Ticking black-iron round bomb with glowing fuse spark for Defuse & Gamble Coin. */
function createBombProp(scale = 1): {
  group: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  spark: THREE.Mesh;
} {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    emissive: 0xef4444,
    emissiveIntensity: 0.75,
    roughness: 0.32,
    metalness: 0.55,
  });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.32 * scale, 18, 14), bodyMat);
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1 * scale, 0.12 * scale, 0.09 * scale, 10),
    new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.75, roughness: 0.3 }),
  );
  cap.position.y = 0.31 * scale;
  const fuseCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(0, 0.35 * scale, 0),
    new THREE.Vector3(0.16 * scale, 0.54 * scale, 0),
    new THREE.Vector3(0.28 * scale, 0.46 * scale, 0),
  );
  const fuse = new THREE.Mesh(
    new THREE.TubeGeometry(fuseCurve, 10, 0.025 * scale, 6, false),
    new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 }),
  );
  const spark = new THREE.Mesh(
    new THREE.SphereGeometry(0.08 * scale, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xfef08a }),
  );
  spark.position.set(0.28 * scale, 0.46 * scale, 0);
  group.add(body, cap, fuse, spark);
  return { group, bodyMat, spark };
}

function spawnFactionIntro(ctx: CardChoreographyContext, spec: CardChoreographySpec): void {
  const sig = FACTION_SIGNATURES[spec.faction];
  const baseFloor = ctx.actorPos.clone().setY(Math.max(0.55, ctx.deckPos.y + 0.04));
  if (spec.faction === 'noDefuse') {
    ctx.spawnShockRing(baseFloor, sig.primaryHex, 2.4, 0.4);
    ctx.particlePool.emit(ctx.actorPos, sig.primaryHex, ctx.qualityTier === 'low' ? 6 : 16, 3.2, 0.55, -0.8);
    ctx.flashSceneLight(sig.primaryHex, 2.6, ctx.actorPos);
  } else if (spec.faction === 'lowHand') {
    ctx.spawnShockRing(baseFloor, sig.secondaryHex, 2.4, 0.32);
    ctx.particlePool.emit(ctx.actorPos, sig.secondaryHex, ctx.qualityTier === 'low' ? 6 : 14, 4.2, 0.4, 0.2);
    if (spec.hitStopSec && !ctx.reducedMotion) {
      ctx.triggerHitStop(spec.hitStopSec);
    }
  } else if (spec.faction === 'trap') {
    const trapPos = ctx.actorPos.clone().setY(1.2);
    ctx.spawnShockRing(trapPos, sig.primaryHex, 2.1, 0.34);
    ctx.particlePool.emit(trapPos, sig.secondaryHex, ctx.qualityTier === 'low' ? 6 : 14, 3.0, 0.5, 1.5);
  } else if (spec.faction === 'gamble') {
    ctx.flashSceneLight(sig.secondaryHex, 2.5, new THREE.Vector3(0, 1.8, 0));
  } else if (spec.faction === 'environment') {
    ctx.spawnShockRing(new THREE.Vector3(0, ctx.deckPos.y + 0.05, 0), spec.primaryHex, 9.2, 0.9);
  } else if (spec.faction === 'dawn') {
    ctx.spawnShockRing(baseFloor, 0xf59e0b, 2.5, 0.38);
    ctx.particlePool.emit(ctx.actorPos, 0xfef08a, ctx.qualityTier === 'low' ? 6 : 16, 3.4, 0.52, -1.2);
    ctx.flashSceneLight(0xfbbf24, 2.4, ctx.actorPos);
  } else if (spec.faction === 'dusk') {
    ctx.spawnShockRing(baseFloor, 0x818cf8, 2.6, 0.42);
    ctx.particlePool.emit(ctx.actorPos, 0xa78bfa, ctx.qualityTier === 'low' ? 6 : 16, 3.2, 0.56, 0.8);
    ctx.flashSceneLight(0x6366f1, 2.4, ctx.actorPos);
  } else {
    ctx.spawnShockRing(baseFloor, spec.primaryHex, 2.0, 0.34);
    if (spec.hitStopSec && !ctx.reducedMotion) {
      ctx.triggerHitStop(spec.hitStopSec);
    }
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

  const labelPos =
    spec.effectKind === 'bombExplode'
      ? center.clone().setY(1.32)
      : spec.effectKind === 'gambleDice' || spec.effectKind === 'gambleCoin'
        ? center.clone().add(new THREE.Vector3(0, 0, -0.72)).setY(1.95)
        : spec.cameraShot === 'cauldron'
          ? ctx.deckPos.clone().setY(1.96)
          : spec.cameraShot === 'target' && ctx.targetId
            ? ctx.targetPos.clone().setY(2.08)
            : spec.cameraShot === 'wide' || spec.cameraShot === 'duel'
              ? center.clone().setY(2.22)
              : ctx.actorPos.clone().setY(2.12);
  const dynamicCallout = resolveDynamicCallout(ctx, spec);
  spawnModernCallout(ctx, dynamicCallout, labelPos, spec.primaryHex, spec.accentCss, Math.min(1.85, dur * 0.88));

  switch (spec.effectKind) {
    case 'bombExplode': {
      const origin = spec.variant === 'megaWave' ? center.clone() : ctx.actorPos.clone().setY(1.05);
      const scorchMat = new THREE.MeshBasicMaterial({ color: 0x241512, transparent: true, opacity: 0, depthWrite: false });
      const scorch = new THREE.Mesh(new THREE.CircleGeometry(spec.variant === 'megaWave' ? 2.1 : 1.05, 20), scorchMat);
      scorch.rotation.x = -Math.PI / 2;
      scorch.position.copy(origin).setY(tableY + 0.025);
      trackProp(ctx, scorch, dur, (t) => {
        scorchMat.opacity = t < 0.2 ? 0 : 0.42 * Math.min(1, (t - 0.2) * 5) * (1 - t);
      });
      const grp = new THREE.Group();
      const { group: bomb, spark } = createBombProp(1.15);
      const fireMat = createFireballShaderMat(0xf97316, spec.primaryHex);
      const fireball = new THREE.Mesh(new THREE.SphereGeometry(0.62, 24, 18), fireMat);
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const fireCore = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 12), coreMat);
      fireball.add(fireCore);
      fireball.visible = false;
      const smokePuffs: THREE.Mesh[] = [];
      const smokeGeo = new THREE.SphereGeometry(0.28, 10, 8);
      for (let i = 0; i < 6; i += 1) {
        const sm = new THREE.Mesh(
          smokeGeo.clone(),
          new THREE.MeshBasicMaterial({ color: 0x27272a, transparent: true, opacity: 0 }),
        );
        sm.userData.ang = (i / 6) * Math.PI * 2;
        smokePuffs.push(sm);
        grp.add(sm);
      }
      smokeGeo.dispose();
      grp.add(bomb, fireball);
      grp.position.copy(origin);
      let detonated = false;
      trackProp(ctx, grp, dur, (t) => {
        fireMat.uniforms.uTime.value = t * dur;
        if (t < 0.14) {
          const p = t / 0.14;
          bomb.scale.setScalar(0.92 + Math.sin(p * Math.PI * 6) * 0.16);
          spark.scale.setScalar(1.0 + 0.65 * Math.sin(p * 34));
        } else {
          if (!detonated) {
            detonated = true;
            bomb.visible = false;
            fireball.visible = true;
            ctx.addCameraShake(0.65, spec.variant === 'megaWave' ? 0.26 : 0.2);
            ctx.flashSceneLight(0xef4444, ctx.reducedMotion ? 1.3 : 4.2, origin);
            ctx.spawnShockRing(origin.clone().setY(tableY), 0xef4444, spec.variant === 'megaWave' ? 8.2 : 5.6, 0.78);
            emitP(origin, 0xef4444, 34, 5.4, 1.0, 4.8);
            emitP(origin, 0xfacc15, 22, 4.4, 0.85, 3.2);
            if (spec.variant === 'megaWave') {
              for (const s of ctx.allAliveSeatPositions) {
                ctx.spawnShockRing(s.pos.clone().setY(tableY), 0xf97316, 2.8, 0.55);
              }
            }
          }
          const b = (t - 0.14) / 0.86;
          const burstEase = Math.pow(b, 0.42);
          fireball.scale.setScalar(1.1 + burstEase * (ctx.reducedMotion ? 1 : spec.variant === 'megaWave' ? 3.1 : 2.2));
          const fade = b < 0.55 ? 1.0 : Math.max(0, 1 - (b - 0.55) / 0.45);
          fireMat.uniforms.uOpacity.value = fade;
          coreMat.opacity = fade * 0.88;
          fireMat.uniforms.uBoil.value = 1.0 + b * 0.7;
          smokePuffs.forEach((sm, idx) => {
            const ang = sm.userData.ang as number;
            const r = burstEase * (spec.variant === 'megaWave' ? 2.5 : 1.75);
            sm.position.set(Math.cos(ang) * r, burstEase * (1.35 + (idx % 2) * 0.45), Math.sin(ang) * r);
            sm.scale.setScalar(0.75 + burstEase * 1.45);
            (sm.material as THREE.MeshBasicMaterial).opacity = Math.sin(b * Math.PI) * 0.62;
          });
        }
      });
      break;
    }

    case 'implodeHole': {
      const origin = ctx.actorPos.clone().setY(1.1);
      const grp = new THREE.Group();
      const hole = new THREE.Mesh(
        new THREE.SphereGeometry(0.36, 20, 16),
        new THREE.MeshBasicMaterial({ color: 0x05020c }),
      );
      const vortexMat = createVortexShaderMat(spec.secondaryHex, spec.primaryHex);
      const disk = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3), vortexMat);
      disk.rotation.x = -Math.PI * 0.36;
      const streaks: THREE.Mesh[] = [];
      const lineGeo = new THREE.BoxGeometry(0.03, 0.03, 0.52);
      for (let i = 0; i < 8; i += 1) {
        const st = new THREE.Mesh(lineGeo.clone(), new THREE.MeshBasicMaterial({ color: spec.primaryHex, transparent: true, opacity: 0.85 }));
        st.userData.ang = (i / 8) * Math.PI * 2;
        streaks.push(st);
        grp.add(st);
      }
      lineGeo.dispose();
      grp.add(hole, disk);
      grp.position.copy(origin);
      let burst = false;
      trackProp(ctx, grp, dur, (t) => {
        vortexMat.uniforms.uTime.value = t * dur;
        if (t < 0.58) {
          const p = t / 0.58;
          hole.scale.setScalar(0.5 + p * 1.45);
          disk.scale.setScalar(1.35 - p * 0.35);
          streaks.forEach((st) => {
            const a = st.userData.ang as number;
            const d = 1.65 * (1 - p);
            st.position.set(Math.cos(a) * d, Math.sin(a * 2) * 0.35 * (1 - p), Math.sin(a) * d);
            st.lookAt(0, 0, 0);
          });
        } else {
          if (!burst) {
            burst = true;
            ctx.addCameraShake(0.6, 0.22);
            ctx.flashSceneLight(spec.primaryHex, ctx.reducedMotion ? 0.8 : 2.1, origin);
            emitP(origin, spec.primaryHex, 12, 1.0, 0.5, 0);
          }
          const b = (t - 0.58) / 0.42;
          hole.scale.setScalar(Math.max(0.01, 1.95 * (1 - b)));
          disk.scale.setScalar(Math.max(0.05, 1 - b));
          vortexMat.uniforms.uOpacity.value = Math.max(0, 1 - b);
          streaks.forEach((st) => { st.visible = false; });
        }
      });
      break;
    }

    case 'defuseLaser': {
      const grp = new THREE.Group();
      const { group: bomb, bodyMat, spark } = createBombProp(0.95);
      const laserMat = createEnergyRibbonShaderMat(spec.secondaryHex, spec.primaryHex);
      const laser = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 0.24), laserMat);
      laser.position.y = 0.22;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.58, 0.036, 8, 32),
        new THREE.MeshBasicMaterial({ color: spec.primaryHex, transparent: true, opacity: 0.88 }),
      );
      ring.rotation.x = Math.PI / 2;
      grp.add(bomb, laser, ring);
      grp.position.copy(ctx.actorPos).setY(1.0);

      const scroll = new THREE.Group();
      const page = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.72), new THREE.MeshBasicMaterial({ color: 0xffefb8, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }));
      scroll.add(page);
      for (const side of [-1, 1]) {
        const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.82, 8), new THREE.MeshBasicMaterial({ color: spec.primaryHex }));
        roller.position.x = side * 0.48;
        scroll.add(roller);
      }
      scroll.position.copy(ctx.actorPos).add(new THREE.Vector3(0, 1.65, 0.18));
      trackProp(ctx, scroll, dur * 0.76, (t) => {
        scroll.scale.set(Math.max(0.02, holdEnvelope(t, 0.2, 0.82)), 1, 1);
        scroll.rotation.x = -0.25;
      });

      if (spec.variant === 'crimsonRescue' && ctx.targetId) {
        spawnCurvedTether(ctx, ctx.actorPos.clone().setY(1.1), ctx.targetPos.clone().setY(1.1), 0xe11d48, dur * 0.6);
      }
      if (spec.variant === 'luckyClover') {
        const cloverGroup = new THREE.Group();
        const leafGeo = new THREE.CircleGeometry(0.14, 12);
        const received = Math.min(4, Math.max(0, (ctx.outcome?.actorAfter ?? 0) - (ctx.outcome?.actorBefore ?? 0)));
        for (let i = 0; i < received; i += 1) {
          const a = (i / 4) * Math.PI * 2;
          const leaf = new THREE.Mesh(leafGeo.clone(), new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide }));
          leaf.rotation.x = -Math.PI / 2;
          leaf.position.set(Math.cos(a) * 0.48, 0.25, Math.sin(a) * 0.48);
          cloverGroup.add(leaf);
        }
        leafGeo.dispose();
        grp.add(cloverGroup);
        if (ctx.targetId) {
          ctx.spawnFlyingCard(ctx.createCardTexture('luckyDefuse'), ctx.actorPos.clone().setY(1.1), ctx.targetPos.clone().setY(1.0), 2.1, dur * 0.55, 0.2, 2, dur * 0.42);
        }
      } else if (spec.variant === 'phoenix4Draw') {
        const wingMatL = createEnergyRibbonShaderMat(0xf97316, 0xfef08a);
        const wingMatR = createEnergyRibbonShaderMat(0xf97316, 0xfef08a);
        const wL = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.42), wingMatL);
        wL.position.set(-0.62, 0.25, -0.1);
        wL.rotation.z = 0.45;
        const wR = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.42), wingMatR);
        wR.position.set(0.62, 0.25, -0.1);
        wR.rotation.z = -0.45;
        grp.add(wL, wR);
        for (let i = 0; i < 4; i += 1) {
          ctx.spawnFlyingCard(ctx.cardBackTex, ctx.deckPos.clone().setY(tableY + 0.35), ctx.actorPos.clone().setY(0.95), 1.65, 0.42, 0.1 * i, 0, dur * (0.35 + i * 0.08));
        }
      } else if (spec.variant === 'sacrificeBurn') {
        const spent = Math.min(isLow ? 3 : 6, ctx.outcome?.discardCount ?? 0);
        for (let i = 0; i < spent; i += 1) {
          ctx.spawnFlyingCard(ctx.cardBackTex, ctx.actorPos.clone().setY(0.9), ctx.discardPos.clone().setY(tableY + 0.25), 1.6, dur * 0.36, i * 0.2, 1, i * 0.08);
        }
      }

      // The defused bomb returns hidden. Its identity and insertion depth stay private.
      if (spec.variant !== 'sacrificeBurn') {
        ctx.spawnFlyingCard(ctx.cardBackTex, ctx.actorPos.clone().setY(1.0), ctx.deckPos.clone().setY(tableY + 0.25), 1.9, dur * 0.38, 0.15, 0, dur * 0.55);
      }
      trackProp(ctx, grp, dur, (t) => {
        laserMat.uniforms.uTime.value = t * dur;
        bomb.rotation.y = Math.min(1, t / 0.44) * 0.35;
        ring.rotation.z = t * Math.PI * 0.5;
        if (t < 0.44) {
          const s = t / 0.44;
          laser.position.y = 0.45 - s * 0.48;
          laser.rotation.y = s * Math.PI * 3;
          bodyMat.emissive.setHex(0xef4444);
        } else {
          laser.visible = false;
          spark.visible = false;
          const settle = (t - 0.44) / 0.56;
          bodyMat.emissive.setHex(spec.primaryHex);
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
          const { mesh, mat } = createCrescentSlashMesh(1.0 + i * 0.22, 0.44, Math.PI * 1.55, spec.primaryHex, spec.secondaryHex);
          mesh.position.copy(ctx.actorPos).setY(tableY + 0.45 + i * 0.18);
          mesh.rotation.y = i * 1.15;
          trackProp(ctx, mesh, dur, (t) => {
            mat.uniforms.uTime.value = t * dur;
            const p = Math.max(0, (t - i * 0.14) / (1 - i * 0.14));
            mesh.scale.setScalar(0.75 + holdEnvelope(p, 0.2, 0.75) * 0.85);
            mesh.rotation.y = i * 1.15 + p * 0.7;
            mat.uniforms.uOpacity.value = holdEnvelope(p, 0.15, 0.78);
          });
        }
        emitP(ctx.actorPos.clone().setY(1.0), spec.primaryHex, 20, 3.4, 0.75, 2.0);
        break;
      }

      const endPos = ctx.targetId ? ctx.targetPos : center;
      if (spec.variant === 'tigerClaw') {
        for (let i = -1; i <= 1; i += 1) {
          const { mesh, mat } = createCrescentSlashMesh(1.22, 0.34, Math.PI * 0.95, spec.primaryHex, spec.secondaryHex);
          mesh.position.copy(ctx.actorPos).add(new THREE.Vector3(i * 0.28, 1.08, 0));
          mesh.rotation.z = Math.PI * 0.28 + i * 0.22;
          mesh.rotation.y = -Math.PI * 0.5;
          trackProp(ctx, mesh, dur, (t) => {
            mat.uniforms.uTime.value = t * dur;
            const env = holdEnvelope(t, 0.16, 0.76);
            mesh.scale.setScalar(0.85 + env * 0.65);
            mat.uniforms.uOpacity.value = env;
          });
        }
        emitP(ctx.actorPos.clone().setY(1.05), spec.secondaryHex, 18, 3.6, 0.7, 1.8);
        break;
      }

      if (spec.variant === 'halveBlade') {
        const { mesh, mat } = createCrescentSlashMesh(2.35, 0.65, Math.PI * 1.25, spec.primaryHex, spec.secondaryHex);
        mesh.position.copy(endPos).setY(1.05);
        trackProp(ctx, mesh, dur, (t) => {
          mat.uniforms.uTime.value = t * dur;
          const env = holdEnvelope(t, 0.15, 0.78);
          mesh.rotation.y = -Math.PI * 0.65 + t * Math.PI * 1.45;
          mesh.scale.setScalar(0.85 + env * 0.45);
          mat.uniforms.uOpacity.value = env;
        });
        emitP(endPos.clone().setY(1.0), spec.secondaryHex, 26, 4.4, 0.85, 2.2);
        const removed = Math.min(isLow ? 3 : 6, ctx.outcome?.discardCount ?? 0);
        for (let i = 0; i < removed; i += 1) {
          ctx.spawnFlyingCard(ctx.cardBackTex, endPos.clone().setY(1.05), ctx.discardPos.clone().setY(tableY + 0.3), 1.7, dur * 0.32, (i % 2 ? -1 : 1) * 0.25, 1, dur * 0.42 + i * 0.07);
        }
        break;
      }

      if (spec.variant === 'sniperLance') {
        const retGroup = new THREE.Group();
        const outerR = new THREE.Mesh(
          new THREE.RingGeometry(0.76, 0.92, 32),
          new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.94, side: THREE.DoubleSide }),
        );
        outerR.rotation.x = -Math.PI / 2;
        retGroup.add(outerR);
        const tickGeo = new THREE.BoxGeometry(0.09, 0.03, 0.42);
        for (let i = 0; i < 4; i += 1) {
          const tick = new THREE.Mesh(tickGeo.clone(), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
          const a = (i / 4) * Math.PI * 2;
          tick.position.set(Math.cos(a) * 0.85, 0, Math.sin(a) * 0.85);
          tick.rotation.y = -a + Math.PI / 2;
          retGroup.add(tick);
        }
        tickGeo.dispose();
        retGroup.position.copy(endPos).setY(tableY + 0.1);
        trackProp(ctx, retGroup, dur, (t) => {
          retGroup.rotation.y = t * Math.PI * 2.5;
          retGroup.scale.setScalar(t < 0.28 ? 1.85 - (t / 0.28) * 0.85 : 1);
          (outerR.material as THREE.MeshBasicMaterial).opacity = holdEnvelope(t, 0.12, 0.82);
        });
      }

      for (let i = 0; i < n; i += 1) {
        const arrow = createCrystalArrowMesh(i % 2 === 0 ? spec.primaryHex : spec.secondaryHex, 1.42);
        const { mesh: trail, mat: trailMat } = createCrescentSlashMesh(0.75, 0.28, Math.PI * 0.8, spec.primaryHex, spec.secondaryHex);
        trail.rotation.z = Math.PI / 2;
        const wrap = new THREE.Group();
        wrap.add(arrow, trail);
        wrap.position.copy(ctx.actorPos).setY(1.05);
        const startLag = i * 0.16;
        let hit = false;
        trackProp(ctx, wrap, dur, (t) => {
          trailMat.uniforms.uTime.value = t * dur;
          const p = Math.max(0, Math.min(1, (t - 0.16 - startLag) / Math.max(0.2, 0.56 - startLag)));
          wrap.position.lerpVectors(ctx.actorPos.clone().setY(1.05), endPos.clone().setY(1.05), p);
          if (spec.variant === 'skyHoming') {
            wrap.position.y += Math.sin(p * Math.PI) * 2.65;
          } else {
            wrap.position.y += Math.sin(p * Math.PI) * 0.72;
            wrap.position.x += Math.sin(p * Math.PI) * (i === 0 ? -0.55 : 0.55);
          }
          wrap.lookAt(endPos.clone().setY(1.05));
          wrap.visible = t >= 0.16 + startLag && p < 1;
          trailMat.uniforms.uOpacity.value = holdEnvelope(t, 0.12, 0.82);
          if (p >= 0.95 && !hit) {
            hit = true;
            ctx.spawnShockRing(endPos.clone().setY(tableY), spec.primaryHex, 2.9, 0.55);
            emitP(endPos.clone().setY(1.05), spec.primaryHex, 18, 4.0, 0.75, 2.2);
          }
        });
      }
      if (spec.variant === 'shatter2') {
        const removed = Math.min(2, ctx.outcome?.discardCount ?? 0);
        for (let i = 0; i < removed; i += 1) {
          ctx.spawnFlyingCard(ctx.cardBackTex, endPos.clone().setY(1.0), ctx.discardPos.clone().setY(tableY + 0.35), 1.9, dur * 0.45, (i === 0 ? 0.3 : -0.3), 2, dur * (0.28 + i * 0.12));
        }
      }
      break;
    }

    case 'mirageDash': {
      if (spec.variant === 'reverseRing') {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(3.05, 0.085, 10, 48),
          new THREE.MeshBasicMaterial({ color: spec.primaryHex, transparent: true, opacity: 0.94 }),
        );
        ring.rotation.x = Math.PI / 2;
        const chevrons = new THREE.Group();
        const coneGeo = new THREE.ConeGeometry(0.28, 0.62, 4);
        for (let i = 0; i < 2; i += 1) {
          const arrow = new THREE.Mesh(coneGeo.clone(), new THREE.MeshBasicMaterial({ color: spec.secondaryHex }));
          const a = i * Math.PI;
          arrow.position.set(Math.cos(a) * 3.05, Math.sin(a) * 3.05, 0);
          arrow.rotation.z = a + (ctx.direction > 0 ? Math.PI : 0);
          chevrons.add(arrow);
        }
        coneGeo.dispose();
        ring.add(chevrons);
        ring.position.set(0, tableY + 0.16, 0);
        trackProp(ctx, ring, dur, (t) => {
          const turn = t < 0.22 ? t * 0.3 : 0.066 - (t - 0.22) * 2.2;
          ring.rotation.z = turn * ctx.direction * Math.PI;
          const env = holdEnvelope(t, 0.14, 0.8);
          ring.scale.setScalar(0.95 + env * 0.15);
          (ring.material as THREE.MeshBasicMaterial).opacity = env * 0.94;
        });
      } else if (spec.variant === 'zapDraw' || spec.variant === 'lightningBreak' || spec.variant === 'burnEvade') {
        const boltCount = spec.variant === 'zapDraw' ? 1 : 3;
        for (let bIdx = 0; bIdx < boltCount; bIdx += 1) {
          const pts: THREE.Vector3[] = [];
          const baseEnd = spec.variant === 'zapDraw'
            ? ctx.deckPos.clone().setY(tableY + 0.38)
            : ctx.actorPos.clone().add(new THREE.Vector3((bIdx - 1) * 0.72, 2.25, (bIdx % 2) * 0.4));
          const baseStart = ctx.actorPos.clone().setY(0.95);
          for (let i = 0; i <= 7; i += 1) {
            const p = i / 7;
            const pt = new THREE.Vector3().lerpVectors(baseStart, baseEnd, p);
            if (i > 0 && i < 7) {
              pt.x += (i % 2 === 0 ? 1 : -1) * 0.32;
              pt.z += (i % 3 === 0 ? 1 : -1) * 0.25;
            }
            pts.push(pt);
          }
          const boltCurve = new THREE.CatmullRomCurve3(pts);
          const boltMat = createEnergyRibbonShaderMat(spec.secondaryHex, spec.primaryHex);
          const bolt = new THREE.Mesh(new THREE.TubeGeometry(boltCurve, 20, 0.08, 6, false), boltMat);
          trackProp(ctx, bolt, dur, (t) => {
            boltMat.uniforms.uTime.value = t * dur;
            boltMat.uniforms.uOpacity.value = holdEnvelope(t, 0.14, 0.78);
          });
        }
        if (spec.variant === 'zapDraw') {
          ctx.spawnFlyingCard(ctx.cardBackTex, ctx.deckPos.clone().setY(tableY + 0.3), ctx.actorPos.clone().setY(1.0), 1.65, dur * 0.65, 0.1, 0, 0.12);
        }
      } else {
        // Skip: 3 glowing silhouette mirage prisms fanning + wide wind crescent ribbons
        const prismGroup = new THREE.Group();
          const ghostGeo = new THREE.CapsuleGeometry(0.24, 0.5, 3, 6);
        const ghosts: THREE.Mesh[] = [];
        for (let i = -1; i <= 1; i += 1) {
          const g = new THREE.Mesh(
            ghostGeo.clone(),
            new THREE.MeshBasicMaterial({ color: i === 0 ? spec.secondaryHex : spec.primaryHex, transparent: true, opacity: 0.62 }),
          );
          g.position.set(ctx.actorPos.x + i * 0.55, tableY + 0.62, ctx.actorPos.z - Math.abs(i) * 0.25);
          ghosts.push(g);
          prismGroup.add(g);
        }
        ghostGeo.dispose();
        trackProp(ctx, prismGroup, dur, (t) => {
          const env = holdEnvelope(t, 0.15, 0.76);
          ghosts.forEach((g, idx) => {
            const off = idx - 1;
            g.position.x = ctx.actorPos.x + off * (0.25 + env * 0.65);
            (g.material as THREE.MeshBasicMaterial).opacity = env * (idx === 1 ? 0.75 : 0.48);
          });
        });
        for (let i = 0; i < 2; i += 1) {
          const { mesh, mat } = createCrescentSlashMesh(1.15 + i * 0.25, 0.35, Math.PI * 1.25, spec.primaryHex, spec.secondaryHex);
          mesh.position.copy(ctx.actorPos).setY(0.95 + i * 0.28);
          trackProp(ctx, mesh, dur, (t) => {
            mat.uniforms.uTime.value = t * dur;
            mesh.rotation.y = (i === 0 ? 1 : -1) * t * Math.PI * 2.8;
            mat.uniforms.uOpacity.value = holdEnvelope(t, 0.15, 0.76) * 0.9;
          });
        }
        emitP(ctx.actorPos.clone().setY(0.95), spec.primaryHex, 18, 3.6, 0.75, 0.6);
      }
      break;
    }

    case 'chainSteal': {
      const endP = ctx.targetId ? ctx.targetPos.clone().setY(1.08) : center;
      const startP = ctx.actorPos.clone().setY(1.08);
      const received = ctx.fxMeta?.movedCount;
      const transferCount = (fallback: number) => received ?? fallback;
      if (ctx.targetId) {
        spawnCurvedTether(ctx, startP, endP, spec.primaryHex, dur * 0.62, 0.65, 0.045);
      }

      if (spec.variant === 'trade1For2') {
        ctx.spawnFlyingCard(ctx.cardBackTex, startP, endP, 1.85, dur * 0.42, 0.2);
        for (let i = 0; i < Math.min(2, transferCount(2)); i += 1) {
          ctx.spawnFlyingCard(ctx.cardBackTex, endP, startP, 2.05 + i * 0.25, dur * 0.3, (i - 0.5) * 0.35, 0, dur * (0.5 + i * 0.1));
        }
      } else if (spec.variant === 'giftReveal') {
        const { group: gift, lid } = createGiftBoxGroup();
        gift.position.copy(center).setY(tableY + 0.35);
        trackProp(ctx, gift, dur, (t) => {
          gift.rotation.y = t * Math.PI * 1.5;
          const env = holdEnvelope(t, 0.14, 0.8);
          gift.scale.setScalar(env * 1.25);
          lid.position.y = t > 0.35 ? 0.38 + Math.min(0.65, (t - 0.35) * 2.2) : 0.38;
          lid.rotation.z = t > 0.35 ? Math.min(0.55, (t - 0.35) * 1.8) : 0;
        });
        for (const s of ctx.allAliveSeatPositions) {
          if (s.id !== ctx.actorId && (!ctx.outcome?.targets || ctx.outcome.targets.includes(s.id))) {
            ctx.spawnFlyingCard(ctx.cardBackTex, s.pos.clone().setY(1.0), startP, 1.95, dur * 0.5, 0.15, 0, dur * 0.48);
          }
        }
      } else if (spec.variant === 'crimsonClaws2') {
        const claw = createClawGroup(0xe11d48, 1.45);
        claw.position.copy(endP).setY(1.22);
        claw.lookAt(startP);
        trackProp(ctx, claw, dur * 0.82, (t) => {
          const env = holdEnvelope(t, 0.14, 0.76);
          claw.scale.setScalar(0.8 + env * 0.5);
          claw.rotation.z = Math.sin(t * Math.PI * 2) * 0.35;
        });
        for (let i = 0; i < Math.min(2, transferCount(2)); i += 1) {
          ctx.spawnFlyingCard(ctx.cardBackTex, endP, startP, 2.0 + i * 0.22, dur * 0.52, i === 0 ? 0.15 : -0.15, 1, dur * (0.22 + i * 0.12));
        }
      } else if (spec.variant === 'shadowThread') {
        const eye = createMysticEyeMesh(0xec4899, 0.92);
        eye.position.copy(endP).setY(1.68);
        trackProp(ctx, eye, dur * 0.88, (t) => {
          eye.lookAt(0, 5.5, 9);
          eye.scale.setScalar(holdEnvelope(t, 0.14, 0.8));
        });
        const hook = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.045, 6, 18, Math.PI * 1.6), new THREE.MeshBasicMaterial({ color: spec.secondaryHex }));
        hook.position.copy(ctx.deckPos).setY(tableY + 0.6);
        trackProp(ctx, hook, dur, (t) => {
          hook.scale.setScalar(holdEnvelope(t, 0.12, 0.84));
          hook.rotation.y = t * Math.PI;
        });
        spawnCurvedTether(ctx, ctx.deckPos.clone().setY(tableY + 0.5), endP, spec.secondaryHex, dur * 0.75, 0.45, 0.035);
      } else if (spec.variant === 'quickSnatch') {
        for (const dir of [-1, 1]) {
          const { mesh, mat } = createCrescentSlashMesh(0.95, 0.28, Math.PI, spec.primaryHex, spec.secondaryHex);
          mesh.position.copy(endP).setY(1.1);
          mesh.rotation.y = dir * 1.1;
          trackProp(ctx, mesh, dur * 0.78, (t) => {
            mat.uniforms.uTime.value = t * dur;
            mesh.rotation.y = dir * (1.1 + t * 2.4);
            mat.uniforms.uOpacity.value = holdEnvelope(t, 0.12, 0.74);
          });
        }
        if (transferCount(1) > 0 && ctx.targetId) ctx.spawnFlyingCard(ctx.cardBackTex, endP, startP, 1.75, dur * 0.3, 0.2, 0, dur * 0.32);
      } else if (spec.variant === 'corpseClaws') {
        const { group, leftHalf, rightHalf } = createGravestoneGroup(0xa855f7);
        group.position.copy(endP).setY(tableY);
        group.scale.setScalar(0.88);
        trackProp(ctx, group, dur * 0.88, (t) => {
          const open = t > 0.22 ? Math.min(1, (t - 0.22) * 2.5) : 0;
          leftHalf.position.x = -open * 0.24;
          rightHalf.position.x = open * 0.24;
          group.scale.setScalar(0.88 * holdEnvelope(t, 0.14, 0.8));
        });
        for (let i = 0; i < Math.min(2, transferCount(2)); i += 1) {
          ctx.spawnFlyingCard(ctx.cardBackTex, endP, startP, 2.0 + i * 0.2, dur * 0.52, i === 0 ? 0.18 : -0.18, 1, dur * (0.25 + i * 0.12));
        }
      } else if (spec.variant === 'counterSnap') {
        const snapMat = createShieldGlassShaderMat(0xf59e0b);
        const snap = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.11, 8, 24), snapMat);
        snap.rotation.x = Math.PI / 2;
        snap.position.copy(endP).setY(1.05);
        trackProp(ctx, snap, dur * 0.85, (t) => {
          snapMat.uniforms.uTime.value = t * dur;
          snap.scale.setScalar(t < 0.28 ? 1.8 - (t / 0.28) * 0.8 : holdEnvelope(t, 0.1, 0.8));
        });
        for (let i = 0; i < Math.min(2, transferCount(2)); i += 1) {
          ctx.spawnFlyingCard(ctx.cardBackTex, endP, startP, 2.0 + i * 0.2, dur * 0.52, i === 0 ? 0.15 : -0.15, 1, dur * (0.28 + i * 0.12));
        }
      } else if (spec.variant === 'bypassShield') {
        const domeMat = createShieldGlassShaderMat(0x38bdf8);
        const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(0.92, 1), domeMat);
        dome.position.copy(endP).setY(1.02);
        trackProp(ctx, dome, dur * 0.85, (t) => {
          domeMat.uniforms.uTime.value = t * dur;
          domeMat.uniforms.uCrack.value = t > 0.32 ? 1 : 0;
          domeMat.uniforms.uOpacity.value = holdEnvelope(t, 0.12, 0.78) * 0.8;
        });
        const spear = createCrystalArrowMesh(0xfacc15, 1.35);
        trackProp(ctx, spear, dur * 0.58, (t) => {
          spear.position.lerpVectors(startP, endP, Math.min(1, t * 1.4));
          spear.lookAt(endP);
        });
        for (let i = 0; i < Math.min(2, transferCount(2)); i += 1) {
          ctx.spawnFlyingCard(ctx.cardBackTex, endP, startP, 2.1 + i * 0.2, dur * 0.5, i === 0 ? 0.15 : -0.15, 1, dur * (0.32 + i * 0.12));
        }
      } else if (spec.variant === 'dawnTribute' || spec.variant === 'waterMoonAllSteal') {
        const isDawn = spec.variant === 'dawnTribute';
        const orb = new THREE.Mesh(
          new THREE.SphereGeometry(0.45, 16, 12),
          new THREE.MeshBasicMaterial({ color: isDawn ? 0xfbbf24 : 0x38bdf8, transparent: true, opacity: 0.88 }),
        );
        orb.position.copy(center).setY(tableY + 1.25);
        trackProp(ctx, orb, dur * 0.85, (t) => {
          orb.scale.setScalar(holdEnvelope(t, 0.14, 0.8) * 1.15);
          orb.rotation.y = t * Math.PI * 2;
        });
        ctx.allAliveSeatPositions.forEach((s, idx) => {
          if (s.id === ctx.actorId || (ctx.outcome?.targets && !ctx.outcome.targets.includes(s.id))) return;
          spawnCurvedTether(ctx, s.pos.clone().setY(1.05), startP, spec.primaryHex, dur * 0.84, 0.7, 0.05);
          ctx.spawnFlyingCard(ctx.cardBackTex, s.pos.clone().setY(1.05), startP, 2.0 + idx * 0.1, dur * 0.55, 0.14, 1, dur * (0.2 + idx * 0.08));
        });
      } else if (spec.variant === 'moonDistribute') {
        const crescent = new THREE.Mesh(
          new THREE.TorusGeometry(0.68, 0.08, 8, 22, Math.PI * 1.4),
          new THREE.MeshBasicMaterial({ color: 0xa78bfa, transparent: true, opacity: 0.9 }),
        );
        crescent.position.copy(endP).setY(1.48);
        trackProp(ctx, crescent, dur * 0.86, (t) => {
          crescent.rotation.y = t * Math.PI * 2.2;
          crescent.scale.setScalar(holdEnvelope(t, 0.14, 0.8));
        });
        ctx.allAliveSeatPositions.forEach((s, idx) => {
          if (s.id === ctx.targetId || (ctx.outcome?.targets && !ctx.outcome.targets.includes(s.id))) return;
          spawnCurvedTether(ctx, endP, s.pos.clone().setY(1.05), 0xa78bfa, dur * 0.84, 0.72, 0.048);
          ctx.spawnFlyingCard(ctx.cardBackTex, endP, s.pos.clone().setY(1.05), 2.0 + idx * 0.1, dur * 0.55, -0.14, 1, dur * (0.22 + idx * 0.08));
        });
      } else {
        // Favor: golden gift halo ring at target + luminous pulled card
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.78, 0.06, 8, 28),
          new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.9 }),
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.copy(endP).setY(1.1);
        trackProp(ctx, ring, dur * 0.82, (t) => {
          const env = holdEnvelope(t, 0.15, 0.78);
          ring.scale.setScalar(0.85 + env * 0.35);
          ring.rotation.z = t * Math.PI * 2;
          (ring.material as THREE.MeshBasicMaterial).opacity = env * 0.9;
        });
        if (transferCount(1) > 0 && ctx.targetId) ctx.spawnFlyingCard(ctx.cardBackTex, endP, startP, 1.9, dur * 0.38, 0.15, 0, dur * 0.4);
      }
      ctx.spawnShockRing(endP.clone().setY(tableY), spec.primaryHex, 2.5, 0.58);
      break;
    }

    case 'deckShuffle': {
      if (spec.variant === 'selfCyclone' || spec.variant === 'globalCyclone' || spec.variant === 'defuseRecall') {
        const isGlobal = spec.variant === 'globalCyclone';
        const isDefuse = spec.variant === 'defuseRecall';
        const origins = spec.variant === 'selfCyclone'
          ? [{ id: ctx.actorId, pos: ctx.actorPos }]
          : ctx.allAliveSeatPositions.filter((seat) => !ctx.outcome?.targets || ctx.outcome.targets.includes(seat.id));
        const dest = isDefuse ? ctx.deckPos.clone().setY(tableY + 0.3) : ctx.discardPos.clone().setY(tableY + 0.3);
        const tex = ctx.cardBackTex;
        const vortexMat = createVortexShaderMat(spec.secondaryHex, spec.primaryHex);
        const vortexDisk = new THREE.Mesh(new THREE.PlaneGeometry(isGlobal ? 4.6 : 2.8, isGlobal ? 4.6 : 2.8), vortexMat);
        vortexDisk.rotation.x = -Math.PI / 2;
        vortexDisk.position.copy(spec.variant === 'selfCyclone' ? ctx.actorPos : center).setY(tableY + 0.12);
        trackProp(ctx, vortexDisk, dur, (t) => {
          vortexMat.uniforms.uTime.value = t * dur;
          vortexMat.uniforms.uOpacity.value = holdEnvelope(t, 0.14, 0.8);
        });
        origins.forEach((seat, idx) => {
          const before = seat.id === ctx.actorId ? ctx.outcome?.actorBefore : undefined;
          const after = seat.id === ctx.actorId ? ctx.outcome?.actorAfter : undefined;
          const count = isDefuse ? (ctx.outcome?.targets?.includes(seat.id) ? 1 : 0) : Math.min(ctx.qualityTier === 'low' ? 4 : 8, before ?? 3);
          for (let card = 0; card < count; card += 1) {
            ctx.spawnFlyingCard(tex, seat.pos.clone().setY(1 + card * 0.035), dest, 1.75 + card * 0.04, dur * 0.3, card * 0.08, 0, dur * (0.06 + card * 0.025 + idx * 0.015));
          }
          if (!isDefuse) {
            const incoming = Math.min(ctx.qualityTier === 'low' ? 4 : 8, after ?? 3);
            for (let card = 0; card < incoming; card += 1) {
              ctx.spawnFlyingCard(ctx.cardBackTex, ctx.deckPos.clone().setY(tableY + 0.3), seat.pos.clone().setY(1), 1.85 + card * 0.04, dur * 0.3, -card * 0.08, 0, dur * (0.55 + card * 0.025 + idx * 0.015));
            }
          }
        });
        if (isDefuse) {
          spawnCurvedTether(ctx, ctx.discardPos.clone().setY(tableY + 0.3), ctx.deckPos.clone().setY(tableY + 0.15), spec.secondaryHex, dur * 0.6, 0.3, 0.04);
        }
        ctx.spawnShockRing(center.clone().setY(tableY), spec.primaryHex, 5.0, dur * 0.85);
      } else if (spec.variant === 'potluckArcs') {
        const pot = new THREE.Mesh(
          new THREE.TorusGeometry(1.05, 0.09, 10, 32),
          new THREE.MeshBasicMaterial({ color: spec.secondaryHex, transparent: true, opacity: 0.92 }),
        );
        pot.rotation.x = Math.PI / 2;
        pot.position.copy(center).setY(tableY + 0.48);
        trackProp(ctx, pot, dur, (t) => {
          const env = holdEnvelope(t, 0.14, 0.8);
          pot.scale.setScalar(env * 1.15);
          pot.rotation.z = t * Math.PI * 2;
          (pot.material as THREE.MeshBasicMaterial).opacity = env;
        });
        ctx.allAliveSeatPositions.forEach((s, idx) => {
          if (ctx.outcome?.targets && !ctx.outcome.targets.includes(s.id)) return;
          ctx.spawnFlyingCard(ctx.cardBackTex, s.pos.clone().setY(1.0), ctx.deckPos.clone().setY(tableY + 0.35), 2.1, dur * 0.55, idx * 0.18, 1, idx * 0.08);
        });
      } else if (spec.variant === 'tableVortex') {
        const vMat = createVortexShaderMat(0xbef264, spec.primaryHex);
        const funnel = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), vMat);
        funnel.rotation.x = -Math.PI / 2;
        funnel.position.copy(center).setY(tableY + 0.12);
        trackProp(ctx, funnel, dur, (t) => {
          vMat.uniforms.uTime.value = t * dur;
          vMat.uniforms.uOpacity.value = holdEnvelope(t, 0.14, 0.8);
        });
        ctx.allAliveSeatPositions.forEach((s, idx) => {
          if (ctx.outcome?.targets && !ctx.outcome.targets.includes(s.id)) return;
          ctx.spawnFlyingCard(ctx.cardBackTex, s.pos.clone().setY(1.0), ctx.deckPos.clone().setY(tableY + 0.35), 2.1, dur * 0.55, idx * 0.25, 2, idx * 0.08);
        });
      } else {
        // Shuffle: card-back-textured twin 3D half-decks lifting +0.95m, splitting wide & riffle-cascading!
        const grp = new THREE.Group();
        const mL = createDeckStackMesh(ctx.cardBackTex, 1.0, 0.18, 1.38);
        const mR = createDeckStackMesh(ctx.cardBackTex, 1.0, 0.18, 1.38);
        const rune = new THREE.Mesh(
          new THREE.RingGeometry(0.95, 1.15, 28),
          new THREE.MeshBasicMaterial({ color: spec.primaryHex, transparent: true, opacity: 0.88, side: THREE.DoubleSide }),
        );
        rune.rotation.x = -Math.PI / 2;
        rune.position.y = -0.35;
        grp.add(mL, mR, rune);
        grp.position.copy(ctx.deckPos).setY(tableY + 0.85);
        trackProp(ctx, grp, dur, (t) => {
          const split = Math.sin(Math.min(1, t * 1.25) * Math.PI);
          mL.position.x = -split * 0.92;
          mR.position.x = split * 0.92;
          mL.rotation.z = split * 0.22;
          mR.rotation.z = -split * 0.22;
          grp.rotation.y = ctx.reducedMotion ? 0 : Math.sin(t * Math.PI) * 0.25;
          grp.scale.setScalar(holdEnvelope(t, 0.12, 0.82));
        });
        for (let i = 0; i < 4; i += 1) {
          ctx.spawnFlyingCard(
            ctx.cardBackTex,
            ctx.deckPos.clone().add(new THREE.Vector3(-0.7, 0.85, 0)),
            ctx.deckPos.clone().add(new THREE.Vector3(0.7, 0.85, 0)),
            tableY + 1.55,
            0.36,
            0.15,
            0,
            dur * (0.18 + i * 0.11),
          );
        }
        emitP(ctx.deckPos.clone().setY(tableY + 0.75), spec.primaryHex, 20, 3.0, 0.8, 1.4);
      }
      break;
    }

    case 'cardScan': {
      const scanAnchor = spec.variant === 'inspectTarget' && ctx.targetId
        ? ctx.targetPos.clone().setY(tableY + 0.85)
        : ctx.deckPos.clone().setY(tableY + 0.95);
      const count = spec.variant === 'inspectTarget' ? Math.min(8, ctx.outcome?.targetBefore ?? 3) : spec.count ?? 3;
      const grp = new THREE.Group();
      grp.position.copy(scanAnchor);
      const cards: THREE.Mesh[] = [];
      for (let i = 0; i < count; i += 1) {
        const c = makeCardMesh(ctx.cardBackTex, 0.72, 1.02);
        const offset = i - (count - 1) / 2;
        c.position.set(offset * 0.74, 0.28 + Math.abs(offset) * -0.06, 0);
        c.rotation.y = -offset * 0.16;
        cards.push(c);
        grp.add(c);
      }
      const laserMat = createEnergyRibbonShaderMat(spec.secondaryHex, spec.primaryHex);
      const laserBar = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(0.2, count * 0.82), spec.variant === 'xrayLaser' ? 0.06 : 0.16), laserMat);
      grp.add(laserBar);

      if (spec.variant === 'scan3' || spec.variant === 'scan5') {
        const eye = createMysticEyeMesh(spec.primaryHex, 0.88);
        eye.position.set(0, 1.05, 0.1);
        grp.add(eye);
      } else if (spec.variant === 'inspectTarget') {
        const mag = createMagnifierGroup(spec.primaryHex);
        mag.position.set(0.35, 0.25, 0.35);
        grp.add(mag);
      } else if (spec.variant === 'xrayDeck' || spec.variant === 'xrayLaser') {
        const bombMarker = createBombProp(0.95).group;
        bombMarker.position.set(0, -0.15, 0.35);
        grp.add(bombMarker);
      } else if (spec.variant === 'dawnSunScan') {
        const arc = new THREE.Mesh(
          new THREE.TorusGeometry(1.55, 0.07, 8, 28, Math.PI),
          new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.92 }),
        );
        arc.position.set(0, 0.65, -0.05);
        grp.add(arc);
      } else if (spec.variant === 'hazyDraft5') {
        const mistMat = createVortexShaderMat(0xe0e7ff, 0x818cf8);
        const mist = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 3.8), mistMat);
        mist.rotation.x = -Math.PI / 2;
        mist.position.set(0, -0.45, 0);
        grp.add(mist);
      }

      trackProp(ctx, grp, dur, (t) => {
        laserMat.uniforms.uTime.value = t * dur;
        const env = holdEnvelope(t, 0.15, 0.8);
        grp.position.y = scanAnchor.y + env * 0.48;
        grp.scale.setScalar(0.85 + env * 0.25);
        laserBar.position.y = -0.42 + Math.min(1, t / 0.6) * 0.84;
        laserMat.uniforms.uOpacity.value = env;
        if (spec.variant === 'swap3' || spec.variant === 'swap5' || spec.variant === 'shareBridge') {
          const reorder = Math.max(0, Math.min(1, (t - 0.38) / 0.3));
          cards.forEach((c, idx) => {
            if (spec.variant === 'shareBridge') {
              c.position.y = 0.28 + Math.sin(reorder * Math.PI) * 0.28;
            } else {
              const from = idx - (count - 1) / 2;
              const to = count - 1 - idx - (count - 1) / 2;
              c.position.x = THREE.MathUtils.lerp(from, to, reorder) * 0.74;
              c.position.z = Math.sin(reorder * Math.PI) * (idx % 2 ? 0.45 : -0.45);
            }
          });
        } else if (spec.variant === 'burnFuture5') {
          cards.forEach((c, idx) => {
            if (ctx.outcome?.discardCount !== undefined && idx < ctx.outcome.discardCount && t > 0.62) {
              c.scale.setScalar(Math.max(0.05, 1 - (t - 0.62) * 3.2));
            }
          });
        }
      });
      if (spec.variant === 'shareBridge' && ctx.targetId) {
        spawnCurvedTether(ctx, scanAnchor, ctx.targetPos.clone().setY(1.1), spec.primaryHex, dur, 0.85, 0.055);
      } else if (spec.variant === 'burnFuture5') {
        const fMat = createFireballShaderMat(0xf97316, spec.primaryHex);
        const fOrb = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 12), fMat);
        fOrb.position.copy(scanAnchor).setY(scanAnchor.y + 0.5);
        trackProp(ctx, fOrb, dur * 0.72, (ft) => {
          fMat.uniforms.uTime.value = ft * dur;
          fMat.uniforms.uOpacity.value = ft < 0.62 ? 0 : holdEnvelope(ft, 0.65, 0.88) * 0.5;
        });
      }
      break;
    }

    case 'deckSlide': {
      const start = ctx.deckPos.clone().setY(tableY + 0.2);
      if (spec.variant === 'bottomLift') {
        const liftedDeck = createDeckStackMesh(ctx.cardBackTex, 1.05, 0.28, 1.45);
        liftedDeck.position.copy(ctx.deckPos).setY(tableY + 0.22);
        trackProp(ctx, liftedDeck, dur, (t) => {
          liftedDeck.position.y = tableY + 0.22 + holdEnvelope(t, 0.18, 0.75) * 0.88;
        });
        ctx.spawnFlyingCard(ctx.cardBackTex, start.clone().setY(tableY + 0.08), ctx.actorPos.clone().setY(1.05), 1.65, dur * 0.65, 0.1, 1, dur * 0.24);
      } else if (spec.variant === 'petalBury') {
        // FIX DIRECTION: buried card flies FROM actorPos DOWN INTO deckPos + 8 sealing petals!
        ctx.spawnFlyingCard(ctx.cardBackTex, ctx.actorPos.clone().setY(1.1), start.clone().setY(tableY + 0.32), 2.35, dur * 0.58, 0.25, 2, 0.08);
        const petals = new THREE.Group();
        const petalGeo = new THREE.ConeGeometry(0.16, 0.42, 4);
        for (let i = 0; i < 8; i += 1) {
          const a = (i / 8) * Math.PI * 2;
          const p = new THREE.Mesh(petalGeo.clone(), new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? spec.primaryHex : spec.secondaryHex, transparent: true, opacity: 0.9 }));
          p.position.set(Math.cos(a) * 0.85, 0.2, Math.sin(a) * 0.85);
          p.rotation.z = Math.cos(a) * 0.65;
          petals.add(p);
        }
        petalGeo.dispose();
        petals.position.copy(ctx.deckPos).setY(tableY + 0.52);
        trackProp(ctx, petals, dur, (t) => {
          petals.rotation.y = t * Math.PI * 2.5;
          petals.scale.setScalar(holdEnvelope(t, 0.18, 0.78) * 1.25);
        });
      } else if (spec.variant === 'digLift2') {
        const topCard = makeCardMesh(ctx.cardBackTex, 0.88, 1.25);
        topCard.rotation.x = -Math.PI / 2;
        topCard.position.copy(ctx.deckPos).setY(tableY + 0.36);
        trackProp(ctx, topCard, dur, (t) => {
          const env = holdEnvelope(t, 0.18, 0.75);
          topCard.position.y = tableY + 0.36 + env * 1.05;
          topCard.position.x = ctx.deckPos.x - env * 0.75;
          topCard.rotation.z = env * 0.42;
        });
        ctx.spawnFlyingCard(ctx.cardBackTex, start, ctx.actorPos.clone().setY(1.05), 1.85, dur * 0.6, 0.12, 1, dur * 0.26);
      } else if (spec.variant === 'figureEight') {
        const halo = new THREE.Mesh(
          new THREE.TorusGeometry(0.88, 0.06, 8, 28),
          new THREE.MeshBasicMaterial({ color: spec.secondaryHex, transparent: true, opacity: 0.9 }),
        );
        halo.position.copy(ctx.deckPos).setY(tableY + 0.85);
        trackProp(ctx, halo, dur, (t) => {
          halo.rotation.y = t * Math.PI * 2;
          halo.scale.setScalar(holdEnvelope(t, 0.14, 0.8));
        });
        ctx.spawnFlyingCard(ctx.cardBackTex, start.clone().setY(tableY + 0.55), start.clone().setY(tableY + 0.06), 1.95, dur * 0.65, 0.2);
        ctx.spawnFlyingCard(ctx.cardBackTex, start, ctx.deckPos.clone().setY(tableY + 0.65), 2.15, dur * 0.72, -0.1, 2, 0.12);
      } else if (spec.variant === 'drawStream5' || spec.variant === 'crimsonRush' || spec.variant === 'overdriveDraw') {
        const n = ctx.fxMeta?.movedCount ?? 0;
        const gateMat = createEnergyRibbonShaderMat(spec.primaryHex, spec.secondaryHex);
        const gate = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.08, 8, 28), gateMat);
        gate.position.copy(ctx.deckPos).setY(tableY + 0.75);
        gate.lookAt(ctx.actorPos.clone().setY(1.1));
        trackProp(ctx, gate, dur, (t) => {
          gateMat.uniforms.uTime.value = t * dur;
          gateMat.uniforms.uOpacity.value = holdEnvelope(t, 0.12, 0.8);
        });
        for (let i = 0; i < n; i += 1) {
          ctx.spawnFlyingCard(ctx.cardBackTex, start.clone().setY(tableY + 0.35), ctx.actorPos.clone().setY(1.0), 1.8 + (i % 3) * 0.08, dur * 0.3, i * 0.06, 0, dur * (0.12 + i / Math.max(1, n) * 0.48));
        }

      } else if (spec.variant === 'solarDraw10') {
        const gateMat = createEnergyRibbonShaderMat(0xf59e0b, 0xfef08a);
        const gate = new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.09, 8, 28), gateMat);
        gate.position.copy(ctx.deckPos).setY(tableY + 0.78);
        gate.lookAt(ctx.actorPos.clone().setY(1.1));
        trackProp(ctx, gate, dur, (t) => {
          gateMat.uniforms.uTime.value = t * dur;
          gateMat.uniforms.uOpacity.value = holdEnvelope(t, 0.12, 0.8);
          gate.rotation.z = t * Math.PI * 2;
        });
        const drawCount = ctx.fxMeta?.movedCount ?? 0;
        for (let i = 0; i < drawCount; i += 1) {
          ctx.spawnFlyingCard(ctx.cardBackTex, start.clone().setY(tableY + 0.35), ctx.actorPos.clone().setY(1.0), 1.85, dur * 0.28, i * 0.08, 0, dur * (0.08 + i / Math.max(1, drawCount) * 0.36));
        }
        for (let i = 0; i < (ctx.outcome?.discardCount ?? 0); i += 1) {
          ctx.spawnFlyingCard(ctx.cardBackTex, ctx.actorPos.clone().setY(1.05), ctx.discardPos.clone().setY(tableY + 0.35), 1.9, 0.48, i * 0.14 - 0.07, 1, dur * 0.52 + i * 0.1);
        }
      } else {
        // A short deck can supply fewer than three cards.
        const drawn = Math.min(3, ctx.fxMeta?.movedCount ?? 0);
        for (let i = 0; i < drawn; i += 1) {
          ctx.spawnFlyingCard(ctx.cardBackTex, start.clone().setY(tableY + 0.35), ctx.actorPos.clone().setY(1.0), 1.8 + i * 0.08, dur * 0.3, i * 0.12, 0, dur * (0.04 + i * 0.1));
        }
        if (ctx.fxMeta?.returnedToBottom) ctx.spawnFlyingCard(ctx.cardBackTex, ctx.actorPos.clone().setY(1.1), start.clone().setY(tableY + 0.03), 1.85, dur * 0.28, -0.15, 0, dur * 0.64);
      }
      ctx.spawnShockRing(ctx.deckPos.clone().setY(tableY + 0.06), spec.primaryHex, 2.8, 0.75);
      break;
    }

    case 'crystalShield': {
      const isCenterBlock =
        spec.variant === 'nopeX' ||
        spec.variant === 'shatterNope' ||
        spec.variant === 'fireWallNope' ||
        spec.variant === 'empCrush';
      const shieldPos = isCenterBlock ? center.clone().setY(1.48) : ctx.actorPos.clone().setY(1.15);

      if (spec.variant === 'goldenCrown') {
        const crown = new THREE.Group();
        const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 1.06, 1.12, 12, 1, true), new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.7, roughness: 0.3, transparent: true, opacity: 0.5, side: THREE.DoubleSide }));
        bell.position.y = 0.18;
        crown.add(bell);
        for (let i = 0; i < 6; i += 1) {
          const a = (i / 6) * Math.PI * 2;
          const m = makeCardMesh(ctx.cardBackTex, 0.46, 0.64);
          m.position.set(Math.cos(a) * 0.92, 0.3, Math.sin(a) * 0.92);
          m.rotation.y = -a + Math.PI / 2;
          crown.add(m);
        }
        crown.position.copy(ctx.actorPos).setY(1.55);
        trackProp(ctx, crown, dur, (t) => {
          crown.rotation.y = Math.sin(t * Math.PI * 4) * 0.04 * (1 - t);
          const env = holdEnvelope(t, 0.16, 0.8);
          crown.scale.setScalar(0.8 + env * 0.35);
          crown.position.y = 1.85 - env * 0.3;
        });
        break;
      }

      if (spec.variant === 'nopeX' || spec.variant === 'shatterNope' || spec.variant === 'fireWallNope') {
        const grp = new THREE.Group();
        const tex = createNopeShieldTexture(spec.variant === 'shatterNope' ? '✕✕' : '✕', spec.primaryHex);
        const panelMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide });
        const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 1.34), panelMat);
        const rimMat = createShieldGlassShaderMat(spec.primaryHex);
        const rimBox = new THREE.Mesh(new THREE.BoxGeometry(1.96, 1.38, 0.07), rimMat);
        grp.add(rimBox, panel);
        grp.position.copy(shieldPos);
        grp.rotation.x = -0.22;

        const shards: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3 }> = [];
        const shardGeo = new THREE.TetrahedronGeometry(0.18, 0);
        const shardCount = isLow ? 6 : 12;
        for (let i = 0; i < shardCount; i += 1) {
          const ang = (i / shardCount) * Math.PI * 2;
          const sm = new THREE.Mesh(
            shardGeo.clone(),
            new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? spec.primaryHex : spec.secondaryHex, transparent: true, opacity: 0.94 }),
          );
          sm.visible = false;
          grp.add(sm);
          shards.push({
            mesh: sm,
            vel: new THREE.Vector3(Math.cos(ang) * (1.6 + (i % 3) * 0.4), 0.8 + (i % 2) * 0.7, Math.sin(ang) * (1.4 + (i % 2) * 0.45)),
          });
        }
        shardGeo.dispose();
        let shattered = false;
        trackProp(ctx, grp, dur, (t) => {
          rimMat.uniforms.uTime.value = t * dur;
          if (t < 0.62) {
            const pop = t < 0.16 ? 0.45 + (t / 0.16) * 0.68 : 1.13;
            grp.scale.setScalar(pop);
            rimMat.uniforms.uCrack.value = spec.variant === 'shatterNope' && t > 0.42 ? 1 : 0;
          } else {
            if (!shattered) {
              shattered = true;
              shards.forEach((s) => { s.mesh.visible = spec.variant === 'shatterNope'; });
              emitP(shieldPos, spec.primaryHex, 20, 4.5, 0.75, 2.5);
            }
            const b = (t - 0.62) / 0.38;
            panelMat.opacity = Math.max(0, 1 - b * 1.35);
            rimMat.uniforms.uOpacity.value = Math.max(0, 0.85 * (1 - b * 1.35));
            shards.forEach((s) => {
              s.mesh.position.copy(s.vel).multiplyScalar(b);
              s.mesh.rotation.set(b * 6, b * 8, 0);
              (s.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - b);
            });
          }
        });
        ctx.spawnShockRing(shieldPos.clone().setY(tableY), spec.primaryHex, 3.9, dur * 0.8);
        break;
      }

      const geo = spec.variant === 'hexMirror'
        ? new THREE.CircleGeometry(1.38, 6)
        : new THREE.IcosahedronGeometry(1.18, 1);
      const shieldMat = createShieldGlassShaderMat(spec.primaryHex);
      const shield = new THREE.Mesh(geo, shieldMat);
      shield.position.copy(shieldPos);
      if (spec.variant === 'amberShell') {
        // A closed shell carries the threat without revealing the player's hand.
        const shell = new THREE.Mesh(new THREE.SphereGeometry(0.76, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.65), new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.28, side: THREE.DoubleSide }));
        shell.position.copy(shieldPos).setY(shieldPos.y + 0.18);
        trackProp(ctx, shell, dur, (t) => {
          shell.scale.setScalar(0.7 + Math.min(1, t * 4) * 0.4);
          (shell.material as THREE.MeshBasicMaterial).opacity = holdEnvelope(t, 0.18, 0.82) * 0.3;
        });
      }
      if (ctx.actorId && ctx.targetId && spec.variant === 'hexMirror') {
        shield.lookAt(ctx.targetPos.clone().setY(1.25));
        spawnCurvedTether(ctx, ctx.actorPos.clone().setY(1.15), ctx.targetPos.clone().setY(1.15), spec.primaryHex, dur * 0.88, 0.55, 0.068);
        const ray = createCrystalArrowMesh(spec.secondaryHex, 0.65);
        const incoming = ctx.targetPos.clone().setY(1.15);
        const contact = shieldPos.clone();
        trackProp(ctx, ray, dur * 0.85, (t) => {
          const p = t < 0.45 ? t / 0.45 : 1 - (t - 0.45) / 0.55;
          ray.position.lerpVectors(incoming, contact, Math.max(0, p));
          ray.lookAt(t < 0.45 ? contact : incoming);
          ray.scale.setScalar(holdEnvelope(t, 0.12, 0.85));
        });
      } else if (spec.variant === 'solarHalo') {
        const corona = new THREE.Mesh(
          new THREE.TorusGeometry(1.36, 0.08, 10, 32),
          new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.92 }),
        );
        corona.rotation.x = Math.PI / 2;
        corona.position.copy(shieldPos).setY(shieldPos.y + 0.25);
        trackProp(ctx, corona, dur, (t) => {
          const env = holdEnvelope(t, 0.14, 0.82);
          corona.rotation.z = t * Math.PI * 0.35;
          corona.scale.setScalar(0.82 + env * 0.35);
          (corona.material as THREE.MeshBasicMaterial).opacity = env * 0.92;
        });
      } else if (spec.variant === 'empCrush') {
        for (let i = 0; i < 3; i += 1) {
          const pts = [
            shieldPos.clone().add(new THREE.Vector3((i - 1) * 0.65, -0.5, 0)),
            shieldPos.clone().add(new THREE.Vector3((i - 1) * 0.25, 0.45, 0.4)),
            shieldPos.clone().add(new THREE.Vector3((i - 1) * 0.85, 1.35, -0.2)),
          ];
          const boltMat = createEnergyRibbonShaderMat(0xc084fc, 0x38bdf8);
          const bolt = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, 0.06, 6, false), boltMat);
          trackProp(ctx, bolt, dur * 0.85, (bt) => {
            boltMat.uniforms.uTime.value = bt * dur;
            boltMat.uniforms.uOpacity.value = holdEnvelope(bt, 0.14, 0.78);
          });
        }
      }
      trackProp(ctx, shield, dur, (t) => {
        shieldMat.uniforms.uTime.value = t * dur;
        const env = holdEnvelope(t, 0.16, 0.78);
          shield.scale.setScalar(spec.variant === 'empCrush' ? 1.45 - env * 0.75 : 0.85 + env * 0.32);
        shieldMat.uniforms.uOpacity.value = env * 0.88;
      });
      ctx.spawnShockRing(shieldPos.clone().setY(tableY), spec.primaryHex, 3.8, dur * 0.8);
      break;
    }

    case 'beastBurst': {
      const origin = spec.variant === 'fourEmblems' ? center : ctx.actorPos.clone().setY(1.1);
      if (spec.variant === 'aquaClone') {
        const vMat = createVortexShaderMat(0x22d3ee, spec.primaryHex);
        const mirror = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 1.95), vMat);
        mirror.rotation.x = -Math.PI / 2;
        mirror.position.copy(ctx.discardPos).setY(tableY + 0.48);
        trackProp(ctx, mirror, dur, (t) => {
          vMat.uniforms.uTime.value = t * dur;
          const env = holdEnvelope(t, 0.15, 0.78);
          mirror.scale.setScalar(0.75 + env * 0.55);
          vMat.uniforms.uOpacity.value = env;
        });
        const echo = makeCardMesh(ctx.cardBackTex, 0.62, 0.88);
        const source = ctx.discardPos.clone().setY(tableY + 0.65);
        const destination = ctx.actorPos.clone().setY(1.05);
        trackProp(ctx, echo, dur, (t) => {
          const p = Math.max(0, Math.min(1, (t - 0.35) / 0.48));
          echo.position.lerpVectors(source, destination, p);
          echo.position.y += Math.sin(p * Math.PI) * 0.65;
          echo.scale.setScalar(holdEnvelope(t, 0.25, 0.85));
        });
      } else if (spec.variant === 'fourEmblems') {
        const ring = new THREE.Group();
        const emblemColors = [0xef4444, 0x818cf8, 0x22c55e, 0xfacc15];
        for (let i = 0; i < 4; i += 1) {
          const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), new THREE.MeshBasicMaterial({ color: emblemColors[i] }));
          const a = (i / 4) * Math.PI * 2;
          orb.position.set(Math.cos(a) * 1.28, 0, Math.sin(a) * 1.28);
          ring.add(orb);
        }
        ring.position.copy(center).setY(tableY + 0.85);
        trackProp(ctx, ring, dur, (t) => {
          ring.rotation.y = t * Math.PI * 0.5;
          ring.scale.setScalar(t < 0.5 ? 0.6 + t : Math.max(0.05, (1 - t) * 2.2));
        });
      } else if (spec.variant === 'lotus') {
        const lotus = new THREE.Group();
        const petalGeo = new THREE.ConeGeometry(0.26, 0.84, 4);
        for (let i = 0; i < 8; i += 1) {
          const a = (i / 8) * Math.PI * 2;
          const petal = new THREE.Mesh(
            petalGeo.clone(),
            new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? spec.primaryHex : spec.secondaryHex, emissive: spec.primaryHex, emissiveIntensity: 0.55, roughness: 0.32 }),
          );
          petal.position.set(Math.cos(a) * 0.62, 0.25, Math.sin(a) * 0.62);
          petal.rotation.z = Math.cos(a) * -0.75;
          petal.rotation.x = Math.sin(a) * 0.75;
          lotus.add(petal);
        }
        petalGeo.dispose();
        lotus.position.copy(origin);
        trackProp(ctx, lotus, dur, (t) => {
          lotus.rotation.y = t * Math.PI * 0.3;
          lotus.scale.setScalar(holdEnvelope(t, 0.16, 0.78) * 1.45);
          lotus.position.y = origin.y + t * 0.52;
        });
      } else if (spec.variant === 'dragon') {
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 20; i += 1) {
          const a = (i / 20) * Math.PI * 3.8;
          const r = 1.05 * (1 - i / 26);
          pts.push(new THREE.Vector3(Math.cos(a) * r, (i / 20) * 1.95, Math.sin(a) * r));
        }
        const dragonMat = createEnergyRibbonShaderMat(spec.primaryHex, spec.secondaryHex);
        const dragon = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.14, 6, false), dragonMat);
        dragon.position.copy(origin).setY(tableY + 0.18);
        trackProp(ctx, dragon, dur, (t) => {
          dragonMat.uniforms.uTime.value = t * dur;
          dragon.rotation.y = t * Math.PI * 0.8;
          dragon.scale.y = Math.max(0.05, Math.min(1, t * 3));
          dragonMat.uniforms.uOpacity.value = holdEnvelope(t, 0.15, 0.78);
        });
      } else if (spec.variant === 'rainbow') {
        const arcGrp = new THREE.Group();
        const cols = [0xef4444, 0xf97316, 0xfacc15, 0x22c55e, 0x38bdf8];
        cols.forEach((col, i) => {
          const arc = new THREE.Mesh(
            new THREE.TorusGeometry(1.05 + i * 0.14, 0.052, 8, 28, Math.PI),
            new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.94 }),
          );
          arcGrp.add(arc);
        });
        arcGrp.position.copy(origin).setY(tableY + 0.42);
        trackProp(ctx, arcGrp, dur, (t) => {
          arcGrp.scale.setScalar(holdEnvelope(t, 0.16, 0.78) * 1.32);
          arcGrp.rotation.y = t * 0.25;
        });
      } else if (spec.variant === 'tortoise') {
        const hexShield = new THREE.Mesh(
          new THREE.CylinderGeometry(1.32, 1.45, 0.34, 6),
          new THREE.MeshStandardMaterial({ color: spec.primaryHex, emissive: spec.secondaryHex, emissiveIntensity: 0.65, transparent: true, opacity: 0.84 }),
        );
        hexShield.position.copy(origin).setY(tableY + 0.38);
        trackProp(ctx, hexShield, dur, (t) => {
          const env = holdEnvelope(t, 0.16, 0.78);
          hexShield.position.y = tableY + 0.38 + env * 0.48;
          hexShield.rotation.y = Math.sin(t * Math.PI) * 0.08;
          (hexShield.material as THREE.MeshStandardMaterial).opacity = env * 0.86;
        });
        ctx.spawnShockRing(origin.clone().setY(tableY), spec.secondaryHex, 3.6, dur * 0.8);
      } else {
        const prismMat = createShieldGlassShaderMat(spec.primaryHex);
        const prism = new THREE.Mesh(new THREE.OctahedronGeometry(0.86, 0), prismMat);
        prism.position.copy(origin).setY(1.38);
        trackProp(ctx, prism, dur, (t) => {
          prismMat.uniforms.uTime.value = t * dur;
          prismMat.uniforms.uColor.value.setHSL((t * 1.8) % 1, 0.92, 0.62);
          prism.rotation.set(t * 3.5, t * 5.2, 0);
          prismMat.uniforms.uOpacity.value = holdEnvelope(t, 0.14, 0.8);
        });
        emitP(origin, spec.secondaryHex, 18, 3.4, 0.75, 1.5);
      }
      break;
    }

    case 'iceAndCurse': {
      const targetAnchor = ctx.targetId ? ctx.targetPos : ctx.actorPos;
      if (spec.variant === 'icePrison') {
        const { group, mats } = createGlacialCluster(1.38, 0x38bdf8);
        group.position.copy(targetAnchor).setY(tableY);
        trackProp(ctx, group, dur, (t) => {
          const env = holdEnvelope(t, 0.18, 0.82);
          group.scale.set(1.05 - env * 0.22, Math.max(0.04, env), 1.05 - env * 0.22);
          group.rotation.y = 0;
          mats.forEach((m) => {
            m.uniforms.uTime.value = t * dur;
            m.uniforms.uOpacity.value = env * 0.88;
          });
        });
        emitP(targetAnchor.clone().setY(1.1), 0xe0f2fe, 26, 3.8, 0.9, 2.2);
      } else if (spec.variant === 'spotlightReveal') {
        const grp = new THREE.Group();
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(1.35, 3.6, 22, 1, true),
          new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.36, side: THREE.DoubleSide, depthWrite: false }),
        );
        const eye = createMysticEyeMesh(0xfacc15, 0.86);
        eye.position.y = 0.6;
        grp.add(cone, eye);
        grp.position.copy(targetAnchor).setY(2.2);
        trackProp(ctx, grp, dur, (t) => {
          const env = holdEnvelope(t, 0.14, 0.8);
          (cone.material as THREE.MeshBasicMaterial).opacity = env * 0.4;
          cone.scale.y = 0.5 + env * 0.5;
          eye.lookAt(0, 5.5, 9);
        });
      } else if (spec.variant === 'portalSwap') {
        const destPos = ctx.target2Pos ?? ctx.targetPos;
        for (const pt of [ctx.actorPos, destPos]) {
          const pMat = createVortexShaderMat(spec.secondaryHex, spec.primaryHex);
          const portal = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 2.35), pMat);
          portal.rotation.x = -Math.PI / 2;
          portal.position.copy(pt).setY(tableY + 0.1);
          trackProp(ctx, portal, dur * 0.9, (t) => {
            pMat.uniforms.uTime.value = t * dur;
            pMat.uniforms.uOpacity.value = holdEnvelope(t, 0.14, 0.8);
          });
        }
        const outgoing = Math.min(isLow ? 3 : 5, ctx.outcome?.actorBefore ?? 0);
        const incoming = Math.min(isLow ? 3 : 5, ctx.outcome?.targetBefore ?? 0);
        for (let i = 0; i < outgoing; i += 1) {
          ctx.spawnFlyingCard(ctx.cardBackTex, ctx.actorPos.clone().setY(1.0), destPos.clone().setY(1.0), 2.3, dur * 0.5, 0.2, 0, dur * 0.18 + i * 0.06);
        }
        for (let i = 0; i < incoming; i += 1) {
          ctx.spawnFlyingCard(ctx.cardBackTex, destPos.clone().setY(1.0), ctx.actorPos.clone().setY(1.0), 1.65, dur * 0.5, -0.2, 0, dur * 0.18 + i * 0.06);
        }
      } else if (spec.variant === 'twinFuseWipe') {
        const destPos = ctx.targetPos;
        spawnCurvedTether(ctx, ctx.actorPos.clone().setY(0.95), destPos.clone().setY(0.95), 0xef4444, dur * 0.65, 0.55, 0.06);
        for (const pt of [ctx.actorPos, destPos]) {
          const fm = createFireballShaderMat(0xf97316, 0xef4444);
          const fb = new THREE.Mesh(new THREE.SphereGeometry(0.58, 18, 14), fm);
          fb.position.copy(pt).setY(1.08);
          trackProp(ctx, fb, dur * 0.85, (t) => {
            fm.uniforms.uTime.value = t * dur;
            fb.scale.setScalar(0.6 + Math.pow(t, 0.45) * (ctx.reducedMotion ? 0.5 : 1.4));
            fm.uniforms.uOpacity.value = holdEnvelope(t, 0.1, 0.72);
          });
        }
        emitP(ctx.actorPos.clone().setY(1.0), spec.primaryHex, 18, 4.2, 0.85, 2.5);
        emitP(destPos.clone().setY(1.0), spec.secondaryHex, 18, 4.2, 0.85, 2.5);
      } else if (spec.variant === 'toxicCloud') {
        const grp = new THREE.Group();
        const lobeGeo = new THREE.SphereGeometry(0.52, 14, 10);
        const mat = new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x84cc16, emissiveIntensity: 0.55, transparent: true, opacity: 0.78, roughness: 0.85 });
        for (let i = 0; i < 6; i += 1) {
          const a = (i / 6) * Math.PI * 2;
          const lobe = new THREE.Mesh(lobeGeo.clone(), mat.clone());
          lobe.position.set(Math.cos(a) * 0.75, (i % 2) * 0.32, Math.sin(a) * 0.75);
          grp.add(lobe);
        }
        lobeGeo.dispose();
        mat.dispose();
        grp.position.copy(ctx.actorPos).setY(1.22);
        trackProp(ctx, grp, dur, (t) => {
          grp.rotation.y = t * Math.PI * 0.4;
          grp.scale.setScalar(0.75 + holdEnvelope(t, 0.15, 0.8) * 0.7);
        });
        const lost = Math.min(2, ctx.outcome?.discardCount ?? 0);
        for (let i = 0; i < lost; i += 1) {
          ctx.spawnFlyingCard(ctx.cardBackTex, ctx.actorPos.clone().setY(1.0), ctx.discardPos.clone().setY(tableY + 0.35), 1.85, 0.52, i * 0.25, 2, dur * (0.35 + i * 0.12));
        }
      } else if (spec.variant === 'metalJaws') {
        const grp = new THREE.Group();
        const jawMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.85, roughness: 0.2, emissive: spec.secondaryHex, emissiveIntensity: 0.45 });
        const upper = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.13, 8, 18, Math.PI * 0.9), jawMat);
        const lower = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.13, 8, 18, Math.PI * 0.9), jawMat.clone());
        lower.rotation.z = Math.PI;
        grp.add(upper, lower);
        grp.position.copy(ctx.actorPos).setY(1.25);
        trackProp(ctx, grp, dur, (t) => {
          const clamp = t < 0.2 ? 0.68 : Math.max(0, 1 - (t - 0.2) / 0.12) * 0.68;
          upper.position.y = clamp;
          lower.position.y = -clamp;
          grp.scale.setScalar(holdEnvelope(t, 0.12, 0.82));
        });
        emitP(ctx.actorPos.clone().setY(1.2), spec.secondaryHex, 20, 3.8, 0.75, 2.0);
      } else if (spec.variant === 'bloodMoonPulse') {
        const moonMat = createFireballShaderMat(0xef4444, 0x9333ea);
        const moon = new THREE.Mesh(new THREE.SphereGeometry(0.88, 18, 14), moonMat);
        moon.position.copy(center).setY(tableY + 1.55);
        trackProp(ctx, moon, dur, (t) => {
          moonMat.uniforms.uTime.value = t * dur;
          moon.scale.setScalar(0.65 + holdEnvelope(t, 0.22, 0.78) * 0.55);
          moonMat.uniforms.uOpacity.value = holdEnvelope(t, 0.12, 0.82) * 0.92;
        });
        for (const s of ctx.allAliveSeatPositions) {
          ctx.spawnShockRing(s.pos.clone().setY(tableY + 0.05), 0xef4444, 2.2, dur * 0.7);
          ctx.spawnFlyingCard(ctx.cardBackTex, s.pos.clone().setY(1.0), ctx.discardPos.clone().setY(tableY + 0.35), 1.9, 0.5, 0.15, 1, dur * 0.28);
        }
        emitP(center.clone().setY(tableY + 1.2), 0xef4444, 26, 4.4, 0.9, 1.8);
      } else if (spec.variant === 'eclipseAllBlind') {
        const disc = new THREE.Mesh(
          new THREE.CircleGeometry(1.12, 28),
          new THREE.MeshBasicMaterial({ color: 0x09090b, side: THREE.DoubleSide }),
        );
        disc.rotation.x = -Math.PI / 2;
        disc.position.copy(center).setY(tableY + 0.65);
        const rim = new THREE.Mesh(
          new THREE.RingGeometry(1.08, 1.32, 32),
          new THREE.MeshBasicMaterial({ color: 0x818cf8, transparent: true, opacity: 0.92, side: THREE.DoubleSide }),
        );
        rim.rotation.x = -Math.PI / 2;
        rim.position.copy(center).setY(tableY + 0.66);
        const grp = new THREE.Group();
        grp.add(disc, rim);
        trackProp(ctx, grp, dur, (t) => {
          grp.scale.setScalar(holdEnvelope(t, 0.12, 0.82) * 1.25);
          grp.rotation.y = t * Math.PI * 1.6;
        });
        for (const s of ctx.allAliveSeatPositions) {
          if (s.id === ctx.actorId) continue;
          const band = new THREE.Mesh(
            new THREE.CylinderGeometry(0.84, 0.84, 0.34, 22, 1, true),
            new THREE.MeshStandardMaterial({ color: 0x312e81, emissive: 0x6366f1, emissiveIntensity: 0.6, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
          );
          band.position.copy(s.pos).setY(1.52);
          trackProp(ctx, band, dur * 0.88, (t) => {
            band.rotation.y = t * Math.PI * 2;
            (band.material as THREE.MeshStandardMaterial).opacity = holdEnvelope(t, 0.14, 0.8) * 0.9;
          });
        }
      } else if (spec.variant === 'blindfold') {
        const band = new THREE.Mesh(
          new THREE.CylinderGeometry(0.92, 0.92, 0.38, 28, 1, true),
          new THREE.MeshStandardMaterial({ color: 0x4c1d95, emissive: 0xd946ef, emissiveIntensity: 0.58, side: THREE.DoubleSide, transparent: true, opacity: 0.94 }),
        );
        band.position.copy(targetAnchor).setY(1.56);
        trackProp(ctx, band, dur, (t) => {
          band.rotation.y = 0;
          const env = holdEnvelope(t, 0.14, 0.8);
          band.scale.setScalar(t < 0.25 ? 1.5 - (t / 0.25) * 0.5 : 1);
          (band.material as THREE.MeshStandardMaterial).opacity = env * 0.94;
        });
      } else {
        const grp = new THREE.Group();
        const pin = new THREE.Mesh(
          new THREE.ConeGeometry(0.34, 0.95, 6),
          new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xef4444, emissiveIntensity: 0.75, metalness: 0.65, roughness: 0.22 }),
        );
        pin.rotation.x = Math.PI;
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.65, 0.82, 24),
          new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.94, side: THREE.DoubleSide }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = -0.48;
        grp.add(pin, ring);
        grp.position.copy(targetAnchor).setY(1.85);
        trackProp(ctx, grp, dur, (t) => {
          grp.rotation.y = 0;
          grp.position.y = 1.85 - Math.min(1, t * 2.2) * 0.52;
          grp.scale.setScalar(holdEnvelope(t, 0.12, 0.82));
        });
      }
      break;
    }

    case 'spiritRevive': {
      const deadList = spec.variant === 'massAll'
        ? ctx.deadSeatPositions.filter((seat) => !ctx.outcome?.targets || ctx.outcome.targets.includes(seat.id))
        : ctx.deadSeatPositions.filter((seat) => seat.id === ctx.targetId);

      if (spec.variant === 'dawnRecall' || spec.variant === 'lunarRecall') {
        const vMat = createVortexShaderMat(spec.secondaryHex, spec.primaryHex);
        const portal = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3), vMat);
        portal.rotation.x = -Math.PI / 2;
        portal.position.copy(ctx.discardPos).setY(tableY + 0.14);
        trackProp(ctx, portal, dur * 0.92, (t) => {
          vMat.uniforms.uTime.value = t * dur;
          vMat.uniforms.uOpacity.value = holdEnvelope(t, 0.14, 0.82);
        });
        const recovered = ctx.fxMeta?.movedCount ?? 0;
        for (let i = 0; i < Math.min(3, recovered); i += 1) {
          ctx.spawnFlyingCard(
            ctx.cardBackTex,
            ctx.discardPos.clone().setY(tableY + 0.35),
            ctx.actorPos.clone().setY(1.05),
            2.1 + i * 0.12,
            dur * 0.54,
            (i - 1) * 0.16,
            1,
            dur * (0.22 + i * 0.1),
          );
        }
        emitP(ctx.discardPos.clone().setY(tableY + 0.55), spec.primaryHex, 20, 3.8, 0.85, -1.2);
      } else if (spec.variant === 'dawnTwinPull') {
        spawnCurvedTether(ctx, ctx.deckPos.clone().setY(tableY + 0.55), ctx.actorPos.clone().setY(1.05), 0xfbbf24, dur * 0.86, 0.72, 0.056);
        spawnCurvedTether(ctx, ctx.discardPos.clone().setY(tableY + 0.55), ctx.actorPos.clone().setY(1.05), 0xfef08a, dur * 0.86, 0.72, 0.056);

        emitP(ctx.actorPos.clone().setY(1.1), 0xfde047, 22, 3.6, 0.9, -1.0);
      } else if (spec.variant === 'graveCrack') {
        ctx.deadSeatPositions.forEach((seat, idx) => {
          if (ctx.outcome?.targets && !ctx.outcome.targets.includes(seat.id)) return;
          const { group, leftHalf, rightHalf } = createGravestoneGroup(0x4ade80);
          group.position.copy(seat.pos).setY(tableY);
          trackProp(ctx, group, dur, (t) => {
            const opening = Math.max(0, Math.min(1, (t - 0.12) / 0.22));
            leftHalf.position.x = -opening * 0.3;
            rightHalf.position.x = opening * 0.3;
            group.scale.setScalar(holdEnvelope(t, 0.1, 0.85));
          });
          ctx.spawnFlyingCard(ctx.cardBackTex, seat.pos.clone().setY(1.1), ctx.deckPos.clone().setY(tableY + 0.3), 1.9, dur * 0.32, idx * 0.12, 0, dur * (0.36 + idx * 0.025));
        });
        ctx.spawnShockRing(ctx.deckPos.clone().setY(tableY), spec.primaryHex, 2.4, dur * 0.65);
      } else {
        for (const d of (spec.variant === 'feedStreams' || spec.variant === 'ghostClaw' ? [] : deadList)) {
          const colMat = createEnergyRibbonShaderMat(spec.primaryHex, spec.secondaryHex);
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.82, 2.85, 18, 1, true), colMat);
          col.position.copy(d.pos).setY(tableY + 1.42);
          trackProp(ctx, col, dur * 0.9, (t) => {
            colMat.uniforms.uTime.value = t * dur;
            colMat.uniforms.uOpacity.value = holdEnvelope(t, 0.14, 0.8) * 0.94;
          });
          ctx.spawnShockRing(d.pos.clone().setY(tableY), spec.primaryHex, 3.6, dur * 0.85);
          emitP(d.pos.clone().setY(0.9), spec.primaryHex, 22, 4.0, 1.0, -1.5);
        }
        if (spec.variant === 'feedStreams') {
          for (const s of ctx.allAliveSeatPositions) {
            if (!ctx.targetId || (ctx.outcome?.targets && !ctx.outcome.targets.includes(s.id))) continue;
            spawnCurvedTether(ctx, s.pos.clone().setY(1.0), ctx.targetPos.clone().setY(1.0), spec.primaryHex, dur * 0.7, 0.65, 0.048);
            ctx.spawnFlyingCard(ctx.cardBackTex, s.pos.clone().setY(1), ctx.targetPos.clone().setY(1), 1.8, dur * 0.4, 0, 0, dur * 0.3);
          }
        } else if (spec.variant === 'ghostClaw') {
          const endG = ctx.targetId ? ctx.targetPos.clone().setY(1.1) : center;
          spawnCurvedTether(ctx, ctx.actorPos.clone().setY(0.85), endG, spec.primaryHex, dur * 0.82, 0.92, 0.088);
          const claw = createClawGroup(0x4ade80, 1.5);
          claw.position.copy(endG).setY(1.25);
          claw.lookAt(ctx.actorPos.clone().setY(1.1));
          trackProp(ctx, claw, dur * 0.85, (t) => {
            claw.scale.setScalar(0.8 + holdEnvelope(t, 0.14, 0.78) * 0.55);
          });
        }
      }
      break;
    }

    case 'skyInferno': {
      if (spec.variant === 'scorchEnv') {
        const ringMat = createRuneCircleShaderMat(0xfde047, 0xf97316);
        const burst = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 5.2), ringMat);
        burst.rotation.x = -Math.PI / 2;
        burst.position.copy(center).setY(tableY + 0.08);
        trackProp(ctx, burst, dur * 0.88, (t) => {
          ringMat.uniforms.uTime.value = t * dur;
          burst.scale.setScalar(0.5 + t * 1.15);
          ringMat.uniforms.uOpacity.value = holdEnvelope(t, 0.1, 0.75);
        });
        if (ctx.fxMeta?.movedCount) ctx.spawnFlyingCard(ctx.cardBackTex, ctx.discardPos.clone().setY(tableY + 0.35), ctx.actorPos.clone().setY(1.05), 2.1, dur * 0.56, 0.15, 1, dur * 0.3);
        emitP(center.clone().setY(tableY + 0.7), 0xf97316, 28, 4.5, 0.95, -1.4);
      } else if (spec.variant === 'moonfallDrop') {
        const moonMat = createFireballShaderMat(0xc084fc, 0x6366f1);
        const meteor = new THREE.Mesh(new THREE.SphereGeometry(0.95, 18, 14), moonMat);
        trackProp(ctx, meteor, dur * 0.85, (t) => {
          moonMat.uniforms.uTime.value = t * dur;
          const descent = Math.min(1, t / 0.58);
          const dropY = tableY + 3.6 - descent * descent * 3;
          meteor.position.set(0, dropY, 0);
          meteor.scale.setScalar(holdEnvelope(t, 0.08, 0.76) * 1.15);
          moonMat.uniforms.uOpacity.value = holdEnvelope(t, 0.08, 0.78);
        });
        for (const s of ctx.allAliveSeatPositions) {
          if (s.id !== ctx.actorId) {
            ctx.spawnShockRing(s.pos.clone().setY(tableY + 0.06), 0x818cf8, 2.4, dur * 0.72);
          }
        }
        emitP(center.clone().setY(tableY + 0.55), 0xa78bfa, 30, 4.6, 0.95, -1.6);
      } else if (spec.variant === 'hourglassPulse') {
        const hg = new THREE.Group();
        const coneGeo = new THREE.ConeGeometry(0.62, 0.88, 16, 1, true);
        const mTop = new THREE.Mesh(coneGeo, new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xd97706, emissiveIntensity: 0.72, transparent: true, opacity: 0.84, side: THREE.DoubleSide }));
        mTop.position.y = 0.45;
        mTop.rotation.x = Math.PI;
        const mBot = new THREE.Mesh(coneGeo.clone(), new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.76, transparent: true, opacity: 0.84, side: THREE.DoubleSide }));
        mBot.position.y = -0.45;
        hg.add(mTop, mBot);
        hg.position.copy(center).setY(tableY + 1.38);
        trackProp(ctx, hg, dur, (t) => {
          hg.rotation.z = t < 0.25 ? (t / 0.25) * Math.PI : Math.PI;
          mTop.scale.y = 1 - 0.8 * t;
          mBot.scale.y = 0.2 + 0.8 * t;
          hg.scale.setScalar(holdEnvelope(t, 0.14, 0.82) * 1.25);
        });
      } else {
        const collectBombs = spec.variant === 'catomicRise';
        const layers = Math.min(isLow ? 4 : 6, collectBombs ? 6 : ctx.fxMeta?.discardedCount ?? 0);
        for (let i = 0; i < layers; i += 1) {
          const leaf = makeCardMesh(ctx.cardBackTex, 0.58, 0.85);
          const angle = Math.PI * 2 * i / layers;
          trackProp(ctx, leaf, dur, (t) => {
            const phase = THREE.MathUtils.smoothstep(t, 0.12, 0.78);
            const radius = collectBombs ? 1.2 * (1 - phase) : 0.7 * phase;
            leaf.position.copy(ctx.deckPos);
            leaf.position.x += Math.cos(angle) * radius;
            leaf.position.z += Math.sin(angle) * radius;
            leaf.position.y = tableY + 0.25 + i * 0.05 + Math.sin(phase * Math.PI) * (collectBombs ? 1.1 : 0.55);
            leaf.rotation.set(-Math.PI / 2 + Math.sin(phase * Math.PI) * 0.65, 0, angle * (1 - phase));
            leaf.scale.setScalar(collectBombs ? holdEnvelope(t) : Math.max(0.01, 1 - phase));
          });
        }
        const focus = collectBombs ? createBombProp(0.68).group : new THREE.Mesh(
          new THREE.ConeGeometry(0.72, 1.6, 7), new THREE.MeshBasicMaterial({color: spec.primaryHex}),
        );
        focus.position.copy(ctx.deckPos).setY(tableY + 0.72);
        trackProp(ctx, focus, dur, t => {
          focus.scale.setScalar(holdEnvelope(t, collectBombs ? 0.62 : 0.22, 0.8));
          focus.rotation.y = t * 1.8;
        });

      }
      ctx.spawnShockRing(ctx.deckPos.clone().setY(tableY + 0.05), spec.primaryHex, 4.8, dur * 0.85);
      break;
    }

    case 'gambleDice': {
      const diceVals = ctx.fxMeta?.dice?.filter(value => Number.isInteger(value) && value >= 1 && value <= 6) ?? [];
      if (diceVals.length === 0) {
        const pending = new THREE.Mesh(new THREE.BoxGeometry(.62,.62,.62), new THREE.MeshStandardMaterial({color: spec.primaryHex, metalness:.5, roughness:.3}));
        pending.position.copy(center).setY(tableY+.7);
        trackProp(ctx,pending,dur,t => { pending.rotation.set(t*5,t*7,t*3); pending.scale.setScalar(holdEnvelope(t,.14,.8)); });
        break;
      }
      const isWin = ctx.fxMeta?.won;
      const bodyHex = spec.variant === 'bronze' ? 0xb45309 : spec.variant === 'silver' ? 0xe2e8f0 : 0x991b1b;
      const borderHex = spec.variant === 'silver' ? '#38bdf8' : '#fde047';

      if (spec.variant === 'magic') {
        const makeZone = (lbl: string, sub: string, col: string, xOff: number) => {
          const zTex = makeCanvasTexture(220, 140, (c, w, h) => {
            c.fillStyle = 'rgba(15, 23, 42, 0.88)';
            c.beginPath();
            c.roundRect(8, 8, w - 16, h - 16, 22);
            c.fill();
            c.lineWidth = 6;
            c.strokeStyle = col;
            c.stroke();
            c.font = '900 44px "Be Vietnam Pro", system-ui, sans-serif';
            c.textAlign = 'center';
            c.fillStyle = col;
            c.fillText(lbl, w / 2, 62);
            c.font = 'bold 26px "Be Vietnam Pro", system-ui, sans-serif';
            c.fillStyle = '#e2e8f0';
            c.fillText(sub, w / 2, 104);
          });
          const m = new THREE.Mesh(
            new THREE.PlaneGeometry(1.32, 0.84),
            new THREE.MeshBasicMaterial({ map: zTex, transparent: true, opacity: 0.94, side: THREE.DoubleSide }),
          );
          m.rotation.x = -Math.PI / 2;
          m.position.set(xOff, tableY + 0.04, 0.14);
          return m;
        };
        const zTai = makeZone('TÀI', '4 – 6', '#facc15', 0.92);
        const zXiu = makeZone('XỈU', '1 – 3', '#38bdf8', -0.92);
        const zoneGroup = new THREE.Group();
        zoneGroup.add(zTai, zXiu);
        trackProp(ctx, zoneGroup, dur, (t) => {
          const highlight = t > 0.48 ? 1 + Math.sin((t - 0.48) * Math.PI * 4) * 0.14 : 1;
          if (diceVals[0] >= 4) {
            zTai.scale.setScalar(highlight);
            (zXiu.material as THREE.MeshBasicMaterial).opacity = t > 0.48 ? 0.35 : 0.92;
          } else {
            zXiu.scale.setScalar(highlight);
            (zTai.material as THREE.MeshBasicMaterial).opacity = t > 0.48 ? 0.35 : 0.92;
          }
        });
      }

      let phase2Done = false;
      diceVals.forEach((faceVal, idx) => {
        const dieSize = spec.variant === 'silver' ? 0.66 : 0.62;
        const die = createDieMesh(bodyHex, spec.variant === 'silver' ? '#0f172a' : '#ffffff', borderHex, dieSize);
        const shadowDisc = new THREE.Mesh(
          new THREE.CircleGeometry(dieSize * 0.75, 18),
          new THREE.MeshBasicMaterial({ color: 0x020617, transparent: true, opacity: 0.48, depthWrite: false }),
        );
        shadowDisc.rotation.x = -Math.PI / 2;
        const roller = spec.variant === 'duelDice'
          ? (idx === 0 ? ctx.targetPos : ctx.target2Pos ?? center)
          : ctx.actorPos;
        const startPos = roller.clone().setY(1.35);
        const landPos = diceVals.length === 1
          ? center.clone().setY(tableY + dieSize * 0.54)
          : center.clone().add(new THREE.Vector3(idx === 0 ? -0.68 : 0.68, 0, 0)).setY(tableY + dieSize * 0.54);
        const targetRot = getDieTopRotation(faceVal);

        trackProp(ctx, shadowDisc, dur, (t) => {
          const p = Math.min(1, t / 0.48);
          shadowDisc.position.lerpVectors(startPos, landPos, Math.min(1, p * 1.15));
          shadowDisc.position.y = tableY + 0.03;
          const air = Math.abs(Math.sin(p * Math.PI * 2.5)) * (1 - p);
          shadowDisc.scale.setScalar(1 - air * 0.45);
        });

        trackProp(ctx, die, dur, (t) => {
          if (t < 0.48) {
            const p = t / 0.48;
            die.position.lerpVectors(startPos, landPos, Math.min(1, p * 1.15));
            const bounce = Math.abs(Math.sin(p * Math.PI * 2.5)) * (1 - p) * 1.35;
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
              ctx.spawnShockRing(landPos.clone().setY(tableY + 0.04), isWin === undefined ? spec.primaryHex : isWin ? 0xfacc15 : 0xef4444, 3.8, 0.65);
              emitP(landPos, isWin === undefined ? spec.secondaryHex : isWin ? 0xfde047 : 0xef4444, 30, 4.4, 0.95, 2.5);
              if (isWin !== undefined && spec.variant === 'duelDice' && diceVals.length === 2 && diceVals[0] !== diceVals[1]) {
                if (!ctx.targetId || !ctx.target2Pos) return;
                const firstWins = diceVals[0] > diceVals[1];
                const winner = firstWins ? ctx.targetPos : ctx.target2Pos;
                const loser = firstWins ? ctx.target2Pos : ctx.targetPos;
                const moved = Math.min(2, ctx.fxMeta?.movedCount ?? 0);
                for (let i=0;i<moved;i++) ctx.spawnFlyingCard(ctx.cardBackTex,loser.clone().setY(1.05),winner.clone().setY(1.05),2.0,.5,(i-.5)*.15,1,i*.13);
              } else if (spec.variant === 'magic' && isWin !== undefined) {
                const recipient = isWin ? ctx.targetPos : ctx.actorPos;
                const count = isWin ? 2 : 1;
                for (let i = 0; i < count; i++) {
                  const arrow = createCrystalArrowMesh(0xef4444, 0.8);
                  const from = landPos.clone().setY(1.1);
                  const to = recipient.clone().setY(1.1);
                  trackProp(ctx, arrow, 0.65, t => {
                    const u = THREE.MathUtils.clamp((t - i * 0.13) / 0.74, 0, 1);
                    arrow.position.lerpVectors(from, to, u);
                    arrow.lookAt(to);
                    arrow.scale.setScalar(Math.sin(u * Math.PI));
                  });
                }
                if (!isWin && ctx.fxMeta?.movedCount) {
                  ctx.spawnFlyingCard(ctx.cardBackTex, ctx.actorPos, ctx.discardPos, 1.8, 0.48, 0, 1);
                }
              } else if (isWin !== undefined && (spec.variant === 'bronze' || spec.variant === 'silver')) {
                const count = Math.min(10, ctx.fxMeta?.movedCount ?? 0);
                const from = isWin ? ctx.deckPos : ctx.actorPos;
                const to = isWin ? ctx.actorPos : ctx.discardPos;
                for (let i = 0; i < count; i++) {
                  ctx.spawnFlyingCard(ctx.cardBackTex, from.clone().setY(1), to.clone().setY(1), 1.95, 0.48, (i - count / 2) * 0.08, 1, i * 0.055);
                }
              }
            }
          }
        });
      });
      break;
    }

    case 'gambleCoin': {
      const coinResult=ctx.fxMeta?.coin;
      if (!coinResult) {
        const pending=createCoinMesh(.58); pending.position.copy(center).setY(tableY+1.1);
        trackProp(ctx,pending,dur,t=>{pending.rotation.x=t*Math.PI*8;pending.scale.setScalar(holdEnvelope(t,.14,.8));});
        break;
      }
      const isHeads = coinResult === 'heads';
      const coin = createCoinMesh(0.58);
      const start = ctx.actorPos.clone().setY(1.3);
      const apexCenter = center.clone().setY(tableY + 0.1);
      const { group: sideBomb, spark } = createBombProp(1.0);
      sideBomb.position.copy(apexCenter).add(new THREE.Vector3(1.05, 0.25, 0.2));
      let resolved = false;

      trackProp(ctx, sideBomb, dur, (t) => {
        if (t < 0.52) {
          sideBomb.scale.setScalar(0.95 + Math.sin(t * 28) * 0.08);
          spark.scale.setScalar(1 + Math.sin(t * 36) * 0.4);
        } else if (isHeads) {
          const b = (t - 0.52) / 0.48;
          spark.visible = false;
          sideBomb.scale.setScalar(Math.max(0.01, 1 - b * 1.4));
        } else {
          sideBomb.visible = false;
        }
      });

      trackProp(ctx, coin, dur, (t) => {
        if (t < 0.52) {
          const p = t / 0.52;
          coin.position.lerpVectors(start, apexCenter, p);
          coin.position.y = apexCenter.y + Math.sin(p * Math.PI) * 2.55;
          coin.rotation.x = (isHeads ? 0 : Math.PI) + (1 - p) * Math.PI * 10;
        } else {
          coin.position.copy(apexCenter);
          coin.rotation.set(isHeads ? 0 : Math.PI, 0, isHeads ? 0 : (t - 0.52) * 3.5);
          if (!resolved) {
            resolved = true;
            ctx.addCameraShake(0.45, isHeads ? 0.14 : 0.24);
            ctx.spawnShockRing(apexCenter, isHeads ? 0xfacc15 : 0xef4444, 4.2, 0.72);
            emitP(apexCenter, isHeads ? 0xfde047 : 0xef4444, 30, 4.8, 0.95, 2.8);
            if (!isHeads) {
              const fm = createFireballShaderMat(0xf97316, 0xef4444);
              const fb = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), fm);
              fb.position.copy(sideBomb.position);
              trackProp(ctx, fb, dur * 0.45, (ft) => {
                fm.uniforms.uTime.value = ft;
                fb.scale.setScalar(1.0 + Math.pow(ft, 0.45) * 3.0);
                fm.uniforms.uOpacity.value = Math.max(0, 1 - ft);
              });
            }
          }
        }
      });
      break;
    }

    case 'rpsClash': {
      const rps = ctx.fxMeta?.rps;
      if (!rps) break;
      const pA = createRpsPlaque(rps.a, spec.primaryHex);
      const pB = createRpsPlaque(rps.b, spec.secondaryHex);
      pA.scale.setScalar(1.42);
      pB.scale.setScalar(1.42);
      const sA = ctx.actorPos.clone().setY(1.35);
      const sB = (ctx.targetId ? ctx.targetPos : center.clone().add(new THREE.Vector3(0, 0, -2.5))).clone().setY(1.35);
      let clashed = false;
      trackProp(ctx, pA, dur, (t) => {
        const meet = t < 0.35 ? t / 0.35 : 1 - Math.max(0, t - 0.78) * 1.2;
        pA.position.lerpVectors(sA, center.clone().add(new THREE.Vector3(-0.62, 0.78, 0)), Math.max(0, Math.min(1, meet)));
        pA.lookAt(0, 5.5, 8.2);
      });
      trackProp(ctx, pB, dur, (t) => {
        const meet = t < 0.35 ? t / 0.35 : 1 - Math.max(0, t - 0.78) * 1.2;
        pB.position.lerpVectors(sB, center.clone().add(new THREE.Vector3(0.62, 0.78, 0)), Math.max(0, Math.min(1, meet)));
        pB.lookAt(0, 5.5, 8.2);
        if (t >= 0.35 && !clashed) {
          clashed = true;
          ctx.addCameraShake(0.45, 0.16);
          ctx.spawnShockRing(center.clone().setY(tableY + 0.05), 0xfacc15, 3.8, 0.68);
          emitP(center.clone().setY(1.35), 0xfde047, 28, 4.6, 0.9, 2.2);
        }
      });
      break;
    }

    case 'ritualCast': {
      // Act 1: Custom GLSL Arcane Rune Circle on tea table + converging crystal shards
      const runeMat = createRuneCircleShaderMat(0xe0f2fe, spec.secondaryHex);
      const runeDisk = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), runeMat);
      runeDisk.rotation.x = -Math.PI / 2;
      runeDisk.position.set(0, tableY + 0.04, 0);

      const sacCount = Math.max(0, Math.min(20, ctx.fxMeta?.sacrificeCount ?? 0));
      for (let i = 0; i < sacCount; i += 1) {
        const shard = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.18, 0),
          new THREE.MeshBasicMaterial({ color: 0xe0f2fe }),
        );
        const startS = ctx.actorPos.clone().add(new THREE.Vector3((i - (sacCount - 1) / 2) * 0.28, 1.05, 0));
        trackProp(ctx, shard, dur * 0.45, (t) => {
          shard.position.lerpVectors(startS, center.clone().setY(tableY + 0.55), t);
          shard.rotation.y = t * Math.PI * 4;
          shard.scale.setScalar(1 - t * 0.4);
        });
      }

      trackProp(ctx, runeDisk, dur, (t) => {
        runeMat.uniforms.uTime.value = t * dur;
        runeDisk.rotation.z = t * Math.PI * 0.9;
        runeMat.uniforms.uOpacity.value = holdEnvelope(t, 0.12, 0.82) * 0.95;
      });

      // Act 2: Bespoke Hero 3D Ritual Manifestation across ALL 10 Ritual variants
      if (spec.variant === 'decayArrows') {
        const nArrows = sacCount;
        for (let i = 0; i < nArrows; i += 1) {
          const arr = createCrystalArrowMesh(0xbe123c, 1.28);
          const startA = center.clone().add(new THREE.Vector3((i - (nArrows - 1) / 2) * 0.42, 2.45, -0.2));
          const endA = ctx.targetPos.clone().setY(0.95);
          trackProp(ctx, arr, dur * 0.78, (t) => {
            const p = Math.max(0, Math.min(1, (t - i * 0.07) / 0.62));
            arr.position.lerpVectors(startA, endA, p);
            arr.lookAt(endA);
          });
        }
      } else if (spec.variant === 'tributeBeams') {
        for (const s of ctx.allAliveSeatPositions) {
          if (s.id !== ctx.actorId) {
            spawnCurvedTether(ctx, center.clone().setY(1.05), s.pos.clone().setY(1.05), 0xfacc15, dur * 0.85, 0.75, 0.052);
            ctx.spawnFlyingCard(ctx.cardBackTex, s.pos.clone().setY(1.0), ctx.actorPos.clone().setY(1.0), 2.1, dur * 0.55, 0.1, 1, dur * 0.32);
          }
        }
      } else if (spec.variant === 'soulLink') {
        const pA = ctx.targetPos.clone().setY(1.1);
        const pB = (ctx.target2Pos ?? ctx.actorPos).clone().setY(1.1);
        spawnCurvedTether(ctx, pA, pB, 0x8b5cf6, dur * 0.94, 0.95, 0.085);
      } else if (spec.variant === 'ultimateRecall') {
        const vMat = createVortexShaderMat(0xfef08a, 0xfacc15);
        const portal = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), vMat);
        portal.rotation.x = -Math.PI / 2;
        portal.position.copy(ctx.discardPos).setY(tableY + 0.14);
        trackProp(ctx, portal, dur * 0.9, (t) => {
          vMat.uniforms.uTime.value = t * dur;
          vMat.uniforms.uOpacity.value = holdEnvelope(t, 0.14, 0.8);
        });
        for (let i = 0; i < Math.min(11,Math.max(0,(ctx.outcome?.actorAfter ?? 0)-(ctx.outcome?.actorBefore ?? 0))); i += 1) {
          ctx.spawnFlyingCard(ctx.cardBackTex, ctx.discardPos.clone().setY(tableY + 0.35), ctx.actorPos.clone().setY(1.1), 2.35, dur * 0.55, 0.1 * i, 2, dur * (0.28 + i * 0.09));
        }
      } else if (spec.variant === 'supremeOrder') {
        const grp = new THREE.Group();
        const cageMat = createShieldGlassShaderMat(0xbae6fd);
        const cage = new THREE.Mesh(new THREE.IcosahedronGeometry(1.15, 0), cageMat);
        grp.add(cage);
        const orbGeo = new THREE.OctahedronGeometry(0.14, 0);
        const orbs: THREE.Mesh[] = [];
        for (let i = 0; i < 5; i += 1) {
          const o = new THREE.Mesh(orbGeo.clone(), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
          o.userData.ang = (i / 5) * Math.PI * 2;
          orbs.push(o);
          grp.add(o);
        }
        orbGeo.dispose();
        grp.position.copy(ctx.actorPos).setY(1.15);
        trackProp(ctx, grp, dur, (t) => {
          cageMat.uniforms.uTime.value = t * dur;
          cage.rotation.y = t * Math.PI;
          const env = holdEnvelope(t, 0.14, 0.82);
          cageMat.uniforms.uOpacity.value = env * 0.88;
          orbs.forEach((o) => {
            const a = (o.userData.ang as number) + t * Math.PI * 3;
            o.position.set(Math.cos(a) * 1.05, 0.5 + Math.sin(a * 2) * 0.14, Math.sin(a) * 1.05);
          });
        });
      } else if (spec.variant === 'equalizeScales') {
        const scales = new THREE.Group();
        const beamMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.78, roughness: 0.22 });
        const beam = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.09, 0.12), beamMat);
        const panL = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.32, 0.1, 14), new THREE.MeshBasicMaterial({ color: 0xbae6fd }));
        panL.position.set(-1.02, -0.45, 0);
        const panR = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.32, 0.1, 14), new THREE.MeshBasicMaterial({ color: 0xe11d48 }));
        panR.position.set(1.02, -0.45, 0);
        beam.add(panL, panR);
        scales.add(beam);
        scales.position.copy(center).setY(tableY + 1.48);
        trackProp(ctx, scales, dur, (t) => {
          beam.rotation.z = Math.sin(Math.min(1,t/.62)*Math.PI*2)*.38*Math.max(0,1-t/.62);
          scales.scale.setScalar(holdEnvelope(t, 0.14, 0.82) * 1.15);
        });
        for (const s of ctx.allAliveSeatPositions) {
          if (s.id !== ctx.actorId) {
            ctx.spawnFlyingCard(ctx.cardBackTex, s.pos.clone().setY(1.0), ctx.discardPos.clone().setY(tableY + 0.35), 1.85, 0.48, 0.3, 2, dur * 0.36);
          }
        }
      } else if (spec.variant === 'forbiddenSeal') {
        const grp = new THREE.Group();
        const cardMesh = makeCardMesh(ctx.fxMeta?.resolvedCardType ? ctx.createCardTexture(ctx.fxMeta.resolvedCardType) : ctx.cardBackTex, 0.96, 1.38);
        const chainMat = createSoulChainShaderMat(0xef4444);
        const c1 = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.09, 0.05), chainMat);
        c1.rotation.z = 0.68;
        const c2 = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.09, 0.05), chainMat);
        c2.rotation.z = -0.68;
        grp.add(cardMesh, c1, c2);
        grp.position.copy(center).setY(tableY + 1.28);
        trackProp(ctx, grp, dur, (t) => {
          chainMat.uniforms.uTime.value = t * dur;
          grp.rotation.y = t * Math.PI * 1.4;
          grp.scale.setScalar(holdEnvelope(t, 0.14, 0.8) * 1.15);
        });
      } else if (spec.variant === 'soulPurge') {
        const vMat = createVortexShaderMat(0xe9d5ff, 0xa855f7);
        const vortex = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), vMat);
        vortex.rotation.x = -Math.PI / 2;
        vortex.position.copy(center).setY(tableY + 0.14);
        trackProp(ctx, vortex, dur, (t) => {
          vMat.uniforms.uTime.value = t * dur;
          vMat.uniforms.uOpacity.value = holdEnvelope(t, 0.14, 0.8);
        });
        const srcList = ctx.deadSeatPositions.length > 0 ? ctx.deadSeatPositions : [{ id: 'center', pos: center }];
        srcList.forEach((d, i) => {
          ctx.spawnFlyingCard(ctx.cardBackTex, d.pos.clone().setY(0.95), ctx.actorPos.clone().setY(1.05), 2.15, 0.52, i * 0.2, 1, dur * 0.3 + i * 0.08);
        });
      } else if (spec.variant === 'undeadPact') {
        const dest = ctx.targetId ? ctx.targetPos : center;
        const domeMat = createShieldGlassShaderMat(0x84cc16);
        const sentinel = new THREE.Mesh(new THREE.IcosahedronGeometry(1.05, 0), domeMat);
        sentinel.position.copy(dest).setY(1.05);
        trackProp(ctx, sentinel, dur * 0.9, (t) => {
          domeMat.uniforms.uTime.value = t * dur;
          sentinel.rotation.y = t * Math.PI * 1.5;
          domeMat.uniforms.uOpacity.value = holdEnvelope(t, 0.15, 0.8) * 0.85;
        });
        spawnCurvedTether(ctx, dest.clone().setY(1.05), ctx.actorPos.clone().setY(1.05), 0x84cc16, dur * 0.88, 0.85, 0.068);
        emitP(dest.clone().setY(0.95), 0x84cc16, 22, 3.8, 0.95, -1.2);
      } else if (spec.variant === 'secretArtSwap') {
        const dest = ctx.targetId ? ctx.targetPos : center;
        for (const pt of [ctx.actorPos, dest]) {
          const pMat = createVortexShaderMat(0xe9d5ff, 0xa855f7);
          const portal = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 2.35), pMat);
          portal.rotation.x = -Math.PI / 2;
          portal.position.copy(pt).setY(tableY + 0.12);
          trackProp(ctx, portal, dur * 0.92, (t) => {
            pMat.uniforms.uTime.value = t * dur;
            pMat.uniforms.uOpacity.value = holdEnvelope(t, 0.12, 0.82);
          });
        }
        ctx.spawnFlyingCard(ctx.createCardTexture('ritualSecretArt'), ctx.actorPos.clone().setY(1.08), dest.clone().setY(1.08), 2.35, dur * 0.62, 0.2, 1, dur * 0.22);
        for (let i = 0; i < Math.min(12, ctx.fxMeta?.movedCount ?? 0); i += 1) {
          ctx.spawnFlyingCard(ctx.cardBackTex, dest.clone().setY(1.02), ctx.actorPos.clone().setY(1.02), 2.05 + i * 0.12, dur * 0.6, (i - 1) * 0.16, -1, dur * (0.28 + i * 0.08));
        }
      } else if (spec.variant === 'ascension') {
        const before = Math.min(12, ctx.fxMeta?.sacrificeCount ?? 0);
        for(let i=0;i<before;i++) {
          const card=makeCardMesh(ctx.cardBackTex,.48,.7);
          const from=ctx.actorPos.clone().add(new THREE.Vector3((i-(before-1)/2)*.15,1.0,0));
          trackProp(ctx,card,dur*.48,t=>{card.position.copy(from);card.position.y+=t*1.3;card.rotation.z=t*(i%2?1:-1);card.scale.setScalar(Math.max(.01,1-t));});
        }
        const wings=new THREE.Group();
        for(const side of [-1,1]) for(let i=0;i<5;i++) {
          const feather=new THREE.Mesh(new THREE.ConeGeometry(.12,.85+i*.12,5),new THREE.MeshBasicMaterial({color:i%2?0xfef08a:0xf97316,transparent:true,opacity:.9}));
          feather.position.set(side*(.25+i*.19),i*.09,0);feather.rotation.z=-side*(.4+i*.13);wings.add(feather);
        }
        const anchor=ctx.actorPos.clone().setY(1.2);
        trackProp(ctx,wings,dur,t=>{const rise=Math.max(0,Math.min(1,(t-.28)/.55));wings.position.copy(anchor);wings.position.y+=rise*1.7;wings.scale.setScalar(holdEnvelope(t,.32,.86)*(1+rise*.4));wings.rotation.y=Math.sin(t*6)*.18;});
        const after = Math.min(12, ctx.fxMeta?.movedCount ?? 0);
        for(let i=0;i<after;i++) ctx.spawnFlyingCard(ctx.cardBackTex,ctx.deckPos.clone().setY(tableY+.35),ctx.actorPos.clone().setY(1.05),2.1,.45,(i-after/2)*.06,1,dur*.56+i*.045);
      }
      break;
    }

    case 'envDomain': {
      const domain=new THREE.Group();
      const glow=new THREE.MeshBasicMaterial({color:spec.primaryHex,transparent:true,opacity:.8,side:THREE.DoubleSide});
      const addBar=(w:number,h:number,d:number,x:number,y:number,z:number) => {
        const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),glow.clone());mesh.position.set(x,y,z);domain.add(mesh);return mesh;
      };
      const deck=ctx.deckPos.clone();
      if(spec.variant==='bottomDraw') {
        domain.position.copy(deck).setY(tableY+.08);
        for(let i=0;i<4;i++) addBar(.8,.045,.10,0,-.04-i*.08,i*.22-.3);
        const marker=new THREE.Mesh(new THREE.ConeGeometry(.14,.40,5),glow.clone());marker.rotation.z=-Math.PI/2;marker.position.set(.7,0,0);domain.add(marker);
        trackProp(ctx,domain,dur,t=>{domain.scale.setScalar(holdEnvelope(t,.12,.84));domain.position.x=deck.x+Math.max(0,t-.3)*.7;});
      } else if(spec.variant==='openTop') {
        domain.position.copy(deck).setY(tableY+.65);
        const eye=createMysticEyeMesh(spec.primaryHex,.75);domain.add(eye);
        const panel=makeCardMesh(ctx.cardBackTex,.55,.78);panel.position.y=-.35;domain.add(panel);
        trackProp(ctx,domain,dur,t=>{domain.scale.setScalar(holdEnvelope(t,.14,.84));panel.rotation.y=Math.min(1,t/.6)*Math.PI;eye.position.y=.4+Math.sin(t*Math.PI)*.25;});
      } else if(spec.variant==='silentValley') {
        domain.position.copy(center).setY(tableY+.9);
        const sigil=makeCardMesh(ctx.cardBackTex,.6,.86);domain.add(sigil);
        for(let i=0;i<5;i++) addBar(.05,.3+Math.abs(i-2)*.12,.07,(i-2)*.28,-.8,0);
        const seal=addBar(1.8,.10,.09,0,-.8,.1);
        trackProp(ctx,domain,dur,t=>{domain.scale.setScalar(holdEnvelope(t,.12,.84));seal.scale.x=.15+Math.min(1,t/.6)*.85;sigil.position.y=Math.sin(t*Math.PI)*.25;});
      } else if(spec.variant==='frozenSanctum') {
        domain.position.copy(center).setY(tableY);
        for(let i=0;i<8;i++){const angle=i*Math.PI/4;const ice=new THREE.Mesh(new THREE.ConeGeometry(.22,1.5,5),new THREE.MeshBasicMaterial({color:i%2?0xbae6fd:0x38bdf8,transparent:true,opacity:.8}));ice.position.set(Math.cos(angle)*2.6,.7,Math.sin(angle)*2.6);domain.add(ice);}
        const blocked=addBar(3,.12,.12,0,1.1,0);blocked.rotation.z=.45;
        trackProp(ctx,domain,dur,t=>{domain.scale.setScalar(holdEnvelope(t,.14,.86));domain.children.forEach((child,i)=>{if(i<8)child.scale.y=Math.max(.03,Math.min(1,(t-i*.04)*4));});});
      } else if(spec.variant==='handLimit') {
        domain.position.copy(ctx.actorPos).setY(1.1);
        for(let i=0;i<5;i++){const card=makeCardMesh(ctx.cardBackTex,.35,.5);card.position.x=(i-2)*.39;domain.add(card);}
        const ceiling=addBar(2.3,.10,.65,0,1.3,0);
        trackProp(ctx,domain,dur,t=>{domain.scale.setScalar(holdEnvelope(t,.12,.84));ceiling.position.y=1.3-Math.min(1,t/.6)*.8;});
      } else if(spec.variant==='shuffleOnDraw') {
        domain.position.copy(deck).setY(tableY+.7);
        const left=createDeckStackMesh(ctx.cardBackTex,.6,.25,.9), right=createDeckStackMesh(ctx.cardBackTex,.6,.25,.9);domain.add(left,right);
        trackProp(ctx,domain,dur,t=>{const split=Math.sin(Math.min(1,t/.8)*Math.PI);domain.scale.setScalar(holdEnvelope(t,.12,.84));left.position.x=-split*.75;right.position.x=split*.75;left.rotation.y=split*.5;right.rotation.y=-split*.5;});
      } else if(spec.variant==='discardTax') {
        domain.position.copy(ctx.discardPos).setY(tableY+.7);
        const gate=addBar(.12,1.4,.12,-.55,0,0);addBar(.12,1.4,.12,.55,0,0);addBar(1.2,.12,.12,0,.7,0);
        const tax=makeCardMesh(ctx.cardBackTex,.5,.7);domain.add(tax);
        trackProp(ctx,domain,dur,t=>{domain.scale.setScalar(holdEnvelope(t,.12,.84));tax.position.y=.8-Math.min(1,t/.7)*1.2;tax.scale.setScalar(1-Math.max(0,t-.55));gate.rotation.z=-.04;});
      } else if(spec.variant==='tripleDraw') {
        domain.position.copy(deck).setY(tableY+.8);
        for(let i=0;i<3;i++){const card=makeCardMesh(ctx.cardBackTex,.45,.65);card.position.x=(i-1)*.6;domain.add(card);const bolt=createCrystalArrowMesh(0xfacc15,.65);bolt.position.set((i-1)*.6,1.1,0);domain.add(bolt);}
        trackProp(ctx,domain,dur,t=>{domain.scale.setScalar(holdEnvelope(t,.12,.84));domain.children.forEach((child,i)=>{const step=Math.max(0,Math.min(1,(t-Math.floor(i/2)*.12)*3));child.position.y=i%2?1.4-step*.8:step*.2;});});
      } else if(spec.variant==='endlessDungeon') {
        domain.position.copy(center).setY(tableY+.65);
        for(let i=0;i<7;i++)addBar(.07,1.7,.07,(i-3)*.36,0,-.3);
        addBar(2.4,.10,.1,0,.85,-.3);addBar(2.4,.10,.1,0,-.85,-.3);
        const die=new THREE.Mesh(new THREE.BoxGeometry(.5,.5,.5),new THREE.MeshStandardMaterial({color:0x7f1d1d,metalness:.6,roughness:.25}));die.position.z=.25;domain.add(die);
        trackProp(ctx,domain,dur,t=>{domain.scale.setScalar(holdEnvelope(t,.14,.84));die.rotation.set(t*7,t*5,t*3);});
      }
      emitP(center.clone().setY(tableY+.45),spec.secondaryHex,12,2.2,.6,-.5);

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
  private pileAnchorKey = '';
  private tableSpinMeshes: THREE.Object3D[] = [];
  private dungeonDie: THREE.Mesh | null = null;
  private dungeonHaloMat: THREE.MeshBasicMaterial | null = null;
  private dungeonSpinTimer = 0;
  private lastDungeonRollKey = '';
  private silentRingMat: THREE.MeshBasicMaterial | null = null;
  private envRimLightMat: THREE.MeshBasicMaterial | null = null;
  private statusKey = '';
  private seatOrbs: Array<{ orb: THREE.Object3D; angle: number }> = [];
  private shaderUniforms: Array<Record<string, { value: unknown }>> = [];

  constructor() {
    this.group.name = 'persistent-table-effects';
    this.group.add(this.envGroup, this.statusGroup);
  }

  private rebuildEnvProp(
    env: EnvironmentType | null,
    tableY: number,
    deckPos: THREE.Vector3,
    discardPos: THREE.Vector3,
  ): void {
    this.currentEnv = env;
    this.tableSpinMeshes = [];
    this.dungeonDie = null;
    this.dungeonHaloMat = null;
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
        addRing(0.68, 0.24, 0x0ea5e9, tableY + 0.02, deckPos.x, deckPos.z, 0.6);
        break;
      }
      case 'envOpenTop': {
        const ring = addRing(0.75, 0.05, 0xa855f7, tableY + 0.58, deckPos.x, deckPos.z, 0.74).mesh;
        this.tableSpinMeshes.push(ring);
        break;
      }
      case 'envSilentValley': {
        const { mat } = addRing(3.48, 0.09, 0x10b981, tableY + 0.02, 0, 0, 0.58);
        this.silentRingMat = mat;
        break;
      }
      case 'envFrozenSanctum': {
        addRing(3.48, 0.08, 0x38bdf8, tableY + 0.02, 0, 0, 0.52);
        const geo = new THREE.ConeGeometry(0.12, 0.38, 5);
        for (let i = 0; i < 8; i += 1) {
          const a = (i / 8) * Math.PI * 2;
          const crystalMat = createIceCrystalShaderMat(0xbae6fd);
          const crystal = new THREE.Mesh(geo.clone(), crystalMat);
          crystal.position.set(Math.cos(a) * 3.5, tableY + 0.16, Math.sin(a) * 3.5);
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
        const swirl = addRing(0.75, 0.12, 0x8b5cf6, tableY + 0.03, deckPos.x, deckPos.z, 0.72).mesh;
        this.tableSpinMeshes.push(swirl);
        break;
      }
      case 'envDiscardTax': {
        const { mat } = addRing(0.72, 0.1, 0xe11d48, tableY + 0.02, discardPos.x, discardPos.z, 0.68);
        this.envRimLightMat = mat;
        break;
      }
      case 'envTripleDraw': {
        const { mat } = addRing(0.84, 0.08, 0xfacc15, tableY + 0.03, deckPos.x, deckPos.z, 0.75);
        this.envRimLightMat = mat;
        break;
      }
      case 'envEndlessDungeon': {
        addRing(3.46, 0.11, 0x991b1b, tableY + 0.02, 0, 0, 0.52);
        const { mat } = addRing(0.38, 0.1, 0xef4444, tableY + 0.42, 0, 0, 0.85);
        this.dungeonHaloMat = mat;
        this.dungeonDie = createDieMesh(0x7f1d1d, '#fef08a', '#fb923c', 0.42);
        this.dungeonDie.position.set(0, tableY + 0.76, 0);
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
    deckPos: THREE.Vector3 = new THREE.Vector3(-0.95, tableY, -0.35),
    discardPos: THREE.Vector3 = new THREE.Vector3(0.95, tableY, 0.35),
  ): { deckLiftY: number } {
    const nextPileKey = `${deckPos.x.toFixed(2)},${deckPos.z.toFixed(2)}|${discardPos.x.toFixed(2)},${discardPos.z.toFixed(2)}`;
    if (effectiveEnv !== this.currentEnv || nextPileKey !== this.pileAnchorKey) {
      this.pileAnchorKey = nextPileKey;
      this.rebuildEnvProp(effectiveEnv, tableY, deckPos, discardPos);
    }

    if (this.silentRingMat) {
      this.silentRingMat.opacity = (game.turnActionCardsPlayed ?? 0) >= 1 ? 0.16 : 0.62;
    }

    if (this.dungeonDie && game.dungeonRoll) {
      const k = `${game.dungeonRoll.playerId}|${game.dungeonRoll.roll}`;
      if (k !== this.lastDungeonRollKey) {
        this.lastDungeonRollKey = k;
        this.dungeonSpinTimer = 0.45;
        const r = getDieTopRotation(game.dungeonRoll.roll);
        this.dungeonDie.rotation.set(r.x, 0, r.z);
        if (this.dungeonHaloMat) {
          this.dungeonHaloMat.color.setHex(game.dungeonRoll.roll >= 4 ? 0xef4444 : 0x22c55e);
        }
      }
    }

    // Rebuild lightweight status overlays only when changed
    const nextStatusKey = [
      game.soulLink ? `${game.soulLink.playerIds[0]}-${game.soulLink.playerIds[1]}` : '',
      ...game.players
        .filter((p) => p.alive && (p.frozen || (p.supremeOrderTurns ?? 0) > 0 || p.solarShield || (p.exposedRounds ?? 0) > 0 || p.undeadShieldFor))
        .map((p) => `${p.id}:${p.frozen ? 1 : 0}:${p.supremeOrderTurns ?? 0}:${p.solarShield ? 1 : 0}:${p.exposedRounds ?? 0}:${p.undeadShieldFor ?? ''}`),
    ].join('|');

    if (nextStatusKey !== this.statusKey) {
      this.statusKey = nextStatusKey;
      this.seatOrbs = [];
      this.shaderUniforms = [];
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
          const { group, mats } = createGlacialCluster(0.88, 0x38bdf8);
          group.position.set(pos.x, pos.y + 0.08, pos.z);
          this.statusGroup.add(group);
          mats.forEach((m) => this.shaderUniforms.push(m.uniforms));
        }

        if ((p.supremeOrderTurns ?? 0) > 0) {
          const domeMat = createShieldGlassShaderMat(0xe0f2fe);
          domeMat.uniforms.uOpacity.value = 0.35;
          const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(0.96, 1), domeMat);
          dome.position.set(pos.x, pos.y + 0.9, pos.z);
          this.statusGroup.add(dome);
          this.shaderUniforms.push(domeMat.uniforms);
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

        if (p.solarShield) {
          const sunMat = createShieldGlassShaderMat(0xfbbf24);
          sunMat.uniforms.uOpacity.value = 0.34;
          const sunDome = new THREE.Mesh(new THREE.IcosahedronGeometry(0.92, 1), sunMat);
          sunDome.position.set(pos.x, pos.y + 0.88, pos.z);
          this.statusGroup.add(sunDome);
          this.shaderUniforms.push(sunMat.uniforms);
          const corona = new THREE.Mesh(
            new THREE.TorusGeometry(0.98, 0.055, 8, 28),
            new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.85 }),
          );
          corona.rotation.x = Math.PI / 2;
          corona.position.set(pos.x, pos.y + 0.14, pos.z);
          this.statusGroup.add(corona);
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
            const mid = start.clone().lerp(end, 0.5);
            mid.y += 0.55;
            const mat = createSoulChainShaderMat(0x84cc16);
            const tether = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(start, mid, end), 20, 0.028, 6, false), mat);
            this.statusGroup.add(tether);
            this.shaderUniforms.push(mat.uniforms);
          }
        }
      }

      if (game.soulLink) {
        const pA = seatPosById.get(game.soulLink.playerIds[0]);
        const pB = seatPosById.get(game.soulLink.playerIds[1]);
        if (pA && pB) {
          const start = pA.clone().setY(pA.y + 0.88);
          const end = pB.clone().setY(pB.y + 0.88);
          const mid = start.clone().lerp(end, 0.5);
          mid.y += 0.72;
          const mat = createSoulChainShaderMat(0x8b5cf6);
          const link = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(start, mid, end), 24, 0.044, 8, false), mat);
          this.statusGroup.add(link);
          this.shaderUniforms.push(mat.uniforms);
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
      if (this.dungeonSpinTimer > 0) {
        this.dungeonSpinTimer = Math.max(0, this.dungeonSpinTimer - 0.016);
        this.dungeonDie.rotation.y += 0.28;
      }
    }
    for (const entry of this.seatOrbs) {
      const a = entry.angle + elapsed * 1.6;
      const { cx, cy, cz } = entry.orb.userData as { cx: number; cy: number; cz: number };
      entry.orb.position.set(cx + Math.cos(a) * 0.82, cy, cz + Math.sin(a) * 0.82);
    }
    for (const uniforms of this.shaderUniforms) {
      if (uniforms.uTime) {
        uniforms.uTime.value = elapsed;
      }
    }
  }

  public dispose(): void {
    this.rebuildEnvProp(null, 0, new THREE.Vector3(), new THREE.Vector3());
    while (this.statusGroup.children.length > 0) {
      const ch = this.statusGroup.children[0];
      this.statusGroup.remove(ch);
      disposeObjectTree(ch);
    }
    this.shaderUniforms = [];
  }
}
