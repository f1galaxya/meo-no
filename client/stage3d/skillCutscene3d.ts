import * as THREE from 'three';
import type { CardType } from '../../shared/types.ts';
import {
  generateLightningPolyline,
  getCutscenePhase,
  getCutsceneSpec,
  type CutscenePhaseName,
  type CutscenePhaseProgress,
  type FullScreenCutsceneSpec,
} from './cutsceneCatalog.ts';

export { generateLightningPolyline };

export const ATTACK_CUTSCENE_DURATION_SEC = 2.45;

export type CutscenePhase = CutscenePhaseName;

export interface AttackCutscenePhaseState {
  phase: CutscenePhase;
  phaseProgress: number;
  overallProgress: number;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

function easeOutBack(t: number): number {
  const x = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

/** Preserve exact attack phase timings for backward compatibility and tests. */
export function getAttackCutscenePhase(elapsedSec: number): AttackCutscenePhaseState {
  return getCutscenePhase(elapsedSec, ATTACK_CUTSCENE_DURATION_SEC);
}

export interface SkillCutsceneOptions {
  cardType: CardType;
  reducedMotion?: boolean;
  onComplete?: () => void;
}

interface BoltSlot {
  line: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  positions: Float32Array;
  baseStart: THREE.Vector3;
  baseEnd: THREE.Vector3;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
}

interface PropUpdateContext {
  phase: CutscenePhaseName;
  p: number;
  overall: number;
  elapsed: number;
  flickerSeed: number;
  calm: number;
}

export class SkillCutscene3D {
  private readonly host: HTMLElement;
  private readonly spec: FullScreenCutsceneSpec;
  private readonly reducedMotion: boolean;
  private readonly onComplete?: () => void;
  private readonly disposableGeos: THREE.BufferGeometry[] = [];
  private readonly disposableMats: THREE.Material[] = [];

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private rafId: number | null = null;
  private fallbackTimerId: ReturnType<typeof setTimeout> | null = null;
  private disposed = false;
  private completed = false;
  private startMs = 0;

  // Shared hero cat & environment rigs
  private catGroup: THREE.Group | null = null;
  private catLeftPaw: THREE.Mesh | null = null;
  private swordArmPivot: THREE.Group | null = null;
  private scarfLeft: THREE.Mesh | null = null;
  private scarfRight: THREE.Mesh | null = null;
  private swordTipOrb: THREE.Mesh | null = null;
  private swordTrail: THREE.Mesh | null = null;
  private cloudRings: THREE.Mesh[] = [];
  private qiRings: THREE.Mesh[] = [];
  private sparks: SparkParticle[] = [];
  private stormPointLight: THREE.PointLight | null = null;
  private flashLight: THREE.PointLight | null = null;

  // Card-specific prop rig
  private propUpdater: ((ctx: PropUpdateContext) => void) | null = null;

  constructor(host: HTMLElement, opts: SkillCutsceneOptions) {
    this.host = host;
    this.spec = getCutsceneSpec(opts.cardType);
    this.reducedMotion = Boolean(opts.reducedMotion);
    this.onComplete = opts.onComplete;

    const initialized = this.initScene();
    this.startMs = performance.now();

    if (initialized) {
      this.onResize();
      window.addEventListener('resize', this.onResize);
      this.loop(this.startMs);
    } else {
      this.fallbackTimerId = setTimeout(() => {
        this.finish();
      }, this.spec.durationSec * 1000);
    }
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.disposableGeos.push(geo);
    return geo;
  }

  private trackMat<T extends THREE.Material>(mat: T): T {
    this.disposableMats.push(mat);
    return mat;
  }

  private initScene(): boolean {
    try {
      const width = Math.max(320, this.host.clientWidth || window.innerWidth || 1280);
      const height = Math.max(240, this.host.clientHeight || window.innerHeight || 720);

      const renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      });
      renderer.setClearColor(0x000000, 0);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height, false);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      this.host.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(52, width / height, 0.1, 120);
      camera.position.set(0, 0.75, 6.2);
      camera.lookAt(0, 1.05, 0);

      const ambient = new THREE.AmbientLight(0xdbeafe, 0.92);
      scene.add(ambient);

      const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.55);
      keyLight.position.set(2.8, 5.5, 4.2);
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(this.spec.primaryHex, 2.3);
      rimLight.position.set(-3.6, 3.2, -3.5);
      scene.add(rimLight);

      const stormLight = new THREE.PointLight(this.spec.primaryHex, 2.8, 24);
      stormLight.position.set(0, 4.0, 2.4);
      scene.add(stormLight);
      this.stormPointLight = stormLight;

      const flashLight = new THREE.PointLight(this.spec.secondaryHex, 0, 28);
      flashLight.position.set(0, 1.2, 3.2);
      scene.add(flashLight);
      this.flashLight = flashLight;

      this.buildBackdropRings(scene);
      this.buildHeroWuxiaCat(scene);
      this.buildSharedAuraAndSparks(scene);

      const propGroup = new THREE.Group();
      scene.add(propGroup);
      this.propUpdater = this.buildBespokeProp(propGroup);

      this.renderer = renderer;
      this.scene = scene;
      this.camera = camera;
      return true;
    } catch {
      return false;
    }
  }

  private buildBackdropRings(scene: THREE.Scene): void {
    const tints = [0x0f172a, this.spec.primaryHex, this.spec.secondaryHex];
    for (let i = 0; i < 3; i++) {
      const mat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: tints[i],
          transparent: true,
          opacity: i === 0 ? 0.36 : 0.16,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      const ring = new THREE.Mesh(
        this.trackGeo(new THREE.RingGeometry(2.6 + i * 1.15, 4.8 + i * 1.35, 32)),
        mat,
      );
      ring.position.set((i - 1) * 0.35, 2.5 + i * 0.45, -3.9 - i * 0.8);
      ring.rotation.x = Math.PI * 0.24;
      scene.add(ring);
      this.cloudRings.push(ring);
    }
  }

  private buildHeroWuxiaCat(scene: THREE.Scene): void {
    const cat = new THREE.Group();
    const furColor =
      this.spec.backdropMotif === 'soulNecro'
        ? 0x94a3b8
        : this.spec.cardType === 'cat4'
          ? 0xf1f5f9
          : this.spec.cardType === 'cat5'
            ? 0x64748b
            : 0xf59e0b;
    const furMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: furColor, roughness: 0.56, metalness: 0.05 }),
    );
    const bellyMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.62 }),
    );
    const innerEarMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.5 }),
    );
    const robeMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.52, metalness: 0.12 }),
    );
    const sashMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: this.spec.primaryHex,
        emissive: this.spec.primaryHex,
        emissiveIntensity: 0.38,
        roughness: 0.38,
      }),
    );
    const hatMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.7 }),
    );
    const veilMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x090d1a, roughness: 0.42 }),
    );
    const eyeMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: this.spec.secondaryHex }),
    );

    const body = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.46, 0.68, 1.05, 16)),
      robeMat,
    );
    body.position.y = 0.32;
    cat.add(body);

    const chestV = new THREE.Mesh(
      this.trackGeo(new THREE.ConeGeometry(0.32, 0.55, 10)),
      bellyMat,
    );
    chestV.position.set(0, 0.52, 0.34);
    chestV.rotation.x = Math.PI;
    cat.add(chestV);

    const belt = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(0.54, 0.075, 10, 24)),
      sashMat,
    );
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 0.25;
    cat.add(belt);

    const scarfGeo = this.trackGeo(new THREE.BoxGeometry(0.2, 1.05, 0.04));
    const scarfLeft = new THREE.Mesh(scarfGeo, sashMat);
    scarfLeft.position.set(-0.24, 0.58, -0.48);
    scarfLeft.rotation.set(0.42, 0, -0.22);
    cat.add(scarfLeft);
    this.scarfLeft = scarfLeft;

    const scarfRight = new THREE.Mesh(scarfGeo, sashMat);
    scarfRight.position.set(0.24, 0.58, -0.48);
    scarfRight.rotation.set(0.42, 0, 0.22);
    cat.add(scarfRight);
    this.scarfRight = scarfRight;

    const head = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.5, 22, 18)),
      furMat,
    );
    head.position.set(0, 1.12, 0.04);
    head.scale.set(1.06, 0.96, 0.98);
    cat.add(head);

    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(
        this.trackGeo(new THREE.ConeGeometry(0.18, 0.34, 4)),
        furMat,
      );
      ear.position.set(s * 0.36, 1.54, 0.02);
      ear.rotation.z = -s * 0.34;
      ear.rotation.y = s * 0.2;
      cat.add(ear);

      const inner = new THREE.Mesh(
        this.trackGeo(new THREE.ConeGeometry(0.1, 0.22, 4)),
        innerEarMat,
      );
      inner.position.set(s * 0.35, 1.52, 0.07);
      inner.rotation.z = -s * 0.34;
      cat.add(inner);

      const eye = new THREE.Mesh(
        this.trackGeo(new THREE.SphereGeometry(0.068, 12, 10)),
        eyeMat,
      );
      eye.position.set(s * 0.19, 1.18, 0.48);
      eye.scale.set(1.2, 0.72, 0.5);
      eye.rotation.z = -s * 0.22;
      cat.add(eye);
    }

    const veil = new THREE.Mesh(
      this.trackGeo(
        new THREE.CylinderGeometry(0.49, 0.52, 0.26, 18, 1, false, -Math.PI * 0.45, Math.PI * 0.9),
      ),
      veilMat,
    );
    veil.position.set(0, 0.96, 0.08);
    cat.add(veil);

    const hat = new THREE.Mesh(
      this.trackGeo(new THREE.ConeGeometry(0.98, 0.36, 26)),
      hatMat,
    );
    hat.position.set(0, 1.54, -0.02);
    hat.rotation.x = -0.14;
    cat.add(hat);

    const hatRibbon = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(0.35, 0.042, 8, 22)),
      sashMat,
    );
    hatRibbon.rotation.x = Math.PI / 2 - 0.14;
    hatRibbon.position.set(0, 1.44, -0.02);
    cat.add(hatRibbon);

    const leftPaw = new THREE.Mesh(
      this.trackGeo(new THREE.CapsuleGeometry(0.12, 0.34, 6, 10)),
      furMat,
    );
    leftPaw.position.set(-0.56, 0.52, 0.24);
    leftPaw.rotation.set(-0.6, 0, 0.55);
    cat.add(leftPaw);
    this.catLeftPaw = leftPaw;

    const swordArmPivot = new THREE.Group();
    swordArmPivot.position.set(0.52, 0.74, 0.14);

    const rightPaw = new THREE.Mesh(
      this.trackGeo(new THREE.CapsuleGeometry(0.12, 0.36, 6, 10)),
      furMat,
    );
    rightPaw.position.set(0.12, 0.22, 0.12);
    rightPaw.rotation.z = -0.35;
    swordArmPivot.add(rightPaw);

    const hiltMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.75, roughness: 0.25 }),
    );
    const hilt = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.04, 0.045, 0.34, 8)),
      hiltMat,
    );
    hilt.position.set(0.18, 0.44, 0.16);
    swordArmPivot.add(hilt);

    const guard = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.28, 0.055, 0.12)),
      hiltMat,
    );
    guard.position.set(0.18, 0.61, 0.16);
    swordArmPivot.add(guard);

    const bladeMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: this.spec.primaryHex,
        emissiveIntensity: 1.6,
        roughness: 0.12,
        metalness: 0.6,
      }),
    );
    const blade = new THREE.Mesh(
      this.trackGeo(new THREE.ConeGeometry(0.085, 1.65, 4)),
      bladeMat,
    );
    blade.position.set(0.18, 1.44, 0.16);
    blade.scale.set(0.48, 1, 1.3);
    swordArmPivot.add(blade);

    const tipOrbMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: this.spec.secondaryHex,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const tipOrb = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.2, 14, 12)),
      tipOrbMat,
    );
    tipOrb.position.set(0.18, 2.24, 0.16);
    tipOrb.scale.setScalar(0.01);
    swordArmPivot.add(tipOrb);
    this.swordTipOrb = tipOrb;

    const pose = this.spec.heroPose;
    if (pose === 'lowLeap' || pose === 'tripleStrike' || pose === 'sniperDash') {
      // Taper both ends, leaving a thin bright leading edge and a dim trailing edge.
      const trailGeo = this.trackGeo(new THREE.RingGeometry(1.6, 2.08, 32, 1, 0.2, 1.15));
      const positions = trailGeo.getAttribute('position');
      const colors = new Float32Array(positions.count * 3);
      for (let vertex = 0; vertex < positions.count; vertex += 1) {
        const along = (vertex % 33) / 32;
        const angle = 0.2 + along * 1.15;
        const width = Math.pow(Math.sin(along * Math.PI), 0.8) * 0.5;
        const innerEdge = vertex < 33;
        const radius = innerEdge ? 2.08 - width : 2.08;
        positions.setXYZ(vertex, Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
        const brightness = (0.05 + Math.pow(along, 1.5) * 0.95) * (innerEdge ? 0.12 : 1);
        colors.fill(brightness, vertex * 3, vertex * 3 + 3);
      }
      trailGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      trailGeo.computeBoundingSphere();
      const trail = new THREE.Mesh(
        trailGeo,
        this.trackMat(new THREE.MeshBasicMaterial({
          color: this.spec.secondaryHex,
          vertexColors: true,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })),
      );
      trail.position.set(0.18, 0.35, 0.14);
      trail.rotation.z = 0.25;
      trail.visible = false;
      swordArmPivot.add(trail);
      this.swordTrail = trail;
    }

    cat.add(swordArmPivot);
    this.swordArmPivot = swordArmPivot;

    scene.add(cat);
    this.catGroup = cat;
  }

  private buildSharedAuraAndSparks(scene: THREE.Scene): void {
    for (let i = 0; i < 2; i++) {
      const mat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: i === 0 ? this.spec.primaryHex : this.spec.secondaryHex,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      const ring = new THREE.Mesh(
        this.trackGeo(new THREE.TorusGeometry(1.05 + i * 0.45, 0.045, 8, 36)),
        mat,
      );
      ring.rotation.x = Math.PI / 2;
      scene.add(ring);
      this.qiRings.push(ring);
    }

    const sparkGeo = this.trackGeo(new THREE.OctahedronGeometry(0.078, 0));
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2 + (i % 3) * 0.22;
      const spread = 2.4 + (i % 5) * 0.85;
      const mat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? this.spec.primaryHex : this.spec.secondaryHex,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      const mesh = new THREE.Mesh(sparkGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.sparks.push({
        mesh,
        vel: new THREE.Vector3(
          Math.cos(angle) * spread,
          Math.sin(angle) * spread * 0.82,
          2.0 + (i % 4) * 0.95,
        ),
      });
    }
  }

  private createBoltSlot(
    group: THREE.Group,
    color: number,
    segments: number,
    start: THREE.Vector3,
    end: THREE.Vector3,
  ): BoltSlot {
    const positions = new Float32Array((segments + 1) * 3);
    const geo = this.trackGeo(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = this.trackMat(
      new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const line = new THREE.Line(geo, mat);
    line.frustumCulled = false;
    group.add(line);
    return { line, positions, baseStart: start, baseEnd: end };
  }

  private updateBoltSlot(
    slot: BoltSlot,
    start: THREE.Vector3,
    end: THREE.Vector3,
    jitter: number,
    seed: number,
    opacity: number,
  ): void {
    slot.line.material.opacity = clamp01(opacity);
    if (opacity <= 0.01) {
      slot.line.visible = false;
      return;
    }
    slot.line.visible = true;
    const segs = slot.positions.length / 3 - 1;
    const pts2d = generateLightningPolyline([start.x, start.y], [end.x, end.y], segs, jitter, seed);
    const zPts = generateLightningPolyline([start.z, 0], [end.z, 0], segs, jitter * 0.45, seed + 19.7);
    for (let i = 0; i <= segs; i++) {
      slot.positions[i * 3] = pts2d[i][0];
      slot.positions[i * 3 + 1] = pts2d[i][1];
      slot.positions[i * 3 + 2] = zPts[i][0];
    }
    slot.line.geometry.attributes.position.needsUpdate = true;
  }

  private makeCardMesh(faceColor: number, rimColor: number, scale = 1): THREE.Group {
    const g = new THREE.Group();
    const slab = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.62 * scale, 0.88 * scale, 0.05 * scale)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: faceColor,
          emissive: faceColor,
          emissiveIntensity: 0.45,
          roughness: 0.25,
          metalness: 0.3,
        }),
      ),
    );
    const rim = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.68 * scale, 0.94 * scale, 0.03 * scale)),
      this.trackMat(
        new THREE.MeshBasicMaterial({
          color: rimColor,
          transparent: true,
          opacity: 0.9,
        }),
      ),
    );
    g.add(rim, slab);
    return g;
  }

  private makeGlowingMat(color: number, additive = true, opacity = 0.9): THREE.MeshBasicMaterial {
    return this.trackMat(
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        side: THREE.DoubleSide,
        depthWrite: false,
        ...(additive ? { blending: THREE.AdditiveBlending } : {}),
      }),
    );
  }

  /** Build bespoke 3D focal prop + phase choreography uniquely keyed to each of the 42 cards. */
  private buildBespokeProp(group: THREE.Group): (ctx: PropUpdateContext) => void {
    const P = this.spec.primaryHex;
    const S = this.spec.secondaryHex;
    const kind = this.spec.propKind;

    switch (kind) {
      case 'attackLightningSword': {
        const chargeBolts: BoltSlot[] = [];
        const unleashBolts: BoltSlot[] = [];
        const skyOrigins = [
          new THREE.Vector3(-2.6, 5.2, -0.5),
          new THREE.Vector3(2.8, 5.0, -0.4),
          new THREE.Vector3(-1.3, 5.6, 0.8),
          new THREE.Vector3(1.5, 5.4, 0.9),
        ];
        skyOrigins.forEach((orig, i) =>
          chargeBolts.push(this.createBoltSlot(group, i % 2 === 0 ? 0x67e8f9 : 0xfef08a, 10, orig, new THREE.Vector3(0.4, 2.2, 0.2))),
        );
        const targets = [
          new THREE.Vector3(-3.8, -1.9, 5.2),
          new THREE.Vector3(3.8, -1.6, 5.1),
          new THREE.Vector3(-3.2, 2.4, 4.9),
          new THREE.Vector3(3.4, 2.2, 5.0),
          new THREE.Vector3(0.1, -2.5, 5.4),
          new THREE.Vector3(-1.4, 1.9, 5.2),
        ];
        targets.forEach((tgt, i) =>
          unleashBolts.push(
            this.createBoltSlot(group, i % 3 === 0 ? 0xffffff : i % 3 === 1 ? 0x67e8f9 : 0xfacc15, 12, new THREE.Vector3(0, 1.1, 0.6), tgt),
          ),
        );
        const outer = new THREE.Mesh(
          this.trackGeo(new THREE.RingGeometry(1.15, 2.05, 36, 1, -Math.PI * 0.42, Math.PI * 0.84)),
          this.makeGlowingMat(0x38bdf8, true, 0),
        );
        const core = new THREE.Mesh(
          this.trackGeo(new THREE.RingGeometry(1.42, 1.82, 32, 1, -Math.PI * 0.36, Math.PI * 0.72)),
          this.makeGlowingMat(0xffffff, true, 0),
        );
        outer.visible = false;
        core.visible = false;
        group.add(outer, core);

        return ({ phase, p, flickerSeed }) => {
          const catPos = this.catGroup?.position ?? new THREE.Vector3(0, 0.85, 0.25);
          if (phase === 'ascent') {
            chargeBolts.forEach((b) => this.updateBoltSlot(b, b.baseStart, b.baseEnd, 0.2, flickerSeed, 0));
            unleashBolts.forEach((b) => this.updateBoltSlot(b, b.baseStart, b.baseEnd, 0.2, flickerSeed, 0));
            outer.visible = false;
            core.visible = false;
          } else if (phase === 'charge') {
            const tip = new THREE.Vector3(0.45, catPos.y + 2.35, 0.45);
            chargeBolts.forEach((b, idx) =>
              this.updateBoltSlot(b, b.baseStart, tip, 0.38, flickerSeed + idx * 17, ((flickerSeed + idx) % 2 === 0 || p > 0.55) ? 0.88 : 0.24),
            );
          } else if (phase === 'unleash') {
            outer.visible = true;
            core.visible = true;
            const z = 1.3 + p * 3.8;
            const sc = 0.85 + p * 2.35;
            outer.position.set(0.08, 1.02, z);
            outer.scale.set(sc, sc * 0.82, 1);
            outer.rotation.z = -0.35 + p * 0.16;
            (outer.material as THREE.MeshBasicMaterial).opacity = clamp01((1 - p) * 1.15);
            core.position.copy(outer.position);
            core.scale.copy(outer.scale);
            core.rotation.z = outer.rotation.z;
            (core.material as THREE.MeshBasicMaterial).opacity = clamp01((1 - p) * 1.35);

            const origin = new THREE.Vector3(0.25, 1.05, catPos.z + 0.45);
            unleashBolts.forEach((b, idx) =>
              this.updateBoltSlot(b, origin, b.baseEnd, 0.55, flickerSeed * 3 + idx * 29, clamp01((1 - p * 0.82) * 0.92)),
            );
            chargeBolts.forEach((b, idx) =>
              this.updateBoltSlot(b, b.baseStart, origin, 0.42, flickerSeed + idx * 11, (1 - p) * 0.65),
            );
          } else {
            const fade = 1 - p;
            (outer.material as THREE.MeshBasicMaterial).opacity = fade * 0.2;
            (core.material as THREE.MeshBasicMaterial).opacity = fade * 0.2;
            unleashBolts.forEach((b, idx) =>
              this.updateBoltSlot(b, new THREE.Vector3(0.25, 1.05, 1.5), b.baseEnd, 0.35, flickerSeed + idx, fade * 0.3),
            );
            chargeBolts.forEach((b) => this.updateBoltSlot(b, b.baseStart, b.baseEnd, 0.2, flickerSeed, 0));
          }
        };
      }

      case 'explodingCauldron':
      case 'implodingSingularity':
      case 'catomicSkyLaser': {
        const isImplode = kind === 'implodingSingularity';
        const isSkyLaser = kind === 'catomicSkyLaser';
        const bronzeMat = this.trackMat(
          new THREE.MeshStandardMaterial({
            color: isImplode ? 0x312e81 : 0x78350f,
            emissive: P,
            emissiveIntensity: 0.35,
            roughness: 0.35,
            metalness: 0.65,
          }),
        );
        const cauldron = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.92, 0.72, 1.0, 20)), bronzeMat);
        cauldron.position.set(0, -0.35, 1.5);
        const lid = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.95, 0.42, 20)), bronzeMat);
        lid.position.set(0, 0.35, 1.5);
        const coreOrb = new THREE.Mesh(
          this.trackGeo(new THREE.SphereGeometry(0.45, 20, 16)),
          this.makeGlowingMat(isImplode ? 0x090418 : S, !isImplode, 0.95),
        );
        coreOrb.position.set(0, 0.4, 1.5);
        const waveRing = new THREE.Mesh(
          this.trackGeo(new THREE.TorusGeometry(1.1, 0.14, 12, 36)),
          this.makeGlowingMat(P, true, 0),
        );
        waveRing.position.set(0, 0.55, 1.5);
        const laserBeam = new THREE.Mesh(
          this.trackGeo(new THREE.CylinderGeometry(0.28, 0.55, 9, 16)),
          this.makeGlowingMat(S, true, 0),
        );
        laserBeam.position.set(0, 3.6, 1.5);
        laserBeam.visible = isSkyLaser;
        group.add(cauldron, lid, coreOrb, waveRing, laserBeam);

        return ({ phase, p, elapsed, calm }) => {
          if (phase === 'ascent') {
            cauldron.position.y = -1.6 + easeOutBack(p) * 1.25;
            lid.position.y = cauldron.position.y + 0.7;
            coreOrb.scale.setScalar(0.3);
          } else if (phase === 'charge') {
            const wobble = Math.sin(elapsed * 45) * 0.08 * calm;
            cauldron.position.x = wobble;
            lid.position.set(wobble, 0.35 + Math.abs(wobble) * 1.6, 1.5);
            lid.rotation.z = wobble * 2.2;
            coreOrb.scale.setScalar(isImplode ? 1.5 - p * 1.15 : 0.45 + p * 0.95);
            if (isSkyLaser) {
              (laserBeam.material as THREE.MeshBasicMaterial).opacity = p * 0.95;
              laserBeam.scale.set(0.4 + p * 1.1, 1, 0.4 + p * 1.1);
            }
          } else if (phase === 'unleash') {
            lid.position.set(-1.5 * p, 0.6 + p * 4.8, 1.5 + p * 1.8);
            lid.rotation.set(p * 6, p * 4, p * 5);
            coreOrb.position.set(0, 0.65 + p * 0.3, 1.5 + p * 1.6);
            coreOrb.scale.setScalar(isImplode ? 0.25 + p * 5.2 : 1.3 + p * 4.4);
            (coreOrb.material as THREE.MeshBasicMaterial).opacity = clamp01(1 - p * 0.75);
            waveRing.scale.setScalar(0.8 + p * 4.6);
            (waveRing.material as THREE.MeshBasicMaterial).opacity = clamp01((1 - p) * 1.2);
            if (isSkyLaser) {
              (laserBeam.material as THREE.MeshBasicMaterial).opacity = clamp01((1 - p) * 1.2);
            }
          } else {
            const fade = 1 - p;
            (coreOrb.material as THREE.MeshBasicMaterial).opacity = fade * 0.2;
            (waveRing.material as THREE.MeshBasicMaterial).opacity = 0;
            cauldron.position.y = -0.35 - p * 1.2;
          }
        };
      }

      case 'defuseScroll':
      case 'streakingCicadaShell':
      case 'towerGoldenBell':
      case 'nopeYinYangShield': {
        const outerShell = new THREE.Mesh(
          kind === 'towerGoldenBell'
            ? this.trackGeo(new THREE.CylinderGeometry(0.45, 1.48, 2.2, 24, 1, true))
            : kind === 'nopeYinYangShield'
              ? this.trackGeo(new THREE.CylinderGeometry(1.65, 1.65, 0.14, 32))
              : kind === 'streakingCicadaShell'
                ? this.trackGeo(new THREE.IcosahedronGeometry(1.55, 1))
                : this.trackGeo(new THREE.BoxGeometry(2.6, 1.35, 0.08)),
          this.trackMat(
            new THREE.MeshStandardMaterial({
              color: P,
              emissive: P,
              emissiveIntensity: 0.45,
              transparent: true,
              opacity: kind === 'streakingCicadaShell' ? 0.42 : 0.82,
              wireframe: kind === 'streakingCicadaShell',
              side: THREE.DoubleSide,
            }),
          ),
        );
        const haloRing = new THREE.Mesh(
          this.trackGeo(new THREE.TorusGeometry(1.8, 0.09, 10, 40)),
          this.makeGlowingMat(S, true, 0.9),
        );
        const orbitCards: THREE.Group[] = [];
        const cardCount = kind === 'towerGoldenBell' ? 6 : kind === 'defuseScroll' ? 3 : 4;
        for (let i = 0; i < cardCount; i++) {
          const c = this.makeCardMesh(S, P, 0.72);
          orbitCards.push(c);
          group.add(c);
        }
        group.add(outerShell, haloRing);

        return ({ phase, p, overall, elapsed }) => {
          const spin = elapsed * (kind === 'nopeYinYangShield' ? 4.5 : 2.2);
          haloRing.position.set(0, 1.0, 1.35);
          haloRing.rotation.set(0.25, elapsed * 1.6, spin);
          haloRing.scale.setScalar(phase === 'unleash' ? 1.0 + p * 0.95 : 0.55 + overall * 0.7);

          outerShell.position.set(0, kind === 'towerGoldenBell' ? 3.2 - easeOutCubic(Math.min(1, overall * 1.9)) * 2.15 : 1.0, kind === 'nopeYinYangShield' ? 1.9 : 0.4);
          if (kind === 'nopeYinYangShield') {
            outerShell.rotation.set(Math.PI / 2, 0, spin);
            outerShell.scale.setScalar(phase === 'unleash' ? 1.15 + Math.sin(p * Math.PI) * 0.4 : 0.65 + p * 0.5);
          } else if (kind === 'defuseScroll') {
            outerShell.position.set(0, 1.0, -0.55);
            outerShell.scale.set(0.2 + easeOutCubic(Math.min(1, overall * 1.8)) * 0.95, 1, 1);
          } else {
            outerShell.rotation.y = elapsed * 1.5;
          }

          orbitCards.forEach((c, i) => {
            const ang = elapsed * 2.8 + (i / orbitCards.length) * Math.PI * 2;
            const rad = phase === 'unleash' ? 2.15 + p * 0.45 : 1.55;
            c.position.set(Math.cos(ang) * rad, 1.0 + Math.sin(ang * 2) * 0.25, 0.6 + Math.sin(ang) * rad);
            c.rotation.y = -ang + Math.PI / 2;
          });
        };
      }

      case 'cat1LotusFlower':
      case 'cat2AzureDragon':
      case 'cat3PhoenixWings':
      case 'cat4TigerClaws':
      case 'cat5TortoiseShell': {
        const meshes: THREE.Object3D[] = [];
        if (kind === 'cat1LotusFlower') {
          for (let i = 0; i < 10; i++) {
            const petal = new THREE.Mesh(
              this.trackGeo(new THREE.ConeGeometry(0.42, 1.45, 5)),
              this.makeGlowingMat(i % 2 === 0 ? P : S, true, 0.85),
            );
            petal.userData.ang = (i / 10) * Math.PI * 2;
            meshes.push(petal);
            group.add(petal);
          }
        } else if (kind === 'cat2AzureDragon') {
          for (let i = 0; i < 8; i++) {
            const seg = new THREE.Mesh(
              this.trackGeo(new THREE.TorusGeometry(0.5 + i * 0.14, 0.11, 8, 22, Math.PI * 1.3)),
              this.makeGlowingMat(i % 2 === 0 ? P : S, true, 0.88),
            );
            meshes.push(seg);
            group.add(seg);
          }
        } else if (kind === 'cat3PhoenixWings') {
          for (const side of [-1, 1]) {
            for (let f = 0; f < 4; f++) {
              const feather = new THREE.Mesh(
                this.trackGeo(new THREE.BoxGeometry(1.75 - f * 0.25, 0.22, 0.08)),
                this.makeGlowingMat(f % 2 === 0 ? P : S, true, 0.9),
              );
              feather.userData.side = side;
              feather.userData.idx = f;
              meshes.push(feather);
              group.add(feather);
            }
          }
        } else if (kind === 'cat4TigerClaws') {
          for (let i = 0; i < 3; i++) {
            const claw = new THREE.Mesh(
              this.trackGeo(new THREE.RingGeometry(1.25 + i * 0.35, 1.5 + i * 0.35, 24, 1, -0.5, 1.4)),
              this.makeGlowingMat(i === 1 ? 0xffffff : S, true, 0.92),
            );
            claw.userData.idx = i;
            meshes.push(claw);
            group.add(claw);
          }
        } else {
          const hexDome = new THREE.Mesh(
            this.trackGeo(new THREE.DodecahedronGeometry(1.65, 0)),
            this.trackMat(new THREE.MeshBasicMaterial({ color: P, wireframe: true, transparent: true, opacity: 0.9 })),
          );
          const groundRing = new THREE.Mesh(
            this.trackGeo(new THREE.RingGeometry(1.2, 2.3, 6)),
            this.makeGlowingMat(S, true, 0.8),
          );
          groundRing.rotation.x = -Math.PI / 2;
          meshes.push(hexDome, groundRing);
          group.add(hexDome, groundRing);
        }

        return ({ phase, p, overall, elapsed }) => {
          const bloom = phase === 'unleash' ? 1.15 + p * 0.85 : 0.45 + overall * 0.85;
          if (kind === 'cat1LotusFlower') {
            meshes.forEach((m, i) => {
              const ang = (m.userData.ang as number) + elapsed * 1.4;
              const openTilt = 0.35 + overall * 0.85;
              m.position.set(Math.cos(ang) * 1.1 * bloom, 0.75 + Math.sin(elapsed * 4 + i) * 0.12, Math.sin(ang) * 1.1 * bloom);
              m.rotation.set(Math.sin(ang) * openTilt, ang, -Math.cos(ang) * openTilt);
            });
          } else if (kind === 'cat2AzureDragon') {
            meshes.forEach((m, i) => {
              const a = elapsed * 4.2 - i * 0.45;
              m.position.set(Math.cos(a) * (1.2 + i * 0.12), 0.25 + i * 0.28, Math.sin(a) * 1.2 + 0.5);
              m.rotation.set(Math.PI * 0.35, a, i * 0.3);
            });
          } else if (kind === 'cat3PhoenixWings') {
            meshes.forEach((m) => {
              const side = m.userData.side as number;
              const idx = m.userData.idx as number;
              const flap = Math.sin(elapsed * 12) * 0.28;
              m.position.set(side * (1.15 + idx * 0.25), 1.35 - idx * 0.24, -0.35);
              m.rotation.set(0, side * -0.25, side * (0.45 - idx * 0.22 + flap));
              m.scale.setScalar(bloom);
            });
          } else if (kind === 'cat4TigerClaws') {
            meshes.forEach((m, i) => {
              m.position.set((i - 1) * 0.28, 1.05, 1.5 + (phase === 'unleash' ? p * 2.8 : 0));
              m.rotation.z = -0.75 + (phase === 'unleash' ? p * 1.85 : 0);
              m.scale.setScalar(bloom * 1.1);
            });
          } else {
            meshes[0].position.set(0, 1.0, 0.4);
            meshes[0].rotation.set(elapsed * 1.2, elapsed * 2.1, 0);
            meshes[0].scale.setScalar(bloom);
            meshes[1].position.set(0, -0.1, 0.4);
            meshes[1].rotation.z = elapsed * 2.5;
            meshes[1].scale.setScalar(bloom * 1.2);
          }
        };
      }

      case 'futureThreeCards':
      case 'seeFuture5Pentagram':
      case 'alterFutureArcSwap':
      case 'alterFuture5Pillar':
      case 'swapTopBottomLoop':
      case 'shareFutureBridge':
      case 'clairvoyanceXrayHalo': {
        const count =
          kind === 'seeFuture5Pentagram' || kind === 'alterFuture5Pillar'
            ? 5
            : kind === 'swapTopBottomLoop'
              ? 2
              : kind === 'clairvoyanceXrayHalo'
                ? 4
                : 3;
        const cards: THREE.Group[] = [];
        for (let i = 0; i < count; i++) {
          const card = this.makeCardMesh(i === 0 ? S : P, 0xffffff, 0.9);
          cards.push(card);
          group.add(card);
        }
        const centerEye = new THREE.Mesh(
          kind === 'alterFuture5Pillar'
            ? this.trackGeo(new THREE.CylinderGeometry(0.45, 0.45, 2.7, 10, 1, true))
            : kind === 'clairvoyanceXrayHalo'
              ? this.trackGeo(new THREE.CylinderGeometry(0.85, 0.72, 1.4, 20, 1, true))
              : this.trackGeo(new THREE.OctahedronGeometry(0.55, 1)),
          this.makeGlowingMat(S, true, kind === 'alterFuture5Pillar' ? 0.55 : 0.88),
        );
        const haloRing = new THREE.Mesh(
          this.trackGeo(new THREE.TorusGeometry(1.75, 0.06, 8, 42)),
          this.makeGlowingMat(P, true, 0.82),
        );
        const pentagramOrbs: THREE.Mesh[] = [];
        if (kind === 'seeFuture5Pentagram') {
          for (let i = 0; i < 5; i++) {
            const orb = new THREE.Mesh(
              this.trackGeo(new THREE.SphereGeometry(0.16, 10, 10)),
              this.makeGlowingMat(0xfef08a, true, 0.95),
            );
            pentagramOrbs.push(orb);
            group.add(orb);
          }
        }
        group.add(centerEye, haloRing);

        return ({ phase, p, elapsed }) => {
          centerEye.position.set(0, kind === 'alterFuture5Pillar' ? 1.15 : 2.05, 0.4);
          centerEye.rotation.y = elapsed * 3.4;
          centerEye.scale.setScalar(phase === 'charge' ? 1.15 : phase === 'unleash' ? 1.45 - p * 0.4 : 0.7);
          haloRing.position.set(0, 1.15, 0.5);
          haloRing.rotation.set(0.5, elapsed * 1.8, elapsed);

          pentagramOrbs.forEach((orb, idx) => {
            const a = (idx / 5) * Math.PI * 2 - Math.PI / 2 + elapsed * 1.2;
            orb.position.set(Math.cos(a) * 1.85, 1.15 + Math.sin(a) * 1.85, 0.85);
          });

          cards.forEach((c, idx) => {
            if (kind === 'swapTopBottomLoop') {
              const phaseAng = elapsed * 5.2 + idx * Math.PI;
              c.position.set(Math.sin(phaseAng) * 1.25, 1.05 + Math.cos(phaseAng) * 1.15, 1.45);
              c.rotation.set(0, elapsed * 3, Math.sin(phaseAng) * 0.35);
            } else if (kind === 'shareFutureBridge') {
              const span = (idx - 1) * 1.35 + Math.sin(elapsed * 4 + idx) * 0.35;
              c.position.set(span, 1.15 + Math.cos(elapsed * 5 + idx) * 0.22, 1.5);
              c.rotation.y = Math.sin(elapsed * 2) * 0.4;
            } else if (kind === 'clairvoyanceXrayHalo') {
              const ringA = elapsed * 3 + (idx / 4) * Math.PI * 2;
              c.position.set(Math.cos(ringA) * 1.45, 1.1 + Math.sin(ringA * 2) * 0.3, 1.3 + Math.sin(ringA) * 0.5);
              c.rotation.set(0, -ringA, 0.25);
            } else if (kind === 'alterFutureArcSwap' || kind === 'alterFuture5Pillar') {
              const orbit = elapsed * 3.8 + (idx / count) * Math.PI * 2;
              const rad = phase === 'unleash' ? 1.85 : 1.3;
              c.position.set(Math.cos(orbit) * rad, 0.45 + idx * 0.35, 1.1 + Math.sin(orbit) * 0.9);
              c.rotation.y = orbit + Math.PI / 2;
            } else {
              const spread = idx - (count - 1) / 2;
              const revealT = phase === 'ascent' ? p : 1;
              c.position.set(spread * 1.12 * revealT, 1.15 + Math.abs(spread) * -0.08, 1.65);
              c.rotation.set(0, spread * -0.22 + (phase === 'unleash' ? Math.sin(p * Math.PI) * 0.5 : 0), spread * -0.08);
            }
          });
        };
      }

      case 'shuffleBaguaWheel':
      case 'reverseCompassRing':
      case 'garbageSwordFunnel':
      case 'potluckLanternRing': {
        const ringItems: THREE.Object3D[] = [];
        const n = kind === 'potluckLanternRing' ? 6 : 8;
        for (let i = 0; i < n; i++) {
          const item =
            kind === 'potluckLanternRing'
              ? new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.24, 0.2, 0.46, 8)), this.makeGlowingMat(i % 2 === 0 ? S : P, true, 0.9))
              : kind === 'garbageSwordFunnel'
                ? new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.11, 1.25, 4)), this.makeGlowingMat(i % 2 === 0 ? P : S, true, 0.92))
                : this.makeCardMesh(P, S, 0.68);
          ringItems.push(item);
          group.add(item);
        }
        const wheel = new THREE.Mesh(
          this.trackGeo(new THREE.TorusGeometry(1.75, 0.12, 10, kind === 'reverseCompassRing' ? 32 : 8)),
          this.makeGlowingMat(S, true, 0.85),
        );
        wheel.rotation.x = Math.PI * 0.42;
        group.add(wheel);

        return ({ phase, p, elapsed }) => {
          const dir = kind === 'reverseCompassRing' && (phase === 'unleash' || phase === 'outro') ? -1 : 1;
          wheel.position.set(0, 0.95, 0.9);
          wheel.rotation.z = elapsed * 4.2 * dir;
          ringItems.forEach((m, i) => {
            const ang = elapsed * 4.5 * dir + (i / n) * Math.PI * 2;
            const radius =
              kind === 'garbageSwordFunnel' && phase === 'unleash'
                ? Math.max(0.25, 2.2 * (1 - p * 0.85))
                : 1.75;
            const yOffset = kind === 'garbageSwordFunnel' ? 1.8 - p * 1.1 : 1.0 + Math.sin(ang * 2) * 0.28;
            m.position.set(Math.cos(ang) * radius, yOffset, 0.9 + Math.sin(ang) * radius);
            if (kind === 'garbageSwordFunnel') {
              m.rotation.set(Math.PI, 0, Math.cos(ang) * 0.45);
            } else {
              m.rotation.y = ang;
            }
          });
        };
      }

      case 'targetedSniperLance':
      case 'markCrimsonSeal':
      case 'curseBlindfoldRibbon':
      case 'illTakeThatShadowPaw':
      case 'favorMagnetVortex': {
        const crosshair = new THREE.Mesh(
          this.trackGeo(new THREE.RingGeometry(1.15, 1.38, 28)),
          this.makeGlowingMat(P, true, 0.92),
        );
        const needles: THREE.Mesh[] = [];
        let focal: THREE.Object3D;
        if (kind === 'illTakeThatShadowPaw') {
          const handGroup = new THREE.Group();
          const palm = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.72, 0.65, 0.22)), this.makeGlowingMat(P, true, 0.88));
          handGroup.add(palm);
          for (let f = 0; f < 4; f++) {
            const claw = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.11, 0.85, 5)), this.makeGlowingMat(S, true, 0.94));
            claw.position.set((f - 1.5) * 0.2, 0.65, 0.08);
            claw.rotation.x = 0.28;
            handGroup.add(claw);
          }
          focal = handGroup;
        } else if (kind === 'curseBlindfoldRibbon') {
          const band = new THREE.Mesh(
            this.trackGeo(new THREE.CylinderGeometry(1.05, 1.05, 0.42, 24, 1, true)),
            this.makeGlowingMat(0x0f172a, false, 0.94),
          );
          focal = band;
          for (let n = 0; n < 3; n++) {
            const needle = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.06, 1.35, 6)), this.makeGlowingMat(S, true, 0.95));
            needle.rotation.z = Math.PI / 2;
            needles.push(needle);
            group.add(needle);
          }
        } else if (kind === 'markCrimsonSeal') {
          focal = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.15, 1.15, 0.45)), this.makeGlowingMat(S, true, 0.9));
        } else if (kind === 'targetedSniperLance') {
          const lance = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.32, 3.2, 6)), this.makeGlowingMat(S, true, 0.95));
          lance.rotation.x = Math.PI / 2;
          focal = lance;
        } else {
          focal = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(0.95, 0.14, 10, 30)), this.makeGlowingMat(S, true, 0.9));
        }
        const flyingCard = this.makeCardMesh(S, P, 0.8);
        flyingCard.visible = kind === 'favorMagnetVortex' || kind === 'illTakeThatShadowPaw';
        group.add(crosshair, focal, flyingCard);

        return ({ phase, p, elapsed }) => {
          crosshair.position.set(0, 1.1, 2.2);
          crosshair.rotation.z = elapsed * 3.5;
          crosshair.scale.setScalar(phase === 'unleash' ? 1.5 - p * 0.7 : 1.1 + Math.sin(elapsed * 8) * 0.1);

          if (kind === 'targetedSniperLance') {
            focal.position.set(0, 1.05, phase === 'unleash' ? -0.5 + p * 5.8 : -0.6);
            focal.rotation.y = elapsed * 9;
          } else if (kind === 'markCrimsonSeal') {
            focal.position.set(0, 1.1, phase === 'unleash' ? 1.5 + Math.sin(p * Math.PI) * 1.4 : 2.8);
            focal.scale.setScalar(phase === 'unleash' ? 1.45 - p * 0.45 : 0.6);
            focal.rotation.z = -0.18;
          } else if (kind === 'curseBlindfoldRibbon') {
            focal.position.set(0, 1.18, 0.5);
            focal.rotation.y = elapsed * 2;
            needles.forEach((nd, i) => {
              const strike = phase === 'unleash' ? 0.8 + p * 1.1 : 2.4;
              nd.position.set(strike, 0.9 + i * 0.25, 1.45);
            });
          } else if (kind === 'illTakeThatShadowPaw') {
            focal.position.set(Math.sin(elapsed * 5) * 0.35, 0.95, phase === 'unleash' ? 1.2 + p * 2.5 : 1.2);
            focal.rotation.set(-0.4, Math.sin(elapsed * 4) * 0.3, 0);
          } else {
            focal.position.set(0, 1.1, 1.65);
            focal.rotation.set(Math.PI * 0.3, elapsed * 4, elapsed * 3);
          }

          if (flyingCard.visible) {
            const zPull = phase === 'unleash' ? 3.2 - p * 3.0 : 3.2;
            flyingCard.position.set(Math.sin(elapsed * 8) * 0.25, 1.05 + Math.cos(elapsed * 6) * 0.2, zPull);
            flyingCard.rotation.y = elapsed * 5;
          }
        };
      }

      case 'skipMirageTrail':
      case 'superSkipWarpTunnel':
      case 'personalThreeBeats':
      case 'barkingLionRoar':
      case 'feralMorphPrism':
      case 'cloneAquaMirrors': {
        const slices: THREE.Object3D[] = [];
        const sliceCount = kind === 'cloneAquaMirrors' ? 2 : 5;
        for (let i = 0; i < sliceCount; i++) {
          const m =
            kind === 'cloneAquaMirrors'
              ? new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.5, 2.2, 0.08)), this.makeGlowingMat(P, true, 0.42))
              : kind === 'feralMorphPrism'
                ? new THREE.Mesh(this.trackGeo(new THREE.OctahedronGeometry(0.52 + i * 0.12, 0)), this.makeGlowingMat(i % 2 === 0 ? P : S, true, 0.72))
                : kind === 'skipMirageTrail'
                  ? new THREE.Mesh(this.trackGeo(new THREE.CapsuleGeometry(0.32, 0.8, 6, 12)), this.makeGlowingMat(P, true, 0.52))
                  : kind === 'barkingLionRoar'
                    ? new THREE.Mesh(this.trackGeo(new THREE.RingGeometry(0.75 + i * 0.3, 0.92 + i * 0.3, 28)), this.makeGlowingMat(i % 2 === 0 ? P : S, true, 0.88))
                    : new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(0.75 + i * 0.35, 0.075, 10, 32)), this.makeGlowingMat(i % 2 === 0 ? P : S, true, 0.85));
          slices.push(m);
          group.add(m);
        }

        return ({ phase, p, elapsed }) => {
          slices.forEach((m, i) => {
            if (kind === 'cloneAquaMirrors') {
              const side = i === 0 ? -1 : 1;
              m.position.set(side * (1.25 + (phase === 'unleash' ? p * 0.45 : 0)), 1.05, 1.1);
              m.rotation.y = side * -0.42;
            } else if (kind === 'feralMorphPrism') {
              m.position.set(Math.cos(elapsed * 4 + i) * 0.7, 1.1 + Math.sin(elapsed * 3 + i) * 0.45, 1.3);
              m.rotation.set(elapsed * 3 + i, elapsed * 4, 0);
            } else if (kind === 'personalThreeBeats') {
              const beat = (elapsed * 3.8 + i * 0.25) % 1;
              m.position.set(0, 0.95, 0.6 + beat * 3.2);
              m.scale.setScalar(0.6 + beat * 1.9);
              ((m as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = clamp01(1 - beat);
            } else if (kind === 'skipMirageTrail') {
              const ghostWave = (elapsed * 3.2 + i * 0.2) % 1;
              m.position.set(-2.4 + ghostWave * 4.8, 0.95 + Math.sin(elapsed * 8 + i) * 0.18, 0.3 + i * 0.18);
              ((m as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = clamp01((1 - ghostWave) * 0.65);
            } else if (kind === 'barkingLionRoar') {
              const roarWave = (elapsed * 3.4 + i * 0.22) % 1;
              m.position.set(0, 1.18, 0.8 + roarWave * 3.8);
              m.scale.setScalar(0.55 + roarWave * 2.2);
              ((m as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = clamp01((1 - roarWave) * 0.95);
            } else {
              const wave = (elapsed * 4.8 + i * 0.2) % 1;
              m.position.set(0, 1.05, 0.4 + wave * 4.2);
              m.scale.setScalar(0.7 + wave * 1.8);
              ((m as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = clamp01((1 - wave) * 0.95);
            }
          });
        };
      }

      case 'drawBottomAbyssCard':
      case 'buryPlumPetals':
      case 'digDeeperStrataDrill':
      case 'zombieSoulLantern':
      case 'feedDeadQiStream':
      case 'graveRobberTombPillars':
      case 'attackDeadGhostClaw': {
        const deepCard = this.makeCardMesh(P, S, 0.92);
        const pillars: THREE.Mesh[] = [];
        for (let i = 0; i < 5; i++) {
          const geo =
            kind === 'attackDeadGhostClaw'
              ? this.trackGeo(new THREE.ConeGeometry(0.18, 2.2, 5))
              : kind === 'buryPlumPetals'
                ? this.trackGeo(new THREE.OctahedronGeometry(0.18, 0))
                : kind === 'graveRobberTombPillars'
                  ? this.trackGeo(new THREE.BoxGeometry(0.45, 1.9, 0.25))
                  : kind === 'digDeeperStrataDrill'
                    ? this.trackGeo(new THREE.ConeGeometry(0.85 - i * 0.14, 0.65, 6))
                    : kind === 'zombieSoulLantern'
                      ? this.trackGeo(new THREE.OctahedronGeometry(0.32, 0))
                      : kind === 'feedDeadQiStream'
                        ? this.trackGeo(new THREE.CylinderGeometry(0.09, 0.18, 2.8, 8))
                        : this.trackGeo(new THREE.RingGeometry(0.7 + i * 0.35, 0.82 + i * 0.35, 28));
          const m = new THREE.Mesh(geo, this.makeGlowingMat(i % 2 === 0 ? P : S, true, 0.86));
          pillars.push(m);
          group.add(m);
        }
        group.add(deepCard);

        return ({ phase, p, overall, elapsed }) => {
          const rise = easeOutCubic(Math.min(1, overall * 1.4));
          if (kind === 'buryPlumPetals' || kind === 'digDeeperStrataDrill') {
            deepCard.position.set(0, 1.6 - overall * 2.2, 1.5);
            deepCard.rotation.set(overall * 2, elapsed * 3, 0);
          } else {
            deepCard.position.set(0, -1.5 + rise * 2.6, 1.55);
            deepCard.rotation.y = elapsed * 2.5;
          }
          deepCard.visible = kind !== 'attackDeadGhostClaw';

          pillars.forEach((m, i) => {
            if (kind === 'attackDeadGhostClaw') {
              const slashZ = phase === 'unleash' ? 1.2 + p * 3.8 : 0.4;
              m.position.set((i - 2) * 0.48, 0.35 + (phase === 'unleash' ? p * 1.3 : 0), slashZ);
              m.rotation.set(-0.85, 0, (i - 2) * 0.14);
            } else if (kind === 'graveRobberTombPillars') {
              const ang = (i / 5) * Math.PI * 2;
              m.position.set(Math.cos(ang) * 2.1, -1.2 + rise * 1.9, 0.4 + Math.sin(ang) * 1.4);
              m.rotation.z = Math.sin(elapsed * 12 + i) * 0.06;
            } else if (kind === 'buryPlumPetals') {
              const fall = (elapsed * 1.5 + i * 0.2) % 1;
              m.position.set(Math.sin(elapsed * 3 + i * 2) * 1.8, 2.5 - fall * 3.4, 1.6);
              m.rotation.set(elapsed * 4, elapsed * 3, i);
            } else if (kind === 'digDeeperStrataDrill') {
              m.position.set(0, 1.8 - i * 0.55 - overall * 0.6, 1.25);
              m.rotation.set(Math.PI, elapsed * (5 + i), 0);
            } else if (kind === 'zombieSoulLantern') {
              const orbAng = elapsed * 3.2 + (i / 5) * Math.PI * 2;
              m.position.set(Math.cos(orbAng) * 1.4, 0.2 + rise * 1.4 + Math.sin(elapsed * 4 + i) * 0.25, 1.2 + Math.sin(orbAng) * 0.6);
              m.rotation.y = elapsed * 4;
            } else if (kind === 'feedDeadQiStream') {
              const streamAng = (i / 5) * Math.PI * 2 + elapsed * 1.5;
              m.position.set(Math.cos(streamAng) * 1.35, 1.2, 1.0 + Math.sin(streamAng) * 0.6);
              m.rotation.z = Math.cos(streamAng) * 0.35;
            } else {
              m.position.set(0, -0.55, 1.25);
              m.rotation.x = -Math.PI / 2;
              m.scale.setScalar(0.8 + Math.sin(elapsed * 5 + i) * 0.2);
            }
          });
        };
      }
    }
  }

  private loop = (nowMs: number): void => {
    if (this.disposed) return;

    const elapsedSec = (nowMs - this.startMs) / 1000;
    const state = getCutscenePhase(elapsedSec, this.spec.durationSec);
    this.updateFrame(elapsedSec, state);

    if (this.renderer && this.scene && this.camera) {
      this.renderer.render(this.scene, this.camera);
    }

    if (elapsedSec >= this.spec.durationSec) {
      this.finish();
      return;
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private updateFrame(elapsedSec: number, state: CutscenePhaseProgress): void {
    const { phase, phaseProgress, overallProgress } = state;
    const cat = this.catGroup;
    const arm = this.swordArmPivot;
    const camera = this.camera;
    if (!cat || !arm || !camera) return;

    const flickerSeed = Math.floor(elapsedSec * 24);
    const calm = this.reducedMotion ? 0.15 : 1;
    const pose = this.spec.heroPose;

    this.cloudRings.forEach((ring, idx) => {
      ring.rotation.z = elapsedSec * (0.45 + idx * 0.22) * (idx % 2 === 0 ? 1 : -1) * calm;
    });

    const followThrough = phase === 'unleash'
      ? Math.sin(phaseProgress * Math.PI) * 0.5
      : phase === 'outro' ? Math.sin(phaseProgress * Math.PI * 2) * (1 - phaseProgress) * 0.16 : 0;
    const flap = (Math.sin(elapsedSec * 7) * 0.07 + followThrough) * calm;
    if (this.scarfLeft) this.scarfLeft.rotation.x = 0.48 + flap;
    if (this.scarfRight) this.scarfRight.rotation.x = 0.48 + flap * 0.7;

    // 1. Hero Wuxia Cat pose & motion across 12 distinct martial styles
    const pOut = this.reducedMotion ? 1 : easeOutCubic(phaseProgress);
    const pBack = this.reducedMotion ? 1 : easeOutBack(phaseProgress);

    if (pose === 'cauldronBlast') {
      if (phase === 'ascent') {
        cat.position.set(-1.35, -1.8 + pBack * 2.5, -0.5);
        cat.rotation.set(0.1, 0.55, 0);
      } else if (phase === 'unleash' || phase === 'outro') {
        const blast = phase === 'unleash' ? pOut : 1;
        cat.position.set(-1.35 - blast * 0.85, 0.7 + Math.sin(blast * Math.PI) * 1.15, -0.5 - blast * 1.4);
        cat.rotation.set(-0.55 * blast, 0.55, 0.75 * blast);
      }
      arm.rotation.set(-0.2, 0, -0.35);
    } else if (pose === 'lotusMeditate') {
      cat.position.set(0, 0.65 + Math.sin(elapsedSec * 3.5) * 0.14 * calm, 0.2);
      cat.rotation.set(0, Math.sin(elapsedSec * 1.6) * 0.18, 0);
      arm.rotation.set(0.5, 0.4, 0.65);
      if (this.catLeftPaw) this.catLeftPaw.rotation.set(-0.3, -0.4, 0.9);
    } else if (pose === 'sniperDash') {
      if (phase === 'ascent') {
        cat.position.set(-3.2 + pOut * 3.0, 0.45 + pOut * 0.45, -0.6);
        cat.rotation.set(0.28, 0.45, -0.32);
      } else if (phase === 'charge') {
        cat.position.set(-0.2, 0.9, -0.3);
        cat.rotation.set(0.22, -0.25, -0.18);
        arm.rotation.set(-0.35, 0, 0.5);
      } else {
        cat.position.set(-0.2 + pOut * 1.1, 0.88, -0.3 + pOut * 2.1);
        cat.rotation.set(0.32, 0.2, -0.22);
        arm.rotation.set(1.35, -0.4, -1.2);
      }
    } else if (pose === 'tripleStrike') {
      // Three complete swings with alternating directions, then a held finishing pose.
      let swing = -1;
      let advance = 0;
      if (phase === 'unleash') {
        const beat = Math.min(phaseProgress * 3, 2.999999);
        const index = Math.floor(beat);
        const local = beat - index;
        const stroke = easeOutCubic(clamp01((local - 0.15) / 0.55));
        swing = (index % 2 === 0 ? 1 : -1) * (stroke * 2 - 1);
        advance = (index + stroke) / 3;
      } else if (phase === 'outro') {
        swing = 1 - pOut;
        advance = 1 - pOut * 0.6;
      }
      const windup = phase === 'ascent' ? pOut : 1;
      cat.position.set(0, 0.75 - windup * 0.06 + Math.sin(advance * Math.PI) * 0.12 * calm, 0.35 + advance * 0.65 * calm);
      cat.rotation.set(0.12, swing * 0.28 * calm * windup, -swing * 0.08 * calm * windup);
      arm.rotation.set(0.65 + swing * 0.75 * calm * windup, 0.2 - swing * 0.35 * calm * windup, -0.45 - swing * 0.65 * calm * windup);
    } else if (pose === 'spiritRise') {
      cat.position.set(0, -1.6 + easeOutCubic(Math.min(1, overallProgress * 1.5)) * 2.55, 0.1);
      cat.rotation.set(-0.1, elapsedSec * (phase === 'ascent' ? 2.4 : 0.4), 0);
      arm.rotation.set(-0.35, 0.2, 0.45);
    } else {
      // Standard heroic upward leap & sweeping strike (lowLeap, royalStand, deflectGuard, beastSummon, stealthDive, divineEye, mirrorSplit)
      if (phase === 'ascent') {
        cat.position.set(0, -3.2 + pBack * 4.05, -0.4 + pBack * 0.65);
        cat.rotation.set(0.18 * (1 - pBack), (1 - pBack) * Math.PI * 1.25, (1 - pBack) * -0.16);
        arm.rotation.set(-0.2, 0, -0.45);
      } else if (phase === 'charge') {
        const hoverY = 0.85 - Math.sin(phaseProgress * Math.PI) * 0.1 * calm;
        cat.position.set(0, hoverY, 0.25);
        cat.rotation.set(-0.08, -0.22 * pOut, 0.06 * pOut);
        arm.rotation.set(-0.2 - 0.15 * pOut, 0.25 * pOut, -0.45 + 0.87 * pOut);
      } else if (phase === 'unleash') {
        const lungeZ = 0.25 + Math.min(1, pOut * 2.0) * 1.05;
        cat.position.set(0, 0.85 - pOut * 0.13, lungeZ);
        cat.rotation.set(-0.08 + pOut * 0.28, -0.22 + 0.56 * Math.min(1, pOut * 2), 0.06 - pOut * 0.18);
        const slashT = Math.min(1, phaseProgress * 3.0);
        arm.rotation.set(slashT * 1.6 - 0.35, 0.25 - slashT, -1.32 * slashT + 0.42);
      } else {
        cat.position.set(0, 0.72 + pOut * 0.35, 1.3 - pOut * 0.45);
        cat.rotation.set(0.2 * (1 - pOut), 0.34 * (1 - pOut), -0.12 * (1 - pOut));
        arm.rotation.set(1.25 - pOut * 0.85, -0.75 + pOut * 0.75, -0.9 + pOut * 0.55);
      }
    }

    if (this.swordTrail) {
      const swordPose = pose === 'tripleStrike' || pose === 'sniperDash' || pose === 'lowLeap';
      const beat = pose === 'tripleStrike' ? (phaseProgress * 3) % 1 : phaseProgress;
      const sweep = Math.sin(clamp01((beat - 0.12) / 0.65) * Math.PI);
      this.swordTrail.visible = swordPose && phase === 'unleash' && !this.reducedMotion;
      (this.swordTrail.material as THREE.MeshBasicMaterial).opacity = sweep * 0.55;
      this.swordTrail.scale.set(0.65 + sweep * 0.35, 1, 1);
    }

    // 2. Tip orb + Qi rings + Sparks
    if (this.swordTipOrb) {
      const orbScale =
        phase === 'charge'
          ? 0.25 + phaseProgress * 1.4
          : phase === 'unleash'
            ? Math.max(0.01, (1 - phaseProgress) * 1.5)
            : 0.01;
      this.swordTipOrb.scale.setScalar(orbScale);
    }

    this.qiRings.forEach((ring, idx) => {
      const mat = ring.material as THREE.MeshBasicMaterial;
      mat.opacity =
        phase === 'outro'
          ? 0
          : phase === 'unleash'
            ? clamp01((1 - phaseProgress) * 0.68)
            : (0.65 - idx * 0.12) * calm;
      ring.position.set(cat.position.x, cat.position.y + 0.45 + idx * 0.35, cat.position.z);
      ring.scale.setScalar(phase === 'ascent' ? 0.75 + phaseProgress * 1.2 : 1.35 + idx * 0.28);
      ring.rotation.z = elapsedSec * (2.6 - idx);
    });

    if (phase === 'unleash' || phase === 'outro') {
      const pBurst = phase === 'unleash' ? pOut : 1;
      const fade = phase === 'unleash' ? clamp01((1 - pOut) * 1.25) : clamp01((1 - phaseProgress) * 0.28);
      this.sparks.forEach((s) => {
        s.mesh.visible = true;
        s.mesh.position.set(
          s.vel.x * pBurst * 0.92,
          1.05 + s.vel.y * pBurst * 0.92,
          1.0 + s.vel.z * pBurst * 0.92,
        );
        (s.mesh.material as THREE.MeshBasicMaterial).opacity = fade;
        s.mesh.scale.setScalar(0.75 + (1 - pBurst) * 0.85);
      });
    } else {
      this.sparks.forEach((s) => {
        s.mesh.visible = false;
      });
    }

    // 3. Camera choreography (6 styles + impact shake)
    const shakeAmp =
      this.reducedMotion || phase !== 'unleash' ? 0 : (1 - phaseProgress) * 0.2;
    const sx = Math.sin(elapsedSec * 68) * shakeAmp;
    const sy = Math.cos(elapsedSec * 79) * shakeAmp * 0.8;

    switch (this.spec.cameraStyle) {
      case 'sniperZoom':
        camera.fov = phase === 'charge' ? 40 : 48 + overallProgress * 10;
        camera.position.set(sx, 1.05 + sy, 5.4 - Math.min(1, overallProgress * 1.5) * 1.4);
        break;
      case 'topDownOrbit':
        camera.fov = 50;
        camera.position.set(Math.sin(elapsedSec * 1.4) * 1.3 + sx, 2.35 + sy, 5.3);
        break;
      case 'cauldronFocus':
        camera.fov = phase === 'unleash' ? 58 : 48;
        camera.position.set(sx, 1.15 + sy, 5.6 - (phase === 'charge' ? 0.8 : 0));
        break;
      case 'dramaticTilt':
        camera.fov = 52;
        camera.position.set(-0.6 + overallProgress * 1.2 + sx, 0.9 + sy, 5.4);
        break;
      case 'centerClose':
        camera.fov = 46;
        camera.position.set(sx, 1.05 + sy, 4.95);
        break;
      case 'lowAngleLeap':
      default:
        camera.fov = phase === 'charge' ? 44 : 52 + (phase === 'unleash' ? pOut * 10 : 0);
        camera.position.set(sx, 0.65 + overallProgress * 0.45 + sy, 5.8 - (phase === 'charge' ? 1.1 : 0.4));
        break;
    }
    camera.lookAt(sx * 0.35, 1.05 + sy * 0.35, 0.35);
    camera.updateProjectionMatrix();

    // 4. Lighting surge
    if (this.stormPointLight) {
      this.stormPointLight.intensity =
        phase === 'outro' ? 1.5 * (1 - phaseProgress) : 2.8 + (flickerSeed % 3) * 1.3 * calm;
    }
    if (this.flashLight) {
      this.flashLight.intensity =
        phase === 'unleash' ? (this.reducedMotion ? 2 : (1 - phaseProgress) * 10) : 0;
    }

    // 5. Card-specific 3D focal prop updater
    this.propUpdater?.({
      phase,
      p: phaseProgress,
      overall: overallProgress,
      elapsed: elapsedSec,
      flickerSeed,
      calm,
    });
  }

  private finish(): void {
    if (this.completed || this.disposed) return;
    this.completed = true;
    this.onComplete?.();
  }

  private onResize = (): void => {
    if (!this.renderer || !this.camera || this.disposed) return;
    const width = Math.max(320, this.host.clientWidth || window.innerWidth || 1280);
    const height = Math.max(240, this.host.clientHeight || window.innerHeight || 720);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  };

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.fallbackTimerId !== null) {
      clearTimeout(this.fallbackTimerId);
      this.fallbackTimerId = null;
    }
    window.removeEventListener('resize', this.onResize);
    for (const geo of this.disposableGeos) {
      geo.dispose();
    }
    for (const mat of this.disposableMats) {
      mat.dispose();
    }
    if (this.renderer) {
      this.renderer.dispose();
      const canvas = this.renderer.domElement;
      if (canvas.parentElement === this.host) {
        this.host.removeChild(canvas);
      }
      this.renderer = null;
    }
    this.scene = null;
    this.camera = null;
    this.propUpdater = null;
  }
}

export interface AttackCutsceneOptions {
  reducedMotion?: boolean;
  onComplete?: () => void;
}

/** Backward-compatible wrapper class for attack-specific callers. */
export class AttackCutscene3D extends SkillCutscene3D {
  constructor(host: HTMLElement, opts: AttackCutsceneOptions = {}) {
    super(host, { ...opts, cardType: 'attack' });
  }
}
