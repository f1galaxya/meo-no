import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { computeOrbitedCameraPose } from './matchScene3d.ts';

describe('computeOrbitedCameraPose', () => {
  it('preserves exact resting camera position and target when orbit offsets are zero', () => {
    const restingPos = new THREE.Vector3(0.22, 3.62, 10.65);
    const restingTarget = new THREE.Vector3(0, 1.42, -2.5);
    const pivot = new THREE.Vector3(0, 1.05, 0);
    const outPos = new THREE.Vector3();
    const outTarget = new THREE.Vector3();

    computeOrbitedCameraPose(restingPos, restingTarget, pivot, 0, 0, outPos, outTarget);

    expect(outPos.x).toBeCloseTo(restingPos.x, 4);
    expect(outPos.y).toBeCloseTo(restingPos.y, 4);
    expect(outPos.z).toBeCloseTo(restingPos.z, 4);
    expect(outTarget.distanceTo(restingTarget)).toBeLessThan(1e-5);
  });

  it('supports full 180° and 360° yaw orbit at constant spherical distance and clamps pitch', () => {
    const restingPos = new THREE.Vector3(0, 6.2, 8.6);
    const restingTarget = new THREE.Vector3(0, 0.35, 0.25);
    const pivot = new THREE.Vector3(0, 0.35, 0);
    const baseRadius = restingPos.distanceTo(pivot);

    const pos180 = new THREE.Vector3();
    const target180 = new THREE.Vector3();
    computeOrbitedCameraPose(restingPos, restingTarget, pivot, Math.PI, 0, pos180, target180);

    expect(pos180.distanceTo(pivot)).toBeCloseTo(baseRadius, 4);
    expect(pos180.z).toBeCloseTo(-8.6, 3);
    expect(target180.distanceTo(pivot)).toBeLessThan(1e-5);

    const pos360 = new THREE.Vector3();
    const target360 = new THREE.Vector3();
    computeOrbitedCameraPose(restingPos, restingTarget, pivot, Math.PI * 2, 0, pos360, target360);
    expect(pos360.x).toBeCloseTo(restingPos.x, 3);
    expect(pos360.y).toBeCloseTo(restingPos.y, 3);
    expect(pos360.z).toBeCloseTo(restingPos.z, 3);

    const posHigh = new THREE.Vector3();
    const targetHigh = new THREE.Vector3();
    computeOrbitedCameraPose(restingPos, restingTarget, pivot, 0.5, 5.0, posHigh, targetHigh);
    const highPitch = Math.asin((posHigh.y - pivot.y) / baseRadius);
    expect(highPitch).toBeCloseTo(1.18, 4);

    const posLow = new THREE.Vector3();
    const targetLow = new THREE.Vector3();
    computeOrbitedCameraPose(restingPos, restingTarget, pivot, 0.5, -5.0, posLow, targetLow);
    const lowPitch = Math.asin((posLow.y - pivot.y) / baseRadius);
    expect(lowPitch).toBeCloseTo(0.12, 4);
  });
});
