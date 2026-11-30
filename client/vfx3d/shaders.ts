import * as T from 'three';
import { getVfxTextures } from './ProceduralVfxTextures.ts';
import { advection, depthFade, safeMath } from './VfxShaders.ts';

export const valueNoise = /* glsl */ `
  float hash3(vec3 p) {
    p = fract(p * .3183099 + vec3(.13, .27, .59)) * 17.;
    return fract(p.x*p.y*p.z*(p.x+p.y+p.z));
  }
  float noise3(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f*f*(3.-2.*f);
    return mix(
      mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),
          mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),
      mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),
          mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z);
  }
  float flow(vec3 p) {
    return noise3(p)*.6 + noise3(p*2.07+8.1)*.29 + noise3(p*4.13-3.)*.11;
  }
`;

const surfaceVertex = (turbulent: boolean) => `
  ${turbulent ? valueNoise : ''}
  ${safeMath}
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vLocal, vNormal, vView;
  void main() {
    vUv = uv;
    vLocal = position;
    vec3 shape = position;
    ${turbulent ? 'shape *= .94 + flow(safeUnit(position)*8. + vec3(0.,uTime*.72,0.))*.17;' : ''}
    vec4 view = modelViewMatrix * vec4(shape,1.);
    vView = -view.xyz;
    vNormal = safeUnit(normalMatrix * normal);
    gl_Position = projectionMatrix * view;
  }
`;

const fragmentPrelude = `
  uniform vec3 uPrimary, uSecondary;
  uniform float uTime, uOpacity, uProgress;
  varying vec2 vUv;
  varying vec3 vLocal, vNormal, vView;
  float rim(float exponent) {
    float ndv = abs(dot(safeUnit(vNormal + vec3(1e-5)), safeUnit(vView + vec3(1e-5))));
    return safePow(1. - min(1., ndv), exponent);
  }
  vec3 heat(float t) {
    vec3 mid = mix(uPrimary * .20, uPrimary, smoothstep(.02,.64,t));
    mid = mix(mid, uSecondary, smoothstep(.39,1.05,t)*.84);
    vec3 hdrCore = vec3(1., .92, .78) * smoothstep(.68, 1.25, t) * .95;
    return mid + hdrCore;
  }
`;

const fragments = {
  plasma: `
    vec3 p = safeUnit(vLocal);
    vec3 warp = vec3(noise3(p*3.3+uTime),noise3(p*3.1-uTime),noise3(p*3.7));
    float n = flow(p*5.5+warp*2.9+vec3(0.,-uTime*1.7,uTime*.6));
    n = mix(n,inkFlow(vUv*vec2(4.,2.)+vec2(-uTime*.14,uTime*.21),uTime*.72).r,.41);
    float fissure = safePow(1.-abs(n*2.-1.),8.);
    float bright = n*.90+fissure*.40+rim(2.2)*.53;
    gl_FragColor = vec4(heat(bright),uOpacity*(.66+bright*.26));
  `,
  corona: `
    vec3 p = safeUnit(vLocal);
    float churn = flow(p*9.5+vec3(uTime*.58,-uTime*1.1,uTime*.77));
    float flame = safePow(churn,2.4);
    float edge = rim(2.6);
    float prominence = smoothstep(.25,.71,churn);
    gl_FragColor = vec4(heat(.24+prominence*.79+edge*.21),uOpacity*edge*(.14+flame*1.66));
  `,
  slash: `
    float tip = smoothstep(0.,.21,vUv.x)*(1.-smoothstep(.89,1.,vUv.x));
    float reveal = 1.-smoothstep(uProgress-.19,uProgress+.025,vUv.x);
    float across = abs(2.*vUv.y-1.);
    float core = exp(-across*across*22.);
    vec4 brush = inkFlow(vUv*vec2(2.2,.79)-vec2(uTime*.82,0.),uTime*.95);
    float wisps = brush.g*.45+brush.b*.55;
    float striations = safePow(.5+.5*sin(32.*vUv.y+wisps*5.-6.*uTime),3.);
    float edge = (1.-smoothstep(.33,1.,across))*(wisps*.78+striations*.24);
    gl_FragColor = vec4(heat(.36+core*.84),uOpacity*tip*reveal*(core*.85+edge*.53));
  `,
  shockwave: `
    float tube = .55+.45*cos(vUv.y*6.283);
    float knots = noise3(vec3(vUv.x*64.,vUv.y*2.,uTime*2.));
    gl_FragColor = vec4(heat(tube*.7+knots*.42),uOpacity*(.21+tube*.52)*(.5+knots*.5));
  `,
  mysticRune: `
    float signal = .62+.38*sin(uTime*4.-length(vLocal.xy)*9.);
    float grit = noise3(vLocal*13.+uTime*.6);
    gl_FragColor = vec4(heat(signal*.68+grit*.35),uOpacity*(.50+signal*.50));
  `,
  blackHole: `
    // Bend rays through a radial lens before sampling a procedural star field.
    vec2 p = 2.*vUv-1.;
    float r = length(p);
    vec2 warped = p*(1.-.078/max(dot(p,p),.018));
    float a = atan(warped.y,warped.x)+sign(warped.x)*.13/max(r,.17);
    float filament = safePow(.5+.5*sin(a*17.+1./max(r,.14)*3.-uTime*2.),9.);
    float photonRing = exp(-safePow(abs(r-.315)*32.,2.));
    float halo = exp(-safePow(abs(r-.32)*9.,2.));
    vec2 star = warped*47.;
    float spark = smoothstep(.9,.99,hash3(vec3(floor(star),0.)))*
      (1.-smoothstep(.01,.19,length(fract(star)-.5)));
    float light = photonRing*.88+halo*.27+filament*halo*.29+spark*halo*.7;
    gl_FragColor = vec4(heat(light),uOpacity*light);
  `,
  accretion: `
    float band = vUv.y;
    float angle = vUv.x*6.283185;
    vec3 p = vec3(cos(angle),sin(angle),band);
    float matter = flow(p*6.5+vec3(0.,0.,band*9.-uTime*1.8));
    float vein = safePow(.5+.5*sin(band*48.+matter*8.-uTime*3.),3.);
    float edge = safePow(1.-band,1.8)*smoothstep(0.,.13,band);
    gl_FragColor = vec4(heat(.16+matter*.58+vein*.46),uOpacity*edge*(.33+vein*.65));
  `,
  shield: `
    float fresnel = rim(2.35);
    float spec = safePow(max(0.0001, abs(dot(safeUnit(vNormal + vec3(1e-5)), safeUnit(vec3(-.42, .80, 1.))))), 14.);
    float caustic = safePow(max(0.0001, 1.-abs(flow(vLocal*7.+vec3(0.,uTime*1.4,0.))*2.-1.)),8.);
    float contour = .35+.65*abs(dot(safeUnit(vNormal + vec3(1e-5)),safeUnit(vec3(-.55,.75,1.))));
    vec3 jade = mix(uPrimary*.20,heat(.30+fresnel*1.05+caustic*.75),.38+fresnel*.62) + vec3(1.,.96,.88)*spec*.55;
    gl_FragColor = vec4(jade*(.45+contour*.55),uOpacity*(.78+fresnel*.22));
  `,
  lightning: `
    float flicker = noise3(vLocal*4.2+floor(uTime*24.)*.56);
    float current = safePow(max(0.0001, .5+.5*sin(vUv.x*43.-uTime*26.)),3.);
    gl_FragColor = vec4(heat(.68+rim(3.)*.28+current*.52),uOpacity*(.42+flicker*.35+current*.25));
  `,
  seam: `
    vec4 paint = inkFlow(vec2(vUv.x*5.-uTime*.28,vUv.y*1.8-uTime*.41),uTime*.52);
    float contact = depthContact();
    float narrow = exp(-abs(vUv.y-.25-paint.r*.14)*9.);
    float rimLight = (1.-contact)*.73;
    float spread = (1.-smoothstep(.08,1.,vUv.y))*(.22+.78*paint.b);
    gl_FragColor = vec4(heat(.28+narrow*.84+rimLight),uOpacity*contact*(spread+narrow*.68));
  `,
  billow: `
    vec3 p = safeUnit(vLocal);
    vec4 paint = inkFlow(vec2(vUv.x*5.+.25*p.y,vUv.y*2.-uTime*.32),uTime*.62);
    float folds = flow(p*5.8+vec3(0.,uTime*.42,0.));
    float hot = smoothstep(.37,.81,paint.r*.58+folds*.68);
    float edge = rim(2.0);
    float contact = depthContact();
    vec3 smoke = heat(.05+hot*.95+edge*.38);
    gl_FragColor = vec4(smoke,uOpacity*contact*(.32+hot*.42+edge*.36));
  `,
  glow: `
    float r = length(vUv*2.-1.);
    float light = exp(-r*r*5.2)*(1.-smoothstep(.57,1.,r));
    gl_FragColor = vec4(heat(.26+light*.54),uOpacity*light);
  `,
  ash: `
    float n = inkFlow(vUv * vec2(1.75,2.1) + vLocal.z*.13, uTime*.36).r;
    float edge = vUv.y*.72+n*.28;
    if (edge < uProgress) discard;
    float ember = 1.-smoothstep(0.,.14,edge-uProgress);
    float bevel = smoothstep(.435,.498,max(abs(vUv.x-.5),abs(vUv.y-.5)));
    float glint = safePow(max(0.0001, .5+.5*sin((vUv.x+vUv.y)*14.-uTime*3.5)),6.);
    vec2 p = abs(vUv-.5);
    float diamond = 1.-smoothstep(.007,.026,abs(p.x+p.y*.69-.235));
    float frame = 1.-smoothstep(.005,.018,abs(max(p.x*1.12,p.y*.82)-.355));
    float circles = 1.-smoothstep(.008,.018,abs(length((vUv-.5)*vec2(1.,1.34))-.176));
    float rune = max(max(diamond, circles), frame*.7);
    vec3 ink = mix(uPrimary*.22,uSecondary*1.28,.62*rune+bevel*(.55+.55*glint));
    gl_FragColor = vec4(mix(ink,vec3(1.1,.44,.06)+uSecondary*1.05,ember),uOpacity);
  `,
} as const;

export type EffectShader = keyof typeof fragments;

export function effectMaterial(kind: EffectShader, primary: T.Color, secondary: T.Color) {
  const solid = kind === 'ash' || kind === 'shield';
  const soft = kind === 'billow' || kind === 'seam';
  const { noise, flowmap } = getVfxTextures();
  const material = new T.ShaderMaterial({
    name: 'vfx:' + kind,
    vertexShader: surfaceVertex(kind === 'plasma' || kind === 'corona'),
    fragmentShader: `
      ${safeMath}
      ${fragmentPrelude}
      ${valueNoise}
      ${advection}
      ${soft ? depthFade : ''}
      void main() {
        ${fragments[kind]}
        gl_FragColor.a = clamp(gl_FragColor.a,0.,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    uniforms: {
      uPrimary: { value: primary },
      uSecondary: { value: secondary },
      uTime: { value: 0 },
      uOpacity: { value: 1 },
      uProgress: { value: kind === 'ash' ? -0.2 : 1.2 },
      uNoiseAtlas: { value: noise }, uFlow: { value: flowmap },
      ...(soft ? { tDepth: { value: null }, uResolution: { value: new T.Vector2(1,1) }, uHasDepth: { value: 0 } } : {}),
    },
    side: kind === 'shield' || kind === 'plasma' || kind === 'corona' ? T.FrontSide : T.DoubleSide,
    transparent: true,
    forceSinglePass: true,
    depthWrite: solid,
    blending: solid ? T.NormalBlending : T.AdditiveBlending,
    toneMapped: true,
  });
  material.userData.softVfxDepth = soft;
  return material;
}

export function animateMaterial(material: T.ShaderMaterial, time: number, opacity: number, progress?: number) {
  material.uniforms.uTime.value = time;
  material.uniforms.uOpacity.value = opacity;
  if (progress !== undefined) material.uniforms.uProgress.value = progress;
}
