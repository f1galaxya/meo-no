import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  applyCatCardMotion,
  createCatCardMotion,
  getCardPlayIntensity,
  triggerCatCardMotion,
} from './catCardMotion.ts';

function makeRig(pawSide: 1 | -1 = 1) {
  const paw = new THREE.Group();
  paw.position.set(0.26 * pawSide, 0.28, 0.36);
  const offPaw = new THREE.Group();
  offPaw.position.set(-0.26 * pawSide, 0.28, 0.36);
  const body = new THREE.Group();
  const head = new THREE.Group();
  const tail = new THREE.Group();
  tail.rotation.x = -0.85;
  const handFan = new THREE.Group();
  handFan.position.set(0, 0.42, 0.61);

  return {
    paw,
    offPaw,
    body,
    head,
    tail,
    handFan,
    motion: createCatCardMotion({
      paw,
      offPaw,
      body,
      head,
      tail,
      handFan,
      pawSide,
    }),
  };
}

describe('catCardMotion', () => {
  it('runs 3-beat wind-up, forward paw snap, and clean elastic settle for play & slam', () => {
    const rig = makeRig(1);
    triggerCatCardMotion(rig.motion, 'play', 1);

    // Beat 1: Wind-up (~0.09s / 0.56s = 0.16)
    const windPose = applyCatCardMotion(rig.motion, 0.09, false, false);
    expect(rig.body.rotation.x).toBeLessThan(0);
    expect(windPose.bodyYawOffset).toBeLessThan(0);
    expect(rig.paw.position.y).toBeGreaterThan(0.28);

    // Beat 2: Snap forward throw (~0.24s / 0.56s = 0.43)
    const throwPose = applyCatCardMotion(rig.motion, 0.15, false, false);
    expect(rig.body.rotation.x).toBeGreaterThan(0);
    expect(throwPose.bodyOffsetZ).toBeGreaterThan(0.2);
    expect(rig.paw.position.z).toBeGreaterThan(0.7);
    expect(rig.offPaw.position.z).toBeLessThan(0.36);

    // Finish & settle cleanly back to resting transforms
    const endPose = applyCatCardMotion(rig.motion, 0.45, false, false);
    expect(rig.motion.active).toBeNull();
    expect(endPose).toEqual({ bodyOffsetY: 0, bodyOffsetZ: 0, bodyYawOffset: 0 });
    expect(rig.paw.position.z).toBeCloseTo(0.36, 5);
    expect(rig.paw.position.y).toBeCloseTo(0.28, 5);
    expect(rig.body.rotation.x).toBe(0);
    expect(rig.tail.rotation.x).toBeCloseTo(-0.85, 5);
  });

  it('amplifies slam relative to normal play and mirrors left-paw throws for socialPose 2', () => {
    const normal = makeRig(1);
    const slam = makeRig(-1);
    triggerCatCardMotion(normal.motion, 'play', 1);
    triggerCatCardMotion(slam.motion, 'slam', 1.25);

    // Beat 1 wind-up swings left paw outward (< -0.26)
    applyCatCardMotion(slam.motion, 0.10, false, false);
    expect(slam.paw.position.x).toBeLessThan(-0.26);

    // Beat 2 forward snap swings inward toward center table (> -0.26) with mirrored yaw
    const pNormal = applyCatCardMotion(normal.motion, 0.24, false, false);
    const pSlam = applyCatCardMotion(slam.motion, 0.16, false, false);
    expect(Math.abs(pSlam.bodyOffsetZ)).toBeGreaterThan(Math.abs(pNormal.bodyOffsetZ));
    expect(slam.paw.position.x).toBeGreaterThan(-0.26);
    expect(pNormal.bodyYawOffset).toBeGreaterThan(0);
    expect(pSlam.bodyYawOffset).toBeLessThan(0);
  });

  it('animates draw reach-and-snatch and respects reducedMotion', () => {
    const rig = makeRig(1);
    triggerCatCardMotion(rig.motion, 'draw', 1);

    const reachPose = applyCatCardMotion(rig.motion, 0.14, false, false);
    expect(reachPose.bodyOffsetZ).toBeGreaterThan(0.1);
    expect(rig.paw.position.z).toBeGreaterThan(0.6);

    applyCatCardMotion(rig.motion, 0.5, false, false);
    expect(rig.motion.active).toBeNull();
    expect(rig.paw.position.z).toBeCloseTo(0.36, 5);

    // Reduced motion cancels and keeps resting transforms
    triggerCatCardMotion(rig.motion, 'slam', 1.25);
    const rmPose = applyCatCardMotion(rig.motion, 0.1, true, false);
    expect(rig.motion.active).toBeNull();
    expect(rmPose).toEqual({ bodyOffsetY: 0, bodyOffsetZ: 0, bodyYawOffset: 0 });
    expect(rig.paw.position.z).toBeCloseTo(0.36, 5);
  });

  it('classifies aggressive, nope, ritual, and environment cards as slam', () => {
    expect(getCardPlayIntensity('attack')).toEqual({ kind: 'slam', intensity: 1.25 });
    expect(getCardPlayIntensity('nope')).toEqual({ kind: 'slam', intensity: 1.25 });
    expect(getCardPlayIntensity('ritualSupremeOrder')).toEqual({ kind: 'slam', intensity: 1.25 });
    expect(getCardPlayIntensity('envEndlessDungeon')).toEqual({ kind: 'slam', intensity: 1.25 });
    expect(getCardPlayIntensity('skip')).toEqual({ kind: 'play', intensity: 1.0 });
    expect(getCardPlayIntensity('future')).toEqual({ kind: 'play', intensity: 1.0 });
  });
});
