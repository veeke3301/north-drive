import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {sampleRoad,terrainElevation} from './road.js';
import {stopSite} from './route-stops.js';

const LENS=Object.freeze([-.72,4.16,0]);
const AIM=Object.freeze([-2.28,.065,.30]);
const NEAR=69,FAR=105,POWER=58;
let asset;

export function lanternSite(index,season='winter',road=sampleRoad){
 if(season!=='winter')return null;
 const stop=stopSite(index,'winter');if(!stop)return null;
 const s=stop.s-7.5,h=road(s);
 return {s,stop:stop.s,offset:h.width*.5+2.55};
}
function geometry(){
 if(asset)return asset;
 const unit=new T.BoxGeometry(1,1,1),profile=new T.CylinderGeometry(1,1,1,8),parts=[];
 const matrix=new T.Matrix4(),rotation=new T.Quaternion(),sc=new T.Vector3(),p=new T.Vector3();
 const paint=(source,at,size,hex,isLens=false)=>{
   const g=source.index?source.toNonIndexed():source.clone();g.deleteAttribute('uv');
   matrix.compose(p.set(...at),rotation,sc.set(...size));g.applyMatrix4(matrix);
   const normals=g.getAttribute('normal'),lens=new Float32Array(normals.count),rgb=new Float32Array(normals.count*3);
   const c=new T.Color(hex);
   for(let i=0;i<normals.count;i++){
     const k=.86+.13*normals.getY(i);
     rgb[i*3]=c.r*k;rgb[i*3+1]=c.g*k;rgb[i*3+2]=c.b*k;lens[i]=isLens?1:0;
   }
   g.setAttribute('color',new T.BufferAttribute(rgb,3));
   g.setAttribute('ndLanternLens',new T.BufferAttribute(lens,1));parts.push(g);
 };
 const mast=new T.CylinderGeometry(.062,.116,4.35,8);
 paint(mast,[0,2.13,0],[1,1,1],0x777b76);
 paint(profile,[0,.09,0],[.163,.28,.163],0x666d66);
 const bend=new T.CatmullRomCurve3([[0,4.05,0],[-.045,4.36,0],[-.26,4.42,0],[-.59,4.36,0]].map(p=>new T.Vector3(...p)));
 const arm=new T.TubeGeometry(bend,8,.042,6,false);
 paint(arm,[0,0,0],[1,1,1],0x474e4a);
 paint(unit,[-.72,4.25,0],[.62,.145,.263],0x4f5651);
 paint(unit,[-.69,4.327,.003],[.50,.038,.220],0xbfc6bf);
 paint(profile,[-.72,4.181,0],[.250,.054,.107],0x9c9172,true);
 paint(unit,[.008,.86,.021],[.205,.139,.198],0x646960);
 asset=mergeGeometries(parts,false);asset.computeBoundingSphere();
 for(const source of [...parts,unit,profile,mast,arm])source.dispose();
 return asset;
}
export function createWinterLanterns(scene){
 const glow={value:0},mat=new T.MeshStandardMaterial({vertexColors:true,metalness:.055,roughness:.89});
 mat.name='scenery:winter-lantern';mat.customProgramCacheKey=()=> 'north-drive-winter-lens-1';
 mat.onBeforeCompile=shader=>{
   shader.uniforms.ndLanternGlow=glow;
   shader.vertexShader=shader.vertexShader
     .replace('#include <common>','#include <common>\nattribute float ndLanternLens;\nvarying float vNdLanternLens;')
     .replace('#include <begin_vertex>','#include <begin_vertex>\nvNdLanternLens=ndLanternLens;');
   shader.fragmentShader=shader.fragmentShader
     .replace('#include <common>','#include <common>\nuniform float ndLanternGlow;\nvarying float vNdLanternLens;')
     .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance+=vec3(1.,.51,.19)*vNdLanternLens*ndLanternGlow;');
 };
 const light=new T.SpotLight(0xffbb79,POWER,12.5,.75,.70,2);
 light.visible=false;light.castShadow=false;light.name='Один зимний фонарь';scene.add(light,light.target);
 const world=new T.Vector3();let selected=null;
 function add({group,index,point,road=sampleRoad,terrain=terrainElevation}){
   const site=lanternSite(index,'winter',road);if(!site)return null;
   const {s,offset}=site,h=road(s),m=new T.Matrix4().makeRotationY(h.heading);
   m.setPosition(...point(s,offset,terrain(s,offset,h),h));
   const mesh=new T.InstancedMesh(geometry(),mat,1);mesh.name='scenery:winter-lantern';mesh.castShadow=false;
   mesh.setMatrixAt(0,m);mesh.computeBoundingSphere();group.add(mesh);
   group.userData.winterLantern={s,from:new T.Vector3(...LENS).applyMatrix4(m),to:new T.Vector3(...AIM).applyMatrix4(m)};
   return mesh;
 }
 function update({enabled,position,chunks}){
   glow.value=enabled?1.18:0;let best=null,bestDist=FAR*FAR,bestGroup=null;
   if(enabled&&position&&chunks)for(const {group} of chunks.values()){
     const data=group.userData.winterLantern;if(!data)continue;
     world.copy(data.from).add(group.position);
     const d=world.distanceToSquared(position);
     if(d<bestDist){bestDist=d;best=data;bestGroup=group;}
   }
   selected=best?.s??null;light.visible=!!best;
   if(best){
     light.position.copy(best.from).add(bestGroup.position);
     light.target.position.copy(best.to).add(bestGroup.position);
     const f=T.MathUtils.clamp((Math.sqrt(bestDist)-NEAR)/(FAR-NEAR),0,1);
     light.intensity=POWER*(1-f*f*(3-2*f));
   }else light.intensity=0;
 }
 const diagnostics=()=>({lit:glow.value>0,active:light.visible,projectors:light.visible?1:0,station:selected,range:light.distance,shadows:false});
 return {add,update,diagnostics};
}
