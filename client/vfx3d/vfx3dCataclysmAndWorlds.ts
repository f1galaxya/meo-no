import * as T from 'three';
import type { FullScreenVfxEvent } from '../cardVfxSpecs.ts';
import { addParticles, seededRandom, type EffectAnimation, type EffectFrame, type EffectStage } from './engine3d.ts';
import { makeBagua, makeCard, makeChains, makeCoin, makeDie, makeLightning, makePalm, makePhoenixWings, makeSlash } from './meshes.ts';
import { animateMaterial, effectMaterial, type EffectShader } from './shaders.ts';
import { bevelBlock, carvedLens, cloudColumn, foldedSpire, createEnergyDomeGeometry, createLightningStrip, createPolarRingGeometry, sampleTangent, sculptProfile } from './VfxGeometry.ts';
import { chiseledMesh, heroSurface, layer, mergeVfxPieces, rollingSmoke, sparksAndFragments, sweptRibbon } from './VfxSculpt.ts';

type Build = (stage: EffectStage, event: FullScreenVfxEvent) => EffectAnimation;
type Shot = readonly [track: number, lift: number, roll: number, dolly: number, orbit: number];
type Vec = readonly [number, number, number];
type Surface = T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
const TAU = 2 * Math.PI;
const color = (hex: number) => new T.Color(hex);
const vec = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const { smoothstep: phase, lerp } = T.MathUtils;
const pulse = (t: number, start: number, peak: number, end: number) => phase(t, start, peak) * (1 - phase(t, peak, end));
const Y = vec(0, 1, 0);

function attach<M extends T.Object3D>(stage: EffectStage, object: M): M {
  stage.world.add(object);
  return object;
}

function rig(stage: EffectStage) {
  return { ...stage, world: attach(stage, new T.Group()) };
}

function at<M extends T.Object3D>(object: M, x: number, y: number, z: number): M {
  object.position.set(x, y, z);
  return object;
}

function surface(stage: EffectStage, shape: T.BufferGeometry, shader: EffectShader, tint = stage.primary, accent = stage.secondary) {
  return attach(stage, new T.Mesh(shape, effectMaterial(shader, tint, accent)));
}

function metal(stage: EffectStage, shape: T.BufferGeometry, tint = stage.primary) {
  return attach(stage, new T.Mesh(shape, new T.MeshStandardMaterial({
    color: tint, emissive: tint, emissiveIntensity: .28, roughness: .35, metalness: .47,
  })));
}

function shine(mesh: Surface, frame: EffectFrame, opacity: number, progress?: number) {
  mesh.visible = opacity * frame.fade > .005;
  animateMaterial(mesh.material, frame.seconds, opacity * frame.fade, progress);
}

function ring(stage: EffectStage, radius: number, thickness = .045, sides = 72) {
  return surface(stage, new T.TorusGeometry(radius, thickness, 7, sides), 'shockwave');
}

function sigil(stage: EffectStage) {
  return attach(stage, makeBagua(effectMaterial('mysticRune', stage.primary, stage.secondary)));
}

function star(stage: EffectStage, radius: number, tint = stage.primary) {
  return surface(stage, new T.SphereGeometry(radius, 44, 28), 'plasma', tint);
}

function halo(stage: EffectStage, size: number, tint = stage.primary) {
  return surface(stage, new T.PlaneGeometry(size, size), 'glow', tint);
}

function cut(stage: EffectStage, radius: number, width: number, sweep: number, depth: number) {
  return attach(stage, makeSlash(radius, width, sweep, depth, effectMaterial('slash', stage.primary, stage.secondary)));
}

function cards(stage: EffectStage, count: number, tint = stage.primary) {
  return Array.from({ length: count }, () => attach(stage, makeCard(tint, stage.secondary)));
}

function fan(card: Surface, i: number, count: number, pitch: number, y: number, z: number) {
  const lane = i - (count - 1) / 2;
  card.position.set(lane * pitch, y + lane * lane * .095, z - Math.abs(lane) * .23);
  card.rotation.set(-.12, lane * .14, -lane * .15);
}

function path(a: Vec, b: Vec, c: Vec, d: Vec) {
  return new T.CubicBezierCurve3(vec(...a), vec(...b), vec(...c), vec(...d));
}

function tube(stage: EffectStage, curve: T.Curve<T.Vector3>, thickness = .047) {
  return surface(stage, new T.TubeGeometry(curve, 36, thickness, 6), 'lightning');
}

function bolt(stage: EffectStage, a: Vec, b: Vec, seed: number, width = .065) {
  return attach(stage, makeLightning(vec(...a), vec(...b), effectMaterial('lightning', stage.primary, stage.secondary), seed, width));
}

function beam(stage: EffectStage, a: Vec, b: Vec, width: number, tint = stage.primary) {
  const ray = surface(stage, new T.CylinderGeometry(width, width * .73, 1, 12, 1, true), 'lightning', tint);
  const start = vec(...a), delta = vec(...b).sub(start);
  ray.quaternion.setFromUnitVectors(Y, delta.clone().normalize());
  return (f: EffectFrame, begin: number, end: number, intensity: number) => {
    ray.position.copy(start).addScaledVector(delta, (begin + end) / 2);
    ray.scale.y = Math.max(.001, delta.length() * (end - begin));
    shine(ray, f, intensity);
  };
}

function orbBomb(stage: EffectStage) {
  const bomb = rig(stage);
  metal(bomb, new T.SphereGeometry(.68, 26, 18), color(0x312533));
  const seam = ring(bomb, .69, .047, 44);
  seam.rotation.x = Math.PI / 2;
  at(metal(bomb, new T.CylinderGeometry(.11, .16, .23, 10), color(0xba834a)), 0, .70, 0);
  const wick = path([0, .84, 0], [.12, 1.12, .05], [.23, 1.17, .18], [.35, 1.01, .26]);
  const fuse = tube(bomb, wick, .038);
  const spark = at(star(bomb, .115, color(0xff631d)), .35, 1.01, .26);
  return { ...bomb, seam, fuse, spark };
}

function flashWave(stage: EffectStage, cue: number, rotation: number, radius: number) {
  const front = ring(stage, 1, .055);
  front.rotation.x = rotation;
  return (f: EffectFrame) => {
    const spread = phase(f.t, cue, .96);
    front.scale.set(.28 + spread * radius * Math.max(1, f.aspect / 1.6), .28 + spread * radius, .5 + spread);
    front.position.z = spread * 1.7;
    shine(front, f, f.t > cue ? (1 - spread) ** 1.5 * .88 : 0);
  };
}

function act(stage: EffectStage, event: FullScreenVfxEvent, cue: number, camera: Shot,
  update: (frame: EffectFrame) => void, particles: 'burst' | 'orbit' | 'implosion' | 'slash' = 'orbit'): EffectAnimation {
  const dust = addParticles(stage, event, particles, cue);
  const [track, lift, roll, dolly, orbit] = camera;
  return { cue, update(f) {
    const travel = phase(f.t, .04, .94) - .5;
    stage.world.position.set(-track * travel * Math.max(1, f.aspect / 1.55), -lift * travel,
      dolly * (.62 * Math.sin(Math.PI * f.t) + .38 * f.punch));
    stage.world.rotation.set(lift * .20 * Math.cos(2.8 * f.t), orbit * travel, roll * (-travel + .16 * f.punch));
    update(f);
    dust(f);
  } };
}

function blindfold(stage: EffectStage, event: FullScreenVfxEvent) {
  const eye = rig(stage);
  const lid = metal(eye, new T.SphereGeometry(.98, 32, 20), color(0x55376e));
  lid.scale.set(1.38, .60, .45);
  const iris = at(star(eye, .49, color(0xff54b8)), 0, 0, .37);
  const cloth = [-1, 1].map(side => cut(stage, 3.42, .85, 2.0, side * 3.2));
  const chainMaterial = effectMaterial('mysticRune', stage.primary, stage.secondary);
  const chains = makeChains(chainMaterial, 11);
  chains.forEach(link => stage.world.add(link));
  return act(stage, event, .42, [1.28, -.44, -.25, 1.22, .92], f => {
    const bind = phase(f.t, .18, .56);
    eye.world.position.z = .52 + bind * .27;
    eye.world.rotation.y = -.49 + f.t * 1.17;
    eye.world.scale.set(1.18 * f.fade, (.93 - .78 * bind) * f.fade, f.fade);
    shine(iris, f, 1 - bind * .9);
    cloth.forEach((ribbon, i) => {
      const side = 2 * i - 1;
      ribbon.position.set(side * 1.3 * (1 - bind), side * .32, .56 + i * .42);
      ribbon.rotation.set(.36 * side, i * Math.PI + .40 * bind, side * .73);
      shine(ribbon, f, pulse(f.t, .11 + i * .04, .47, .92), bind * 1.32);
    });
    chains.forEach((link, i) => {
      link.position.set((i - 5) * .39, .20 + Math.sin(i * .41 + bind * 2) * .45, 1.5 + Math.cos(i * .43) * .46);
      link.rotation.set((i % 2) * 1.57, -.2, .31);
      link.scale.setScalar(bind);
    });
    animateMaterial(chainMaterial, f.seconds, bind * f.fade);
  }, 'implosion');
}

function markPin(stage: EffectStage, event: FullScreenVfxEvent) {
  const [target] = cards(stage, 1, color(0x593121));
  const pin = rig(stage);
  metal(pin, new T.ConeGeometry(.16, .83, 6)).rotation.z = Math.PI;
  at(surface(pin, new T.OctahedronGeometry(.35), 'shield'), 0, .45, 0);
  const locator = ring(stage, 1.14, .058, 4);
  const wake = flashWave(stage, .42, .26, 5.9);

  const brackets=heroSurface(stage,mergeVfxPieces([-1,1].map(side=>
    foldedSpire(1.25,.28,side).rotateZ(side*.72).translate(.52+side*1.21,-.26,.43)
  )),'shield',color(0xbd7532),color(0xffb55b));
  return act(stage, event, .42, [-.95, -.82, .20, 1.46, -1.18], f => {

    const brace=phase(f.t,.08,.49);
    brackets.rotation.set(.17,.59-brace*.62,-.09);
    brackets.scale.setScalar(.47+brace*.64);
    layer(brackets,f,pulse(f.t,.14,.47,.91)*.87);
    const strike = phase(f.t, .11, .43);
    target.position.set(.52, -.15 - f.punch * .15, .68);
    target.rotation.set(-.21, .45 - strike * .51, -.16 + f.punch * .25);
    target.scale.setScalar(1.65);
    shine(target, f, phase(f.t, 0, .18));
    pin.world.position.set(.52, lerp(3.7, .48, strike), lerp(-1.6, 1.34, strike));
    pin.world.rotation.set(-.5 * (1 - strike), -f.seconds, -.33 * (1 - strike));
    pin.world.scale.setScalar(f.fade * phase(f.t, .03, .17));
    locator.position.copy(target.position);
    locator.position.z += .2;
    locator.rotation.set(.2, -.43, f.t + .79);
    locator.scale.setScalar(.62 + strike * .47);
    shine(locator, f, strike * .86);
    wake(f);
  }, 'burst');
}

function icePrison(stage: EffectStage, event: FullScreenVfxEvent) {
  const [prisoner] = cards(stage, 1, color(0x3668ad));
  const ice = Array.from({ length: 8 }, (_, i) => {
    const a = i * TAU / 8;
    const pillar = surface(stage, new T.CylinderGeometry(0, .42, 2.1 + (i % 3) * .47, 5), 'shield');
    pillar.material.blending = T.AdditiveBlending;
    pillar.material.depthWrite = false;
    return { a, pillar };
  });
  const base = at(ring(stage, 1.78, .065, 6), 0, -1.19, .47);
  base.rotation.x = -Math.PI / 2;
  return act(stage, event, .39, [.59, 1.34, .14, 1.41, 1.30], f => {
    const close = phase(f.t, .16, .62);
    prisoner.position.set(0, .12, .47);
    prisoner.rotation.set(.04, -.45 + close * .43, .12);
    prisoner.scale.setScalar(1.31);
    shine(prisoner, f, .8);
    ice.forEach(({ a, pillar }, i) => {
      const grow = phase(f.t, .09 + (i % 4) * .052, .49 + (i % 4) * .04);
      const r = 1.93 - close * .99;
      pillar.position.set(Math.cos(a) * r, -1.52 + grow * 1.35, .47 + Math.sin(a) * r);
      pillar.rotation.set(Math.sin(a) * -.32, a, Math.cos(a) * .39);
      pillar.scale.set(.75 + .38 * grow, grow + .002, 1);
      shine(pillar, f, grow * (.74 + f.punch * .23));
    });
    base.scale.setScalar(.6 + close * .52);
    shine(base, f, phase(f.t, .07, .27));
  }, 'burst');
}

function toxicCloud(stage: EffectStage, event: FullScreenVfxEvent) {
  const vessel = rig(stage);
  metal(vessel, new T.LatheGeometry([
    new T.Vector2(.37, -.6), new T.Vector2(.83, -.40), new T.Vector2(.97, .40),
    new T.Vector2(.77, .61), new T.Vector2(.70, .55), new T.Vector2(.72, .12),
  ], 30), color(0x45473e));
  const fumes = Array.from({ length: 7 }, () => surface(stage, new T.SphereGeometry(.77, 24, 16), 'corona', color(0x498522), color(0xc6f957)));
  const victims = cards(stage, 2, color(0x565463));
  return act(stage, event, .43, [-1.20, -.72, -.12, 1.05, -.87], f => {
    vessel.world.position.set(0, -.96, -.13);
    vessel.world.rotation.y = .4 + f.t * 1.1;
    vessel.world.scale.setScalar(1.28 * f.fade);
    fumes.forEach((cloud, i) => {
      const age = phase(f.t, .15 + i * .05, .62 + i * .038), a = i * 2.4 + age * 3.8;
      cloud.position.set(Math.cos(a) * age * (1.1 + i * .30), -.47 + age * (2.9 - i * .18), Math.sin(a) * age * 1.93 + age);
      cloud.scale.set(1.4 * age + .11, age * 1.03 + .08, age + .1);
      shine(cloud, f, age * .85 * (1 - phase(f.t, .74, 1)));
    });
    victims.forEach((card, i) => {
      const burn = phase(f.t, .43 + .07 * i, .81 + .08 * i);
      card.position.set((2 * i - 1) * (1.66 + burn * .66), .16 + burn * 1.51, .32 + burn * 1.6);
      card.rotation.set(burn, burn * 4, (i - .5) * .53);
      shine(card, f, .94, -.15 + burn * 1.23);
    });
  }, 'burst');
}

function spotlightReveal(stage: EffectStage, event: FullScreenVfxEvent) {
  const reveal = cards(stage, 5, color(0x57437b));
  const lens = at(surface(stage, new T.OctahedronGeometry(.44), 'shield'), -1.5, 2.7, -.17);
  const cone = surface(stage, new T.ConeGeometry(2.1, 4.2, 24, 1, true), 'glow', color(0xd58020), color(0xffec8f));
  const target = ring(stage, 1.20, .04);
  target.rotation.x = -Math.PI / 2;
  return act(stage, event, .46, [1.62, -.82, .13, 1.18, .78], f => {
    const scan = phase(f.t, .13, .74);
    lens.position.x = -3.12 + scan * 6.24;
    lens.rotation.set(f.t * 1.6, f.seconds * 2.2, scan * .43);
    cone.position.set(lens.position.x, .53, .08);
    cone.rotation.z = .29 - scan * .58;
    target.position.set(lens.position.x * .65, -1.43, .60);
    shine(lens, f, .88);
    shine(cone, f, pulse(f.t, .08, .45, .93) * .60);
    shine(target, f, pulse(f.t, .14, .46, .92));
    reveal.forEach((card, i) => {
      const turn = phase(scan, i * .145, .24 + i * .145);
      fan(card, i, 5, 1.44, -.44, 1.20);
      card.rotation.y += (1 - turn) * 2.67;
      card.scale.setScalar(1.33);
      shine(card, f, .44 + turn * .56);
    });
  });
}

function metalJaws(stage: EffectStage, event: FullScreenVfxEvent) {
  const shell = groupJaws(stage);
  const [prize, loss] = cards(stage, 2);
  const latch = sigil(stage);

  const teeth=sparksAndFragments(stage,event.id+344,21,[0,-.15,1.17],[7.3,4.1,7.1]);
  const fangs=[-1,1].map(side=>sweptRibbon(stage,[[side*3.81,1.72,-1.46],[side*2.82,.84,-.26],[side*1.67,.38,.83],[side*.28,-.14,1.72]],.48,side*2.09));
  return act(stage, event, .43, [.75, -.81, -.26, 1.54, -.66], f => {

    const snap=phase(f.t,.34,.78);
    fangs.forEach((fang,i)=>layer(fang,f,pulse(f.t,.20+i*.043,.44,.86)*1.24,phase(f.t,.20,.57)*1.38));
    teeth(f,snap,.85);
    const bite = phase(f.t, .31, .46), react = phase(f.t, .48, .89);
    shell.trap.world.position.set(0, -.19, .75 + bite * .61);
    shell.trap.world.rotation.set(.36, -.54 + bite * .95, -.5 * (1 - bite));
    shell.trap.world.scale.setScalar((.82 + bite * .72) * f.fade);
    shell.jaws.forEach((jaw, i) => { jaw.world.rotation.x = (2 * i - 1) * (1 - bite) * 1.31; });
    prize.position.set(-1.16 - react * 2.58, .21 + react * 1.09, .51 + react * 3);
    prize.rotation.set(.13, react * 4.0, -.21);
    loss.position.set(1.33 - bite * 1.33, .12, .38);
    loss.rotation.set(.13, bite * 2.8, .21 - bite);
    shine(prize, f, phase(f.t, .035, .18));
    shine(loss, f, .93, -.18 + react * 1.28);
    latch.position.set(0, 0, -.30);
    latch.rotation.z = f.t * 1.12;
    shine(latch, f, pulse(f.t, .20, .42, .80));
  }, 'burst');
}

function groupJaws(stage: EffectStage) {
  const trap = rig(stage);
  const jaws = [-1, 1].map(side => {
    const jaw = rig(trap);
    const base = metal(jaw, new T.TorusGeometry(1.44, .122, 9, 28, Math.PI), color(0x725c96));
    base.rotation.z = side < 0 ? Math.PI : 0;
    for (let i = 0; i < 8; i++) {
      const a = (i + .5) * Math.PI / 8 + base.rotation.z;
      const tooth = at(metal(jaw, new T.ConeGeometry(.12, .39, 4), color(0xbfaedd)), Math.cos(a) * 1.35, Math.sin(a) * 1.35, .07);
      tooth.rotation.z = a + Math.PI / 2;
    }
    return jaw;
  });
  return { trap, jaws };
}

function portalSwap(stage: EffectStage, event: FullScreenVfxEvent) {
  const gates = [-1, 1].map((side, i) => {
    const tint = i ? stage.secondary : stage.primary;
    const gate = at(ring({ ...stage, primary: tint }, 1.21, .092, i ? 7 : 5), side * 2.38, side * .55, side * .89);
    const pool = at(halo(stage, 3.51, tint), side * 2.38, side * .55, side * .89 - .11);
    const hand = cards(stage, 3 + i, tint);
    return { side, gate, pool, hand };
  });
  const bridge = tube(stage, path([-2.38, -.55, -.89], [-.77, -2.82, .21], [.65, 3.3, .04], [2.38, .55, .89]));
  return act(stage, event, .47, [-1.68, .63, .23, 1.08, 1.37], f => {
    const transfer = phase(f.t, .23, .74);
    gates.forEach(({ side, gate, pool, hand }, i) => {
      gate.rotation.set(side * .2, side * -.57 + transfer * side * .66, f.seconds * side * 1.5);
      gate.scale.setScalar(.71 + phase(f.t, .03, .28) * .55);
      pool.rotation.copy(gate.rotation);
      shine(gate, f, .97 * phase(f.t, .02, .22));
      shine(pool, f, .54 * pulse(f.t, .12, .46, .91));
      hand.forEach((card, j) => {
        const pass = phase(f.t, .18 + j * .065 + i * .04, .56 + j * .059 + i * .04);
        card.position.set(side * 2.38 * (1 - 2 * pass), side * .55 * (1 - 2 * pass) + Math.sin(pass * TAU + j) * .4,
          side * .89 * (1 - 2 * pass) + .5 * Math.sin(pass * Math.PI) + j * .18);
        card.rotation.set(.15 + pass * .72, pass * TAU, side * .24 + j * .14);
        shine(card, f, phase(f.t, .06, .22) * (.32 + .67 * Math.abs(pass - .5) * 2));
      });
    });
    shine(bridge, f, pulse(f.t, .19, .48, .88));
  }, 'slash');
}

function twinFuseWipe(stage: EffectStage, event: FullScreenVfxEvent) {
  const bombs = [-1, 1].map(() => orbBomb(stage));
  const fireballs = [-1, 1].map(() => star(stage, 1.01, color(0xff4337)));
  const link = bolt(stage, [-2.45, .33, .78], [2.45, .33, 1.23], event.id, .104);
  const remnants = cards(stage, 8, color(0x79436a));
  const wave = flashWave(stage, .43, .65, 10.1);
  return act(stage, event, .42, [.47, -.58, -.21, 1.53, .92], f => {
    bombs.forEach((bomb, i) => {
      const side = 2 * i - 1, strike = phase(f.t, .41 + i * .075, .73 + i * .076);
      bomb.world.position.set(side * (2.45 - f.t * .41), -.52 + .23 * Math.sin(f.t * 4), .74 + i * .47);
      bomb.world.rotation.y = side * f.t * 1.95;
      bomb.world.scale.setScalar(Math.max(.001, (1 - strike) * f.fade));
      shine(bomb.spark, f, 1 - strike);
      fireballs[i].position.copy(bomb.world.position);
      fireballs[i].scale.setScalar(.17 + strike * 2.42);
      fireballs[i].rotation.z = f.seconds * (i ? 1.6 : -1.9);
      shine(fireballs[i], f, pulse(f.t, .41 + i * .075, .53 + i * .075, .86 + i * .074));
    });
    shine(link, f, pulse(f.t, .18, .44, .66));
    remnants.forEach((card, i) => {
      const side = i < 4 ? -1 : 1, burn = phase(f.t, .43 + i * .022, .72 + i * .023);
      card.position.set(side * (1.34 + (i % 4) * .39 + burn * 1.67), -.85 + burn * (i % 4 + .4), .21 + burn * 3.1);
      card.rotation.set(burn * 3, burn * (3.9 + i * .33), side * .4);
      shine(card, f, phase(f.t, .01, .20), -.15 + burn * 1.24);
    });
    wave(f);
  }, 'burst');
}

function bloodMoonPulse(stage: EffectStage, event: FullScreenVfxEvent) {
  const moon = at(star(stage, 1.18, color(0xc91438)), 0, .91, -1.65);
  const scythe = cut(stage, 3.8, .65, 2.65, 4.36);
  const blades = [ring(stage, 1.4, .075), ring(stage, 1.7, .057, 64)];
  const victims = cards(stage, 4);
  const wake = flashWave(stage, .49, -.44, 9.8);
  return act(stage, event, .48, [-.76, 1.16, .24, 1.63, -.73], f => {
    const rise = phase(f.t, .03, .40);
    moon.scale.setScalar(.55 + rise * .79 + f.punch * .24);
    moon.rotation.y = f.seconds * .83;
    shine(moon, f, rise * .92);
    blades.forEach((ring, i) => {
      const rip = phase(f.t, .40 + i * .09, .9 + i * .06);
      ring.rotation.set(.57 - i * .63, -.42 + f.t * .7, i * .78);
      ring.position.y = .91 - rip * .6;
      ring.position.z = -1.60 + rip * 4.2;
      ring.scale.setScalar(.91 + rip * 3.1);
      shine(ring, f, pulse(f.t, .37 + i * .07, .50 + i * .08, .90 + i * .06));
    });
    scythe.position.set(.7, -.4, .12 + rise * 1.21);
    scythe.rotation.set(.23, -.47, .77 - f.t);
    shine(scythe, f, pulse(f.t, .32, .49, .84), phase(f.t, .32, .66) * 1.29);
    victims.forEach((card, i) => {
      const crumble = phase(f.t, .46 + i * .035, .77 + i * .032);
      fan(card, i, 4, 1.38, -.9, 1.11);
      card.rotation.z += (i - 1.5) * crumble * .52;
      card.position.z += crumble * 1.2;
      shine(card, f, .93, -.17 + crumble * 1.24);
    });
    wake(f);
  }, 'burst');
}

function eclipseAllBlind(stage: EffectStage, event: FullScreenVfxEvent) {
  const corona = ring({ ...stage, primary: color(0xb4adff), secondary: color(0x8872ff) }, 1.43, .073, 104);
  const dark = metal(stage, new T.SphereGeometry(1.31, 44, 28), color(0x0b0a1b));
  dark.material.emissiveIntensity = .02;
  const loom = at(halo(stage, 9.0, color(0x4433d5)), 0, .62, -2.43);
  const blackouts = cards(stage, 6, color(0x2e2547));

  const penumbra=heroSurface(stage,createPolarRingGeometry(.73,1.0,88,9,.14).rotateX(Math.PI/2),'seam',color(0x5548ac),color(0xb5a3f0));
  const shrouds=[-1,1].map(side=>sweptRibbon({ ...stage, secondary:color(0xa58ee8) },
    [[side*5.21,1.82,-1.89],[side*2.46,1.42,.11],[side*.38,.12,1.07],[-side*4.1,-1.24,2.37]],.55,side*2.1));
  return act(stage, event, .46, [1.02, .77, -.075, 1.10, -.72], f => {

    const pass=phase(f.t,.12,.65);
    penumbra.position.set(0,.61,-1.24);
    penumbra.scale.setScalar(1.39+pass*.92);
    penumbra.rotation.y=.16-pass*.47;
    layer(penumbra,f,pulse(f.t,.08,.52,.99)*.90);
    shrouds.forEach((fold,i)=>layer(fold,f,pulse(f.t,.21+i*.052,.48,.94)*.73,pass*1.36));
    const align = phase(f.t, .08, .55);
    dark.position.set(2.36 * (1 - align), .61, -.64);
    dark.scale.setScalar((.63 + align * .52) * f.fade);
    corona.position.set(0, .61, -1.25);
    corona.rotation.y = .18 - align * .21;
    corona.scale.setScalar(.90 + align * .25 + f.punch * .12);
    shine(corona, f, .60 + align * .49);
    shine(loom, f, .24 + align * .47 + f.punch * .43);
    blackouts.forEach((card, i) => {
      const flip = phase(f.t, .29 + i * .052, .53 + i * .055);
      const a = i * TAU / 6;
      card.position.set(Math.cos(a) * 3.3, .04 + Math.sin(a) * 1.95, .19 + flip * 2);
      card.rotation.set(.13, flip * Math.PI + Math.cos(a) * .67, a * .22);
      shine(card, f, (.78 - .56 * flip) * phase(f.t, .02, .21));
    });
  }, 'implosion');
}

function catomicRise(stage: EffectStage, event: FullScreenVfxEvent) {
  const cue = .40;
  const arsenal = Array.from({ length: 5 }, () => orbBomb(stage));
  const column = heroSurface(stage, cloudColumn(false), 'billow', color(0xf05c22), color(0xffd172));
  const cap = heroSurface(stage, cloudColumn(true), 'billow', color(0xc04736), color(0xffa637));
  const dome = heroSurface(stage, createEnergyDomeGeometry(1,48,22), 'billow', color(0xe53821), color(0xffd4a0));
  column.material.side = cap.material.side = dome.material.side = T.DoubleSide;
  column.material.blending = cap.material.blending = T.NormalBlending;
  column.renderOrder = cap.renderOrder = 4;
  const floor = at(heroSurface(stage, createPolarRingGeometry(.71,1.0,76,9,.22), 'seam'), 0, -1.62, .46);
  at(chiseledMesh(stage, sculptProfile([[0,-.16],[1.67,-.16],[1.88,-.06],[1.84,.06],[1.49,.07],[1.33,.19],[0,.19]],12),
    color(0x44303d)), 0, -1.80, .44);
  const strokes = [-1,1].map(side => sweptRibbon(stage,
    [[0,-1.57,.19],[side*1.67,-1.41,.42],[side*2.64,-.91,1.57],[side*4.35,-.57,3.39]], .54, side*1.8));
  const haze = rollingSmoke(stage,event.id+601,16,color(0xe67b42),color(0x8e4350));
  const chips = sparksAndFragments(stage,event.id+873,37,[0,-1.37,.45],[6.6,3.9,7.5],true);
  return act(stage, event, cue, [.76, 1.02, -.15, 1.08, .92], f => {
    const draw = phase(f.t,.02,cue);
    const rising = phase(f.t,cue,.92);
    const plume = phase(f.t,cue,.75);
    const flare = phase(f.t,cue,.57);
    const cooling = 1-phase(f.t,.70,.96);
    column.position.set(-.18,-.85+plume*1.13,1.05);
    column.scale.set(.36+flare*.70,.43+plume*1.54,.48+plume*.48);
    column.rotation.y = f.seconds*.62;
    cap.position.set(-.19,-.43+Math.sqrt(plume)*2.56,1.09);
    cap.scale.set(.43+plume*1.52,.32+plume*.79,.55+plume*.64);
    cap.rotation.y = -f.seconds*.52;
    dome.position.set(0,-1.52,.42);
    dome.scale.set(.48+flare*5.41,.22+flare*2.17,.43+flare*4.48);
    floor.scale.setScalar(.60+flare*6.70+rising*.80);
    layer(column,f,(.81*flare+f.impact*.25)*cooling);
    layer(cap,f,flare*.94*cooling);
    layer(dome,f,flare*(1-plume)*.62);
    layer(floor,f,draw*.36*(1-flare)+flare*cooling*1.12);
    strokes.forEach((stroke,i) => layer(stroke,f,flare*cooling*(1.11+i*.2),flare*1.33));
    arsenal.forEach((bomb, i) => {
      const wind = phase(f.t,.04+i*.037,cue);
      const u = phase(f.t,cue+i*.035,.63+i*.052);
      const offset = (i-2)*1.03;
      bomb.world.position.set(offset*(1-.81*wind+u*1.28),-1.25+u*(4.35+i*.22),-.50+u*(i*.42+.93));
      bomb.world.rotation.set(u*1.7,(i*.71+u*3.1),-.16+u*.68);
      bomb.world.scale.setScalar((.52+u*.23)*(1-phase(u,.79,1))*f.fade);
      shine(bomb.spark,f,(.62+.28*f.telegraph)*(1-phase(u,.82,1)));
    });
    haze(f,rising,flare*cooling,0,-1.49,.48,3.51);
    chips(f,rising,1);
  }, 'burst');
}

function burnDeck50(stage: EffectStage, event: FullScreenVfxEvent) {
  const stack = cards(stage, 10, color(0xa84425));
  const wings = attach(stage, makePhoenixWings(effectMaterial('slash', color(0xfb5318), color(0xffee95))));
  const feathers = wings.children.flatMap(wing => wing.children) as Surface[];
  const heat = at(star(stage, .93, color(0xe95527)), 0, -.48, -.20);
  const fire = at(halo(stage, 13, color(0xff4317)), 0, .14, -1.02);
  return act(stage, event, .47, [-.83, -.38, .22, 1.64, -.73], f => {
    const flare = phase(f.t, .12, .55);
    wings.position.set(0, .34 + flare * .81, -.60);
    wings.scale.set(1.02 + flare * 1.38, .70 + flare, 1);
    wings.rotation.y = -.43 + flare * .54;
    wings.children.forEach((wing, i) => { wing.rotation.y = (i ? 1 : -1) * Math.sin(f.t * 11) * .54; });
    feathers.forEach(feather => shine(feather, f, pulse(f.t, .10, .48, .96), flare * 1.39));
    heat.scale.set(.45 + flare * .52, .38 + flare * 1.53, .54 + flare * .38);
    heat.rotation.y = f.seconds * 1.7;
    shine(heat, f, pulse(f.t, .18, .48, .82));
    shine(fire, f, flare * .42 + f.punch * .65);
    stack.forEach((card, i) => {
      const cull = i >= 5 ? phase(f.t, .36 + (i - 5) * .041, .69 + (i - 5) * .047) : 0;
      const open = phase(f.t, .04 + i * .025, .34 + i * .025);
      card.position.set((i % 5 - 2) * .94 * open, -.82 + (i >= 5 ? .71 + cull * 1.57 : .10 * i), .29 + .10 * i + cull * 1.74);
      card.rotation.set(-.54 * (1 - open) + cull * .81, (i - 4.5) * .16 + cull * 3.20, (i % 5 - 2) * -.12);
      shine(card, f, open, -.16 + cull * 1.27);
    });
  }, 'burst');
}

function hourglassPulse(stage: EffectStage, event: FullScreenVfxEvent) {
  const hourglass = rig(stage);
  for (const y of [-1.21, 1.21]) at(metal(hourglass, new T.CylinderGeometry(.9, .9, .16, 28), color(0xa9692c)), 0, y, 0);
  const cones = [-1, 1].map(side => {
    const glass = at(surface(hourglass, new T.ConeGeometry(.83, 1.14, 32, 1, true), 'shield', color(0xb79156)), 0, side * .60, 0);
    glass.material.blending = T.AdditiveBlending;
    glass.material.depthWrite = false;
    glass.rotation.z = side > 0 ? Math.PI : 0;
    return glass;
  });
  const sand = Array.from({ length: 26 }, (_, i) => {
    const grain = metal(hourglass, new T.TetrahedronGeometry(.023 + i % 4 * .010), color(0xffbe45));
    grain.material.emissiveIntensity = .74;
    return grain;
  });
  const beats = [.29, .49, .68].map((cue, i) => flashWave(stage, cue, .34 * (i - 1), 7.8 + i));
  return act(stage, event, .48, [-.48, -.93, .12, 1.34, -1.45], f => {
    const turn = phase(f.t, .30, .71);
    hourglass.world.position.set(0, .04, .80 + f.punch * .48);
    hourglass.world.rotation.set(.25, -.8 + f.t * 1.51, turn * Math.PI);
    hourglass.world.scale.setScalar((.81 + .40 * phase(f.t, .02, .38)) * f.fade);
    cones.forEach(glass => shine(glass, f, .54 + f.punch * .36));
    sand.forEach((grain, i) => {
      const fall = (f.t * 2.33 + i / sand.length) % 1;
      const a = i * 2.4 + fall * 1.11, r = .03 + .3 * Math.abs(2 * fall - 1);
      grain.position.set(Math.cos(a) * r, 1.13 - fall * 2.19, Math.sin(a) * r);
      grain.rotation.y = fall * 5.12;
    });
    beats.forEach(wave => wave(f));
  }, 'burst');
}

function terrain(stage: EffectStage, columns: number, rows: number, tint: T.Color) {
  const shape = new T.CylinderGeometry(.68, .53, .33, 6);
  return Array.from({ length: columns * rows }, (_, i) => {
    const x = (i % columns - (columns - 1) / 2) * 1.22;
    const z = (Math.floor(i / columns) - (rows - 1) / 2) * 1.17;
    const tile = metal(stage, shape, tint.clone().multiplyScalar(.70 + .31 * (i % 4) / 3));
    return { tile, x, z };
  });
}

function scorchEnv(stage: EffectStage, event: FullScreenVfxEvent) {
  const ground = terrain(stage, 7, 3, color(0xa76b34));
  const solar = at(star(stage, 1.08, color(0xffaa33)), .29, 2.32, -1.77);
  const ray = beam(stage, [.29, 2.66, -1.77], [0, -1.42, .60], .35, color(0xff541e));
  const scorch = ring(stage, 2.07, .083);
  scorch.rotation.x = -Math.PI / 2;
  const horizon = at(halo(stage, 12, color(0xcd511e)), .16, -.86, -.49);
  return act(stage, event, .40, [1.39, 1.33, .19, 1.34, 1.43], f => {
    const burn = phase(f.t, .33, .74);
    solar.scale.setScalar(.72 + phase(f.t, .04, .36) * .42);
    solar.rotation.y = f.seconds * .59;
    shine(solar, f, .94);
    ray(f, 0, phase(f.t, .20, .43), pulse(f.t, .17, .42, .81));
    ground.forEach(({ tile, x, z }, i) => {
      const crack = phase(f.t, .36 + Math.abs(x) * .038, .73 + Math.abs(z) * .038);
      tile.position.set(x * (1 + .21 * crack), -1.42 + Math.sin(crack * Math.PI) * (.31 + (i % 5) * .16) - crack * .79, z + .45 * crack);
      tile.rotation.set(crack * Math.cos(i) * .87, i % 2 * .3 + crack, crack * Math.sin(i) * .96);
      tile.material.emissiveIntensity = .22 + .68 * Math.sin(crack * Math.PI);
      tile.scale.setScalar(f.fade);
    });
    scorch.position.set(0, -1.17 + burn * .17, .60);
    scorch.scale.setScalar(.2 + 2.9 * burn);
    shine(scorch, f, pulse(f.t, .38, .56, .99));
    shine(horizon, f, .23 + f.punch * .88);
  }, 'burst');
}

function moonfallDrop(stage: EffectStage, event: FullScreenVfxEvent) {
  const impact = at(ring(stage, 1.37, .093, 50), 0, -1.40, .82);
  impact.rotation.x = -Math.PI / 2;
  const moon = star(stage, 1.51, color(0x7b66ff));
  const corona = surface(stage, new T.SphereGeometry(1.78, 38, 24), 'corona', color(0xa15bff));
  const landing = path([-4.30, 4.87, -5.98], [-2.38, 3.32, -2.88], [-.79, 1.46, .49], [0, -1.18, 1.47]);
  const tail = tube(stage, landing, .17);
  const chips = terrain(stage, 4, 2, color(0x45396c));
  const random = seededRandom(event.id + 207);
  const drift = chips.map(() => ({ height: .45 + random() * 2, forward: .55 + random() * 2.1, spin: 2.1 + random() * 5 }));
  const rebound = flashWave(stage, .49, .60, 10.6);
  return act(stage, event, .49, [-1.72, -.94, -.26, 1.46, -.89], f => {
    const drop = phase(f.t, .09, .51), blast = phase(f.t, .49, .91);
    landing.getPoint(drop, moon.position);
    moon.rotation.set(f.t * 1.38, f.seconds, -.35);
    moon.scale.setScalar((.66 + .43 * drop) * (1 - .76 * blast));
    corona.position.copy(moon.position);
    corona.scale.copy(moon.scale).multiplyScalar(1.11 + blast);
    corona.rotation.copy(moon.rotation);
    shine(moon, f, pulse(f.t, .02, .47, .69));
    shine(corona, f, pulse(f.t, .07, .53, .94));
    shine(tail, f, pulse(f.t, .12, .45, .72));
    impact.scale.setScalar(.69 + blast * 2.31);
    shine(impact, f, .42 + f.punch * .67);
    chips.forEach(({ tile, x, z }, i) => {
      const motion = drift[i];
      tile.position.set(x * (1 + 2.2 * blast), -1.29 + blast * 1.09 + Math.sin(Math.PI * blast) * motion.height, z + blast * motion.forward);
      tile.rotation.set(blast * motion.spin, i + blast * 5, blast * (i - 4) * .86);
      tile.scale.setScalar(f.fade * (.62 - blast * .32));
    });
    rebound(f);
  }, 'burst');
}

function supremeOrder(stage: EffectStage, event: FullScreenVfxEvent) {
  const medallion = attach(stage, makeCoin(color(0x986521), color(0xffe1a2)));
  const stele = at(metal(stage, bevelBlock(1.28, 2.86, .34), color(0x535d7e)), 0, -.43, -.60);
  const layers = [sigil(stage), sigil(stage), ring(stage, 2.08, .058, 8)];

  const steleFace = heroSurface(stage,carvedLens(1.62,8,.33),'shield',color(0x616984),color(0xffd47d));
  steleFace.material.blending=T.AdditiveBlending;
  steleFace.material.depthWrite=false;
  const blades = heroSurface(stage,mergeVfxPieces(Array.from({length:8},(_,i)=>{
    const a=i*TAU/8;
    return foldedSpire(.99,.25,i).rotateZ(a).translate(Math.sin(-a)*1.79,Math.cos(a)*1.79,-.92);
  })),'shield',color(0xad832d),color(0xffdf9e));
  return act(stage, event, .45, [.64, 1.40, -.085, 1.42, 1.44], f => {

    const decree=phase(f.t,.14,.62);
    steleFace.position.set(0,.30,-.25);
    steleFace.rotation.set(.16,-.70+decree*.72,.39);
    steleFace.scale.setScalar(.52+decree*.57);
    layer(steleFace,f,decree*.70);
    blades.rotation.y=.54-decree*.74;
    blades.rotation.z=f.seconds*.36;
    blades.scale.setScalar(.65+decree*.56);
    layer(blades,f,pulse(f.t,.15,.46,.98));
    const rise = phase(f.t, .09, .49);
    medallion.position.set(0, -.85 + rise * 1.76, .65 + rise * .49);
    medallion.rotation.set(.24, -.93 + rise * TAU, .31 - rise * .31);
    medallion.scale.setScalar((.64 + rise * .69) * f.fade);
    stele.rotation.y = rise * .52;
    stele.scale.setScalar((.72 + rise * .37) * f.fade);
    layers.forEach((layer, i) => {
      const open = phase(f.t, .14 + i * .065, .48 + i * .066);
      layer.position.set(0, .18 + rise * .43, -.78 + i * .45);
      layer.rotation.set(i * .24, -.39 + i * .28, f.seconds * (i % 2 ? -1.04 : .76));
      layer.scale.setScalar(.59 + open * (.62 + i * .31));
      shine(layer, f, open * (.76 + f.punch * .27));
    });
  });
}

function equalizeScales(stage: EffectStage, event: FullScreenVfxEvent) {
  const balance = rig(stage);
  const pole = at(metal(balance, new T.CylinderGeometry(.16, .30, 2.5, 8), color(0x947088)), 0, -.48, 0);
  const lever = rig(balance);
  at(metal(lever, bevelBlock(4.81, .16, .25)), 0, .66, 0);
  const stacks = [-1, 1].map((side, i) => {
    const plate = at(metal(lever, new T.CylinderGeometry(.74, .65, .15, 24)), side * 1.99, .37, 0);
    const hand = cards(lever, i ? 4 : 2, i ? color(0x983a75) : stage.primary);
    return { side, plate, hand };
  });
  const balanceLight = at(halo(stage, 7.6, color(0xa6478f)), 0, .21, -.64);
  return act(stage, event, .48, [.69, -.48, .135, 1.05, -.99], f => {
    const reset = phase(f.t, .37, .71);
    balance.world.position.set(0, -.24, .40);
    balance.world.rotation.set(.22, -.38 + f.t * .7, -.035);
    balance.world.scale.setScalar((.70 + .35 * phase(f.t, .03, .26)) * f.fade);
    pole.material.emissiveIntensity = .30 + f.punch * .63;
    lever.world.rotation.z = -.37 * (1 - reset) + Math.sin(reset * Math.PI) * .17;
    stacks.forEach(({ side, plate, hand }) => {
      plate.material.emissiveIntensity = .29 + reset * .65;
      hand.forEach((card, i) => {
        const burn = i < 2 ? 0 : phase(f.t, .39 + i * .04, .70 + i * .04);
        card.position.set(side * 1.99, .50 + i * .088 + burn * 1.67, .025);
        card.rotation.set(-1.57 + burn * 1.20, burn * 4.4, side * .17);
        shine(card, f, .93, -.15 + 1.24 * burn);
      });
    });
    shine(balanceLight, f, .22 + reset * .42);
  }, 'slash');
}

function forbiddenSeal(stage: EffectStage, event: FullScreenVfxEvent) {
  const plate = rig(stage);
  const slab = metal(plate, new T.CylinderGeometry(1.47, 1.55, .27, 8), color(0x55253d));
  slab.rotation.x = Math.PI / 2;
  const seal = at(sigil(plate), 0, 0, .18);
  const [card] = cards(stage, 1, color(0x743050));
  const pillars = [-1, 1].map(side => beam(stage, [side * 2.45, -1.76, .05], [side * 1.56, 3.14, .17], .058));
  const bang = flashWave(stage, .43, -.14, 7.7);

  const tablet=chiseledMesh(plate,sculptProfile([[0,-.25],[1.24,-.25],[1.54,-.13],[1.60,.06],[1.38,.15],[1.43,.22],[1.29,.29],[0,.29]],8).rotateX(Math.PI/2),color(0x764159));
  tablet.position.z=-.14;
  const splinters=sparksAndFragments(stage,event.id+202,32,[0,-.14,1.19],[7.8,5.2,9],true);
  return act(stage, event, .43, [.63, -.85, -.20, 1.61, .96], f => {

    const fresh=phase(f.t,.44,.79);
    tablet.material.emissiveIntensity=.28+f.impact*1.17;
    splinters(f,fresh,1);
    const drop = phase(f.t, .09, .44), fadeOut = phase(f.t, .43, .69);
    card.position.set(0, -.21, .63);
    card.rotation.set(.05, -.23, .09);
    card.scale.setScalar(1.70);
    shine(card, f, (1 - fadeOut) * phase(f.t, .02, .15));
    plate.world.position.set(0, 3.72 * (1 - drop), -.78 + drop * 1.79);
    plate.world.rotation.set(.78 * (1 - drop), -.82 + drop * .67, -.57 + drop * .66);
    plate.world.scale.setScalar((.57 + drop * .65) * f.fade);
    shine(seal, f, drop * .71 + f.punch * .7);
    pillars.forEach(ray => ray(f, 0, drop, pulse(f.t, .28, .48, .89)));
    bang(f);
  }, 'burst');
}

function tributeBeams(stage: EffectStage, event: FullScreenVfxEvent) {
  const shrine = at(metal(stage, new T.CylinderGeometry(1.27, 1.64, .39, 6), color(0x957031)), 0, -1.36, -.42);
  const core = at(star(stage, .54, color(0xffae30)), 0, .31, -.45);
  const tribute = cards(stage, 6);
  const channels = tribute.map((_, i) => {
    const a = i * TAU / 6 + .23;
    const start: Vec = [Math.cos(a) * 5.19, Math.sin(a) * 2.52, -3.04 + (i % 3) * 1.16];
    return { route: path(start, [start[0] * .75, start[1] * 1.10, 1.58], [0, 1.94, 1.22], [0, .36, -.45]),
      ray: beam(stage, start, [0, .36, -.45], .041 + i * .006) };
  });
  return act(stage, event, .47, [1.53, .97, -.17, 1.11, -.94], f => {
    const absorb = phase(f.t, .16, .64);
    shrine.rotation.y = f.t * .91;
    shrine.scale.setScalar((.85 + absorb * .37) * f.fade);
    core.scale.setScalar(.54 + absorb * 1.35 + f.punch * .32);
    core.rotation.y = f.seconds * 1.41;
    shine(core, f, .48 + absorb * .51);
    channels.forEach(({ route, ray }, i) => {
      const start = .10 + i * .062, u = phase(f.t, start, start + .46);
      const card = tribute[i];
      route.getPoint(u, card.position);
      card.rotation.set(u * 1.19, i * .76 + u * 4.5, u);
      shine(card, f, phase(f.t, start, start + .12) * (1 - phase(u, .81, 1)));
      ray(f, Math.max(0, u - .41), u, pulse(f.t, start, start + .24, start + .49));
    });
  }, 'implosion');
}

function soulPurge(stage: EffectStage, event: FullScreenVfxEvent) {
  const bell = at(metal(stage, new T.LatheGeometry([
    new T.Vector2(.14, 1.02), new T.Vector2(.38, .83), new T.Vector2(.49, .47),
    new T.Vector2(.56, -.25), new T.Vector2(.76, -.62), new T.Vector2(.77, -.70), new T.Vector2(.65, -.69),
  ], 32), color(0x7d66a5)), 0, 1.20, -.40);
  const ghosts = Array.from({ length: 7 }, (_, i) => surface(stage, new T.OctahedronGeometry(.26 + (i % 3) * .071), 'shield', color(0xa95de3)));
  const waves = [.35, .48, .62].map((cue, i) => flashWave(stage, cue, (i - 1) * .54, 6.91 + i));

  const petals=[-1,0,1].map(i=>sweptRibbon({ ...stage, primary:color(0x9c51d9) },
    [[i*.22,.39,-.30],[i*1.43,-.02,.44],[i*2.21,1.35,.77],[i*3.88,2.57,2.28]],.45,(i+.20)*2.84));
  const miasma=rollingSmoke(stage,event.id+696,10,color(0xae81ef),color(0x583e70));
  return act(stage, event, .36, [-.99, -.73, .24, 1.23, 1.03], f => {

    const cleanse=phase(f.t,.32,.88);
    petals.forEach((petal,i)=>layer(petal,f,pulse(f.t,.29+i*.074,.50+i*.059,.97)*1.20,phase(f.t,.25+i*.055,.69)*1.39));
    miasma(f,cleanse,pulse(f.t,.34,.55,.97),0,-.45,.71,3.35);
    const release = phase(f.t, .31, .84);
    bell.rotation.set(.24 * Math.sin(f.t * 17) * (1 - release), -.45 + f.t * 1.17, .14 * Math.sin(f.t * 21));
    bell.scale.setScalar((.70 + phase(f.t, .01, .25) * .42) * f.fade);
    bell.material.emissiveIntensity = .38 + f.punch * .79;
    ghosts.forEach((ghost, i) => {
      const a = i * TAU / ghosts.length + f.t * 2.4;
      ghost.position.set(Math.cos(a) * (1.13 + release * 3.88), -.67 + release * (1.15 + i * .37),
        Math.sin(a) * (1.32 + release * 2.84));
      ghost.rotation.set(f.t * 3.2, a, i * .71);
      ghost.scale.set(.83, 1.56 - .62 * release, .69);
      shine(ghost, f, phase(f.t, .13, .35) * (1 - phase(release, .62, 1)));
    });
    waves.forEach(wave => wave(f));
  }, 'burst');
}

function undeadPact(stage: EffectStage, event: FullScreenVfxEvent) {
  const reliquary = rig(stage);
  const stone = metal(reliquary, new T.DodecahedronGeometry(.93), color(0x455c44));
  stone.scale.set(.93, 1.36, .6);
  const shield = surface(stage, new T.SphereGeometry(1.86, 42, 28, 0, TAU, 0, Math.PI * .67), 'shield', color(0x799822));
  shield.material.blending = T.AdditiveBlending;
  shield.material.depthWrite = false;
  const hands = [-1, 1].map(side => ({ side,
    palm: attach(stage, makePalm(effectMaterial('shield', color(0x475c69), color(0xccf754)))),
  }));
  const glyph = sigil(stage);
  return act(stage, event, .47, [.52, 1.25, .16, 1.31, -1.03], f => {
    const guard = phase(f.t, .18, .58);
    reliquary.world.position.set(0, -.49, -.2);
    reliquary.world.rotation.set(.16, -.63 + f.t * 1.32, -.12);
    reliquary.world.scale.setScalar((.63 + .46 * guard) * f.fade);
    shield.rotation.set(Math.PI / 2 - .23, -.40 + guard * .52, .04);
    shield.scale.setScalar(.41 + guard * 1.17);
    shield.position.z = .72;
    shine(shield, f, guard * (.46 + f.punch * .40));
    hands.forEach(({ side, palm }) => {
      palm.position.set(side * (2.67 - guard * 1.36), -.70 + guard * .49, .29 + guard * 1.01);
      palm.scale.set(side * (.51 + guard * .44), .65 + guard * .42, .94);
      palm.rotation.set(.2 + guard * .27, -.68 * side, .60 * side);
      shine(palm, f, guard * .80);
    });
    glyph.position.set(0, .2, -.83);
    glyph.rotation.set(.26, -.16, f.t * 1.21);
    glyph.scale.setScalar(.97 + guard * .61);
    shine(glyph, f, guard * .77);
  });
}

function decayArrows(stage: EffectStage, event: FullScreenVfxEvent) {
  const targets = cards(stage, 4, color(0x763440));
  const arrows = targets.map((_, i) => {
    const flight = path([-5.7 + i * 1.38, 2.2 + i * .44, -4.1], [-3 + i, 1.64, -1.88], [-2.3 + i * 1.5, .25, 1.59], [(i - 1.5) * 1.52, -.43, 1.82]);
    const arrow = rig(stage);
    const tip = at(surface(arrow, new T.ConeGeometry(.19, .57, 5), 'shield'), 0, .47, 0);
    const shaft = at(surface(arrow, new T.CylinderGeometry(.045, .066, .91, 7), 'lightning'), 0, -.14, 0);
    const trace = tube(stage, flight, .036);
    return { flight, arrow, tip, shaft, trace };
  });
  const tangent = vec(0, 0, 0);
  const scratch = vec(0, 0, 0);
  return act(stage, event, .42, [1.68, -.92, -.25, 1.39, -.85], f => {
    arrows.forEach(({ flight, arrow, tip, shaft, trace }, i) => {
      const start = .10 + i * .102, hit = .40 + i * .105;
      const u = phase(f.t, start, hit), dust = phase(f.t, hit, hit + .26);
      flight.getPoint(u, arrow.world.position);
      arrow.world.quaternion.setFromUnitVectors(Y, sampleTangent(flight,u,tangent,scratch));
      shine(tip, f, pulse(f.t, start, hit - .045, hit + .08));
      shine(shaft, f, pulse(f.t, start, hit - .025, hit + .09));
      shine(trace, f, pulse(f.t, start, hit - .032, hit + .16) * .57);
      fan(targets[i], i, 4, 1.52, -.43, 1.82);
      targets[i].rotation.x += dust * 1.21;
      targets[i].position.z += dust * .79;
      shine(targets[i], f, .9, -.16 + dust * 1.27);
    });
  }, 'slash');
}

function ascension(stage: EffectStage, event: FullScreenVfxEvent) {
  const seed = at(star(stage, .68, color(0xf98222)), 0, -.86, -.34);
  const wings = attach(stage, makePhoenixWings(effectMaterial('slash', color(0xf97316), stage.primary)));
  const feathers = wings.children.flatMap(wing => wing.children) as Surface[];
  const crown = at(ring(stage, .88, .071, 12), 0, -.10, -.24);
  const lift = beam(stage, [0, -2.5, -.34], [0, 4.1, .70], .17, color(0xffb84a));

  const tails=[-1,1].map(side=>sweptRibbon({ ...stage, primary:color(0xfa6239) },
    [[side*1.19,-2.85,.90],[side*.36,-2.14,1.13],[side*.95,-1.01,-.29],[side*.38,.49,-.31]],.43,side*2.75));
  const loft=rollingSmoke(stage,event.id+613,9,color(0xc4824c),color(0x64456a));
  return act(stage, event, .45, [.48, 1.77, -.12, 1.44, 1.23], f => {

    const fly=phase(f.t,.18,.91);
    tails.forEach((tail,i)=>{
      tail.position.set((i-.5)*fly*.58,fly*2.35,fly*1.38);
      tail.rotation.y=.61*Math.sin(fly*3.28+i);
      layer(tail,f,pulse(f.t,.17+i*.07,.48+i*.07,.97)*1.27,fly*1.37);
    });
    loft(f,fly,pulse(f.t,.39,.66,.99)*.69,0,-1.38,.44,3.58);
    const ascent = phase(f.t, .13, .86);
    seed.position.set(.24 * Math.sin(ascent * 3.4), -1.53 + ascent * 4.53, -.74 + ascent * 1.72);
    seed.scale.set(.53 + ascent * .49, .57 + ascent * 1.19, .70);
    seed.rotation.y = f.seconds * 1.1;
    wings.position.copy(seed.position);
    wings.rotation.set(.21, -.49 + ascent * .72, -.15 + ascent * .22);
    wings.scale.set(.58 + ascent * 2.18, .51 + ascent * 1.02, 1);
    wings.children.forEach((wing, i) => { wing.rotation.y = (i ? 1 : -1) * (.25 + Math.sin(f.t * 15.2) * .59); });
    feathers.forEach(feather => shine(feather, f, pulse(f.t, .08, .53, .99) * 1.39, ascent * 1.5));
    crown.position.copy(seed.position);
    crown.position.y += .95;
    crown.rotation.set(.92 - ascent * .48, .21, f.t * 1.9);
    crown.scale.setScalar(.57 + ascent * 1.00);
    shine(crown, f, ascent);
    shine(seed, f, pulse(f.t, .03, .47, .94));
    lift(f, Math.max(0, ascent - .45), ascent, pulse(f.t, .15, .54, .97));
  }, 'burst');
}

function soulLink(stage: EffectStage, event: FullScreenVfxEvent) {
  const anchors = [-1, 1].map(side => {
    const soul = star(stage, .62, color(side < 0 ? 0x7750de : 0x67acd6));
    const lock = ring(stage, .88, .073, 8);
    return { side, soul, lock };
  });
  const material = effectMaterial('mysticRune', stage.secondary, stage.primary);
  const tether = makeChains(material, 16);
  tether.forEach(link => stage.world.add(link));
  const crossing = sigil(stage);
  return act(stage, event, .48, [-1.29, .62, .29, 1.11, -1.19], f => {
    const bind = phase(f.t, .22, .60);
    anchors.forEach(({ side, soul, lock }) => {
      soul.position.set(side * (3.21 - bind * .94), side * .66, -.55 + side * .86 + bind * 1.05);
      soul.rotation.y = f.seconds * side * 1.6;
      soul.scale.setScalar(.62 + .54 * bind);
      lock.position.copy(soul.position);
      lock.rotation.set(.35 * side, -.48 * side + bind, f.seconds * 1.26 * side);
      shine(lock, f, phase(f.t, .10, .41));
      shine(soul, f, .51 + bind * .54);
    });
    tether.forEach((link, i) => {
      const u = i / (tether.length - 1);
      link.position.lerpVectors(anchors[0].soul.position, anchors[1].soul.position, u);
      link.position.y += Math.sin(u * Math.PI) * (.84 - bind * .76);
      link.position.z += Math.sin(u * Math.PI) * .53;
      link.rotation.set(i % 2 * Math.PI / 2, -.49 + bind * .21, -Math.PI / 2 + bind * .29);
      link.scale.setScalar(.7 + bind * .47);
      link.visible = u <= bind + .02 && f.fade > .01;
    });
    animateMaterial(material, f.seconds, bind * f.fade);
    crossing.position.set(0, 0, -.52);
    crossing.rotation.set(.19, .46 - bind, f.t * 1.9);
    crossing.scale.setScalar(.65 + bind * .82);
    shine(crossing, f, pulse(f.t, .25, .53, .92) * .95);
  });
}

function ultimateRecall(stage: EffectStage, event: FullScreenVfxEvent) {
  const halls = [0, 1, 2].map(i => at(ring(stage, .78 + i * .27, .062, 6 + i * 2), 0, .42, -3.11 + i * 1.09));
  const library = cards(stage, 12, color(0x725238));
  const book = rig(stage);
  const hinges = [-1, 1].map(side => {
    const leaf = metal(book, bevelBlock(1.15, 1.76, .14), color(0x704c95));
    return { side, leaf };
  });
  const crest = at(sigil(stage), 0, .48, -.51);

  const leaves=[-1,1].map(side=>sweptRibbon(stage,[[-side*4.86,1.61,-4.32],[-side*2.21,.90,-1.31],[side*2.11,2.76,-.23],[side*.52,.06,1.27]],.47,side*2.37));
  const canopy=heroSurface(stage,createEnergyDomeGeometry(1,56,25),'seam',color(0x7a5e97),color(0xffd18f));
  canopy.material.side=T.DoubleSide;
  return act(stage, event, .49, [.62, -.62, .16, 1.61, 1.59], f => {

    const gathering=phase(f.t,.10,.61);
    canopy.position.set(0,-1.07,-1.38);
    canopy.scale.set(.70+gathering*3.11,.40+gathering*1.73,.70+gathering*2.23);
    layer(canopy,f,pulse(f.t,.08,.52,.94)*.67);
    leaves.forEach((leaf,i)=>layer(leaf,f,pulse(f.t,.12+i*.09,.49+i*.057,.92),gathering*1.39));
    const open = phase(f.t, .11, .54);
    halls.forEach((gate, i) => {
      gate.rotation.set(i * .31, -.35 + open * .62, f.t * (i % 2 ? 2 : -2));
      gate.scale.setScalar(.59 + open * 1.15);
      shine(gate, f, pulse(f.t, .05 + i * .05, .48 + i * .05, .96));
    });
    book.world.position.set(0, -.57, 1.29);
    book.world.rotation.set(-.28, -.39 + f.t * .63, -.10);
    book.world.scale.setScalar((.76 + open * .45) * f.fade);
    hinges.forEach(({ side, leaf }) => {
      leaf.position.set(side * (.1 + .49 * open), 0, .5 * (1 - open));
      leaf.rotation.y = -side * (1 - open) * 1.29;
    });
    library.forEach((page, i) => {
      const u = phase(f.t, .20 + i * .031, .59 + i * .031), a = i * TAU / library.length + u * 3.11;
      const r = Math.sin(u * Math.PI) * (2.6 + i * .17);
      page.position.set(Math.cos(a) * r, .46 + Math.sin(a) * r * .67 - u * .85, -3.21 + u * 5);
      page.rotation.set(u * 1.61, a + u * 3.73, a * .69);
      shine(page, f, phase(u, 0, .31) * (1 - phase(u, .88, 1)));
    });
    crest.scale.setScalar(.9 + open * 1.35);
    crest.rotation.z = f.t * -.95;
    shine(crest, f, pulse(f.t, .12, .47, .98));
  }, 'implosion');
}

function secretArtSwap(stage: EffectStage, event: FullScreenVfxEvent) {
  const screens = [-1, 1].map(side => {
    const screen = at(ring(stage, 1.21, .068, 4), side * 2.31, .16, side * .64);
    const rune = at(sigil(stage), side * 2.31, .16, side * .64 - .13);
    return { side, screen, rune };
  });
  const [one, two] = cards(stage, 2, color(0x694594));
  const twist = path([-2.31, .16, -.64], [-1.73, 2.55, 1.6], [1.57, -2.62, 2.1], [2.31, .16, .64]);
  const thread = tube(stage, twist, .079);
  return act(stage, event, .50, [1.49, .45, -.21, .92, -1.51], f => {
    const transfer = phase(f.t, .26, .78);
    screens.forEach(({ side, screen, rune }) => {
      screen.rotation.set(.19, -.64 * side + transfer * side * 1.15, side * .43);
      rune.rotation.copy(screen.rotation);
      rune.rotation.z += side * f.t * 2.2;
      rune.scale.setScalar(.77 + transfer * .27);
      shine(screen, f, phase(f.t, .03, .25));
      shine(rune, f, pulse(f.t, .1, .50, .96) * .78);
    });
    twist.getPoint(transfer, one.position);
    twist.getPoint(1 - transfer, two.position);
    two.position.z += Math.sin(transfer * Math.PI) * .89;
    one.rotation.set(.19, transfer * TAU, -.25);
    two.rotation.set(-.28, -transfer * TAU, .31);
    one.scale.setScalar(1.41);
    two.scale.setScalar(1.41);
    shine(one, f, phase(f.t, .08, .24));
    shine(two, f, phase(f.t, .11, .28));
    shine(thread, f, pulse(f.t, .22, .49, .86));
  }, 'slash');
}

function bottomDraw(stage: EffectStage, event: FullScreenVfxEvent) {
  const pool = at(halo(stage, 12.5, color(0x0c70bf)), 0, -1.45, -.12);
  pool.rotation.x = -Math.PI / 2;
  const currents = Array.from({ length: 4 }, () => ring(stage, 1, .047));
  const bed = at(metal(stage, new T.CylinderGeometry(1.32, 1.62, .24, 10), color(0x215575)), 0, -1.59, -.30);
  const [draw] = cards(stage, 1, color(0x16699f));
  const route = path([-.84, -1.8, -2.65], [-3.23, -.72, -.93], [.42, 1.24, 1.23], [1.38, .65, 3.37]);
  const undertow = tube(stage, route, .075);
  return act(stage, event, .45, [1.28, 1.50, -.16, 1.14, -.96], f => {
    const rise = phase(f.t, .25, .78);
    bed.scale.setScalar((.67 + rise * .56) * f.fade);
    shine(pool, f, .51);
    currents.forEach((wave, i) => {
      const travel = phase(f.t, .06 + i * .115, .69 + i * .088);
      wave.position.set(-.40 * i * (1 - travel), -1.39 + i * .079, -.27 + i * .19);
      wave.rotation.x = -Math.PI / 2.15;
      wave.scale.setScalar(.34 + travel * (3.30 + i * .58));
      shine(wave, f, travel * (1 - travel) * 2.6);
    });
    route.getPoint(rise, draw.position);
    draw.rotation.set(-1.57 + rise * 1.42, .38 + rise * TAU, -.38 * rise);
    draw.scale.setScalar(.67 + rise * 1.04);
    shine(draw, f, phase(f.t, .24, .49));
    shine(undertow, f, .87 * pulse(f.t, .26, .50, .90));
  });
}

function openTop(stage: EffectStage, event: FullScreenVfxEvent) {
  const podium = rig(stage);
  metal(podium, new T.CylinderGeometry(1.24, 1.53, .51, 8), color(0x68547d));
  const stack = cards(podium, 6, color(0x3e3563));
  const [top] = cards(stage, 1, color(0x795579));
  const telescope = rig(stage);
  const barrel = metal(telescope, new T.CylinderGeometry(.26, .40, 1.59, 16), color(0xa3793c));
  barrel.rotation.x = Math.PI / 2;
  const lens = at(ring(telescope, .32, .065, 24), 0, 0, .77);
  const scan = beam(stage, [2.55, 1.43, -.55], [0, .94, 1.37], .084);
  const dome = at(sigil(stage), 0, 1.01, -.90);
  return act(stage, event, .43, [-.46, -.92, .20, 1.34, 1.35], f => {
    const uncover = phase(f.t, .21, .61);
    podium.world.position.set(0, -1.36, -.12);
    podium.world.rotation.y = f.t * .86;
    podium.world.scale.setScalar(f.fade);
    stack.forEach((card, i) => {
      card.position.set(0, .32 + i * .082, 0);
      card.rotation.x = -Math.PI / 2;
      shine(card, f, .81);
    });
    telescope.world.position.set(2.55, 1.43, -.55);
    telescope.world.rotation.set(-.31, -.78 + uncover * .30, -.18);
    telescope.world.scale.setScalar(f.fade * (.79 + uncover * .26));
    shine(lens, f, pulse(f.t, .12, .46, .88));
    top.position.set(-.22 * uncover, -.52 + uncover * 1.87, .03 + uncover * 1.80);
    top.rotation.set(-Math.PI / 2 + uncover * 1.32, uncover * 4.48, uncover * -.15);
    top.scale.setScalar(1.28 + uncover * .36);
    shine(top, f, phase(f.t, .15, .33));
    scan(f, 0, phase(f.t, .24, .53), pulse(f.t, .22, .46, .79));
    dome.scale.setScalar(.82 + uncover * .62);
    dome.rotation.z = -f.seconds * .71;
    shine(dome, f, .66 * uncover);
  });
}

function silentValley(stage: EffectStage, event: FullScreenVfxEvent) {
  const mountains = Array.from({ length: 10 }, (_, i) => {
    const ridge = metal(stage, new T.ConeGeometry(.9 + (i % 3) * .37, 1.63 + (i % 4) * .63, 4 + (i % 3)), color(0x275d53));
    ridge.rotation.y = i * .76;
    return ridge;
  });
  const stones = [-1, 0, 1].map((_, i) => metal(stage, new T.DodecahedronGeometry(.59 - i * .094), color(0x659985)));
  const haze = [-1, 1].map(side => at(halo(stage, 8.71, color(0x49ad91)), side * 2.19, -.55, -.08 + side * 1.07));
  haze.forEach(cloud => { cloud.scale.y = .33; });

  const ridges=chiseledMesh(stage,mergeVfxPieces(Array.from({length:9},(_,i)=>{
    const side=i%2?-1:1;
    return foldedSpire(1.75+(i%4)*.71,.60+(i%3)*.17,1.45*i)
      .rotateZ((.12+(i%3)*.08)*side).translate(side*(2.1+i*.23),-1.28,-4.9+i*.57);
  })),color(0x265f63));
  const jadeMist=rollingSmoke(stage,event.id+219,12,color(0x6cb6a6),color(0x295572));
  return act(stage, event, .49, [1.35, .57, -.06, .74, 1.62], f => {

    const calmPhase=phase(f.t,.09,.63);
    ridges.scale.set(1,Math.max(.001,calmPhase*f.fade),1);
    ridges.rotation.y=-.18+.45*calmPhase;
    jadeMist(f,calmPhase,pulse(f.t,.03,.43,.99)*.78,0,-1.15,-.71,4.09);
    const calm = phase(f.t, .10, .58);
    mountains.forEach((ridge, i) => {
      const side = i % 2 ? 1 : -1, row = Math.floor(i / 2);
      ridge.position.set(side * (2.64 + row * .66), -1.59 + calm * (i % 3) * .22, -4.48 + row * .97);
      ridge.scale.set(.95, Math.max(.001, calm * f.fade), .83);
    });
    stones.forEach((stone, i) => {
      stone.position.set(.12 * Math.sin(f.t * 4 + i), -.97 + i * .73 + .19 * Math.sin(f.t * 4 + i), .65 + i * .23);
      stone.rotation.set(.29 * i, f.seconds * .48 + i, .21);
      stone.scale.setScalar((.63 + calm * .37) * f.fade);
    });
    haze.forEach((cloud, i) => {
      cloud.position.x = (2 * i - 1) * 2.19 + Math.sin(f.t * 4 + i) * 1.42;
      cloud.rotation.y = Math.sin(f.t * 3) * .17;
      shine(cloud, f, calm * (.46 + i * .13));
    });
  });
}

function frozenSanctum(stage: EffectStage, event: FullScreenVfxEvent) {
  const spires = Array.from({ length: 10 }, (_, i) => {
    const pillar = surface(stage, new T.CylinderGeometry(.025, .36 + (i % 3) * .12, 1.8 + (i % 4) * .54, 5), 'shield', color(0x459fdc));
    return { i, pillar };
  });
  const frost = at(ring(stage, 2.63, .070, 6), 0, -1.31, -.22);
  frost.rotation.x = -Math.PI / 2;
  const center = surface(stage, new T.IcosahedronGeometry(.84, 0), 'shield', color(0x60c5ec));
  const surge = flashWave(stage, .42, 1.04, 9.9);

  const glacier=heroSurface(stage,mergeVfxPieces(Array.from({length:9},(_,i)=>{
    const a=i*TAU/9,r=2.72+(i%2)*.64;
    return foldedSpire(1.32+(i%4)*.52,.40+(i%2)*.17,i*.98).rotateZ(.22*Math.sin(a)).translate(Math.cos(a)*r,-.52,Math.sin(a)*r*.84-.4);
  })),'shield',color(0x35739e),color(0xd0f8ff));
  const powder=rollingSmoke(stage,event.id+666,10,color(0x8fdbed),color(0x416791));
  return act(stage, event, .43, [-.59, 1.47, .13, 1.28, -1.19], f => {

    const snap=phase(f.t,.16,.57);
    glacier.scale.set(.56+snap*.62,.11+snap*1.13,.54+snap*.58);
    glacier.rotation.y=f.seconds*.23;
    layer(glacier,f,snap*.94);
    powder(f,snap,pulse(f.t,.34,.53,.96)*.66,0,-1.21,-.23,3.86);
    const freeze = phase(f.t, .07, .54);
    center.position.set(0, -.85 + freeze * 1.42, .32);
    center.rotation.set(f.seconds * .65, f.seconds * 1.28, .44);
    center.scale.setScalar(.44 + freeze * .73);
    shine(center, f, freeze * 1.1);
    spires.forEach(({ i, pillar }) => {
      const a = i * TAU / spires.length, grow = phase(f.t, .09 + i * .033, .42 + i * .034);
      const radius = 3.37 + (i % 2) * .32;
      pillar.position.set(Math.cos(a) * radius, -1.58 + grow * (1.1 + (i % 3) * .28), Math.sin(a) * radius - .41);
      pillar.scale.y = .04 + grow;
      pillar.rotation.set(.21 * Math.sin(a), a, .27 * Math.cos(a));
      shine(pillar, f, grow * (.65 + f.punch * .28));
    });
    frost.scale.setScalar(.57 + freeze * .92);
    shine(frost, f, freeze);
    surge(f);
  }, 'burst');
}

function handLimit(stage: EffectStage, event: FullScreenVfxEvent) {
  const press = rig(stage);
  const base = at(metal(press, bevelBlock(3.08, .32, 2.12), color(0x624d32)), 0, -1.51, .25);
  const plate = at(metal(press, bevelBlock(3.08, .34, 2.12), color(0xb88b3d)), 0, 1.58, .25);
  const pillars = [-1, 1].map(side => at(metal(press, new T.CylinderGeometry(.10, .10, 3.02, 10)), side * 1.36, .04, -.43));
  const payload = cards(stage, 6, color(0x8d6727));

  const weight=chiseledMesh(press,sculptProfile([[0,-.31],[.84,-.31],[1.24,-.24],[1.53,-.04],[1.39,.23],[1.08,.33],[.96,.55],[.45,.90],[0,1.02]],8),color(0xa9823b));
  const chalk=sparksAndFragments(stage,event.id+721,22,[0,-.69,.97],[6.65,3.62,6.3]);
  return act(stage, event, .48, [.98, -.80, -.17, 1.31, .88], f => {

    const slam=phase(f.t,.26,.55);
    weight.position.set(0,1.77-slam*1.92,.28);
    weight.rotation.y=.26+slam*.42;
    weight.material.emissiveIntensity=.24+f.impact*1.09;
    chalk(f,phase(f.t,.46,.91),.91);
    const crush = phase(f.t, .26, .55);
    press.world.rotation.set(.17, -.53 + f.t * .64, -.11 + .11 * crush);
    press.world.scale.setScalar(f.fade);
    plate.position.y = 1.63 - crush * 1.92;
    plate.material.emissiveIntensity = .27 + f.punch * .84;
    base.material.emissiveIntensity = .32 + crush * .25;
    pillars.forEach(pillar => { pillar.material.emissiveIntensity = .21 + f.punch * .55; });
    payload.forEach((card, i) => {
      const eject = i >= 4 ? phase(f.t, .47 + i * .015, .81 + i * .021) : 0;
      card.position.set((i % 2 - .5) * 1.12 + eject * (i % 2 ? 3.14 : -3.54), -.88 + (i % 3) * .2 + eject * .72,
        .65 + eject * 2.21);
      card.rotation.set(-1.24 + eject, .31 * i + eject * TAU, eject * -.39);
      shine(card, f, .88, -.15 + eject * 1.2);
    });
  }, 'burst');
}

function shuffleOnDraw(stage: EffectStage, event: FullScreenVfxEvent) {
  const maze = rig(stage);
  const corridors = [0, 1, 2].map(i => {
    const rotation = Math.PI * (1.47 + .10 * i);
    return metal(maze, new T.TorusGeometry(1.22 + i * .59, .10, 8, 52, rotation), color(0x6753a8));
  });
  const queue = cards(stage, 8, color(0x6262a9));
  const exit = at(sigil(stage), 0, .20, -.14);
  return act(stage, event, .44, [-1.36, -.66, .29, 1.06, 1.49], f => {
    const veer = phase(f.t, .17, .72);
    maze.world.position.set(0, -.11, -.71);
    maze.world.rotation.set(1.11 - veer * .63, -.24, -.21);
    maze.world.scale.setScalar((.69 + veer * .6) * f.fade);
    corridors.forEach((wall, i) => { wall.rotation.z = i * 1.77 + f.seconds * (i % 2 ? -1.89 : 2.08); });
    exit.scale.setScalar(.55 + veer * .62);
    exit.rotation.y = f.t;
    shine(exit, f, .81 * pulse(f.t, .14, .45, .96));
    queue.forEach((card, i) => {
      const u = phase(f.t, .08 + (i % 4) * .047, .78 + (i % 4) * .036), a = i * TAU / 8 + u * 9.4 * (i % 2 ? 1 : -1);
      const r = .69 + Math.sin(u * Math.PI) * 2.51 + .28 * i;
      card.position.set(Math.cos(a) * r, -.38 + Math.sin(a) * r * .60, -2.66 + u * 4.86 + .72 * Math.cos(a));
      card.rotation.set(a * .22, u * TAU + i * .17, .42 * Math.sin(a));
      shine(card, f, phase(f.t, .04, .25));
    });
  }, 'implosion');
}

function discardTax(stage: EffectStage, event: FullScreenVfxEvent) {
  const collector = rig(stage);
  const stones = [-1, 1].map(side => at(metal(collector, bevelBlock(.31, 2.65, .62), color(0x794055)), side * 1.04, .12, 0));
  const roof = metal(collector, bevelBlock(2.65, .29, .73), color(0xa34b60));
  roof.position.y = 1.51;
  const seal = at(ring(collector, .80, .086, 4), 0, .24, .31);
  const toll = cards(stage, 3);
  const tracks = toll.map((_, i) => path([5.3 - i * 2.1, -.63 + i * .69, -3.10 + i * .41],
    [4.30 - i * 1.21, .95, 1.33], [1.55 - i * .79, .57, 2.49], [0, .11, .28]));
  const tollLine = tracks.map(route => tube(stage, route, .036));

  const officials=[-1,1].map(side=>{
    const tablet=chiseledMesh(collector,foldedSpire(1.78,.43,side),color(0x8d4a66));
    tablet.position.set(side*1.56,.08,-.20);
    return tablet;
  });
  const cords=[-1,1].map(side=>sweptRibbon(stage,[[side*3.44,1.86,-.31],[side*2.23,1.40,.21],[side*.90,.47,1.16],[0,.05,.61]],.28,side*2.9));
  return act(stage, event, .52, [1.13, .92, -.20, 1.37, -.94], f => {

    const exact=phase(f.t,.22,.65);
    officials.forEach((tablet,i)=>{
      tablet.rotation.set(.18,(i-1)*.38+exact*.57,(.5-i)*.41*exact);
      tablet.material.emissiveIntensity=.25+f.impact*.91;
    });
    cords.forEach((cord,i)=>layer(cord,f,pulse(f.t,.17+i*.13,.54+i*.06,.95),exact*1.39));
    const claim = phase(f.t, .25, .69);
    collector.world.position.set(0, -.44, -.22);
    collector.world.rotation.set(.18, -.31 + f.t * .61, .16);
    collector.world.scale.setScalar((.76 + claim * .40) * f.fade);
    stones.forEach(stone => { stone.material.emissiveIntensity = .27 + f.punch * .58; });
    seal.rotation.z = Math.PI / 4 + claim * Math.PI;
    shine(seal, f, .77 + f.punch * .42);
    toll.forEach((card, i) => {
      const u = phase(f.t, .12 + i * .118, .56 + i * .108);
      tracks[i].getPoint(u, card.position);
      card.rotation.set(.19, u * 4.53 + i, -.22 + u * .63);
      shine(card, f, phase(f.t, .11 + i * .09, .26 + i * .09) * (1 - phase(u, .83, 1)));
      shine(tollLine[i], f, pulse(f.t, .10 + i * .113, .40 + i * .109, .75 + i * .097));
    });
  }, 'slash');
}

function tripleDraw(stage: EffectStage, event: FullScreenVfxEvent) {
  const cue = .43;
  const stone = color(0x304268), thunder = color(0x60beff);
  const vessel = at(chiseledMesh(stage, sculptProfile([
    [0,-.45],[.93,-.42],[1.12,-.23],[1.18,.12],[1.36,.28],[1.32,.39],[1.16,.39],[1.04,.17],[.78,-.20],[0,-.25],
  ],20), stone), 0,-1.24,.22);
  vessel.userData.frameAsHero = true;
  const lip = at(heroSurface(stage,createPolarRingGeometry(.56,1,64,9,.24),'seam',thunder,stage.primary),0,-.85,.22);
  const a = vec(0,3.82,-1.66), b = vec(0,-.84,.22), cameraPos = vec(0,0,9);
  const crown = heroSurface(stage, cloudColumn(true), 'billow', color(0x435489), thunder);
  const current = createLightningStrip(24,effectMaterial('lightning',thunder,stage.primary));
  current.mesh.userData.vfxPriority = 39;
  attach(stage,current.mesh);
  const guide = { cameraPos, seed: event.id, jitter: .48, widthStart: .27, widthEnd: .16, archY: .05 };
  const readings = cards(stage, 3);
  readings.forEach(card => { card.userData.frameAsHero = true; });
  const conductors = readings.map((_,i) => {
    const side = i-1, x = side*2.62;
    const end = vec(x,.69+Math.abs(side)*.57,1.23);
    const fork = createLightningStrip(17,effectMaterial('lightning',thunder,stage.primary));
    fork.mesh.userData.vfxPriority = 36;
    attach(stage,fork.mesh);
    const arc = sweptRibbon(stage,[[0,-.80,.22],[x*.30,-.12,.79],[x*.72,.64,1.09],[x,.92,1.39]],.16,side*1.1);
    return {end,fork,arc};
  });
  const glints = sparksAndFragments(stage,event.id+175,33,[0,-.76,.22],[5.25,4.67,6.2]);
  return act(stage,event,cue,[-.56,1.2,.18,1.16,.87],f=>{
    const charge=phase(f.t,.02,cue), bloom=phase(f.t,cue,.77);
    vessel.rotation.y=f.seconds*.36;
    vessel.scale.setScalar((.67+charge*.55)*f.fade);
    vessel.material.emissiveIntensity=.29+f.impact*.94;
    lip.scale.setScalar(.80+bloom*1.42);
    layer(lip,f,.36*charge+bloom*.91);
    crown.position.set(0,2.55- .45*bloom,-1.82);
    crown.scale.set(1.39+bloom*.42,.58+bloom*.48,1.0);
    layer(crown,f,.61*charge);
    guide.seed=event.id+Math.floor(f.seconds*23);
    current.update(a,b,guide);
    animateMaterial(current.mesh.material as T.ShaderMaterial,f.seconds,pulse(f.t,.19,cue,.69)*f.fade);
    current.mesh.visible=f.t>.19 && f.t<.69;
    conductors.forEach(({end,fork,arc},i)=>{
      const start=cue+i*.098, u=phase(f.t,start,start+.28);
      guide.seed=event.id+67*i+Math.floor(f.seconds*21);
      fork.update(b,end,guide);
      const flash=pulse(f.t,start-.053,start+.025,start+.26);
      animateMaterial(fork.mesh.material as T.ShaderMaterial,f.seconds,flash*f.fade);
      fork.mesh.visible=flash>.009;
      layer(arc,f,flash*.91,u*1.38);
      const card=readings[i], lane=i-1;
      card.position.set(lane*(.14+u*2.13),-.78+u*(1.39+i*.35),.22+u*2.50);
      card.rotation.set(-Math.PI/2+u*1.44,u*4.87+lane*.43,-lane*.21);
      card.scale.setScalar(.61+u*.97);
      shine(card,f,phase(f.t,start,start+.079));
    });
    glints(f,bloom,.9);
  },'burst');
}

function endlessDungeon(stage: EffectStage, event: FullScreenVfxEvent) {
  const archShape = new T.TorusGeometry(1.57, .15, 8, 32, Math.PI);
  const pillarShape = bevelBlock(.32, 2.13, .42);
  const corridor = Array.from({ length: 6 }, (_, i) => {
    const gate = rig(stage);
    metal(gate, archShape, color(0x844b43));
    [-1, 1].forEach(side => at(metal(gate, pillarShape, color(0x593c46)), side * 1.57, -1.04, 0));
    const ember = at(star(gate, .21, color(0xf65a21)), 0, 1.67, .11);
    return { gate, ember, index: i };
  });
  const plunge = cut(stage, 3.49, .44, 2.2, 4.88);
  const depths = at(halo(stage, 7.6, color(0xa42b1e)), 0, -.34, -5.06);
  return act(stage, event, .49, [1.08, -.40, -.22, 1.65, -.97], f => {
    const travel = phase(f.t, .04, .95);
    corridor.forEach(({ gate, ember, index }) => {
      const distance = -8.15 + index * 2.02 + travel * 5.22;
      gate.world.position.set(.32 * Math.sin(index * .86 + travel * 3.1), -.29, distance);
      gate.world.rotation.y = .28 * Math.sin(index + travel);
      const visible = (1 - phase(distance, 4.89, 6.62)) * f.fade;
      gate.world.scale.setScalar(visible * (1.06 + index * .045));
      shine(ember, f, visible * (.66 + .28 * Math.sin(f.seconds * 8 + index)));
    });
    plunge.position.set(-.74, .29, -2.18 + travel * 5.6);
    plunge.rotation.set(.41, -.56, .94 - travel * 1.63);
    shine(plunge, f, pulse(f.t, .23, .52, .91), travel * 1.39);
    shine(depths, f, .34 + travel * .45);
  }, 'slash');
}

function bronze(stage: EffectStage, event: FullScreenVfxEvent) {
  const die = attach(stage, makeDie(color(0xa9552b), color(0xffdc9a)));
  const drum = at(metal(stage, new T.CylinderGeometry(1.76, 1.93, .37, 12), color(0x8b481e)), 0, -1.26, .28);
  const ridges = [ring(stage, 1.41, .047, 12), ring(stage, 1.72, .047, 48)];
  const skid = flashWave(stage, .53, .98, 8.17);

  const mandrel=chiseledMesh(stage,sculptProfile([[0,-.30],[1.54,-.30],[1.81,-.19],[1.87,-.05],[1.74,.02],[1.70,.16],[1.49,.25],[0,.25]],12),color(0x955531));
  mandrel.position.set(0,-1.35,.28);
  const flakes=sparksAndFragments(stage,event.id+520,19,[0,-.93,.62],[5.64,3.2,6.2]);
  return act(stage, event, .53, [1.02, -.76, -.13, 1.32, -.84], f => {

    mandrel.scale.setScalar(f.fade);
    mandrel.rotation.y=f.seconds*.44;
    flakes(f,phase(f.t,.53,.95),.67);
    const bound = phase(f.t, .09, .54), settle = phase(f.t, .53, .81);
    die.position.set(lerp(-3.3, 0, bound) + .31 * settle,
      -.52 + Math.sin(bound * Math.PI) * 2.4 + Math.sin(settle * Math.PI) * .52, -2.7 + bound * 3.44 + settle * .29);
    die.rotation.set(bound * TAU * 1.45 + settle, bound * TAU + .15, bound * TAU * .74 - settle * .81);
    die.scale.setScalar((.74 + bound * .55) * f.fade);
    drum.scale.setScalar(f.fade);
    ridges.forEach((ridge, i) => {
      ridge.position.set(0, -.99 + i * .073, .28);
      ridge.rotation.set(Math.PI / 2, 0, f.seconds * (.6 + i * .72));
      shine(ridge, f, .67 + f.punch * .42);
    });
    skid(f);
  }, 'burst');
}

function silver(stage: EffectStage, event: FullScreenVfxEvent) {
  const twins = [-1, 1].map((side, i) => {
    const die = attach(stage, makeDie(color(i ? 0xa5b5da : 0x718ebf), color(0xffebaf)));
    const rail = at(ring(stage, .95, .056, 8), side * 1.63, -.96, .85);
    rail.rotation.x = -Math.PI / 2;
    const seal = at(sigil(stage), side * 1.63, .35, -.88);
    return { side, die, rail, seal };
  });

  const ribbons=[-1,1].map(side=>sweptRibbon({ ...stage, primary:color(0x95afd9), secondary:color(0xdbefff) },
    [[side*4.46,.62,-2.05],[side*2.63,2.71,-1.09],[side*1.11,1.52,.87],[side*1.64,-.80,1.30]],.32,side*2.12));
  return act(stage, event, .49, [-1.48, .98, .17, 1.16, .81], f => {

    ribbons.forEach((ribbon,i)=>layer(ribbon,f,pulse(f.t,.12+i*.08,.44+i*.072,.91)*.95,phase(f.t,.12+i*.083,.66+i*.06)*1.37));
    twins.forEach(({ side, die, rail, seal }, i) => {
      const flip = phase(f.t, .10 + i * .085, .60 + i * .07);
      die.position.set(side * (3.49 - flip * 1.90), -.32 + 2.01 * Math.sin(flip * Math.PI), -.67 + flip * 2.12);
      die.rotation.set(side * flip * TAU * 1.5, -side * (.21 + flip * TAU), flip * (3.6 + i));
      die.scale.setScalar((.76 + flip * .51) * f.fade);
      rail.scale.setScalar(.76 + flip * .49 + f.punch * .30);
      shine(rail, f, flip * .87);
      seal.rotation.set(.39, side * (flip * .72 - .60), side * f.seconds * .91);
      seal.scale.setScalar(.53 + flip * .71);
      shine(seal, f, pulse(f.t, .06 + i * .07, .54 + i * .07, .97));
    });
  });
}

function magic(stage: EffectStage, event: FullScreenVfxEvent) {
  const die = attach(stage, makeDie(color(0x953147), color(0xffb86b)));
  const prism = surface(stage, new T.OctahedronGeometry(1.78), 'shield', color(0x8f38b3));
  prism.material.blending = T.AdditiveBlending;
  prism.material.depthWrite = false;
  const circuits = [0, 1, 2].map(i => ring(stage, 1.62 + .18 * i, .054, 5 + i));
  const discharge = bolt(stage, [-4.0, 2.19, -2.56], [0, .56, 1.14], event.id, .059);

  const prisms = [0,1,2].map(i=>heroSurface(stage,carvedLens(.86+i*.29,3+i,.24),'shield',color(0xac497c),color(0xffd7a8)));
  prisms.forEach(p=>{p.material.blending=T.AdditiveBlending;p.material.depthWrite=false;});
  const diceBurst=sparksAndFragments(stage,event.id+306,22,[0,.18,.77],[5.81,4.05,7.29]);
  return act(stage, event, .41, [.64, 1.15, .29, 1.42, -1.46], f => {

    const tangle=phase(f.t,.12,.78);
    prisms.forEach((lens,i)=>{
      lens.position.set(.41*Math.sin(i+tangle*5),.60-tangle*.34,i*.48+.37);
      lens.rotation.set(i*.87+tangle*1.77,-.54-tangle*3.11,i*.45+tangle*2.94);
      lens.scale.setScalar(.57+tangle*.62);
      layer(lens,f,pulse(f.t,.09+i*.06,.42+i*.06,.93)*.59);
    });
    diceBurst(f,phase(f.t,.43,.87),.76);
    const spin = phase(f.t, .07, .78);
    die.position.set(.29 * Math.sin(spin * TAU), -.64 + spin * 1.61, -.91 + spin * 2.14);
    die.rotation.set(spin * TAU * 2, spin * TAU * 1.59, spin * 4.47 - .22);
    die.scale.setScalar((.53 + spin * .81) * f.fade);
    prism.position.copy(die.position);
    prism.rotation.set(-spin * 2.9, -spin * TAU, .63 + spin * 2.14);
    prism.scale.setScalar(.46 + spin * .71);
    shine(prism, f, .57 * pulse(f.t, .09, .46, .95));
    circuits.forEach((orbit, i) => {
      orbit.position.copy(die.position);
      orbit.rotation.set(.93 * i + spin * .44, -.41 + spin * (i % 2 ? -1.55 : 1.72), i * .61 + f.seconds * 1.36);
      shine(orbit, f, pulse(f.t, .10 + i * .07, .42 + i * .05, .96));
    });
    shine(discharge, f, pulse(f.t, .25, .44, .68));
  }, 'implosion');
}

function duelDice(stage: EffectStage, event: FullScreenVfxEvent) {
  const players = [-1, 1].map((side, i) => {
    const die = attach(stage, makeDie(color(i ? 0x9b263f : 0xba791f), color(i ? 0xffb3ac : 0xffef9e)));
    const tail = cut(stage, 3.4 + i * .23, .4, 1.98, side * 3.1);
    return { side, die, tail };
  });
  const split = at(ring(stage, 1.22, .067, 4), 0, .19, 1.31);
  const blast = flashWave(stage, .46, -.34, 9.7);
  return act(stage, event, .46, [1.02, -.53, -.245, 1.57, 1.02], f => {
    const inwards = phase(f.t, .09, .45), outwards = phase(f.t, .46, .88);
    players.forEach(({ side, die, tail }, i) => {
      die.position.set(side * (4.64 - inwards * 4.19 + outwards * 2.96), .41 * side + outwards * (i ? .80 : -.57),
        -2.42 + inwards * 3.65 + outwards * 2.11);
      die.rotation.set(side * (inwards * 6.4 + outwards * 2.89), side * (inwards * 8.4 + outwards * 2.9), -.3 + inwards * 3.9);
      die.scale.setScalar((.61 + inwards * .63 - outwards * .19) * f.fade);
      tail.position.copy(die.position).multiplyScalar(.64);
      tail.rotation.set(.23 * side, -.72 + inwards, side * (1.06 + inwards * .63));
      shine(tail, f, pulse(f.t, .11, .43, .84), Math.min(1.32, inwards * 1.32 + .12));
    });
    split.rotation.set(.17, -.32, .78 + f.t * 2);
    split.scale.setScalar(.42 + outwards * 2.48);
    shine(split, f, pulse(f.t, .43, .52, .78));
    blast(f);
  }, 'burst');
}

function defuseCoin(stage: EffectStage, event: FullScreenVfxEvent) {
  const token = attach(stage, makeCoin(color(0xc27d26), color(0xffe9a6)));
  const bomb = orbBomb(stage);
  const tension = at(ring(stage, 1.32, .069, 8), 0, -.82, .05);
  tension.rotation.x = -Math.PI / 2;
  const reflection = at(halo(stage, 7.2, color(0xfab540)), 0, .45, -.56);
  const toss = path([-.94, -1.22, 1.42], [-1.52, 4.4, -.63], [1.38, 3.86, .31], [.36, .8, 2.37]);
  const trace = tube(stage, toss, .047);
  return act(stage, event, .58, [.39, 1.37, -.16, 1.48, -.93], f => {
    const flip = phase(f.t, .10, .75), calm = phase(f.t, .61, .87);
    toss.getPoint(flip, token.position);
    token.rotation.set(flip * TAU * 2.34, -.61 + flip * TAU * 1.24, .45 - flip * 1.37);
    token.scale.setScalar((.52 + flip * .82) * phase(f.t, .03, .21) * f.fade);
    bomb.world.position.set(0, -.89, .30 + calm * .82);
    bomb.world.rotation.y = -.42 + f.t * 1.13;
    bomb.world.scale.setScalar((1.02 - calm * .24) * f.fade);
    shine(bomb.seam, f, .66 + f.punch * .53);
    shine(bomb.fuse, f, 1 - calm);
    shine(bomb.spark, f, 1 - calm);
    tension.scale.setScalar(.86 + f.punch * .76);
    shine(tension, f, .63 + calm * .16);
    shine(reflection, f, .24 + f.punch * .65);
    shine(trace, f, pulse(f.t, .16, .47, .82));
  }, 'burst');
}

function duel(stage: EffectStage, event: FullScreenVfxEvent) {
  const sides = [-1, 1].map((side, i) => {
    const tint = i ? color(0xe18e2f) : color(0xe54864);
    const fighter = rig(stage);
    const crest = ring(fighter, 1.2, .079, i ? 6 : 8);
    const palm = attach(fighter, makePalm(effectMaterial('shield', tint, stage.secondary)));
    const rock = surface(fighter, new T.DodecahedronGeometry(.72), 'shield', tint);
    const scissors = [-1, 1].map(j => {
      const blade = at(surface(fighter, bevelBlock(.18, 1.36, .20), 'shield', tint), j * .29, .22, .28);
      blade.rotation.z = j * .42;
      return blade;
    });
    return { side, fighter, crest, choices: [[rock], [palm], scissors] };
  });
  const center = star(stage, .63, color(0xffa84c));
  const collision = flashWave(stage, .55, .51, 9.48);
  return act(stage, event, .55, [-1.30, -.49, .23, 1.5, -.87], f => {
    const leap = phase(f.t, .26, .55), retreat = phase(f.t, .55, .91);
    sides.forEach(({ side, fighter, crest, choices }, index) => {
      fighter.world.position.set(side * (3.7 - leap * 2.88 + retreat * 1.64), -.19 + index * .24 + .33 * retreat, -.77 + leap * 2.67);
      fighter.world.rotation.set(.25, side * (leap * .53 - .76), side * (.37 - leap * .54));
      fighter.world.scale.setScalar(.66 + leap * .69);
      crest.rotation.z = side * f.seconds * 2.31;
      shine(crest, f, .69 * phase(f.t, .03, .31));
      choices.forEach((objects, i) => {
        const a = .07 + i * .107 + index * .049;
        const show = (i === 2 ? phase(f.t, a, a + .091) : pulse(f.t, a, a + .081, a + .16));
        objects.forEach(object => shine(object, f, show * (1 - retreat * .79)));
      });
    });
    center.position.set(0, .13, 1.11 + retreat * 1.5);
    center.scale.setScalar(.31 + retreat * 1.81);
    shine(center, f, pulse(f.t, .53, .60, .89));
    collision(f);
  }, 'burst');
}

export const CATACLYSM_AND_WORLDS_VFX = {
  iceAndCurse: { blindfold, markPin, icePrison, toxicCloud, spotlightReveal, metalJaws, portalSwap, twinFuseWipe, bloodMoonPulse, eclipseAllBlind },
  skyInferno: { catomicRise, burnDeck50, hourglassPulse, scorchEnv, moonfallDrop },
  ritualCast: { supremeOrder, equalizeScales, forbiddenSeal, tributeBeams, soulPurge, undeadPact, decayArrows, ascension, soulLink, ultimateRecall, secretArtSwap },
  envDomain: { bottomDraw, openTop, silentValley, frozenSanctum, handLimit, shuffleOnDraw, discardTax, tripleDraw, endlessDungeon },
  gambleDice: { bronze, silver, magic, duelDice },
  gambleCoin: { defuseCoin },
  rpsClash: { duel },
} satisfies Partial<Record<FullScreenVfxEvent['effectKind'], Record<string, Build>>>;
