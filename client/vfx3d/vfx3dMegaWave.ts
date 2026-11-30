import * as T from 'three';
import type { FullScreenVfxEvent } from '../cardVfxSpecs.ts';
import { addParticles, type EffectAnimation, type EffectStage } from './engine3d.ts';
import { animateMaterial, effectMaterial } from './shaders.ts';
import { createEnergyDomeGeometry, createPolarRingGeometry, cloudColumn, sculptProfile } from './VfxGeometry.ts';
import { chiseledMesh, heroSurface, layer, rollingSmoke, sparksAndFragments, sweptRibbon } from './VfxSculpt.ts';

const { smoothstep } = T.MathUtils;

export function megaWave(stage: EffectStage, event: FullScreenVfxEvent): EffectAnimation {
  const cue = .39;
  const iron = chiseledMesh(stage, sculptProfile([
    [0,-1.13],[.53,-1.06],[.80,-.76],[.86,-.54],[.97,-.43],[.97,-.29],
    [.86,-.22],[.84,.38],[.69,.68],[.45,.79],[.40,.92],[.54,.97],[.53,1.08],[0,1.09],
  ], 14), new T.Color(0x482832));
  iron.userData.frameAsHero = true;
  const fuse = sweptRibbon(stage, [[0,.95,.20],[.28,1.30,.26],[.53,1.58,.36],[.61,1.85,.49]], .13, 1.15);
  const dawn = heroSurface(stage, createEnergyDomeGeometry(1,48,20), 'billow',
    new T.Color(0xc82713), new T.Color(0xffc24c));
  dawn.material.side = T.DoubleSide;
  const ring = heroSurface(stage, createPolarRingGeometry(.66,1.0,72,8,.17), 'seam');
  const stem = heroSurface(stage, cloudColumn(false), 'billow', new T.Color(0xa93422), new T.Color(0xffc169));
  stem.material.side = T.DoubleSide;
  const blastCrests = [-1,1].map(side => sweptRibbon(stage,
    [[side*.27,-1.43,.67],[side*1.41,-.94,1.32],[side*3.48,-.02,2.13],[side*6.36,-.63,2.75]], .67, side*3.1));
  const seams = [-1,1].map(side => sweptRibbon(stage,
    [[side*.15,-1.48,-.38],[side*1.25,-1.38,0],[side*2.75,-1.23,.69],[side*4.9,-1.08,2.25]], .31, 2.6));
  const shrapnel = sparksAndFragments(stage, event.id + 707, 56, [0,-.94,1], [10.9,5.5,11.0], true);
  const haze = rollingSmoke(stage, event.id + 502, 13, new T.Color(0xdc6826), new T.Color(0x6a3639));
  const sparks = addParticles(stage, event, 'burst', cue, new T.Vector3(0,-.79,.78));
  const fulcrum = new T.Mesh(new T.SphereGeometry(.58,32,20), effectMaterial('plasma', stage.primary, stage.secondary));
  fulcrum.userData.vfxPriority = 35;
  fulcrum.userData.frameAsHero = true;
  stage.world.add(fulcrum);
  return { cue, update(f) {
    const fall = smoothstep(f.t,.04,cue);
    const age = smoothstep(f.t,cue,.94);
    const blast = smoothstep(f.t,cue,.61);
    iron.visible = age < .66;
    iron.position.set(.38*(1-fall),1.9-fall*2.14,-1.5+fall*1.88);
    iron.rotation.set(.44*(1-fall),-.61+f.t*1.92,-.42*(1-fall));
    iron.scale.setScalar((.54+fall*.66)*(1-age)*f.fade);
    iron.material.emissiveIntensity = .21 + .9*f.telegraph;
    fuse.position.copy(iron.position);
    fuse.rotation.copy(iron.rotation);
    fuse.scale.copy(iron.scale);
    layer(fuse,f,.9*(1-age),.35+.95*fall);
    fulcrum.position.set(0,-.83+blast*1.11, .58+blast*.78);
    fulcrum.scale.setScalar(.70+blast*1.72);
    animateMaterial(fulcrum.material,f.seconds,.91*(f.impact+blast*(1-age)) * f.fade);
    fulcrum.visible = f.impact+blast*(1-age)>.01;
    dawn.position.set(0,-1.51,.52);
    dawn.scale.set(.24+blast*6.9,.19+blast*2.26,.24+blast*4.2);
    layer(dawn,f,blast*(1-age)*.69);
    ring.position.set(0,-1.52,.55);
    ring.scale.setScalar(.64+blast*8.1+age*1.42);
    layer(ring,f,blast*(1-age)*1.65);
    stem.position.set(.09,-.58+age*1.38,.62);
    stem.rotation.y = f.seconds*.62;
    stem.scale.set(.50+age*1.04,.64+age*1.47,.62+age*.43);
    layer(stem,f,blast*(1-age)*.67);
    blastCrests.forEach((crest,i) => {
      crest.scale.set(.72+blast*.59,.63+age*.41,.84+age*.23);
      crest.rotation.z = (2*i-1)*age*.16;
      layer(crest,f,blast*(1-age)*1.32,blast*1.33);
    });
    seams.forEach(seam => layer(seam,f,blast*(1-age)*1.27,blast*1.31));
    shrapnel(f,age,1);
    haze(f,age,blast*(1-age)*.89,0,-1.21,.66,4.73);
    sparks(f);
  } };
}
