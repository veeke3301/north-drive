import * as T from 'three';
import {climateProfile} from './scene-lighting.js';
import {MANUAL_PROBE_LIMIT} from './time-of-day.js';

const clamp=(v)=>Math.max(0,Math.min(1,v));
const smooth=(v)=>{v=clamp(v);return v*v*(3-2*v);};
const TAU=Math.PI*2;
export function reflectionProfile(key,mobile){
 if(key==='low')return {enabled:false,size:0,strength:0};
 return {enabled:true,size:mobile?64:128,strength:key==='high'?.94:.75};
}

// Linear HDR approximation of distant road light, using the same atmosphere
// palette and astronomical direction seen in the game. It is not a capture of
// nearby trees and does not claim mirror-accurate local silhouettes.
export function makeSkyRadiance(season,profile){
 const c=profile??climateProfile(season),warm=new T.Color(c.glow),top=new T.Color(c.top),edge=new T.Color(c.horizon),
   cloud=new T.Color(c.cloud),earth=new T.Color(c.earth??(season==='winter'?0x82919b:0x5d633e));
 const sun=new T.Vector3(c.sunX,c.sunY,c.sunZ).normalize(),work=new T.Color(),cover=new T.Color();
 return (x,y,z,out=new T.Color())=>{
   const high=Math.max(0,y),facing=Math.max(0,x*sun.x+y*sun.y+z*sun.z);
   const air=Math.exp(-high*4.65);
   out.copy(top).lerp(edge,air).lerp(warm,facing**16*(.46+.33*air));
   // Soft high cloud structure; smooth in longitude and Y at both poles.
   const qx=x/(high+.31),qz=z/(high+.31);
   const detail=.5+.24*Math.cos(qx*4.2+qz*2.7)+.19*Math.sin(qz*9.16-qx*1.6)+.07*Math.cos(qz*17.53+qx*9.0);
   const cloudAmount=smooth((detail-.40)/.36)*smooth((high-.04)/.28)*c.clouds*.76;
   out.lerp(cover.copy(cloud).multiplyScalar(.73+detail*.36),cloudAmount);
   // Sun's broad shoulder and the small unresolved disc make silver trim
   // respond without duplicating the full direct-light energy in clear coat.
   out.add(work.copy(warm).multiplyScalar((facing**78*.36+facing**890*2.15*(c.sunDisc??1))*(1-cloudAmount*.63)));
   if(y<0)out.lerp(earth,smooth(-y/.42));
   return out;
 };
}
function skyTexture(season,size,profile){
 const w=size*4,h=size*2,sample=makeSkyRadiance(season,profile),rgb=new T.Color();
 const data=new Uint16Array(w*h*4);
 for(let j=0;j<h;j++){
   const latitude=((j+.5)/h-.5)*Math.PI,y=Math.sin(latitude),spread=Math.cos(latitude);
   for(let i=0;i<w;i++){
     const longitude=((i+.5)/w-.5)*TAU,k=(j*w+i)*4;
     sample(spread*Math.cos(longitude),y,spread*Math.sin(longitude),rgb);
     data[k]=T.DataUtils.toHalfFloat(rgb.r);data[k+1]=T.DataUtils.toHalfFloat(rgb.g);
     data[k+2]=T.DataUtils.toHalfFloat(rgb.b);data[k+3]=0x3c00;
   }
 }
 const tex=new T.DataTexture(data,w,h,T.RGBAFormat,T.HalfFloatType);
 tex.colorSpace=T.LinearSRGBColorSpace;tex.mapping=T.EquirectangularReflectionMapping;
 tex.minFilter=tex.magFilter=T.LinearFilter;tex.wrapS=T.RepeatWrapping;tex.needsUpdate=true;
 return tex;
}

export function vehiclePaint(color,roughness=.29,metalness=.48){
 return new T.MeshPhysicalMaterial({color,roughness,metalness,clearcoat:0,clearcoatRoughness:.22});
}
export function acceptsReflection(material,paint){
 if(!material?.isMeshStandardMaterial)return false;
 return material===paint||(material.metalness>=.22&&material.roughness<.62);
}

export function createReflections(renderer,mobile){
 const targets=new Map(),failed=new Set();
 const roomEye=new T.Vector3(0,.82,0);
 let source='direct',samples=0,materials=0,identity=null;
 function apply(profile,key,subject,clearPaint,{room,car,wheelStyle,environmentClimate}={}){
   const {enabled,size,strength}=reflectionProfile(profile.key,mobile);
   // No extra capture on ordinary frames, quality changes or re-entry.
   if(identity?.subject===subject&&identity.key===key&&identity.quality===profile.key&&
      identity.children===subject.children.length&&identity.wheelStyle===wheelStyle)return;
   identity={subject,key,quality:profile.key,children:subject.children.length,wheelStyle};
   const map=enabled&&renderer.extensions.has('EXT_color_buffer_float')?probe(key,size,room,car,environmentClimate):null;
   source=map?key:'direct';materials=0;
   const applied=new Set();
   subject.traverse(object=>{
     const mat=object.material;
     if(!acceptsReflection(mat,clearPaint)||applied.has(mat))return;
     applied.add(mat);
     const needsShader=Boolean(mat.envMap)!==Boolean(map);
     mat.envMap=map;mat.envMapIntensity=map?strength*(mat===clearPaint?(room?1.12:.84):.69):1;
     const coat=map&&mat===clearPaint?room?.72:.58:0;
     const hadCoat=Boolean(mat.clearcoat);
     if(mat===clearPaint&&mat.isMeshPhysicalMaterial)mat.clearcoat=coat;
     if(needsShader||hadCoat!==Boolean(mat.clearcoat))mat.needsUpdate=true;
     materials++;
   });
 }
 const manualKey=key=>key.startsWith('clock:');
 function boundManual(){
   const keys=[...targets.keys()].filter(manualKey);
   for(let i=0;i<keys.length-MANUAL_PROBE_LIMIT;i++){
     targets.get(keys[i]).dispose();targets.delete(keys[i]);
   }
 }
 function dropManual(){
   for(const key of targets.keys())if(manualKey(key)){targets.get(key).dispose();targets.delete(key);}
   for(const key of failed)if(manualKey(key))failed.delete(key);
   if(identity&&manualKey(identity.key)){identity=null;source='direct';}
 }
 function probe(key,size,room,car,environmentClimate){
   if(targets.has(key)){
     const target=targets.get(key);
     if(manualKey(key)){targets.delete(key);targets.set(key,target);}
     return target.texture;
   }
   if(failed.has(key))return null;
   let generator,sky;
   const target=renderer.getRenderTarget(),shadows=renderer.shadowMap.enabled;
   const autoClear=renderer.autoClear,autoClearColor=renderer.autoClearColor;
   const autoClearDepth=renderer.autoClearDepth,autoClearStencil=renderer.autoClearStencil;
   const carVisible=car?.visible,spotIntensities=room?.spots.map(light=>light.intensity);
   try{
     generator=new T.PMREMGenerator(renderer);
     // No car, headlight cone or recursive probe can ever appear in the map.
     if(room){
       renderer.shadowMap.enabled=false;
       if(car)car.visible=false;
       for(const spot of room.spots)spot.intensity=0;
     }else sky=skyTexture(key,size,environmentClimate);
     const result=room?generator.fromScene(room.scene,.015,.1,27,{size,position:roomEye}):generator.fromEquirectangular(sky);
     targets.set(key,result);samples++;
     if(manualKey(key))boundManual();
     return result.texture;
   }catch{
     failed.add(key);return null;
   }finally{
     if(room){
       if(car)car.visible=carVisible;
       room.spots.forEach((light,i)=>{light.intensity=spotIntensities[i];});
     }
     renderer.shadowMap.enabled=shadows;
     renderer.autoClear=autoClear;renderer.autoClearColor=autoClearColor;
     renderer.autoClearDepth=autoClearDepth;renderer.autoClearStencil=autoClearStencil;
     renderer.setRenderTarget(target);sky?.dispose();generator?.dispose();
   }
 }
 // WebGL restores the renderer but cannot restore pixels in render targets.
 // Rebuild lazily in the next visible mode, once the new context is available.
 function reset(){
   for(const target of targets.values())target.dispose();
   targets.clear();failed.clear();identity=null;source='direct';
 }
 function diagnostics(){return {source,captures:samples,probes:targets.size,materials};}
 return {apply,reset,dropManual,diagnostics};
}
