import * as THREE from 'three';

// A rooted, tapered curl keeps the tail attached while the existing rig sways it.
export function createCatTailGeometry(length: number, radius: number): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, length * 0.25, -length * 0.18),
    new THREE.Vector3(length * 0.2, length * 0.65, -length * 0.24),
    new THREE.Vector3(length * 0.33, length * 0.95, -length * 0.12),
    new THREE.Vector3(length * 0.2, length, 0),
  ]);
  const segments = 20;
  const sides = 8;
  const geometry = new THREE.TubeGeometry(curve, segments, radius, sides, false);
  const positions = geometry.getAttribute('position');
  const point = new THREE.Vector3();
  for (let ring = 0; ring <= segments; ring += 1) {
    const t = ring / segments;
    curve.getPointAt(t, point);
    const taper = Math.pow(1 - t, 0.45) * 0.94 + 0.06;
    for (let side = 0; side <= sides; side += 1) {
      const index = ring * (sides + 1) + side;
      positions.setXYZ(
        index,
        point.x + (positions.getX(index) - point.x) * taper,
        point.y + (positions.getY(index) - point.y) * taper,
        point.z + (positions.getZ(index) - point.z) * taper,
      );
    }
  }
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

// Work in a common head space so live seats and the demo share facial proportions.
export function addCatFaceDetails(
  head: THREE.Group,
  scale: number,
  cream: THREE.Material,
  ink: THREE.Material,
): void {
  const face = new THREE.Group();
  face.scale.setScalar(scale);
  head.add(face);
  const muzzleGeometry = new THREE.SphereGeometry(0.105, 12, 8);
  const whiskerPositions: number[] = [];
  for (const side of [-1, 1]) {
    const muzzle = new THREE.Mesh(muzzleGeometry, cream);
    muzzle.position.set(side * 0.078, -0.09, 0.356);
    muzzle.scale.set(1, 0.7, 0.65);
    face.add(muzzle);
    for (let row = 0; row < 3; row += 1) {
      const startY = -0.065 - row * 0.028;
      const endY = startY + (1 - row) * 0.045;
      whiskerPositions.push(
        side * 0.15, startY - 0.004, 0.37,
        side * 0.39, endY, 0.31,
        side * 0.15, startY + 0.004, 0.37,
        side * 0.15, startY + 0.004, 0.37,
        side * 0.39, endY, 0.31,
        side * 0.15, startY - 0.004, 0.37,
      );
    }
  }
  const whiskerGeometry = new THREE.BufferGeometry();
  whiskerGeometry.setAttribute('position', new THREE.Float32BufferAttribute(whiskerPositions, 3));
  whiskerGeometry.computeVertexNormals();
  const whiskers = new THREE.Mesh(whiskerGeometry, ink);
  face.add(whiskers);
  const mouthCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.075, -0.12, 0.412),
    new THREE.Vector3(-0.035, -0.14, 0.422),
    new THREE.Vector3(0, -0.11, 0.425),
    new THREE.Vector3(0.035, -0.14, 0.422),
    new THREE.Vector3(0.075, -0.12, 0.412),
  ]);
  face.add(new THREE.Mesh(new THREE.TubeGeometry(mouthCurve, 12, 0.006, 4, false), ink));
}
