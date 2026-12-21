import {DEFAULT_VEHICLE_ID, VEHICLE_BY_ID} from './vehicles.js';

export const GARAGE_KEY='north-drive.garage.v1';
export const PAINTS=Object.freeze({
 midnight:{name:'Полуночный синий',color:0x304858},
 frost:{name:'Снежный перламутр',color:0xb7c5c6},
 graphite:{name:'Мокрый графит',color:0x3e474d},
 ruby:{name:'Гранатовый',color:0x773438},
 pine:{name:'Хвойный зелёный',color:0x314f49},
 silver:{name:'Северное серебро',color:0x86959b},
});
export const WHEEL_STYLES=Object.freeze({
 factory:Object.freeze({name:'Штатные'}),
 mesh:Object.freeze({name:'Золотая сетка'}),
 split:Object.freeze({name:'Раздвоенные спицы'}),
});
export const DEFAULT_WHEEL_STYLE='factory';
const factory={e34:'midnight',priora:'frost',f90:'graphite',jzx100:'ruby',w212:'silver'};
const own=Object.hasOwn;
export const factoryPaint=(id)=>factory[id]||factory[DEFAULT_VEHICLE_ID];
export function normalizeGarage(raw){
 const vehicle=raw?.vehicle;
 const id=typeof vehicle==='string'&&own(VEHICLE_BY_ID,vehicle)?vehicle:DEFAULT_VEHICLE_ID;
 const paint={},wheels={};
 for(const candidate of Object.keys(VEHICLE_BY_ID)){
   const value=raw?.paint?.[candidate];
   if(typeof value==='string'&&own(PAINTS,value))paint[candidate]=value;
   const rim=own(raw?.wheels??{},candidate)?raw.wheels[candidate]:undefined;
   if(typeof rim==='string'&&own(WHEEL_STYLES,rim))wheels[candidate]=rim;
 }
 return {vehicle:id,paint,wheels,...(selectedCabin(raw,'w212')==='peter'?{w212Cabin:'peter'}:{})};
}
export function readGarage(storage){
 try{return normalizeGarage(JSON.parse(storage?.getItem(GARAGE_KEY)||'null'));}catch{return normalizeGarage(null);}
}
export function writeGarage(storage,values){
 try{if(!storage)return false;storage.setItem(GARAGE_KEY,JSON.stringify(normalizeGarage(values)));return true;}catch{return false;}
}
export function selectedCabin(garage,id=garage?.vehicle){
 return id==='w212'&&garage&&own(garage,'w212Cabin')&&garage.w212Cabin==='peter'?'peter':'studio';
}
export const selectedPaint=(garage,id=garage.vehicle)=>garage.paint[id]||factoryPaint(id);
export const selectedWheels=(garage,id=garage.vehicle)=>{
 const wheels=garage?.wheels;
 const value=wheels&&own(wheels,id)?wheels[id]:undefined;
 return typeof value==='string'&&own(WHEEL_STYLES,value)?value:DEFAULT_WHEEL_STYLE;
};
export function wheelOrbit(current,dx,dy){return {yaw:current.yaw-dx*.0095,pitch:Math.max(.06,Math.min(.58,current.pitch-dy*.006)),zoom:current.zoom};}
export function wheelZoom(current,delta){return {...current,zoom:Math.max(3.55,Math.min(8.35,current.zoom+delta))};}
