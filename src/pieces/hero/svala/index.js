// Hero piece, per CONVENTIONS.md. Fallback motion plays the file's own clips; the motion piece can drive the same bones instead.
import * as THREE from 'three';
import {heroMaterial} from './materials.js';
export const WALK_SPEED=1.46,RUN_SPEED=4.72;   // metres a second at clip timeScale 1
export async function create(ctx,{file='hero.glb',animate=true}={}){
  const gltf=await ctx.assets.gltf(file),object=gltf.scene,slots={},bones={};
  object.traverse(o=>{if(o.isBone)bones[o.name]=o;if(o.isMesh){slots[o.name]=o;o.material=heroMaterial(o.name,o.material,ctx.env);o.castShadow=o.receiveShadow=o.name!=='Eyes';o.frustumCulled=false}});
  if(slots.Egg)slots.Egg.visible=false;
  const mixer=new THREE.AnimationMixer(object),act={};for(const c of gltf.animations)act[c.name]=mixer.clipAction(c);
  const w={idle:1,walk:0,run:0};let speed=0,extra=null;for(const k in w){act[k].play();act[k].setEffectiveWeight(w[k])}
  return {object,slots,bones,clips:gltf.animations,mixer,
    setMotion(m){speed=m.speed??0},
    play(name){if(extra){extra.fadeOut(.2);extra=null}if(slots.Egg)slots.Egg.visible=name==='hold_egg';if(act[name]&&!(name in w)){extra=act[name].reset().fadeIn(.25).play()}},
    setSlot(slot,id){const m=slots[slot];if(m)m.visible=id!=null},
    update(dt){if(!animate)return;const s=speed,r=THREE.MathUtils.clamp((s-WALK_SPEED)/(RUN_SPEED-WALK_SPEED),0,1),g=THREE.MathUtils.clamp(s/WALK_SPEED,0,1),k=1-Math.exp(-dt*9),e=extra?0.02:1;
      w.idle+=((1-g)*e-w.idle)*k;w.walk+=(g*(1-r)*e-w.walk)*k;w.run+=(g*r*e-w.run)*k;for(const n in w)act[n].setEffectiveWeight(w[n]);
      act.walk.timeScale=Math.max(.5,s/WALK_SPEED);act.run.timeScale=Math.max(.6,s/RUN_SPEED);mixer.update(dt)},
    dispose(){mixer.stopAllAction();object.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose()}})}}}
