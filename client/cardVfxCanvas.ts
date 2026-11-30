import * as T from 'three';
import type { FullScreenVfxEvent } from './cardVfxSpecs.ts';
import {
  addParticles, playEffect, seededRandom, type EffectAnimation, type EffectFrame, type EffectStage,
} from './vfx3d/engine3d.ts';
import { makeAccretionDisk, makeBagua, makeCard, makeLightning, makePalm } from './vfx3d/meshes.ts';
import { animateMaterial, effectMaterial } from './vfx3d/shaders.ts';
import { COMBAT_AND_DEFENSE_VFX } from './vfx3d/vfx3dCombatAndDefense.ts';
import { CARDS_AND_TACTICS_VFX } from './vfx3d/vfx3dCardsAndTactics.ts';
import { CATACLYSM_AND_WORLDS_VFX } from './vfx3d/vfx3dCataclysmAndWorlds.ts';
import { megaWave } from './vfx3d/vfx3dMegaWave.ts';
import { rollingSmoke } from './vfx3d/VfxSculpt.ts';
import type { VfxTableElements } from './vfx3d/VfxFraming.ts';

type Build = (stage: EffectStage, event: FullScreenVfxEvent) => EffectAnimation;

const VFX_REGISTRY: Record<FullScreenVfxEvent['effectKind'], Readonly<Record<string, Build>>> = {
  ...COMBAT_AND_DEFENSE_VFX,
  ...CARDS_AND_TACTICS_VFX,
  ...CATACLYSM_AND_WORLDS_VFX,
  crystalShield: { ...COMBAT_AND_DEFENSE_VFX.crystalShield, blockingPalm },
  deckSlide: { ...CARDS_AND_TACTICS_VFX.deckSlide, solarDraw10 },
  bombExplode: { standard: bombExplode, megaWave },
  implodeHole: { singularity: implodeHole },
};

export const ALL_BESPOKE_VFX_VARIANTS = new Set(
  Object.values(VFX_REGISTRY).flatMap(variants => Object.keys(variants)),
);

const smooth = T.MathUtils.smoothstep;
const clamp = (n: number) => T.MathUtils.clamp(n, 0, 1);
const out = (n: number) => 1 - (1 - clamp(n)) ** 3;

function halo(stage: EffectStage, size: number, z: number, color = stage.primary) {
  const glow = new T.Mesh(new T.PlaneGeometry(size, size), effectMaterial('glow', color, stage.secondary));
  glow.position.z = z;
  stage.world.add(glow);
  return glow;
}

function rings(stage: EffectStage, count: number) {
  return Array.from({ length: count }, (_, i) => {
    const ring = new T.Mesh(new T.TorusGeometry(1, .035 + i * .009, 7, 96),
      effectMaterial('shockwave', stage.primary, stage.secondary));
    ring.rotation.set(i * .41, i % 2 ? -.32 : .2, i * .53);
    stage.world.add(ring);
    return ring;
  });
}

function animateRings(waves: ReturnType<typeof rings>, frame: EffectFrame, cue: number, power: number) {
  waves.forEach((ring, index) => {
    const age = (frame.t - cue - index * .055) / .56;
    ring.visible = age > 0 && age < 1;
    ring.scale.setScalar(.35 + out(age) * power);
    ring.position.z = 1.45 * clamp(age) - index * .46;
    animateMaterial(ring.material, frame.seconds, (1 - clamp(age)) ** 1.45 * frame.fade * 1.28);
  });
}

function plasma(stage: EffectStage, radius: number, primary: T.Color, secondary: T.Color, shell = false) {
  const orb = new T.Mesh(new T.SphereGeometry(radius, 52, 32),
    effectMaterial(shell ? 'corona' : 'plasma', primary, secondary));
  stage.world.add(orb);
  return orb;
}

function debris(stage: EffectStage, event: FullScreenVfxEvent, cue: number, count: number, speed: number) {
  const shards = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshStandardMaterial({
      color: stage.primary.clone().lerp(new T.Color(0x14101f), .49),
      emissive: stage.primary,
      roughness: .34,
      metalness: .44,
      emissiveIntensity: 1.25,
    }),
    count,
  );
  shards.frustumCulled = false;
  shards.instanceMatrix.setUsage(T.DynamicDrawUsage);
  stage.world.add(shards);
  const template = new T.Object3D();
  const random = seededRandom(event.id + 404);
  const directions = Array.from({ length: count }, () => {
    const angle = random() * 2 * Math.PI;
    return {
      x: Math.cos(angle) * (.31 + random() * .69),
      y: Math.sin(angle) * (.31 + random() * .69),
      z: .08 + random() * .74,
      spin: random() * 13 + 3,
      size: .05 + random() * .17,
    };
  });
  return ({ t, fade, aspect }: EffectFrame) => {
    const age = clamp((t - cue) / (1 - cue));
    shards.visible = age > 0 && fade > .025;
    if (!shards.visible) return;
    directions.forEach((dir, i) => {
      const travel = .22 + age * speed;
      template.position.set(
        dir.x * travel * Math.max(1, aspect * .67),
        dir.y * travel - age * age * 1.4,
        dir.z * travel,
      );
      template.rotation.set(age * dir.spin * 1.31, age * dir.spin, i + age * 5);
      const scale = dir.size * (1 - age * .57) * fade;
      template.scale.set(scale * .64, scale * 1.44, scale);
      template.updateMatrix();
      shards.setMatrixAt(i, template.matrix);
    });
    shards.instanceMatrix.needsUpdate = true;
    shards.material.emissiveIntensity = 1.4 * (1 - age);
  };
}

function blockingPalm(stage: EffectStage, event: FullScreenVfxEvent): EffectAnimation {
  const cue = .39;
  const aura = halo(stage, 12, -1.30);
  const hand = makePalm(effectMaterial('shield', stage.primary, stage.secondary));
  hand.userData.frameAsHero = true;
  const outline = new T.Mesh(hand.geometry, effectMaterial('mysticRune', stage.primary, stage.secondary));
  const handRig = new T.Group();
  outline.material.side = T.BackSide;
  outline.scale.set(1.055, 1.037, 1.21);
  handRig.add(outline, hand);
  stage.world.add(handRig);

  const talisman = makeBagua(effectMaterial('mysticRune', stage.primary, stage.secondary));
  talisman.position.z = -.48;
  stage.world.add(talisman);
  const rings3d = rings(stage, 2);
  const red = new T.Color(0xff321c), fire = new T.Color(0xffa433);
  const beamMaterial = effectMaterial('lightning', red, fire);
  const beam = makeLightning(new T.Vector3(5.7, .65, -5.5), new T.Vector3(.02, .54, 1.64), beamMaterial, event.id, .17);
  beam.renderOrder = 6;
  stage.world.add(beam);
  const enemyGlow = halo(stage, 5.4, 1.9, red);
  enemyGlow.position.y = .48;
  enemyGlow.renderOrder = 8;
  const ricochet = addParticles({ ...stage, primary: red, secondary: fire }, event, 'burst', cue, new T.Vector3(0, .39, 1.4));
  const fragments = debris(stage, event, cue, 51, 13.3);

  return {
    cue,
    update(frame) {
      const { t, fade, seconds, punch } = frame;
      const arrive = out(t / cue);
      handRig.scale.setScalar((.56 + 1.01 * arrive + punch * .17) * (1 - .19 * smooth(t, .76, 1)));
      handRig.position.set(-.65 + arrive * .54, -.18, -.8 + 1.48 * arrive + punch * .41);
      handRig.rotation.set(-.12 + punch * .13, -.60 + arrive * .37 - punch * .10, -.14 - .16 * (1 - arrive));
      animateMaterial(hand.material, seconds, smooth(t, .02, .15) * fade);
      animateMaterial(outline.material, seconds, (.17 + punch * .7) * fade);
      talisman.scale.setScalar(1.1 + out(t / .52) * 1.13);
      talisman.rotation.set(-.09, -.12, -.58 * t);
      animateMaterial(talisman.material, seconds, (.38 + punch * .47) * fade);
      animateMaterial(aura.material, seconds, (.24 + arrive * .18 + punch * .64) * fade);
      beam.visible = t > .07 && t < cue + .105;
      const approach = 1 - smooth(t, .07, cue);
      beam.position.set(2.0 * approach, .47 * approach, -4.4 * approach);
      animateMaterial(beamMaterial, seconds, smooth(t, .07, .27) * (1 - smooth(t, cue + .016, cue + .10)) * 1.18);
      animateMaterial(enemyGlow.material, seconds, punch * .92 * fade);
      animateRings(rings3d, frame, cue, 7.0);
      ricochet(frame);
      fragments(frame);
    },
  };
}

function bombExplode(stage: EffectStage, event: FullScreenVfxEvent): EffectAnimation {
  const cue = .29;
  const fire = plasma(stage, 1, stage.primary, new T.Color(0xffbd41));
  const coronal = plasma(stage, 1.12, new T.Color(0xdd220a), stage.secondary, true);
  coronal.userData.frameAsHero = true;
  const sparks = addParticles(stage, event, 'burst', cue);
  const fragments = debris(stage, event, cue, 65, 14.8);
  const waves = rings(stage, 3);
  const glow = halo(stage, 13, -1.6);
  const pressure = halo(stage, 5.8, 1.25, new T.Color(0xff942b));
  const smoke = rollingSmoke(stage, event.id + 402, 9, new T.Color(0xed8538), new T.Color(0x65415f));

  return {
    cue,
    update(frame) {
      const { t, fade, seconds, punch } = frame;
      const ignition = smooth(t, .015, cue);
      const age = clamp((t - cue) / .60);
      const scale = .31 + ignition * .45 + out(age) * 2.35 + .27 * punch;
      fire.scale.setScalar(scale);
      fire.rotation.set(seconds * .53, -seconds * 1.27, seconds * .20);
      fire.position.z = .55 + 1.6 * age;
      coronal.scale.copy(fire.scale);
      coronal.position.copy(fire.position);
      coronal.rotation.set(seconds * .91, seconds * .73, -seconds * .33);
      animateMaterial(fire.material, seconds * 1.35, (.45 + .55 * ignition) * (1 - smooth(age, .33, .89)) * fade);
      animateMaterial(coronal.material, seconds * 1.65, (.66 + .29 * punch) * (1 - smooth(age, .40, .98)) * fade);
      animateMaterial(glow.material, seconds, (.34 + punch * .79) * fade);
      animateMaterial(pressure.material, seconds, punch * .72 * fade);
      animateRings(waves, frame, cue, 7.7);
      const smokeAge = clamp((t - cue) / (1 - cue));
      smoke(frame, smokeAge, smooth(smokeAge, .01, .38) * (1 - smokeAge), 0, -.83, .54, 2.6);
      sparks(frame);
      fragments(frame);
    },
  };
}

function implodeHole(stage: EffectStage, event: FullScreenVfxEvent): EffectAnimation {
  const cue = .61;
  const voidRig = new T.Group();
  const black = new T.Mesh(new T.SphereGeometry(1, 48, 32),
    new T.MeshBasicMaterial({ color: 0x04020c, transparent: true }));
  const lens = new T.Mesh(new T.PlaneGeometry(7, 7), effectMaterial('blackHole', stage.primary, stage.secondary));
  lens.position.z = 1.10;
  const disk = makeAccretionDisk(1.03, 3.95, effectMaterial('accretion', stage.primary, stage.secondary));
  disk.rotation.set(.96, -.28, -.33);
  const photon = new T.Mesh(new T.TorusGeometry(1.07, .024, 8, 96),
    effectMaterial('shockwave', stage.primary, stage.secondary));
  photon.position.z = .14;
  voidRig.add(black, disk, lens, photon);
  stage.world.add(voidRig);
  const outerAura = halo(stage, 13, -1.62);
  const rebound = halo(stage, 6, 1.4);
  const waves = rings(stage, 2);
  const dust = addParticles(stage, event, 'implosion', cue);
  const fragments = debris(stage, event, cue, 36, 13.8);

  return {
    cue,
    update(frame) {
      const { t, fade, punch, seconds } = frame;
      const form = out(t / .34);
      const collapse = smooth(t, cue - .14, cue + .025);
      voidRig.scale.setScalar(Math.max(.005, (form * 1.22 + .22 * Math.sin(t * 6)) * (1 - collapse)));
      voidRig.visible = t < cue + .025;
      voidRig.position.z = t * .8;
      black.material.opacity = form * (1 - collapse);
      disk.rotation.set(1.08 + .19 * Math.sin(t * 4), -.32, -.33 + t * 1.18);
      animateMaterial(disk.material, seconds * 2.0, form * 1.58);
      animateMaterial(photon.material, seconds, form * 1.6);
      animateMaterial(lens.material, seconds, form * 1.42);
      animateMaterial(outerAura.material, seconds, (.15 + .3 * form + .42 * punch) * fade);
      animateMaterial(rebound.material, seconds, punch * .95 * fade);
      animateRings(waves, frame, cue, 7.8);
      dust(frame);
      fragments(frame);
    },
  };
}

function solarDraw10(stage: EffectStage, event: FullScreenVfxEvent): EffectAnimation {
  const cue = .57;
  const gold = new T.Color(0xff8a19), whiteGold = new T.Color(0xffdd83);
  const sun = plasma(stage, 1.31, gold, whiteGold);
  sun.userData.frameAsHero = true;
  sun.position.set(0, .75, -.68);
  const corona = plasma(stage, 1.44, gold, stage.secondary, true);
  corona.position.copy(sun.position);
  const aura = halo(stage, 12, -1.95, gold);
  aura.position.y = .68;
  const seal = makeBagua(effectMaterial('mysticRune', gold, stage.secondary));
  seal.position.set(0, .74, -1.3);
  stage.world.add(seal);
  const cards = Array.from({ length: 10 }, () => {
    const card = makeCard(new T.Color(0x8d4211), whiteGold);
    card.userData.frameAsHero = true;
    stage.world.add(card);
    return card;
  });
  const waves = rings(stage, 2);
  const sparks = addParticles(stage, event, 'burst', cue, new T.Vector3(1.94, -.43, 1.91));
  const motes = halo(stage, 3.5, 2.06, gold);
  motes.position.set(2.52, -.25, 2.06);

  return {
    cue,
    update(frame) {
      const { t, seconds, fade, punch } = frame;
      const rise = out(t / .26);
      const portrait = frame.aspect < .72;
      sun.scale.setScalar(.27 + rise * .99 + punch * .16);
      sun.rotation.set(.22 + seconds * .21, seconds * -.58, .13);
      corona.scale.copy(sun.scale);
      corona.rotation.y = seconds * .68;
      seal.scale.setScalar(1.15 + rise * .99);
      seal.rotation.set(.25, .11, seconds * .26);
      animateMaterial(sun.material, seconds * .85, rise * fade * .87);
      animateMaterial(corona.material, seconds * 1.21, rise * fade * .80);
      animateMaterial(aura.material, seconds, (.16 + rise * .53 + punch * .29) * fade);
      animateMaterial(seal.material, seconds, (.21 + rise * .57) * fade);
      animateMaterial(motes.material, seconds, punch * .72);
      cards.forEach((card, i) => {
        const offset = (i - 4.5) / 4.5;
        const row = portrait && i >= 5 ? 1 : 0;
        const lane = portrait ? ((i % 5) - 2) * .5 : offset;
        const launch = .125 + i * .024;
        const spread = out((t - launch) / .30);
        const burn = i >= 8 ? smooth(t, cue + (i - 8) * .053, .82 + (i - 8) * .06) : 0;
        card.visible = t > launch && burn < 1;
        const lift = Math.sin(i * .7 + t * 5.5) * .10;
        card.position.set(lane * ((portrait ? 1.50 : 2.78) + burn * .43) * spread,
          .50 - spread * (1.63 - lane * lane * .87 + row * .95) + lift + burn * .88,
          -1.42 + spread * (3.35 - lane * lane * .9 - (portrait ? .55 : 0)) + burn * .52);
        card.scale.setScalar(.28 + spread * (portrait ? .70 : .93));
        card.rotation.set(-.19 + Math.sin(t * 5 + i) * .13, (1 - spread) * (-Math.PI * 1.8) + lane * .46 + burn * 2.6,
          lane * -.55 * spread + burn * -.45);
        animateMaterial(card.material, seconds, smooth(t, launch, launch + .075) * fade,
          i >= 8 ? -0.18 + burn * 1.26 : -0.18);
      });
      animateRings(waves, frame, cue, 6.7);
      sparks(frame);
    },
  };
}

export function resolveCardVfxBuilder({ effectKind, variant }: Pick<FullScreenVfxEvent, 'effectKind' | 'variant'>): Build | undefined {
  const variants = VFX_REGISTRY[effectKind];
  return variants && Object.hasOwn(variants, variant) ? variants[variant] : undefined;
}

export function mountCardVfxCanvas(canvas: HTMLCanvasElement, event: FullScreenVfxEvent, table?: VfxTableElements): () => void {
  const build = resolveCardVfxBuilder(event);
  if (!build) return () => {};
  return playEffect(canvas, event, stage => build(stage, event), table);
}
