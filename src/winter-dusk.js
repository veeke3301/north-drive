import * as T from 'three';
import {exteriorSpec} from './exterior-specs.js';

export const DUSK_ROUTE='winter-dusk';
export const DUSK_KEY='north-drive.winter-light.v1';
export const DUSK_CLIMATE=Object.freeze({
 top:0x18283f,horizon:0x536478,glow:0x82736e,cloud:0x5d6e85,
 sunX:-.68,sunY:.135,sunZ:-.69,sunDisc:0,
 hemiSky:0xa8c1de,hemiGround:0x62798c,key:0x9ab3cf,fill:0xc2cde0,
 ambient:.64,energy:.39,fillEnergy:.12,clouds:.73,
 fogCold:0x4d6379,fogWarm:0x746e79,desktopFog:.0113,mobileFog:.0121,earth:0x45596b
});
export function readWinterDusk(storage){
 try{return storage?.getItem(DUSK_KEY)==='dusk';}catch{return false;}
}
export function writeWinterDusk(storage,dusk){
 try{storage?.setItem(DUSK_KEY,dusk?'dusk':'day');return Boolean(storage);}catch{return false;}
}
export const duskLightingKey=(season,dusk)=>season==='winter'&&dusk?DUSK_ROUTE:season;
export const LOW_BEAM=Object.freeze({mobile:Object.freeze({intensity:1320,range:60,angle:.307}),
 desktop:Object.freeze({intensity:690,range:66,angle:.282})});

export function createWinterLowBeams(scene,mobile){
 const profile=mobile?LOW_BEAM.mobile:LOW_BEAM.desktop;
 const mount=mobile?[0]:[-1,1],right=new T.Vector3();
 const lamps=mount.map(()=>{
   const light=new T.SpotLight(0xffe6c6,profile.intensity,profile.range,profile.angle,.64,2);
   light.name='Зимний ближний свет';light.visible=false;light.castShadow=false;
   scene.add(light,light.target);return light;
 });
 let active=false;
 function update({enabled,anchor,rotation,heading,grade=0,vehicle='e34',strength=1}){
   if(active!==Boolean(enabled)){
     active=Boolean(enabled);for(const lamp of lamps)lamp.visible=active;
   }
   if(!active)return;
   const spec=exteriorSpec(vehicle),ahead=26;
   right.set(-heading.z,0,heading.x);
   const gradeRise=Math.max(-.085,Math.min(.085,Number(grade)||0))*ahead;
   for(let i=0;i<lamps.length;i++){
     const lamp=lamps[i],side=mount[i];
     lamp.intensity=profile.intensity*Math.max(0,Math.min(1,strength));
     lamp.position.set(side*spec.width*.316,.665,spec.frontZ+.16).applyQuaternion(rotation).add(anchor);
     lamp.target.position.copy(lamp.position).addScaledVector(heading,ahead)
       .addScaledVector(right,.19-side*.085);
     lamp.target.position.y=anchor.y+gradeRise+.12;
   }
 }
 function diagnostics(){return {active,projectors:active?lamps.length:0,range:profile.range,shadowMaps:0};}
 return {update,diagnostics};
}
