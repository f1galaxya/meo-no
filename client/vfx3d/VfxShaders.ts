import * as T from 'three';
import { getVfxTextures } from './ProceduralVfxTextures.ts';

export const safeMath = /* glsl */ `
  float safePow(float x, float p) { return pow(max(.0001, x), p); }
  vec3 safeUnit(vec3 v) {
    vec3 n = v + vec3(1e-5);
    return n * inversesqrt(max(1e-10, dot(n,n)));
  }
`;

export const depthFade = /* glsl */ `
  uniform sampler2D tDepth;
  uniform vec2 uResolution;
  uniform float uHasDepth;
  float depthContact() {
    if (uHasDepth < .5) return 1.;
    float sceneDepth = texture2D(tDepth, gl_FragCoord.xy/max(vec2(1.),uResolution)).r;
    if (sceneDepth >= .99999) return 1.;
    // Linearize perspective depth with the overlay's .1/64 camera planes.
    float sceneZ = .1*64./max(.0001,64.-sceneDepth*63.9);
    float fragmentZ = .1*64./max(.0001,64.-gl_FragCoord.z*63.9);
    return smoothstep(-.04,.40,sceneZ-fragmentZ);
  }
`;

export const advection = /* glsl */ `
  uniform sampler2D uNoiseAtlas, uFlow;
  vec4 inkFlow(vec2 uv, float clock) {
    vec2 flow = texture2D(uFlow,uv*.74).rg*2.-1.;
    float ageA = fract(clock), ageB = fract(clock+.5);
    vec4 a = texture2D(uNoiseAtlas,uv+flow*ageA*.22);
    vec4 b = texture2D(uNoiseAtlas,uv+flow*ageB*.22);
    return mix(a,b,abs(2.*ageA-1.));
  }
`;

const smokeVertex = /* glsl */ `
  varying vec2 vUv;
  varying float vSeed;
  void main() {
    vUv = uv;
    vec4 p = vec4(position,1.);
    vSeed = .32;
    #ifdef USE_INSTANCING
      p = instanceMatrix * p;
      vSeed = fract(instanceMatrix[3].x*.619+instanceMatrix[3].z*.375);
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * p;
  }
`;

const smokeFragment = /* glsl */ `
  uniform sampler2D uPuff;
  uniform vec3 uWarm, uCool;
  uniform float uTime, uStrength, uCooling;
  varying vec2 vUv;
  varying float vSeed;
  ${advection}
  ${depthFade}
  void main() {
    vec4 puff = texture2D(uPuff,vUv);
    vec4 grain = inkFlow(vUv*1.82+vSeed, uTime*.45);
    float fade = smoothstep(.12,.64,puff.a + (grain.r-.49)*.39);
    float erosion = smoothstep(.23+uCooling*.27,.66+uCooling*.20, grain.g*.66+puff.g*.42);
    float contact = depthContact();
    float rim = (1.-smoothstep(.04,.35,abs(puff.a-.25))) * grain.a;
    vec3 hue = mix(uCool,uWarm,(puff.r*.68+grain.r*.36)*(1.-uCooling*.66));
    hue += uWarm*rim*(.40 + .27*(1.-contact));
    gl_FragColor = vec4(hue,clamp(fade*erosion*contact*uStrength*.62,0.,.7));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function smokeMaterial(warm: T.Color, cool: T.Color) {
  const { noise, flowmap, smokePuff } = getVfxTextures();
  const material = new T.ShaderMaterial({
    name: 'vfx:smoke',
    vertexShader: smokeVertex,
    fragmentShader: smokeFragment,
    uniforms: {
      uNoiseAtlas: { value: noise }, uFlow: { value: flowmap }, uPuff: { value: smokePuff },
      tDepth: { value: null }, uResolution: { value: new T.Vector2(1,1) }, uHasDepth: { value: 0 },
      uWarm: { value: warm }, uCool: { value: cool }, uTime: { value: 0 },
      uStrength: { value: 1 }, uCooling: { value: 0 },
    },
    // Additive chromatic smoke can cool without darkening the live HTML underneath.
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    side: T.DoubleSide, forceSinglePass: true,
  });
  material.userData.softVfxDepth = true;
  return material;
}
