import * as T from 'three';
import type { FullScreenVfxEvent } from '../cardVfxSpecs.ts';
import { addParticles, seededRandom, type EffectAnimation, type EffectFrame, type EffectStage } from './engine3d.ts';
import { makeBagua, makeCard, makeChains, makeLightning, makePhoenixWings, makeSlash } from './meshes.ts';
import { animateMaterial, effectMaterial, type EffectShader } from './shaders.ts';

const TAU = Math.PI * 2;
const { clamp, lerp, smoothstep } = T.MathUtils;
const unit = (n: number) => clamp(n, 0, 1);
const ease = (n: number) => 1 - (1 - unit(n)) ** 3;
const beat = (t: number, start: number, end: number) =>
  smoothstep(t, start, start + .035) * (1 - smoothstep(t, end - .10, end));
const v = (x: number, y: number, z = 0) => new T.Vector3(x, y, z);
const color = (hex: number) => new T.Color(hex);

type Update = (frame: EffectFrame) => void;
type Build = (stage: EffectStage, event: FullScreenVfxEvent) => EffectAnimation;
type Shot = {
  pan: number;
  tilt: number;
  roll: number;
  dolly: number;
  drift?: number;
};
type FxMesh = T.Mesh<T.BufferGeometry, T.ShaderMaterial>;

function add<M extends T.Object3D>(parent: T.Object3D, object: M): M {
  parent.add(object);
  return object;
}

function fx(stage: EffectStage, geometry: T.BufferGeometry, kind: EffectShader, primary = stage.primary, secondary = stage.secondary) {
  return add(stage.world, new T.Mesh(geometry, effectMaterial(kind, primary, secondary)));
}

function metal(stage: EffectStage, geometry: T.BufferGeometry, tint: T.Color, intensity = .6) {
  return add(stage.world, new T.Mesh(geometry, new T.MeshStandardMaterial({
    color: tint, metalness: .61, roughness: .29, emissive: tint, emissiveIntensity: intensity,
  })));
}

function light(mesh: FxMesh, frame: EffectFrame, opacity: number, progress?: number) {
  mesh.visible = opacity * frame.fade > .005;
  animateMaterial(mesh.material, frame.seconds, opacity * frame.fade, progress);
}

function rig(stage: EffectStage) {
  return { ...stage, world: add(stage.world, new T.Group()) };
}

// Move the stage in inverse camera space so each shot adds a pan, roll and dolly
// on top of the engine's camera shake and hit-stop without a second camera.
function shot(stage: EffectStage, cue: number, motion: Shot, update: Update): EffectAnimation {
  return {
    cue,
    update(frame) {
      const { t, punch, aspect } = frame;
      const travel = smoothstep(t, .02, .92);
      const recoil = Math.sin(t * Math.PI) * .54 + punch * .46;
      const cover = Math.max(.92, aspect / 1.62);
      stage.world.position.set(-motion.pan * (travel - .5) * cover, -motion.tilt * (travel - .5), motion.dolly * recoil);
      stage.world.rotation.set(
        motion.tilt * .22 * Math.cos(t * 2.6),
        (motion.drift ?? .26) * (travel - .5),
        motion.roll * (.55 - travel) + motion.roll * punch * .15,
      );
      update(frame);
    },
  };
}

function ring(stage: EffectStage, facets = 88, thickness = .047) {
  return fx(stage, new T.TorusGeometry(1, thickness, 7, facets), 'shockwave');
}

function wave(stage: EffectStage, start: number, tilt = .22, reach = 8.5): Update {
  const mesh = ring(stage, 88, .053);
  mesh.rotation.set(tilt, tilt * .72, .24);
  return frame => {
    const age = unit((frame.t - start) / .62);
    mesh.scale.setScalar(.28 + reach * ease(age));
    mesh.scale.x *= Math.max(1, frame.aspect / 1.6);
    mesh.position.z = 1.45 * age - .28;
    light(mesh, frame, frame.t > start ? (1 - age) ** 1.45 * .80 : 0);
  };
}

function glow(stage: EffectStage, size: number, z = -1.7, tint = stage.primary) {
  const mesh = fx(stage, new T.PlaneGeometry(size, size), 'glow', tint);
  mesh.position.z = z;
  return mesh;
}

function bolt(stage: EffectStage, from: T.Vector3, to: T.Vector3, seed: number, radius = .062, tint = stage.primary) {
  return add(stage.world, makeLightning(from, to, effectMaterial('lightning', tint, stage.secondary), seed, radius));
}

function arc(stage: EffectStage, radius: number, thickness: number, sweep: number, depth: number, tint = stage.primary) {
  return add(stage.world, makeSlash(radius, thickness, sweep, depth, effectMaterial('slash', tint, stage.secondary)));
}

function rodBetween(mesh: T.Object3D, a: T.Vector3, b: T.Vector3, direction: T.Vector3) {
  direction.subVectors(b, a);
  mesh.position.copy(a).addScaledVector(direction, .5);
  mesh.scale.y = Math.max(.001, direction.length());
  mesh.quaternion.setFromUnitVectors(Y, direction.normalize());
}

const Y = v(0, 1);
const Z = v(0, 0, 1);

function beam(stage: EffectStage, from: T.Vector3, to: T.Vector3, width: number, tint = stage.primary) {
  const core = fx(stage, new T.CylinderGeometry(width, width * 1.25, 1, 9, 1, true), 'lightning', tint);
  const shell = fx(stage, new T.CylinderGeometry(width * 2.5, width * 2.7, 1, 12, 1, true), 'lightning', tint);
  const tail = new T.Vector3(), head = new T.Vector3(), direction = new T.Vector3();
  return (frame: EffectFrame, start: number, end: number, opacity: number) => {
    tail.lerpVectors(from, to, unit(start));
    head.lerpVectors(from, to, unit(end));
    rodBetween(core, tail, head, direction);
    shell.position.copy(core.position);
    shell.quaternion.copy(core.quaternion);
    shell.scale.copy(core.scale);
    light(core, frame, opacity);
    light(shell, frame, opacity * .22);
  };
}

function plasma(stage: EffectStage, radius: number, tint = stage.primary) {
  return fx(stage, new T.SphereGeometry(radius, 36, 24), 'plasma', tint);
}

function flameShape(radius: number, lean: number) {
  const geometry = new T.SphereGeometry(radius, 28, 20);
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const rise = Math.max(0, y / radius);
    const taper = 1 - rise ** .64 * .69;
    position.setXYZ(i, position.getX(i) * taper + lean * rise ** 1.8,
      y + radius * rise ** 1.45 * .53, position.getZ(i) * taper);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function bomb(stage: EffectStage) {
  const casing = metal(stage, new T.SphereGeometry(.83, 30, 20), color(0x2b2738), .20);
  const belt = metal(stage, new T.TorusGeometry(.83, .055, 6, 44), color(0xc4784b), .29);
  belt.rotation.x = Math.PI / 2;
  const cap = metal(stage, new T.CylinderGeometry(.145, .20, .27, 12), color(0x9e714e), .35);
  cap.position.y = .82;
  const fuse = metal(stage, new T.TubeGeometry(new T.QuadraticBezierCurve3(v(0, .94), v(.02, 1.43, .10), v(.36, 1.29, .18)),
    16, .039, 6), color(0x82523b), .30);
  const spark = plasma(stage, .13, color(0xff5219));
  spark.position.set(.36, 1.29, .18);
  const body = add(stage.world, new T.Group()).add(casing, belt, cap, fuse, spark);
  return { body, fuse, spark };
}

function projectile(stage: EffectStage, length = 1.25) {
  const shape = new T.ConeGeometry(.17, length, 5);
  shape.rotateX(Math.PI / 2);
  const head = fx(stage, shape, 'shield');
  const wake = fx(stage, new T.CylinderGeometry(.16, .023, 1, 7, 1, true), 'lightning');
  const distance = v(0, 0), facing = v(0, 0);
  return {
    move(frame: EffectFrame, point: T.Vector3, previous: T.Vector3, intensity: number) {
      distance.subVectors(point, previous);
      facing.copy(distance);
      if (facing.lengthSq() < .00001) facing.copy(Z);
      head.position.copy(point);
      head.quaternion.setFromUnitVectors(Z, facing.normalize());
      head.scale.setScalar(Math.max(.001, Math.sqrt(intensity)));
      rodBetween(wake, previous, point, distance);
      light(head, frame, intensity);
      light(wake, frame, intensity * .43);
    },
  };
}

function shards(stage: EffectStage, event: FullScreenVfxEvent, count: number, start: number, origin: T.Vector3, spread = 9.1) {
  const geo = new T.TetrahedronGeometry(1);
  geo.scale(.73, 1.65, .37);
  const glass = new T.MeshPhysicalMaterial({
    color: stage.primary, emissive: stage.secondary, emissiveIntensity: .47,
    roughness: .18, metalness: .46, clearcoat: 1, flatShading: true,
  });
  const mesh = add(stage.world, new T.InstancedMesh(geo, glass, count));
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const random = seededRandom(event.id * 31 + count);
  const trajectories = Array.from({ length: count }, () => {
    const a = random() * TAU;
    const speed = .40 + random() * .8;
    return { x: Math.cos(a) * speed, y: Math.sin(a) * speed, z: .18 + random() * .85,
      spin: 4 + random() * 13, size: .08 + random() * .21 };
  });
  const dummy = new T.Object3D();
  return (frame: EffectFrame) => {
    const age = unit((frame.t - start) / (1 - start));
    mesh.visible = age > 0 && frame.fade > .01;
    if (!mesh.visible) return;
    const travel = spread * (1 - (1 - age) ** 1.5);
    for (let i = 0; i < count; i++) {
      const path = trajectories[i];
      dummy.position.set(origin.x + path.x * travel * Math.max(1, frame.aspect * .64),
        origin.y + path.y * travel - age * age * 2, origin.z + path.z * travel);
      dummy.rotation.set(i + age * path.spin, age * path.spin * 1.3, i * .51 + age * 8);
      dummy.scale.setScalar(path.size * frame.fade * (1 - age * .62));
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    glass.emissiveIntensity = .22 + .73 * (1 - age);
    mesh.instanceMatrix.needsUpdate = true;
  };
}

function standard(stage: EffectStage, event: FullScreenVfxEvent): EffectAnimation {
  const cue = .44;
  const { body: device, fuse, spark } = bomb(stage);
  const scanner = add(stage.world, makeBagua(effectMaterial('mysticRune', stage.primary, stage.secondary)));
  const sweep = ring(stage, 56, .055);
  const laser = beam(stage, v(-6.5, 2.8, -1.5), v(.35, 1.74, .79), .11);
  const pulse = glow(stage, 9, -.7);
  const release = wave(stage, cue, .91);
  const sparks = addParticles(stage, event, 'burst', cue, v(.35, 1.25, .6));
  return shot(stage, cue, { pan: .76, tilt: -.42, roll: .095, dolly: 1.32, drift: .65 }, frame => {
    const { t } = frame;
    const lock = ease(t / .37);
    const cut = smoothstep(t, cue, cue + .22);
    device.position.set(0, -.25 + lock * .36, -.84 + lock * 1.32);
    device.rotation.set(.14, -.60 + lock * .55, -.14);
    device.scale.setScalar((.66 + .46 * lock) * (1 - cut * .34) * frame.fade);
    fuse.visible = t < cue;
    light(spark, frame, t < cue ? .85 : 0);
    scanner.position.set(.18, .59, -.89);
    scanner.rotation.z = -t * 2.25;
    scanner.scale.setScalar(.86 + lock * 1.36);
    light(scanner, frame, .35 * lock + cut * .59);
    sweep.rotation.x = Math.PI / 2.35;
    sweep.position.y = lerp(-1.86, 2.02, smoothstep(t, .06, cue));
    sweep.position.z = .55;
    sweep.scale.setScalar(1.63);
    light(sweep, frame, beat(t, .04, .64));
    const advance = smoothstep(t, .16, cue);
    laser(frame, Math.max(0, advance - .77), advance, beat(t, .16, .62));
    light(pulse, frame, .34 + .61 * frame.punch);
    release(frame);
    sparks(frame);
  });
}

function luckyClover(stage: EffectStage, event: FullScreenVfxEvent): EffectAnimation {
  const cue = .49;
  const leafRig = rig(stage);
  const leaves = Array.from({ length: 4 }, (_, i) => {
    const direction = i * TAU / 4 + Math.PI / 4;
    const jade = fx(leafRig, new T.SphereGeometry(1, 24, 16), 'shield', color(0x117e52), color(0xbaff91));
    const vein = fx(leafRig, new T.CylinderGeometry(.027, .052, 1.55, 8), 'mysticRune');
    return { direction, jade, vein };
  });
  const tails = [-1, 1].map(side => arc(stage, 3.9, .38, 2.4, side * 3.0));
  const { body: device } = bomb(stage);
  const glints = addParticles(stage, event, 'orbit', cue);
  const release = wave(stage, cue, -.62);
  return shot(stage, cue, { pan: -1.25, tilt: .33, roll: -.19, dolly: .86, drift: -.92 }, frame => {
    const { t } = frame;
    const bloom = ease(t / cue);
    const throwAway = ease((t - cue) / .37);
    leafRig.world.rotation.set(.16 + .72 * (1 - bloom), t * 2.0 - .25, -.7 + bloom * 1.5);
    leafRig.world.position.z = .34 + bloom * .45;
    leaves.forEach(({ direction, jade, vein }) => {
      const x = Math.cos(direction), y = Math.sin(direction);
      jade.position.set(x * bloom * 1.16, y * bloom * 1.16, .08);
      jade.scale.set(.86 * bloom, 1.22 * bloom, .22 + bloom * .20);
      jade.rotation.z = direction - Math.PI / 2;
      vein.position.set(x * bloom * 1.32, y * bloom * 1.32, .31);
      vein.rotation.z = direction - Math.PI / 2;
      light(jade, frame, .67 * bloom);
      light(vein, frame, .87 * bloom);
    });
    device.position.set(throwAway * 7.6, -.44 + Math.sin(throwAway * Math.PI) * 2.2, 1.25 + throwAway * 3.4);
    device.rotation.set(.24, throwAway * 4.2, -.25 - throwAway * 6.2);
    device.scale.setScalar((.72 - throwAway * .49) * frame.fade);
    tails.forEach((tail, i) => {
      tail.rotation.set(i ? -.61 : .46, -.25 + t, (i ? .94 : -1.0) + t * 2.1);
      tail.scale.x = Math.max(.92, frame.aspect / 1.55);
      light(tail, frame, beat(t, .21 + i * .12, .76 + i * .12), bloom * 1.4);
    });
    glints(frame);
    release(frame);
  });
}

function sacrificeBurn(stage: EffectStage, event: FullScreenVfxEvent): EffectAnimation {
  const cue = .54;
  const altar = metal(stage, new T.CylinderGeometry(1.91, 1.38, .58, 6), color(0x65213b), .48);
  altar.position.y = -1.56;
  const seal = add(stage.world, makeBagua(effectMaterial('mysticRune', stage.primary, stage.secondary)));
  seal.rotation.x = -Math.PI / 2;
  seal.position.y = -1.22;
  const papers = [-1, 1].map(() => add(stage.world, makeCard(stage.primary, stage.secondary)));
  const fire = plasma(stage, 1.1, color(0xda1731));
  const { body: device } = bomb(stage);
  const sacrifice = beam(stage, v(0, -1.2, .25), v(0, 3.75, .12), .22, color(0xff6c23));
  const embers = addParticles(stage, event, 'burst', cue, v(0, -.92));
  const release = wave(stage, cue, 1.11);
  return shot(stage, cue, { pan: -.30, tilt: .84, roll: .08, dolly: 1.07, drift: .54 }, frame => {
    const { t, seconds } = frame;
    const feed = ease((t - .12) / .44);
    const dissolve = smoothstep(t, .34, cue + .11);
    const releasePhase = smoothstep(t, cue, .82);
    altar.rotation.y = seconds * .49;
    altar.scale.setScalar((.54 + ease(t / .27) * .65) * frame.fade);
    seal.scale.setScalar(1.63 + .30 * frame.punch);
    seal.rotation.z = .25 + t * 2.27;
    light(seal, frame, .46 + .48 * feed);
    papers.forEach((card, i) => {
      const sign = i ? 1 : -1;
      card.position.set(sign * (4.2 - feed * 3.76), .62 - feed * 1.42, .87 + sign * .48);
      card.rotation.set(feed * 1.18, sign * (t * 6.6 + .49), sign * .36);
      card.scale.setScalar(1.50 - feed * .39);
      light(card, frame, beat(t, .04, .73), -.16 + dissolve * 1.30);
    });
    fire.position.set(0, -.60 + feed * .77, .35);
    fire.scale.set(.24 + feed * .89, .22 + dissolve * 1.57, .23 + feed * .74);
    fire.rotation.y = seconds * 1.5;
    light(fire, frame, (.17 + dissolve * .8) * (1 - releasePhase * .69));
    device.position.set(0, 1.13 + releasePhase * 2.17, -.1 + releasePhase * 1.6);
    device.rotation.z = -.29 + releasePhase * 2.0;
    device.scale.setScalar(Math.max(.001, (.76 - releasePhase * .76) * frame.fade));
    sacrifice(frame, 0, feed, beat(t, .27, .76) * (.32 + dissolve));
    embers(frame);
    release(frame);
  });
}

function crimsonRescue(stage: EffectStage, event: FullScreenVfxEvent): EffectAnimation {
  const cue = .39;
  const chainMaterial = effectMaterial('mysticRune', stage.primary, stage.secondary);
  const links = makeChains(chainMaterial, 15);
  links.forEach(link => stage.world.add(link));
  const rescue = makeBagua(effectMaterial('mysticRune', color(0x39d38c), color(0xcaff97)));
  const rescueRig = add(stage.world, new T.Group());
  rescueRig.add(rescue);
  const { body: device, fuse, spark } = bomb(stage);
  const pull = bolt(stage, v(-6.7, 2.18, -2.3), v(1.6, -.77, 1.7), event.id + 40, .092);
  const discharge = wave(stage, cue, -.91);
  const sparks = addParticles(stage, event, 'burst', cue, v(1.0, -.45, 1.65));
  return shot(stage, cue, { pan: 2.23, tilt: -.67, roll: .24, dolly: 1.03, drift: -.50 }, frame => {
    const { t } = frame;
    const reach = ease(t / cue);
    const haul = ease((t - cue) / .48);
    const goal = v(lerp(3.8, -2.0, haul), -.82 + haul * 1.16, 1.51 - haul * 2.0);
    const ropeEnd = v(lerp(-6.5, goal.x, reach), lerp(1.25, goal.y, reach), lerp(-2.45, goal.z, reach));
    links.forEach((link, i) => {
      const u = (i + .5) / links.length;
      link.position.set(lerp(-7.1, ropeEnd.x, u), lerp(1.64, ropeEnd.y, u) - Math.sin(u * Math.PI) * (1 - haul) * .76,
        lerp(-2.8, ropeEnd.z, u));
      link.rotation.set(i % 2 * Math.PI / 2, -.37 + haul * .65, -.23);
      link.scale.setScalar(.85 + haul * .2);
      link.visible = t < .94;
    });
    animateMaterial(chainMaterial, frame.seconds, frame.fade * beat(t, .016, .99));
    device.position.copy(goal);
    device.rotation.y = -.53 + haul * 4.4;
    device.scale.setScalar(.88 * frame.fade * (1 - haul * .35));
    fuse.visible = t < cue;
    light(spark, frame, t < cue ? 1 : 0);
    rescueRig.position.copy(goal);
    rescueRig.rotation.set(-.29, -.58 + haul, -t * 2.3);
    rescueRig.scale.setScalar(.61 + haul * 1.05);
    light(rescue, frame, beat(t, cue - .01, 1) * (.68 + frame.punch));
    light(pull, frame, beat(t, .10, .63));
    discharge(frame);
    sparks(frame);
  });
}

function phoenix4Draw(stage: EffectStage, event: FullScreenVfxEvent): EffectAnimation {
  const cue = .40;
  const wings = add(stage.world, makePhoenixWings(effectMaterial('slash', stage.primary, stage.secondary)));
  const feathers = wings.children.flatMap(wing => wing.children) as FxMesh[];
  const sunrise = glow(stage, 12, -2.4, color(0x3b82ff));
  const heart = plasma(stage, .92, color(0xff6e20));
  const tail = arc(stage, 3.6, .63, 2.2, 4.3);
  const rescued = Array.from({ length: 4 }, () => add(stage.world, makeCard(stage.primary, stage.secondary)));
  const fireflies = addParticles(stage, event, 'burst', cue);
  return shot(stage, cue, { pan: .47, tilt: 1.45, roll: -.13, dolly: 1.12, drift: 1.16 }, frame => {
    const { t, seconds } = frame;
    const rise = ease(t / .49);
    wings.position.set(0, -2 + rise * 2.64, -1.35 + rise * 1.24);
    wings.rotation.set(.14, -.41 + rise * .56, .08 * Math.sin(t * 7));
    wings.scale.set((.38 + rise * 1.97) * Math.max(.88, frame.aspect / 1.7), .55 + rise * 1.22, 1 + rise * .43);
    wings.children.forEach((wing, i) => { wing.rotation.y = (i ? 1 : -1) * (.31 + .47 * Math.sin(t * 16)); });
    feathers.forEach(feather => light(feather, frame, .5 + rise * .80, rise * 1.33));
    heart.position.copy(wings.position);
    heart.rotation.y = seconds * 2.7;
    heart.scale.set(.62 * rise, .98 * rise, .61 * rise);
    light(heart, frame, .5 * rise);
    tail.rotation.set(.67, .90, Math.PI + t);
    tail.position.y = -1.07 + rise * .25;
    light(tail, frame, beat(t, .09, .74), rise * 1.28);
    light(sunrise, frame, .22 + rise * .35 + frame.punch * .34);
    rescued.forEach((card, i) => {
      const launch = cue + i * .048;
      const move = ease((t - launch) / .28);
      const x = i - 1.5;
      card.position.set(x * 1.12 * move, .28 - 1.19 * move + x * x * .17 * move, -.50 + 2.4 * move);
      card.rotation.set(-.24, (1 - move) * 4.9 + x * .27, -x * .19 * move);
      card.scale.setScalar(.43 + move * .96);
      light(card, frame, smoothstep(t, launch, launch + .08), -.18);
    });
    fireflies(frame);
  });
}

function doubleArc(stage: EffectStage, event: FullScreenVfxEvent): EffectAnimation {
  const cue = .32;
  const blades = [-1, 1].map(side => {
    const ribbon = arc(stage, 3.45, .63, 2.2, side * 3.18);
    const edge = arc(stage, 3.45, .095, 2.2, side * 3.18, stage.secondary);
    return { side, ribbon, edge };
  });
  const burst = glow(stage, 6.8, 1.1, stage.secondary);
  const sparks = addParticles(stage, event, 'slash', cue);
  const wake = wave(stage, cue + .015, .62, 9.4);
  return shot(stage, cue, { pan: .74, tilt: .2, roll: -.21, dolly: 1.44, drift: .62 }, frame => {
    blades.forEach(({ side, ribbon, edge }, i) => {
      const start = .085 + i * .135;
      const cut = smoothstep(frame.t, start, start + .24);
      ribbon.position.set(side * .78, -.31, -1.3 + cut * 3.35);
      ribbon.rotation.set(side * -.33 + cut * .24, i ? Math.PI + .28 - cut * .34 : -.66 + cut * .53, .82 + side * .26 * (1 - cut));
      ribbon.scale.set(.85 + cut * .47, .92 + cut * .35, 1);
      edge.position.copy(ribbon.position);
      edge.rotation.copy(ribbon.rotation);
      edge.scale.copy(ribbon.scale);
      const strength = beat(frame.t, start, .70 + i * .10);
      light(ribbon, frame, strength * 1.56, cut * 1.28);
      light(edge, frame, strength * 1.62, cut * 1.22);
    });
    light(burst, frame, frame.punch * .92);
    sparks(frame);
    wake(frame);
  });
}

function sniperLance(stage: EffectStage, event: FullScreenVfxEvent): EffectAnimation {
  const cue = .47;
  const trackers = [52, 6, 4].map(n => ring(stage, n, .042));
  const lance = projectile(stage, 2.6);
  const trace = beam(stage, v(-6.3, 1.58, -4.2), v(4.9, -.91, 5.3), .11);
  const path = new T.CubicBezierCurve3(v(-6.3, 1.58, -4.2), v(-3, .99, -2.5), v(1.12, -.16, 1.7), v(5.45, -1.24, 6.63));
  const head = v(0, 0), trail = v(0, 0);
  const sparks = addParticles(stage, event, 'slash', cue, v(1.15, -.33, .92));
  return shot(stage, cue, { pan: 1.83, tilt: -.72, roll: -.17, dolly: 1.52, drift: -.93 }, frame => {
    const { t } = frame;
    const aim = smoothstep(t, .07, cue);
    const pass = smoothstep(t, cue - .10, .74);
    trackers.forEach((scope, i) => {
      scope.position.set(lerp(3.7 + i * .76, 1.14, aim), lerp(.62 + i * .27, -.33, aim), .72 - i * .52);
      scope.scale.setScalar((1.90 - i * .32) * (1 - aim * .37) + frame.punch * .15);
      scope.rotation.set(-.22, -.46 + aim * .38, i * .42 - t * (i ? 1.76 : -.70));
      light(scope, frame, beat(t, .035 + i * .05, .75) * (.46 + aim * .44));
    });
    const brightness = beat(t, cue - .11, .83);
    lance.move(frame, path.getPoint(pass, head), path.getPoint(Math.max(0, pass - .22), trail), brightness);
    trace(frame, Math.max(0, pass - .45), pass, brightness * .71);
    sparks(frame);
  });
}

function selfBeats3(stage: EffectStage, event: FullScreenVfxEvent): EffectAnimation {
  const cue = .33;
  const anvil = metal(stage, new T.DodecahedronGeometry(1.10, 0), color(0x5b2441), .67);
  const accents = [0, 1, 2].map(i => {
    const knock = metal(stage, new T.OctahedronGeometry(.68, 0), i === 1 ? stage.secondary : stage.primary, .95);
    const wavefront = wave(stage, .28 + i * .144, (i - 1) * .71, 8.1 + i * .6);
    return { knock, wavefront };
  });
  const stageLight = glow(stage, 8.6, .15);
  const sparks = addParticles(stage, event, 'burst', cue);
  return shot(stage, cue, { pan: -.26, tilt: -.26, roll: .055, dolly: 1.51, drift: .86 }, frame => {
    let impact = 0;
    accents.forEach(({ knock, wavefront }, i) => {
      const strike = .28 + i * .144;
      const windup = smoothstep(frame.t, strike - .17, strike);
      const rebound = smoothstep(frame.t, strike, strike + .21);
      const angle = i * TAU / 3 + .38;
      const distance = lerp(4.5, .93, windup) + rebound * 6.4;
      knock.position.set(Math.cos(angle) * distance, Math.sin(angle) * distance, -1.42 + windup * 2.25 + rebound * 2.7);
      knock.rotation.set(angle + windup * 2, rebound * 5 - windup, angle);
      knock.scale.setScalar(beat(frame.t, strike - .18, strike + .28) * frame.fade * (1.35 + windup * .28));
      impact += (1 - Math.abs(2 * unit((frame.t - strike + .050) / .14) - 1)) ** 3;
      wavefront(frame);
    });
    anvil.scale.setScalar((.72 + .23 * impact) * frame.fade);
    anvil.position.z = .46 + .5 * impact;
    anvil.rotation.set(frame.t * 1.4, frame.t * 2.1, .25);
    anvil.material.emissiveIntensity = .31 + impact * 1.7;
    light(stageLight, frame, .21 + impact * .91);
    sparks(frame);
  });
}

function shatter2(stage: EffectStage, event: FullScreenVfxEvent): EffectAnimation {
  const cue = .36;
  const slots = [v(-1.90, .52, .87), v(1.72, -.44, 1.36)];
  const hits = slots.map((slot, i) => {
    const card = add(stage.world, makeCard(stage.primary, stage.secondary));
    card.position.copy(slot);
    const strike = cue + i * .145;
    const lightning = bolt(stage, v(i ? 6.5 : -6.2, i ? 3.3 : -2.85, -3), slot, event.id + i, .078);
    const spray = shards(stage, event, 27, strike, slot, 8.7 + i);
    return { card, lightning, strike, spray };
  });
  const streak = arc(stage, 4.85, .35, 2.08, 3.1);
  const sparks = addParticles(stage, event, 'slash', cue);
  return shot(stage, cue, { pan: 1.46, tilt: -.47, roll: -.13, dolly: .96, drift: -1.02 }, frame => {
    hits.forEach(({ card, lightning, strike, spray }, i) => {
      const appear = ease(frame.t / .19);
      card.position.z = slots[i].z - (1 - appear) * 3.8;
      card.rotation.set(-.14, (i ? -.36 : .48) + (1 - appear) * 2.9, i ? -.28 : .24);
      card.scale.setScalar(.65 + appear * 1.17);
      light(card, frame, appear * (1 - smoothstep(frame.t, strike, strike + .025)));
      light(lightning, frame, beat(frame.t, strike - .08, strike + .17));
      spray(frame);
    });
    streak.rotation.set(.41, -.38 + frame.t, .45 - frame.t * 1.2);
    streak.position.z = .9 + frame.t * 2.3;
    light(streak, frame, beat(frame.t, .26, .77), smoothstep(frame.t, .21, .59) * 1.25);
    sparks(frame);
  });
}

function halveBlade(stage: EffectStage, event: FullScreenVfxEvent): EffectAnimation {
  const cue = .41;
  const groups = [-1, 1].map(side => {
    const layer = rig(stage);
    const cards = Array.from({ length: 3 }, (_, i) => {
      const card = add(layer.world, makeCard(stage.primary, stage.secondary));
      card.position.set(side * (.46 + .58 * i), .10 + i * .14, -i * .16);
      card.rotation.z = side * (-.05 - .21 * i);
      card.scale.setScalar(1.55);
      return card;
    });
    return { side, layer, cards };
  });
  const cutter = arc(stage, 5.7, .90, 1.66, 3.94, color(0xada6ff));
  const line = beam(stage, v(-7, -.63, -.89), v(7, .53, 2.6), .071);
  const sparks = addParticles(stage, event, 'slash', cue);
  return shot(stage, cue, { pan: -.94, tilt: .38, roll: .21, dolly: 1.18, drift: .91 }, frame => {
    const open = ease((frame.t - cue) / .51);
    const draw = smoothstep(frame.t, .19, .49);
    const fan = ease(frame.t / .28);
    groups.forEach(({ side, layer, cards }) => {
      layer.world.position.set(side * open * (side > 0 ? 4.95 : 2.22), side * open * 1.47, -.91 + fan * 1.74 + side * open * 2.7);
      layer.world.rotation.set(open * side * .52, -side * ((1 - fan) * 2.8 + open * 1.53), -side * open * .47);
      cards.forEach((card, i) => {
        card.rotation.y = (i - 1) * .16 + open * .31;
        light(card, frame, fan * (1 - open * (side > 0 ? .83 : .14)), side > 0 ? -.18 + open * .86 : -.18);
      });
    });
    cutter.position.set(-.8 + 2 * draw, 0, -.9 + draw * 2.78);
    cutter.rotation.set(.29, -.35, Math.PI / 2 - draw * .39);
    light(cutter, frame, beat(frame.t, .22, .78) * 1.5, draw * 1.27);
    line(frame, .0, draw, beat(frame.t, cue - .06, .64) * .75);
    sparks(frame);
  });
}

function skyHoming(stage: EffectStage, event: FullScreenVfxEvent): EffectAnimation {
  const cue = .46;
  const flyers = Array.from({ length: 5 }, (_, i) => {
    const angle = i / 5 * TAU;
    const target = v(Math.sin(angle * 3.2) * 3.25, -.6 + Math.cos(angle) * .8, 1.7 + i * .18);
    const path = new T.CubicBezierCurve3(
      v(Math.cos(angle) * 7.0, 3.3 + Math.sin(angle) * 1.35, -4.45 + i * .44),
      v(Math.cos(angle + 1.72) * 4.6, 5.8, -2.55), v(target.x * 1.55 - 2.8, target.y + 2.1, 2.54), target,
    );
    return { path, target, head: v(0, 0), tail: v(0, 0), missile: projectile(stage, 1.42), impact: glow(stage, 3.7, target.z) };
  });
  const tracer = addParticles(stage, event, 'slash', cue);
  const updraft = glow(stage, 11, -2.2);
  return shot(stage, cue, { pan: .65, tilt: -.94, roll: -.25, dolly: 1.1, drift: -1.32 }, frame => {
    flyers.forEach(({ path, target, missile, head, tail, impact }, i) => {
      const start = .07 + i * .068;
      const impactTime = .43 + i * .078;
      const dive = smoothstep(frame.t, start, impactTime);
      missile.move(frame, path.getPoint(dive, head), path.getPoint(Math.max(0, dive - .22), tail), beat(frame.t, start, impactTime + .075));
      impact.position.copy(target);
      const shock = smoothstep(frame.t, impactTime, impactTime + .22);
      impact.scale.setScalar(.44 + shock * 1.14);
      light(impact, frame, beat(frame.t, impactTime, impactTime + .23) * (1 - shock));
    });
    light(updraft, frame, .35 + frame.punch * .42);
    tracer(frame);
  });
}

function amberShell(stage: EffectStage, event: FullScreenVfxEvent): EffectAnimation {
  const cue = .36;
  const amber = color(0xe99424);
  const { body: device } = bomb(stage);
  const bubble = fx(stage, new T.SphereGeometry(1.72, 48, 29), 'shield', amber, color(0xffd274));
  // Additive amber rim leaves the casing and fuse visible through genuine spherical geometry.
  bubble.material.blending = T.AdditiveBlending;
  bubble.material.depthWrite = false;
  const cages = [ring(stage, 64, .046), ring(stage, 68, .033), ring(stage, 48, .027)];
  const spark = bolt(stage, v(-5.3, -2.3, -2.3), v(-1.5, -.67, .88), event.id, .105, color(0xff6339));
  const halo = glow(stage, 10, -1.0, amber);
  const pulse = wave(stage, cue, .78);
  const flakes = addParticles(stage, event, 'orbit', cue);
  return shot(stage, cue, { pan: -.75, tilt: .64, roll: -.11, dolly: .98, drift: 1.38 }, frame => {
    const grow = ease(frame.t / .32);
    device.position.set(0, -.27, .77);
    device.rotation.set(.12 + frame.t * .27, frame.t * 1.17, .13);
    device.scale.setScalar((.65 + grow * .36) * frame.fade);
    bubble.position.y = .05;
    bubble.position.z = .66;
    bubble.scale.set(1.10 * grow + frame.punch * .12, grow, grow);
    bubble.rotation.y = frame.t * 1.7;
    light(bubble, frame, grow * (.43 + frame.punch * .25));
    cages.forEach((cage, i) => {
      cage.rotation.set(.52 + i * .72, -.57 + frame.t * (i + 1), i * .97 + frame.t * .39);
      cage.scale.setScalar(grow * (1.70 + i * .15));
      cage.position.copy(bubble.position);
      light(cage, frame, grow * (.46 + frame.punch * .38));
    });
    light(spark, frame, beat(frame.t, .17, .54));
    light(halo, frame, grow * .29 + frame.punch * .37);
    pulse(frame);
    flakes(frame);
  });
}

function goldenCrown(stage: EffectStage, event: FullScreenVfxEvent): EffectAnimation {
  const cue = .44;
  const crown = rig(stage);
  const gold = color(0xd78e23);
  const band = metal(crown, new T.CylinderGeometry(1.28, 1.11, .45, 44, 1, true), gold, .63);
  band.material.side = T.DoubleSide;
  const bases = [-.2, .23].map(y => {
    const rail = metal(crown, new T.TorusGeometry(y > 0 ? 1.29 : 1.12, .066, 8, 54), stage.secondary, .72);
    rail.rotation.x = Math.PI / 2;
    rail.position.y = y;
    return rail;
  });
  const jewels = Array.from({ length: 8 }, (_, i) => {
    const a = i * TAU / 8;
    const tip = metal(crown, new T.ConeGeometry(.31, i % 2 ? .87 : 1.07, 4), gold, .68);
    tip.position.set(Math.sin(a) * 1.20, .55, Math.cos(a) * 1.20);
    tip.rotation.set(Math.cos(a) * .25, a + .77, -Math.sin(a) * .25);
    const gem = fx(crown, new T.OctahedronGeometry(i % 2 ? .125 : .199), 'shield', color(0xffb52e));
    gem.position.copy(tip.position).multiplyScalar(1.06);
    gem.position.y += .17;
    return gem;
  });
  const plinth = add(stage.world, makeBagua(effectMaterial('mysticRune', gold, stage.secondary)));
  plinth.rotation.x = -Math.PI / 2;
  plinth.position.y = -1.9;
  const scepters = [-1, 1].map(side => beam(stage, v(side * 3.7, -2.7, 1.4), v(side * .68, 3.25, -.54), .092));
  const impact = wave(stage, cue, 1.24);
  const motes = addParticles(stage, event, 'orbit', cue, v(0, -.36));
  return shot(stage, cue, { pan: .29, tilt: 1.29, roll: .07, dolly: 1.53, drift: 1.06 }, frame => {
    const rise = ease(frame.t / .45);
    crown.world.position.set(0, -1.24 + rise * 1.85, -1.5 + rise * 2.8);
    crown.world.rotation.set(.18 + .14 * Math.sin(frame.t * 4), -.77 + frame.t * 3.2, -.17 + rise * .10);
    crown.world.scale.setScalar((.37 + 1.11 * rise + frame.punch * .12) * frame.fade);
    bases.forEach(rail => { rail.material.emissiveIntensity = .51 + frame.punch * .8; });
    jewels.forEach((gem, i) => light(gem, frame, rise * (.51 + .36 * Math.sin(frame.seconds * 5.2 + i))));
    plinth.scale.setScalar(2.15 + rise * .6);
    plinth.rotation.z = -frame.t * 2.4;
    light(plinth, frame, rise * .84);
    scepters.forEach((pillar, i) => pillar(frame, 0, smoothstep(frame.t, .09 + i * .04, .49), beat(frame.t, .08, .86) * .57));
    impact(frame);
    motes(frame);
  });
}

// Solid hexagonal pane with a beveled rim, reflective face and thickness.
function pane(stage: EffectStage, radius: number, tint = stage.primary, smooth = false) {
  const group = rig(stage);
  const rim = metal(group, new T.CylinderGeometry(radius, radius * .95, .19, 6), tint, .76);
  const face = metal(group, new T.CylinderGeometry(radius * .927, radius * .927, .05, 6),
    smooth ? color(0x76bbdf) : tint.clone().multiplyScalar(.56), .27);
  rim.rotation.x = Math.PI / 2;
  face.rotation.x = Math.PI / 2;
  face.position.z = .103;
  if (smooth) {
    face.material.metalness = .81;
    face.material.roughness = .11;
  }
  return group;
}

function shatterNope(stage: EffectStage, event: FullScreenVfxEvent): EffectAnimation {
  const cue = .42;
  const shield = pane(stage, 2.08, color(0x4c7ea1));
  const fracture = bolt(shield, v(-1.65, .85, .21), v(1.45, -.74, .21), event.id + 3, .032, color(0xe1f0ff));
  const striker = projectile(stage, 2.15);
  const from = v(5.85, -.78, -4.65), hit = v(.04, .11, 1.43);
  const nose = v(0, 0), wake = v(0, 0);
  const glassStage = { ...stage, primary: color(0x7ac3f5), secondary: color(0xd9f5ff) };
  const debris = shards(glassStage, event, 93, cue, hit, 13.7);
  const sparks = addParticles(glassStage, event, 'burst', cue, hit);
  const lens = glow(stage, 8.4, 2.2, color(0xb5deff));
  return shot(stage, cue, { pan: -1.0, tilt: .59, roll: .22, dolly: 1.54, drift: 1.27 }, frame => {
    const enter = ease(frame.t / .25);
    shield.world.position.set(0, .06, -.61 + enter * 1.61);
    shield.world.rotation.set(.10, -.57 + enter * .41, .32 - enter * .25);
    shield.world.scale.setScalar(.25 + enter * 1.06);
    shield.world.visible = frame.t <= cue;
    light(fracture, frame, smoothstep(frame.t, cue - .12, cue) * 1.55);
    const rush = smoothstep(frame.t, .14, cue);
    striker.move(frame, nose.lerpVectors(from, hit, rush), wake.lerpVectors(from, hit, unit(rush - .30)),
      beat(frame.t, .14, cue + .024));
    light(lens, frame, frame.punch * .91);
    debris(frame);
    sparks(frame);
  });
}

function hexMirror(stage: EffectStage, event: FullScreenVfxEvent): EffectAnimation {
  const cue = .43;
  const mirror = pane(stage, 1.93, color(0x4ea0c8), true);
  const sigil = add(mirror.world, makeBagua(effectMaterial('mysticRune', stage.primary, stage.secondary)));
  sigil.position.z = .19;
  sigil.scale.setScalar(.96);
  const inRay = v(-6.65, 2.70, 3.85), strike = v(-.03, .14, 1.14);
  const direction = strike.clone().sub(inRay).normalize();
  const normal = v(-.73, .19, .65).normalize();
  const reflection = strike.clone().addScaledVector(direction.reflect(normal), 11.0);
  const incoming = beam(stage, inRay, strike, .13, color(0xe65b4c));
  const outgoing = beam(stage, strike, reflection, .16, color(0x53c9ff));
  const refraction = bolt(stage, strike, reflection, event.id + 16, .045);
  const flash = glow(stage, 6.2, strike.z + .32);
  flash.position.copy(strike);
  flash.position.z += .39;
  const glints = addParticles(stage, event, 'slash', cue, strike);
  return shot(stage, cue, { pan: -1.32, tilt: -.55, roll: -.20, dolly: 1.13, drift: -1.03 }, frame => {
    const open = ease(frame.t / .34);
    const arrive = smoothstep(frame.t, .13, cue);
    const reflect = smoothstep(frame.t, cue, .70);
    mirror.world.position.copy(strike).addScaledVector(normal, -.16 * open);
    mirror.world.position.z -= .92 * (1 - open);
    const turn = -1.03 * (1 - open);
    mirror.world.quaternion.setFromUnitVectors(Z, v(normal.x + turn, normal.y, normal.z).normalize());
    mirror.world.scale.setScalar((.29 + open * 1.05) * frame.fade);
    light(sigil, frame, open * (.35 + frame.punch * .86));
    incoming(frame, Math.max(0, arrive - .54), arrive, beat(frame.t, .12, cue + .093));
    outgoing(frame, reflect * .45, reflect, beat(frame.t, cue - .007, .83) * 1.23);
    light(refraction, frame, beat(frame.t, cue + .105, .74) * .80);
    light(flash, frame, frame.punch * 1.21);
    glints(frame);
  });
}

function fireWallNope(stage: EffectStage, event: FullScreenVfxEvent): EffectAnimation {
  const cue = .46;
  const pillars = Array.from({ length: 7 }, (_, i) => {
    const base = metal(stage, new T.CylinderGeometry(.42, .61, .23, 6), color(0x8b2531));
    const shape = flameShape(.79, i % 2 ? -.37 : .41);
    const flame = fx(stage, shape, 'plasma', color(i % 2 ? 0xe42d39 : 0xff3818), color(0xff9332));
    const sheath = fx(stage, shape, 'corona', color(0xfe4b21), color(0xffcc68));
    return { base, flame, sheath };
  });
  const breaker = arc(stage, 4.45, .50, 2.1, 2.2, color(0xf95e2c));
  const charge = beam(stage, v(0, 2.12, -6.8), v(0, -.21, .44), .23, color(0xffbd45));
  const ash = addParticles(stage, event, 'burst', cue, v(0, -.16, 1.35));
  const scorch = wave(stage, cue + .04, 1.04, 9.3);
  return shot(stage, cue, { pan: 1.72, tilt: -.21, roll: .14, dolly: .73, drift: 1.09 }, frame => {
    const { t, punch, seconds, aspect } = frame;
    pillars.forEach(({ base, flame, sheath }, i) => {
      const slot = i - 3;
      const born = smoothstep(t, .07 + Math.abs(slot) * .050, .31 + Math.abs(slot) * .03);
      const x = slot * 1.38 * Math.max(1, aspect / 1.58);
      const z = .65 + Math.abs(slot) * .37;
      const fireHeight = born * (1.50 + Math.sin(seconds * 9 + i * 1.8) * .23) + punch * .2;
      base.position.set(x, -1.65, z);
      base.rotation.y = i * .25;
      base.scale.setScalar(born * frame.fade);
      flame.position.set(x, -1.62 + fireHeight * .83, z);
      flame.rotation.set(0, seconds * (i % 2 ? 1.5 : -1.8), slot * -.065);
      flame.scale.set(.44 + born * .50, Math.max(.002, fireHeight), .65);
      sheath.position.copy(flame.position);
      sheath.rotation.copy(flame.rotation);
      sheath.scale.copy(flame.scale).multiplyScalar(1.21);
      light(flame, frame, born * .80);
      light(sheath, frame, born * (.51 + punch * .50));
    });
    breaker.position.set(0, -1.15, 1.06 + punch);
    breaker.scale.setScalar(1.40);
    breaker.rotation.set(Math.PI / 2.45, -.36, .28 + t * 2.95);
    light(breaker, frame, beat(t, .27, .83), smoothstep(t, .25, .57) * 1.25);
    const reach = smoothstep(t, .13, cue);
    charge(frame, Math.max(0, reach - .65), reach, beat(t, .12, .54));
    scorch(frame);
    ash(frame);
  });
}

function empCrush(stage: EffectStage, event: FullScreenVfxEvent): EffectAnimation {
  const cue = .45;
  const core = fx(stage, new T.IcosahedronGeometry(.90, 1), 'shield', color(0x2638f1), color(0xc0c6ff));
  const frameRig = rig(stage);
  const braces = [0, 1, 2].map(i => {
    const coil = ring(frameRig, 8, .083);
    coil.rotation.set(i * Math.PI / 3, i * .67, i * .46);
    return coil;
  });
  const conductor = Array.from({ length: 4 }, (_, i) => {
    const a = i * TAU / 4 + Math.PI / 4;
    const endpoint = v(Math.cos(a) * 4.92, Math.sin(a) * 3.75, 1.70 - i * .83);
    const prong = metal(stage, new T.OctahedronGeometry(.53), color(0x7d79de), .69);
    const tether = bolt(stage, endpoint, v(0, 0, .84), event.id + 70 + i, .05);
    return { endpoint, prong, tether };
  });
  const front = wave(stage, cue, .16, 11.25);
  const field = glow(stage, 13, -.77);
  const pieces = shards(stage, event, 61, cue, v(0, 0, 1.1), 13);
  const electric = addParticles(stage, event, 'implosion', cue);
  return shot(stage, cue, { pan: .61, tilt: -.49, roll: -.17, dolly: 1.62, drift: -1.24 }, frame => {
    const { t, seconds, punch } = frame;
    const charge = smoothstep(t, .07, cue);
    const squeeze = smoothstep(t, cue - .13, cue + .038);
    const collapse = (1 - squeeze) * (.81 + charge * .42);
    core.scale.setScalar(Math.max(.002, collapse));
    core.position.z = 1.12;
    core.rotation.set(seconds * .90, seconds * 1.64, .34);
    light(core, frame, beat(t, .06, cue + .09));
    frameRig.world.position.copy(core.position);
    frameRig.world.rotation.set(t * 2.26, .41, -t * 3.07);
    braces.forEach((coil, i) => {
      coil.scale.setScalar((.37 + .51 * collapse) * (1.26 + i * .40));
      light(coil, frame, beat(t, .03 + i * .02, cue + .13));
    });
    conductor.forEach(({ endpoint, prong, tether }) => {
      prong.position.copy(endpoint).multiplyScalar(1 - .72 * charge + .71 * smoothstep(t, cue, .82));
      prong.rotation.set(t * 2.3, seconds * 2.7, .55);
      prong.scale.setScalar(beat(t, .045, .87) * frame.fade);
      light(tether, frame, beat(t, .20, cue + .13) * (.62 + punch));
    });
    light(field, frame, .28 + punch * 1.10);
    front(frame);
    pieces(frame);
    electric(frame);
  });
}

function solarHalo(stage: EffectStage, event: FullScreenVfxEvent): EffectAnimation {
  const cue = .39;
  const disk = fx(stage, new T.SphereGeometry(1.46, 42, 28, 0, TAU, 0, Math.PI * .66), 'shield', color(0xd58317));
  disk.material.blending = T.AdditiveBlending;
  disk.material.depthWrite = false;
  const field = add(stage.world, makeBagua(effectMaterial('mysticRune', stage.primary, stage.secondary)));
  const flares = Array.from({ length: 12 }, (_, i) => {
    const tip = fx(stage, new T.ConeGeometry(i % 2 ? .13 : .23, 1.2, 5), 'shield');
    return { angle: i * TAU / 12, tip };
  });
  const backlight = glow(stage, 12, -.42, color(0xff992a));
  const front = wave(stage, cue, -.37, 10.1);
  const wind = addParticles(stage, event, 'orbit', cue);
  return shot(stage, cue, { pan: -.76, tilt: 1.19, roll: -.08, dolly: 1.32, drift: .66 }, frame => {
    const { t, punch } = frame;
    const open = ease(t / .38);
    const corona = 1.02 + open * 1.87 + punch * .26;
    disk.position.set(0, .18, 1.27);
    disk.scale.setScalar(.33 + open * 1.46);
    disk.rotation.set(Math.PI / 2 - .24 + open * .19, -.26, .12);
    light(disk, frame, open * (.46 + punch * .50));
    field.position.set(0, .19, .40);
    field.scale.setScalar(corona * .90);
    field.rotation.set(-.10, .12, .32 - t * 1.08);
    light(field, frame, open * .70);
    flares.forEach(({ angle, tip }, i) => {
      const a = angle + t * .63;
      const r = corona + .22 * Math.sin(i * 2.2 + t * 8);
      tip.position.set(Math.cos(a) * r, .18 + Math.sin(a) * r, .50 + .34 * Math.cos(a));
      tip.rotation.set(.22 * Math.cos(a), .21, a - Math.PI / 2);
      tip.scale.set(.76, .3 + open * (.59 + (i % 2) * .40), .76);
      light(tip, frame, open * (.65 + punch * .45));
    });
    light(backlight, frame, .24 + open * .34 + punch * .33);
    front(frame);
    wind(frame);
  });
}

function afterimage(stage: EffectStage, event: FullScreenVfxEvent): EffectAnimation {
  const cue = .29;
  const path = new T.CubicBezierCurve3(v(-7.3, -1.65, -2.9), v(-3.15, -.14, 1.68), v(1.23, 3.07, -2.3), v(7.6, .86, 4.3));
  const ghostGeometries = {
    body: new T.CapsuleGeometry(.19, .58, 5, 10),
    blade: new T.OctahedronGeometry(.58, 0),
  };
  const shades = Array.from({ length: 6 }, (_, i) => {
    const shade = rig(stage);
    const cloak = fx(shade, ghostGeometries.body, 'shield', stage.primary);
    const wake = fx(shade, ghostGeometries.blade, 'mysticRune', stage.secondary);
    const leading = i === 0;
    cloak.rotation.z = -1.06;
    wake.position.set(-.38, -.07, -.18);
    wake.scale.set(1.76, .56, .48);
    return { shade, cloak, wake, leading };
  });
  const wing = arc(stage, 4.7, .67, 1.88, 5.8);
  const slipstream = addParticles(stage, event, 'slash', cue);
  return shot(stage, cue, { pan: 1.81, tilt: .81, roll: -.23, dolly: .66, drift: .96 }, frame => {
    const { t, aspect } = frame;
    shades.forEach(({ shade, cloak, wake, leading }, i) => {
      const delay = i * .053;
      const travel = smoothstep(t, .05 + delay, .53 + delay * .59);
      path.getPoint(travel, shade.world.position);
      shade.world.position.x *= Math.max(1, aspect / 1.62);
      shade.world.rotation.set(.26 + .48 * t, -.8 + travel * 1.4, .40 - .25 * travel);
      shade.world.scale.setScalar(1.46 - i * .082 + travel * .63);
      const opacity = beat(t, .035 + delay, .73 + delay * .68) * (leading ? 1 : .63 - i * .058);
      light(cloak, frame, opacity);
      light(wake, frame, opacity * 1.14);
    });
    wing.rotation.set(.35, -.46, 1.37 - t * .38);
    wing.position.set(-.7 + t * 2.22, -.20, -1 + t * 2.93);
    light(wing, frame, beat(t, .08, .63) * .90, smoothstep(t, .08, .43) * 1.29);
    slipstream(frame);
  });
}

function reverseRing(stage: EffectStage, event: FullScreenVfxEvent): EffectAnimation {
  const cue = .43;
  const gyroscope = rig(stage);
  const outer = ring(gyroscope, 90, .049);
  const inner = ring(gyroscope, 72, .032);
  outer.scale.setScalar(2.42);
  inner.scale.setScalar(2.0);
  const arrows = [-1, 1].map(side => {
    const tail = arc(gyroscope, 2.41, .40, 2.04, side * 1.68, side === 1 ? stage.secondary : stage.primary);
    tail.position.x = 1.65;
    const pivot = add(gyroscope.world, new T.Group());
    pivot.add(tail);
    const head = fx(gyroscope, new T.ConeGeometry(.31, .84, 5), 'shield');
    pivot.add(head);
    head.position.set(1.17, 2.02, .57);
    head.rotation.z = .96;
    return { side, pivot, tail, head };
  });
  const sync = wave(stage, cue, 1.16, 9);
  const dust = addParticles(stage, event, 'orbit', cue);
  return shot(stage, cue, { pan: -.46, tilt: .38, roll: .28, dolly: .90, drift: -1.18 }, frame => {
    const { t } = frame;
    const flip = smoothstep(t, cue - .15, cue + .21);
    const before = 6.5 * Math.min(t, cue);
    const after = -8.8 * Math.max(0, t - cue);
    const grow = ease(t / .25);
    gyroscope.world.rotation.set(.4 - .55 * flip, -.37 + Math.PI * flip, -.21);
    gyroscope.world.scale.setScalar(.45 + grow * .89);
    gyroscope.world.position.z = 1.34 - frame.punch * .33;
    outer.rotation.y = .36 + t * .41;
    inner.rotation.x = -.55 + t * .81;
    light(outer, frame, grow * (.57 + frame.punch * .48));
    light(inner, frame, grow * .72);
    arrows.forEach(({ side, head, pivot, tail }) => {
      pivot.rotation.z = before + after + (side === 1 ? 0 : Math.PI);
      light(tail, frame, grow * .97, 1.22);
      light(head, frame, grow * .86);
    });
    sync(frame);
    dust(frame);
  });
}

function lightningBreak(stage: EffectStage, event: FullScreenVfxEvent): EffectAnimation {
  const cue = .48;
  const colors = [color(0x36aaff), color(0x73d4ff), color(0xd6f6ff)];
  const gates = Array.from({ length: 3 }, (_, i) => {
    const portal = ring(stage, 6, .075);
    const inward = ring(stage, 36, .041);
    const z = -3.65 + i * 2;
    const strike = .25 + i * .11;
    const center = v(-2.1 + i * 1.73, 1.12 - i * .62, z);
    const fragments = shards(stage, event, 20, strike, center, 10.9);
    return { portal, inward, strike, center, fragments };
  });
  const head = projectile(stage, 2.30);
  const course = new T.CatmullRomCurve3([v(-7, 2.7, -6.6), ...gates.map(gate => gate.center), v(5.3, -.82, 5.12)]);
  const lead = v(0, 0), tail = v(0, 0);
  const segments = gates.map(({ center }, i) =>
    bolt(stage, i ? gates[i - 1].center : v(-6.2, 3.0, -6.7), center, event.id + 50 + i, .098, colors[i]));
  const sparks = addParticles(stage, event, 'burst', cue, v(1.36, -.60, 1.0));
  return shot(stage, cue, { pan: 2.18, tilt: -.71, roll: .24, dolly: 1.54, drift: 1.40 }, frame => {
    const { t } = frame;
    const lunge = smoothstep(t, .10, .73);
    head.move(frame, course.getPoint(lunge, lead), course.getPoint(Math.max(0, lunge - .23), tail), beat(t, .08, .81));
    gates.forEach(({ portal, inward, strike, center, fragments }, i) => {
      const form = ease(t / (strike - .03));
      portal.rotation.set(-.28, .41 - i * .16, (i % 2 ? 1 : -1) * t * 1.39);
      portal.scale.setScalar((1.12 + form * .56) * (1 + i * .10));
      inward.rotation.copy(portal.rotation);
      inward.scale.setScalar(.83 + form * .52 + i * .18);
      portal.position.copy(center);
      inward.position.copy(center);
      const shine = form * (1 - smoothstep(t, strike, strike + .037));
      light(portal, frame, shine * .95);
      light(inward, frame, shine * .83);
      light(segments[i], frame, beat(t, strike - .074, strike + .16) * 1.25);
      fragments(frame);
    });
    sparks(frame);
  });
}

function zapDraw(stage: EffectStage, event: FullScreenVfxEvent): EffectAnimation {
  const cue = .38;
  const deck = rig(stage);
  const cards = Array.from({ length: 5 }, (_, i) => {
    const card = add(deck.world, makeCard(stage.primary, stage.secondary));
    card.rotation.x = -Math.PI / 2;
    card.position.y = i * .081;
    return card;
  });
  const pulled = add(stage.world, makeCard(stage.primary, stage.secondary));
  const start = v(-1.90, -.59, -.53);
  const path = new T.CubicBezierCurve3(start, v(-1.75, 2.85, -.1), v(2.63, 2.53, 1.2), v(2.15, .36, 4.31));
  const laser = bolt(stage, v(-6.7, 2.9, -2.5), start, event.id, .063);
  const trail = arc(stage, 3.9, .36, 2.2, 4.5);
  const spark = addParticles(stage, event, 'slash', cue, start);
  const field = glow(stage, 7, -1.4);
  return shot(stage, cue, { pan: 1.42, tilt: .95, roll: -.21, dolly: 1.21, drift: -.94 }, frame => {
    const { t } = frame;
    const ready = ease(t / .25);
    const yank = ease((t - cue) / .45);
    deck.world.position.set(start.x, -1.07, start.z);
    deck.world.rotation.set(.08 + t * .52, -.24 + t * .76, -.22);
    deck.world.scale.setScalar(.68 + ready * .91);
    cards.forEach((card, i) => light(card, frame, ready * (1 - yank * .36) * (i === 4 ? 1 - yank : 1)));
    path.getPoint(yank, pulled.position);
    pulled.rotation.set(-Math.PI / 2 + yank * 1.34, yank * (TAU + .31), yank * -.26);
    pulled.scale.setScalar(1.28 + yank * .69);
    light(pulled, frame, beat(t, cue - .009, .99));
    light(laser, frame, beat(t, .13, .59));
    trail.position.set(-1.4 + yank * 1.93, .49, -.87 + yank * 2.16);
    trail.rotation.set(.21, -.57 + yank * .41, .87 - yank * .78);
    light(trail, frame, beat(t, cue - .03, .89), yank * 1.28);
    light(field, frame, .18 + frame.punch * .62);
    spark(frame);
  });
}

function burnEvade(stage: EffectStage, event: FullScreenVfxEvent): EffectAnimation {
  const cue = .47;
  const fire = color(0xfb632b);
  const offered = [-1, 1].map((side, i) => {
    const card = add(stage.world, makeCard(stage.primary, color(0x99e8ff)));
    const ember = plasma(stage, .5, fire);
    const flame = fx(stage, new T.SphereGeometry(.63, 24, 16), 'corona', fire, color(0xffd27a));
    return { side, card, ember, flame, ignite: cue + i * .055 };
  });
  const gateway = ring(stage, 8, .085);
  const dark = glow(stage, 10, -2.45);
  const escape = projectile(stage, 2.37);
  const path = new T.CubicBezierCurve3(v(-4.8, -.21, -3.4), v(.63, 2.8, -1.58), v(1.81, -1.16, 2.6), v(7.2, .84, 4.42));
  const head = v(0, 0), tail = v(0, 0);
  const ember = addParticles({ ...stage, primary: fire }, event, 'burst', cue, v(0, -.78, .61));
  const wake = arc(stage, 4.41, .62, 2.20, 4.1);
  return shot(stage, cue, { pan: 1.26, tilt: -.63, roll: .18, dolly: 1.04, drift: -.64 }, frame => {
    const { t } = frame;
    const deploy = ease(t / .28);
    offered.forEach(({ side, card, ember: fireball, flame, ignite }) => {
      const burn = smoothstep(t, ignite, ignite + .28);
      card.position.set(side * (1.71 + .44 * burn), -.51 + deploy * .77 + .24 * burn, -.48 + deploy * 1.19);
      card.rotation.set(.12 + burn * .35, side * (.32 + burn * 1.35), -side * (.20 + burn * .62));
      card.scale.setScalar(.84 + deploy * .61);
      light(card, frame, beat(t, .045, .86), -.15 + burn * 1.19);
      fireball.position.copy(card.position).add(v(0, -.45 + burn * 1.15, .12));
      fireball.scale.set(.41 + burn * .40, .43 + burn * 1.12, .61);
      fireball.rotation.y = t * 2.52;
      flame.position.copy(fireball.position);
      flame.scale.copy(fireball.scale);
      light(fireball, frame, beat(t, ignite - .04, ignite + .42) * (1 - burn * .53));
      light(flame, frame, beat(t, ignite + .03, ignite + .45));
    });
    const leave = smoothstep(t, cue - .03, .87);
    escape.move(frame, path.getPoint(leave, head), path.getPoint(Math.max(0, leave - .30), tail), beat(t, cue, .96));
    gateway.rotation.set(.1, .8 - t * .41, t * 2.20);
    gateway.scale.setScalar(.59 + deploy * 1.76 + leave * .56);
    gateway.position.z = -1.50 + leave * 1.28;
    light(gateway, frame, deploy * (.51 + leave * .57));
    wake.position.set(-1.4 + leave * 3, -.10, leave * 2);
    wake.rotation.set(.29, -.63 + leave * .48, .9 - leave * .64);
    light(wake, frame, beat(t, cue, .96), leave * 1.25);
    light(dark, frame, .32 + frame.punch * .52);
    ember(frame);
  });
}

const combatEffects = {
  defuseLaser: { standard, luckyClover, sacrificeBurn, crimsonRescue, phoenix4Draw },
  energySlash: { doubleArc, sniperLance, selfBeats3, shatter2, halveBlade, skyHoming },
  crystalShield: { amberShell, goldenCrown, shatterNope, hexMirror, fireWallNope, empCrush, solarHalo },
  mirageDash: { afterimage, reverseRing, lightningBreak, zapDraw, burnEvade },
} satisfies Partial<Record<FullScreenVfxEvent['effectKind'], Record<string, Build>>>;

export function createCombatAndDefenseAnimation(stage: EffectStage, event: FullScreenVfxEvent): EffectAnimation | undefined {
  if (!Object.hasOwn(combatEffects, event.effectKind)) return undefined;
  const variants: Record<string, Build> = combatEffects[event.effectKind as keyof typeof combatEffects];
  if (!Object.hasOwn(variants, event.variant)) return undefined;
  return variants[event.variant](stage, event);
}
