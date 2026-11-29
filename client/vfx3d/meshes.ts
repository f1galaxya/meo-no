import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { effectMaterial } from './shaders.ts';

const tau = 2 * Math.PI;

function merge(parts: T.BufferGeometry[]) {
  const result = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return result;
}

export function makeCard(primary: T.Color, secondary: T.Color) {
  // Each side has procedural ornamentation. The same burn front crosses both faces and the bevel.
  return new T.Mesh(new RoundedBoxGeometry(.67, .99, .07, 2, .032), effectMaterial('ash', primary, secondary));
}

const pips = [
  [[0, 0]], [[-1, 1], [1, -1]], [[-1, 1], [0, 0], [1, -1]],
  [[-1, 1], [1, 1], [-1, -1], [1, -1]],
  [[-1, 1], [1, 1], [0, 0], [-1, -1], [1, -1]],
  [[-1, 1], [1, 1], [-1, 0], [1, 0], [-1, -1], [1, -1]],
] as const;

export function makeDie(primary: T.Color, secondary: T.Color) {
  const die = new T.Group();
  die.add(new T.Mesh(new RoundedBoxGeometry(1, 1, 1, 3, .105),
    new T.MeshStandardMaterial({ color: primary, roughness: .29, metalness: .42 })));
  const marks = new T.InstancedMesh(new T.SphereGeometry(.063, 10, 6),
    new T.MeshStandardMaterial({ color: secondary, emissive: secondary, emissiveIntensity: .45 }), 21);
  const normals = [
    new T.Vector3(0, 0, 1), new T.Vector3(1, 0, 0), new T.Vector3(0, 1, 0),
    new T.Vector3(0, -1, 0), new T.Vector3(-1, 0, 0), new T.Vector3(0, 0, -1),
  ];
  const forward = new T.Vector3(0, 0, 1);
  const instance = new T.Object3D();
  let index = 0;
  normals.forEach((normal, face) => {
    instance.quaternion.setFromUnitVectors(forward, normal);
    instance.scale.set(1, 1, .28);
    for (const [x, y] of pips[face]) {
      instance.position.set(x * .24, y * .24, .501).applyQuaternion(instance.quaternion);
      instance.updateMatrix();
      marks.setMatrixAt(index++, instance.matrix);
    }
  });
  die.add(marks);
  return die;
}

export function makeCoin(primary: T.Color, secondary: T.Color) {
  const coin = new T.Group();
  const metal = new T.MeshStandardMaterial({ color: primary, metalness: .72, roughness: .29, emissive: primary, emissiveIntensity: .19 });
  const trim = new T.MeshStandardMaterial({ color: secondary, metalness: .54, roughness: .28, emissive: secondary, emissiveIntensity: .36 });
  const disc = new T.CylinderGeometry(.67, .67, .14, 56);
  disc.rotateX(Math.PI / 2);
  coin.add(new T.Mesh(disc, metal));
  const raised: T.BufferGeometry[] = [];
  for (const z of [-.077, .077]) {
    raised.push(new T.TorusGeometry(.59, .032, 6, 56).translate(0, 0, z));
    raised.push(new T.TorusGeometry(.26, .026, 6, 4).translate(0, 0, z));
  }
  for (let i = 0; i < 42; i++) {
    const a = i * tau / 42;
    raised.push(new T.BoxGeometry(.025, .023, .094).rotateZ(a).translate(Math.cos(a) * .665, Math.sin(a) * .665, 0));
  }
  coin.add(new T.Mesh(merge(raised), trim));
  return coin;
}

let palmShape: T.BufferGeometry | undefined;

export function makePalm(material: T.ShaderMaterial) {
  // Cache the CPU mesh only. Each event uploads and disposes its own clone.
  palmShape ??= sculptPalm(material);
  return new T.Mesh(palmShape.clone(), material);
}

// A single rounded surface across the wrist, palm and bent fingers avoids visible seams.
function sculptPalm(material: T.ShaderMaterial) {
  const size = 42;
  const sculpt = new MarchingCubes(size, material, false, false, 12000);
  sculpt.isolation = 0;
  const digits = [
    [-.49, .10, .22, -.88, .61, .37, .156], // thumb
    [-.38, .46, .08, -.48, 1.19, .09, .137],
    [-.11, .52, .04, -.13, 1.35, .06, .142],
    [.17, .49, .01, .22, 1.23, .04, .135],
    [.40, .40, -.03, .53, .99, .01, .115],
  ].map(([ax, ay, az, bx, by, bz, radius]) => {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    return { ax, ay, az, dx, dy, dz, radius, inverse: 1 / (dx * dx + dy * dy + dz * dz) };
  });
  const smoothMax = (a: number, b: number, width: number) => {
    const join = Math.max(width - Math.abs(a - b), 0) / width;
    return Math.max(a, b) + join * join * width * .25;
  };
  for (let z = 0; z < size; z++) {
    const pz = (z / size * 2 - 1) * .71;
    for (let y = 0; y < size; y++) {
      const py = (y / size * 2 - 1) * 1.72 + .13;
      for (let x = 0; x < size; x++) {
        const px = (x / size * 2 - 1) * 1.21;
        const palm = (1 - Math.hypot(px / .57, (py - .13) / .63, pz / .245)) * .29;
        const wrist = .30 - Math.hypot(px * 1.13, py - T.MathUtils.clamp(py, -1.12, -.21), pz * 1.54);
        let field = smoothMax(palm, wrist, .19);
        for (const digit of digits) {
          const a = px - digit.ax, b = py - digit.ay, c = pz - digit.az;
          const f = T.MathUtils.clamp((a * digit.dx + b * digit.dy + c * digit.dz) * digit.inverse, 0, 1);
          const distance = Math.hypot(a - f * digit.dx, b - f * digit.dy, c - f * digit.dz);
          field = smoothMax(field, digit.radius * (1 - .19 * f) - distance, .084);
        }
        sculpt.field[x + y * size + z * size * size] = field;
      }
    }
  }
  sculpt.update();
  const geometry = new T.BufferGeometry();
  for (const name of ['position', 'normal']) {
    const values = sculpt.geometry.getAttribute(name).array.slice(0, sculpt.count * 3);
    geometry.setAttribute(name, new T.BufferAttribute(values, 3));
  }
  sculpt.geometry.dispose();
  geometry.scale(1.21, 1.72, .71);
  geometry.translate(0, .13, 0);
  geometry.normalizeNormals();
  return geometry;
}

export function makeBagua(material: T.ShaderMaterial) {
  const parts: T.BufferGeometry[] = [
    new T.TorusGeometry(1.15, .022, 5, 8),
    new T.TorusGeometry(1.35, .023, 6, 64),
    new T.TorusGeometry(1.43, .009, 5, 64),
    new T.TorusGeometry(.51, .017, 5, 40),
  ];
  for (let sector = 0; sector < 8; sector++) {
    const angle = sector * tau / 8;
    for (let row = 0; row < 3; row++) {
      const y = .76 + row * .09;
      if (sector & (1 << row)) {
        for (const x of [-.101, .101]) {
          parts.push(new T.BoxGeometry(.161, .034, .034).translate(x, y, 0).rotateZ(angle));
        }
      } else {
        parts.push(new T.BoxGeometry(.36, .034, .034).translate(0, y, 0).rotateZ(angle));
      }
    }
  }
  return new T.Mesh(merge(parts), material);
}

export function makeSlash(radius: number, width: number, sweep: number, bend: number, material: T.ShaderMaterial) {
  const points: number[] = [], uv: number[] = [], indices: number[] = [];
  const length = 64, breadth = 4;
  for (let i = 0; i <= length; i++) {
    const u = i / length;
    const a = u * sweep - sweep * .5;
    const taper = Math.pow(Math.sin(Math.PI * u), .62);
    for (let j = 0; j <= breadth; j++) {
      const v = j / breadth;
      const side = v * 2 - 1;
      const r = radius + width * taper * side;
      points.push(Math.cos(a) * r - radius * .70, Math.sin(a) * r,
        (u - .5) * bend + .45 * Math.sin(a) + .38 * side * side);
      uv.push(u, v);
      if (i < length && j < breadth) {
        const k = i * (breadth + 1) + j;
        indices.push(k, k + 1, k + breadth + 1, k + 1, k + breadth + 2, k + breadth + 1);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new T.Mesh(geo, material);
}

export function makeLightning(start: T.Vector3, end: T.Vector3, material: T.ShaderMaterial, seed: number, radius = .048) {
  const parts: T.BufferGeometry[] = [];
  const random = () => {
    const n = Math.sin(++seed * 78.233) * 43758.5453;
    return n - Math.floor(n);
  };
  function trace(from: T.Vector3, to: T.Vector3, segments: number, thickness: number, jitter: number) {
    const curve = new T.CurvePath<T.Vector3>();
    const nodes = [from];
    for (let i = 1; i < segments; i++) {
      const node = from.clone().lerp(to, i / segments);
      node.add(new T.Vector3(random() - .5, random() - .5, random() - .5).multiplyScalar(jitter));
      nodes.push(node);
    }
    nodes.push(to);
    for (let i = 0; i < segments; i++) curve.add(new T.LineCurve3(nodes[i], nodes[i + 1]));
    parts.push(new T.TubeGeometry(curve, segments * 3, thickness, 5));
    return nodes;
  }
  const nodes = trace(start, end, 11, radius, .37);
  for (const i of [2, 4, 6, 8]) {
    const fork = nodes[i].clone().add(new T.Vector3((random() - .5) * 3.5, (random() - .5) * 2, -.5 + random()));
    trace(nodes[i], fork, 4, radius * .45, .19);
  }
  return new T.Mesh(merge(parts), material);
}

export function makeAccretionDisk(inner: number, outer: number, material: T.ShaderMaterial) {
  const vertices: number[] = [], uvs: number[] = [], faces: number[] = [];
  const segments = 96;
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    for (let j = 0; j <= 3; j++) {
      const v = j / 3;
      const r = T.MathUtils.lerp(inner, outer, v);
      vertices.push(Math.cos(u * tau) * r, Math.sin(u * tau) * r, .16 * Math.sin(u * tau * 2) * v);
      uvs.push(u, v);
      if (i < segments && j < 3) {
        const k = 4 * i + j;
        faces.push(k, k + 1, k + 4, k + 1, k + 5, k + 4);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  geo.setIndex(faces);
  geo.computeVertexNormals();
  return new T.Mesh(geo, material);
}

export function makePhoenixWings(material: T.ShaderMaterial) {
  const wings = new T.Group();
  for (const side of [-1, 1]) {
    const feathers = new T.Group();
    for (let i = 0; i < 6; i++) {
      const feather = makeSlash(1.15 + i * .27, .16 + i * .017, 1.81, .66, material);
      feather.position.set(.10 * i, -.13 * i, -.12 * i);
      feather.rotation.set(.3, .15 * i, .72 - i * .26);
      feathers.add(feather);
    }
    feathers.position.x = side * .35;
    feathers.scale.x = side;
    wings.add(feathers);
  }
  return wings;
}

export function makeChains(material: T.Material, count = 13) {
  const link = new T.TorusGeometry(.23, .065, 7, 20);
  link.scale(1.37, .83, 1);
  return Array.from({ length: count }, (_, index) => {
    const piece = new T.Mesh(link, material);
    piece.rotation.x = index % 2 * Math.PI / 2;
    return piece;
  });
}
