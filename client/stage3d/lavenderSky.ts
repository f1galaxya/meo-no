import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export interface LavenderSky {
  group: THREE.Group;
  update(time: number, reducedMotion: boolean, lowQuality: boolean): void;
  setBackdropVisible(visible: boolean): void;
  dispose(): void;
}

/** An outdoor backdrop for the live table, with a clear central playing area. */
export function createLavenderSky(): LavenderSky {
  const group = new THREE.Group();
  group.name = 'lavender-cosmic-garden';
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const geo = <T extends THREE.BufferGeometry>(value: T): T => {
    geometries.add(value);
    return value;
  };
  const mat = <T extends THREE.Material>(value: T): T => {
    materials.add(value);
    return value;
  };
  let seed = 47219;
  const random = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const sky = new THREE.Mesh(geo(new THREE.SphereGeometry(95, 32, 20)), mat(new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {},
    vertexShader: 'varying vec3 vDirection; void main(){vDirection=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 vDirection;
      void main(){
        float h=normalize(vDirection).y;
        vec3 horizon=vec3(.016,.007,.039);
        vec3 zenith=vec3(.003,.002,.014);
        vec3 color=mix(horizon,zenith,smoothstep(-.1,.72,h));
        vec3 d=normalize(vDirection);
        vec2 starUv=vec2(atan(d.x,-d.z)*.5,d.y)*150.;
        vec2 cell=floor(starUv);
        float hash=fract(sin(dot(cell,vec2(127.1,311.7)))*43758.5453);
        float star=1.-smoothstep(.015,.13,length(fract(starUv)-.5));
        color+=vec3(.8,.77,1.)*star*step(.969,hash)*smoothstep(-.06,.07,h);
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })));
  sky.renderOrder = -100;
  sky.frustumCulled = false;
  group.add(sky);

  const meadowMat = mat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }));
  meadowMat.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec3 vMeadowWorld;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
      vMeadowWorld=(modelMatrix*vec4(transformed,1.)).xyz;`);
    shader.fragmentShader = `varying vec3 vMeadowWorld;
      float meadowHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float meadowNoise(vec2 p){
        vec2 i=floor(p);vec2 f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(meadowHash(i),meadowHash(i+vec2(1.,0.)),f.x),
                   mix(meadowHash(i+vec2(0.,1.)),meadowHash(i+vec2(1.,1.)),f.x),f.y);
      }
    ` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 p=vMeadowWorld.xz;
      float patches=meadowNoise(p*.43);
      float warp=meadowNoise(p*.09)*6.+meadowNoise(p*.23+vec2(8.,3.))*1.8;
      float rows=.5+.5*sin(p.x*1.9+p.y*.26+warp);
      float small=meadowNoise(p*5.8+vec2(12.,8.));
      float blooms=smoothstep(.25,.76,rows*.63+patches*.37);
      vec3 leaf=mix(vec3(.105,.065,.165),vec3(.135,.105,.195),patches);
      vec3 lavender=mix(vec3(.18,.065,.31),vec3(.43,.21,.59),patches*.6+small*.4);
      float rowMix=mix(.36,.44,blooms);
      vec3 meadow=mix(leaf,lavender,rowMix);
      meadow+=vec3(.11,.055,.14)*smoothstep(.72,.92,small)*blooms;
      float farMist=smoothstep(12.,65.,length(p));
      meadow=mix(meadow,vec3(.12,.065,.20),farMist*.34);
      diffuseColor.rgb*=mix(vec3(.075,.063,.095),meadow,smoothstep(4.3,5.6,length(p)));`);

  };
  meadowMat.customProgramCacheKey = () => 'lavender-meadow-v5';
  const ground = new THREE.Mesh(geo(new THREE.CircleGeometry(85, 64)), meadowMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -.18;
  ground.receiveShadow = true;
  group.add(ground);

  // A pair of instanced meshes creates many individual plants in two draw calls.
  const plantCount = 2600;
  const stemPieces: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(.012,.018,.55,4)];
  for (const side of [-1,1]) {
    const leaf=new THREE.SphereGeometry(.065,4,3);
    leaf.scale(.3,1.7,.25);
    leaf.rotateZ(side*.8);
    leaf.translate(side*.05,-.03,0);
    stemPieces.push(leaf);
  }
  const stemGeometry=geo(mergeGeometries(stemPieces));
  for (const piece of stemPieces) piece.dispose();
  const stems = new THREE.InstancedMesh(stemGeometry, mat(new THREE.MeshStandardMaterial({
    color: 0x42654d, roughness: .95,
  })), plantCount);
  const budVertices: number[] = [];
  for (let level=0;level<4;level+=1) {
    const radius=.065*(1-level*.16);
    for (let side=0;side<3;side+=1) {
      const angle=side*Math.PI*2/3+level*.7;
      const centerX=Math.cos(angle)*radius*.5;
      const centerY=(level-1.5)*.085;
      const centerZ=Math.sin(angle)*radius*.5;
      // Four triangular faces form a pointed calyx with a broad triangular base.
      const points: number[][] = [[centerX,centerY+radius,centerZ]];
      for (let corner=0;corner<3;corner+=1) {
        const a=angle+corner*Math.PI*2/3;
        points.push([centerX+Math.cos(a)*radius,centerY-radius*.5,centerZ+Math.sin(a)*radius]);
      }
      for (const face of [[0,2,1],[0,3,2],[0,1,3],[1,2,3]]) {
        for (const index of face) budVertices.push(...points[index]);
      }
    }
  }
  const flowerGeometry = geo(new THREE.BufferGeometry());
  flowerGeometry.setAttribute('position',new THREE.Float32BufferAttribute(budVertices,3));
  flowerGeometry.computeVertexNormals();
  const flowers = new THREE.InstancedMesh(flowerGeometry, mat(new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: .8,
  })), plantCount);
  stems.name = 'lavender-stems';
  flowers.name = 'lavender-spikes';
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  for (let i = 0; i < plantCount; i += 1) {
    const cluster = Math.floor(i / 10);
    const angle = cluster * 2.399963229728653;
    const distant = cluster % 5 === 0;
    const radius = distant ? 15 + (cluster % 47) * .75 : 5.3 + (cluster % 83) * .105;
    const size = .8 + random() * .8;
    const x = Math.cos(angle) * radius + (random()-.5)*.55;
    const z = Math.sin(angle) * radius + (random()-.5)*.55;
    dummy.position.set(x, .1 * size, z);
    dummy.rotation.set(0, angle, (random() - .5) * .28);
    dummy.scale.setScalar(size);
    dummy.updateMatrix();
    stems.setMatrixAt(i, dummy.matrix);
    dummy.position.y = .45 * size;
    dummy.updateMatrix();
    flowers.setMatrixAt(i, dummy.matrix);
    tint.setHSL(.71 + random() * .075, .44 + random() * .22, .44 + random() * .22);
    flowers.setColorAt(i, tint);
  }
  const windUniform = { value: 0 };
  for (const mesh of [stems, flowers]) {
    const material = mesh.material as THREE.MeshStandardMaterial;
    material.onBeforeCompile = (shader) => {
      shader.uniforms.gardenTime = windUniform;
      shader.vertexShader = 'uniform float gardenTime;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float phase=instanceMatrix[3].x*.37+instanceMatrix[3].z*.24;
        transformed.x+=sin(gardenTime*.7+phase)*.045*(position.y+.45);
        transformed.z+=cos(gardenTime*.51+phase)*.025*(position.y+.45);`);
    };
    material.customProgramCacheKey = () => 'lavender-wind-v1';
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
  }
  if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;

  const starPositions = new Float32Array(720 * 3);
  for (let i = 0; i < 720; i += 1) {
    const a = random() * Math.PI * 2;
    const y = .04 + random() * .92;
    const r = Math.sqrt(1 - y * y) * 88;
    starPositions.set([Math.cos(a)*r, y*88, Math.sin(a)*r], i*3);
  }
  const starsGeo = geo(new THREE.BufferGeometry());
  starsGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const softPoints = (material: THREE.PointsMaterial): THREE.PointsMaterial => {
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        float radius=length(gl_PointCoord-.5)*2.;
        if(radius>1.)discard;`);
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>', `diffuseColor.a*=1.-smoothstep(.05,1.,radius);
        #include <opaque_fragment>`);
    };
    material.customProgramCacheKey=()=>'garden-soft-points-v1';
    return material;
  };
  const stars = new THREE.Points(starsGeo, softPoints(mat(new THREE.PointsMaterial({
    color: 0xeee1ff, size: .12, transparent: true, opacity: .72, depthWrite: false, fog: false,
  }))));
  group.add(stars);

  const hole = new THREE.Group();
  hole.name = 'peaceful-cosmic-black-hole';
  hole.position.set(3.2, 4.6, -34);
  // These layers face the table, retaining a legible silhouette at the playing camera.
  const halo = new THREE.Mesh(geo(new THREE.PlaneGeometry(26, 19)), mat(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 vUv;void main(){float r=length((vUv-.5)*2.);float a=exp(-r*r*5.)*.28;gl_FragColor=vec4(.73,.49,.83,a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  })));
  halo.position.z = -.08;
  hole.add(halo);
  const diskMaterial = mat(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { clock: { value: 0 } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float clock; varying vec2 vUv;
      void main(){
        vec2 p=(vUv-.5)*vec2(24.,15.);
        float r=length(p);
        float core=1.-smoothstep(3.14,3.25,r);
        float stripeY=p.y+.025*p.x;
        float flare=smoothstep(2.,7.7,abs(p.x));
        float stripeWidth=.14+.22*flare;
        float stripeDistance=stripeY/stripeWidth;
        float belt=exp(-stripeDistance*stripeDistance)*(1.-smoothstep(7.5,11.4,abs(p.x)));
        float stripeGlow=exp(-stripeDistance*stripeDistance*.16)*(.17+.08*flare);
        stripeGlow*=1.-smoothstep(7.5,11.4,abs(p.x));
        float arcRadius=length(vec2(p.x,p.y*.96));
        float arcDistance=(arcRadius-3.36)/.11;
        float upperArc=exp(-arcDistance*arcDistance)*smoothstep(-.03,.25,p.y);
        float arcGlowDistance=(arcRadius-3.4)/.42;
        float upperGlow=exp(-arcGlowDistance*arcGlowDistance)*.18*smoothstep(0.,.6,p.y);
        float filament=.88+.12*sin(p.x*9.+sin(p.x*2.7-clock*.14));
        float luminous=belt*filament*1.9+stripeGlow+upperArc*1.65+upperGlow;
        vec3 gold=mix(vec3(1.,.59,.19),vec3(1.,.96,.81),clamp(belt+upperArc,0.,1.));
        vec3 color=gold*luminous;
        float alpha=max(core,clamp(luminous,0.,1.));
        color=mix(vec3(.001,.0005,.003),color,clamp(luminous,0.,1.));
        gl_FragColor=vec4(color,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const lensImage = new THREE.Mesh(geo(new THREE.PlaneGeometry(24,15)),diskMaterial);
  lensImage.name='continuous-lensed-accretion-disk';
  lensImage.rotation.z=-.1;
  lensImage.position.z=.1;
  hole.add(lensImage);
  group.add(hole);

  const moteCount = 100;
  const moteBase = new Float32Array(moteCount * 3);
  const motePositions = new Float32Array(moteCount * 3);
  for (let i=0;i<moteCount;i+=1) {
    const a=random()*Math.PI*2;
    const r=4+random()*17;
    moteBase.set([Math.cos(a)*r,.4+random()*3.5,Math.sin(a)*r],i*3);
  }
  motePositions.set(moteBase);
  const moteGeo = geo(new THREE.BufferGeometry());
  const moteAttribute = new THREE.BufferAttribute(motePositions,3);
  moteAttribute.setUsage(THREE.DynamicDrawUsage);
  moteGeo.setAttribute('position',moteAttribute);
  const motes = new THREE.Points(moteGeo,softPoints(mat(new THREE.PointsMaterial({
    color: 0xffdf9c, size: .055, transparent:true, opacity:.8, blending:THREE.AdditiveBlending, depthWrite:false,
  }))));
  group.add(motes);

  return {
    group,
    setBackdropVisible(visible) {
      sky.visible=visible;
      stars.visible=visible;
      hole.visible=visible;
    },
    update(time, reducedMotion, lowQuality) {
      const clock = reducedMotion ? 0 : time;
      windUniform.value = clock;
      diskMaterial.uniforms.clock.value = clock;
      const count = lowQuality ? 1500 : plantCount;
      stems.count = count;
      flowers.count = count;
      motes.visible = !lowQuality;
      for (let i=0;i<moteCount;i+=1) {
        const offset=i*3;
        motePositions[offset]=moteBase[offset]+Math.sin(clock*.21+i)*.3;
        motePositions[offset+1]=moteBase[offset+1]+Math.sin(clock*.4+i*1.7)*.2;
        motePositions[offset+2]=moteBase[offset+2]+Math.cos(clock*.17+i)*.3;
      }
      moteAttribute.needsUpdate=true;
    },
    dispose() {
      stems.dispose();
      flowers.dispose();
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      group.clear();
    },
  };
}
