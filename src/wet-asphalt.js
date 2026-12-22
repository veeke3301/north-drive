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

const FILM_HALF_WIDTH=4.8;
export function wetRoadUV(offset,tile,fraction){
 // Two tiles share a 160 m atlas. Geometry keeps absolute route phase
 // without passing large world coordinates into the mobile shader.
 return [.5+offset/(FILM_HALF_WIDTH*2),(wrap(tile,2)+fraction)*.5];
}

export function wetRoadFilm(u,v){
 const lateral=Math.abs((u-.5)*FILM_HALF_WIDTH*2);
 const fine=valueNoise(u+.219,v+.112,37),base=wetRoadMask(u,v),pockets=valueNoise(u-.13,v+.14,17);
 // Irregular shallow patches break up the reflection. The wheel path is a
 // soft probability bias that varies along the road, not a painted stripe.
 const rut=Math.max(Math.exp(-((lateral-1.11)**2)/.115),Math.exp(-((lateral-2.57)**2)/.126));
 const trough=smooth((lateral-2.79)/.88);
 const damp=.47*base+.42*pockets+.11*fine;
 const pools=smooth((damp-.34)/.37),trackBias=rut*(.14+.24*fine);
 const film=clamp(.14+.75*pools*(1-trackBias)+trough*.08*pockets);
 return [film,.52+.30*fine+.18*pockets];
}
const atlasBytes=new Map();
function makeFilmAtlas(mobile){
 const width=mobile?64:128,height=mobile?128:256,key=width;
 let bytes=atlasBytes.get(key);
 if(!bytes){
   bytes=new Uint8Array(width*height*4);
   for(let y=0;y<height;y++)for(let x=0;x<width;x++){
     const [water,grain]=wetRoadFilm((x+.5)/width,(y+.5)/height),k=(y*width+x)*4;
     bytes[k]=Math.round(water*255);bytes[k+1]=Math.round(grain*255);bytes[k+3]=255;
   }
   atlasBytes.set(key,bytes);
 }
 const map=new T.DataTexture(bytes,width,height,T.RGBAFormat,T.UnsignedByteType);
 map.wrapS=map.wrapT=T.RepeatWrapping;
 map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
 map.generateMipmaps=true;map.needsUpdate=true;
 return map;
}

function applyFilm(material,film,amount,probe){
 material.customProgramCacheKey=()=>probe?'nd-wet-film-env-1':'nd-wet-film-low-1';
 material.onBeforeCompile=shader=>{
   shader.uniforms.ndRoadFilm={value:film};shader.uniforms.ndRoadWet={value:amount};
   shader.vertexShader=shader.vertexShader
     .replace('#include <common>','#include <common>\nattribute vec2 ndFilmUv;\nvarying vec2 vNdFilmUv;')
     .replace('#include <uv_vertex>','#include <uv_vertex>\nvNdFilmUv=ndFilmUv;');
   shader.fragmentShader=shader.fragmentShader
     .replace('#include <common>','#include <common>\nuniform sampler2D ndRoadFilm;\nuniform float ndRoadWet;\nvarying vec2 vNdFilmUv;')
     .replace('#include <map_fragment>',`#include <map_fragment>
       vec2 ndFilm=texture2D(ndRoadFilm,vNdFilmUv).rg;
       diffuseColor.rgb*=mix(1.,mix(.92,.72,ndFilm.x),ndRoadWet);`)
     .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
       roughnessFactor=mix(roughnessFactor,mix(.80,.46,ndFilm.x)*mix(.94,1.08,ndFilm.y),ndRoadWet);`);
   if(probe){
     shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>
       material.clearcoat*=ndFilm.x;
       material.clearcoatRoughness=min(1.,geometryRoughness+mix(.39,.159,ndFilm.x));`);
   }else{
     // Use the existing hemisphere palette for diffuse cloud glow at
     // grazing angles. No probe, mirror buffer or fake tree silhouettes.
     shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
       #if NUM_HEMI_LIGHTS > 0
         float ndFacing=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
         float ndGrazing=pow(1.-ndFacing,5.);
         reflectedLight.indirectSpecular+=hemisphereLights[0].skyColor*
           (.009+.117*ndGrazing)*ndRoadWet*ndFilm.x*ndFilm.x;
       #endif`);
   }
 };
}

/** A water film on the existing pavement mesh, with one shared map sample. */
export function makeWetAsphalt(dry,{wetness,environment,season,quality,mobile}){
 const amount=clamp(Number(wetness)||0);
 if(!amount||season!=='summer')return null;
 const reflected=quality!=='low'&&Boolean(environment?.isTexture),film=makeFilmAtlas(mobile);
 const material=reflected?new T.MeshPhysicalMaterial({
   color:dry.color,map:dry.map,vertexColors:dry.vertexColors,
   side:dry.side,roughness:dry.roughness,metalness:0,
   bumpMap:dry.bumpMap,bumpScale:dry.bumpScale*.83,fog:dry.fog,
   envMap:environment,envMapIntensity:mobile?.52:.68,clearcoat:amount*.68,
 }):dry.clone();
 applyFilm(material,film,amount,reflected);
 return {material,film,coat:reflected?film:null,dispose(){material.dispose();film.dispose();}};
}
