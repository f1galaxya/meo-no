import * as T from 'three';
import type { FullScreenVfxEvent } from '../cardVfxSpecs.ts';
import { addParticles, seededRandom, type EffectAnimation, type EffectFrame, type EffectStage } from './engine3d.ts';
import { makeBagua, makeCard, makeChains, makeLightning, makePalm, makeSlash } from './meshes.ts';
import { animateMaterial, effectMaterial, type EffectShader } from './shaders.ts';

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
  return mesh(stage, new T.TubeGeometry(path, 36, radius, 6), 'lightning', tint);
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
  return (frame: EffectFrame, path: T.Curve<T.Vector3>, length: number, opacity: number) => {
    links.forEach((link, i) => {
      const u = clamp((i + .5) / count * length);
      path.getPoint(u, link.position);
      path.getTangent(u, tangent);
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
  return shot(stage, event, .38, [-2.1, -.33, -.18, .85, .63], f => {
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
  return shot(stage, event, .37, [1.62, .37, .24, .54, -.91], f => {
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
  const arm = metal(balance, new T.BoxGeometry(4.46, .18, .24));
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
  return shot(stage, event, .25, [2.4, .58, -.18, .98, -.67], f => {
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
  const base = metal(box, new T.BoxGeometry(1.83, 1.11, 1.50), ink(0x9a2d7a));
  const lid = at(metal(box, new T.BoxGeometry(1.97, .23, 1.64), ink(0xd47a35)), 0, .62, 0);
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
  return shot(stage, event, .32, [1.72, -.89, -.32, 1.64, .64], f => {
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
  return shot(stage, event, .44, [-1.24, -.99, .14, .80, .72], f => {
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
  return shot(stage, event, .35, [1.69, -.58, .15, 1.20, .42], f => {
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
  const path = (a: number) => v(3.25 * Math.sin(a), 1.6 * Math.sin(2 * a), .75 + 1.61 * Math.cos(a));
  const guide = trail(stage, new T.CatmullRomCurve3(Array.from({ length: 40 }, (_, i) => path(i * TAU / 40)), true), .047);
  const pivots = [-1, 1].map(side => at(ring(stage, .85, .041, 8), side * 2.43, 0, .60));
  return shot(stage, event, .48, [-.49, .94, .24, .85, -.98], f => {
    const rotate = progress(f.t, .08, .85);
    stack.world.position.set(0, -1.21, -.84);
    stack.world.rotation.set(.11, -.36 + f.t, .08);
    displayDeck(stack, f, .56);
    swapped.forEach((card, i) => {
      const a = i * Math.PI + rotate * TAU;
      card.position.copy(path(a));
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
  metal(fork, new T.BoxGeometry(.95, .11, .19), tint);
  for (const x of [-.36, 0, .36]) at(metal(fork, new T.BoxGeometry(.097, .11, .63), tint), x, 0, .32);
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
  return shot(stage, event, .40, [1.53, .42, -.15, .88, -.78], f => {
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
  return shot(stage, event, .33, [1.38, -.71, -.26, 1.46, -.83], f => {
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
  return shot(stage, event, .43, [1.04, -.32, .075, 1.03, .56], f => {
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
  return shot(stage, event, .42, [-.86, .62, -.21, .72, 1.24], f => {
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
  return shot(stage, event, .50, [.55, .83, -.08, 1.13, -.65], f => {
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
  return shot(stage, event, .42, [-1.44, -.56, .28, .81, -1.18], f => {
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
  return shot(stage, event, .46, [2.04, .70, -.17, .71, .83], f => {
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
  return shot(stage, event, .47, [-.31, 1.48, .10, 1.07, .74], f => {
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
  return shot(stage, event, .44, [-.41, .91, -.23, 1.13, 1.31], f => {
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
  return shot(stage, event, .51, [-1.21, 1.42, .29, 1.2, -1.45], f => {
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
  return shot(stage, event, .50, [.79, -.73, -.27, 1.42, .97], f => {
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

function zombieSingle(stage: EffectStage, event: FullScreenVfxEvent) {
  const ghost = spirit(stage, ink(0xb1d73e));
  const breach = at(ring(stage, 1.67, .087, 8), 0, -1.42, -.62);
  breach.rotation.x = -Math.PI / 2;
  const tablet = at(metal(stage, new T.BoxGeometry(1.30, .17, 1.63), ink(0x465845)), -.14, -1.60, -.54);
  const columns = [-1, 1].map(side => ray(stage, [side * .65, -1.48, -.62], [side * 1.63, 3.60, .72], .058));
  return shot(stage, event, .40, [.64, 1.46, -.17, 1.44, .93], f => {
    const wake = progress(f.t, .18, .57);
    ghost.world.position.set(.09 * Math.sin(f.t * 4), -2.19 + wake * 2.62, -.62 + wake * 1.71);
    ghost.world.scale.setScalar(.71 + wake * .89);
    ghost.world.rotation.y = -.76 + wake * 1.31;
    tablet.rotation.y = -.37 + f.t * .66;
    tablet.scale.setScalar((1.01 + f.punch * .17) * f.fade);
    breach.scale.setScalar(.54 + wake * .88);
    show(breach, f, wake * .78 + f.punch * .33);
    showSpirit(ghost, f, progress(f.t, .14, .39));
    columns.forEach((beam, i) => beam(f, 0, progress(f.t, .20 + i * .065, .55 + i * .066),
      pulse(f.t, .19 + i * .052, .45 + i * .057, .88) * .91));
  }, 'burst');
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
    const slab = metal(stage, new T.BoxGeometry(1.64, .31, 2.16), ink(0x4e6568));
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
  return shot(stage, event, .40, [1.78, -.52, -.29, 1.61, -.82], f => {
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
  const spirits = Array.from({ length: 6 }, (_, i) => {
    const shade = spirit(stage, ink(i % 2 ? 0xa3eca0 : 0x58c9a5));
    const post = metal(stage, new T.CylinderGeometry(.46, .59, .18, 6), ink(0x42785b));
    return { shade, post };
  });
  const wheel = at(sigil(stage), 0, -1.45, -.92);
  wheel.rotation.x = -Math.PI / 2;
  const anthem = arc(stage, 4.9, .42, 3.1, 2.70);
  return shot(stage, event, .47, [-.91, 1.32, .17, 1.22, 1.8], f => {
    wheel.scale.setScalar(2.11 + f.punch * .36);
    wheel.rotation.z = f.seconds * .81;
    show(wheel, f, progress(f.t, .03, .37) * .82);
    anthem.position.set(.44, -.4, -.40);
    anthem.rotation.set(1.12, -.33, f.t * 3.2);
    show(anthem, f, pulse(f.t, .19, .48, .94), progress(f.t, .12, .65) * 1.32);
    spirits.forEach(({ shade, post }, i) => {
      const a = i * TAU / spirits.length + .25;
      const rise = progress(f.t, .14 + i * .050, .54 + i * .055);
      const x = Math.cos(a) * 3.49, z = Math.sin(a) * 2.4 - .20;
      shade.world.position.set(x * (1 - rise * .12), -1.69 + rise * (2.15 + i * .14), z + rise * .86);
      shade.world.rotation.y = a * .45 - rise * .82;
      shade.world.scale.setScalar(.58 + rise * .62);
      post.position.set(x, -1.62, z);
      post.scale.setScalar(progress(f.t, .06, .21) * f.fade);
      showSpirit(shade, f, rise * .94);
    });
  }, 'burst');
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
  return shot(stage, event, .48, [-.83, 1.68, .097, .97, .67], f => {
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
