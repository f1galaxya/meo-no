import * as T from 'three';
import type { FullScreenVfxEvent } from './cardVfxSpecs.ts';
import { CARD_CHOREOGRAPHY } from './stage3d/cardChoreography.ts';
import {
  addParticles, playEffect, seededRandom, type EffectAnimation, type EffectFrame, type EffectStage,
} from './vfx3d/engine3d.ts';
import {
  makeAccretionDisk, makeBagua, makeCard, makeChains, makeCoin, makeDie,
  makeLightning, makePalm, makePhoenixWings, makeSlash,
} from './vfx3d/meshes.ts';
import { animateMaterial, effectMaterial } from './vfx3d/shaders.ts';
import { createCombatAndDefenseAnimation } from './vfx3d/vfx3dCombatAndDefense.ts';

export const ALL_BESPOKE_VFX_VARIANTS = new Set<string>([
  ...Object.values(CARD_CHOREOGRAPHY).map(spec => spec.variant),
  'blockingPalm',
]);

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
  const large = event.variant === 'megaWave' ? 1.22 : 1;
  const fire = plasma(stage, 1, stage.primary, new T.Color(0xffbd41));
  const coronal = plasma(stage, 1.12, new T.Color(0xdd220a), stage.secondary, true);
  const sparks = addParticles(stage, event, 'burst', cue);
  const fragments = debris(stage, event, cue, 65, 14.8 * large);
  const waves = rings(stage, 3);
  const glow = halo(stage, 13, -1.6);
  const pressure = halo(stage, 5.8, 1.25, new T.Color(0xff942b));

  return {
    cue,
    update(frame) {
      const { t, fade, seconds, punch } = frame;
      const ignition = smooth(t, .015, cue);
      const age = clamp((t - cue) / .60);
      const scale = (.31 + ignition * .45 + out(age) * 2.35 + .27 * punch) * large;
      fire.scale.setScalar(scale);
      fire.rotation.set(seconds * .53, -seconds * 1.27, seconds * .20);
      fire.position.z = .55 + 1.6 * age;
      coronal.scale.copy(fire.scale);
      coronal.position.copy(fire.position);
      coronal.rotation.set(seconds * .91, seconds * .73, -seconds * .33);
      animateMaterial(fire.material, seconds * 1.35, (.45 + .55 * ignition) * (1 - smooth(age, .11, .82)) * fade);
      animateMaterial(coronal.material, seconds * 1.65, (.66 + .29 * punch) * (1 - smooth(age, .22, .90)) * fade);
      animateMaterial(glow.material, seconds, (.34 + punch * .79) * fade);
      animateMaterial(pressure.material, seconds, punch * .72 * fade);
      animateRings(waves, frame, cue, 7.7 * large);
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

function energySlash(stage: EffectStage, event: FullScreenVfxEvent): EffectAnimation {
  const cue = .31;
  const swords = [-1, 1].map((direction, i) => {
    const material = effectMaterial('slash', stage.primary, stage.secondary);
    const edge = effectMaterial('slash', stage.secondary, new T.Color(0xfff4c5));
    const blade = makeSlash(3.18 + i * .20, .55 + i * .08, 2.2, direction * 2.62, material);
    const edgeBlade = makeSlash(3.18 + i * .20, .10, 2.2, direction * 2.62, edge);
    const pivot = new T.Group();
    pivot.add(blade, edgeBlade);
    stage.world.add(pivot);
    return { pivot, material, edge };
  });
  const aura = halo(stage, 12, -1.15);
  const flash = halo(stage, 4.4, .92);
  const sparks = addParticles(stage, event, 'slash', cue);
  const waves = rings(stage, 1);
  const piercing = event.variant === 'sniperLance';

  return {
    cue,
    update(frame) {
      const { t, seconds, punch, fade } = frame;
      swords.forEach(({ pivot, material, edge }, i) => {
        const start = .08 + i * .135;
        const show = smooth(t, start, start + .095);
        const cut = clamp((t - start) / .23);
        const opacity = show * (1 - smooth(t, start + .34, start + .66)) * fade;
        pivot.position.set(i ? .62 : -.62, -.53, -1.4 + cut * (piercing ? 4.1 : 2.65));
        pivot.rotation.set(
          (i ? -.35 : .35) + .2 * cut,
          i ? Math.PI + .21 - .32 * cut : -.62 + cut * .58,
          .83 + (i ? .32 : -.23) * (1 - cut),
        );
        pivot.scale.setScalar(.84 + out(cut) * .42);
        animateMaterial(material, seconds, opacity * 1.42, .04 + cut * 1.24);
        animateMaterial(edge, seconds, opacity * 1.30, .01 + cut * 1.31);
      });
      animateMaterial(aura.material, seconds, (.22 + .45 * punch) * fade);
      animateMaterial(flash.material, seconds, punch * .77 * fade);
      animateRings(waves, frame, cue, 6.9);
      sparks(frame);
    },
  };
}

function solarDraw10(stage: EffectStage, event: FullScreenVfxEvent): EffectAnimation {
  const cue = .57;
  const gold = new T.Color(0xff8a19), whiteGold = new T.Color(0xffdd83);
  const sun = plasma(stage, 1.31, gold, whiteGold);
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
        const launch = .125 + i * .024;
        const spread = out((t - launch) / .30);
        const burn = i >= 8 ? smooth(t, cue + (i - 8) * .053, .82 + (i - 8) * .06) : 0;
        card.visible = t > launch && burn < 1;
        const lift = Math.sin(i * .7 + t * 5.5) * .10;
        card.position.set(offset * (2.78 + burn * .67) * spread,
          .50 - spread * (1.63 - offset * offset * .87) + lift + burn * .88,
          -1.42 + spread * (3.35 - offset * offset * .9) + burn * .52);
        card.scale.setScalar(.28 + spread * .93);
        card.rotation.set(-.19 + Math.sin(t * 5 + i) * .13, (1 - spread) * (-Math.PI * 1.8) + offset * .46 + burn * 2.6,
          offset * -.55 * spread + burn * -.45);
        animateMaterial(card.material, seconds, smooth(t, launch, launch + .075) * fade,
          i >= 8 ? -0.18 + burn * 1.26 : -0.18);
      });
      animateRings(waves, frame, cue, 6.7);
      sparks(frame);
    },
  };
}

function cardMotion(stage: EffectStage, event: FullScreenVfxEvent): EffectAnimation {
  const cue = .30;
  const config = CARD_CHOREOGRAPHY[event.cardType];
  const kind = event.effectKind;
  const shuffle = kind === 'deckShuffle';
  const scan = kind === 'cardScan';
  const count = T.MathUtils.clamp(config?.count ?? (shuffle ? 7 : scan ? 4 : 3), 1, 10);
  const glow = halo(stage, 10, -1);
  const sparks = addParticles(stage, event, 'orbit', cue);
  const cards = Array.from({ length: count }, () => {
    const card = makeCard(stage.primary, stage.secondary);
    stage.world.add(card);
    return card;
  });
  const scanner = scan ? rings(stage, 2) : [];
  return {
    cue,
    update(frame) {
      const { t, fade, seconds, punch } = frame;
      cards.forEach((card, i) => {
        const deploy = out((t - i * .028) / .35);
        const x = i - (count - 1) * .5;
        const theta = x * .63 + t * 5.5;
        card.position.set(
          deploy * (shuffle ? Math.sin(theta) * 2.85 : x * Math.min(1.05, 5.45 / count)),
          deploy * (shuffle ? Math.cos(theta) * 1.15 : x * x * .023) - (1 - deploy) * 2,
          deploy * (shuffle ? Math.sin(theta + .97) * 1.8 : 1.4 - Math.abs(x) * .14),
        );
        card.rotation.set(-.13, t * (scan ? 2.7 : 7.1) + i * .53, shuffle ? theta * .55 : -x * .09);
        card.scale.setScalar(.48 + deploy * .76);
        animateMaterial(card.material, seconds, fade * deploy, -.18);
      });
      animateMaterial(glow.material, seconds, (.29 + punch * .25) * fade);
      animateRings(scanner, frame, cue, 5.8);
      sparks(frame);
    },
  };
}

function gamble(stage: EffectStage, event: FullScreenVfxEvent): EffectAnimation {
  const cue = .45;
  const coin = event.effectKind === 'gambleCoin';
  const count = event.variant === 'silver' || event.variant === 'duelDice' ? 2 : 1;
  const pieces = Array.from({ length: coin ? 1 : count }, () =>
    coin ? makeCoin(stage.primary, stage.secondary) : makeDie(stage.primary, stage.secondary));
  stage.world.add(...pieces);
  const glow = halo(stage, 10, -1.2);
  const sparks = addParticles(stage, event, 'burst', cue);
  const waves = rings(stage, 2);
  return {
    cue,
    update(frame) {
      const { t, seconds, fade, punch } = frame;
      const throwPhase = clamp(t / cue);
      const sinceLanding = Math.max(0, t - cue);
      const firstBounce = clamp(sinceLanding / .14);
      const secondBounce = clamp((sinceLanding - .14) / .07);
      const height = 8.2 * throwPhase * (1 - throwPhase)
        + 2.28 * firstBounce * (1 - firstBounce) + .88 * secondBounce * (1 - secondBounce);
      pieces.forEach((piece, index) => {
        // Angular momentum stays constant in flight and decays after contact.
        const rotationTime = Math.min(t, cue) + (1 - Math.exp(-sinceLanding * 15)) / 15;
        const spin = rotationTime * (coin ? 36 : 22);
        piece.position.set((index - (pieces.length - 1) / 2) * (2 + throwPhase),
          height - .53,
          -3 + out(t / .60) * 5.20);
        piece.rotation.set(spin * .42 + .36, spin * (index ? -.98 : .98) + .24, spin * .27 - .17);
        piece.scale.setScalar((.36 + throwPhase * .83) * Math.sqrt(fade));
      });
      animateMaterial(glow.material, seconds, (.27 + punch * .46) * fade);
      animateRings(waves, frame, cue, 5.8);
      sparks(frame);
    },
  };
}

function familyEffect(stage: EffectStage, event: FullScreenVfxEvent): EffectAnimation {
  const cue = .31;
  const kind = event.effectKind;
  const isRitual = kind === 'ritualCast' || kind === 'envDomain';
  const isShield = kind === 'crystalShield';
  const isChain = kind === 'chainSteal';
  const isPhoenix = kind === 'spiritRevive' || kind === 'beastBurst';
  const isBeam = kind === 'defuseLaser' || kind === 'skyInferno' || kind === 'iceAndCurse' || kind === 'mirageDash';
  const accent = effectMaterial(isPhoenix ? 'slash' : 'mysticRune', stage.primary, stage.secondary);
  const sigil = makeBagua(accent);
  stage.world.add(sigil);
  const shield = isShield
    ? new T.Mesh(new T.SphereGeometry(1.34, 48, 26, 0, Math.PI * 2, 0, Math.PI * .68),
      effectMaterial('shield', stage.primary, stage.secondary))
    : undefined;
  if (shield) stage.world.add(shield);
  const wings = isPhoenix ? makePhoenixWings(accent) : undefined;
  if (wings) stage.world.add(wings);
  const bolt = isBeam ? makeLightning(new T.Vector3(-4.8, 3.0, -2.2), new T.Vector3(1, -.73, 1.96),
    effectMaterial('lightning', stage.primary, stage.secondary), event.id, .09) : undefined;
  if (bolt) stage.world.add(bolt);
  const chain = isChain ? makeChains(accent) : [];
  chain.forEach(link => stage.world.add(link));
  const aura = halo(stage, 12, -2.1);
  const waves = rings(stage, event.tier === 3 ? 3 : 2);
  const sparks = addParticles(stage, event, isRitual ? 'orbit' : 'burst', cue);

  return {
    cue,
    update(frame) {
      const { t, seconds, fade, punch } = frame;
      const form = out(t / .31);
      sigil.scale.setScalar(.40 + form * (isRitual ? 2.53 : 1.50) + .24 * punch);
      sigil.rotation.set(isRitual ? 1.0 - t * .86 : .26, .34 * Math.cos(t * 3), t * 1.55);
      if (shield) {
        shield.rotation.set(Math.PI * .50 + .26 * Math.sin(t * 4), -.31, .09);
        shield.scale.setScalar(.36 + form * 1.37 + punch * .22);
        animateMaterial(shield.material, seconds, form * fade * .71);
      }
      if (wings) {
        wings.position.z = 1.2;
        wings.scale.setScalar(.25 + form * 1.55);
        wings.children.forEach((wing, i) => { wing.rotation.y = (i ? 1 : -1) * Math.sin(t * 11) * .48; });
      }
      if (bolt) {
        bolt.position.z = -2.2 + form * 2.3;
        animateMaterial(bolt.material, seconds, form * fade * (.58 + .68 * punch));
      }
      chain.forEach((link, i) => {
        const a = i / chain.length * 6.28 + t * 4;
        link.position.set(Math.cos(a) * 2.5 * form, Math.sin(a) * 1.6 * form, Math.sin(a + .5) * 1.6 * form);
        link.rotation.y = a + Math.PI / 2;
        link.rotation.z = a + Math.PI / 2;
        link.scale.setScalar(.33 + form * .90);
      });
      animateMaterial(accent, seconds, form * fade * (.72 + .52 * punch), 1.3);
      animateMaterial(aura.material, seconds, (.24 + .56 * punch) * fade);
      animateRings(waves, frame, cue, 6.3);
      sparks(frame);
    },
  };
}

function createAnimation(stage: EffectStage, event: FullScreenVfxEvent): EffectAnimation {
  if (event.variant === 'blockingPalm') return blockingPalm(stage, event);
  if (event.variant === 'solarDraw10') return solarDraw10(stage, event);
  const combat = createCombatAndDefenseAnimation(stage, event);
  if (combat) return combat;
  switch (event.effectKind) {
    case 'bombExplode': return bombExplode(stage, event);
    case 'implodeHole': return implodeHole(stage, event);
    case 'energySlash': return energySlash(stage, event);
    case 'deckSlide':
    case 'deckShuffle':
    case 'cardScan': return cardMotion(stage, event);
    case 'gambleDice':
    case 'gambleCoin': return gamble(stage, event);
    case 'rpsClash': return energySlash(stage, event);
    default: return familyEffect(stage, event);
  }
}

export function mountCardVfxCanvas(canvas: HTMLCanvasElement, event: FullScreenVfxEvent): () => void {
  return playEffect(canvas, event, stage => createAnimation(stage, event));
}
