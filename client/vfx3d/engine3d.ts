import * as T from 'three';
import type { FullScreenVfxEvent } from '../cardVfxSpecs.ts';

export interface EffectFrame {
  t: number;
  seconds: number;
  fade: number;
  aspect: number;
  punch: number;
}

export interface EffectStage {
  world: T.Group;
  primary: T.Color;
  secondary: T.Color;
}

export interface EffectAnimation {
  cue: number;
  update(frame: EffectFrame): void;
}

// The component keeps this canvas mounted through casts, impacts and idle periods.
let renderer: T.WebGLRenderer | undefined;
let stopActive: (() => void) | undefined;
const unavailable = new WeakSet<HTMLCanvasElement>();

function getRenderer(canvas: HTMLCanvasElement) {
  if (renderer?.domElement === canvas) return renderer;
  if (unavailable.has(canvas)) return undefined;
  if (renderer) {
    renderer.dispose();
    renderer.forceContextLoss();
    renderer = undefined;
  }
  try {
    renderer = new T.WebGLRenderer({
      canvas,
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      powerPreference: 'high-performance',
    });
    renderer.setClearColor(0x000000, 0);
    return renderer;
  } catch {
    // WebGL may be blocked by the browser. The React HUD remains usable.
    unavailable.add(canvas);
    return undefined;
  }
}

export function disposeScene(scene: T.Scene) {
  const geometries = new Set<T.BufferGeometry>();
  const materials = new Set<T.Material>();
  const textures = new Set<T.Texture>();
  scene.traverse(object => {
    if (object instanceof T.InstancedMesh) object.dispose();
    if (!(object instanceof T.Mesh || object instanceof T.Points || object instanceof T.Line)) return;
    geometries.add(object.geometry);
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      materials.add(material);
    }
  });
  for (const material of materials) {
    for (const value of Object.values(material)) {
      if (value instanceof T.Texture) textures.add(value);
    }
    if (material instanceof T.ShaderMaterial) {
      for (const uniform of Object.values(material.uniforms)) {
        if (uniform.value instanceof T.Texture) textures.add(uniform.value);
      }
    }
    material.dispose();
  }
  geometries.forEach(geometry => geometry.dispose());
  textures.forEach(texture => texture.dispose());
  scene.clear();
}

const screenVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy,.99,1.);
  }
`;

const screenFragment = /* glsl */ `
  varying vec2 vUv;
  uniform vec3 uColor;
  uniform float uTime, uEnergy, uFlash, uAspect;
  void main() {
    vec2 p = (2.*vUv-1.)*vec2(max(1.,uAspect*.82),1.);
    float r = length(p), a = atan(p.y,p.x);
    float lines = pow(.5+.5*sin(a*51.+sin(a*13.)*4.),20.);
    float streak = .55+.45*sin(r*19.-uTime*8.+sin(a*21.)*5.);
    float rim = smoothstep(.46,1.40,r)*(lines*streak*.71+.13);
    float aura = exp(-r*r*3.)*.23;
    float flash = uFlash*exp(-r*r*2.7);
    vec3 color = mix(uColor,vec3(1.,.87,.70),uFlash*1.6);
    gl_FragColor = vec4(color,(rim+aura)*uEnergy+flash);
    #include <colorspace_fragment>
  }
`;

const particleVertex = /* glsl */ `
  attribute vec4 aSeed;
  uniform vec3 uOrigin;
  uniform float uT, uCue, uDpr, uAspect, uMode;
  varying float vAlpha, vHeat, vAngle;
  void main() {
    float sequence = aSeed.x;
    float dt = uT-uCue;
    float delay = sequence*.095;
    float age = max(0., (dt-delay)/max(.23,1.-uCue-delay));
    vec3 dir = position;
    vec3 pos;
    if (uMode > .5 && uMode < 1.5) {
      float sink = clamp(uT/uCue,0.,1.);
      float radius = (1.-pow(sink,1.45))*(3.1+aSeed.y*7.) + .12;
      float rebound = pow(age,.68)*(2.5+aSeed.y*8.7);
      float angle = atan(dir.y,dir.x)+sink*(3.2+aSeed.z*3.);
      pos = vec3(cos(angle)*(radius+rebound)*max(.9,uAspect*.92),
        sin(angle)*(radius+rebound)*.77,
        dir.z*radius*.52 + age*(3.5+sequence*3.));
      vAlpha = (.24+.69*smoothstep(0.,.24,uT))*(1.-smoothstep(.62,1.,age));
    } else if (uMode > 1.5 && uMode < 2.5) {
      float angle = aSeed.z*6.283+uT*(.85+aSeed.x*.72);
      float radius = 1.2+5.3*aSeed.y+age*2.5;
      pos = vec3(cos(angle)*radius*max(.85,uAspect*.67),sin(angle)*radius*.60,
        dir.z*radius*.72+age*2.);
      vAlpha = (.15+.55*sin(sequence*2.+uT*2.))*(1.-smoothstep(.59,1.,uT));
    } else {
      float speed = 4.5+8.*aSeed.y;
      float approach = 1.-smoothstep(0.,uCue,uT);
      float spread = .25+age*speed;
      pos = dir*spread + dir*approach*(.55+aSeed.y*2.7);
      pos.x *= max(1.,uAspect*.74);
      pos.z = dir.z*spread*.48 + age*(3.+sequence*4.)-approach*2.;
      if (uMode > 2.5) pos.y += .42*pos.x*sin(sequence*21.);
      vAlpha = dt < delay ? .48*smoothstep(0.,uCue,uT) : (1.-smoothstep(.06,1.,age));
    }
    vec4 view = modelViewMatrix*vec4(pos+uOrigin,1.);
    float depth = -view.z;
    vAlpha *= smoothstep(.6,2.4,depth);
    vHeat = aSeed.w;
    vAngle = atan(dir.y,dir.x);
    gl_Position = projectionMatrix*view;
    gl_PointSize = clamp(uDpr*(4.+aSeed.z*9.)*7.0/max(1.,depth),1.,28.*uDpr);
  }
`;

const particleFragment = /* glsl */ `
  uniform vec3 uPrimary,uSecondary;
  uniform float uFade;
  varying float vAlpha,vHeat,vAngle;
  void main() {
    vec2 p = gl_PointCoord*2.-1.;
    vec2 d = vec2(cos(vAngle),sin(vAngle));
    vec2 q = vec2(dot(p,d),dot(p,vec2(-d.y,d.x)));
    float core = exp(-dot(q*q,vec2(5.,42.)));
    float halo = exp(-dot(p,p)*5.);
    float shape = (core*.89+halo*.30)*(1.-smoothstep(.69,1.,length(p)));
    vec3 color = mix(uPrimary,uSecondary,vHeat)+vec3(1.,.85,.68)*core*.54;
    gl_FragColor = vec4(color,shape*vAlpha*uFade);
    #include <colorspace_fragment>
  }
`;

export function seededRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function addParticles(
  stage: EffectStage, event: FullScreenVfxEvent,
  style: 'burst' | 'implosion' | 'orbit' | 'slash', cue: number,
  origin = new T.Vector3(),
) {
  const count = [168, 256, 380][event.tier - 1];
  const dir = new Float32Array(count * 3);
  const seed = new Float32Array(count * 4);
  const random = seededRandom(event.id + 913);
  for (let i = 0; i < count; i++) {
    const a = random() * Math.PI * 2;
    const z = random() * 2 - 1;
    const r = Math.sqrt(1 - z * z);
    dir.set([r * Math.cos(a), r * Math.sin(a), z], 3 * i);
    seed.set([random(), random(), random(), random()], 4 * i);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(dir, 3));
  geometry.setAttribute('aSeed', new T.BufferAttribute(seed, 4));
  const uniforms = {
    uPrimary: { value: stage.primary },
    uSecondary: { value: stage.secondary },
    uOrigin: { value: origin },
    uT: { value: 0 },
    uFade: { value: 0 },
    uCue: { value: cue },
    uDpr: { value: 1 },
    uAspect: { value: 1 },
    uMode: { value: { burst: 0, implosion: 1, orbit: 2, slash: 3 }[style] },
  };
  const material = new T.ShaderMaterial({
    uniforms, vertexShader: particleVertex, fragmentShader: particleFragment,
    transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const points = new T.Points(geometry, material);
  points.frustumCulled = false;
  stage.world.add(points);
  return (frame: EffectFrame) => {
    uniforms.uT.value = frame.t;
    uniforms.uFade.value = frame.fade;
    uniforms.uAspect.value = frame.aspect;
    uniforms.uDpr.value = Math.min(window.devicePixelRatio || 1, 2);
  };
}

export function playEffect(
  canvas: HTMLCanvasElement,
  event: FullScreenVfxEvent,
  build: (stage: EffectStage) => EffectAnimation,
) {
  stopActive?.();
  const reusable = getRenderer(canvas);
  if (!reusable || reusable.getContext().isContextLost()) return () => {};
  const gl: T.WebGLRenderer = reusable;
  const scene = new T.Scene();
  const world = new T.Group();
  const primary = new T.Color(event.primaryHex);
  const secondary = new T.Color(event.secondaryHex);
  const camera = new T.PerspectiveCamera(44, 1, .1, 64);
  const fill = new T.HemisphereLight(0xfff3d9, 0x55406a, 2.45);
  const key = new T.DirectionalLight(0xffe5ca, 2.55);
  const rim = new T.DirectionalLight(secondary, 2.8);
  key.position.set(-3, 5, 7);
  rim.position.set(5, 1, -4);
  scene.add(world, fill, key, rim);

  const atmosphere = new T.ShaderMaterial({
    vertexShader: screenVertex,
    fragmentShader: screenFragment,
    uniforms: {
      uColor: { value: primary },
      uTime: { value: 0 },
      uEnergy: { value: 0 },
      uFlash: { value: 0 },
      uAspect: { value: 1 },
    },
    transparent: true, depthTest: false, depthWrite: false,
    blending: T.AdditiveBlending, toneMapped: false,
  });
  const screen = new T.Mesh(new T.PlaneGeometry(2, 2), atmosphere);
  screen.frustumCulled = false;
  screen.renderOrder = -10;
  scene.add(screen);
  // Composite a single soft impact flash over the 3D scene without tinting idle pixels.
  const flashMaterial = atmosphere.clone();
  flashMaterial.uniforms.uColor.value = secondary;
  const flash = new T.Mesh(screen.geometry, flashMaterial);
  flash.frustumCulled = false;
  flash.renderOrder = 100;
  scene.add(flash);

  let animation: EffectAnimation;
  try {
    animation = build({ world, primary, secondary });
  } catch (error) {
    disposeScene(scene);
    throw error;
  }

  let request = 0;
  let stopped = false;
  let width = 0, height = 0, ratio = 0;
  function resize() {
    const w = Math.max(1, canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, canvas.clientHeight || window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w === width && h === height && ratio === dpr) return;
    width = w;
    height = h;
    ratio = dpr;
    gl.setDrawingBufferSize(width, height, ratio);
    camera.aspect = width / height;
    world.scale.setScalar(Math.min(1, camera.aspect / .96));
  }

  function stop() {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(request);
    canvas.removeEventListener('webglcontextlost', onContextLost);
    disposeScene(scene);
    gl.renderLists.dispose();
    if (!gl.getContext().isContextLost()) gl.clear();
    if (stopActive === stop) stopActive = undefined;
  }

  function onContextLost(event: Event) {
    event.preventDefault();
    stop();
  }

  const duration = Math.max(450, event.durationMs);
  const hold = event.hitStopFlash ? Math.min(56 / duration, .09) : 0;
  const shake = event.shakeMode === 'hard' ? .29 : event.shakeMode === 'normal' ? .13 : 0;
  let start: number | undefined;

  function draw(now: number) {
    if (stopped) return;
    start ??= now;
    const elapsed = now - start;
    if (elapsed >= duration || gl.getContext().isContextLost()) {
      stop();
      return;
    }
    resize();
    const raw = elapsed / duration;
    const unstopped = raw * (1 + hold);
    const t = unstopped - T.MathUtils.clamp(unstopped - animation.cue, 0, hold);
    const msSinceHit = elapsed - (animation.cue * duration) / (1 + hold);
    const punch = msSinceHit < 0 ? 0 : Math.exp(-msSinceHit / 168);
    const fade = 1 - T.MathUtils.smoothstep(t, .73, 1);
    camera.position.set(
      .47 * Math.sin((t - .25) * 2.1) + Math.sin(elapsed * .117) * shake * punch,
      .15 + .21 * Math.cos(t * 3) + Math.cos(elapsed * .147) * shake * punch,
      10.75 - .63 * Math.sin(t * Math.PI) - punch * (event.hitStopFlash ? .78 : .28),
    );
    camera.fov = 42 + 5 * Math.sin(t * Math.PI) + 4.8 * punch;
    camera.updateProjectionMatrix();
    camera.lookAt(0, .08, 0);
    camera.rotateZ(Math.sin(elapsed * .093) * shake * .056 * punch);
    const frame = { t, seconds: elapsed / 1000, aspect: camera.aspect, fade, punch };
    animation.update(frame);

    atmosphere.uniforms.uTime.value = frame.seconds;
    atmosphere.uniforms.uAspect.value = camera.aspect;
    atmosphere.uniforms.uEnergy.value = (.15 + event.tier * .052 + punch * .26) * fade;
    flashMaterial.uniforms.uAspect.value = camera.aspect;
    flashMaterial.uniforms.uFlash.value = event.hitStopFlash && msSinceHit >= 0
      ? .27 * Math.max(0, 1 - msSinceHit / 106)
      : 0;
    flash.visible = flashMaterial.uniforms.uFlash.value > 0;
    gl.render(scene, camera);
    request = requestAnimationFrame(draw);
  }

  stopActive = stop;
  canvas.addEventListener('webglcontextlost', onContextLost);
  request = requestAnimationFrame(draw);
  return stop;
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    stopActive?.();
    // Keep the existing canvas context restorable through a hot reload.
    renderer?.dispose();
    renderer = undefined;
  });
}
