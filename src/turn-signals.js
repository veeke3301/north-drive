import {Color,DoubleSide,MeshStandardMaterial,Vector2} from 'three';

export const SIGNAL_BITS=Object.freeze({off:0,left:1,right:2,hazard:3});
export const SIGNAL_KEYS=Object.freeze({BracketLeft:'left',BracketRight:'right',Backslash:'hazard'});
export function toggleTurnSignal(current,input){
 return Object.hasOwn(SIGNAL_BITS,input)&&input!==current?input:'off';
}
export function turnSignalMask(mode,seconds){
 return Number.isFinite(seconds)&&seconds>=0&&seconds%.80<.40&&Object.hasOwn(SIGNAL_BITS,mode)?SIGNAL_BITS[mode]:0;
}
const amberGlow=new Color(0xff8c24);
export function makeSignalLenses(base,batched=true){
 const create=name=>{
   const lens=base?.clone()??new MeshStandardMaterial({color:0x9ca5a5,metalness:.28,roughness:.27,side:DoubleSide});
   lens.name='nd-signal-'+name;lens.emissive.copy(amberGlow);lens.emissiveIntensity=0;return lens;
 };
 if(!batched)return {left:create('left'),right:create('right')};
 // Packed stock lenses are already in car-local coordinates. One draw call
 // can address both sides, preserving the existing exterior mesh budget.
 const lens=create('packed'),strength={value:new Vector2()};
 lens.customProgramCacheKey=()=> 'north-drive-turn-signals-1';
 lens.onBeforeCompile=shader=>{
   shader.uniforms.ndTurnStrength=strength;shader.uniforms.ndTurnColor={value:amberGlow};
   shader.vertexShader=shader.vertexShader
     .replace('#include <common>','#include <common>\nvarying float vNdTurnSide;')
     .replace('#include <begin_vertex>','#include <begin_vertex>\nvNdTurnSide=sign(position.x);');
   shader.fragmentShader=shader.fragmentShader
     .replace('#include <common>','#include <common>\nvarying float vNdTurnSide;\nuniform vec2 ndTurnStrength;\nuniform vec3 ndTurnColor;')
     .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance+=ndTurnColor*(vNdTurnSide<0. ? ndTurnStrength.x : ndTurnStrength.y);');
 };
 return {left:lens,right:lens,strength};
}
export function signalLens(pair,sign){return sign<0?pair.left:pair.right;}
export function readTurnSignals(pair){
 return pair.strength?pair.strength.value.toArray():[pair.left.emissiveIntensity,pair.right.emissiveIntensity];
}
export function applyTurnSignals(lenses,mask){
 if(!lenses)return;
 const left=mask&1?3.5:0,right=mask&2?3.5:0;
 for(const pair of lenses){
   if(pair.strength)pair.strength.value.set(left,right);
   else{pair.left.emissiveIntensity=left;pair.right.emissiveIntensity=right;}
 }
}
