import * as THREE from 'three';

export interface TeaTablePalette {
  woodTint: number;
  edgeColor: number;
  inlayColor: number;
  ceramicColor: number;
  paperColor: number;
  paperEmissive: number;
  lanternLight: number;
  haloColor: number;
  steamColor: number;
}

export const DEFAULT_TEA_TABLE_PALETTE: TeaTablePalette = {
  woodTint: 0xdccac0,
  edgeColor: 0x49281e,
  inlayColor: 0xc09558,
  ceramicColor: 0xa0b9aa,
  paperColor: 0xffe2b8,
  paperEmissive: 0xffb357,
  lanternLight: 0xffbe76,
  haloColor: 0xffbd6c,
  steamColor: 0xf2dffb,
};

/** Walnut tea table for the live match. The playable surface stays at y=.08. */
export function createTeaTable(): {
  group: THREE.Group;
  setPalette(palette: TeaTablePalette): void;
  update(time: number, reducedMotion: boolean): void;
  dispose(): void;
} {
  const group = new THREE.Group();
  group.name = 'live-walnut-tea-table';
  const grain = new Uint8Array(256 * 256 * 4);
  for (let y = 0; y < 256; y += 1) {
    for (let x = 0; x < 256; x += 1) {
      const wave = Math.sin(y * .28 + Math.sin(x * .021) * 5 + Math.sin(y * .065) * 2);
      const fine = Math.sin(y * 2.1 + Math.sin(x * .04) * 3) * 3;
      const i = (y * 256 + x) * 4;
      grain[i] = 113 + wave * 14 + fine;
      grain[i + 1] = 64 + wave * 8 + fine;
      grain[i + 2] = 37 + wave * 5;
      grain[i + 3] = 255;
    }
  }
  const woodTexture = new THREE.DataTexture(grain, 256, 256);
  woodTexture.colorSpace = THREE.SRGBColorSpace;
  woodTexture.wrapS = woodTexture.wrapT = THREE.RepeatWrapping;
  woodTexture.magFilter = THREE.LinearFilter;
  woodTexture.minFilter = THREE.LinearMipmapLinearFilter;
  woodTexture.generateMipmaps = true;
  woodTexture.needsUpdate = true;
  const walnut = new THREE.MeshStandardMaterial({ map: woodTexture, roughness: .84, metalness: .04, color: 0xdccac0 });
  const edge = new THREE.MeshStandardMaterial({ color: 0x49281e, roughness: .58 });
  const inlay = new THREE.MeshStandardMaterial({ color: 0xc09558, roughness: .48, metalness: .28 });
  const ceramic = new THREE.MeshStandardMaterial({ color: 0xa0b9aa, roughness: .24, metalness: .08 });
  const tea = new THREE.MeshStandardMaterial({ color: 0x5f3215, roughness: .18 });
  const black = new THREE.MeshStandardMaterial({ color: 0x242332, roughness: .76 });
  const pink = new THREE.MeshStandardMaterial({ color: 0xc792a6, roughness: .65 });
  const cream = new THREE.MeshStandardMaterial({ color: 0xe9d9bd, roughness: .68 });
  const glow = new THREE.MeshBasicMaterial({ color: 0xffe2a8, transparent: true, opacity: .94 });
  const paper = new THREE.MeshStandardMaterial({ color: 0xffe2b8, emissive: 0xffb357, emissiveIntensity: 1.15, roughness: .82 });
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = group) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const ring = (radius: number, tube: number, y: number, mat: THREE.Material, parent: THREE.Object3D = group) => {
    const mesh = add(new THREE.TorusGeometry(radius, tube, 6, 64), mat, 0, y, 0, parent);
    mesh.rotation.x = Math.PI / 2;
    return mesh;
  };

  add(new THREE.CylinderGeometry(2.85, 2.85, .18, 64), walnut, 0, -.01, 0);
  add(new THREE.CylinderGeometry(2.79, 2.7, .25, 64), edge, 0, -.22, 0);
  ring(2.84, .045, .045, edge);
  ring(2.74, .013, .084, inlay);
  ring(2.65, .009, .084, inlay);
  ring(2.76, .025, -.28, inlay);
  // Repeating carved lozenges catch lantern light around the walnut apron.
  const carvingGeo = new THREE.BoxGeometry(.09, .09, .022);
  for (let i = 0; i < 48; i += 1) {
    const angle = i / 48 * Math.PI * 2;
    const carved = add(carvingGeo, inlay, Math.sin(angle) * 2.78, -.2, Math.cos(angle) * 2.78);
    carved.rotation.set(0, angle, Math.PI / 4);
  }
  const legGeo = new THREE.CylinderGeometry(.14, .2, .64, 10);
  for (const x of [-1.65, 1.65]) for (const z of [-1.3, 1.3]) {
    const leg = add(legGeo, edge, x, -.6, z);
    leg.rotation.z = -x * .06;
    add(new THREE.SphereGeometry(.2, 10, 8), edge, x * 1.025, -.9, z).scale.set(1.15, .42, 1.15);
  }

  // Both lanterns sit behind the piles, away from the draw raycast volume.
  const lanterns: THREE.Group[] = [];
  const haloMats: THREE.MeshBasicMaterial[] = [];
  const lanternLights: THREE.PointLight[] = [];
  for (const x of [-2.05, 2.05]) {
    const lantern = new THREE.Group();
    lantern.position.set(x, .08, -1.28);
    group.add(lantern);
    lanterns.push(lantern);
    add(new THREE.CylinderGeometry(.24, .27, .07, 12), edge, 0, .035, 0, lantern);
    const body = add(new THREE.SphereGeometry(.23, 16, 12), paper, 0, .31, 0, lantern);
    body.scale.set(1, 1.16, 1);
    const ribGeo = new THREE.TorusGeometry(.23, .009, 4, 20);
    for (const h of [.19, .29, .39]) {
      const rib = add(ribGeo, inlay, 0, h, 0, lantern);
      rib.rotation.x = Math.PI / 2;
    }
    add(new THREE.CylinderGeometry(.17, .2, .045, 12), edge, 0, .55, 0, lantern);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xffbd6c, transparent: true, opacity: .07, depthWrite: false,
    });
    haloMats.push(haloMat);
    const halo = add(new THREE.SphereGeometry(.3, 12, 8), haloMat, 0, .31, 0, lantern);
    halo.scale.y = 1.2;
    const light = new THREE.PointLight(0xffbe76, 1.8, 6, 2);
    light.position.set(0, .42, 0);
    lanternLights.push(light);
    lantern.add(light);
  }

  // Small celadon tea service occupies the far side of the table.
  const teaSet = new THREE.Group();
  teaSet.position.set(.1, .08, -1.75);
  group.add(teaSet);
  add(new THREE.CylinderGeometry(.65, .67, .035, 32), edge, 0, .02, 0, teaSet);
  const pot = add(new THREE.SphereGeometry(.23, 16, 12), ceramic, -.08, .21, 0, teaSet);
  pot.scale.y = .82;
  add(new THREE.CylinderGeometry(.12, .16, .04, 16), ceramic, -.08, .38, 0, teaSet);
  add(new THREE.SphereGeometry(.04, 8, 6), inlay, -.08, .42, 0, teaSet);
  const handle = add(new THREE.TorusGeometry(.16, .032, 6, 16), ceramic, -.32, .22, 0, teaSet);
  handle.rotation.y = Math.PI / 2;
  const spout = add(new THREE.ConeGeometry(.07, .26, 10), ceramic, .18, .25, 0, teaSet);
  spout.rotation.z = -.9;
  for (const x of [-.45, .4]) {
    add(new THREE.CylinderGeometry(.105, .075, .14, 12, 1, true), ceramic, x, .1, .27, teaSet);
    add(new THREE.CircleGeometry(.092, 12), tea, x, .163, .27, teaSet).rotation.x = -Math.PI / 2;
  }

  const mascot = new THREE.Group();
  mascot.name = 'sleepy-bomb-cat-mascot';
  mascot.position.set(1.95, .08, .95);
  mascot.rotation.y = -.4;
  group.add(mascot);
  const body = add(new THREE.SphereGeometry(.36, 20, 14), black, 0, .29, 0, mascot);
  body.scale.set(1.2, .82, 1);
  for (const side of [-1, 1]) {
    const ear = add(new THREE.ConeGeometry(.12, .21, 4), black, side * .21, .59, -.01, mascot);
    ear.rotation.z = -side * .3;
    const inner = add(new THREE.ConeGeometry(.065, .12, 4), pink, side * .21, .59, .045, mascot);
    inner.rotation.z = -side * .3;
    const eye = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * .18 - .045, .33, .31),
      new THREE.Vector3(side * .18, .31, .325),
      new THREE.Vector3(side * .18 + .045, .33, .31),
    ]);
    add(new THREE.TubeGeometry(eye, 6, .011, 4, false), cream, 0, 0, 0, mascot);
  }
  add(new THREE.SphereGeometry(.025, 8, 6), pink, 0, .27, .35, mascot);
  const curl = add(new THREE.TorusGeometry(.24, .07, 6, 20, Math.PI * 1.65), black, .2, .13, .1, mascot);
  curl.rotation.x = -Math.PI / 2;
  const fuse = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, .54, -.08), new THREE.Vector3(.02, .75, -.07), new THREE.Vector3(.17, .82, -.04),
  ]);
  add(new THREE.TubeGeometry(fuse, 10, .018, 5, false), inlay, 0, 0, 0, mascot);
  const spark = add(new THREE.SphereGeometry(.035, 8, 6), glow, .17, .82, -.04, mascot);
  const steam = new THREE.Group();
  steam.position.set(.02, .55, -1.75);
  group.add(steam);
  const steamMat = new THREE.MeshBasicMaterial({ color: 0xf2dffb, transparent: true, opacity: .12, depthWrite: false });
  for (let i = 0; i < 3; i += 1) {
    const wisp = add(new THREE.TorusGeometry(.07 + i * .018, .008, 4, 16, Math.PI * 1.45), steamMat, .02 * i, i * .12, 0, steam);
    wisp.rotation.set(.8, i * .7, i * .6);
  }

  return {
    group,
    setPalette(palette) {
      walnut.color.setHex(palette.woodTint);
      edge.color.setHex(palette.edgeColor);
      inlay.color.setHex(palette.inlayColor);
      ceramic.color.setHex(palette.ceramicColor);
      paper.color.setHex(palette.paperColor);
      paper.emissive.setHex(palette.paperEmissive);
      haloMats.forEach((m) => m.color.setHex(palette.haloColor));
      lanternLights.forEach((l) => l.color.setHex(palette.lanternLight));
      steamMat.color.setHex(palette.steamColor);
    },
    update(time, reducedMotion) {
      body.scale.y = .82 + (reducedMotion ? 0 : Math.sin(time * 1.1) * .018);
      spark.scale.setScalar(reducedMotion ? 1 : .75 + Math.sin(time * 7) * .22);
      steam.rotation.y = reducedMotion ? 0 : Math.sin(time * .35) * .35;
      steam.position.y = .55 + (reducedMotion ? 0 : Math.sin(time * .65) * .035);
    },
    dispose() {
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();
      group.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        geometries.add(obj.geometry);
        if (Array.isArray(obj.material)) obj.material.forEach((mat) => materials.add(mat));
        else materials.add(obj.material);
      });
      geometries.forEach((geo) => geo.dispose());
      materials.forEach((mat) => mat.dispose());
      woodTexture.dispose();
      group.removeFromParent();
    },
  };
}
