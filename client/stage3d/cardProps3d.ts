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
    const diceVals = ctx.fxMeta?.dice && ctx.fxMeta.dice.length > 0
      ? ctx.fxMeta.dice
      : spec.variant === 'duelDice' ? [6, 3] : [5];
    const isWin = ctx.fxMeta?.won ?? diceVals[0] >= 4;
    if (spec.variant === 'magic') {
      const f = diceVals[0];
      return `${f >= 4 ? 'TÀI' : 'XỈU'}: ${f} · ${isWin ? 'THẮNG!' : 'THUA!'}`;
    }
    if (spec.variant === 'duelDice' && diceVals.length >= 2) {
      return `CƯỢC: ${diceVals[0]} vs ${diceVals[1]} · ${isWin ? 'THẮNG!' : 'THUA!'}`;
    }
    return `XÚC XẮC: ${diceVals[0]} · ${isWin ? 'THẮNG!' : 'THUA!'}`;
  }
  if (spec.effectKind === 'gambleCoin') {
    const isHeads = (ctx.fxMeta?.coin ?? 'heads') === 'heads';
    return isHeads ? '★ NGỬA · GỠ BOM!' : '✕ SẤP · NỔ TUNG!';
  }
  if (spec.effectKind === 'rpsClash' && ctx.fxMeta?.rps) {
    const mapLabel = (c: 'rock' | 'paper' | 'scissors') =>
      c === 'rock' ? 'BÚA' : c === 'paper' ? 'BAO' : 'KÉO';
    return `${mapLabel(ctx.fxMeta.rps.a)} vs ${mapLabel(ctx.fxMeta.rps.b)}`;
  }
  if (spec.effectKind === 'ritualCast') {
    const sacCount = Math.max(1, Math.min(6, ctx.fxMeta?.sacrificeCount ?? 3));
    return `${ctx.displayLabel ?? spec.stampText} · HIẾN TẾ x${sacCount}`;
  }
  return ctx.displayLabel ?? spec.stampText;
}

/** Sleek modern faction-accented callout pill floating clearly ABOVE the deck & HTML HUD. */
export function spawnModernCallout(
  ctx: CardChoreographyContext,
  text: string,
  pos: THREE.Vector3,
  primaryHex: number,
  accentCss: string,
  durationSec = 1.05,
): void {
  const hexStr = `#${primaryHex.toString(16).padStart(6, '0')}`;
  const tex = makeCanvasTexture(512, 112, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.beginPath();
    c.roundRect(18, 18, w - 36, h - 36, 28);
    const bg = c.createLinearGradient(0, 18, 0, h - 18);
    bg.addColorStop(0, 'rgba(9, 13, 28, 0.94)');
    bg.addColorStop(1, 'rgba(2, 6, 23, 0.9)');
    c.fillStyle = bg;
    c.fill();
    c.lineWidth = 3.5;
    c.strokeStyle = hexStr;
    c.stroke();

    c.font = '800 34px "Be Vietnam Pro", system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = accentCss;
    c.shadowColor = hexStr;
    c.shadowBlur = 10;
    c.fillText(text, w / 2, h / 2 + 1, w - 72);
  });

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.position.copy(pos);
  sprite.scale.set(1.92, 0.44, 1);

  const startY = pos.y;
  trackProp(ctx, sprite, durationSec, (t) => {
    const ease = 1 - Math.pow(1 - t, 3);
    sprite.position.y = startY + ease * 0.22;
    const pop = t < 0.16 ? 0.68 + (t / 0.16) * 0.38 : t < 0.28 ? 1.06 - ((t - 0.16) / 0.12) * 0.06 : 1;
    sprite.scale.set(1.92 * pop, 0.44 * pop, 1);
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

  const labelPos = (
    spec.cameraShot === 'cauldron'
      ? ctx.deckPos
      : spec.cameraShot === 'target' && ctx.targetId
        ? ctx.targetPos
        : spec.cameraShot === 'wide'
          ? center
          : ctx.actorPos
  ).clone().setY(2.12);
  const dynamicCallout = resolveDynamicCallout(ctx, spec);
  spawnModernCallout(ctx, dynamicCallout, labelPos, spec.primaryHex, spec.accentCss, Math.min(1.25, dur * 0.85));

  switch (spec.effectKind) {
    case 'bombExplode': {
      const origin = spec.variant === 'megaWave' ? center.clone() : ctx.actorPos.clone().setY(1.05);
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
        if (t < 0.2) {
          const p = t / 0.2;
          bomb.scale.setScalar(0.92 + Math.sin(p * Math.PI * 6) * 0.16);
          spark.scale.setScalar(1.0 + 0.65 * Math.sin(p * 34));
        } else {
          if (!detonated) {
            detonated = true;
            bomb.visible = false;
            fireball.visible = true;
            ctx.addCameraShake(0.65, spec.variant === 'megaWave' ? 0.26 : 0.2);
            ctx.flashSceneLight(0xef4444, 6.4, origin);
            ctx.spawnShockRing(origin.clone().setY(tableY), 0xef4444, spec.variant === 'megaWave' ? 8.2 : 5.6, 0.78);
            emitP(origin, 0xef4444, 34, 5.4, 1.0, 4.8);
            emitP(origin, 0xfacc15, 22, 4.4, 0.85, 3.2);
            if (spec.variant === 'megaWave') {
              for (const s of ctx.allAliveSeatPositions) {
                ctx.spawnShockRing(s.pos.clone().setY(tableY), 0xf97316, 2.8, 0.55);
              }
            }
          }
          const b = (t - 0.2) / 0.8;
          const burstEase = Math.pow(b, 0.42);
          fireball.scale.setScalar(1.35 + burstEase * (spec.variant === 'megaWave' ? 4.4 : 3.2));
          const fade = b < 0.5 ? 1.0 : Math.max(0, 1 - (b - 0.5) / 0.5);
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
            st.lookAt(origin);
          });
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
          disk.scale.setScalar(1.0 + b * 2.8);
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

      if (spec.variant === 'crimsonRescue' && ctx.targetId) {
        spawnCurvedTether(ctx, ctx.actorPos.clone().setY(1.1), ctx.targetPos.clone().setY(1.1), 0xe11d48, dur * 0.6);
      }
      if (spec.variant === 'luckyClover') {
        const cloverGroup = new THREE.Group();
        const leafGeo = new THREE.CircleGeometry(0.14, 12);
        for (let i = 0; i < 4; i += 1) {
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
        for (const s of [-1, 1]) {
          ctx.spawnFlyingCard(ctx.cardBackTex, ctx.actorPos.clone().setY(0.9), grp.position.clone().add(new THREE.Vector3(s * 0.35, 0.2, 0)), 1.6, dur * 0.42, s * 0.5, 2, 0.05);
        }
      }

      ctx.spawnFlyingCard(ctx.createCardTexture(spec.cardType), ctx.actorPos.clone().setY(1.0), ctx.deckPos.clone().setY(tableY + 0.25), 1.9, dur * 0.5, 0.15, 1, dur * 0.38);
      trackProp(ctx, grp, dur, (t) => {
        laserMat.uniforms.uTime.value = t * dur;
        bomb.rotation.y = t * Math.PI * 3;
        ring.rotation.z = t * Math.PI * 4;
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
          const { mesh, mat } = createCrescentSlashMesh(0.75 + i * 0.18, 0.35, Math.PI * 1.45, spec.primaryHex, spec.secondaryHex);
          mesh.position.copy(ctx.actorPos).setY(tableY + 0.35 + i * 0.16);
          mesh.rotation.y = i * 1.2;
          trackProp(ctx, mesh, dur, (t) => {
            mat.uniforms.uTime.value = t * dur;
            const p = Math.max(0, (t - i * 0.18) / (1 - i * 0.18));
            mesh.scale.setScalar(0.65 + p * 1.35);
            mesh.rotation.y += 0.12;
            mat.uniforms.uOpacity.value = p > 0 ? Math.max(0, 1 - p) : 0;
          });
        }
        emitP(ctx.actorPos.clone().setY(1.0), spec.primaryHex, 18, 3.2, 0.7, 2.0);
        break;
      }

      const endPos = ctx.targetId ? ctx.targetPos : center;
      if (spec.variant === 'tigerClaw') {
        for (let i = -1; i <= 1; i += 1) {
          const { mesh, mat } = createCrescentSlashMesh(0.85, 0.24, Math.PI * 0.85, spec.primaryHex, spec.secondaryHex);
          mesh.position.copy(ctx.actorPos).add(new THREE.Vector3(i * 0.22, 0.95, 0));
          mesh.rotation.z = Math.PI * 0.25 + i * 0.24;
          mesh.rotation.y = -Math.PI * 0.5;
          trackProp(ctx, mesh, dur, (t) => {
            mat.uniforms.uTime.value = t * dur;
            mesh.scale.setScalar(0.75 + Math.sin(t * Math.PI) * 0.55);
            mat.uniforms.uOpacity.value = Math.sin(t * Math.PI);
          });
        }
        break;
      }

      if (spec.variant === 'halveBlade') {
        const { mesh, mat } = createCrescentSlashMesh(1.9, 0.52, Math.PI * 1.15, spec.primaryHex, spec.secondaryHex);
        mesh.position.copy(endPos).setY(1.0);
        trackProp(ctx, mesh, dur, (t) => {
          mat.uniforms.uTime.value = t * dur;
          mesh.rotation.y = -Math.PI * 0.65 + t * Math.PI * 1.4;
          mesh.scale.setScalar(0.75 + Math.sin(t * Math.PI) * 0.55);
          mat.uniforms.uOpacity.value = Math.sin(t * Math.PI);
        });
        emitP(endPos.clone().setY(1.0), spec.secondaryHex, 24, 4.2, 0.8, 2.2);
        break;
      }

      if (spec.variant === 'sniperLance') {
        const retGroup = new THREE.Group();
        const outerR = new THREE.Mesh(
          new THREE.RingGeometry(0.55, 0.66, 28),
          new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.92, side: THREE.DoubleSide }),
        );
        outerR.rotation.x = -Math.PI / 2;
        retGroup.add(outerR);
        const tickGeo = new THREE.BoxGeometry(0.06, 0.02, 0.28);
        for (let i = 0; i < 4; i += 1) {
          const tick = new THREE.Mesh(tickGeo.clone(), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
          const a = (i / 4) * Math.PI * 2;
          tick.position.set(Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62);
          tick.rotation.y = -a + Math.PI / 2;
          retGroup.add(tick);
        }
        tickGeo.dispose();
        retGroup.position.copy(endPos).setY(tableY + 0.08);
        trackProp(ctx, retGroup, dur, (t) => {
          retGroup.rotation.y = t * Math.PI * 2.5;
          retGroup.scale.setScalar(t < 0.35 ? 1.8 - (t / 0.35) * 0.8 : 1);
        });
      }

      for (let i = 0; i < n; i += 1) {
        const arrow = createCrystalArrowMesh(i % 2 === 0 ? spec.primaryHex : spec.secondaryHex, 1.05);
        const { mesh: trail, mat: trailMat } = createCrescentSlashMesh(0.55, 0.2, Math.PI * 0.75, spec.primaryHex, spec.secondaryHex);
        trail.rotation.z = Math.PI / 2;
        const wrap = new THREE.Group();
        wrap.add(arrow, trail);
        wrap.position.copy(ctx.actorPos).setY(1.0);
        const startLag = i * 0.16;
        let hit = false;
        trackProp(ctx, wrap, dur, (t) => {
          trailMat.uniforms.uTime.value = t * dur;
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
          trailMat.uniforms.uOpacity.value = Math.sin(p * Math.PI) * 0.9;
          if (p >= 0.95 && !hit) {
            hit = true;
            ctx.spawnShockRing(endPos.clone().setY(tableY), spec.primaryHex, 2.5, 0.45);
            emitP(endPos.clone().setY(1.0), spec.primaryHex, 14, 3.8, 0.65, 2.2);
          }
        });
      }
      if (spec.variant === 'shatter2') {
        for (let i = 0; i < 2; i += 1) {
          ctx.spawnFlyingCard(ctx.cardBackTex, endPos.clone().setY(1.0), ctx.discardPos.clone().setY(tableY + 0.35), 1.85, 0.45, (i === 0 ? 0.3 : -0.3), 2, 0.25 + i * 0.12);
        }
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
        const chevrons = new THREE.Group();
        const coneGeo = new THREE.ConeGeometry(0.18, 0.42, 4);
        for (let i = 0; i < 2; i += 1) {
          const arrow = new THREE.Mesh(coneGeo.clone(), new THREE.MeshBasicMaterial({ color: spec.secondaryHex }));
          const a = i * Math.PI;
          arrow.position.set(Math.cos(a) * 2.75, Math.sin(a) * 2.75, 0);
          arrow.rotation.z = a + (ctx.direction > 0 ? Math.PI : 0);
          chevrons.add(arrow);
        }
        coneGeo.dispose();
        ring.add(chevrons);
        ring.position.set(0, tableY + 0.12, 0);
        trackProp(ctx, ring, dur, (t) => {
          ring.rotation.z = -t * ctx.direction * Math.PI * 3.5;
          ring.scale.setScalar(1 + Math.sin(t * Math.PI) * 0.12);
          (ring.material as THREE.MeshBasicMaterial).opacity = t > 0.7 ? Math.max(0, (1 - t) / 0.3) : 0.9;
        });
      } else if (spec.variant === 'zapDraw' || spec.variant === 'lightningBreak' || spec.variant === 'burnEvade') {
        const pts: THREE.Vector3[] = [];
        const baseEnd = spec.variant === 'zapDraw'
          ? ctx.deckPos.clone().setY(tableY + 0.35)
          : ctx.actorPos.clone().add(new THREE.Vector3(0, 1.9, 0));
        const baseStart = ctx.actorPos.clone().setY(0.95);
        for (let i = 0; i <= 6; i += 1) {
          const p = i / 6;
          const pt = new THREE.Vector3().lerpVectors(baseStart, baseEnd, p);
          if (i > 0 && i < 6) {
            pt.x += (i % 2 === 0 ? 1 : -1) * 0.28;
            pt.z += (i % 3 === 0 ? 1 : -1) * 0.22;
          }
          pts.push(pt);
        }
        const boltCurve = new THREE.CatmullRomCurve3(pts);
        const boltMat = createEnergyRibbonShaderMat(spec.secondaryHex, spec.primaryHex);
        const bolt = new THREE.Mesh(new THREE.TubeGeometry(boltCurve, 18, 0.055, 6, false), boltMat);
        trackProp(ctx, bolt, dur, (t) => {
          boltMat.uniforms.uTime.value = t * dur;
          boltMat.uniforms.uOpacity.value = Math.sin(t * Math.PI);
        });
        if (spec.variant === 'zapDraw') {
          ctx.spawnFlyingCard(ctx.cardBackTex, ctx.deckPos.clone().setY(tableY + 0.3), ctx.actorPos.clone().setY(1.0), 1.4, dur * 0.65, 0.1, 0, 0.08);
        }
      } else {
        for (let i = 0; i < 2; i += 1) {
          const { mesh, mat } = createCrescentSlashMesh(0.75 + i * 0.22, 0.28, Math.PI * 1.1, spec.primaryHex, spec.secondaryHex);
          mesh.position.copy(ctx.actorPos).setY(0.9 + i * 0.24);
          trackProp(ctx, mesh, dur, (t) => {
            mat.uniforms.uTime.value = t * dur;
            mesh.rotation.y = (i === 0 ? 1 : -1) * t * Math.PI * 3.2;
            mesh.position.y = 0.9 + i * 0.24 + Math.sin(t * Math.PI) * 0.4;
            mat.uniforms.uOpacity.value = Math.sin(t * Math.PI) * 0.85;
          });
        }
        emitP(ctx.actorPos.clone().setY(0.95), spec.primaryHex, 14, 3.4, 0.6, 0.6);
      }
      break;
    }

    case 'chainSteal': {
      const endP = ctx.targetId ? ctx.targetPos.clone().setY(1.05) : center;
      const startP = ctx.actorPos.clone().setY(1.05);
      spawnCurvedTether(ctx, startP, endP, spec.primaryHex, dur * 0.78, 0.72, 0.045);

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
      const laserMat = createEnergyRibbonShaderMat(spec.secondaryHex, spec.primaryHex);
      const laserBar = new THREE.Mesh(new THREE.PlaneGeometry(count * 0.62, 0.14), laserMat);
      grp.add(laserBar);
      trackProp(ctx, grp, dur, (t) => {
        laserMat.uniforms.uTime.value = t * dur;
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
        spawnCurvedTether(ctx, scanAnchor, ctx.targetPos.clone().setY(1.1), spec.primaryHex, dur);
      } else if (spec.variant === 'xrayDeck' || spec.variant === 'xrayLaser') {
        emitP(ctx.deckPos.clone().setY(tableY + 0.45), 0xef4444, 12, 1.8, 0.75, -0.4);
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
      const isCenterBlock =
        spec.variant === 'nopeX' ||
        spec.variant === 'shatterNope' ||
        spec.variant === 'fireWallNope' ||
        spec.variant === 'empCrush';
      const shieldPos = isCenterBlock ? center.clone().setY(1.48) : ctx.actorPos.clone().setY(1.15);

      if (spec.variant === 'goldenCrown') {
        const crown = new THREE.Group();
        for (let i = 0; i < 6; i += 1) {
          const a = (i / 6) * Math.PI * 2;
          const m = makeCardMesh(ctx.cardBackTex, 0.34, 0.48);
          m.position.set(Math.cos(a) * 0.74, 0.25, Math.sin(a) * 0.74);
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

      if (spec.variant === 'nopeX' || spec.variant === 'shatterNope' || spec.variant === 'fireWallNope') {
        const grp = new THREE.Group();
        const tex = createNopeShieldTexture(spec.variant === 'shatterNope' ? '✕✕' : '✕', spec.primaryHex);
        const panelMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide });
        const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.68, 1.18), panelMat);
        const rimMat = createShieldGlassShaderMat(spec.primaryHex);
        const rimBox = new THREE.Mesh(new THREE.BoxGeometry(1.72, 1.22, 0.06), rimMat);
        grp.add(rimBox, panel);
        grp.position.copy(shieldPos);
        grp.rotation.x = -0.22;

        const shards: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3 }> = [];
        const shardGeo = new THREE.TetrahedronGeometry(0.14, 0);
        const shardCount = isLow ? 6 : 12;
        for (let i = 0; i < shardCount; i += 1) {
          const ang = (i / shardCount) * Math.PI * 2;
          const sm = new THREE.Mesh(
            shardGeo.clone(),
            new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? spec.primaryHex : spec.secondaryHex, transparent: true, opacity: 0.9 }),
          );
          sm.visible = false;
          grp.add(sm);
          shards.push({
            mesh: sm,
            vel: new THREE.Vector3(Math.cos(ang) * (1.4 + (i % 3) * 0.35), 0.7 + (i % 2) * 0.65, Math.sin(ang) * (1.2 + (i % 2) * 0.4)),
          });
        }
        shardGeo.dispose();
        let shattered = false;
        trackProp(ctx, grp, dur, (t) => {
          rimMat.uniforms.uTime.value = t * dur;
          if (t < 0.55) {
            const pop = t < 0.2 ? 0.45 + (t / 0.2) * 0.68 : 1.13 - (t - 0.2) * 0.12;
            grp.scale.setScalar(pop);
            rimMat.uniforms.uCrack.value = t > 0.35 ? 1 : 0;
          } else {
            if (!shattered) {
              shattered = true;
              shards.forEach((s) => { s.mesh.visible = true; });
              emitP(shieldPos, spec.primaryHex, 18, 4.2, 0.7, 2.5);
            }
            const b = (t - 0.55) / 0.45;
            panelMat.opacity = Math.max(0, 1 - b * 1.4);
            rimMat.uniforms.uOpacity.value = Math.max(0, 0.85 * (1 - b * 1.4));
            shards.forEach((s) => {
              s.mesh.position.copy(s.vel).multiplyScalar(b);
              s.mesh.rotation.set(b * 6, b * 8, 0);
              (s.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - b);
            });
          }
        });
        ctx.spawnShockRing(shieldPos.clone().setY(tableY), spec.primaryHex, 3.6, dur * 0.75);
        break;
      }

      const geo = spec.variant === 'hexMirror'
        ? new THREE.CircleGeometry(1.02, 6)
        : new THREE.IcosahedronGeometry(0.96, 1);
      const shieldMat = createShieldGlassShaderMat(spec.primaryHex);
      const shield = new THREE.Mesh(geo, shieldMat);
      shield.position.copy(shieldPos);
      if (ctx.actorId && ctx.targetId && spec.variant === 'hexMirror') {
        shield.lookAt(ctx.targetPos.clone().setY(1.25));
        spawnCurvedTether(ctx, ctx.actorPos.clone().setY(1.15), ctx.targetPos.clone().setY(1.15), spec.primaryHex, dur * 0.85, 0.45, 0.055);
      }
      trackProp(ctx, shield, dur, (t) => {
        shieldMat.uniforms.uTime.value = t * dur;
        const pop = t < 0.25 ? 0.4 + (t / 0.25) * 0.75 : 1.15 - (t - 0.25) * 0.2;
        shield.scale.setScalar(pop);
        shieldMat.uniforms.uOpacity.value = t > 0.7 ? Math.max(0, (1 - t) / 0.3) * 0.85 : 0.85;
      });
      ctx.spawnShockRing(shieldPos.clone().setY(tableY), spec.primaryHex, 3.6, dur * 0.75);
      break;
    }

    case 'beastBurst': {
      const origin = spec.variant === 'sonicRoar' || spec.variant === 'fourEmblems' ? center : ctx.actorPos.clone().setY(1.1);
      if (spec.variant === 'aquaClone') {
        const vMat = createVortexShaderMat(0x22d3ee, spec.primaryHex);
        const mirror = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 1.45), vMat);
        mirror.rotation.x = -Math.PI / 2;
        mirror.position.copy(ctx.discardPos).setY(tableY + 0.45);
        trackProp(ctx, mirror, dur, (t) => {
          vMat.uniforms.uTime.value = t * dur;
          mirror.scale.setScalar(Math.sin(t * Math.PI) * 1.25);
          vMat.uniforms.uOpacity.value = Math.sin(t * Math.PI);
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
          const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), new THREE.MeshBasicMaterial({ color: emblemColors[i] }));
          const a = (i / 4) * Math.PI * 2;
          orb.position.set(Math.cos(a) * 0.95, 0, Math.sin(a) * 0.95);
          ring.add(orb);
        }
        ring.position.copy(center).setY(tableY + 0.75);
        trackProp(ctx, ring, dur, (t) => {
          ring.rotation.y = t * Math.PI * 4;
          ring.scale.setScalar(Math.sin(t * Math.PI) * 1.15);
        });
      } else if (spec.variant === 'lotus') {
        const lotus = new THREE.Group();
        const petalGeo = new THREE.ConeGeometry(0.18, 0.56, 4);
        for (let i = 0; i < 8; i += 1) {
          const a = (i / 8) * Math.PI * 2;
          const petal = new THREE.Mesh(
            petalGeo.clone(),
            new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? spec.primaryHex : spec.secondaryHex, emissive: spec.primaryHex, emissiveIntensity: 0.45, roughness: 0.35 }),
          );
          petal.position.set(Math.cos(a) * 0.42, 0.18, Math.sin(a) * 0.42);
          petal.rotation.z = Math.cos(a) * -0.7;
          petal.rotation.x = Math.sin(a) * 0.7;
          lotus.add(petal);
        }
        petalGeo.dispose();
        lotus.position.copy(origin);
        trackProp(ctx, lotus, dur, (t) => {
          lotus.rotation.y = t * Math.PI * 2.5;
          lotus.scale.setScalar(Math.sin(t * Math.PI) * 1.3);
          lotus.position.y = origin.y + t * 0.45;
        });
      } else if (spec.variant === 'dragon') {
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 18; i += 1) {
          const a = (i / 18) * Math.PI * 3.5;
          const r = 0.72 * (1 - i / 22);
          pts.push(new THREE.Vector3(Math.cos(a) * r, (i / 18) * 1.35, Math.sin(a) * r));
        }
        const dragonMat = createEnergyRibbonShaderMat(spec.primaryHex, spec.secondaryHex);
        const dragon = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 28, 0.09, 6, false), dragonMat);
        dragon.position.copy(origin).setY(tableY + 0.15);
        trackProp(ctx, dragon, dur, (t) => {
          dragonMat.uniforms.uTime.value = t * dur;
          dragon.rotation.y = t * Math.PI * 2;
          dragonMat.uniforms.uOpacity.value = Math.sin(t * Math.PI);
        });
      } else if (spec.variant === 'rainbow') {
        const arcGrp = new THREE.Group();
        const cols = [0xef4444, 0xf97316, 0xfacc15, 0x22c55e, 0x38bdf8];
        cols.forEach((col, i) => {
          const arc = new THREE.Mesh(
            new THREE.TorusGeometry(0.75 + i * 0.1, 0.036, 8, 24, Math.PI),
            new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.92 }),
          );
          arcGrp.add(arc);
        });
        arcGrp.position.copy(origin).setY(tableY + 0.35);
        trackProp(ctx, arcGrp, dur, (t) => {
          arcGrp.scale.setScalar(Math.sin(t * Math.PI) * 1.15);
          arcGrp.rotation.y = t * 0.8;
        });
      } else if (spec.variant === 'tortoise') {
        const hexShield = new THREE.Mesh(
          new THREE.CylinderGeometry(0.95, 1.05, 0.24, 6),
          new THREE.MeshStandardMaterial({ color: spec.primaryHex, emissive: spec.secondaryHex, emissiveIntensity: 0.55, transparent: true, opacity: 0.78 }),
        );
        hexShield.position.copy(origin).setY(tableY + 0.28);
        trackProp(ctx, hexShield, dur, (t) => {
          hexShield.position.y = tableY + 0.28 + Math.sin(t * Math.PI) * 0.45;
          hexShield.rotation.y = t * Math.PI;
          (hexShield.material as THREE.MeshStandardMaterial).opacity = Math.sin(t * Math.PI) * 0.82;
        });
        ctx.spawnShockRing(origin.clone().setY(tableY), spec.secondaryHex, 3.0, dur * 0.75);
      } else {
        // prismShift (feral) iridescent faceted octahedron
        const prismMat = createShieldGlassShaderMat(spec.primaryHex);
        const prism = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), prismMat);
        prism.position.copy(origin).setY(1.25);
        trackProp(ctx, prism, dur, (t) => {
          prismMat.uniforms.uTime.value = t * dur;
          prismMat.uniforms.uColor.value.setHSL((t * 1.8) % 1, 0.9, 0.62);
          prism.rotation.set(t * 4, t * 6, 0);
          prismMat.uniforms.uOpacity.value = Math.sin(t * Math.PI);
        });
        emitP(origin, spec.secondaryHex, 16, 3.2, 0.7, 1.5);
      }
      break;
    }

    case 'iceAndCurse': {
      const targetAnchor = ctx.targetId ? ctx.targetPos : ctx.actorPos;
      if (spec.variant === 'icePrison') {
        const { group, mats } = createGlacialCluster(1.1, 0x38bdf8);
        group.position.copy(targetAnchor).setY(tableY);
        trackProp(ctx, group, dur, (t) => {
          group.scale.setScalar(t < 0.35 ? t / 0.35 : 1 - (t - 0.35) * 0.2);
          group.rotation.y = t * 0.8;
          mats.forEach((m) => {
            m.uniforms.uTime.value = t * dur;
            m.uniforms.uOpacity.value = t > 0.75 ? Math.max(0, (1 - t) / 0.25) * 0.85 : 0.85;
          });
        });
        emitP(targetAnchor.clone().setY(1.1), 0xe0f2fe, 24, 3.6, 0.85, 2.2);
      } else if (spec.variant === 'spotlightReveal') {
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(1.1, 3.2, 20, 1, true),
          new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false }),
        );
        cone.position.copy(targetAnchor).setY(2.1);
        trackProp(ctx, cone, dur, (t) => {
          (cone.material as THREE.MeshBasicMaterial).opacity = Math.sin(t * Math.PI) * 0.38;
          cone.rotation.y = t * Math.PI * 2;
        });
      } else if (spec.variant === 'portalSwap') {
        const destPos = ctx.target2Pos ?? ctx.targetPos;
        for (const pt of [ctx.actorPos, destPos]) {
          const pMat = createVortexShaderMat(spec.secondaryHex, spec.primaryHex);
          const portal = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 1.85), pMat);
          portal.rotation.x = -Math.PI / 2;
          portal.position.copy(pt).setY(tableY + 0.08);
          trackProp(ctx, portal, dur * 0.85, (t) => {
            pMat.uniforms.uTime.value = t * dur;
            pMat.uniforms.uOpacity.value = Math.sin(t * Math.PI);
          });
        }
        ctx.spawnFlyingCard(ctx.cardBackTex, ctx.actorPos.clone().setY(1.0), destPos.clone().setY(1.0), 2.1, dur * 0.65, 0.2, 1);
        ctx.spawnFlyingCard(ctx.cardBackTex, destPos.clone().setY(1.0), ctx.actorPos.clone().setY(1.0), 1.8, dur * 0.65, -0.2, -1);
      } else if (spec.variant === 'twinFuseWipe') {
        const destPos = ctx.targetPos;
        spawnCurvedTether(ctx, ctx.actorPos.clone().setY(0.95), destPos.clone().setY(0.95), 0xef4444, dur * 0.55, 0.45, 0.05);
        for (const pt of [ctx.actorPos, destPos]) {
          const fm = createFireballShaderMat(0xf97316, 0xef4444);
          const fb = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12), fm);
          fb.position.copy(pt).setY(1.0);
          trackProp(ctx, fb, dur * 0.75, (t) => {
            fm.uniforms.uTime.value = t * dur;
            fb.scale.setScalar(0.5 + t * 2.1);
            fm.uniforms.uOpacity.value = Math.max(0, 1 - t);
          });
        }
        emitP(ctx.actorPos.clone().setY(1.0), spec.primaryHex, 16, 4.0, 0.8, 2.5);
        emitP(destPos.clone().setY(1.0), spec.secondaryHex, 16, 4.0, 0.8, 2.5);
      } else if (spec.variant === 'toxicCloud') {
        const grp = new THREE.Group();
        const lobeGeo = new THREE.SphereGeometry(0.38, 12, 10);
        const mat = new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x84cc16, emissiveIntensity: 0.45, transparent: true, opacity: 0.72, roughness: 0.9 });
        for (let i = 0; i < 6; i += 1) {
          const a = (i / 6) * Math.PI * 2;
          const lobe = new THREE.Mesh(lobeGeo.clone(), mat.clone());
          lobe.position.set(Math.cos(a) * 0.55, (i % 2) * 0.25, Math.sin(a) * 0.55);
          grp.add(lobe);
        }
        lobeGeo.dispose();
        mat.dispose();
        grp.position.copy(ctx.actorPos).setY(1.1);
        trackProp(ctx, grp, dur, (t) => {
          grp.rotation.y = t * Math.PI * 2;
          grp.scale.setScalar(0.6 + Math.sin(t * Math.PI) * 0.85);
        });
        for (let i = 0; i < 2; i += 1) {
          ctx.spawnFlyingCard(ctx.cardBackTex, ctx.actorPos.clone().setY(1.0), ctx.discardPos.clone().setY(tableY + 0.35), 1.65, 0.48, i * 0.25, 2, 0.15 + i * 0.12);
        }
      } else if (spec.variant === 'metalJaws') {
        const grp = new THREE.Group();
        const jawMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.22, emissive: spec.secondaryHex, emissiveIntensity: 0.35 });
        const upper = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.09, 8, 16, Math.PI * 0.9), jawMat);
        const lower = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.09, 8, 16, Math.PI * 0.9), jawMat.clone());
        lower.rotation.z = Math.PI;
        grp.add(upper, lower);
        grp.position.copy(ctx.actorPos).setY(1.15);
        trackProp(ctx, grp, dur, (t) => {
          const clamp = t < 0.38 ? (1 - t / 0.38) * 0.48 : 0;
          upper.position.y = clamp;
          lower.position.y = -clamp;
          grp.scale.setScalar(t > 0.78 ? Math.max(0.05, (1 - t) / 0.22) : 1);
        });
        emitP(ctx.actorPos.clone().setY(1.15), spec.secondaryHex, 18, 3.6, 0.7, 2.0);
      } else if (spec.variant === 'blindfold') {
        const band = new THREE.Mesh(
          new THREE.CylinderGeometry(0.68, 0.68, 0.3, 24, 1, true),
          new THREE.MeshStandardMaterial({ color: 0x4c1d95, emissive: 0xd946ef, emissiveIntensity: 0.45, side: THREE.DoubleSide, transparent: true, opacity: 0.92 }),
        );
        band.position.copy(targetAnchor).setY(1.52);
        trackProp(ctx, band, dur, (t) => {
          band.rotation.y = t * Math.PI * 3;
          band.scale.setScalar(t < 0.3 ? 1.5 - (t / 0.3) * 0.5 : 1);
          (band.material as THREE.MeshStandardMaterial).opacity = t > 0.75 ? Math.max(0, (1 - t) / 0.25) * 0.92 : 0.92;
        });
      } else {
        // markPin rotating crimson-gold target seal pin descending onto target
        const grp = new THREE.Group();
        const pin = new THREE.Mesh(
          new THREE.ConeGeometry(0.24, 0.68, 6),
          new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xef4444, emissiveIntensity: 0.7, metalness: 0.6, roughness: 0.25 }),
        );
        pin.rotation.x = Math.PI;
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.45, 0.58, 24),
          new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = -0.35;
        grp.add(pin, ring);
        grp.position.copy(targetAnchor).setY(1.65);
        trackProp(ctx, grp, dur, (t) => {
          grp.rotation.y = t * Math.PI * 3;
          grp.position.y = 1.65 - Math.min(1, t * 1.4) * 0.48;
        });
      }
      break;
    }

    case 'spiritRevive': {
      const deadList = spec.variant === 'massAll' && ctx.deadSeatPositions.length > 0
        ? ctx.deadSeatPositions
        : [{ id: ctx.targetId ?? ctx.actorId, pos: ctx.targetId ? ctx.targetPos : ctx.actorPos }];
      for (const d of deadList) {
        const colMat = createEnergyRibbonShaderMat(spec.primaryHex, spec.secondaryHex);
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 2.4, 16, 1, true), colMat);
        col.position.copy(d.pos).setY(tableY + 1.2);
        trackProp(ctx, col, dur * 0.85, (t) => {
          colMat.uniforms.uTime.value = t * dur;
          colMat.uniforms.uOpacity.value = Math.sin(t * Math.PI) * 0.9;
        });
        ctx.spawnShockRing(d.pos.clone().setY(tableY), spec.primaryHex, 3.2, dur * 0.8);
        emitP(d.pos.clone().setY(0.8), spec.primaryHex, 20, 3.8, 0.95, -1.5);
      }
      if (spec.variant === 'feedStreams') {
        for (const s of ctx.allAliveSeatPositions) {
          spawnCurvedTether(ctx, s.pos.clone().setY(1.0), (ctx.targetId ? ctx.targetPos : center).clone().setY(1.0), spec.primaryHex, dur * 0.72, 0.55, 0.038);
        }
      } else if (spec.variant === 'ghostClaw') {
        spawnCurvedTether(ctx, ctx.actorPos.clone().setY(0.75), ctx.targetPos.clone().setY(1.05), spec.primaryHex, dur * 0.7, 0.85, 0.08);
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
        const pillarMat = createFireballShaderMat(0xfef08a, spec.primaryHex);
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.88, 4.0, 20, 1, true), pillarMat);
        pillar.position.copy(ctx.deckPos).setY(tableY + 1.9);
        trackProp(ctx, pillar, dur, (t) => {
          pillarMat.uniforms.uTime.value = t * dur;
          pillar.rotation.y = t * Math.PI * 3.5;
          pillarMat.uniforms.uOpacity.value = Math.sin(t * Math.PI) * 0.9;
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
      const bodyHex = spec.variant === 'bronze' ? 0xb45309 : spec.variant === 'silver' ? 0xe2e8f0 : 0x991b1b;
      const borderHex = spec.variant === 'silver' ? '#38bdf8' : '#fde047';

      if (spec.variant === 'magic') {
        const makeZone = (lbl: string, sub: string, col: string, xOff: number) => {
          const zTex = makeCanvasTexture(220, 140, (c, w, h) => {
            c.fillStyle = 'rgba(15, 23, 42, 0.82)';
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
            new THREE.PlaneGeometry(1.18, 0.76),
            new THREE.MeshBasicMaterial({ map: zTex, transparent: true, opacity: 0.92, side: THREE.DoubleSide }),
          );
          m.rotation.x = -Math.PI / 2;
          m.position.set(xOff, tableY + 0.04, 0.12);
          return m;
        };
        const zTai = makeZone('TÀI', '4 – 6', '#facc15', 0.85);
        const zXiu = makeZone('XỈU', '1 – 3', '#38bdf8', -0.85);
        const zoneGroup = new THREE.Group();
        zoneGroup.add(zTai, zXiu);
        trackProp(ctx, zoneGroup, dur, (t) => {
          const highlight = t > 0.58 ? 1 + Math.sin((t - 0.58) * Math.PI * 4) * 0.15 : 1;
          if (diceVals[0] >= 4) {
            zTai.scale.setScalar(highlight);
            (zXiu.material as THREE.MeshBasicMaterial).opacity = t > 0.58 ? 0.35 : 0.9;
          } else {
            zXiu.scale.setScalar(highlight);
            (zTai.material as THREE.MeshBasicMaterial).opacity = t > 0.58 ? 0.35 : 0.9;
          }
        });
      }

      let phase2Done = false;
      diceVals.forEach((faceVal, idx) => {
        const dieSize = spec.variant === 'silver' ? 0.58 : 0.54;
        const die = createDieMesh(bodyHex, spec.variant === 'silver' ? '#0f172a' : '#ffffff', borderHex, dieSize);
        const shadowDisc = new THREE.Mesh(
          new THREE.CircleGeometry(dieSize * 0.72, 18),
          new THREE.MeshBasicMaterial({ color: 0x020617, transparent: true, opacity: 0.45, depthWrite: false }),
        );
        shadowDisc.rotation.x = -Math.PI / 2;
        const startPos = idx === 0 ? ctx.actorPos.clone().setY(1.35) : ctx.targetPos.clone().setY(1.35);
        const landPos = diceVals.length === 1
          ? center.clone().setY(tableY + dieSize * 0.54)
          : center.clone().add(new THREE.Vector3(idx === 0 ? -0.62 : 0.62, 0, 0)).setY(tableY + dieSize * 0.54);
        const targetRot = getDieTopRotation(faceVal);

        trackProp(ctx, shadowDisc, dur, (t) => {
          const p = Math.min(1, t / 0.58);
          shadowDisc.position.lerpVectors(startPos, landPos, Math.min(1, p * 1.15));
          shadowDisc.position.y = tableY + 0.03;
          const air = Math.abs(Math.sin(p * Math.PI * 2.5)) * (1 - p);
          shadowDisc.scale.setScalar(1 - air * 0.45);
        });

        trackProp(ctx, die, dur, (t) => {
          if (t < 0.58) {
            const p = t / 0.58;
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
              ctx.spawnShockRing(landPos.clone().setY(tableY + 0.04), isWin ? 0xfacc15 : 0xef4444, 3.6, 0.55);
              emitP(landPos, isWin ? 0xfde047 : 0xef4444, 28, 4.2, 0.88, 2.5);
              if (isWin) {
                for (let cIdx = 0; cIdx < 3; cIdx += 1) {
                  const rewardTex = spec.variant === 'silver' && cIdx === 0
                    ? ctx.createCardTexture('defuse')
                    : ctx.cardBackTex;
                  ctx.spawnFlyingCard(rewardTex, ctx.deckPos.clone().setY(tableY + 0.35), ctx.actorPos.clone().setY(1.05), 1.85, 0.44, cIdx * 0.14, 1, cIdx * 0.09);
                }
                if (spec.variant === 'magic' && ctx.targetId) {
                  spawnCurvedTether(ctx, landPos, ctx.targetPos.clone().setY(1.0), 0xef4444, dur * 0.42, 0.6, 0.05);
                }
              } else {
                for (let cIdx = 0; cIdx < 2; cIdx += 1) {
                  ctx.spawnFlyingCard(ctx.cardBackTex, ctx.actorPos.clone().setY(1.0), ctx.discardPos.clone().setY(tableY + 0.35), 1.65, 0.45, (cIdx - 0.5) * 0.4, 2, cIdx * 0.1);
                }
              }
            }
          }
        });
      });
      break;
    }

    case 'gambleCoin': {
      const isHeads = (ctx.fxMeta?.coin ?? 'heads') === 'heads';
      const coin = createCoinMesh(0.5);
      const start = ctx.actorPos.clone().setY(1.3);
      const apexCenter = center.clone().setY(tableY + 0.09);
      const { group: sideBomb, spark } = createBombProp(0.92);
      sideBomb.position.copy(apexCenter).add(new THREE.Vector3(0.95, 0.25, 0.2));
      let resolved = false;

      trackProp(ctx, sideBomb, dur, (t) => {
        if (t < 0.65) {
          sideBomb.scale.setScalar(0.95 + Math.sin(t * 28) * 0.08);
          spark.scale.setScalar(1 + Math.sin(t * 36) * 0.4);
        } else if (isHeads) {
          const b = (t - 0.65) / 0.35;
          spark.visible = false;
          sideBomb.scale.setScalar(Math.max(0.01, 1 - b * 1.4));
        } else {
          sideBomb.visible = false;
        }
      });

      trackProp(ctx, coin, dur, (t) => {
        if (t < 0.65) {
          const p = t / 0.65;
          coin.position.lerpVectors(start, apexCenter, p);
          coin.position.y = apexCenter.y + Math.sin(p * Math.PI) * 2.45;
          coin.rotation.x = (isHeads ? 0 : Math.PI) + (1 - p) * Math.PI * 10;
        } else {
          coin.position.copy(apexCenter);
          coin.rotation.set(isHeads ? 0 : Math.PI, 0, isHeads ? 0 : (t - 0.65) * 3.5);
          if (!resolved) {
            resolved = true;
            ctx.addCameraShake(0.4, isHeads ? 0.12 : 0.24);
            ctx.spawnShockRing(apexCenter, isHeads ? 0xfacc15 : 0xef4444, 4.0, 0.65);
            emitP(apexCenter, isHeads ? 0xfde047 : 0xef4444, 30, 4.8, 0.9, 2.8);
            if (!isHeads) {
              const fm = createFireballShaderMat(0xf97316, 0xef4444);
              const fb = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12), fm);
              fb.position.copy(sideBomb.position);
              trackProp(ctx, fb, dur * 0.38, (ft) => {
                fm.uniforms.uTime.value = ft;
                fb.scale.setScalar(0.8 + ft * 2.8);
                fm.uniforms.uOpacity.value = Math.max(0, 1 - ft);
              });
            }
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
        pA.position.lerpVectors(sA, center.clone().add(new THREE.Vector3(-0.5, 0.62, 0)), meet);
        pA.lookAt(0, 5.5, 8.2);
      });
      trackProp(ctx, pB, dur, (t) => {
        const meet = t < 0.5 ? t / 0.5 : 1 - (t - 0.5) * 0.2;
        pB.position.lerpVectors(sB, center.clone().add(new THREE.Vector3(0.5, 0.62, 0)), meet);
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
      // Act 1: Custom GLSL Arcane Rune Circle on tea table + converging crystal shards
      const runeMat = createRuneCircleShaderMat(0xe0f2fe, spec.secondaryHex);
      const runeDisk = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 4.1), runeMat);
      runeDisk.rotation.x = -Math.PI / 2;
      runeDisk.position.set(0, tableY + 0.04, 0);

      const sacCount = Math.max(1, Math.min(6, ctx.fxMeta?.sacrificeCount ?? 3));
      for (let i = 0; i < sacCount; i += 1) {
        const shard = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.15, 0),
          new THREE.MeshBasicMaterial({ color: 0xe0f2fe }),
        );
        const startS = ctx.actorPos.clone().add(new THREE.Vector3((i - (sacCount - 1) / 2) * 0.25, 1.0, 0));
        trackProp(ctx, shard, dur * 0.48, (t) => {
          shard.position.lerpVectors(startS, center.clone().setY(tableY + 0.5), t);
          shard.rotation.y = t * Math.PI * 4;
          shard.scale.setScalar(1 - t * 0.45);
        });
      }

      trackProp(ctx, runeDisk, dur, (t) => {
        runeMat.uniforms.uTime.value = t * dur;
        runeDisk.rotation.z = t * Math.PI * 0.9;
        const fade = t < 0.15 ? t / 0.15 : t > 0.78 ? Math.max(0, (1 - t) / 0.22) : 1;
        runeMat.uniforms.uOpacity.value = 0.95 * fade;
      });

      // Act 2: Bespoke 3D Ritual Manifestation across ALL 10 Ritual variants
      if (spec.variant === 'decayArrows') {
        const nArrows = Math.max(3, sacCount + 1);
        for (let i = 0; i < nArrows; i += 1) {
          const arr = createCrystalArrowMesh(0xbe123c, 0.95);
          const startA = center.clone().add(new THREE.Vector3((i - (nArrows - 1) / 2) * 0.35, 2.2, -0.2));
          const endA = ctx.targetPos.clone().setY(0.95);
          trackProp(ctx, arr, dur * 0.72, (t) => {
            const p = Math.max(0, Math.min(1, (t - i * 0.07) / 0.65));
            arr.position.lerpVectors(startA, endA, p);
            arr.lookAt(endA);
          });
        }
      } else if (spec.variant === 'tributeBeams') {
        for (const s of ctx.allAliveSeatPositions) {
          if (s.id !== ctx.actorId) {
            spawnCurvedTether(ctx, center.clone().setY(1.0), s.pos.clone().setY(1.0), 0xfacc15, dur * 0.78, 0.65, 0.04);
            ctx.spawnFlyingCard(ctx.cardBackTex, s.pos.clone().setY(1.0), ctx.actorPos.clone().setY(1.0), 1.9, dur * 0.55, 0.1, 1, dur * 0.35);
          }
        }
      } else if (spec.variant === 'soulLink') {
        const pA = ctx.targetPos.clone().setY(1.05);
        const pB = (ctx.target2Pos ?? ctx.actorPos).clone().setY(1.05);
        spawnCurvedTether(ctx, pA, pB, 0x8b5cf6, dur * 0.92, 0.85, 0.068);
      } else if (spec.variant === 'ultimateRecall') {
        for (let i = 0; i < 3; i += 1) {
          ctx.spawnFlyingCard(ctx.createCardTexture('ritualUltimate'), ctx.discardPos.clone().setY(tableY + 0.3), ctx.actorPos.clone().setY(1.05), 2.1, dur * 0.55, 0.1 * i, 2, dur * (0.28 + i * 0.08));
        }
      } else if (spec.variant === 'supremeOrder') {
        const grp = new THREE.Group();
        const cageMat = createShieldGlassShaderMat(0xbae6fd);
        const cage = new THREE.Mesh(new THREE.IcosahedronGeometry(0.96, 0), cageMat);
        grp.add(cage);
        const orbGeo = new THREE.OctahedronGeometry(0.11, 0);
        const orbs: THREE.Mesh[] = [];
        for (let i = 0; i < 5; i += 1) {
          const o = new THREE.Mesh(orbGeo.clone(), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
          o.userData.ang = (i / 5) * Math.PI * 2;
          orbs.push(o);
          grp.add(o);
        }
        orbGeo.dispose();
        grp.position.copy(ctx.actorPos).setY(1.1);
        trackProp(ctx, grp, dur, (t) => {
          cageMat.uniforms.uTime.value = t * dur;
          cage.rotation.y = t * Math.PI;
          cageMat.uniforms.uOpacity.value = Math.sin(t * Math.PI) * 0.85;
          orbs.forEach((o) => {
            const a = (o.userData.ang as number) + t * Math.PI * 3;
            o.position.set(Math.cos(a) * 0.92, 0.45 + Math.sin(a * 2) * 0.12, Math.sin(a) * 0.92);
          });
        });
      } else if (spec.variant === 'equalizeScales') {
        const scales = new THREE.Group();
        const beamMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.78, roughness: 0.25 });
        const beam = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.07, 0.09), beamMat);
        const panL = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.08, 12), new THREE.MeshBasicMaterial({ color: 0xbae6fd }));
        panL.position.set(-0.78, -0.35, 0);
        const panR = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.08, 12), new THREE.MeshBasicMaterial({ color: 0xe11d48 }));
        panR.position.set(0.78, -0.35, 0);
        beam.add(panL, panR);
        scales.add(beam);
        scales.position.copy(center).setY(tableY + 1.35);
        trackProp(ctx, scales, dur, (t) => {
          beam.rotation.z = Math.sin(t * Math.PI * 2) * 0.35;
          scales.scale.setScalar(Math.sin(t * Math.PI) * 1.12);
        });
        for (const s of ctx.allAliveSeatPositions) {
          if (s.id !== ctx.actorId) {
            ctx.spawnFlyingCard(ctx.cardBackTex, s.pos.clone().setY(1.0), ctx.discardPos.clone().setY(tableY + 0.35), 1.6, 0.45, 0.3, 2, dur * 0.4);
          }
        }
      } else if (spec.variant === 'forbiddenSeal') {
        const grp = new THREE.Group();
        const cardMesh = makeCardMesh(ctx.createCardTexture('ritualForbiddenSeal'), 0.78, 1.12);
        const chainMat = createSoulChainShaderMat(0xef4444);
        const c1 = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.07, 0.04), chainMat);
        c1.rotation.z = 0.68;
        const c2 = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.07, 0.04), chainMat);
        c2.rotation.z = -0.68;
        grp.add(cardMesh, c1, c2);
        grp.position.copy(center).setY(tableY + 1.18);
        trackProp(ctx, grp, dur, (t) => {
          chainMat.uniforms.uTime.value = t * dur;
          grp.rotation.y = t * Math.PI * 1.5;
          grp.scale.setScalar(t < 0.7 ? 1.05 : Math.max(0.05, 1 - (t - 0.7) * 3));
        });
      } else if (spec.variant === 'soulPurge') {
        const vMat = createVortexShaderMat(0xe9d5ff, 0xa855f7);
        const vortex = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.8), vMat);
        vortex.rotation.x = -Math.PI / 2;
        vortex.position.copy(center).setY(tableY + 0.14);
        trackProp(ctx, vortex, dur, (t) => {
          vMat.uniforms.uTime.value = t * dur;
          vMat.uniforms.uOpacity.value = Math.sin(t * Math.PI);
        });
        const srcList = ctx.deadSeatPositions.length > 0 ? ctx.deadSeatPositions : [{ id: 'center', pos: center }];
        srcList.forEach((d, i) => {
          ctx.spawnFlyingCard(ctx.cardBackTex, d.pos.clone().setY(0.95), ctx.actorPos.clone().setY(1.05), 1.95, 0.5, i * 0.2, 1, dur * 0.32 + i * 0.08);
        });
      } else if (spec.variant === 'undeadPact') {
        const dest = ctx.targetId ? ctx.targetPos : center;
        spawnCurvedTether(ctx, dest.clone().setY(1.0), ctx.actorPos.clone().setY(1.0), 0x84cc16, dur * 0.85, 0.75, 0.052);
        emitP(dest.clone().setY(0.9), 0x84cc16, 20, 3.6, 0.9, -1.2);
      } else {
        // ascension: phoenix fire pillar over center + safe cards showering to actor
        const fMat = createFireballShaderMat(0xfef08a, 0xf97316);
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.72, 2.8, 16, 1, true), fMat);
        pillar.position.copy(center).setY(tableY + 1.3);
        trackProp(ctx, pillar, dur, (t) => {
          fMat.uniforms.uTime.value = t * dur;
          fMat.uniforms.uOpacity.value = Math.sin(t * Math.PI);
        });
        for (let i = 0; i < 3; i += 1) {
          ctx.spawnFlyingCard(ctx.cardBackTex, center.clone().setY(1.6), ctx.actorPos.clone().setY(1.0), 2.1, 0.48, i * 0.15, 1, dur * 0.35 + i * 0.09);
        }
      }
      break;
    }

    case 'envDomain': {
      const runeMat = createRuneCircleShaderMat(spec.primaryHex, spec.secondaryHex);
      const wave = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 7.2), runeMat);
      wave.rotation.x = -Math.PI / 2;
      wave.position.set(0, tableY + 0.08, 0);
      trackProp(ctx, wave, dur, (t) => {
        runeMat.uniforms.uTime.value = t * dur;
        wave.scale.setScalar(0.35 + t * 1.15);
        runeMat.uniforms.uOpacity.value = Math.sin(t * Math.PI) * 0.95;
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
        .filter((p) => p.alive && (p.frozen || (p.supremeOrderTurns ?? 0) > 0 || (p.exposedRounds ?? 0) > 0 || p.undeadShieldFor))
        .map((p) => `${p.id}:${p.frozen ? 1 : 0}:${p.supremeOrderTurns ?? 0}:${p.exposedRounds ?? 0}:${p.undeadShieldFor ?? ''}`),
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
