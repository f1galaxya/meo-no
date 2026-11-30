import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function bevelBlock(width: number, height: number, depth: number) {
  return new RoundedBoxGeometry(width, height, depth, 1, Math.min(width,height,depth)*.24);
}

// Three's generic getTangent allocates two sampled points even with an output target.
export function sampleTangent(curve: THREE.Curve<THREE.Vector3>, u: number, target: THREE.Vector3, scratch: THREE.Vector3) {
  curve.getPoint(Math.max(0,u-.001), scratch);
  return curve.getPoint(Math.min(1,u+.001), target).sub(scratch).normalize();
}

/**
 * Parametric, motion-aligned VFX geometries and zero-allocation dynamic
 * camera-facing strips (fractal lightning & ring-buffer weapon/socket trails).
 */

/**
 * Polar-mapped flat or cupped disc/ring.
 * U = normalized angle [0..1] (seamless), V = normalized radius [0..1].
 */
export function createPolarRingGeometry(
  innerR: number,
  outerR: number,
  thetaSegs = 96,
  radSegs = 12,
  cupHeight = 0,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let ir = 0; ir <= radSegs; ir += 1) {
    const v = ir / radSegs;
    const r = innerR + (outerR - innerR) * v;
    const y = cupHeight * v * v;
    for (let it = 0; it <= thetaSegs; it += 1) {
      const u = it / thetaSegs;
      const ang = u * Math.PI * 2;
      positions.push(Math.cos(ang) * r, y, Math.sin(ang) * r);
      uvs.push(u, v);
    }
  }

  const stride = thetaSegs + 1;
  for (let ir = 0; ir < radSegs; ir += 1) {
    for (let it = 0; it < thetaSegs; it += 1) {
      const a = ir * stride + it;
      const b = a + 1;
      const c = (ir + 1) * stride + it;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export interface ArcRibbonOptions {
  radiusStart?: number;
  radiusEnd?: number;
  width?: number;
  arcAngle?: number;
  yStart?: number;
  yEnd?: number;
  yArch?: number;
  bankAngle?: number;
  bankTwist?: number;
  segsU?: number;
  segsV?: number;
  widthTaper?: number;
}

/**
 * Sweeping 3D slash / helical energy ribbon with calligraphic width tapering and banking.
 * U runs [0..1] along arc length; V runs [0..1] across width.
 */
export function createArcRibbonGeometry({
  radiusStart = 2.0,
  radiusEnd = 2.0,
  width = 0.55,
  arcAngle = Math.PI * 1.65,
  yStart = 0.0,
  yEnd = 0.0,
  yArch = 0.0,
  bankAngle = 0.35,
  bankTwist = 0.0,
  segsU = 72,
  segsV = 4,
  widthTaper = 0.55,
}: ArcRibbonOptions = {}): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iu = 0; iu <= segsU; iu += 1) {
    const u = iu / segsU;
    const theta = u * arcAngle;
    const r = radiusStart + (radiusEnd - radiusStart) * u;
    const cy = yStart + (yEnd - yStart) * u + Math.sin(u * Math.PI) * yArch;
    const cx = Math.cos(theta) * r;
    const cz = Math.sin(theta) * r;

    const radX = Math.cos(theta);
    const radZ = Math.sin(theta);
    const taper = 1.0 - widthTaper * Math.pow(Math.abs(u * 2.0 - 1.0), 2.2);
    const halfW = width * 0.5 * taper;

    const bank = bankAngle + bankTwist * (u - 0.5);
    const cosB = Math.cos(bank);
    const sinB = Math.sin(bank);
    const dirX = radX * cosB;
    const dirY = sinB;
    const dirZ = radZ * cosB;

    for (let iv = 0; iv <= segsV; iv += 1) {
      const v = iv / segsV;
      const offset = (v - 0.5) * 2.0 * halfW;
      positions.push(cx + dirX * offset, cy + dirY * offset, cz + dirZ * offset);
      uvs.push(u, v);
    }
  }

  const stride = segsV + 1;
  for (let iu = 0; iu < segsU; iu += 1) {
    for (let iv = 0; iv < segsV; iv += 1) {
      const a = iu * stride + iv;
      const b = a + 1;
      const c = (iu + 1) * stride + iv;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Open-bottom cupola energy dome with slight base flare for depth-softened contact rims.
 */
export function createEnergyDomeGeometry(
  radius = 3.5,
  segsW = 64,
  segsH = 32,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let ih = 0; ih <= segsH; ih += 1) {
    const v = ih / segsH;
    const phi = (1.0 - v) * (Math.PI * 0.495);
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);
    const r = radius * (sinP * (1.0 + 0.05 * Math.pow(1.0 - v, 3.0)));
    const y = radius * 0.98 * cosP;

    for (let iw = 0; iw <= segsW; iw += 1) {
      const u = iw / segsW;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      positions.push(cosT * r, y, sinT * r);
      normals.push(cosT * sinP, cosP, sinT * sinP);
      uvs.push(u, v);
    }
  }

  const stride = segsW + 1;
  for (let ih = 0; ih < segsH; ih += 1) {
    for (let iw = 0; iw < segsW; iw += 1) {
      const a = ih * stride + iw;
      const b = a + 1;
      const c = (ih + 1) * stride + iw;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Flat-shaded razor shard geometry for crystal shatters, glass bursts, and sparks.
 */
export function createShardGeometry(): THREE.BufferGeometry {
  const geo = new THREE.OctahedronGeometry(0.5, 0);
  geo.scale(0.38, 1.0, 0.22);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Flat-shaded rugged angular rock/debris chunk geometry for impacts and orbiters.
 */
export function createDebrisChunkGeometry(): THREE.BufferGeometry {
  const geo = new THREE.DodecahedronGeometry(0.45, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n = 0.78 + 0.34 * Math.abs(Math.sin(x * 7.3 + y * 11.1 + z * 5.7));
    pos.setXYZ(i, x * n * 1.15, y * n * 0.62, z * n * 0.95);
  }
  geo.computeVertexNormals();
  return geo;
}

export interface LightningUpdateOptions {
  cameraPos: THREE.Vector3;
  seed?: number;
  jitter?: number;
  widthStart?: number;
  widthEnd?: number;
  archY?: number;
}

export interface DynamicLightningStrip {
  mesh: THREE.Mesh;
  update: (start: THREE.Vector3, end: THREE.Vector3, opts: LightningUpdateOptions) => void;
  dispose: () => void;
}

/**
 * Zero-allocation camera-facing jagged fractal lightning ribbon strip.
 * Pass quantized time `Math.floor(t * 24)` into `seed` for crisp 24fps stepped arcs.
 */
export function createLightningStrip(
  segments = 20,
  material: THREE.Material,
): DynamicLightningStrip {
  const vertCount = (segments + 1) * 2;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  for (let i = 0; i <= segments; i += 1) {
    const u = i / segments;
    uvs[i * 4 + 0] = u;
    uvs[i * 4 + 1] = 0;
    uvs[i * 4 + 2] = u;
    uvs[i * 4 + 3] = 1;
    if (i < segments) {
      const a = i * 2;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;

  const pts = Array.from({ length: segments + 1 }, () => new THREE.Vector3());
  const tmpDir = new THREE.Vector3();
  const tmpRight = new THREE.Vector3();
  const tmpUp = new THREE.Vector3();
  const tmpSeg = new THREE.Vector3();
  const tmpToCam = new THREE.Vector3();
  const tmpSide = new THREE.Vector3();

  function update(
    start: THREE.Vector3,
    end: THREE.Vector3,
    {
      cameraPos,
      seed = 1,
      jitter = 0.55,
      widthStart = 0.14,
      widthEnd = 0.04,
      archY = 0.0,
    }: LightningUpdateOptions,
  ): void {
    tmpDir.subVectors(end, start);
    const len = tmpDir.length();
    if (len < 1e-4) {
      mesh.visible = false;
      return;
    }
    mesh.visible = true;
    tmpDir.divideScalar(len);

    if (Math.abs(tmpDir.y) < 0.92) {
      tmpRight.set(0, 1, 0).cross(tmpDir).normalize();
    } else {
      tmpRight.set(1, 0, 0).cross(tmpDir).normalize();
    }
    tmpUp.crossVectors(tmpDir, tmpRight).normalize();

    let state = seed >>> 0;
    let driftR = 0;
    let driftU = 0;

    for (let i = 0; i <= segments; i += 1) {
      const u = i / segments;
      const env = Math.sin(u * Math.PI);
      if (i > 0 && i < segments) {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        driftR = driftR * 0.45 + (state / 4294967296 - 0.5) * 2.0 * jitter;
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        driftU = driftU * 0.45 + (state / 4294967296 - 0.5) * 2.0 * jitter;
      } else {
        driftR = 0;
        driftU = 0;
      }
      pts[i]
        .lerpVectors(start, end, u)
        .addScaledVector(tmpRight, driftR * env)
        .addScaledVector(tmpUp, driftU * env);
      pts[i].y += archY * env;
    }

    for (let i = 0; i <= segments; i += 1) {
      const u = i / segments;
      const p = pts[i];
      if (i < segments) tmpSeg.subVectors(pts[i + 1], p);
      else tmpSeg.subVectors(p, pts[i - 1]);
      if (tmpSeg.lengthSq() < 1e-8) tmpSeg.copy(tmpDir);
      else tmpSeg.normalize();

      tmpToCam.subVectors(cameraPos, p);
      if (tmpToCam.lengthSq() < 1e-8) tmpToCam.set(0, 1, 0);
      else tmpToCam.normalize();

      tmpSide.crossVectors(tmpSeg, tmpToCam);
      if (tmpSide.lengthSq() < 1e-8) tmpSide.copy(tmpRight);
      else tmpSide.normalize();

      const hw = (widthStart + (widthEnd - widthStart) * u) * 0.5;
      const v0 = i * 6;
      positions[v0 + 0] = p.x - tmpSide.x * hw;
      positions[v0 + 1] = p.y - tmpSide.y * hw;
      positions[v0 + 2] = p.z - tmpSide.z * hw;
      positions[v0 + 3] = p.x + tmpSide.x * hw;
      positions[v0 + 4] = p.y + tmpSide.y * hw;
      positions[v0 + 5] = p.z + tmpSide.z * hw;
    }
    posAttr.needsUpdate = true;
  }

  return {
    mesh,
    update,
    dispose() {
      geo.dispose();
    },
  };
}

/** Beveled architecture and flowing organic profiles share an indexed lathe. */
export function sculptProfile(profile: readonly (readonly [radius: number, y: number])[], sides = 24) {
  return new THREE.LatheGeometry(profile.map(([radius, y]) => new THREE.Vector2(radius, y)), sides);
}

export function sculptRibbon(route: THREE.Curve<THREE.Vector3>, width: number, twist = .65, segments = 42) {
  const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
  const center = new THREE.Vector3(), tangent = new THREE.Vector3();
  const normal = new THREE.Vector3(), across = new THREE.Vector3(), binormal = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    route.getPoint(u, center);
    route.getTangent(u, tangent);
    normal.set(0, Math.abs(tangent.y) > .87 ? 0 : 1, Math.abs(tangent.y) > .87 ? 1 : 0);
    across.crossVectors(tangent, normal).normalize();
    binormal.crossVectors(tangent, across);
    const bank = twist * (u - .5);
    const edge = width * (.18 + .82 * Math.sin(Math.PI * u) ** .72);
    for (let j = 0; j < 5; j++) {
      const v = j / 4, offset = edge * (v * 2 - 1);
      const cup = edge * (2 * v - 1) ** 2 * .27;
      const x = Math.cos(bank) * offset, y = Math.sin(bank) * offset + cup;
      positions.push(center.x + across.x * x + binormal.x * y,
        center.y + across.y * x + binormal.y * y, center.z + across.z * x + binormal.z * y);
      uvs.push(u, v);
      if (i > 0 && j > 0) {
        const idx = i * 5 + j;
        indices.push(idx - 6, idx - 5, idx - 1, idx - 5, idx, idx - 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** A thin, two-sided lens with an elliptical fluted rim. */
export function carvedLens(radius: number, sides = 24, thickness = .20) {
  const shape = sculptProfile([[0,-thickness*.46],[radius*.66,-thickness*.38],[radius*.93,-thickness*.29],
    [radius,-thickness*.18],[radius,thickness*.18],[radius*.92,thickness*.3],[radius*.68,thickness*.44],[0,thickness*.5]],sides);
  return shape.rotateX(Math.PI/2);
}

export function foldedSpire(height: number, width: number, seed: number) {
  const shape = sculptProfile([[width*.56,-height*.48],[width*.69,-height*.37],[width*.5,-height*.21],
    [width*.57,-height*.06],[width*.32,height*.18],[width*.28,height*.31],[.001,height*.56]],7);
  const p = shape.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), x = p.getX(i), z = p.getZ(i);
    const rise = y/height+.5, a = Math.atan2(z,x);
    const shoulder = 1+.17*Math.cos(a*3+seed+rise*4);
    p.setXYZ(i,x*shoulder+.23*width*Math.sin(rise*3+seed),y,z*shoulder+rise*.45*width*Math.cos(seed));
  }
  shape.computeVertexNormals();
  return shape;
}

export function cloudColumn(cap: boolean) {
  const geometry = sculptProfile(cap ? [
    [.24, -.39], [.70, -.34], [1.20, -.23], [1.55, -.04], [1.70, .22],
    [1.62, .46], [1.43, .66], [1.19, .73], [.83, .78], [.45, .69], [0, .63],
  ] : [
    [.73, -1.35], [.51, -1.20], [.39, -.89], [.32, -.57], [.41, -.29],
    [.44, -.10], [.60, .20], [.63, .53], [.79, .79], [.46, 1.06], [0, 1.17],
  ], 48);
  const pos = geometry.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const a = Math.atan2(z,x);
    const folds = 1 + .13 * Math.cos(a*7+y*3.2) + .067 * Math.sin(a*11-y*7.1);
    pos.setXYZ(i, x*folds, y + Math.hypot(x,z)*.095*Math.sin(a*5+y*4), z*folds);
  }
  geometry.computeVertexNormals();
  return geometry;
}
