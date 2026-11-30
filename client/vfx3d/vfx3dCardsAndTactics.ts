import * as T from 'three';
import type { FullScreenVfxEvent } from '../cardVfxSpecs.ts';
import { addParticles, seededRandom, type EffectAnimation, type EffectFrame, type EffectStage } from './engine3d.ts';
import { makeBagua, makeCard, makeChains, makeLightning, makePalm, makeSlash } from './meshes.ts';
import { animateMaterial, effectMaterial, type EffectShader } from './shaders.ts';
import { bevelBlock, carvedLens, createPolarRingGeometry, foldedSpire, sampleTangent, sculptProfile, sculptRibbon } from './VfxGeometry.ts';
import { chiseledMesh, heroSurface, layer, mergeVfxPieces, rollingSmoke, sparksAndFragments, sweptRibbon } from './VfxSculpt.ts';

type Builder = (stage: EffectStage, event: FullScreenVfxEvent) => EffectAnimation;
type Mesh = T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
type CameraMove = readonly [pan: number, lift: number, roll: number, dolly: number, orbit: number];
type XYZ = readonly [x: number, y: number, z: number];
const TAU = Math.PI * 2;
const { lerp, smoothstep } = T.MathUtils;
const clamp = (n: number) => T.MathUtils.clamp(n, 0, 1);
const progress = (t: number, from: number, to: number) => smoothstep(t, from, to);
const pulse = (t: number, from: number, peak: number, to: number) =>
  progress(t, from, peak) * (1 - progress(t, peak, to));
const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const ink = (hex: number) => new T.Color(hex);
const Y = v(0, 1, 0);

function add<TObject extends T.Object3D>(parent: T.Object3D, object: TObject): TObject {
  parent.add(object);
  return object;
}

function group(stage: EffectStage): EffectStage {
  return { ...stage, world: add(stage.world, new T.Group()) };
}

function mesh(stage: EffectStage, geometry: T.BufferGeometry, shader: EffectShader, primary = stage.primary, secondary = stage.secondary) {
  return add(stage.world, new T.Mesh(geometry, effectMaterial(shader, primary, secondary)));
}

function metal(stage: EffectStage, geometry: T.BufferGeometry, tint = stage.primary) {
  return add(stage.world, new T.Mesh(geometry, new T.MeshStandardMaterial({
    color: tint, emissive: tint, emissiveIntensity: .23, roughness: .32, metalness: .47,
  })));
}

function show(object: Mesh, frame: EffectFrame, opacity: number, phase?: number) {
  object.visible = opacity * frame.fade > .004;
  animateMaterial(object.material, frame.seconds, opacity * frame.fade, phase);
}

function cards(stage: EffectStage, count: number, tint = stage.primary) {
  return Array.from({ length: count }, () => add(stage.world, makeCard(tint, stage.secondary)));
}

function deck(stage: EffectStage, count: number) {
  const stack = group(stage);
  const layers = cards(stack, count);
  layers.forEach((card, i) => {
    card.rotation.x = -Math.PI / 2;
    card.position.set((i % 2) * .032, i * .081, 0);
  });
  return { ...stack, layers };
}

function displayDeck(stack: ReturnType<typeof deck>, frame: EffectFrame, opacity: number) {
  stack.layers.forEach(card => show(card, frame, opacity));
}

function fan(card: Mesh, index: number, count: number, spacing: number, y: number, z: number) {
  const lane = index - (count - 1) / 2;
  card.position.set(lane * spacing, y + lane ** 2 * .095, z - Math.abs(lane) * .19);
  card.rotation.set(-.12, lane * .11, -lane * .14);
}

function ring(stage: EffectStage, radius = 1, width = .05, sides = 72, tint = stage.primary) {
  return mesh(stage, new T.TorusGeometry(radius, width, 7, sides), 'shockwave', tint);
}

function orb(stage: EffectStage, radius: number, tint = stage.primary) {
  return mesh(stage, new T.SphereGeometry(radius, 34, 24), 'plasma', tint);
}

function sigil(stage: EffectStage) {
  return add(stage.world, makeBagua(effectMaterial('mysticRune', stage.primary, stage.secondary)));
}

function arc(stage: EffectStage, radius: number, width: number, sweep: number, depth: number) {
  return add(stage.world, makeSlash(radius, width, sweep, depth, effectMaterial('slash', stage.primary, stage.secondary)));
}

function curve(a: XYZ, b: XYZ, c: XYZ, d: XYZ) {
  return new T.CubicBezierCurve3(v(...a), v(...b), v(...c), v(...d));
}

function trail(stage: EffectStage, path: T.Curve<T.Vector3>, radius = .045, tint = stage.primary) {
  return mesh(stage, sculptRibbon(path, radius * 2.25, 1.38), 'slash', tint);
}

function ray(stage: EffectStage, a: XYZ, b: XYZ, radius: number, tint = stage.primary) {
  const segment = mesh(stage, new T.CylinderGeometry(radius, radius, 1, 9, 1, true), 'lightning', tint);
  const origin = v(...a), end = v(...b), direction = end.clone().sub(origin);
  const distance = direction.length();
  segment.quaternion.setFromUnitVectors(Y, direction.clone().normalize());
  return (frame: EffectFrame, from: number, to: number, strength: number) => {
    segment.position.copy(origin).addScaledVector(direction, (from + to) / 2);
    segment.scale.y = Math.max(.001, (to - from) * distance);
    show(segment, frame, strength);
  };
}

function chain(stage: EffectStage, count: number) {
  const material = effectMaterial('mysticRune', stage.primary, stage.secondary);
  const links = makeChains(material, count);
  links.forEach(link => stage.world.add(link));
  const tangent = v(0, 0, 0);
  const scratch = v(0, 0, 0);
  return (frame: EffectFrame, path: T.Curve<T.Vector3>, length: number, opacity: number) => {
    links.forEach((link, i) => {
      const u = clamp((i + .5) / count * length);
      path.getPoint(u, link.position);
      sampleTangent(path, u, tangent, scratch);
      link.quaternion.setFromUnitVectors(Y, tangent);
      link.rotateY(i % 2 * Math.PI / 2);
      link.visible = opacity * frame.fade > .004;
    });
    animateMaterial(material, frame.seconds, opacity * frame.fade);
  };
}

function crystal(stage: EffectStage, radius: number, tint = stage.primary) {
  return mesh(stage, new T.OctahedronGeometry(radius), 'shield', tint);
}

function lightPool(stage: EffectStage, radius: number, tint = stage.primary) {
  return mesh(stage, new T.PlaneGeometry(radius * 2, radius * 2), 'glow', tint);
}

function at<M extends T.Object3D>(object: M, x: number, y: number, z: number): M {
  object.position.set(x, y, z);
  return object;
}

// The engine owns the perspective camera. Inverse stage motion adds a shot-specific
// track, tilt, roll and dolly without touching the engine's timing or cleanup.
function shot(
  stage: EffectStage, event: FullScreenVfxEvent, cue: number, camera: CameraMove,
  update: (frame: EffectFrame) => void, particles: 'burst' | 'orbit' | 'slash' | 'implosion' = 'orbit',
): EffectAnimation {
  const dust = addParticles(stage, event, particles, cue);
  const [pan, lift, roll, dolly, orbit] = camera;
  return {
    cue,
    update(frame) {
      const travel = progress(frame.t, .02, .92) - .5;
      const wide = Math.max(1, frame.aspect / 1.65);
      stage.world.position.set(-pan * travel * wide, -lift * travel, dolly * (.54 * Math.sin(frame.t * Math.PI) + .46 * frame.punch));
      stage.world.rotation.set(lift * .20 * Math.cos(frame.t * 2.7), orbit * travel, -roll * travel + roll * frame.punch * .18);
      update(frame);
      dust(frame);
    },
  };
}

function theftClaw(stage: EffectStage, size: number) {
  const talon = group(stage);
  const gem = crystal(talon, .53);
  gem.scale.set(1.16, .67, .80);
  const claws = [-1, 0, 1].map(i => {
    const path = new T.QuadraticBezierCurve3(v(i * .29, -.10, 0), v(i * .56, .76, .18), v(i * .31, .92, .53));
    return mesh(talon, new T.TubeGeometry(path, 16, .078, 7), 'shield');
  });
  talon.world.scale.setScalar(size);
  return { ...talon, gems: [gem, ...claws] };
}

function spirit(stage: EffectStage, tint = stage.primary) {
  const ghost = group(stage);
  const head = at(crystal(ghost, .25, tint), 0, .70, 0);
  const cloak = mesh(ghost, new T.ConeGeometry(.53, 1.15, 9, 1, true), 'shield', tint);
  cloak.rotation.z = Math.PI;
  cloak.scale.z = .55;
  const sash = at(ring(ghost, .42, .033, 32, tint), 0, .13, .03);
  sash.rotation.x = Math.PI / 2.6;
  return { ...ghost, parts: [head, cloak, sash], sash };
}

function showSpirit(ghost: ReturnType<typeof spirit>, frame: EffectFrame, opacity: number) {
  ghost.parts.forEach(part => show(part, frame, opacity));
  ghost.sash.rotation.y = frame.seconds * 1.8;
}

function pullOne(stage: EffectStage, event: FullScreenVfxEvent) {
  const path = curve([4.3, .79, -2.6], [1.75, 2.64, -.32], [-1.77, -.50, 1.4], [-3.74, -.94, 3.31]);
  const grip = chain(stage, 17);
  const [card] = cards(stage, 1);
  const clasp = ring(stage, .57, .09, 6);

  const hook = chiseledMesh(stage, sculptProfile([[.11,-.52],[.22,-.40],[.24,.22],[.34,.34],[.19,.52],[0,.61]],9),ink(0x7b4a92));
  const tether = sweptRibbon(stage,[[4.3,.79,-2.60],[2.03,1.94,-.6],[-.53,.25,.9],[-3.74,-.94,3.31]],.25,-1.48);
  return shot(stage, event, .38, [-2.1, -.33, -.18, .85, .63], f => {

    const tension=progress(f.t,.10,.49);
    path.getPoint(progress(f.t,.29,.85),hook.position);
    hook.position.y-=.44;
    hook.rotation.set(.44, tension*3,-.62);
    hook.scale.setScalar((.52+tension*.79)*f.fade);
    hook.material.emissiveIntensity=.27+f.impact*.9;
    layer(tether,f,pulse(f.t,.13,.41,.87)*.8,tension*1.39);
    const pull = progress(f.t, .36, .85);
    path.getPoint(pull, card.position);
    card.rotation.set(-.34, -.79 + pull * TAU, .40 - pull * .70);
    card.scale.setScalar(1.12 + pull * .74);
    clasp.position.copy(card.position);
    clasp.rotation.y = f.t * 2.6;
    show(clasp, f, pulse(f.t, .13, .37, .86));
    show(card, f, progress(f.t, .03, .19));
    grip(f, path, Math.max(.08, progress(f.t, .07, .40)), pulse(f.t, .095, .38, .91) * (1 - pull * .61));
  });
}

function shadowThread(stage: EffectStage, event: FullScreenVfxEvent) {
  const needle = crystal(stage, .24, ink(0xe79dff));
  const gate = at(ring(stage, 1.6, .061, 3), -3.1, .6, -1.5);
  const path = curve([3.6, -1.20, -2.4], [.57, -2.1, 2.91], [1.82, 2.71, -.51], [-3.4, .72, 2.1]);
  const silk = trail(stage, path, .023);
  const [card] = cards(stage, 1, ink(0x592569));

  const sheath = sweptRibbon(stage,[[3.26,-1.45,-2.34],[1.43,-1.30,1.9],[.27,1.52,.91],[-3.57,.92,2.16]],.42,2.2);
  return shot(stage, event, .37, [1.62, .37, .24, .54, -.91], f => {

    const weave=progress(f.t,.15,.78);
    sheath.rotation.y=(1-weave)*.31;
    sheath.scale.y=.67+weave*.42;
    layer(sheath,f,pulse(f.t,.17,.49,.82)*.93,weave*1.38);
    const ride = progress(f.t, .21, .81);
    path.getPoint(ride, needle.position);
    path.getPoint(Math.max(0, ride - .14), card.position);
    needle.scale.set(.49, .49, 2.9);
    needle.rotation.set(.4, ride * 4, ride * 2);
    gate.rotation.set(0, f.t * 1.09, -f.t * 1.5);
    gate.scale.setScalar(.62 + pulse(f.t, .28, .71, .98) * .46);
    card.rotation.set(.19 + ride, ride * 5.1, -.42);
    card.scale.setScalar(.72 + ride * .72);
    show(needle, f, pulse(f.t, .12, .48, .94));
    show(gate, f, progress(f.t, .18, .48));
    show(silk, f, pulse(f.t, .11, .45, .91) * .52);
    show(card, f, progress(f.t, .17, .41) * (1 - progress(f.t, .79, .95)));
  }, 'slash');
}


function trade1For2(stage: EffectStage, event: FullScreenVfxEvent) {
  const scale = group(stage);
  metal(scale, new T.CylinderGeometry(.13, .27, 2.55, 6));
  const balance = group(scale);
  const arm = metal(balance, bevelBlock(4.46, .18, .24));
  arm.position.y = .77;
  const dishes = [-1, 1].map(side => at(metal(balance, new T.CylinderGeometry(.64, .41, .15, 24)), side * 1.90, .55, 0));
  const tokens = cards(stage, 3);
  return shot(stage, event, .49, [1.10, -.78, -.075, 1.02, .89], f => {
    const take = progress(f.t, .43, .89);
    scale.world.position.set(0, -.71, -.77);
    scale.world.rotation.y = -.60 + f.t * 1.37;
    scale.world.scale.setScalar(f.fade * (.57 + .68 * progress(f.t, .04, .32)));
    balance.world.rotation.z = .29 - take * .68;
    dishes.forEach((dish, i) => { dish.material.emissiveIntensity = .24 + f.punch * (.4 + i * .24); });
    tokens.forEach((card, i) => {
      const side = i ? -1 : 1;
      card.position.set(side * lerp(1.82 + i * .43, -2.54 - i * .25, take),
        .63 + Math.sin(take * Math.PI) * (1.22 + i * .36), .16 + i * .42 + take * 1.93);
      card.rotation.set(take * .7, take * Math.PI * side, side * .25);
      show(card, f, progress(f.t, .11 + i * .055, .35 + i * .055));
    });
  });
}

function quickSnatch(stage: EffectStage, event: FullScreenVfxEvent) {
  const [card] = cards(stage, 1);
  const hook = at(ring(stage, .53, .095, 16), 0, 0, 0);
  const path = curve([-6.6, -1.17, -3.1], [-.38, -1.4, -.21], [2.45, 1.02, 1.82], [5.93, 2.23, 4.0]);
  const wake = arc(stage, 4.65, .37, 1.85, 4.2);

  const claw=add(stage.world,makePalm(effectMaterial('shield',ink(0x823070),ink(0xff9bd1))));
  claw.userData.vfxPriority=35;
  return shot(stage, event, .25, [2.4, .58, -.18, .98, -.67], f => {

    const pass=progress(f.t,.10,.68);
    path.getPoint(pass,claw.position);
    claw.rotation.set(-.56,.85-pass*1.79,-1.04+pass*.28);
    claw.scale.setScalar(.53+pass*.88);
    layer(claw,f,pulse(f.t,.09,.32,.72)*.81);
    const swipe = progress(f.t, .09, .61);
    path.getPoint(swipe, hook.position);
    path.getPoint(Math.max(.43, swipe - .067), card.position);
    hook.rotation.set(swipe * 1.8, -.5 + swipe * .74, f.seconds * 2.4);
    hook.scale.setScalar(.66 + swipe * .68);
    card.rotation.set(.24, -1.9 + 3.6 * swipe, -swipe * .63);
    card.scale.setScalar(1.32);
    wake.position.set(-.90 + swipe * 2.4, -.32 + swipe, -.65 + swipe * 2.3);
    wake.rotation.set(.17, -.48 + swipe, 1.44);
    show(wake, f, pulse(f.t, .11, .27, .69), swipe * 1.34);
    show(hook, f, pulse(f.t, .046, .28, .70));
    show(card, f, 1 - progress(f.t, .59, .79));
  }, 'slash');
}

function corpseClaws(stage: EffectStage, event: FullScreenVfxEvent) {
  const claws = [-1, 1].map(side => theftClaw(stage, 1.25 + side * .13));
  const loot = cards(stage, 2, ink(0x5d3472));
  const stone = metal(stage, new T.CylinderGeometry(1.44, 1.67, .31, 7), ink(0x3d3659));
  stone.position.y = -1.69;
  const fissure = at(sigil(stage), 0, -1.48, 0);
  fissure.rotation.x = -Math.PI / 2;
  return shot(stage, event, .45, [-.72, 1.27, .22, 1.18, -.78], f => {
    const lift = progress(f.t, .14, .48);
    const lootPhase = progress(f.t, .44, .86);
    stone.scale.setScalar((.79 + lift * .53) * f.fade);
    fissure.scale.setScalar(1.1 + lift);
    show(fissure, f, progress(f.t, .08, .37));
    claws.forEach((claw, i) => {
      const side = 2 * i - 1;
      claw.world.position.set(side * (2.18 - lift * 1.24 + lootPhase * 2.51), -2 + lift * 2.43 - lootPhase * .89, lootPhase * 2.86);
      claw.world.rotation.set(-.75 + lift, side * .76, side * (-.61 + .43 * lift));
      claw.gems.forEach(gem => show(gem, f, lift * (1 - lootPhase * .42)));
      loot[i].position.copy(claw.world.position);
      loot[i].position.y += .51;
      loot[i].rotation.set(.12, side * (lootPhase * 4 - .35), side * .21);
      show(loot[i], f, progress(f.t, .34, .55));
    });
  }, 'implosion');
}

function counterSnap(stage: EffectStage, event: FullScreenVfxEvent) {
  const trap = group(stage);
  const teeth = [-1, 1].map(side => {
    const jaw = group(trap);
    const arm = metal(jaw, new T.TorusGeometry(1.36, .09, 8, 32, Math.PI * .96));
    arm.rotation.z = side === 1 ? 0 : Math.PI;
    for (let i = 0; i < 7; i++) {
      const a = (i + .5) * Math.PI / 7 * .96 + arm.rotation.z;
      const tooth = at(metal(jaw, new T.ConeGeometry(.13, .36, 4), ink(0xe9bb53)), 1.35 * Math.cos(a), 1.35 * Math.sin(a), .04);
      tooth.rotation.z = a + Math.PI / 2;
    }
    return jaw;
  });
  const returned = cards(stage, 2);
  const latch = crystal(stage, .34);
  return shot(stage, event, .37, [.7, -.45, -.29, 1.55, .54], f => {
    const close = progress(f.t, .29, .39);
    const rebound = progress(f.t, .40, .82);
    trap.world.position.set(.38, .02, -.26 + close * 1.71);
    trap.world.rotation.set(.42 + f.t * .1, -.43 + close * .69, -.17);
    trap.world.scale.setScalar((1.10 + close * .48) * f.fade);
    teeth.forEach((jaw, i) => { jaw.world.rotation.x = (2 * i - 1) * (1 - close) * 1.37; });
    latch.position.copy(trap.world.position);
    latch.position.z += .3;
    latch.scale.setScalar(.3 + f.punch);
    show(latch, f, pulse(f.t, .25, .39, .58));
    returned.forEach((card, i) => {
      card.position.set((i ? 1 : -1) * rebound * 3.19, i ? .12 + rebound * 1.56 : -.15 - rebound * 1.14, .44 + rebound * 4);
      card.rotation.set(-.4 + rebound, rebound * TAU, (i - .5) * rebound);
      show(card, f, progress(f.t, .38 + .05 * i, .49 + .05 * i));
    });
  }, 'burst');
}

function bypassShield(stage: EffectStage, event: FullScreenVfxEvent) {
  const shield = mesh(stage, new T.SphereGeometry(1.55, 36, 22), 'shield', ink(0x8252ce));
  shield.material.blending = T.AdditiveBlending;
  shield.material.depthWrite = false;
  const seal = sigil(stage);
  const slips = cards(stage, 2);
  const paths = [
    curve([2.7, .61, -2.7], [4.5, 2.75, -.55], [-2.3, 3.24, 1.1], [-3.1, .11, 3.4]),
    curve([2.4, -.32, -3.0], [2.46, -3.28, -.65], [-2.8, -2.39, 1.9], [-3.62, -.92, 3.68]),
  ];
  const lanes = paths.map(path => trail(stage, path, .039));
  return shot(stage, event, .46, [-1.57, .52, -.12, 1.18, -1.16], f => {
    const turn = progress(f.t, .09, .29);
    shield.position.z = .46;
    shield.rotation.y = f.seconds;
    shield.scale.setScalar(.52 + turn * .66);
    seal.position.z = .16;
    seal.rotation.set(.24, -.41, -f.seconds);
    seal.scale.setScalar(.91 + turn * .55);
    show(shield, f, turn * .49);
    show(seal, f, turn * .50);
    slips.forEach((card, i) => {
      const pass = progress(f.t, .22 + i * .06, .80 + i * .055);
      paths[i].getPoint(pass, card.position);
      card.rotation.set(.16, pass * 4.6, (2 * i - 1) * pass * .87);
      card.scale.setScalar(1.13 + pass * .48);
      show(card, f, progress(f.t, .04, .26));
      show(lanes[i], f, pulse(f.t, .14 + i * .05, .51, .89) * .56);
    });
  }, 'slash');
}

function giftReveal(stage: EffectStage, event: FullScreenVfxEvent) {
  const box = group(stage);
  const ribbon = ink(0xf6b32b);
  const base = metal(box, bevelBlock(1.83, 1.11, 1.50), ink(0x9a2d7a));
  const lid = at(metal(box, bevelBlock(1.97, .23, 1.64), ink(0xd47a35)), 0, .62, 0);
  const bow = [-1, 1].map(side => {
    const loop = at(metal(box, new T.TorusGeometry(.31, .07, 7, 24), ribbon), side * .23, .83, .04);
    loop.scale.y = .68;
    loop.rotation.z = side * .58;
    return loop;
  });
  const prizes = cards(stage, 5);
  const star = at(lightPool(stage, 3.85), 0, .85, -.70);
  return shot(stage, event, .34, [1.07, 1.10, .09, 1.25, .84], f => {
    const open = progress(f.t, .28, .60);
    box.world.position.set(0, -.91, -.23 + f.punch * .51);
    box.world.rotation.set(.09, -.57 + f.t * .96, .07);
    box.world.scale.setScalar((.55 + progress(f.t, .02, .25) * .68) * f.fade);
    base.material.emissiveIntensity = .24 + f.punch * .55;
    lid.position.set(0, .62 + open * 1.76, -open * .92);
    lid.rotation.x = -open * 1.4;
    bow.forEach((loop, i) => loop.position.set((2 * i - 1) * .23, lid.position.y + .23, lid.position.z));
    prizes.forEach((card, i) => {
      const rise = progress(f.t, .34 + i * .034, .77 + i * .027);
      const lane = i - 2;
      card.position.set(lane * 1.35 * rise, -.27 + Math.sin(rise * 1.84) * (2.24 - Math.abs(lane) * .20), -.1 + rise * (2.42 + Math.abs(lane) * .32));
      card.rotation.set(-.71 + rise * .53, lane * .25 + rise * TAU, -lane * .21);
      show(card, f, rise * 1.42);
    });
    show(star, f, .30 * open + f.punch * .75);
  }, 'burst');
}

function crimsonClaws2(stage: EffectStage, event: FullScreenVfxEvent) {
  const pair = [-1, 1].map(side => {
    const claw = theftClaw(stage, 1.92);
    const slash = arc(stage, 3.47, .34, 1.6, side * 3.1);
    return { side, claw, slash, card: cards(stage, 1)[0] };
  });

  const shards=sparksAndFragments(stage,event.id+161,21,[0,.14,.91],[6.6,4.6,6.5]);
  const cuts=[-1,1].map(side=>sweptRibbon(stage,
    [[side*4.68,1.63,-.33],[side*2.17,1.10,.51],[side*.76,-.20,2.50],[side*2.26,-1.67,4.40]],.34,side*2.18));
  return shot(stage, event, .32, [1.72, -.89, -.32, 1.64, .64], f => {

    const rip=progress(f.t,.29,.90);
    cuts.forEach((scar,i)=>layer(scar,f,pulse(f.t,.16+i*.08,.35+i*.08,.86),progress(f.t,.16+i*.08,.61+i*.08)*1.38));
    shards(f,rip,.8);
    pair.forEach(({ side, claw, slash, card }, i) => {
      const grab = progress(f.t, .07 + i * .084, .32 + i * .084);
      const rip = progress(f.t, .34 + i * .10, .76 + i * .10);
      claw.world.position.set(side * (4.60 - 3.56 * grab + rip * .57), .64 * side - grab * .65 + rip * 1.52 * side, -1.5 + grab * 2.15 + rip * 3.6);
      claw.world.rotation.set(-.84 + grab, side * .68, side * (.82 - grab * 1.14 + rip));
      claw.gems.forEach(gem => show(gem, f, pulse(f.t, .04 + i * .08, .39 + i * .08, .90)));
      slash.rotation.set(side * .34, side * .70, .7 * side + grab);
      slash.position.copy(claw.world.position).multiplyScalar(.69);
      show(slash, f, pulse(f.t, .19 + .08 * i, .39 + .08 * i, .76 + .08 * i), grab * 1.3);
      card.position.copy(claw.world.position);
      card.position.z += .36;
      card.rotation.set(-.2, rip * 2.6, -side * rip * .55);
      show(card, f, progress(f.t, .31 + i * .081, .45 + i * .081));
    });
  }, 'slash');
}

function dawnTribute(stage: EffectStage, event: FullScreenVfxEvent) {
  const dais = at(metal(stage, new T.CylinderGeometry(1.19, 1.43, .46, 10), ink(0xad7129)), 0, -1.38, 0);
  const sun = at(orb(stage, .93, ink(0xff961b)), 0, .34, -.59);
  const crest = at(sigil(stage), 0, .37, -1.10);
  const tributes = cards(stage, 7);
  return shot(stage, event, .46, [.45, 1.28, -.13, 1.22, 1.13], f => {
    const rite = progress(f.t, .05, .37);
    dais.rotation.y = f.seconds * .64;
    dais.scale.setScalar(f.fade * (.64 + rite * .72));
    sun.scale.setScalar(.47 + rite * 1.03 + f.punch * .15);
    sun.rotation.y = f.seconds * 1.28;
    crest.scale.setScalar(.68 + rite * 1.51);
    crest.rotation.set(.17, .43 * Math.cos(f.t * 2), -.55 * f.seconds);
    show(sun, f, rite * .83);
    show(crest, f, rite);
    tributes.forEach((card, i) => {
      const move = progress(f.t, .13 + i * .026, .61 + i * .035);
      const a = i * TAU / tributes.length + move * 1.49;
      const radius = 4.96 * (1 - move) + .19;
      card.position.set(Math.cos(a) * radius, .6 + Math.sin(a) * radius * .68 + move * .21,
        -3.2 + 4.2 * move + Math.sin(a + 1.1) * radius * .52);
      card.rotation.set(move * .81, a + move * 2.1, a * .52);
      show(card, f, progress(f.t, .07, .22) * (1 - progress(move, .78, 1)));
    });
  }, 'implosion');
}

function moonDistribute(stage: EffectStage, event: FullScreenVfxEvent) {
  const moon = at(orb(stage, .98, ink(0x8983ed)), -.38, 1.30, -.77);
  const pendulum = at(ring(stage, 1.59, .064, 56), -.38, 1.30, -.93);
  const paths = [-1, 0, 1].map(i => curve([-.38, 1.27, -.60], [i * 1.06, 1.1, .14],
    [i * 2.5, -1.48, 1.6], [i * 3.93, -.92 + Math.abs(i), 2.97 + i * .54]));
  const ribbons = paths.map(path => trail(stage, path));
  const tokens = cards(stage, 3);

  const crescent = sweptRibbon(stage,[[-2.14,.97,-.85],[-1.42,2.17,-.72],[.26,2.32,-.48],[1.29,1.48,.19]],.41,1.20);
  const turning = heroSurface(stage,carvedLens(.62,9,.14),'shield',ink(0x535ca2),ink(0xd0d0fd));
  return shot(stage, event, .44, [-1.24, -.99, .14, .80, .72], f => {

    const shimmer=progress(f.t,.14,.73);
    crescent.rotation.set(.21,-.60+shimmer*.91,-.21+shimmer*.55);
    layer(crescent,f,pulse(f.t,.13,.46,.95)*1.09,shimmer*1.36);
    turning.position.set(-.38,1.18,-.27);
    turning.rotation.y=shimmer*Math.PI;
    layer(turning,f,pulse(f.t,.19,.50,.87)*.63);
    const phase = progress(f.t, .05, .36);
    moon.rotation.y = -f.seconds * .59;
    moon.scale.setScalar(.40 + phase * .82);
    pendulum.rotation.set(.64, -.63 + phase * .81, -.41 + f.t);
    pendulum.scale.setScalar(.77 + phase * .30);
    show(moon, f, .62 * phase);
    show(pendulum, f, .76 * phase);
    tokens.forEach((card, i) => {
      const u = progress(f.t, .33 + i * .078, .72 + i * .063);
      paths[i].getPoint(u, card.position);
      card.rotation.set(-.48 + u, (i - 1) * .43 + u * 4.1, (1 - i) * .40);
      card.scale.setScalar(.58 + u * .79);
      show(card, f, progress(f.t, .32 + i * .062, .46 + i * .062));
      show(ribbons[i], f, pulse(f.t, .22 + i * .062, .47 + i * .062, .93) * .65);
    });
  });
}

function waterMoonAllSteal(stage: EffectStage, event: FullScreenVfxEvent) {
  const pool = at(lightPool(stage, 5.8, ink(0x3356a8)), 0, -1.43, .07);
  pool.rotation.x = -Math.PI / 2;
  const ripples = Array.from({ length: 4 }, () => ring(stage, 1, .036));
  const moon = at(orb(stage, .83, ink(0x7e87ff)), 0, -.99, -.10);
  moon.scale.y = .51;
  const pulled = cards(stage, 8);
  return shot(stage, event, .52, [-.39, 1.45, -.10, 1.24, -.98], f => {
    const surface = progress(f.t, .07, .36);
    show(pool, f, .63 * surface);
    moon.position.y = -1.03 + surface * .15 + f.punch * .26;
    moon.rotation.y = f.seconds * .78;
    show(moon, f, surface * .77);
    ripples.forEach((wave, i) => {
      const u = progress(f.t, .12 + i * .081, .79 + i * .027);
      wave.position.set(0, -1.40 + i * .03, 0);
      wave.rotation.x = -Math.PI / 2;
      wave.scale.setScalar(.29 + u * (5.1 + i * .72));
      show(wave, f, surface * (1 - u) * .74);
    });
    pulled.forEach((card, i) => {
      const u = progress(f.t, .20 + i * .035, .77 + i * .022);
      const a = i / pulled.length * TAU - u * 2.0;
      const radius = 4.7 * (1 - u) + .23;
      card.position.set(Math.cos(a) * radius, -1.40 + u * 3.90 + Math.sin(a) * .23, Math.sin(a) * radius + u * .91);
      card.rotation.set(-Math.PI / 2 + u * 2.44, a, u * 1.25);
      show(card, f, progress(f.t, .20 + i * .035, .37 + i * .035) * (1 - progress(u, .77, 1)));
    });
  }, 'implosion');
}

function bottomLift(stage: EffectStage, event: FullScreenVfxEvent) {
  const stack = deck(stage, 6);
  const [baseCard] = cards(stage, 1);
  const rail = curve([0, -1.25, -.66], [-3.55, -1.75, .09], [-2.33, 1.53, 2.6], [1.38, .58, 3.82]);
  const trace = trail(stage, rail, .059);
  const liftBase = at(metal(stage, new T.CylinderGeometry(.71, .93, .19, 6)), 0, -1.43, -.66);

  const tidal = sweptRibbon(stage,[[-2.93,-1.59,-1.46],[-3.01,-.83,.32],[-1.27,1.42,1.84],[2.31,.66,3.51]],.59,2.41);
  const intake = heroSurface(stage,createPolarRingGeometry(.49,1.0,52,7,.16),'seam',ink(0x1477ac),stage.secondary);
  intake.position.set(0,-1.26,-.65);
  return shot(stage, event, .35, [1.69, -.58, .15, 1.20, .42], f => {

    const pull=progress(f.t,.22,.80);
    intake.scale.setScalar(.55+pull*1.82);
    layer(intake,f,pulse(f.t,.09,.42,.93)*.8);
    layer(tidal,f,pulse(f.t,.25,.51,.90)*.94,pull*1.4);
    const u = progress(f.t, .27, .82);
    stack.world.position.set(0, -.93 + .57 * progress(f.t, .04, .31), -.68);
    stack.world.rotation.y = -.27 + f.t;
    stack.world.scale.setScalar(1.24);
    displayDeck(stack, f, progress(f.t, .03, .19));
    rail.getPoint(u, baseCard.position);
    baseCard.rotation.set(-1.57 + u * 1.43, u * TAU, -u * .56);
    baseCard.scale.setScalar(1.24 + u * .58);
    liftBase.scale.setScalar(f.fade * (1 + f.punch * .39));
    show(baseCard, f, progress(f.t, .13, .29));
    show(trace, f, pulse(f.t, .26, .51, .89) * .65);
  }, 'slash');
}

function figureEight(stage: EffectStage, event: FullScreenVfxEvent) {
  const stack = deck(stage, 4);
  const swapped = cards(stage, 2);
  const path = (a: number, out: T.Vector3) => out.set(3.25 * Math.sin(a), 1.6 * Math.sin(2 * a), .75 + 1.61 * Math.cos(a));
  const guide = trail(stage, new T.CatmullRomCurve3(Array.from({ length: 40 }, (_, i) => path(i * TAU / 40, v(0, 0, 0))), true), .047);
  const pivots = [-1, 1].map(side => at(ring(stage, .85, .041, 8), side * 2.43, 0, .60));
  return shot(stage, event, .48, [-.49, .94, .24, .85, -.98], f => {
    const rotate = progress(f.t, .08, .85);
    stack.world.position.set(0, -1.21, -.84);
    stack.world.rotation.set(.11, -.36 + f.t, .08);
    displayDeck(stack, f, .56);
    swapped.forEach((card, i) => {
      const a = i * Math.PI + rotate * TAU;
      path(a, card.position);
      card.rotation.set(.20 + .36 * Math.cos(a), a + rotate * .8, -.45 * Math.cos(2 * a));
      card.scale.setScalar(1.30);
      show(card, f, progress(f.t, .02, .23));
    });
    pivots.forEach((pivot, i) => {
      pivot.rotation.set(.25, (2 * i - 1) * .57, f.t * 1.82);
      show(pivot, f, pulse(f.t, .13, .51, .95));
    });
    show(guide, f, pulse(f.t, .08, .48, .91) * .83);
  });
}

function petalBury(stage: EffectStage, event: FullScreenVfxEvent) {
  const stack = deck(stage, 8);
  const [buried] = cards(stage, 1, ink(0xb64a8c));
  const petals = Array.from({ length: 12 }, (_, i) => {
    const petal = crystal(stage, .23, ink(i % 3 === 0 ? 0xe85989 : 0xfb9cca));
    petal.scale.set(.71, 1.42, .30);
    return petal;
  });
  const well = at(sigil(stage), 0, -1.31, -.4);
  well.rotation.x = -Math.PI / 2;
  return shot(stage, event, .53, [-.91, 1.24, -.16, .99, .82], f => {
    const sink = progress(f.t, .33, .70);
    const close = progress(f.t, .55, .80);
    stack.world.position.set(0, -1.01, -.4);
    stack.world.scale.setScalar(1.46);
    stack.world.rotation.y = f.t * .97 - .53;
    stack.layers.forEach((card, i) => {
      card.position.y = .081 * i + (i >= 4 ? .49 * (progress(f.t, .10, .36) - close) : 0);
      show(card, f, progress(f.t, .02, .22));
    });
    buried.position.set(-.63 * Math.sin(sink * Math.PI), 2.85 - sink * 3.36, -.22 + Math.sin(sink * Math.PI) * .94);
    buried.rotation.set(-.18 - 1.39 * sink, sink * 5.6, .26 * (1 - sink));
    show(buried, f, progress(f.t, .11, .29) * (1 - progress(sink, .91, 1)));
    well.scale.setScalar(1.29 + sink * .9);
    show(well, f, .72);
    petals.forEach((petal, i) => {
      const a = i / petals.length * TAU + f.t * 3.4;
      const r = 3.24 - sink * 1.64 + (i % 3) * .26;
      petal.position.set(Math.cos(a) * r, 1.91 - sink * 3.8 + .64 * Math.sin(a * 2), Math.sin(a) * r);
      petal.rotation.set(a, f.seconds * 2.18, a * .7);
      show(petal, f, pulse(f.t, .06 + i * .012, .39 + i * .014, .93));
    });
  });
}

function digLift2(stage: EffectStage, event: FullScreenVfxEvent) {
  const stack = deck(stage, 4);
  const [top, second] = cards(stage, 2);
  const fork = group(stage);
  const tint = ink(0x78acc6);
  metal(fork, bevelBlock(.95, .11, .19), tint);
  for (const x of [-.36, 0, .36]) at(metal(fork, bevelBlock(.097, .11, .63), tint), x, 0, .32);
  const lens = at(ring(stage, 1.03, .055, 64), 0, -.48, .02);
  return shot(stage, event, .49, [.51, -.73, -.20, 1.39, 1.21], f => {
    const peel = progress(f.t, .09, .44);
    const lift = progress(f.t, .41, .86);
    stack.world.scale.setScalar(1.36);
    stack.world.position.set(0, -.95, -.53);
    displayDeck(stack, f, .93);
    top.position.set(-peel * 2.85, -.45 + peel * .58, -.53 - peel * .25);
    top.rotation.set(-1.57 + peel * 1.17, -.29 * peel, peel * .38);
    second.position.set(.36 + lift * 1.73, -.52 + lift * 2.03, -.48 + lift * 2.85);
    second.rotation.set(-1.57 + lift * 1.36, .23 + lift * 4.8, -.11 - lift * .42);
    const opacity = progress(f.t, .05, .24);
    show(top, f, opacity);
    show(second, f, opacity);
    fork.world.position.copy(second.position);
    fork.world.position.y -= .21;
    fork.world.rotation.set(.17, -.29 + lift * 1.23, lift * .4);
    fork.world.scale.setScalar(pulse(f.t, .20, .49, .91) * f.fade * (1 + lift));
    lens.rotation.set(1.47 - lift, lift * .37, .25);
    lens.scale.setScalar(1.0 + lift * 1.82);
    show(lens, f, pulse(f.t, .19, .51, .91));
  });
}

function drawStream5(stage: EffectStage, event: FullScreenVfxEvent) {
  const drawn = cards(stage, 5);
  const mouth = at(ring(stage, 1.28, .105, 9), -3.91, .45, -2.1);
  const paths = drawn.map((_, i) => curve([-3.9, .45, -2.3], [-2.36, 2.6 - i * .31, -1.48],
    [.18 + i * .17, -1.42, 1.72], [(i - 2) * 1.31, -.63 + Math.abs(i - 2) * .25, 2.4 - Math.abs(i - 2) * .26]));
  const channels = paths.map(path => trail(stage, path, .036));

  const flared = heroSurface(stage,sculptProfile([[.38,-.28],[.61,-.23],[.82,-.08],[1.12,.22],[1.04,.39],[.69,.29],[.52,.12]],12).rotateX(Math.PI/2),'shield',ink(0x395475),ink(0x8de986));
  flared.position.copy(mouth.position);
  return shot(stage, event, .40, [1.53, .42, -.15, .88, -.78], f => {

    flared.rotation.set(.31,.60-f.t, f.seconds*.54);
    flared.scale.setScalar(.74+f.telegraph*.53+f.payload*.12);
    layer(flared,f,pulse(f.t,.02,.40,.86)*.91);
    mouth.rotation.set(f.t * .68, .72 - f.t, f.seconds * 1.37);
    mouth.scale.setScalar(.65 + progress(f.t, .04, .40) * .76);
    show(mouth, f, pulse(f.t, .02, .40, .91));
    drawn.forEach((card, i) => {
      const start = .10 + i * .071;
      const u = progress(f.t, start, start + .41);
      paths[i].getPoint(u, card.position);
      card.rotation.set(-.39 + u * .32, (1 - u) * 4.7 + (i - 2) * .16, (2 - i) * .16);
      card.scale.setScalar(.59 + 1.02 * u);
      show(card, f, progress(f.t, start, start + .11));
      show(channels[i], f, pulse(f.t, start, start + .22, start + .46) * .7);
    });
  });
}

function draw3Put1(stage: EffectStage, event: FullScreenVfxEvent) {
  const stack = deck(stage, 6);
  const hand = cards(stage, 3);
  const service = at(sigil(stage), .46, -1.17, -.96);
  service.rotation.x = -Math.PI / 2;
  const back = curve([2.11, 1.20, 1.41], [4.1, -.44, 1.9], [2.15, -2.31, -1.0], [.43, -1.15, -.96]);
  const returnTrail = trail(stage, back, .055);
  return shot(stage, event, .58, [1.09, -.73, .21, .91, .88], f => {
    stack.world.position.set(.45, -.99, -.96);
    stack.world.scale.setScalar(1.46);
    stack.world.rotation.y = -.20 + f.t * 1.1;
    displayDeck(stack, f, .85);
    hand.forEach((card, i) => {
      const get = progress(f.t, .06 + i * .072, .36 + i * .073);
      const lane = i - 1;
      const tuck = progress(f.t, .56, .90);
      if (i === 2 && f.t > .56) {
        back.getPoint(tuck, card.position);
        card.rotation.set(-tuck * 1.57, 3.92 + tuck * TAU, -.26 + tuck * .47);
      } else {
        card.position.set(.45 + get * (lane * 1.66), -.78 + get * (1.36 + i * .31), -.95 + get * 2.36);
        card.rotation.set(-1.57 * (1 - get), lane * .42 + get * 3.5, -lane * .26);
      }
      card.scale.setScalar(1.03 + .19 * get);
      show(card, f, get * (i === 2 ? 1 - progress(tuck, .89, 1) : 1));
    });
    service.scale.setScalar(1.10 + f.punch * .61);
    show(service, f, pulse(f.t, .27, .63, .98));
    show(returnTrail, f, pulse(f.t, .53, .69, .95));
  });
}

function crimsonRush(stage: EffectStage, event: FullScreenVfxEvent) {
  const advance = cards(stage, 4, ink(0x9f193c));
  const rail = [-1, 1].map(side => arc(stage, 4.1, .48, 1.86, side * 5.14));
  const gate = at(ring(stage, 1.63, .097, 4), 0, -.23, -2.9);

  const chevrons=[-1,1].map(side=>sweptRibbon(stage,
    [[side*.21,.19,-4.8],[side*1.02,.48,-2.2],[side*2.4,-.35,.94],[side*4.11,-1.39,4.11]],.45,side*1.89));
  return shot(stage, event, .33, [1.38, -.71, -.26, 1.46, -.83], f => {

    const charge=progress(f.t,.08,.61);
    chevrons.forEach((ribbon,i)=>layer(ribbon,f,pulse(f.t,.065+i*.055,.39,.83)*1.18,charge*1.39));
    advance.forEach((card, i) => {
      const rush = progress(f.t, .11 + i * .058, .56 + i * .085);
      const lane = i - 1.5;
      card.position.set(lane * (1.83 + rush * .51), -1.1 + rush * 2.57 - lane ** 2 * .13, -4.8 + rush * 8.0);
      card.rotation.set(-.47 + rush * .76, lane * .53 + rush * 5.66, -lane * .36);
      card.scale.setScalar(.50 + rush * 1.15);
      show(card, f, pulse(f.t, .09 + i * .064, .48 + i * .069, .92 + i * .01));
    });
    rail.forEach((streak, i) => {
      streak.rotation.set(.28 * (2 * i - 1), -.59, (2 * i - 1) * 1.28 + f.t * .78);
      streak.position.z = -1.4 + f.t * 4.5;
      show(streak, f, pulse(f.t, .09, .37, .84), progress(f.t, .06, .59) * 1.3);
    });
    gate.rotation.set(.39, f.t * .64, .55 + f.seconds);
    gate.scale.setScalar(.66 + f.t * 1.65);
    show(gate, f, pulse(f.t, .04, .33, .73));
  }, 'slash');
}

function overdriveDraw(stage: EffectStage, event: FullScreenVfxEvent) {
  const engine = group(stage);
  const rotor = metal(engine, new T.CylinderGeometry(.53, .75, .42, 8), ink(0x3268c8));
  rotor.rotation.x = Math.PI / 2;
  const blades = Array.from({ length: 7 }, (_, i) => {
    const a = i * TAU / 7;
    const blade = at(crystal(engine, .44), Math.sin(a) * 1.49, Math.cos(a) * 1.49, .03);
    blade.scale.set(.63, 2.05, .70);
    blade.rotation.z = -.53 - a;
    return blade;
  });
  const supply = cards(stage, 5);
  const current = boltBetween(stage, [-4.7, .8, -3.2], [4.53, .7, 1.55], event.id, .048);
  return shot(stage, event, .37, [-.64, .56, .32, 1.69, -1.39], f => {
    const boost = progress(f.t, .10, .42);
    engine.world.position.set(-.29, -.09, -1.87 + boost * .79);
    engine.world.rotation.set(.26, -.5 + f.t * .7, f.seconds * (1.4 + boost * 7.5));
    engine.world.scale.setScalar((.65 + boost * .37) * f.fade);
    blades.forEach(blade => show(blade, f, boost * .78));
    supply.forEach((card, i) => {
      const start = .22 + i * .062;
      const boost = progress(f.t, start, start + .36);
      const a = i * TAU / 5 + boost * 2.3;
      const radius = boost * (2.26 + i * .31);
      card.position.set(Math.cos(a) * radius, .14 + Math.sin(a) * radius * .74, -2.1 + boost * 4.3);
      card.rotation.set(-.29, boost * 8.7 + i * .43, a - Math.PI / 2);
      card.scale.setScalar(.61 + boost * .73);
      show(card, f, progress(f.t, start, start + .11));
    });
    show(current, f, pulse(f.t, .13, .40, .76));
  }, 'burst');
}

function boltBetween(stage: EffectStage, a: XYZ, b: XYZ, seed: number, radius: number) {
  return add(stage.world, makeLightning(v(...a), v(...b), effectMaterial('lightning', stage.primary, stage.secondary), seed, radius));
}

function scan3(stage: EffectStage, event: FullScreenVfxEvent) {
  const read = cards(stage, 3);
  const iris = at(ring(stage, 1.21, .071, 6), 0, .38, -.61);
  const apertures = [-1, 0, 1].map(lane => ray(stage, [lane * 1.04, 2.7, -.42], [lane * 1.73, -1.7, 1.7], .045));

  const optics=heroSurface(stage,carvedLens(1.09,3,.25),'shield',ink(0x6c72cb),ink(0x8ff3ff));
  optics.material.blending=T.AdditiveBlending;
  optics.material.depthWrite=false;
  const sheet = sweptRibbon(stage,[[-4.4,.88,-.72],[-2.1,.72,.15],[2.2,.24,1.43],[4.4,.72,2.29]],.39,.91);
  return shot(stage, event, .43, [1.04, -.32, .075, 1.03, .56], f => {

    const focus=progress(f.t,.09,.59);
    optics.position.set(-2.73+focus*5.45,.49,.52+focus*1.16);
    optics.rotation.set(.48-focus*.61,-.34+focus*.7,focus*2.1);
    optics.scale.setScalar(.71+focus*.4);
    sheet.position.y=.32-focus*.84;
    layer(sheet,f,pulse(f.t,.14,.45,.88),focus*1.38);
    layer(optics,f,pulse(f.t,.07,.41,.83)*.62);
    iris.rotation.set(.32, -.52 + f.t * .74, f.t * 2.13);
    iris.scale.setScalar(.55 + progress(f.t, .03, .39) * .74);
    show(iris, f, pulse(f.t, .015, .36, .94));
    read.forEach((card, i) => {
      const mark = .19 + i * .14;
      const scan = progress(f.t, mark, mark + .23);
      fan(card, i, 3, 1.66, -.24, 1.52);
      card.rotation.y += (1 - scan) * 2.55;
      card.scale.setScalar(1.36 + .22 * pulse(f.t, mark, mark + .12, mark + .34));
      show(card, f, progress(f.t, .04, .20));
      apertures[i](f, Math.max(0, scan - .33), scan, pulse(f.t, mark, mark + .10, mark + .30));
    });
  });
}

function swap3(stage: EffectStage, event: FullScreenVfxEvent) {
  const pieces = cards(stage, 3);
  const hubs = [0, 1, 2].map(i => at(crystal(stage, .31), 2.28 * Math.cos(i * TAU / 3), 1.45 * Math.sin(i * TAU / 3), -.21));
  const triangle = at(ring(stage, 2.24, .044, 3), 0, .11, -.30);

  const forks = [0,1,2].map(i=>{
    const a=i*TAU/3;
    const x=Math.cos(a)*2.45,y=Math.sin(a)*1.71;
    return sweptRibbon(stage,[[x,y,-1],[x*.95+.45,y*.33,1.2],[-y*.80,x*.44,2.4],[-x*.8,-y*.66,1.77]],.24,.9+i*.85);
  });
  return shot(stage, event, .42, [-.86, .62, -.21, .72, 1.24], f => {

    forks.forEach((fork,i)=>{
      const weave=progress(f.t,.12+i*.075,.63+i*.06);
      fork.rotation.z=weave*.98;
      layer(fork,f,pulse(f.t,.15+i*.055,.43+i*.06,.91),weave*1.38);
    });
    const turn = progress(f.t, .20, .72);
    triangle.rotation.set(.16, -.52 + turn * .72, .32 + turn * 2.1);
    show(triangle, f, .78 * pulse(f.t, .02, .35, .93));
    pieces.forEach((card, i) => {
      const a = (i + turn) * TAU / 3 + .12;
      card.position.set(2.5 * Math.cos(a), 1.53 * Math.sin(a), .30 + .81 * Math.sin(a + .8) + turn * 1.19);
      card.rotation.set(.28 * Math.cos(a), turn * (Math.PI * 2 - i * .38), -Math.sin(a) * .53);
      card.scale.setScalar(1.46);
      show(card, f, progress(f.t, .05 + .03 * i, .26 + .03 * i));
      hubs[i].rotation.set(f.t * 3, f.t * 3.4, i);
      show(hubs[i], f, pulse(f.t, .13, .52, .86));
    });
  });
}

function scan5(stage: EffectStage, event: FullScreenVfxEvent) {
  const future = cards(stage, 5);
  const prism = at(mesh(stage, new T.IcosahedronGeometry(.84, 0), 'shield'), 0, 1.42, -.55);
  const spokes = future.map((_, i) => ray(stage, [0, 1.42, -.55], [(i - 2) * 1.47, -.44, 1.68], .039));

  const gate=heroSurface(stage,carvedLens(1.23,5,.36),'shield',ink(0x6150ba),ink(0xffe699));
  gate.material.blending=T.AdditiveBlending;
  gate.material.depthWrite=false;
  const fronds=future.map((_,i)=>{
    const x=(i-2)*1.51;
    return sweptRibbon(stage,[[0,1.48,-.57],[x*.35,1.13,-.29],[x*.85,-.18,.73],[x,-.62,1.71]],.11+i*.012,x*.43);
  });
  return shot(stage, event, .50, [.55, .83, -.08, 1.13, -.65], f => {

    gate.position.set(0,1.45,-.33);
    gate.rotation.set(.22,-.33+f.t*.64, f.seconds*.79);
    gate.scale.setScalar(.46+progress(f.t,.04,.38)*.65);
    layer(gate,f,pulse(f.t,.04,.43,.91)*.60);
    fronds.forEach((ribbon,i)=>{
      const start=.13+i*.078;
      layer(ribbon,f,pulse(f.t,start,start+.18,.90)*.88,progress(f.t,start,start+.37)*1.42);
    });
    prism.rotation.set(f.seconds * .67, f.seconds * 1.92, .32);
    prism.scale.setScalar(.48 + .59 * progress(f.t, .03, .32));
    show(prism, f, .86);
    future.forEach((card, i) => {
      const reveal = progress(f.t, .13 + i * .082, .38 + i * .082);
      fan(card, i, 5, 1.47, -.65, 1.73);
      card.position.z -= (1 - reveal) * 3.3;
      card.rotation.y += (1 - reveal) * Math.PI;
      card.scale.setScalar(1.38);
      show(card, f, .55 + reveal * .45);
      spokes[i](f, .04, reveal, pulse(f.t, .12 + i * .082, .31 + i * .082, .75 + i * .041) * .8);
    });
  });
}

function swap5(stage: EffectStage, event: FullScreenVfxEvent) {
  const reordered = cards(stage, 5);
  const rails = [ring(stage, 2.48, .049, 5), ring(stage, 2.03, .05, 5)];
  const path = new T.CatmullRomCurve3([v(-2.2, -.61, -.6), v(-.66, 1.58, .42), v(2.5, 1.0, -.48),
    v(2.9, -.95, 1.37), v(-1.43, -.98, 2.98)], true);
  const braid = trail(stage, path, .044);

  const loom = heroSurface(stage,mergeVfxPieces(Array.from({length:5},(_,i)=>{
    const a=i*TAU/5;
    return foldedSpire(.81,.21,i).rotateZ(a-.37).translate(Math.cos(a)*1.97,Math.sin(a)*1.97,-.58);
  })),'shield',ink(0x7268b4),ink(0xe7bafa));
  return shot(stage, event, .42, [-1.44, -.56, .28, .81, -1.18], f => {

    const rhythm=progress(f.t,.13,.78);
    loom.rotation.set(.37+rhythm*.21,-.51+rhythm*1.24,rhythm*2.26);
    loom.scale.setScalar(.83+rhythm*.39);
    layer(loom,f,pulse(f.t,.09,.46,.92)*.66);
    const shift = progress(f.t, .18, .77);
    rails.forEach((rail, i) => {
      rail.rotation.set((2 * i - 1) * (.40 + f.t * .45), .21 + f.t * .64, (2 * i - 1) * shift * 2.5);
      rail.position.z = i * .51;
      show(rail, f, pulse(f.t, .03, .39, .92) * .77);
    });
    reordered.forEach((card, i) => {
      const lane = (i / 5 + shift * .4) % 1;
      path.getPoint(lane, card.position);
      card.rotation.set(.18 * Math.cos(lane * TAU), (i % 2 ? -1 : 1) * shift * TAU, Math.sin(lane * TAU) * .47);
      card.scale.setScalar(1.35);
      show(card, f, progress(f.t, .061 + i * .025, .28 + i * .027));
    });
    show(braid, f, .73 * pulse(f.t, .17, .45, .88));
  });
}

function shareBridge(stage: EffectStage, event: FullScreenVfxEvent) {
  const ends = [-1, 1].map(side => at(ring(stage, .91, .073, 8), side * 3.3, -.18 + side * .28, side * 1.5));
  const path = curve([-3.3, -.46, -1.50], [-1.6, 3.3, -.77], [1.78, 1.44, 1.22], [3.3, .1, 1.5]);
  const arch = trail(stage, path, .068);
  const parcels = cards(stage, 3);

  const arches=[-1,1].map(side=>sweptRibbon(stage,
    [[-3.39,-.50+side*.28,-1.46],[-1.46,1.19+side*.52,-.43],[1.33,1.43+side*.51,.61],[3.42,.13+side*.23,1.51]],.18,side*1.55));
  return shot(stage, event, .46, [2.04, .70, -.17, .71, .83], f => {

    arches.forEach((ribbon,i)=>{
      const inkPhase=progress(f.t,.12+i*.11,.68+i*.08);
      layer(ribbon,f,pulse(f.t,.10+i*.06,.45+i*.06,.95),inkPhase*1.4);
    });
    ends.forEach((gate, i) => {
      gate.rotation.set(.24, (i - .5) * .96, f.seconds * (i ? 1.1 : -1.35));
      show(gate, f, progress(f.t, .04, .27) * .91);
    });
    parcels.forEach((card, i) => {
      const start = .11 + i * .122;
      const u = progress(f.t, start, start + .47);
      path.getPoint(u, card.position);
      card.rotation.set(-.19, u * (Math.PI * 2) + i * .46, .24 - u * .56);
      card.scale.setScalar(.68 + u * .53);
      show(card, f, pulse(f.t, start, start + .17, start + .49));
    });
    show(arch, f, pulse(f.t, .08, .48, .96) * .94);
  }, 'slash');
}

function xrayDeck(stage: EffectStage, event: FullScreenVfxEvent) {
  const stack = deck(stage, 7);
  const bomb = at(metal(stage, new T.SphereGeometry(.46, 24, 16), ink(0x2e233e)), .13, -.07, .54);
  const cap = at(metal(stage, new T.CylinderGeometry(.11, .15, .16, 12), ink(0xd47f3c)), .13, .45, .54);
  const seed = at(orb(stage, .105, ink(0xff512e)), .18, .55, .54);
  const scanner = at(ring(stage, 1.09, .052, 48), 0, -.55, .37);
  return shot(stage, event, .44, [.63, -.91, .13, 1.56, 1.11], f => {
    const split = progress(f.t, .12, .47);
    const settle = progress(f.t, .67, .94);
    stack.world.position.set(0, -.88, .13);
    stack.world.rotation.y = -.51 + f.t * 1.12;
    stack.world.scale.setScalar(1.48);
    stack.layers.forEach((card, i) => {
      card.position.y = i * (.081 + .17 * split);
      card.position.x = (i > 2 ? 1 : -1) * .14 * i * split;
      show(card, f, .92 - split * .60);
    });
    const seen = split * (1 - settle);
    bomb.scale.setScalar(f.fade * seen * 1.44);
    cap.scale.copy(bomb.scale);
    seed.scale.setScalar(.51 + f.punch);
    show(seed, f, seen);
    scanner.position.y = -.71 + progress(f.t, .07, .51) * 2.0;
    scanner.rotation.set(-1.28, .17 + f.t * .61, 0);
    scanner.scale.setScalar(1.46 + f.punch * .35);
    show(scanner, f, pulse(f.t, .06, .33, .82));
  });
}

function inspectTarget(stage: EffectStage, event: FullScreenVfxEvent) {
  const hand = cards(stage, 5, ink(0x51267f));
  const optics = group(stage);
  const frame = ring(optics, .78, .12, 56);
  const glass = orb(optics, .68, ink(0x555be5));
  glass.scale.z = .22;
  const handle = at(metal(optics, new T.CylinderGeometry(.092, .127, 1.02, 10)), .78, -.77, .05);
  handle.rotation.z = .74;
  return shot(stage, event, .47, [-1.72, .23, -.15, 1.13, -.61], f => {
    const read = progress(f.t, .17, .78);
    optics.world.position.set(-3.58 + read * 7.31, .29 + Math.sin(read * Math.PI) * .65, 1.09);
    optics.world.rotation.set(-.15 + .33 * read, -.43 + read * .77, .15 - read * .42);
    optics.world.scale.setScalar(.84 + .48 * pulse(f.t, .18, .47, .80));
    handle.scale.setScalar(f.fade);
    show(frame, f, .95);
    show(glass, f, .35 + f.punch * .36);
    hand.forEach((card, i) => {
      fan(card, i, 5, 1.17, -.33, -.40);
      const seen = progress(read, i * .16, .20 + i * .16);
      card.rotation.y += (1 - seen) * 2.15;
      card.scale.setScalar(1.36 + .14 * seen);
      show(card, f, .52 + seen * .42);
    });
  });
}

function burnFuture5(stage: EffectStage, event: FullScreenVfxEvent) {
  const hand = cards(stage, 5, ink(0x7b204d));
  const embers = [0, 1].map(() => orb(stage, .43, ink(0xff6424)));
  const braid = arc(stage, 4.6, .43, 2.11, 4.11);
  const furnace = at(sigil(stage), 0, -1.72, .1);
  furnace.rotation.x = -Math.PI / 2;
  return shot(stage, event, .48, [.50, -.81, .23, 1.39, -.99], f => {
    hand.forEach((card, i) => {
      const open = progress(f.t, .035 + i * .045, .31 + i * .045);
      const burns = i === 0 || i === 4;
      const burn = burns ? progress(f.t, .48 + .013 * i, .83 + .012 * i) : 0;
      fan(card, i, 5, 1.44, -.43, 1.16);
      card.position.y += burn * 1.62;
      card.position.z += open * .45 + burn * .56;
      card.rotation.y += (1 - open) * 2.6 + burn * 2.1;
      card.scale.setScalar(1.28);
      show(card, f, open, -.15 + burn * 1.23);
      if (burns) {
        const fire = embers[i === 0 ? 0 : 1];
        fire.position.copy(card.position);
        fire.position.y += -.48 + burn * .69;
        fire.scale.set(.65, .73 + burn * 1.68, .58);
        show(fire, f, pulse(burn, .03, .39, 1));
      }
    });
    braid.rotation.set(.38, -.68 + f.t, .68 - f.t * 1.45);
    show(braid, f, .84 * pulse(f.t, .43, .59, .92), progress(f.t, .40, .67) * 1.29);
    furnace.scale.setScalar(1.52 + f.punch * .60);
    show(furnace, f, pulse(f.t, .27, .59, .96));
  }, 'burst');
}

function xrayLaser(stage: EffectStage, event: FullScreenVfxEvent) {
  const crystals = [at(crystal(stage, .49), -3.65, 1.4, -1.74), at(crystal(stage, .26), 3.96, -.85, 2.77)];
  const targets = cards(stage, 3);
  const laser = ray(stage, [-3.65, 1.4, -1.74], [4.95, -1.17, 3.63], .096);
  const reticles = targets.map(() => ring(stage, .78, .037, 4));
  return shot(stage, event, .42, [1.94, -.39, -.16, 1.38, -.86], f => {
    const sweep = progress(f.t, .14, .64);
    laser(f, Math.max(0, sweep - .69), sweep, pulse(f.t, .12, .43, .86) * 1.38);
    crystals.forEach((prism, i) => {
      prism.rotation.set(.2 + f.seconds, f.seconds * (1.4 + i * .55), .42);
      show(prism, f, progress(f.t, .05 + i * .28, .23 + i * .28) * .91);
    });
    targets.forEach((card, i) => {
      const lock = progress(sweep, .15 + i * .22, .30 + i * .22);
      card.position.set((i - 1) * 1.90, .25 - i * .44, -1.02 + i * 1.12);
      card.rotation.set(.12, (1 - lock) * 1.28 + i * .20, -.22 + i * .13);
      card.scale.setScalar(1.32);
      reticles[i].position.copy(card.position);
      reticles[i].position.z += .23;
      reticles[i].rotation.set(.25, -.18, Math.PI / 4 + lock * .41);
      show(card, f, .53 + lock * .44);
      show(reticles[i], f, pulse(sweep, .14 + i * .22, .28 + i * .22, .56 + i * .21));
    });
  }, 'slash');
}

function dawnSunScan(stage: EffectStage, event: FullScreenVfxEvent) {
  const crest = at(orb(stage, 1.23, ink(0xffa322)), 0, .48, -2.15);
  const meridian = at(ring(stage, 1.54, .061, 84, ink(0xf4a834)), 0, .48, -1.93);
  const skyline = at(metal(stage, new T.CylinderGeometry(2.30, 2.7, .25, 12), ink(0x815725)), 0, -1.55, -.43);
  const views = cards(stage, 5, ink(0x9d651f));

  const curtains=views.map((_,i)=>{
    const x=(i-2)*1.32;
    return sweptRibbon(stage,[[0,1.49,-2.2],[x*.33,.99,-1.17],[x*.72,.26,.03],[x,-.88,1.54]],.18,i*.28-.51);
  });
  const horizon=heroSurface(stage,createPolarRingGeometry(.34,1,64,9,.21),'seam',ink(0xbd8425),ink(0xffeab2));
  horizon.position.set(0,-1.42,-.45);
  return shot(stage, event, .47, [-.31, 1.48, .10, 1.07, .74], f => {

    const sweep=progress(f.t,.08,.67);
    horizon.scale.setScalar(.57+sweep*2.51);
    layer(horizon,f,pulse(f.t,.06,.55,.98));
    curtains.forEach((ribbon,i)=>{
      const start=.12+i*.075;
      layer(ribbon,f,pulse(f.t,start,start+.22,.94)*.82,progress(f.t,start,start+.42)*1.41);
    });
    const sunrise = progress(f.t, .02, .57);
    crest.position.y = -.40 + sunrise * 1.67;
    crest.rotation.y = f.seconds * .66;
    meridian.position.y = crest.position.y;
    meridian.scale.setScalar(.65 + sunrise * .75);
    meridian.rotation.set(.24, sunrise * .29, f.t);
    skyline.scale.setScalar(1.12 * f.fade);
    show(crest, f, .52 + sunrise * .32);
    show(meridian, f, sunrise);
    views.forEach((card, i) => {
      const ray = progress(f.t, .12 + i * .084, .34 + i * .084);
      fan(card, i, 5, 1.33, -.65, .91);
      card.position.y += ray * .64;
      card.rotation.x -= (1 - ray) * 1.26;
      card.rotation.y += (1 - ray) * 1.4;
      card.scale.setScalar(1.44);
      show(card, f, .26 + ray * .72);
    });
  });
}

function hazyDraft5(stage: EffectStage, event: FullScreenVfxEvent) {
  const five = cards(stage, 5, ink(0x4f4e96));
  const clouds = Array.from({ length: 6 }, (_, i) => {
    const mist = at(lightPool(stage, 3.16, ink(0x7987ed)), (i - 2.5) * 1.65, -.61 + (i % 3) * .54, -2.9 + i * .43);
    mist.scale.y = .45;
    return mist;
  });
  const crescent = arc(stage, 2.62, .32, 2.8, 1.2);
  return shot(stage, event, .52, [1.49, .38, -.24, .90, 1.42], f => {
    clouds.forEach((mist, i) => {
      mist.position.x = (i - 2.5) * 1.68 + Math.sin(f.seconds * 1.98 + i) * 1.58;
      mist.rotation.y = .51 * Math.sin(f.t * 2.1 + i);
      show(mist, f, .19 + .08 * Math.sin(f.seconds * 2.1 + i));
    });
    crescent.position.set(.37, 1.6, -1.1);
    crescent.rotation.set(.38, -.43, .83 + f.t * .44);
    show(crescent, f, .82 * pulse(f.t, .11, .52, .98), 1.24);
    five.forEach((card, i) => {
      const reveal = progress(f.t, .14 + i * .095, .39 + i * .095);
      const shift = (i - 2) * 1.35;
      card.position.set(shift + Math.cos(i * 1.97 + f.t * 4.5) * .34,
        .57 * Math.sin(i * 1.4 + f.t * 4.0), -2.9 + reveal * 4.45 + Math.sin(i * 2.1) * .28);
      card.rotation.set(-.13 + Math.cos(i + f.t * 3) * .26, (1 - reveal) * 2.37 + i * .42, shift * -.13);
      card.scale.setScalar(.79 + reveal * .68);
      show(card, f, reveal * (.71 + .28 * Math.sin(.9 + i)));
    });
  });
}

function riffle(stage: EffectStage, event: FullScreenVfxEvent) {
  const packets = [-1, 1].map(side => {
    const packet = deck(stage, 5);
    return { side, packet };
  });
  const bench = at(metal(stage, new T.CylinderGeometry(1.62, 2.05, .24, 8), ink(0x58456e)), 0, -1.34, -.42);
  const spring = at(ring(stage, 1.47, .043, 52), 0, -.28, .30);
  return shot(stage, event, .45, [.44, -.76, .19, 1.43, 1.03], f => {
    const join = progress(f.t, .29, .73);
    const lift = Math.sin(join * Math.PI);
    bench.scale.setScalar(f.fade * (1 + .18 * f.punch));
    packets.forEach(({ side, packet }, j) => {
      packet.world.position.set(side * (2.09 - join * 2.04), -.68 + .43 * lift, -.48 + j * .16);
      packet.world.rotation.set(.07, side * (.52 - join * .51), side * (.28 + lift * .33));
      packet.world.scale.setScalar(1.28);
      packet.layers.forEach((card, i) => {
        const flip = progress(f.t, .28 + i * .041 + j * .019, .53 + i * .041 + j * .019);
        card.position.set(-side * flip * .51, .081 * i + Math.sin(flip * Math.PI) * (.4 + i * .11), -j * .22 * flip);
        card.rotation.x = -Math.PI / 2 + side * Math.sin(flip * Math.PI) * .57;
        show(card, f, progress(f.t, .015, .17));
      });
    });
    spring.scale.setScalar(.53 + lift * .91);
    spring.rotation.x = 1.33 - .62 * lift;
    show(spring, f, pulse(f.t, .29, .47, .85));
  });
}

function tableVortex(stage: EffectStage, event: FullScreenVfxEvent) {
  const table = at(metal(stage, new T.CylinderGeometry(2.49, 2.78, .36, 10), ink(0x3d5c50)), 0, -1.29, -.52);
  const intake = at(sigil(stage), 0, -.99, -.52);
  const scraps = cards(stage, 9);
  const current = arc(stage, 4.05, .52, 3.1, 2.95);
  return shot(stage, event, .48, [-.63, 1.65, .24, .93, -1.29], f => {
    const wind = progress(f.t, .10, .76);
    table.rotation.y = f.t * .86;
    table.scale.setScalar((.85 + wind * .15) * f.fade);
    intake.rotation.set(-Math.PI / 2, 0, -f.seconds * 2.13);
    intake.scale.setScalar(1.48 + .23 * f.punch);
    show(intake, f, .76);
    current.rotation.set(1.42, .22 + f.t * .37, -f.t * 4.3);
    current.position.set(-.61, -.21, -.35);
    show(current, f, pulse(f.t, .04, .36, .89) * 1.3, wind * 1.34);
    scraps.forEach((card, i) => {
      const u = progress(f.t, .06 + (i % 4) * .055, .59 + i * .035);
      const angle = i / scraps.length * TAU + u * 5.1;
      const radius = 5.59 * (1 - u) + .15;
      card.position.set(Math.cos(angle) * radius, -.75 + Math.sin(u * Math.PI) * 1.86 + i * .021,
        Math.sin(angle) * radius - .45);
      card.rotation.set(-.23 - u * 1.33, angle, .38 * Math.sin(angle));
      show(card, f, progress(f.t, .02, .16) * (1 - progress(u, .88, 1)));
    });
  }, 'implosion');
}

function potluckArcs(stage: EffectStage, event: FullScreenVfxEvent) {
  const plates = [-1, 1].map(side => at(metal(stage, new T.CylinderGeometry(.61, .47, .13, 14)), side * 3.45, -.98, -1.76));
  const stack = deck(stage, 4);
  const contributions = cards(stage, 4);
  const paths = contributions.map((_, i) => {
    const side = i % 2 ? 1 : -1;
    return curve([side * (3.38 + i * .31), -.71, -1.54], [side * 4.11, 2.90 - i * .20, -.84],
      [side * 1.49, 1.61 + i * .12, 2.68], [0, -.34 + i * .09, 1.08]);
  });
  const traces = paths.map((path, i) => trail(stage, path, .042, i % 2 ? stage.secondary : stage.primary));
  return shot(stage, event, .52, [1.54, .91, .13, .82, -.72], f => {
    plates.forEach((plate, i) => {
      plate.rotation.y = (2 * i - 1) * f.t;
      plate.scale.setScalar(f.fade * (1.01 + f.punch * .14));
    });
    stack.world.position.set(0, -.54, 1.08);
    stack.world.rotation.y = -.36 + f.t * .61;
    stack.layers.forEach((layer, i) => show(layer, f, progress(f.t, .55 + i * .057, .61 + i * .057)));
    contributions.forEach((card, i) => {
      const start = .06 + i * .077;
      const flight = progress(f.t, start, .58 + i * .066);
      paths[i].getPoint(flight, card.position);
      card.rotation.set(flight * -1.57, flight * 4.6 + i, -.56 * Math.sin(flight * Math.PI));
      show(card, f, progress(f.t, start, start + .12) * (1 - progress(flight, .91, 1)));
      show(traces[i], f, pulse(f.t, start, .38 + i * .046, .83 + i * .04) * .74);
    });
  });
}

function selfCyclone(stage: EffectStage, event: FullScreenVfxEvent) {
  const pages = cards(stage, 7, ink(0x1b6f78));
  const winding = new T.CatmullRomCurve3(Array.from({ length: 37 }, (_, i) => {
    const u = i / 36, a = u * TAU * 2.35;
    const r = 1.35 + u * 1.65;
    return v(Math.cos(a) * r, -2.04 + u * 4.33, Math.sin(a) * r - .53);
  }));
  const tornado = trail(stage, winding, .072);
  const heart = at(crystal(stage, .62), 0, -.21, -.75);

  const folds=[-1,1].map(side=>sweptRibbon(stage,[[0,-2.1,-.74],[side*1.33,-.98,.87],[side*.69,.48,-1.1],[-side*2.73,2.62,.39]],.37,side*2.78));
  return shot(stage, event, .44, [-.41, .91, -.23, 1.13, 1.31], f => {

    folds.forEach((fold,i)=>{
      const turn=progress(f.t,.06+i*.10,.77);
      fold.rotation.y=f.seconds*(i?-.94:1.16);
      layer(fold,f,pulse(f.t,.10,.45+i*.09,.93)*1.1,turn*1.34);
    });
    const turn = progress(f.t, .045, .83);
    tornado.rotation.y = f.seconds * 1.85;
    show(tornado, f, .86 * pulse(f.t, .01, .46, .97));
    heart.rotation.set(f.t * 3, f.t * 6, .48);
    heart.scale.setScalar(.48 + turn * .92);
    show(heart, f, pulse(f.t, .12, .46, .93));
    pages.forEach((page, i) => {
      const a = i * TAU / 7 + turn * 11.8;
      const r = .53 + Math.sin(turn * Math.PI) * 2.70 + turn * 1.3;
      page.position.set(Math.sin(a) * r, -1.67 + turn * 3.37 + (i - 3) * .36, Math.cos(a) * r);
      page.rotation.set(turn * 2.1, -a, .41 * Math.cos(a));
      show(page, f, progress(f.t, .029 + .022 * i, .23 + .037 * i));
    });
  });
}

function globalCyclone(stage: EffectStage, event: FullScreenVfxEvent) {
  const axis = group(stage);
  const compass = at(sigil(axis), 0, -.73, -.92);
  compass.rotation.x = -Math.PI / 2;
  const tracks = [-1, 1].map(side => {
    const track = at(ring(axis, 3.09, .074, 74), 0, .2, -.81);
    track.rotation.x = side * .92;
    return track;
  });
  const scattered = cards(stage, 12);

  const gyre = [-1,0,1].map(side=>sweptRibbon(stage,
    [[-5.9,side*.61,-1.89],[-2.19,-side*2.54,.64],[2.19,side*2.37,2.19],[5.9,-side*.61,.85]],.47,(side+.21)*1.9));
  const vortex=heroSurface(stage,createPolarRingGeometry(.16,1,72,9,.29),'seam',ink(0x455090),stage.secondary);
  vortex.position.set(0,-1.51,-.51);
  return shot(stage, event, .51, [-1.21, 1.42, .29, 1.2, -1.45], f => {

    const lock=progress(f.t,.17,.63);
    gyre.forEach((fold,i)=>{
      fold.rotation.set(.31*i,lock*(i-1),f.seconds*.32+i*.58);
      layer(fold,f,pulse(f.t,.09+i*.052,.49+i*.06,.97),lock*1.37);
    });
    vortex.scale.setScalar(.40+lock*3.20);
    layer(vortex,f,lock*(1-f.cooling*.8));
    const reroute = progress(f.t, .15, .75);
    axis.world.rotation.set(.21, -.4 + f.t * 1.68, f.t * -.34);
    axis.world.scale.setScalar(.72 + reroute * .55);
    compass.scale.setScalar(1.77);
    show(compass, f, .79);
    tracks.forEach((track, i) => {
      track.rotation.y = (2 * i - 1) * f.t * 2.3;
      show(track, f, pulse(f.t, .04 + i * .05, .49, .96) * .92);
    });
    scattered.forEach((card, i) => {
      const seat = i % 4;
      const u = progress(f.t, .08 + (i % 3) * .069, .84 + (i % 3) * .035);
      const a = (seat + u) * TAU / 4 + Math.floor(i / 4) * .18;
      const radius = 4.65 - Math.sin(u * Math.PI) * 2.84;
      card.position.set(Math.cos(a) * radius, .17 + Math.sin(a * 2 + i) * .74 + (i / 4 - 1.5) * .43,
        Math.sin(a) * radius * .96 + .33);
      card.rotation.set(-.18 + Math.sin(a) * .53, a + u * 6.5, u * 1.58 + seat);
      show(card, f, progress(f.t, .02 + (i % 3) * .02, .25 + (i % 3) * .03));
    });
  }, 'implosion');
}

function defuseRecall(stage: EffectStage, event: FullScreenVfxEvent) {
  const stack = deck(stage, 8);
  const glyph = at(sigil(stage), 0, -.12, -.48);
  const magnet = at(metal(stage, new T.TorusGeometry(1.45, .15, 10, 52, Math.PI * 1.68), ink(0x94293d)), 0, .7, -.40);
  const marked = cards(stage, 6, ink(0x28895b));
  const paths = marked.map((_, i) => {
    const a = i * TAU / marked.length;
    return curve([Math.cos(a) * 5.25, Math.sin(a) * 2.70, -2.76 + Math.sin(a) * 1.9],
      [Math.cos(a + .85) * 3.64, Math.sin(a + .85) * 2.49, 2.55], [.62, .67, 1.05], [0, -.36, -.38]);
  });

  const magnetSkin = heroSurface(stage,sculptProfile([[.82,-.26],[1.15,-.22],[1.17,-.07],[1.40,.17],[1.30,.32],[.96,.21],[.78,.03]],10).rotateX(Math.PI/2),'shield',ink(0x9a324d),ink(0xff6d66));
  const throats=[-1,1].map(side=>sweptRibbon(stage,[[side*4.7,1.87,-1.94],[side*2.8,2.47,.46],[side*1.12,.65,1.39],[0,-.44,-.39]],.42,side*2.3));
  return shot(stage, event, .50, [.79, -.73, -.27, 1.42, .97], f => {

    const seal=progress(f.t,.10,.68);
    magnetSkin.position.set(0,.58,-.55);
    magnetSkin.rotation.set(.21,.32-seal*.62,-f.seconds*.63);
    magnetSkin.scale.setScalar(.71+seal*.78);
    layer(magnetSkin,f,pulse(f.t,.13,.44,.89)*.85);
    throats.forEach((throat,i)=>layer(throat,f,pulse(f.t,.16+i*.08,.46,.89),seal*1.39));
    const pull = progress(f.t, .16, .73);
    stack.world.position.set(0, -.98, -.38);
    stack.world.scale.setScalar(1.48);
    stack.layers.forEach((layer, i) => show(layer, f, i < 3 ? .84 : progress(f.t, .54 + i * .032, .64 + i * .033)));
    magnet.rotation.set(.91 - pull * .72, -.67 + pull, -f.seconds * 1.77);
    magnet.scale.setScalar((.79 + f.punch * .33 + pull * .43) * f.fade);
    glyph.scale.setScalar(.77 + pull * 1.1);
    glyph.rotation.set(.91, .18, f.t * 1.67);
    show(glyph, f, pulse(f.t, .07, .50, .89));
    marked.forEach((card, i) => {
      const u = progress(f.t, .10 + i * .048, .68 + i * .043);
      paths[i].getPoint(u, card.position);
      card.rotation.set(-u * 1.57, i + u * TAU, Math.sin(u * Math.PI) * 1.05);
      show(card, f, progress(f.t, .025, .20) * (1 - progress(u, .82, 1)));
    });
  }, 'implosion');
}

function aquaClone(stage: EffectStage, event: FullScreenVfxEvent) {
  const reflections = [spirit(stage, ink(0x25a6d1)), spirit(stage, ink(0x99f3ff))];
  const split = at(ring(stage, 1.63, .105, 54), 0, .01, -.85);
  const ripples = [-1, 1].map(side => {
    const ripple = at(ring(stage, 1.6, .04), side * 1.78, -1.12, .43);
    ripple.rotation.x = -Math.PI / 2;
    return ripple;
  });
  const mirror = at(lightPool(stage, 3.90, ink(0x408ac8)), 0, -1.15, .36);
  mirror.rotation.x = -Math.PI / 2;
  return shot(stage, event, .41, [-.95, .84, -.12, 1.47, -.98], f => {
    const divide = progress(f.t, .25, .66);
    reflections.forEach((ghost, i) => {
      const side = 2 * i - 1;
      ghost.world.position.set(side * divide * 2.02, -.13 + Math.sin(f.t * 7 + i) * .15, .35 + side * divide * .63);
      ghost.world.rotation.set(.11, side * (f.t * 1.38 - divide * .24), side * divide * -.15);
      ghost.world.scale.setScalar(.66 + divide * .79);
      showSpirit(ghost, f, i ? progress(f.t, .24, .44) * .79 : progress(f.t, .05, .23));
      ripples[i].scale.setScalar(.43 + divide * .88 + f.punch * .27);
      show(ripples[i], f, pulse(f.t, .31 + i * .035, .58, .99));
    });
    split.rotation.set(.28, divide * Math.PI * .61, f.t * .89);
    split.scale.setScalar(.67 + divide * .52);
    show(split, f, pulse(f.t, .11, .40, .79));
    show(mirror, f, .29 + f.punch * .38);
  });
}

function fourEmblems(stage: EffectStage, event: FullScreenVfxEvent) {
  const seal = sigil(stage);
  const colors = [ink(0xf7a724), ink(0x4bdcc5), ink(0x6556d9), ink(0xda5377)];
  const emblems = [
    mesh(stage, new T.TetrahedronGeometry(.63), 'shield', colors[0]),
    mesh(stage, new T.TorusKnotGeometry(.39, .115, 60, 8, 2, 3), 'shield', colors[1]),
    mesh(stage, new T.DodecahedronGeometry(.59), 'shield', colors[2]),
    mesh(stage, new T.IcosahedronGeometry(.67), 'shield', colors[3]),
  ];
  const sun = orb(stage, .51, ink(0xa579ef));
  const shuttles = Array.from({ length: 4 }, (_, i) => arc({ ...stage, primary: colors[i] }, 2.84, .26, 1.57, 1.8 + i * .41));
  return shot(stage, event, .50, [.56, -.53, .21, 1.31, 1.54], f => {
    const invoke = progress(f.t, .10, .48);
    const burst = progress(f.t, .49, .82);
    seal.rotation.set(.33, -.51 + f.t, -f.seconds * 1.1);
    seal.position.z = -.79;
    seal.scale.setScalar(.57 + invoke * 1.59);
    show(seal, f, .78 * invoke);
    sun.rotation.y = f.seconds * 1.67;
    sun.scale.setScalar(.2 + invoke * .99 + f.punch * .30);
    show(sun, f, pulse(f.t, .14, .50, .95));
    emblems.forEach((emblem, i) => {
      const a = i * Math.PI / 2 + .36 + f.t * 2.13;
      const r = 1.2 + invoke * 1.5 + burst * 1.63;
      emblem.position.set(Math.cos(a) * r, Math.sin(a) * r * .74, .44 + Math.cos(a + .63) * 1.32 + burst * 1.15);
      emblem.rotation.set(f.seconds * 2.54, a + f.seconds * 1.24, a * .57);
      show(emblem, f, progress(f.t, .04 + i * .068, .26 + i * .069));
      shuttles[i].position.copy(emblem.position).multiplyScalar(.42);
      shuttles[i].rotation.set(.6 * (i % 2 ? -1 : 1), -.5, a);
      show(shuttles[i], f, pulse(f.t, .18 + i * .04, .46 + i * .04, .92), invoke * 1.26);
    });
  }, 'burst');
}

function netherPillars(stage: EffectStage, count: number, radius: number) {
  const stone = ink(0x31434d);
  const profile = [[.47,-.84],[.64,-.71],[.49,-.56],[.38,-.4],[.31,.13],
    [.48,.33],[.38,.61],[.19,.88],[0,.99]] as const;
  const columns = Array.from({length: count},(_,i)=>{
    const pillar = chiseledMesh(stage, sculptProfile(profile,5), stone);
    pillar.userData.vfxPriority = 16;
    return {pillar, a: i/count*TAU + .42, height: 1.22 + (i%4)*.29};
  });
  return (f: EffectFrame, t: number) => {
    columns.forEach(({pillar,a,height},i)=>{
      const rise=progress(t,.05+(i%3)*.07,.76);
      const tear=progress(t,.53,.95);
      pillar.position.set(Math.cos(a)*radius*(1+tear*.28),-1.92+rise*height*.58,Math.sin(a)*radius*.76-.41);
      pillar.rotation.set(Math.sin(a)*tear*.44,a+tear*.64,Math.cos(a)*tear*.52);
      pillar.scale.set((.67+rise*.46)*f.fade, Math.max(.001,rise*height*f.fade),(.58+rise*.46)*f.fade);
      pillar.material.emissiveIntensity=.27+f.impact*1.2;
    });
  };
}

function zombieSingle(stage: EffectStage, event: FullScreenVfxEvent) {
  const cue=.41;
  const specter = add(stage.world, makePalm(effectMaterial('shield',ink(0x529137),ink(0xddfb83))));
  specter.material.blending=T.AdditiveBlending;
  specter.material.depthWrite=false;
  specter.userData.vfxPriority=39;
  const breach=at(heroSurface(stage,createPolarRingGeometry(.03,1,65,10,.24),'seam',ink(0x477a44),ink(0xddfc78)),0,-1.45,.28);
  const pillars=netherPillars(stage,5,1.85);
  const tears=[-1,1].map(side=>sweptRibbon(stage,
    [[side*1.09,-1.52,-.22],[side*2.17,-.90,.23],[side*1.58,.61,1.26],[side*.54,2.13,2.16]],.37,side*2.4));
  const fog=rollingSmoke(stage,event.id+611,11,ink(0x82a84c),ink(0x3f6856));
  const stones=sparksAndFragments(stage,event.id+719,27,[0,-1.44,.20],[5.5,4.2,7.0],true);
  return shot(stage,event,cue,[.84,1.35,-.19,1.32,.92],f=>{
    const wake=progress(f.t,cue,.83), fore=progress(f.t,.03,cue), grow=progress(f.t,.18,.64);
    specter.position.set(-.26+grow*.39,-2.20+2.41*grow,-.39+grow*2.01);
    specter.scale.setScalar(.69+grow*1.16);
    specter.rotation.set(.67-grow*.76,-.64+grow*.74,-.24+wake*.21);
    layer(specter,f,grow*.87);
    breach.scale.setScalar(.36+fore*2.27+wake*.76);
    layer(breach,f,.44*fore+.81*wake*(1-f.cooling));
    pillars(f,progress(f.t,.08,.96));
    tears.forEach((ribbon,i)=>layer(ribbon,f,pulse(f.t,.22+i*.058,.54+i*.06,.97)*1.26,grow*1.37));
    fog(f,wake,.72*grow*(1-wake*.77),0,-1.42,.26,2.94);
    stones(f,wake,.94);
  },'burst');
}

function feedStreams(stage: EffectStage, event: FullScreenVfxEvent) {
  const vessel = group(stage);
  const cup = metal(vessel, new T.LatheGeometry([
    new T.Vector2(.18, -.90), new T.Vector2(.43, -.78), new T.Vector2(.25, -.55),
    new T.Vector2(.77, -.05), new T.Vector2(.90, .23), new T.Vector2(.75, .26),
    new T.Vector2(.54, -.02), new T.Vector2(.25, -.22),
  ], 28), ink(0x3e8f68));
  const spiritGlow = at(orb(vessel, .43, ink(0xc0ee59)), 0, .35, .02);
  const sources: XYZ[] = [[-5, 1.63, -2.41], [3.8, 2.59, -2.55], [4.24, -1.93, 2.3]];
  const paths = sources.map(([x, y, z], i) => curve([x, y, z], [x * .64, y + .71, z + 2],
    [(i - 1) * 1.89, -.48, 2.1], [0, -.23, .53]));
  const streams = paths.map(path => trail(stage, path, .076));
  const wisps = paths.map(() => crystal(stage, .22));
  return shot(stage, event, .56, [-1.45, -.67, .18, .96, -.70], f => {
    const intake = progress(f.t, .17, .73);
    vessel.world.position.set(0, -.65, .53);
    vessel.world.rotation.set(.14, f.t * .98, .11);
    vessel.world.scale.setScalar((.79 + intake * .57) * f.fade);
    cup.material.emissiveIntensity = .28 + f.punch * .73;
    spiritGlow.scale.setScalar(.40 + intake * 1.29);
    show(spiritGlow, f, .47 + intake * .47);
    for (let i = 0; i < streams.length; i++) {
      const start = .12 + i * .115;
      const u = progress(f.t, start, .61 + i * .091);
      paths[i].getPoint(u, wisps[i].position);
      wisps[i].rotation.set(f.t * 5, f.t * 5.3, i);
      show(wisps[i], f, pulse(f.t, start, .41 + i * .06, .69 + i * .10));
      show(streams[i], f, .80 * pulse(f.t, start, .46 + i * .055, .72 + i * .088));
    }
  }, 'implosion');
}

function graveCrack(stage: EffectStage, event: FullScreenVfxEvent) {
  const stone = [-1, 1].map(side => {
    const slab = metal(stage, bevelBlock(1.64, .31, 2.16), ink(0x4e6568));
    const etching = at(sigil(stage), side * .88, -1.43, -.24);
    etching.rotation.x = -Math.PI / 2;
    etching.scale.setScalar(.47);
    return { side, slab, etching };
  });
  const split = boltBetween(stage, [0, -1.43, -2.8], [0, -1.26, 1.97], event.id + 36, .057);
  const recovered = cards(stage, 3, ink(0x477f61));
  return shot(stage, event, .38, [-.76, 1.61, -.21, 1.32, .89], f => {
    const crack = progress(f.t, .30, .62);
    stone.forEach(({ side, slab, etching }) => {
      const x = side * (.82 + crack * 1.78);
      slab.position.set(x, -1.63 + crack * .26, -.3 + crack * .30);
      slab.rotation.set(.18 * crack, side * crack * .39, side * crack * .62);
      slab.scale.setScalar(f.fade);
      etching.position.set(x, -1.45 + crack * .27, slab.position.z);
      etching.rotation.y = side * crack * .58;
      show(etching, f, pulse(f.t, .04, .28, .81) * .76);
    });
    show(split, f, pulse(f.t, .28, .43, .84));
    recovered.forEach((card, i) => {
      const rise = progress(f.t, .37 + i * .079, .80 + i * .046);
      card.position.set((i - 1) * rise * 1.84, -1.45 + rise * (2.76 + i * .26), -.34 + rise * (2.1 + i * .25));
      card.rotation.set(-Math.PI / 2 + rise * 1.52, rise * (2.8 + i * 1.8), (1 - i) * rise * .43);
      show(card, f, progress(f.t, .35 + i * .077, .51 + i * .077));
    });
  }, 'burst');
}

function ghostClaw(stage: EffectStage, event: FullScreenVfxEvent) {
  const palm = add(stage.world, makePalm(effectMaterial('shield', ink(0x46dc91), ink(0xc4a6fa))));
  palm.material.blending = T.AdditiveBlending;
  palm.material.depthWrite = false;
  const path = curve([-3.4, -2.31, -2.26], [-1.66, 3.03, -.71], [1.02, .85, 1.43], [3.99, -.74, 4.27]);
  const cuts = [-1, 0, 1].map(i => arc(stage, 3.38 + i * .41, .33, 1.82, 4.35 + i * .35));

  const ribbons=[-1,0,1].map(i=>sweptRibbon(stage,
    [[-5.1,1.1+i*.54,-1.53],[-1.4,1.52+i*.35,-.27],[1.9,.42+i*.39,1.44],[4.6,-.66+i*.72,3.12]],.37,(1+i)*1.21));
  const fog=rollingSmoke(stage,event.id+321,7,ink(0x6be492),ink(0x594182));
  return shot(stage, event, .40, [1.78, -.52, -.29, 1.61, -.82], f => {

    const clawPhase=progress(f.t,.17,.75);
    ribbons.forEach((ribbon,i)=>layer(ribbon,f,pulse(f.t,.17+i*.046,.47+i*.06,.92)*1.18,clawPhase*1.41));
    fog(f,clawPhase,pulse(f.t,.40,.61,.95)*.81,1.09,-.31,1.62,2.39);
    const rake = progress(f.t, .13, .72);
    path.getPoint(rake, palm.position);
    palm.rotation.set(-.54 + rake * 1.26, -.71 + rake * 1.30, -.69 - rake * .38);
    palm.scale.setScalar(.85 + rake * 1.28);
    show(palm, f, .79 * pulse(f.t, .05, .42, .82));
    cuts.forEach((cut, i) => {
      const u = progress(f.t, .23 + i * .063, .63 + i * .064);
      cut.position.set(-1.16 + u * 3.57, .51 - i * .68, -.82 + u * 3.1);
      cut.rotation.set(.31 + i * .162, -.64 + u, .86 + i * .18 - 1.42 * u);
      show(cut, f, pulse(f.t, .20 + i * .058, .44 + i * .058, .87), u * 1.31);
    });
  }, 'slash');
}

function massAll(stage: EffectStage, event: FullScreenVfxEvent) {
  const cue=.46;
  const pillars=netherPillars(stage,7,3.31);
  const gate=at(heroSurface(stage,createPolarRingGeometry(.14,1,88,12,.32),'seam',ink(0x32bb8f),ink(0xf1e79c)),0,-1.51,-.47);
  const souls=Array.from({length:6},(_,i)=>{
    const shade=spirit(stage,ink(i%2?0x9fe465:0x46e1be));
    shade.parts.forEach((part,j)=>{ part.userData.vfxPriority=j===1?35:j===0?17:1; });
    return shade;
  });
  const talons=[-1,0,1].map(side=>sweptRibbon(stage,
    [[side*3.4,-1.50,-1.6],[side*2.72,-.90,.25],[side*2.07,1.55,.85],[side*2.78,2.80,1.88]],.56,side*2.64+.38));
  const wake=rollingSmoke(stage,event.id+919,15,ink(0xb1db84),ink(0x316579));
  const fracture=sparksAndFragments(stage,event.id+631,29,[0,-1.31,-.48],[6.3,4.6,7.2],true);
  return shot(stage,event,cue,[-.78,1.16,.22,1.17,1.34],f=>{
    const opening=progress(f.t,.02,cue), rise=progress(f.t,cue,.87);
    gate.scale.setScalar(.50+opening*3.26+rise*.85);
    gate.rotation.y=f.seconds*.48;
    layer(gate,f,opening*(.74+f.impact*.56)*(1-f.cooling*.72));
    pillars(f,progress(f.t,.035,.93));
    souls.forEach((shade,i)=>{
      const a=i*TAU/6+.18-rise*.33;
      const u=progress(f.t,.35+i*.04,.71+i*.03);
      shade.world.position.set(Math.cos(a)*(2.83+u*.32),-1.96+u*(2.60+i*.17),Math.sin(a)*1.72+u*1.41);
      shade.world.rotation.set(-u*.31,-.45+u*1.21,a*.10);
      shade.world.scale.setScalar(.78+u*.65);
      showSpirit(shade,f,u*.95);
    });
    talons.forEach((ribbon,i)=>layer(ribbon,f,pulse(f.t,.29+i*.041,.58+i*.042,.95),progress(f.t,.27+i*.04,.71)*1.37));
    wake(f,rise,opening*(1-rise*.49)*.77,0,-1.45,-.10,4.0);
    fracture(f,rise,.95);
  },'burst');
}

function dawnRecall(stage: EffectStage, event: FullScreenVfxEvent) {
  const sun = at(orb(stage, 1.12, ink(0xff981c)), -.13, .8, -2.39);
  const roots = [-1, 0, 1].map(i => {
    const x = i * 1.43;
    const path = curve([x * .85, -1.34, -.72], [x * .17, -.17, .12], [x * 1.25, 1.06, .86], [x * 1.52, 1.09 + Math.abs(i) * .36, 2.36]);
    return { path, golden: trail(stage, path, .052) };
  });
  const cardsUp = cards(stage, 3);
  const horizon = at(lightPool(stage, 4.9, ink(0xe9a52e)), 0, .54, -2.6);
  return shot(stage, event, .46, [.63, 1.47, -.09, 1.06, -.89], f => {
    const dawn = progress(f.t, .06, .52);
    sun.position.y = -.53 + dawn * 1.78;
    sun.rotation.y = f.seconds * .55;
    sun.scale.setScalar(.51 + dawn * .73);
    show(sun, f, .77 * dawn);
    show(horizon, f, .22 + dawn * .40);
    roots.forEach(({ path, golden }, i) => {
      const u = progress(f.t, .20 + i * .095, .66 + i * .10);
      const card = cardsUp[i];
      path.getPoint(u, card.position);
      card.rotation.set(-1.4 + u * 1.24, u * TAU + i * .56, (1 - i) * u * .35);
      card.scale.setScalar(.68 + u * .82);
      show(card, f, progress(f.t, .19 + i * .09, .34 + i * .09));
      show(golden, f, .68 * pulse(f.t, .17 + i * .074, .52 + i * .074, .89 + i * .021));
    });
  });
}

function dawnTwinPull(stage: EffectStage, event: FullScreenVfxEvent) {
  const twins = [-1, 1].map((side, i) => {
    const x = side * 2.21;
    const jewel = at(crystal(stage, .61, ink(i ? 0xffaa30 : 0xffd571)), x * .6, 2.42, -.70);
    const elevator = ray(stage, [x, -1.7, .35], [x * .6, 2.42, -.70], .114, ink(i ? 0xffb22b : 0xfbe396));
    const plate = at(ring(stage, .74, .064, 48), x, -1.49, .35);
    plate.rotation.x = -Math.PI / 2;
    return { side, jewel, elevator, plate, card: cards(stage, 1)[0] };
  });

  const pillars=[-1,1].map(side=>sweptRibbon(stage,
    [[side*2.43,-1.64,.35],[side*.95,-.52,1.54],[side*2.32,1.14,1.78],[side*1.19,2.71,-.55]],.34,side*2.72));
  return shot(stage, event, .48, [-.83, 1.68, .097, .97, .67], f => {

    pillars.forEach((ribbon,i)=>{
      const start=.08+i*.15;
      layer(ribbon,f,pulse(f.t,start,.46+i*.09,.91+i*.03)*1.07,progress(f.t,start,.65+i*.074)*1.37);
    });
    twins.forEach(({ side, jewel, elevator, plate, card }, i) => {
      const u = progress(f.t, .21 + .14 * i, .65 + .14 * i);
      const pull = progress(f.t, .10 + .10 * i, .45 + .10 * i);
      jewel.rotation.set(f.t * .78, side * f.seconds * 1.8, side * .41);
      show(jewel, f, progress(f.t, .025 + .07 * i, .32 + .07 * i));
      elevator(f, 1 - pull, 1, pulse(f.t, .06 + .10 * i, .44 + .10 * i, .87 + .05 * i));
      plate.scale.setScalar(.67 + pull * .56 + f.punch * .23);
      show(plate, f, pull * .83);
      card.position.set(side * (2.19 - u * .65), -1.4 + u * 3.25, .33 + u * 2.10);
      card.rotation.set(-1.49 * (1 - u), side * u * 4.74, -side * .36 * u);
      card.scale.setScalar(.89 + u * .70);
      show(card, f, progress(f.t, .20 + i * .14, .39 + i * .14));
    });
  });
}

function lunarRecall(stage: EffectStage, event: FullScreenVfxEvent) {
  const moon = at(orb(stage, .89, ink(0x7965cd)), 0, .78, -1.32);
  const crescent = at(arc(stage, 2.09, .60, 2.84, 2.0), .44, .84, -1.07);
  const returns = cards(stage, 4, ink(0x51468e));
  const orbit = at(ring(stage, 2.15, .037, 88), 0, .43, -.58);
  const random = seededRandom(event.id + 606);
  const drift = returns.map(() => random() * .45);
  return shot(stage, event, .47, [1.27, .93, -.22, .91, -1.24], f => {
    const bloom = progress(f.t, .04, .48);
    moon.rotation.y = f.seconds * -.51;
    moon.scale.setScalar(.64 + bloom * .60);
    show(moon, f, .73);
    crescent.rotation.set(.26, -.24 + f.t * .60, 2.27 - f.t * .46);
    crescent.scale.setScalar(.81 + bloom * .66);
    show(crescent, f, .86 * bloom, bloom * 1.30);
    orbit.rotation.set(1.12 - bloom * .24, .41, f.t * 1.21);
    show(orbit, f, pulse(f.t, .08, .46, .94) * .82);
    returns.forEach((card, i) => {
      const u = progress(f.t, .14 + i * .08, .62 + i * .07);
      const a = .34 + i * .51 + u * 2.87;
      const r = 2.6 + drift[i] + u * .75;
      card.position.set(Math.cos(a) * r, -.79 + u * 2.61 + .39 * Math.sin(a * 2), Math.sin(a) * r + u * 1.19);
      card.rotation.set(-.38 + u * .53, u * TAU + i, -.21 * a);
      show(card, f, progress(f.t, .13 + i * .08, .30 + i * .08));
    });
  });
}

export const CARDS_AND_TACTICS_VFX = {
  chainSteal: {
    pullOne, shadowThread, trade1For2, quickSnatch, corpseClaws, counterSnap,
    bypassShield, giftReveal, crimsonClaws2, dawnTribute, moonDistribute, waterMoonAllSteal,
  },
  deckSlide: { bottomLift, figureEight, petalBury, digLift2, drawStream5, draw3Put1, crimsonRush, overdriveDraw },
  cardScan: { scan3, swap3, scan5, swap5, shareBridge, xrayDeck, inspectTarget, burnFuture5, xrayLaser, dawnSunScan, hazyDraft5 },
  deckShuffle: { riffle, tableVortex, potluckArcs, selfCyclone, globalCyclone, defuseRecall },
  beastBurst: { aquaClone, fourEmblems },
  spiritRevive: { zombieSingle, feedStreams, graveCrack, ghostClaw, massAll, dawnRecall, dawnTwinPull, lunarRecall },
} satisfies Partial<Record<FullScreenVfxEvent['effectKind'], Record<string, Builder>>>;
