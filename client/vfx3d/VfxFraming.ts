import * as T from 'three';

export interface VfxTableElements {
  playfield?: HTMLElement | null;
  handDock?: HTMLElement | null;
}

export function trackTable(canvas: HTMLCanvasElement, { playfield, handDock }: VfxTableElements = {}) {
  const piles = playfield?.querySelector('.table-piles-stage');
  const opponents = playfield?.querySelector('.table-players-bar');
  const frame = { x: 0, y: 0, left: 0, right: 0, top: 0, bottom: 0 };

  function measure() {
    const viewport = canvas.getBoundingClientRect();
    const width = viewport.width || window.innerWidth;
    const height = viewport.height || window.innerHeight;
    const arena = playfield?.getBoundingClientRect();
    const pileZone = piles?.getBoundingClientRect();
    const bar = opponents?.getBoundingClientRect();
    const dock = handDock?.getBoundingClientRect();

    frame.left = Math.max(0, (arena?.left ?? viewport.left) - viewport.left);
    frame.right = arena ? Math.min(width, arena.right - viewport.left) : width;
    frame.top = Math.max(0, (bar?.bottom ?? arena?.top ?? viewport.top) - viewport.top);
    frame.bottom = Math.min(height - 60, (dock?.top ?? arena?.bottom ?? viewport.top + height) - viewport.top);
    if (frame.right <= frame.left) {
      frame.left = 0;
      frame.right = width;
    }
    if (frame.bottom <= frame.top) {
      frame.top = 0;
      frame.bottom = height - 60;
    }
    const hasPiles = pileZone && pileZone.width > 0 && pileZone.height > 0;
    frame.x = hasPiles ? pileZone.left + pileZone.width * .5 - viewport.left : (frame.left + frame.right) * .5;
    frame.y = hasPiles ? pileZone.top + pileZone.height * .5 - viewport.top :
      arena ? (frame.top + frame.bottom) * .5 : height * .45;
    // A scrolled-away pile should reframe to the visible playfield.
    if (frame.y <= frame.top || frame.y >= frame.bottom) frame.y = (frame.top + frame.bottom) * .5;
  }

  const observer = new ResizeObserver(measure);
  observer.observe(canvas);
  if (playfield) observer.observe(playfield);
  if (piles) observer.observe(piles);
  if (opponents) observer.observe(opponents);
  if (handDock) observer.observe(handDock);
  window.addEventListener('scroll', measure, true);
  measure();
  return {
    frame,
    measure,
    dispose() {
      observer.disconnect();
      window.removeEventListener('scroll', measure, true);
    },
  };
}

function silhouettePoints(geometry: T.BufferGeometry) {
  const positions = geometry.getAttribute('position');
  const points = new Float32Array(26 * 3);
  let count = 0;
  // Keep extreme vertices in 26 directions. Rotated AABB corners would inflate
  // the apparent size of spheres, curved ribbons and palms by up to sqrt(3).
  for (let z = -1; z <= 1; z++) {
    for (let y = -1; y <= 1; y++) {
      for (let x = -1; x <= 1; x++) {
        if (x === 0 && y === 0 && z === 0) continue;
        let best = -Infinity;
        for (let i = 0; i < positions.count; i++) {
          const vx = positions.getX(i), vy = positions.getY(i), vz = positions.getZ(i);
          const dot = vx * x + vy * y + vz * z;
          if (dot <= best) continue;
          best = dot;
          points[count] = vx;
          points[count + 1] = vy;
          points[count + 2] = vz;
        }
        count += 3;
      }
    }
  }
  return points;
}

export function fitHero(world: T.Group) {
  const subjects: { mesh: T.Mesh; points: Float32Array }[] = [];
  world.traverse(object => {
    if (!(object instanceof T.Mesh) || !object.userData.frameAsHero) return;
    subjects.push({ mesh: object, points: silhouettePoints(object.geometry) });
  });
  const view = new T.Matrix4();
  const point = new T.Vector3();

  return (camera: T.PerspectiveCamera, table: ReturnType<typeof trackTable>['frame'], width: number, height: number, mobile: boolean) => {
    const span = Math.max(1, table.bottom - table.top);
    if (!subjects.length) {
      return Math.min(1.48, camera.aspect * 1.02, span / height * 1.96);
    }
    // Fit the silhouette at unit scale, taking perspective and the asymmetric
    // space above and below the anchor into account. Glows and debris are free to spill.
    const f = Math.tan(T.MathUtils.degToRad(camera.fov / 2));
    const left = Math.max(.04, (table.x - table.left) / width) * (mobile ? .86 : .95);
    const right = Math.max(.04, (table.right - table.x) / width) * (mobile ? .86 : .95);
    // Leave room for the surface displacement in the plasma and ribbon shaders.
    const vertical = span * (mobile ? .425 : .40);
    const top = Math.min(vertical, Math.max(16, table.y - table.top - 10)) / height;
    const bottom = Math.min(vertical, Math.max(16, table.bottom - table.y - 10)) / height;
    const distance = camera.position.distanceTo(world.position);
    let scale = mobile ? 1.22 : 1.55;
    world.scale.setScalar(1);
    world.updateMatrixWorld(true);
    for (const { mesh, points } of subjects) {
      let visible = true;
      for (let parent: T.Object3D | null = mesh; parent && parent !== world; parent = parent.parent) {
        if (!parent.visible || parent.scale.lengthSq() < .0001) { visible = false; break; }
      }
      if (!visible) continue;
      view.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld);
      for (let i = 0; i < points.length; i += 3) {
        point.fromArray(points, i).applyMatrix4(view);
        const depth = point.z + distance;
        const denomX = depth + Math.abs(point.x) / (2 * f * camera.aspect * (point.x < 0 ? left : right));
        const denomY = depth + Math.abs(point.y) / (2 * f * (point.y < 0 ? bottom : top));
        scale = Math.min(scale, distance / Math.max(distance * .01, denomX, denomY));
      }
    }
    return scale;
  };
}
