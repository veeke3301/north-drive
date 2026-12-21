import * as T from 'three';

const clamp=(v)=>Math.max(0,Math.min(1,v));
const smooth=(v)=>{v=clamp(v);return v*v*(3-2*v);};
const mix=(a,b,t)=>a+(b-a)*t;
const wrap=(v,p)=>((v%p)+p)%p;
function hash(x,y){
 let a=Math.imul(x+787,0x927c1c89)^Math.imul(y+71,0x165667b1);
 a=Math.imul(a^(a>>>13),0x1b873593);
 return ((a^(a>>>16))>>>0)/4294967295;
}
function valueNoise(x,z,p){
 const u=x*p,v=z*p,a=Math.floor(u),b=Math.floor(v),fx=smooth(u-a),fz=smooth(v-b);
 const c=wrap(a,p),d=wrap(b,p),c1=wrap(a+1,p),d1=wrap(b+1,p);
 return mix(mix(hash(c,d),hash(c1,d),fx),mix(hash(c,d1),hash(c1,d1),fx),fz);
}

/** Irregular broad areas of thin water, broken up by aggregate and lanes. */
export function wetRoadMask(u,v){
 const damp=.59*valueNoise(u,v,6)+.28*valueNoise(u+.172,v+.108,15)+.13*valueNoise(u+.363,v-.287,29);
 const film=smooth((damp-.35)/.32),runoff=smooth((damp-.58)/.19);
 return .13+film*.53+runoff*.34;
}

/**
 * A wet rendering of the existing pavement mesh. If a probe is unavailable,
 * retain the cheaper damp tint instead of swapping in a fake reflection.
 */
export function makeWetAsphalt(dry,{wetness,environment,season,quality,mobile}){
 const amount=clamp(Number(wetness)||0);
 if(!amount||season!=='summer')return null;
 if(quality==='low'||!environment?.isTexture){
   const material=dry.clone();
   material.color.multiplyScalar(1-.21*amount);material.roughness=mix(dry.roughness,.70,amount);
   return {material,coat:null,dispose(){material.dispose();}};
 }
 const n=mobile?64:128,bytes=new Uint8Array(n*n*4);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const k=(y*n+x)*4;
   bytes[k]=Math.round(wetRoadMask((x+.5)/n,(y+.5)/n)*255);bytes[k+3]=255;
 }
 const coat=new T.DataTexture(bytes,n,n,T.RGBAFormat,T.UnsignedByteType);
 coat.wrapS=coat.wrapT=T.RepeatWrapping;
 // Current summer road UV is 20 repeats per 80 m streamed chunk. Exactly one
 // wet mask period per chunk makes it match across the local UV reset.
 coat.repeat.set(.22,.05);coat.minFilter=T.LinearMipmapLinearFilter;coat.magFilter=T.LinearFilter;
 coat.generateMipmaps=true;coat.needsUpdate=true;
 const material=new T.MeshPhysicalMaterial({
   color:dry.color.clone().multiplyScalar(1-.24*amount),map:dry.map,vertexColors:dry.vertexColors,
   side:dry.side,roughness:mix(dry.roughness,.68,amount),metalness:0,
   bumpMap:dry.bumpMap,bumpScale:dry.bumpScale*.83,fog:dry.fog,
   envMap:environment,envMapIntensity:mobile?.52:.68,
   clearcoat:amount*.83,clearcoatRoughness:.175,clearcoatMap:coat,
 });
 return {material,coat,dispose(){material.dispose();coat.dispose();}};
}
