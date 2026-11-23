import * as THREE from 'three';
import type { AnimPresetId } from './skills.ts';

export type EnvImpactKind =
  | 'inferno'
  | 'tempest'
  | 'thunder'
  | 'eclipse'
  | 'vortex'
  | 'sanctuary'
  | 'oracle'
  | 'quake';

export interface EnvLeafForces {
  swirlBoost: number;
  radialImpulse: number;
  verticalLift: number;
  timeScale: number;
  tintColor: number;
  tintMix: number;
}

export interface EnvImpactProfile {
  kind: EnvImpactKind;
  duration: number;
  skyColor: number;
  skyMix: number;
  fogDensityMult: number;
  keyIntensityScale: number;
  keyTint: number;
  hemiIntensityScale: number;
  hemiTint: number;
  rimColor: number;
  rimIntensity: number;
  lanternColor: number;
  lanternEmissive: number;
  lanternSway: number;
  rimEmissiveColor: number;
  rimEmissiveIntensity: number;
  taijiScaleBoost: number;
  taijiSpinBoost: number;
  pavilionShudder: number;
  cameraShake: number;
  bystanderFlinch: number;
  leaves: EnvLeafForces;
}

export interface EnvSetPieceHandle {
  obj: THREE.Object3D;
  duration: number;
  onUpdate: (t: number) => void;
  onDone: () => void;
}

export function resolveEnvImpactKind(
  preset: AnimPresetId,
  cardType?: string,
): EnvImpactKind {
  if (cardType === 'catomicBomb') return 'thunder';
  if (cardType === 'exploding' || cardType === 'imploding') return 'inferno';

  switch (preset) {
    case 'explode':
    case 'doubleKitten':
    case 'hotPotato':
    case 'crimsonPhoenix':
      return 'inferno';
    case 'fuse':
    case 'nope':
    case 'nopeBrawl':
    case 'blackTortoise':
    case 'deathBet':
    case 'selfPunch':
      return 'thunder';
    case 'attack':
    case 'lotusSword':
    case 'azureDragon':
    case 'whiteTiger':
    case 'skip':
    case 'lastStand':
    case 'formless':
      return 'tempest';
    case 'curse':
    case 'ghostClaw':
    case 'graveCrack':
    case 'mark':
      return 'eclipse';
    case 'shuffle':
    case 'vortex':
    case 'steal':
    case 'fateSwap':
    case 'mirrorReflect':
    case 'cloneMirror':
      return 'vortex';
    case 'defuse':
    case 'revive':
    case 'tower':
    case 'cicadaShell':
    case 'victory':
      return 'sanctuary';
    case 'future':
    case 'hourglass':
    case 'bury':
      return 'oracle';
    case 'cutWire':
    case 'dudBomb':
    case 'draw':
    case 'default':
    default:
      return 'quake';
  }
}

export function getEnvImpactProfile(
  kind: EnvImpactKind,
  accentColor: number,
): EnvImpactProfile {
  switch (kind) {
    case 'inferno':
      return {
        kind,
        duration: 1.75,
        skyColor: 0x450a0a,
        skyMix: 0.85,
        fogDensityMult: 1.6,
        keyIntensityScale: 1.45,
        keyTint: 0xfb923c,
        hemiIntensityScale: 1.15,
        hemiTint: 0xf97316,
        rimColor: 0xef4444,
        rimIntensity: 2.0,
        lanternColor: 0xff4500,
        lanternEmissive: 2.2,
        lanternSway: 0.45,
        rimEmissiveColor: 0x991b1b,
        rimEmissiveIntensity: 0.55,
        taijiScaleBoost: 0.12,
        taijiSpinBoost: 2.4,
        pavilionShudder: 0.085,
        cameraShake: 0.18,
        bystanderFlinch: 0.9,
        leaves: {
          swirlBoost: 6.5,
          radialImpulse: 9.5,
          verticalLift: 3.4,
          timeScale: 1.3,
          tintColor: 0xf97316,
          tintMix: 0.85,
        },
      };

    case 'thunder':
      return {
        kind,
        duration: 1.35,
        skyColor: 0x0b0f2a,
        skyMix: 0.9,
        fogDensityMult: 1.45,
        keyIntensityScale: 2.8,
        keyTint: 0xe0f2fe,
        hemiIntensityScale: 1.9,
        hemiTint: 0xfef08a,
        rimColor: 0x38bdf8,
        rimIntensity: 2.2,
        lanternColor: 0xfde047,
        lanternEmissive: 2.4,
        lanternSway: 0.5,
        rimEmissiveColor: accentColor,
        rimEmissiveIntensity: 0.5,
        taijiScaleBoost: 0.09,
        taijiSpinBoost: 2.8,
        pavilionShudder: 0.095,
        cameraShake: 0.2,
        bystanderFlinch: 1.0,
        leaves: {
          swirlBoost: 8.5,
          radialImpulse: 7.5,
          verticalLift: 2.5,
          timeScale: 1.45,
          tintColor: 0xfef08a,
          tintMix: 0.78,
        },
      };

    case 'tempest':
      return {
        kind,
        duration: 1.25,
        skyColor: 0x072629,
        skyMix: 0.75,
        fogDensityMult: 1.3,
        keyIntensityScale: 1.25,
        keyTint: 0xa5f3fc,
        hemiIntensityScale: 1.2,
        hemiTint: 0x67e8f9,
        rimColor: accentColor,
        rimIntensity: 1.65,
        lanternColor: 0x38bdf8,
        lanternEmissive: 1.55,
        lanternSway: 0.62,
        rimEmissiveColor: accentColor,
        rimEmissiveIntensity: 0.36,
        taijiScaleBoost: 0.07,
        taijiSpinBoost: 2.5,
        pavilionShudder: 0.04,
        cameraShake: 0.1,
        bystanderFlinch: 0.55,
        leaves: {
          swirlBoost: 13.5,
          radialImpulse: 2.6,
          verticalLift: 2.3,
          timeScale: 1.7,
          tintColor: accentColor,
          tintMix: 0.55,
        },
      };

    case 'eclipse':
      return {
        kind,
        duration: 1.5,
        skyColor: 0x090414,
        skyMix: 0.94,
        fogDensityMult: 2.35,
        keyIntensityScale: 0.22,
        keyTint: 0x9333ea,
        hemiIntensityScale: 0.45,
        hemiTint: 0x6b21a8,
        rimColor: accentColor,
        rimIntensity: 1.8,
        lanternColor: accentColor,
        lanternEmissive: 1.75,
        lanternSway: 0.22,
        rimEmissiveColor: accentColor,
        rimEmissiveIntensity: 0.48,
        taijiScaleBoost: 0.06,
        taijiSpinBoost: -1.4,
        pavilionShudder: 0.03,
        cameraShake: 0.08,
        bystanderFlinch: 0.6,
        leaves: {
          swirlBoost: -3.2,
          radialImpulse: -2.0,
          verticalLift: 0.9,
          timeScale: 0.38,
          tintColor: accentColor,
          tintMix: 0.9,
        },
      };

    case 'vortex':
      return {
        kind,
        duration: 1.4,
        skyColor: 0x101336,
        skyMix: 0.8,
        fogDensityMult: 1.35,
        keyIntensityScale: 1.15,
        keyTint: 0xc4b5fd,
        hemiIntensityScale: 1.25,
        hemiTint: 0x818cf8,
        rimColor: accentColor,
        rimIntensity: 1.7,
        lanternColor: 0x2dd4bf,
        lanternEmissive: 1.65,
        lanternSway: 0.42,
        rimEmissiveColor: accentColor,
        rimEmissiveIntensity: 0.42,
        taijiScaleBoost: 0.14,
        taijiSpinBoost: 3.8,
        pavilionShudder: 0.045,
        cameraShake: 0.09,
        bystanderFlinch: 0.45,
        leaves: {
          swirlBoost: 15.0,
          radialImpulse: -8.5,
          verticalLift: 2.6,
          timeScale: 1.65,
          tintColor: accentColor,
          tintMix: 0.65,
        },
      };

    case 'sanctuary':
      return {
        kind,
        duration: 1.75,
        skyColor: 0x2b2007,
        skyMix: 0.78,
        fogDensityMult: 0.55,
        keyIntensityScale: 2.05,
        keyTint: 0xfef08a,
        hemiIntensityScale: 1.75,
        hemiTint: 0xfde68a,
        rimColor: accentColor,
        rimIntensity: 1.6,
        lanternColor: 0xfacc15,
        lanternEmissive: 2.0,
        lanternSway: 0.16,
        rimEmissiveColor: accentColor,
        rimEmissiveIntensity: 0.5,
        taijiScaleBoost: 0.1,
        taijiSpinBoost: 1.2,
        pavilionShudder: 0.015,
        cameraShake: 0.04,
        bystanderFlinch: 0,
        leaves: {
          swirlBoost: 4.5,
          radialImpulse: 1.4,
          verticalLift: 3.6,
          timeScale: 0.85,
          tintColor: 0xfde047,
          tintMix: 0.75,
        },
      };

    case 'oracle':
      return {
        kind,
        duration: 1.4,
        skyColor: 0x091636,
        skyMix: 0.84,
        fogDensityMult: 1.4,
        keyIntensityScale: 0.85,
        keyTint: 0x93c5fd,
        hemiIntensityScale: 1.2,
        hemiTint: 0x38bdf8,
        rimColor: 0x818cf8,
        rimIntensity: 1.65,
        lanternColor: 0x38bdf8,
        lanternEmissive: 1.5,
        lanternSway: 0.08,
        rimEmissiveColor: 0x6366f1,
        rimEmissiveIntensity: 0.4,
        taijiScaleBoost: 0.05,
        taijiSpinBoost: -0.65,
        pavilionShudder: 0,
        cameraShake: 0.02,
        bystanderFlinch: 0,
        leaves: {
          swirlBoost: 1.4,
          radialImpulse: 0,
          verticalLift: 0.5,
          timeScale: 0.12,
          tintColor: 0x67e8f9,
          tintMix: 0.8,
        },
      };

    case 'quake':
    default:
      return {
        kind: 'quake',
        duration: 1.05,
        skyColor: 0x261608,
        skyMix: 0.65,
        fogDensityMult: 1.2,
        keyIntensityScale: 1.35,
        keyTint: 0xfed7aa,
        hemiIntensityScale: 1.15,
        hemiTint: 0xfbbf24,
        rimColor: accentColor,
        rimIntensity: 1.4,
        lanternColor: accentColor,
        lanternEmissive: 1.4,
        lanternSway: 0.38,
        rimEmissiveColor: accentColor,
        rimEmissiveIntensity: 0.34,
        taijiScaleBoost: 0.06,
        taijiSpinBoost: 1.2,
        pavilionShudder: 0.06,
        cameraShake: 0.11,
        bystanderFlinch: 0.4,
        leaves: {
          swirlBoost: 3.8,
          radialImpulse: 5.5,
          verticalLift: 1.8,
          timeScale: 1.2,
          tintColor: accentColor,
          tintMix: 0.45,
        },
      };
  }
}

function disposeObjectTree(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      geometries.add(obj.geometry);
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) materials.add(m);
    }
  });

  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
}

/** Dramatic sky-to-stage lightning bolts with forked branches and ground impact disc. */
export function createSkyLightningBolts(
  targetPos: THREE.Vector3,
  color: number,
  boltCount = 3,
): EnvSetPieceHandle {
  const group = new THREE.Group();
  const mainMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.98,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const glowMat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  for (let b = 0; b < boltCount; b += 1) {
    const startX =
      b === 0 ? targetPos.x : targetPos.x + (Math.random() - 0.5) * 3.8;
    const startZ =
      b === 0 ? targetPos.z : targetPos.z + (Math.random() - 0.5) * 3.8;
    let cx = startX + (Math.random() - 0.5) * 1.4;
    let cy = 10.5;
    let cz = startZ + (Math.random() - 0.5) * 1.4;
    const segments = 6;
    for (let s = 0; s < segments; s += 1) {
      const ratio = (s + 1) / segments;
      const nx =
        ratio >= 1
          ? startX
          : THREE.MathUtils.lerp(cx, startX, ratio) + (Math.random() - 0.5) * 0.9;
      const ny = 10.5 * (1 - ratio) + 0.1;
      const nz =
        ratio >= 1
          ? startZ
          : THREE.MathUtils.lerp(cz, startZ, ratio) + (Math.random() - 0.5) * 0.9;

      const p1 = new THREE.Vector3(cx, cy, cz);
      const p2 = new THREE.Vector3(nx, ny, nz);
      const len = p1.distanceTo(p2);
      const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);

      const coreGeo = new THREE.CylinderGeometry(
        b === 0 ? 0.075 : 0.05,
        b === 0 ? 0.055 : 0.035,
        len,
        5,
      );
      const segMesh = new THREE.Mesh(coreGeo, b === 0 ? mainMat : glowMat);
      segMesh.position.copy(mid);
      segMesh.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        p2.clone().sub(p1).normalize(),
      );
      group.add(segMesh);

      if (s > 1 && s < segments - 1 && b === 0) {
        const forkEnd = new THREE.Vector3(
          nx + (Math.random() - 0.5) * 1.8,
          ny - 1.1,
          nz + (Math.random() - 0.5) * 1.8,
        );
        const forkLen = p2.distanceTo(forkEnd);
        const forkMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.035, 0.015, forkLen, 4),
          glowMat,
        );
        forkMesh.position.addVectors(p2, forkEnd).multiplyScalar(0.5);
        forkMesh.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          forkEnd.clone().sub(p2).normalize(),
        );
        group.add(forkMesh);
      }

      cx = nx;
      cy = ny;
      cz = nz;
    }
  }

  const impactDisc = new THREE.Mesh(
    new THREE.RingGeometry(0.2, 2.2, 24),
    glowMat,
  );
  impactDisc.rotation.x = -Math.PI / 2;
  impactDisc.position.set(targetPos.x, 0.11, targetPos.z);
  group.add(impactDisc);

  return {
    obj: group,
    duration: 0.62,
    onUpdate: (t) => {
      const flicker =
        t < 0.38 ? (Math.floor(t * 26) % 2 === 0 ? 1.0 : 0.35) : Math.max(0, 1 - (t - 0.38) / 0.62);
      mainMat.opacity = flicker;
      glowMat.opacity = flicker * 0.78;
      impactDisc.scale.setScalar(0.75 + t * 1.3);
    },
    onDone: () => disposeObjectTree(group),
  };
}

/** Glowing seismic / magma fissure lines radiating across the arena floor. */
export function createGroundFissureWeb(
  origin: THREE.Vector3,
  color: number,
  branchCount = 8,
): EnvSetPieceHandle {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const branches: THREE.Mesh[] = [];
  for (let i = 0; i < branchCount; i += 1) {
    const angle = (i / branchCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
    const len = 2.6 + Math.random() * 1.6;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.018, len), mat);
    mesh.position.set(
      origin.x * 0.45 + Math.cos(angle) * (len * 0.48),
      0.095,
      origin.z * 0.45 + Math.sin(angle) * (len * 0.48),
    );
    mesh.rotation.y = Math.atan2(Math.cos(angle), Math.sin(angle));
    mesh.scale.z = 0.05;
    group.add(mesh);
    branches.push(mesh);
  }

  return {
    obj: group,
    duration: 1.45,
    onUpdate: (t) => {
      const grow = Math.min(1, t / 0.18);
      const easeGrow = 1 - Math.pow(1 - grow, 3);
      for (const b of branches) {
        b.scale.z = Math.max(0.05, easeGrow);
      }
      mat.opacity = t < 0.35 ? 0.94 : 0.94 * Math.max(0, 1 - (t - 0.35) / 0.65);
    },
    onDone: () => disposeObjectTree(group),
  };
}

/** Sweeping multi-altitude gale wind ribbons whipping around the entire stage. */
export function createGaleWindRibbons(
  color: number,
  direction: 1 | -1,
  ribbonCount = 5,
): EnvSetPieceHandle {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const ribbons: { mesh: THREE.Mesh; speed: number; baseY: number }[] = [];
  for (let i = 0; i < ribbonCount; i += 1) {
    const radius = 3.1 + (i % 3) * 0.68;
    const mesh = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.045, 6, 30, Math.PI * 0.72),
      mat,
    );
    const baseY = 0.45 + i * 0.52;
    mesh.rotation.x = Math.PI / 2 + (i % 2 === 0 ? 0.1 : -0.1);
    mesh.rotation.z = (i / ribbonCount) * Math.PI * 2;
    mesh.position.y = baseY;
    group.add(mesh);
    ribbons.push({ mesh, speed: 4.5 + i * 0.8, baseY });
  }

  return {
    obj: group,
    duration: 1.15,
    onUpdate: (t) => {
      for (const r of ribbons) {
        r.mesh.rotation.z += direction * r.speed * 0.045;
        r.mesh.position.y = r.baseY + Math.sin(t * Math.PI * 2) * 0.18;
      }
      const env = t < 0.18 ? t / 0.18 : 1 - (t - 0.18) / 0.82;
      mat.opacity = 0.78 * Math.max(0, env);
    },
    onDone: () => disposeObjectTree(group),
  };
}

/** Radiant celestial light column descending onto target + full-rim perimeter halo. */
export function createHeavenBeamAndHalo(
  origin: THREE.Vector3,
  color: number,
): EnvSetPieceHandle {
  const group = new THREE.Group();
  const beamMat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const rimMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.65, 1.45, 10.5, 24, 1, true),
    beamMat,
  );
  beam.position.set(origin.x, 5.2, origin.z);
  group.add(beam);

  const stageHalo = new THREE.Mesh(
    new THREE.RingGeometry(4.05, 4.55, 56),
    rimMat,
  );
  stageHalo.rotation.x = -Math.PI / 2;
  stageHalo.position.y = 0.12;
  group.add(stageHalo);

  return {
    obj: group,
    duration: 1.55,
    onUpdate: (t) => {
      const env = Math.sin(t * Math.PI);
      beam.scale.set(0.75 + env * 0.45, 1, 0.75 + env * 0.45);
      beam.rotation.y = t * Math.PI * 2;
      beamMat.opacity = 0.46 * env;
      stageHalo.scale.setScalar(0.95 + t * 0.08);
      rimMat.opacity = 0.86 * (1 - Math.max(0, t - 0.45) / 0.55);
    },
    onDone: () => disposeObjectTree(group),
  };
}

/** Spectral dark mist pillars rising all around the martial stage perimeter. */
export function createEclipseMistPillars(
  color: number,
  pillarCount = 7,
): EnvSetPieceHandle {
  const group = new THREE.Group();
  const mistMat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const pillars: THREE.Mesh[] = [];
  for (let i = 0; i < pillarCount; i += 1) {
    const a = (i / pillarCount) * Math.PI * 2;
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.52, 4.4, 10, 1, true),
      mistMat,
    );
    pillar.position.set(Math.cos(a) * 4.25, 0.05, Math.sin(a) * 4.25);
    group.add(pillar);
    pillars.push(pillar);
  }

  const outerRing = new THREE.Mesh(
    new THREE.RingGeometry(4.1, 4.45, 48),
    mistMat,
  );
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.position.y = 0.11;
  group.add(outerRing);

  return {
    obj: group,
    duration: 1.45,
    onUpdate: (t) => {
      const env = Math.sin(t * Math.PI);
      for (let i = 0; i < pillars.length; i += 1) {
        pillars[i].scale.y = 0.25 + env * 1.05;
        pillars[i].position.y = pillars[i].scale.y * 2.1;
        pillars[i].rotation.y = t * 2.2 + i;
      }
      mistMat.opacity = 0.52 * env;
    },
    onDone: () => disposeObjectTree(group),
  };
}

/** Towering golden celestial astrolabe rings rotating high above the stage. */
export function createCelestialAstrolabe(color: number): EnvSetPieceHandle {
  const group = new THREE.Group();
  group.position.set(0, 3.05, 0);

  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const rings: THREE.Mesh[] = [];
  const radii = [4.0, 4.55, 5.05];
  for (let i = 0; i < radii.length; i += 1) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radii[i], 0.04, 6, 56), mat);
    ring.rotation.set(0.35 * (i + 1), 0.2 * i, 0.4 * i);
    group.add(ring);
    rings.push(ring);
  }

  return {
    obj: group,
    duration: 1.35,
    onUpdate: (t) => {
      const env = Math.sin(t * Math.PI);
      group.scale.setScalar(0.85 + env * 0.2);
      rings[0].rotation.z = t * Math.PI * 1.2;
      rings[1].rotation.x = 0.7 + t * Math.PI * 0.8;
      rings[2].rotation.y = -t * Math.PI * 1.0;
      mat.opacity = 0.76 * env;
    },
    onDone: () => disposeObjectTree(group),
  };
}

/** Glowing sword-qi trench seared onto the arena floor along a strike path. */
export function createGroundSlashScar(
  from: THREE.Vector3,
  to: THREE.Vector3,
  color: number,
): EnvSetPieceHandle {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const delta = new THREE.Vector3(to.x - from.x, 0, to.z - from.z);
  const len = Math.max(0.8, delta.length());
  const mid = new THREE.Vector3((from.x + to.x) * 0.5, 0.098, (from.z + to.z) * 0.5);

  const scar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, len), mat);
  scar.position.copy(mid);
  scar.rotation.y = Math.atan2(delta.x, delta.z);
  group.add(scar);

  return {
    obj: group,
    duration: 1.1,
    onUpdate: (t) => {
      const grow = Math.min(1, t / 0.16);
      scar.scale.z = grow;
      mat.opacity = t < 0.25 ? 0.92 : 0.92 * Math.max(0, 1 - (t - 0.25) / 0.75);
    },
    onDone: () => disposeObjectTree(group),
  };
}
