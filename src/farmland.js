import {CHUNK,seeded} from './road.js';

const BLOCK=960;
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{const t=clamp(x);return t*t*(3-2*t);};

function site(block,road,biome){
 if(block===0)return null;
 const rng=seeded(Math.imul(block,62321)+42181);
 let selected=block===1?{s:1352,side:-1,score:1}:null;
 if(!selected)for(const d of [260,462,663])for(const side of [-1,1]){
   const s=block*BLOCK+d+(rng()-.5)*53;
   const samples=[s-74,s,s+74].map(p=>biome(p,side));
   const value=samples.reduce((n,b)=>n+b.fields-.86*b.villageStrength+b.meadow*.10,0)/3;
   const score=value+(side===(block%2===0?1:-1)?.16:0);
   if(value>.32&&(!selected||score>selected.score))selected={s,side,score};
 }
 if(!selected)return null;
 const {s,side}=selected,half=block===1?110:99+50*rng();
 const offset=11.2+rng()*3.7,width=39+rng()*20;
 const yaw=(.13+rng()*.49)*(rng()<.5?-1:1);
 return {s,side,half,offset,width,cos:Math.cos(yaw),sin:Math.sin(yaw),worldX:road(s).x,
   spacing:1.55+rng()*.84,kind:block===1?1:(rng()<.51?1:0),phase:rng()*6.28};
}
export function fieldForTile(index,road,biome){
 const start=index*CHUNK;
 const field=site(Math.floor(start/BLOCK),road,biome);
 if(!field||field.s+field.half+14<start||field.s-field.half-14>start+CHUNK)return null;
 return field;
}
export function cultivated(field,s,o){
 if(!field||o*field.side<=0)return 0;
 const d=s-field.s,v=o*field.side;
 const boundary=field.offset+
   Math.sin(d*.031+field.phase)*1.57+Math.cos(d*.057-field.phase)*.69;
 const far=boundary+field.width+.051*d+Math.sin(d*.079+field.phase)*2.65;
 const ends=field.half-Math.abs(d+(v-boundary)*.119);
 return smooth(ends/10.5)*smooth((v-boundary)/4.5)*(1-smooth((v-far+5.25)/8.1));
}
export function fieldCoordinates(field,s,o,h,visibility=1){
 const mask=cultivated(field,s,o)*visibility;
 if(!field)return [0,0,0,0];
 const x=h.x+Math.cos(h.heading)*o-field.worldX;
 const z=field.s-s-Math.sin(h.heading)*o;
 return [(field.cos*x+field.sin*z)/field.spacing,(-field.sin*x+field.cos*z)/field.spacing,mask,field.kind];
}
export function farmlandMaterial(base){
 const mat=base.clone();mat.name='summer:farmland';
 mat.customProgramCacheKey=()=> 'north-drive-furrows-1';
 mat.onBeforeCompile=shader=>{
   shader.vertexShader=shader.vertexShader
     .replace('#include <common>','#include <common>\nattribute vec4 ndField;\nvarying vec4 vNdField;')
     .replace('#include <begin_vertex>','#include <begin_vertex>\nvNdField=ndField;');
   shader.fragmentShader=shader.fragmentShader
     .replace('#include <common>','#include <common>\nvarying vec4 vNdField;')
     .replace('#include <color_fragment>',`#include <color_fragment>
       float footprint=min(1.0, fwidth(vNdField.x));
       if(vNdField.z>.002) {
         vec2 f=vNdField.xy;
         float strip=abs(fract(f.x)-.5);
         float crop=1.0-smoothstep(.19-footprint*.27,.26+footprint*.42,strip);
         crop=mix(crop,.47,smoothstep(.28,.92,footprint));
         float variation=sin(f.x*.55+f.y*.87)+.47*sin(f.y*1.72-f.x*.43);
         vec3 soil=mix(vec3(.155,.118,.074),vec3(.220,.164,.085),vNdField.w);
         vec3 leaves=mix(vec3(.140,.189,.078),vec3(.366,.302,.126),vNdField.w);
         vec3 fieldColor=mix(soil,leaves,crop)*(1.0+variation*(1.0-footprint)*.07);
         diffuseColor.rgb=mix(diffuseColor.rgb,fieldColor,vNdField.z*.92);
       }
     `);
 };
 return mat;
}
