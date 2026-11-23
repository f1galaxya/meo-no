import * as THREE from 'three';
import { addCatFaceDetails, createCatTailGeometry } from './catSculpt.ts';
import { StageAudioEngine } from './audio3d.ts';
import {
  createCardBackTexture,
  createCardTexture,
  STAGE_CARD_MAP,
  STAGE_CARDS,
  type StageCardId,
} from './cards3d.ts';

export interface Stage3DSnapshot {
  activeCatIndex: number;
  activeCatName: string;
  caption: string;
  activeCardId: StageCardId | null;
  nopeBanner: { count: number; key: number } | null;
  hourglassSec: number | null;
  busy: boolean;
}

export interface Stage3DCallbacks {
  onStateChange: (snapshot: Stage3DSnapshot) => void;
}

interface CatRig {
  index: number;
  name: string;
  color: number;
  angle: number;
  basePos: THREE.Vector3;
  baseRotY: number;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  head: THREE.Group;
  leftPaw: THREE.Mesh;
  rightPaw: THREE.Mesh;
  tail: THREE.Mesh;
  ring: THREE.Mesh;
  superGroup: THREE.Group;
  exploded: boolean;
  pushOffset: number;
  attackStacks: number;
  ghostGroup: THREE.Group | null;
  scorchMesh: THREE.Mesh | null;
}

interface ActiveTween {
  elapsed: number;
  duration: number;
  onUpdate: (t: number) => void;
  onDone?: () => void;
}

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  gravity: number;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  spin: THREE.Vector3;
}

const CAT_PROFILES = [
  { name: 'Cam Béo', color: 0xf97316, accent: 0xffedd5 },
  { name: 'Mướp Ngọc', color: 0x14b8a6, accent: 0xccfbf1 },
  { name: 'Bánh Bao', color: 0xf472b6, accent: 0xfce7f3 },
  { name: 'Mực Tím', color: 0x8b5cf6, accent: 0xede9fe },
] as const;

const TABLE_RADIUS = 3.65;
const TABLE_TOP_Y = 0;
const SEAT_RADIUS = 4.35;

const CONFETTI_COLORS = [0xfef08a, 0x38bdf8, 0xf472b6, 0x4ade80, 0xf97316, 0xc084fc];

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function easeInOutQuad(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function createFeltTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(256, 256, 24, 256, 256, 256);
  grad.addColorStop(0, '#1f7a5c');
  grad.addColorStop(0.6, '#14533f');
  grad.addColorStop(1, '#0b3528');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle decorative table ring
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.25)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(256, 256, 212, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([12, 10]);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(256, 256, 152, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildCatRig(
  index: number,
  profile: (typeof CAT_PROFILES)[number],
): CatRig {
  const angle = (index * Math.PI) / 2;
  const basePos = new THREE.Vector3(
    Math.sin(angle) * SEAT_RADIUS,
    0,
    Math.cos(angle) * SEAT_RADIUS,
  );
  const baseRotY = Math.atan2(-basePos.x, -basePos.z);

  const root = new THREE.Group();
  root.position.copy(basePos);
  root.rotation.y = baseRotY;

  // Turn ring under cat
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xf59e0b,
    emissiveIntensity: index === 0 ? 0.9 : 0.05,
    roughness: 0.3,
    transparent: true,
    opacity: index === 0 ? 0.92 : 0.2,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.06, 12, 32), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -0.78;
  root.add(ring);

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const furMat = new THREE.MeshStandardMaterial({
    color: profile.color,
    roughness: 0.45,
    metalness: 0.05,
  });
  const bellyMat = new THREE.MeshStandardMaterial({
    color: profile.accent,
    roughness: 0.5,
  });

  // Rounded chubby body
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.64, 20, 16), furMat);
  torso.scale.set(1, 1.08, 0.94);
  torso.position.y = -0.18;
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 14), bellyMat);
  belly.position.set(0, -0.2, 0.31);
  belly.scale.set(0.95, 0.95, 0.55);
  bodyGroup.add(belly);

  // Cute chunky head
  const head = new THREE.Group();
  head.position.set(0, 0.62, 0.08);
  bodyGroup.add(head);

  const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.56, 22, 18), furMat);
  headSphere.scale.set(1.08, 0.95, 0.96);
  headSphere.castShadow = true;
  head.add(headSphere);

  // Ears + inner pink ears
  const earGeo = new THREE.ConeGeometry(0.2, 0.42, 6);
  const innerEarGeo = new THREE.ConeGeometry(0.11, 0.26, 6);
  const pinkMat = new THREE.MeshStandardMaterial({ color: 0xfba4c0, roughness: 0.5 });

  [-1, 1].forEach((side) => {
    const ear = new THREE.Mesh(earGeo, furMat);
    ear.position.set(side * 0.36, 0.46, 0);
    ear.rotation.z = -side * 0.28;
    ear.castShadow = true;
    head.add(ear);

    const inner = new THREE.Mesh(innerEarGeo, pinkMat);
    inner.position.set(side * 0.35, 0.44, 0.06);
    inner.rotation.z = -side * 0.28;
    head.add(inner);
  });

  // Big glossy Pixar eyes
  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.15 });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  [-1, 1].forEach((side) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 12), eyeWhiteMat);
    eye.position.set(side * 0.22, 0.06, 0.46);
    eye.scale.set(1, 1.12, 0.6);
    head.add(eye);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), pupilMat);
    pupil.position.set(side * 0.22, 0.05, 0.52);
    head.add(pupil);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), glintMat);
    glint.position.set(side * 0.22 - 0.03, 0.09, 0.58);
    head.add(glint);

    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), pinkMat);
    cheek.position.set(side * 0.35, -0.1, 0.42);
    cheek.scale.set(1.1, 0.7, 0.5);
    head.add(cheek);
  });

  // Nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), pinkMat);
  nose.position.set(0, -0.04, 0.61);
  head.add(nose);
  addCatFaceDetails(head, 1.48, bellyMat, pupilMat);

  // Paws (articulated)
  const pawGeo = new THREE.CapsuleGeometry(0.14, 0.34, 6, 10);
  const leftPaw = new THREE.Mesh(pawGeo, furMat);
  leftPaw.position.set(-0.44, 0.04, 0.44);
  leftPaw.rotation.set(0.65, 0, 0.25);
  leftPaw.castShadow = true;
  bodyGroup.add(leftPaw);

  const rightPaw = new THREE.Mesh(pawGeo, furMat);
  rightPaw.position.set(0.44, 0.04, 0.44);
  rightPaw.rotation.set(0.65, 0, -0.25);
  rightPaw.castShadow = true;
  bodyGroup.add(rightPaw);

  // Tail
  const tail = new THREE.Mesh(createCatTailGeometry(0.9, 0.105), furMat);
  tail.position.set(0, -0.15, -0.62);
  tail.rotation.x = -0.55;
  tail.castShadow = true;
  bodyGroup.add(tail);

  // Super-cat spiky fur aura group (hidden until finalStand)
  const superGroup = new THREE.Group();
  superGroup.visible = false;
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.2,
    roughness: 0.2,
  });
  for (let i = 0; i < 7; i++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.55, 5), goldMat);
    const a = (i / 7) * Math.PI * 2;
    spike.position.set(Math.cos(a) * 0.42, 0.52, Math.sin(a) * 0.38);
    spike.rotation.z = -Math.cos(a) * 0.45;
    spike.rotation.x = Math.sin(a) * 0.45;
    superGroup.add(spike);
  }
  const auraRing = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.08, 12, 32), goldMat);
  auraRing.rotation.x = Math.PI / 2;
  auraRing.position.y = -0.6;
  superGroup.add(auraRing);
  head.add(superGroup);

  return {
    index,
    name: profile.name,
    color: profile.color,
    angle,
    basePos,
    baseRotY,
    root,
    bodyGroup,
    head,
    leftPaw,
    rightPaw,
    tail,
    ring,
    superGroup,
    exploded: false,
    pushOffset: 0,
    attackStacks: 0,
    ghostGroup: null,
    scorchMesh: null,
  };
}

export class Stage3DController {
  private readonly host: HTMLElement;
  private readonly callbacks: Stage3DCallbacks;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly audio = new StageAudioEngine();

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly dirLight: THREE.DirectionalLight;
  private readonly pitLight: THREE.PointLight;
  private readonly floorMat: THREE.MeshStandardMaterial;

  private readonly tableGroup = new THREE.Group();
  private readonly pitCore: THREE.Mesh;
  private readonly deckStackGroup = new THREE.Group();
  private readonly fxGroup = new THREE.Group();
  private readonly particleGroup = new THREE.Group();
  private readonly cats: CatRig[] = [];

  private readonly cardTextures = new Map<StageCardId, THREE.CanvasTexture>();
  private readonly cardBackTex: THREE.CanvasTexture;
  private readonly feltTex: THREE.CanvasTexture;

  private readonly tweens: ActiveTween[] = [];
  private readonly particles: Particle[] = [];
  private readonly resizeObserver: ResizeObserver;

  private rafId: number | null = null;
  private lastTime = performance.now();
  private idleTime = 0;
  private cameraOrbitAngle = 0.38;
  private camRadius = 9.2;
  private camHeight = 5.4;
  private camOverride: { pos: THREE.Vector3; look: THREE.Vector3 } | null = null;
  private currentLook = new THREE.Vector3(0, 0.35, 0);

  private timeScale = 1;
  private activeCatIndex = 0;
  private activeCardId: StageCardId | null = null;
  private caption = 'Chọn một lá bài bên dưới để xem hoạt ảnh 3D Pixar!';
  private nopeChain = 0;
  private lastNopeAt = 0;
  private nopeBanner: { count: number; key: number } | null = null;
  private nopeBannerSeq = 0;
  private hourglassSec: number | null = null;
  private seqGen = 0;
  private busy = false;
  private disposed = false;

  // Persistent / semi-persistent effect groups
  private fuseState: {
    group: THREE.Group;
    gen: number;
    timerIds: ReturnType<typeof setTimeout>[];
    cancelled: boolean;
  } | null = null;
  private hourglassState: {
    group: THREE.Group;
    topSand: THREE.Mesh;
    botSand: THREE.Mesh;
    timerId: ReturnType<typeof setInterval>;
    remaining: number;
  } | null = null;
  private brawlGroup: THREE.Group | null = null;
  private showcaseGroup: THREE.Group | null = null;

  constructor(host: HTMLElement, callbacks: Stage3DCallbacks) {
    this.host = host;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x130d18);
    this.scene.fog = new THREE.FogExp2(0x130d18, 0.028);

    const w = Math.max(1, host.clientWidth);
    const h = Math.max(1, host.clientHeight);
    this.camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 100);
    this.camera.position.set(0, 5.4, 9.2);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    host.appendChild(this.renderer.domElement);

    // Pixar warm cinematic lights
    this.hemiLight = new THREE.HemisphereLight(0xffe9d2, 0x2b1e36, 1.05);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xfff1dc, 2.15);
    this.dirLight.position.set(5.5, 9.5, 6.2);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    this.dirLight.shadow.camera.near = 1;
    this.dirLight.shadow.camera.far = 26;
    const d = 7.5;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.dirLight.shadow.bias = -0.0005;
    this.scene.add(this.dirLight);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.65);
    rimLight.position.set(-6, 4.5, -5.5);
    this.scene.add(rimLight);

    // Floor
    this.floorMat = new THREE.MeshStandardMaterial({
      color: 0x191322,
      roughness: 0.9,
      metalness: 0.05,
    });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(24, 48), this.floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.85;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Build Table & Center Oven Pit
    this.feltTex = createFeltTexture();
    this.cardBackTex = createCardBackTexture();
    const { pitCore } = this.buildTableAndPit();
    this.pitCore = pitCore;

    this.pitLight = new THREE.PointLight(0xf97316, 2.2, 6.5);
    this.pitLight.position.set(0, 0.35, 0);
    this.scene.add(this.pitLight);

    // 4 Cats around table
    CAT_PROFILES.forEach((profile, idx) => {
      const cat = buildCatRig(idx, profile);
      this.cats.push(cat);
      this.scene.add(cat.root);
    });

    this.scene.add(this.fxGroup);
    this.scene.add(this.particleGroup);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(host);

    this.emitSnapshot();
    this.startLoop();
  }

  private buildTableAndPit(): { pitCore: THREE.Mesh } {
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0x7c3f1d,
      roughness: 0.55,
      metalness: 0.08,
    });
    const feltMat = new THREE.MeshStandardMaterial({
      map: this.feltTex,
      roughness: 0.85,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.35,
      metalness: 0.25,
    });

    const tableTop = new THREE.Mesh(
      new THREE.CylinderGeometry(TABLE_RADIUS, TABLE_RADIUS * 0.96, 0.34, 48),
      [woodMat, feltMat, woodMat],
    );
    tableTop.position.y = TABLE_TOP_Y - 0.17;
    tableTop.receiveShadow = true;
    tableTop.castShadow = true;
    this.tableGroup.add(tableTop);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(TABLE_RADIUS, 0.18, 14, 56),
      trimMat,
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = TABLE_TOP_Y - 0.02;
    rim.castShadow = true;
    this.tableGroup.add(rim);

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.45, 0.72, 24),
      woodMat,
    );
    pedestal.position.y = -0.52;
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;
    this.tableGroup.add(pedestal);

    // Center Oven / Bomb Pit
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x27272a,
      roughness: 0.75,
    });
    const pitRing = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.14, 14, 32), stoneMat);
    pitRing.rotation.x = Math.PI / 2;
    pitRing.position.y = TABLE_TOP_Y + 0.04;
    pitRing.castShadow = true;
    this.tableGroup.add(pitRing);

    const pitCoreMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 1.5,
      roughness: 0.3,
    });
    const pitCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 0.68, 0.08, 24),
      pitCoreMat,
    );
    pitCore.position.y = TABLE_TOP_Y + 0.01;
    this.tableGroup.add(pitCore);

    // Draw Pile stack next to oven pit
    this.deckStackGroup.position.set(1.25, TABLE_TOP_Y + 0.02, 0.35);
    this.deckStackGroup.rotation.y = -0.25;
    const cardEdgeMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.6 });
    const cardBackMat = new THREE.MeshStandardMaterial({
      map: this.cardBackTex,
      roughness: 0.45,
    });
    for (let i = 0; i < 6; i++) {
      const cardMesh = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.035, 0.96), [
        cardEdgeMat,
        cardEdgeMat,
        cardBackMat,
        cardEdgeMat,
        cardEdgeMat,
        cardEdgeMat,
      ]);
      cardMesh.position.set((i % 2) * 0.015, i * 0.036, 0);
      cardMesh.rotation.y = (i - 2.5) * 0.03;
      cardMesh.castShadow = true;
      cardMesh.receiveShadow = true;
      this.deckStackGroup.add(cardMesh);
    }
    this.tableGroup.add(this.deckStackGroup);

    this.scene.add(this.tableGroup);
    return { pitCore };
  }

  private getCardTexture(cardId: StageCardId): THREE.CanvasTexture {
    const existing = this.cardTextures.get(cardId);
    if (existing) return existing;
    const tex = createCardTexture(STAGE_CARD_MAP[cardId]);
    this.cardTextures.set(cardId, tex);
    return tex;
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  setLightMode(light: boolean): void {
    const bgHex = light ? 0xf6efe6 : 0x130d18;
    const floorHex = light ? 0xe7dccf : 0x191322;
    this.scene.background = new THREE.Color(bgHex);
    this.scene.fog = new THREE.FogExp2(bgHex, light ? 0.018 : 0.028);
    this.floorMat.color.setHex(floorHex);
    this.hemiLight.intensity = light ? 1.45 : 1.05;
    this.dirLight.intensity = light ? 2.4 : 2.15;
  }

  setMuted(muted: boolean): void {
    this.audio.setMuted(muted);
  }

  setMusicEnabled(enabled: boolean): void {
    this.audio.setMusicEnabled(enabled);
  }

  private emitSnapshot(): void {
    const cat = this.cats[this.activeCatIndex];
    this.callbacks.onStateChange({
      activeCatIndex: this.activeCatIndex,
      activeCatName: cat?.name ?? 'Cam Béo',
      caption: this.caption,
      activeCardId: this.activeCardId,
      nopeBanner: this.nopeBanner,
      hourglassSec: this.hourglassSec,
      busy: this.busy,
    });
  }

  private addTween(
    duration: number,
    onUpdate: (t: number) => void,
    onDone?: () => void,
  ): void {
    this.tweens.push({ elapsed: 0, duration, onUpdate, onDone });
  }

  private spawnParticles(
    kind: 'fire' | 'smoke' | 'spark' | 'confetti' | 'star' | 'sweat' | 'sand',
    origin: THREE.Vector3,
    count: number,
  ): void {
    for (let i = 0; i < count; i++) {
      let geo: THREE.BufferGeometry;
      let mat: THREE.Material;
      const vel = new THREE.Vector3();
      let gravity = -5.5;
      let life = 0.75;
      let startScale = 0.16;
      let endScale = 0.01;

      if (kind === 'fire') {
        geo = new THREE.SphereGeometry(0.16, 8, 6);
        mat = new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0xf97316 : 0xfacc15,
        });
        vel.set((Math.random() - 0.5) * 3.8, 2.4 + Math.random() * 3.4, (Math.random() - 0.5) * 3.8);
        gravity = 1.2;
        life = 0.55 + Math.random() * 0.35;
        startScale = 1.2;
      } else if (kind === 'smoke') {
        geo = new THREE.SphereGeometry(0.22, 8, 6);
        mat = new THREE.MeshStandardMaterial({
          color: 0xd4d4d8,
          transparent: true,
          opacity: 0.72,
          roughness: 1,
        });
        vel.set((Math.random() - 0.5) * 1.4, 1.3 + Math.random() * 1.6, (Math.random() - 0.5) * 1.4);
        gravity = 0.4;
        life = 0.8 + Math.random() * 0.4;
        startScale = 0.7;
        endScale = 1.8;
      } else if (kind === 'spark') {
        geo = new THREE.TetrahedronGeometry(0.1, 0);
        mat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
        vel.set((Math.random() - 0.5) * 5.2, 2 + Math.random() * 3.8, (Math.random() - 0.5) * 5.2);
        gravity = -7.2;
        life = 0.45 + Math.random() * 0.3;
        startScale = 1.1;
      } else if (kind === 'confetti') {
        geo = new THREE.BoxGeometry(0.16, 0.03, 0.22);
        mat = new THREE.MeshBasicMaterial({
          color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        });
        vel.set((Math.random() - 0.5) * 6.2, 3.8 + Math.random() * 3.8, (Math.random() - 0.5) * 6.2);
        gravity = -6.8;
        life = 1.4 + Math.random() * 0.6;
        startScale = 1.1;
        endScale = 0.9;
      } else if (kind === 'star') {
        geo = new THREE.OctahedronGeometry(0.14, 0);
        mat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
        vel.set((Math.random() - 0.5) * 4.5, 2.2 + Math.random() * 2.8, (Math.random() - 0.5) * 4.5);
        gravity = -3.8;
        life = 0.65 + Math.random() * 0.3;
        startScale = 1.2;
      } else if (kind === 'sweat') {
        geo = new THREE.SphereGeometry(0.08, 8, 6);
        mat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
        vel.set((Math.random() - 0.5) * 2.6, 2 + Math.random() * 1.4, (Math.random() - 0.5) * 2.6);
        gravity = -9;
        life = 0.5 + Math.random() * 0.2;
        startScale = 1;
      } else {
        // sand
        geo = new THREE.BoxGeometry(0.05, 0.05, 0.05);
        mat = new THREE.MeshBasicMaterial({ color: 0xfde68a });
        vel.set((Math.random() - 0.5) * 0.15, -1.6, (Math.random() - 0.5) * 0.15);
        gravity = -3.2;
        life = 0.45;
        startScale = 1;
        endScale = 0.6;
      }

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(origin);
      this.particleGroup.add(mesh);
      this.particles.push({
        mesh,
        vel,
        gravity,
        life,
        maxLife: life,
        startScale,
        endScale,
        spin: new THREE.Vector3(Math.random() * 6, Math.random() * 6, Math.random() * 6),
      });
    }
  }

  private getAliveOtherIndex(offset = 1): number {
    for (let step = 1; step <= 4; step++) {
      const idx = (this.activeCatIndex + offset + step - 1) % 4;
      if (idx !== this.activeCatIndex && !this.cats[idx].exploded) return idx;
    }
    return (this.activeCatIndex + 1) % 4;
  }

  private getCatSeatWorldPos(cat: CatRig): THREE.Vector3 {
    const dir = cat.basePos.clone().normalize();
    return cat.basePos.clone().addScaledVector(dir, cat.pushOffset);
  }

  private focusCamera(pos: THREE.Vector3, look: THREE.Vector3, holdMs: number, gen: number): void {
    const startPos = this.camera.position.clone();
    const startLook = this.currentLook.clone();
    this.addTween(0.42, (t) => {
      if (gen !== this.seqGen) return;
      const e = easeInOutQuad(t);
      const nextPos = startPos.clone().lerp(pos, e);
      const nextLook = startLook.clone().lerp(look, e);
      this.camOverride = { pos: nextPos, look: nextLook };
    });

    setTimeout(() => {
      if (this.disposed || gen !== this.seqGen) return;
      const curPos = this.camera.position.clone();
      const curLook = this.currentLook.clone();
      const targetPos = new THREE.Vector3(
        Math.sin(this.cameraOrbitAngle) * this.camRadius,
        this.camHeight,
        Math.cos(this.cameraOrbitAngle) * this.camRadius,
      );
      const targetLook = new THREE.Vector3(0, 0.35, 0);
      this.addTween(
        0.55,
        (t) => {
          if (gen !== this.seqGen) return;
          const e = easeInOutQuad(t);
          this.camOverride = {
            pos: curPos.clone().lerp(targetPos, e),
            look: curLook.clone().lerp(targetLook, e),
          };
        },
        () => {
          if (gen === this.seqGen) {
            this.camOverride = null;
          }
        },
      );
    }, holdMs);
  }

  private showFloatingCard(cardId: StageCardId, cat: CatRig, gen: number): void {
    this.clearShowcase();
    const group = new THREE.Group();
    const tex = this.getCardTexture(cardId);
    const frontMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35 });
    const edgeMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(STAGE_CARD_MAP[cardId].accent),
      emissive: new THREE.Color(STAGE_CARD_MAP[cardId].accent),
      emissiveIntensity: 0.35,
      roughness: 0.4,
    });
    const backMat = new THREE.MeshStandardMaterial({ map: this.cardBackTex, roughness: 0.4 });
    const cardMesh = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.62, 0.05), [
      edgeMat,
      edgeMat,
      edgeMat,
      edgeMat,
      frontMat,
      backMat,
    ]);
    group.add(cardMesh);

    const start = this.getCatSeatWorldPos(cat).add(new THREE.Vector3(0, 0.7, 0));
    const end = start.clone().lerp(new THREE.Vector3(0, 1.65, 0), 0.36);
    group.position.copy(start);
    group.scale.setScalar(0.01);
    group.lookAt(this.camera.position);
    this.scene.add(group);
    this.showcaseGroup = group;

    this.addTween(0.32, (t) => {
      if (gen !== this.seqGen || this.showcaseGroup !== group) return;
      const e = easeOutBack(t);
      group.position.lerpVectors(start, end, e);
      group.scale.setScalar(Math.max(0.01, e));
      group.lookAt(this.camera.position);
    });

    setTimeout(() => {
      if (this.disposed || this.showcaseGroup !== group) return;
      this.addTween(
        0.24,
        (t) => {
          if (this.showcaseGroup !== group) return;
          group.scale.setScalar(Math.max(0.001, 1 - t));
        },
        () => {
          if (this.showcaseGroup === group) this.clearShowcase();
        },
      );
    }, 950);
  }

  private clearShowcase(): void {
    if (!this.showcaseGroup) return;
    this.scene.remove(this.showcaseGroup);
    this.showcaseGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    this.showcaseGroup = null;
  }

  private clearFxProps(): void {
    while (this.fxGroup.children.length > 0) {
      const child = this.fxGroup.children[0];
      this.fxGroup.remove(child);
      child.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    }
  }

  private clearFuse(): void {
    if (!this.fuseState) return;
    this.fuseState.cancelled = true;
    this.fuseState.timerIds.forEach((id) => clearTimeout(id));
    this.scene.remove(this.fuseState.group);
    this.fuseState.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    this.fuseState = null;
  }

  private clearHourglass(): void {
    if (!this.hourglassState) return;
    clearInterval(this.hourglassState.timerId);
    this.scene.remove(this.hourglassState.group);
    this.hourglassState.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    this.hourglassState = null;
    this.hourglassSec = null;
  }

  private clearBrawl(): void {
    if (!this.brawlGroup) return;
    this.scene.remove(this.brawlGroup);
    this.brawlGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    this.brawlGroup = null;
  }

  nextCat(): void {
    this.audio.wake();
    for (let step = 1; step <= 4; step++) {
      const cand = (this.activeCatIndex + step) % 4;
      if (!this.cats[cand].exploded) {
        this.activeCatIndex = cand;
        break;
      }
    }
    this.cats.forEach((cat, idx) => {
      const ringMat = cat.ring.material as THREE.MeshStandardMaterial;
      const active = idx === this.activeCatIndex;
      ringMat.emissiveIntensity = active ? 0.95 : 0.05;
      ringMat.opacity = active ? 0.92 : 0.2;
    });
    this.audio.playMeow(0.92 + this.activeCatIndex * 0.12);
    this.caption = `Chuyển lượt sang ${this.cats[this.activeCatIndex].name}!`;
    this.emitSnapshot();
  }

  reset(): void {
    this.seqGen += 1;
    this.busy = false;
    this.timeScale = 1;
    this.audio.setTension(0.15);
    this.tweens.length = 0;
    this.clearFxProps();
    this.clearShowcase();
    this.clearFuse();
    this.clearHourglass();
    this.clearBrawl();
    this.camOverride = null;
    this.nopeChain = 0;
    this.nopeBanner = null;
    this.activeCardId = null;

    this.cats.forEach((cat, idx) => {
      cat.exploded = false;
      cat.pushOffset = 0;
      cat.attackStacks = 0;
      cat.superGroup.visible = false;
      cat.root.visible = true;
      cat.root.position.copy(cat.basePos);
      cat.root.rotation.set(0, cat.baseRotY, 0);
      cat.root.scale.setScalar(1);
      cat.bodyGroup.position.set(0, 0, 0);
      cat.bodyGroup.rotation.set(0, 0, 0);
      cat.leftPaw.rotation.set(0.65, 0, 0.25);
      cat.rightPaw.rotation.set(0.65, 0, -0.25);
      const ringMat = cat.ring.material as THREE.MeshStandardMaterial;
      ringMat.emissiveIntensity = idx === 0 ? 0.95 : 0.05;
      ringMat.opacity = idx === 0 ? 0.92 : 0.2;

      if (cat.ghostGroup) {
        this.scene.remove(cat.ghostGroup);
        cat.ghostGroup.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
            if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
            else obj.material.dispose();
          }
        });
        cat.ghostGroup = null;
      }
      if (cat.scorchMesh) {
        this.scene.remove(cat.scorchMesh);
        cat.scorchMesh.geometry.dispose();
        (cat.scorchMesh.material as THREE.Material).dispose();
        cat.scorchMesh = null;
      }
    });

    this.activeCatIndex = 0;
    this.caption = 'Đã đặt lại bàn đấu 3D — cả 4 mèo sẵn sàng!';
    this.emitSnapshot();
  }

  playCard(cardId: StageCardId): void {
    this.audio.wake();
    const card = STAGE_CARD_MAP[cardId];
    this.activeCardId = cardId;
    const cat = this.cats[this.activeCatIndex];
    if (cat.exploded) {
      this.nextCat();
    }
    const actor = this.cats[this.activeCatIndex];

    // Update nope chaining logic
    const now = performance.now();
    if (cardId !== 'nope') {
      this.nopeChain = 0;
      this.clearBrawl();
    }

    this.seqGen += 1;
    const gen = this.seqGen;
    this.clearFxProps();
    if (cardId !== 'cutWire') {
      // Keep hourglass ticking independently, clean temporary props only
    }

    this.timeScale = 1;
    this.busy = true;
    this.showFloatingCard(cardId, actor, gen);

    switch (cardId) {
      case 'fuse':
        this.animFuse(actor, gen);
        break;
      case 'hotPotato':
        this.animHotPotato(actor, gen);
        break;
      case 'fateSwap':
        this.animFateSwap(actor, gen);
        break;
      case 'deathBet':
        this.animDeathBet(actor, gen);
        break;
      case 'mirror':
        this.animMirror(actor, gen);
        break;
      case 'hourglass':
        this.animHourglass(actor, gen);
        break;
      case 'cutWire':
        this.animCutWire(actor, gen);
        break;
      case 'finalStand':
        this.animFinalStand(gen);
        break;
      case 'doubleBomb':
        this.animDoubleBomb(gen);
        break;
      case 'dudBomb':
        this.animDudBomb(gen);
        break;
      case 'exploding':
        this.animExploding(actor, gen);
        break;
      case 'defuse':
        this.animDefuse(actor, gen);
        break;
      case 'attack':
        this.animAttack(actor, gen);
        break;
      case 'nope': {
        this.nopeChain = now - this.lastNopeAt < 4000 ? this.nopeChain + 1 : 1;
        this.lastNopeAt = now;
        this.animNope(actor, gen);
        break;
      }
    }

    if (card.category === 'danger') {
      this.audio.setTension(0.85);
    } else if (card.category === 'action') {
      this.audio.setTension(0.5);
    } else {
      this.audio.setTension(0.25);
    }

    this.emitSnapshot();
  }

  private finishSequence(gen: number, delayMs: number): void {
    setTimeout(() => {
      if (this.disposed || gen !== this.seqGen) return;
      this.busy = false;
      this.timeScale = 1;
      this.audio.setTension(0.2);
      this.emitSnapshot();
    }, delayMs);
  }

  // === 1. Ngòi Nổ ===
  private animFuse(actor: CatRig, gen: number): void {
    this.clearFuse();
    const fuseGroup = new THREE.Group();
    const timerIds: ReturnType<typeof setTimeout>[] = [];
    const fuseSegs: THREE.Mesh[] = [];
    const segAngles = [-0.55, 0, 0.55];

    const ropeMatBase = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.7,
    });
    for (let i = 0; i < 3; i++) {
      const seg = new THREE.Mesh(
        new THREE.TorusGeometry(TABLE_RADIUS - 0.35, 0.06, 8, 18, 0.45),
        ropeMatBase.clone(),
      );
      seg.rotation.x = Math.PI / 2;
      seg.rotation.z = -actor.angle + Math.PI / 2 + segAngles[i] - 0.22;
      seg.position.y = TABLE_TOP_Y + 0.08;
      fuseGroup.add(seg);
      fuseSegs.push(seg);
    }

    const sparkOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xfef08a }),
    );
    fuseGroup.add(sparkOrb);
    this.scene.add(fuseGroup);

    this.fuseState = { group: fuseGroup, gen, timerIds, cancelled: false };
    this.caption = `🧨 Ngòi Nổ cháy xì xẹt quanh mép bàn (3 chặng) hướng tới ${actor.name}!`;
    this.audio.playSizzle();

    const startAng = actor.angle - 0.7;
    const endAng = actor.angle + 0.7;
    this.addTween(2.25, (t) => {
      if (!this.fuseState || this.fuseState.group !== fuseGroup || this.fuseState.cancelled) {
        return;
      }
      const ang = THREE.MathUtils.lerp(startAng, endAng, t);
      const sx = Math.sin(ang) * (TABLE_RADIUS - 0.35);
      const sz = Math.cos(ang) * (TABLE_RADIUS - 0.35);
      sparkOrb.position.set(sx, TABLE_TOP_Y + 0.14, sz);
      if (Math.random() < 0.45) {
        this.spawnParticles('spark', sparkOrb.position, 2);
      }
      const burned = Math.floor(t * 3);
      fuseSegs.forEach((seg, idx) => {
        if (idx < burned) seg.visible = false;
        else if (idx === burned) {
          (seg.material as THREE.MeshStandardMaterial).emissive.setHex(0xf97316);
          (seg.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.1;
        }
      });
    });

    timerIds.push(
      setTimeout(() => {
        if (this.fuseState?.group === fuseGroup && !this.fuseState.cancelled) {
          this.audio.playSizzle();
        }
      }, 900),
      setTimeout(() => {
        if (this.fuseState?.group === fuseGroup && !this.fuseState.cancelled) {
          this.audio.playSizzle();
        }
      }, 1700),
      setTimeout(() => {
        if (!this.fuseState || this.fuseState.group !== fuseGroup || this.fuseState.cancelled) {
          return;
        }
        this.clearFuse();
        this.audio.playBoom();
        const seat = this.getCatSeatWorldPos(actor).add(new THREE.Vector3(0, 0.5, 0));
        this.spawnParticles('fire', seat, 20);
        this.spawnParticles('smoke', seat, 10);
        this.caption = `💥 Hết 3 đoạn dây! ${actor.name} bị hất tung lên trời!`;
        this.addTween(
          0.95,
          (t) => {
            if (gen !== this.seqGen) return;
            actor.bodyGroup.position.y = Math.sin(t * Math.PI) * 2.7;
            actor.bodyGroup.rotation.z = t * Math.PI * 2;
          },
          () => {
            actor.bodyGroup.position.y = 0;
            actor.bodyGroup.rotation.z = 0;
          },
        );
        this.emitSnapshot();
        this.finishSequence(gen, 950);
      }, 2300),
    );
  }

  // === 2. Khoai Nóng ===
  private animHotPotato(actor: CatRig, gen: number): void {
    const victimIdx = this.getAliveOtherIndex(1);
    const victim = this.cats[victimIdx];
    this.caption = `🥔 ${actor.name} ném Khoai Nóng bốc khói sang ${victim.name}!`;

    const potatoMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      emissive: 0x7c2d12,
      emissiveIntensity: 0.4,
      roughness: 0.6,
    });
    const potato = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), potatoMat);
    potato.scale.set(1.25, 0.9, 0.95);
    potato.castShadow = true;
    this.fxGroup.add(potato);

    const pA = this.getCatSeatWorldPos(actor).add(new THREE.Vector3(0, 0.9, 0));
    const pB = this.getCatSeatWorldPos(victim).add(new THREE.Vector3(0, 0.9, 0));
    this.audio.playMeow(1.15);

    this.addTween(1.85, (t) => {
      if (gen !== this.seqGen) return;
      // 3 hot bounces back and forth landing on victim
      const phase = t * 3;
      const leg = Math.floor(phase);
      const localT = phase - leg;
      const from = leg % 2 === 0 ? pA : pB;
      const to = leg % 2 === 0 ? pB : pA;
      potato.position.lerpVectors(from, to, localT);
      potato.position.y += Math.sin(localT * Math.PI) * 1.45;
      potato.rotation.x += 0.14;
      potatoMat.color.setRGB(0.85 + 0.15 * t, 0.45 * (1 - t), 0.1);
      potatoMat.emissiveIntensity = 0.4 + t * 1.9;
      if (Math.random() < 0.35) {
        this.spawnParticles('smoke', potato.position, 1);
      }
      if (t > 0.72) {
        victim.bodyGroup.position.x = Math.sin(t * 90) * 0.08;
        if (Math.random() < 0.4) {
          this.spawnParticles(
            'sweat',
            pB.clone().add(new THREE.Vector3(0, 0.45, 0)),
            1,
          );
        }
      }
    });

    setTimeout(() => {
      if (this.disposed || gen !== this.seqGen) return;
      this.audio.playSizzle();
      victim.bodyGroup.position.x = 0;
      this.spawnParticles('smoke', pB, 10);
      this.spawnParticles('sweat', pB.clone().add(new THREE.Vector3(0, 0.4, 0)), 8);
      this.clearFxProps();
    }, 1880);

    this.finishSequence(gen, 1950);
  }

  // === 3. Hoán Đổi Số Phận ===
  private animFateSwap(actor: CatRig, gen: number): void {
    const opp = this.cats[this.getAliveOtherIndex(1)];
    this.caption = `💫 ${actor.name} & ${opp.name} húc đầu lóe sáng, hoán đổi bài!`;

    const c1 = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 1.05, 0.04),
      new THREE.MeshStandardMaterial({ map: this.getCardTexture('fateSwap') }),
    );
    const c2 = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 1.05, 0.04),
      new THREE.MeshStandardMaterial({ map: this.getCardTexture('attack') }),
    );
    this.fxGroup.add(c1, c2);

    const p1 = this.getCatSeatWorldPos(actor);
    const p2 = this.getCatSeatWorldPos(opp);
    const mid = p1.clone().add(p2).multiplyScalar(0.5);
    let bonked = false;

    this.addTween(1.8, (t) => {
      if (gen !== this.seqGen) return;
      // Cats rush inward & headbutt at t=0.35 then bounce back
      const dash = t < 0.35 ? easeInOutQuad(t / 0.35) : 1 - easeOutBack((t - 0.35) / 0.65);
      actor.root.position.lerpVectors(p1, mid.clone().lerp(p1, 0.32), dash * 0.85);
      opp.root.position.lerpVectors(p2, mid.clone().lerp(p2, 0.32), dash * 0.85);

      if (t >= 0.35 && !bonked) {
        bonked = true;
        this.audio.playSlap();
        this.spawnParticles('star', mid.clone().add(new THREE.Vector3(0, 1.1, 0)), 14);
      }

      // Two cards spiral swap overhead
      const swapT = easeInOutQuad(Math.min(1, t / 0.92));
      const orbitA = swapT * Math.PI;
      const radius = p1.distanceTo(p2) * 0.42;
      c1.position.set(
        mid.x + Math.cos(orbitA) * radius * 0.5,
        1.65 + Math.sin(swapT * Math.PI) * 0.7,
        mid.z + Math.sin(orbitA) * radius * 0.5,
      );
      c2.position.set(
        mid.x - Math.cos(orbitA) * radius * 0.5,
        1.65 + Math.sin(swapT * Math.PI) * 0.7,
        mid.z - Math.sin(orbitA) * radius * 0.5,
      );
      c1.rotation.y += 0.12;
      c2.rotation.y -= 0.12;
    });

    setTimeout(() => {
      if (this.disposed || gen !== this.seqGen) return;
      actor.root.position.copy(p1);
      opp.root.position.copy(p2);
      this.clearFxProps();
    }, 1820);

    this.finishSequence(gen, 1900);
  }

  // === 4. Cược Sinh Tử ===
  private animDeathBet(actor: CatRig, gen: number): void {
    const opp = this.cats[(this.activeCatIndex + 2) % 4];
    const target = opp.exploded ? this.cats[this.getAliveOtherIndex(0)] : opp;
    const actorWins = Math.random() >= 0.45;
    const winner = actorWins ? actor : target;
    const loser = actorWins ? target : actor;
    this.caption = `🐾 Cược Sinh Tử giữa ${actor.name} & ${target.name} — đang lật vuốt!`;

    this.audio.playTick();
    this.addTween(1.9, (t) => {
      if (gen !== this.seqGen) return;
      if (t < 0.5) {
        // Slammed paws down, deck shaking intensely
        const slam = easeOutBack(Math.min(1, t * 3.5));
        actor.rightPaw.rotation.x = THREE.MathUtils.lerp(0.65, 1.45, slam);
        target.rightPaw.rotation.x = THREE.MathUtils.lerp(0.65, 1.45, slam);
        this.deckStackGroup.position.x = 1.25 + Math.sin(t * 75) * 0.08;
        this.deckStackGroup.position.y = TABLE_TOP_Y + 0.04 + Math.abs(Math.sin(t * 40)) * 0.06;
      } else {
        this.deckStackGroup.position.set(1.25, TABLE_TOP_Y + 0.02, 0.35);
        const flipT = easeOutBack((t - 0.5) / 0.5);
        winner.leftPaw.rotation.x = THREE.MathUtils.lerp(0.65, -0.75, flipT);
        winner.rightPaw.rotation.x = THREE.MathUtils.lerp(0.65, -0.75, flipT);
        winner.bodyGroup.position.y = Math.sin(flipT * Math.PI) * 0.55;
        loser.bodyGroup.rotation.x = -flipT * (Math.PI / 2.3);
        loser.bodyGroup.position.y = -flipT * 0.22;
      }
    });

    setTimeout(() => {
      if (this.disposed || gen !== this.seqGen) return;
      this.audio.playPowerup();
      this.spawnParticles(
        'star',
        this.getCatSeatWorldPos(winner).add(new THREE.Vector3(0, 1.3, 0)),
        14,
      );
      this.caption = `🏆 ${winner.name} thắng cược cực ngầu — ${loser.name} ngã ngửa!`;
      this.emitSnapshot();
    }, 960);

    setTimeout(() => {
      if (this.disposed || gen !== this.seqGen) return;
      actor.leftPaw.rotation.set(0.65, 0, 0.25);
      actor.rightPaw.rotation.set(0.65, 0, -0.25);
      target.leftPaw.rotation.set(0.65, 0, 0.25);
      target.rightPaw.rotation.set(0.65, 0, -0.25);
      winner.bodyGroup.position.y = 0;
      loser.bodyGroup.rotation.x = 0;
      loser.bodyGroup.position.y = 0;
    }, 2250);

    this.finishSequence(gen, 2300);
  }

  // === 5. Gương Phản Chiếu ===
  private animMirror(actor: CatRig, gen: number): void {
    const first = this.cats[this.getAliveOtherIndex(0)];
    const final = this.cats[this.getAliveOtherIndex(1)];
    this.caption = `🪞 ${actor.name} tung đòn — ${first.name} bật Gương Phản Chiếu dội sang ${final.name}!`;

    const bolt = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xf97316 }),
    );
    const mirror = new THREE.Mesh(
      new THREE.BoxGeometry(1.35, 1.55, 0.08),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.75,
        transparent: true,
        opacity: 0.72,
        roughness: 0.1,
        metalness: 0.8,
      }),
    );

    const p0 = this.getCatSeatWorldPos(actor).add(new THREE.Vector3(0, 0.75, 0));
    const p1 = this.getCatSeatWorldPos(first).add(new THREE.Vector3(0, 0.75, 0));
    const p2 = this.getCatSeatWorldPos(final).add(new THREE.Vector3(0, 0.75, 0));
    const shieldPos = p1.clone().lerp(p0, 0.24);
    mirror.position.copy(shieldPos);
    mirror.lookAt(p0);
    mirror.scale.setScalar(0.01);
    this.fxGroup.add(bolt, mirror);

    let bounced = false;
    let impacted = false;
    this.audio.playSlap();

    this.addTween(1.55, (t) => {
      if (gen !== this.seqGen) return;
      mirror.scale.setScalar(easeOutBack(Math.min(1, t * 4)));
      if (t < 0.45) {
        bolt.position.lerpVectors(p0, shieldPos, t / 0.45);
      } else {
        if (!bounced) {
          bounced = true;
          this.audio.playClang();
          (bolt.material as THREE.MeshBasicMaterial).color.setHex(0x38bdf8);
          this.spawnParticles('spark', shieldPos, 14);
        }
        const rt = (t - 0.45) / 0.55;
        bolt.position.lerpVectors(shieldPos, p2, rt);
        if (rt > 0.85 && !impacted) {
          impacted = true;
          this.audio.playSlap();
          this.spawnParticles('star', p2, 12);
          final.bodyGroup.rotation.x = -0.38;
        }
      }
    });

    setTimeout(() => {
      if (this.disposed || gen !== this.seqGen) return;
      final.bodyGroup.rotation.x = 0;
      this.clearFxProps();
    }, 1620);

    this.finishSequence(gen, 1650);
  }

  // === 6. Đồng Hồ Cát (10 giây) ===
  private animHourglass(actor: CatRig, gen: number): void {
    this.clearHourglass();
    const hg = new THREE.Group();
    hg.position.set(0, 5.5, 0);

    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      metalness: 0.65,
      roughness: 0.25,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.32,
      roughness: 0.1,
    });
    const sandMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xd97706,
      emissiveIntensity: 0.35,
      roughness: 0.7,
    });

    const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.14, 24), goldMat);
    topCap.position.y = 1.25;
    const botCap = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.14, 24), goldMat);
    botCap.position.y = -1.25;
    hg.add(topCap, botCap);

    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.5, 10), goldMat);
      pillar.position.set(Math.cos(a) * 0.82, 0, Math.sin(a) * 0.82);
      hg.add(pillar);
    }

    const topGlass = new THREE.Mesh(new THREE.ConeGeometry(0.74, 1.15, 20), glassMat);
    topGlass.rotation.x = Math.PI;
    topGlass.position.y = 0.62;
    const botGlass = new THREE.Mesh(new THREE.ConeGeometry(0.74, 1.15, 20), glassMat);
    botGlass.position.y = -0.62;
    hg.add(topGlass, botGlass);

    const topSand = new THREE.Mesh(new THREE.ConeGeometry(0.64, 0.96, 18), sandMat);
    topSand.rotation.x = Math.PI;
    topSand.position.y = 0.56;
    const botSand = new THREE.Mesh(new THREE.ConeGeometry(0.64, 0.96, 18), sandMat);
    botSand.position.y = -1.16;
    botSand.scale.set(0.05, 0.05, 0.05);
    hg.add(topSand, botSand);

    this.scene.add(hg);
    this.caption = `⏳ ${actor.name} thả Đồng Hồ Cát khổng lồ — đếm ngược 10 giây!`;
    this.hourglassSec = 10;

    this.addTween(0.6, (t) => {
      hg.position.y = THREE.MathUtils.lerp(5.5, 1.32, easeOutBack(t));
    });

    const timerId = setInterval(() => {
      if (this.disposed || !this.hourglassState) return;
      this.hourglassState.remaining = Math.max(0, this.hourglassState.remaining - 0.1);
      const frac = 1 - this.hourglassState.remaining / 10;
      topSand.scale.setScalar(Math.max(0.04, 1 - frac));
      topSand.position.y = 0.08 + (1 - frac) * 0.48;
      botSand.scale.setScalar(Math.max(0.05, frac));
      botSand.position.y = -1.16 + frac * 0.52;

      if (Math.random() < 0.6) {
        this.spawnParticles('sand', new THREE.Vector3(0, 1.32, 0), 1);
      }

      const whole = Math.ceil(this.hourglassState.remaining);
      if (whole !== this.hourglassSec) {
        this.hourglassSec = whole;
        this.audio.playTick();
        this.emitSnapshot();
      }
      if (this.hourglassState.remaining <= 0) {
        this.audio.playBoom();
        this.spawnParticles('star', new THREE.Vector3(0, 1.3, 0), 16);
        this.caption = '⏰ Hết 10 giây Đồng Hồ Cát!';
        this.clearHourglass();
        this.emitSnapshot();
      }
    }, 100);

    this.hourglassState = {
      group: hg,
      topSand,
      botSand,
      timerId,
      remaining: 10,
    };
    this.finishSequence(gen, 700);
  }

  // === 7. Cắt Dây ===
  private animCutWire(actor: CatRig, gen: number): void {
    const hadFuse = Boolean(this.fuseState && !this.fuseState.cancelled);
    this.caption = `✂️ ${actor.name} lao tới cầm kéo cắt phăng dây cháy — tắt "xèo"!`;

    // If no fuse currently burning, spawn a quick temporary sizzling cord
    let tempWire: THREE.Group | null = null;
    const cutPoint = this.getCatSeatWorldPos(actor).lerp(new THREE.Vector3(0, 0.2, 0), 0.35);
    if (!hadFuse) {
      tempWire = new THREE.Group();
      const cord = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.05, 1.3, 8),
        new THREE.MeshStandardMaterial({ color: 0xd97706, emissive: 0xf97316, emissiveIntensity: 0.7 }),
      );
      cord.rotation.z = Math.PI / 2;
      cord.position.copy(cutPoint).setY(TABLE_TOP_Y + 0.14);
      tempWire.add(cord);
      this.fxGroup.add(tempWire);
      this.spawnParticles('spark', cord.position, 8);
    }

    // Crossed scissors blades attached near actor
    const scissors = new THREE.Group();
    const metalMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.85,
      roughness: 0.2,
    });
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.72, 0.04), metalMat);
    b1.rotation.z = 0.45;
    const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.72, 0.04), metalMat);
    b2.rotation.z = -0.45;
    scissors.add(b1, b2);
    scissors.position.copy(cutPoint).add(new THREE.Vector3(0, 0.6, 0));
    this.fxGroup.add(scissors);

    const startPos = this.getCatSeatWorldPos(actor);
    const dashTarget = startPos.clone().lerp(cutPoint, 0.48);

    let snipped = false;
    this.addTween(1.15, (t) => {
      if (gen !== this.seqGen) return;
      const hop = Math.sin(t * Math.PI);
      actor.root.position.lerpVectors(startPos, dashTarget, hop);
      actor.bodyGroup.position.y = hop * 0.45;
      scissors.position.set(
        cutPoint.x,
        TABLE_TOP_Y + 0.25 + (1 - hop) * 0.55,
        cutPoint.z,
      );
      b1.rotation.z = 0.45 * (1 - hop * 0.8);
      b2.rotation.z = -0.45 * (1 - hop * 0.8);

      if (t >= 0.48 && !snipped) {
        snipped = true;
        this.audio.playClang();
        setTimeout(() => this.audio.playSizzle(), 90);
        this.clearFuse();
        if (tempWire) tempWire.visible = false;
        this.spawnParticles('smoke', cutPoint.clone().setY(TABLE_TOP_Y + 0.25), 14);
      }
    });

    setTimeout(() => {
      if (this.disposed || gen !== this.seqGen) return;
      actor.root.position.copy(startPos);
      actor.bodyGroup.position.y = 0;
      this.clearFxProps();
    }, 1220);

    this.finishSequence(gen, 1280);
  }

  // === 8. Đòn Cuối ===
  private animFinalStand(gen: number): void {
    // Choose cat with highest stacks or next alive
    let weakest = this.cats[this.activeCatIndex];
    for (const c of this.cats) {
      if (!c.exploded && c.attackStacks >= weakest.attackStacks) {
        weakest = c;
      }
    }
    this.caption = `⚡ ĐÒN CUỐI! ${weakest.name} bùng sáng lông dựng kiểu Siêu Nhân!`;

    const focusCenter = this.getCatSeatWorldPos(weakest).add(new THREE.Vector3(0, 0.5, 0));
    const camSpot = focusCenter.clone().add(
      weakest.basePos.clone().normalize().multiplyScalar(-3.2).add(new THREE.Vector3(1.1, 1.5, 0)),
    );
    this.focusCamera(camSpot, focusCenter, 1950, gen);

    weakest.superGroup.visible = true;
    this.audio.playPowerup();

    this.addTween(1.85, (t) => {
      if (gen !== this.seqGen) return;
      const pulse = Math.sin(t * Math.PI);
      weakest.bodyGroup.position.y = pulse * 0.68;
      weakest.root.scale.setScalar(1 + pulse * 0.22);
      weakest.superGroup.rotation.y += 0.14;
      if (Math.random() < 0.35) {
        this.spawnParticles(
          'star',
          focusCenter.clone().add(new THREE.Vector3(0, 0.2, 0)),
          2,
        );
      }
    });

    setTimeout(() => {
      if (this.disposed || gen !== this.seqGen) return;
      weakest.bodyGroup.position.y = 0;
      weakest.root.scale.setScalar(1);
      weakest.superGroup.visible = false;
    }, 2100);

    this.finishSequence(gen, 2150);
  }

  // === 9. Mèo Nổ Kép ===
  private animDoubleBomb(gen: number): void {
    this.caption = '🐲 MÈO NỔ KÉP! Mèo khổng lồ hai đầu chui lên từ hố chồng rút!';
    this.focusCamera(new THREE.Vector3(0, 3.2, 5.6), new THREE.Vector3(0, 1.15, 0), 2100, gen);

    const boss = new THREE.Group();
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x18181b,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.4,
      roughness: 0.4,
    });
    const eyeGlowMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const fuseMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });

    const belly = new THREE.Mesh(new THREE.SphereGeometry(1.12, 20, 16), darkMat);
    belly.position.y = 0.65;
    belly.castShadow = true;
    boss.add(belly);

    [-0.58, 0.58].forEach((offsetX) => {
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.58, 16, 14), darkMat);
      head.position.set(offsetX, 1.72, 0.1);
      head.castShadow = true;
      boss.add(head);

      [-0.22, 0.22].forEach((ex) => {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.4, 5), darkMat);
        ear.position.set(offsetX + ex * 1.4, 2.28, 0.1);
        boss.add(ear);

        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), eyeGlowMat);
        eye.position.set(offsetX + ex, 1.78, 0.6);
        boss.add(eye);
      });

      const fuseTip = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), fuseMat);
      fuseTip.position.set(offsetX, 2.5, 0);
      boss.add(fuseTip);
    });

    boss.position.set(0, -1.6, 0);
    this.fxGroup.add(boss);

    this.audio.playMeow(0.55);
    setTimeout(() => this.audio.playMeow(0.45), 240);
    this.spawnParticles('fire', new THREE.Vector3(0, 0.3, 0), 18);

    this.addTween(2.15, (t) => {
      if (gen !== this.seqGen) return;
      if (t < 0.35) {
        boss.position.y = THREE.MathUtils.lerp(-1.6, 0.1, easeOutBack(t / 0.35));
      } else if (t < 0.78) {
        boss.position.y = 0.1 + Math.sin(t * 28) * 0.08;
        boss.rotation.y = Math.sin(t * 14) * 0.25;
        if (Math.random() < 0.35) {
          this.spawnParticles('spark', new THREE.Vector3(-0.55, 2.5, 0), 1);
          this.spawnParticles('spark', new THREE.Vector3(0.55, 2.5, 0), 1);
        }
      } else {
        boss.position.y = THREE.MathUtils.lerp(0.1, -1.8, (t - 0.78) / 0.22);
      }
    });

    setTimeout(() => {
      if (this.disposed || gen !== this.seqGen) return;
      this.clearFxProps();
    }, 2200);

    this.finishSequence(gen, 2250);
  }

  // === 10. Bom Lép ===
  private animDudBomb(gen: number): void {
    this.caption = '🎈 Bom Lép phồng to kịch tính rồi... xì hơi "pụt", bắn confetti!';
    const bomb = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 18, 16),
      new THREE.MeshStandardMaterial({
        color: 0x18181b,
        emissive: 0xdc2626,
        emissiveIntensity: 0.35,
        roughness: 0.35,
      }),
    );
    bomb.position.set(0, 0.65, 0);
    bomb.castShadow = true;
    this.fxGroup.add(bomb);

    let popped = false;
    this.addTween(1.85, (t) => {
      if (gen !== this.seqGen) return;
      if (t < 0.58) {
        const s = 0.6 + (t / 0.58) * 1.75;
        bomb.scale.setScalar(s);
        bomb.position.x = Math.sin(t * 95) * 0.06;
      } else {
        if (!popped) {
          popped = true;
          this.audio.playPut();
          this.spawnParticles('confetti', new THREE.Vector3(0, 0.9, 0), 34);
          this.spawnParticles('smoke', new THREE.Vector3(0, 0.8, 0), 10);
        }
        const dt = (t - 0.58) / 0.42;
        bomb.scale.setScalar(Math.max(0.05, 2.35 * (1 - dt)));
        bomb.position.x = Math.sin(dt * 42) * 0.6 * (1 - dt);
        bomb.position.y = 0.65 + Math.sin(dt * 24) * 0.35;
      }
    });

    setTimeout(() => {
      if (this.disposed || gen !== this.seqGen) return;
      this.clearFxProps();
    }, 1900);

    this.finishSequence(gen, 1950);
  }

  // === 11. Mèo Nổ (Zoom + Slow-Motion + Vết cháy + Bóng ma) ===
  private animExploding(actor: CatRig, gen: number): void {
    this.caption = `💥 MÈO NỔ! ${actor.name} nổ tung chậm rãi, rơi khỏi sàn và hóa bóng ma!`;
    this.focusCamera(new THREE.Vector3(0, 3.0, 4.9), new THREE.Vector3(0, 0.35, 0), 2550, gen);

    const startPos = this.getCatSeatWorldPos(actor);
    const outDir = startPos.clone().normalize();
    const crashPos = startPos.clone().addScaledVector(outDir, 3.1);

    // Zoom suspense then slow-motion explosion
    setTimeout(() => {
      if (this.disposed || gen !== this.seqGen) return;
      this.timeScale = 0.25;
      this.audio.playBoom();
      this.audio.playMeow(1.35);
      this.spawnParticles('fire', new THREE.Vector3(0, 0.45, 0), 26);
      this.spawnParticles('fire', startPos.clone().add(new THREE.Vector3(0, 0.4, 0)), 18);
      this.spawnParticles('smoke', startPos, 16);

      // Leave scorch mark
      if (!actor.scorchMesh) {
        const scorch = new THREE.Mesh(
          new THREE.CircleGeometry(0.95, 20),
          new THREE.MeshBasicMaterial({
            color: 0x09090b,
            transparent: true,
            opacity: 0.75,
          }),
        );
        scorch.rotation.x = -Math.PI / 2;
        scorch.position.set(startPos.x, -0.83, startPos.z);
        this.scene.add(scorch);
        actor.scorchMesh = scorch;
      }

      this.addTween(
        0.58,
        (t) => {
          if (gen !== this.seqGen) return;
          actor.root.position.lerpVectors(startPos, crashPos, t);
          actor.root.position.y = Math.sin(t * Math.PI) * 3.8;
          actor.root.rotation.x = t * Math.PI * 3.2;
          actor.root.rotation.z = t * Math.PI * 2.2;
        },
        () => {
          if (gen !== this.seqGen) return;
          actor.exploded = true;
          actor.root.visible = false;
          this.spawnGhostForCat(actor);
        },
      );
    }, 450);

    this.finishSequence(gen, 2700);
  }

  private spawnGhostForCat(cat: CatRig): void {
    if (cat.ghostGroup) return;
    const ghost = new THREE.Group();
    const ghostMat = new THREE.MeshStandardMaterial({
      color: cat.color,
      emissive: 0xe0f2fe,
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.42,
      roughness: 0.2,
    });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.52, 16, 12), ghostMat);
    body.scale.set(1, 1.25, 0.9);
    ghost.add(body);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), ghostMat);
    head.position.y = 0.65;
    ghost.add(head);

    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.32, 5), ghostMat);
      ear.position.set(side * 0.28, 1.0, 0);
      ghost.add(ear);
    });

    ghost.position.set(cat.basePos.x, 1.6, cat.basePos.z);
    this.scene.add(ghost);
    cat.ghostGroup = ghost;
  }

  // === 12. Gỡ Bom (Slow-motion kìm cắt dây + ném lại chồng rút) ===
  private animDefuse(actor: CatRig, gen: number): void {
    this.caption = `🛠️ ${actor.name} cầm kìm Gỡ Bom căng thẳng (slow-motion) rồi ném lại hố!`;
    const catSeat = this.getCatSeatWorldPos(actor);
    const frontPos = catSeat.clone().lerp(new THREE.Vector3(0, 0, 0), 0.3);
    const camSpot = catSeat.clone().add(
      actor.basePos.clone().normalize().multiplyScalar(-3.1).add(new THREE.Vector3(0.9, 1.6, 0)),
    );
    this.focusCamera(camSpot, frontPos.clone().setY(0.55), 2500, gen);

    const bomb = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 16, 14),
      new THREE.MeshStandardMaterial({
        color: 0x18181b,
        emissive: 0xef4444,
        emissiveIntensity: 0.55,
      }),
    );
    const wire = new THREE.Mesh(
      new THREE.TorusGeometry(0.14, 0.03, 6, 12, Math.PI),
      new THREE.MeshBasicMaterial({ color: 0xfde047 }),
    );
    wire.position.y = 0.36;
    bomb.add(wire);

    const pliers = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.45, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.7, roughness: 0.2 }),
    );
    pliers.position.set(frontPos.x + 0.25, 0.95, frontPos.z);
    bomb.position.set(0, 0.3, 0);
    this.fxGroup.add(bomb, pliers);

    // Phase 1: bomb hops from pit to actor
    this.addTween(0.45, (t) => {
      if (gen !== this.seqGen) return;
      bomb.position.lerpVectors(new THREE.Vector3(0, 0.3, 0), frontPos.clone().setY(0.55), t);
      bomb.position.y += Math.sin(t * Math.PI) * 1.1;
    });

    // Phase 2: Slow-motion wire snip
    setTimeout(() => {
      if (this.disposed || gen !== this.seqGen) return;
      this.timeScale = 0.28;
      this.audio.playTick();
      this.addTween(0.28, (t) => {
        if (gen !== this.seqGen) return;
        pliers.position.lerpVectors(
          frontPos.clone().setY(1.15),
          frontPos.clone().setY(0.85),
          t,
        );
      });
    }, 520);

    // Phase 3: Snip & throw safely back to center pit
    setTimeout(() => {
      if (this.disposed || gen !== this.seqGen) return;
      this.timeScale = 1;
      wire.visible = false;
      this.audio.playClang();
      setTimeout(() => this.audio.playSizzle(), 80);
      this.spawnParticles('spark', frontPos.clone().setY(0.85), 14);
      this.spawnParticles('star', catSeat.clone().setY(1.2), 10);

      this.addTween(
        0.55,
        (t) => {
          if (gen !== this.seqGen) return;
          bomb.position.lerpVectors(
            frontPos.clone().setY(0.65),
            new THREE.Vector3(0, 0.15, 0),
            t,
          );
          bomb.position.y += Math.sin(t * Math.PI) * 1.6;
          actor.bodyGroup.position.y = Math.sin(t * Math.PI) * 0.45;
        },
        () => {
          actor.bodyGroup.position.y = 0;
          this.clearFxProps();
        },
      );
    }, 1550);

    this.finishSequence(gen, 2300);
  }

  // === 13. Tấn Công ===
  private animAttack(actor: CatRig, gen: number): void {
    const victim = this.cats[this.getAliveOtherIndex(0)];
    victim.attackStacks = Math.min(3, victim.attackStacks + 1);
    const pushTarget = victim.attackStacks * 0.55;
    this.caption = `💥 ${actor.name} lao tới tát đẩy lùi ${victim.name} (×${victim.attackStacks} lượt)!`;

    const startActor = this.getCatSeatWorldPos(actor);
    const startVictimPush = victim.pushOffset;
    const hitPoint = this.getCatSeatWorldPos(victim);
    let slapped = false;

    this.addTween(1.35, (t) => {
      if (gen !== this.seqGen) return;
      if (t < 0.42) {
        const dt = easeInOutQuad(t / 0.42);
        actor.root.position.lerpVectors(startActor, startActor.clone().lerp(hitPoint, 0.72), dt);
        actor.rightPaw.rotation.x = THREE.MathUtils.lerp(0.65, -0.9, dt);
      } else {
        if (!slapped) {
          slapped = true;
          this.audio.playSlap();
          this.audio.playMeow(1.35);
          this.spawnParticles('star', hitPoint.clone().add(new THREE.Vector3(0, 0.8, 0)), 14);
        }
        const rt = (t - 0.42) / 0.58;
        actor.root.position.lerpVectors(
          startActor.clone().lerp(hitPoint, 0.72),
          startActor,
          easeOutCubic(rt),
        );
        actor.rightPaw.rotation.x = THREE.MathUtils.lerp(-0.9, 0.65, rt);
        victim.pushOffset = THREE.MathUtils.lerp(startVictimPush, pushTarget, easeOutBack(Math.min(1, rt * 1.4)));
        victim.root.position.copy(this.getCatSeatWorldPos(victim));
        victim.bodyGroup.rotation.x = -Math.sin(rt * Math.PI) * 0.45;
      }
    });

    setTimeout(() => {
      if (this.disposed || gen !== this.seqGen) return;
      actor.root.position.copy(startActor);
      victim.bodyGroup.rotation.x = 0;
    }, 1380);

    this.finishSequence(gen, 1420);
  }

  // === 14. Nope & Chuỗi Nope Đánh Lộn ===
  private animNope(actor: CatRig, gen: number): void {
    const blocker = this.cats[this.getAliveOtherIndex(0)];
    this.nopeBannerSeq += 1;
    this.nopeBanner = { count: this.nopeChain, key: this.nopeBannerSeq };
    this.audio.playNope(this.nopeChain);

    if (this.nopeChain === 1) {
      this.caption = `🚫 ${blocker.name} giơ chân chặn đứng: NOPE! (Bấm Nope liên tiếp để tạo chuỗi đánh lộn!)`;
      const pBlocker = this.getCatSeatWorldPos(blocker).add(new THREE.Vector3(0, 0.65, 0));
      const shield = new THREE.Mesh(
        new THREE.CylinderGeometry(0.7, 0.7, 0.1, 8),
        new THREE.MeshBasicMaterial({ color: 0xeab308, transparent: true, opacity: 0.75 }),
      );
      shield.position.copy(pBlocker.clone().lerp(this.getCatSeatWorldPos(actor), 0.25));
      shield.rotation.x = Math.PI / 2;
      shield.lookAt(this.getCatSeatWorldPos(actor));
      this.fxGroup.add(shield);
      this.spawnParticles('star', shield.position, 10);

      this.addTween(0.95, (t) => {
        if (gen !== this.seqGen) return;
        blocker.leftPaw.rotation.x = -Math.sin(t * Math.PI) * 1.35;
        shield.scale.setScalar(1 + t * 0.4);
        (shield.material as THREE.MeshBasicMaterial).opacity = 0.75 * (1 - t);
      });

      setTimeout(() => {
        if (this.disposed || gen !== this.seqGen) return;
        blocker.leftPaw.rotation.x = 0.65;
        this.clearFxProps();
      }, 980);
    } else {
      // Cartoon brawl cloud pile in center of table!
      this.caption = `🌪️ CHUỖI NOPE ×${this.nopeChain}! Đống mèo lao vào đánh lộn tơi bời!`;
      this.clearBrawl();
      const brawl = new THREE.Group();
      brawl.position.set(0, 0.9, 0);
      const cloudMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.9,
        transparent: true,
        opacity: 0.92,
      });
      for (let i = 0; i < 9; i++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.45 + (i % 3) * 0.15, 10, 8), cloudMat);
        const a = (i / 9) * Math.PI * 2;
        puff.position.set(Math.cos(a) * 0.65, (i % 2) * 0.35 - 0.1, Math.sin(a) * 0.65);
        brawl.add(puff);
      }
      // Cartoon protruding paws + swirling stars
      const brawlPaws: THREE.Mesh[] = [];
      for (let i = 0; i < 4; i++) {
        const paw = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.14, 0.38, 6, 8),
          new THREE.MeshStandardMaterial({ color: CAT_PROFILES[i].color }),
        );
        const a = (i / 4) * Math.PI * 2;
        paw.position.set(Math.cos(a) * 0.95, 0.25, Math.sin(a) * 0.95);
        paw.rotation.z = Math.PI / 2;
        paw.rotation.y = -a;
        brawl.add(paw);
        brawlPaws.push(paw);
      }
      this.scene.add(brawl);
      this.brawlGroup = brawl;

      const aliveCats = this.cats.filter((c) => !c.exploded);
      const savedPos = aliveCats.map((c) => this.getCatSeatWorldPos(c));

      this.addTween(1.6, (t) => {
        if (gen !== this.seqGen || this.brawlGroup !== brawl) return;
        const mix = Math.sin(t * Math.PI);
        brawl.rotation.y += 0.24;
        brawl.scale.setScalar(0.75 + mix * 0.55);
        brawlPaws.forEach((p, idx) => {
          p.position.y = 0.2 + Math.sin(t * 26 + idx * 1.5) * 0.45;
        });
        aliveCats.forEach((c, idx) => {
          c.root.position.lerpVectors(savedPos[idx], new THREE.Vector3(0, 0.2, 0), mix * 0.72);
        });
        if (Math.random() < 0.45) {
          this.spawnParticles('star', new THREE.Vector3(0, 1.35, 0), 2);
        }
      });

      setTimeout(() => {
        if (this.disposed || gen !== this.seqGen) return;
        aliveCats.forEach((c, idx) => c.root.position.copy(savedPos[idx]));
        this.clearBrawl();
      }, 1620);
    }

    setTimeout(() => {
      if (this.disposed || gen !== this.seqGen) return;
      this.nopeBanner = null;
      this.emitSnapshot();
    }, 1550);

    this.finishSequence(gen, 1550);
  }

  private startLoop(): void {
    const tick = (now: number) => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(tick);

      const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      const dt = rawDt * this.timeScale;
      this.idleTime += rawDt;

      // Update tweens
      for (let i = this.tweens.length - 1; i >= 0; i--) {
        const tw = this.tweens[i];
        tw.elapsed += dt;
        const progress = Math.min(1, tw.elapsed / tw.duration);
        tw.onUpdate(progress);
        if (progress >= 1) {
          this.tweens.splice(i, 1);
          tw.onDone?.();
        }
      }

      // Update particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.particleGroup.remove(p.mesh);
          p.mesh.geometry.dispose();
          if (Array.isArray(p.mesh.material)) p.mesh.material.forEach((m) => m.dispose());
          else p.mesh.material.dispose();
          this.particles.splice(i, 1);
          continue;
        }
        p.vel.y += p.gravity * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.rotation.x += p.spin.x * dt;
        p.mesh.rotation.y += p.spin.y * dt;
        const k = 1 - p.life / p.maxLife;
        const scale = THREE.MathUtils.lerp(p.startScale, p.endScale, k);
        p.mesh.scale.setScalar(Math.max(0.01, scale));
      }

      // Idle cat breathing, tail wag, and ghost cat orbit
      this.cats.forEach((cat, idx) => {
        if (!cat.exploded) {
          const isTurn = idx === this.activeCatIndex;
          const bobAmp = isTurn ? 0.055 : 0.025;
          cat.head.position.y = 0.62 + Math.sin(this.idleTime * 3.1 + idx) * bobAmp;
          cat.tail.rotation.z = Math.sin(this.idleTime * 4.2 + idx * 1.4) * 0.28;
        } else if (cat.ghostGroup) {
          const ga = this.idleTime * 0.9 + idx * 1.5;
          cat.ghostGroup.position.set(
            Math.sin(ga) * (SEAT_RADIUS + 0.4),
            1.65 + Math.sin(this.idleTime * 2.5 + idx) * 0.28,
            Math.cos(ga) * (SEAT_RADIUS + 0.4),
          );
          cat.ghostGroup.rotation.y = ga + Math.PI;
        }
      });

      // Oven core ember pulse
      const pitPulse = 1.4 + Math.sin(this.idleTime * 4.5) * 0.45;
      this.pitLight.intensity = 1.9 + Math.sin(this.idleTime * 4.5) * 0.6;
      (this.pitCore.material as THREE.MeshStandardMaterial).emissiveIntensity = pitPulse;

      // Camera orbit or focus tween override
      if (this.camOverride) {
        this.camera.position.copy(this.camOverride.pos);
        this.currentLook.copy(this.camOverride.look);
        this.camera.lookAt(this.currentLook);
      } else {
        this.cameraOrbitAngle += rawDt * 0.14;
        this.camera.position.set(
          Math.sin(this.cameraOrbitAngle) * this.camRadius,
          this.camHeight,
          Math.cos(this.cameraOrbitAngle) * this.camRadius,
        );
        this.currentLook.set(0, 0.35, 0);
        this.camera.lookAt(this.currentLook);
      }

      this.renderer.render(this.scene, this.camera);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.clearFuse();
    this.clearHourglass();
    this.clearBrawl();
    this.clearShowcase();
    this.clearFxProps();
    this.audio.dispose();

    for (const p of this.particles) {
      p.mesh.geometry.dispose();
      if (Array.isArray(p.mesh.material)) p.mesh.material.forEach((m) => m.dispose());
      else p.mesh.material.dispose();
    }
    this.particles.length = 0;

    for (const tex of this.cardTextures.values()) {
      tex.dispose();
    }
    this.cardTextures.clear();
    this.cardBackTex.dispose();
    this.feltTex.dispose();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });

    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.host) {
      this.host.removeChild(this.renderer.domElement);
    }
  }
}

export { STAGE_CARDS };
