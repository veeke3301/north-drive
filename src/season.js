import {CHUNK,sampleRoad,terrainElevation} from './road.js';
import {crossingDriveHeight,crossingSite} from './summer-crossing.js';

export const SEASON_KEY='north-drive.map.v1';
export const MAPS=Object.freeze({
 winter:Object.freeze({name:'Северный лес',number:'01',label:'ЗИМНИЙ МАРШРУТ',description:'Снежная тайга и скользкая дорога.'}),
 summer:Object.freeze({name:'Русская глубинка',number:'02',label:'ЛЕТНИЙ МАРШРУТ',description:'Сухой асфальт, берёзовые рощи, поля и деревенские дома.'})
});
const clamp=(a)=>Math.max(0,Math.min(1,a));
const smooth=(a)=>{const t=clamp(a);return t*t*(3-2*t);};
export const normalizeSeason=(s)=>s==='summer'?'summer':'winter';
export function readSeason(storage){
 try{return normalizeSeason(storage?.getItem(SEASON_KEY));}catch{return 'winter';}
}
export function writeSeason(storage,season){
 try{storage?.setItem(SEASON_KEY,normalizeSeason(season));return !!storage;}catch{return false;}
}

// Long, open bends and low rolling hills, distinct from the winter forest pass.
// Derivatives are analytic, so far-world precision matches floating-origin tiles.
export function sampleSummerRoad(s){
 const a=s/128,b=s/56,c=s/235,d=s/149,e=s/49;
 const slope=.21*Math.cos(a)-.09*Math.cos(b)+.068*Math.cos(c);
 const second=-.21/128*Math.sin(a)+.09/56*Math.sin(b)-.068/235*Math.sin(c);
 const divisor=Math.hypot(1,slope);
 const x=26.88*Math.sin(a)-5.04*Math.sin(b)+15.98*Math.sin(c);
 const y=2.90*Math.sin(d)+.82*Math.sin(e);
 return {x,y,z:-s,slope,heading:-Math.atan(slope),curve:second/divisor**3,
  grade:(2.90/149*Math.cos(d)+.82/49*Math.cos(e))/divisor,
  width:7.25+.29*Math.sin(s/84)+.20*Math.cos(s/153),surface:'asphalt',
  grip:.86,snow:0,ice:0,offGrip:.44,offSurface:'grass'};
}
export function summerTerrain(s,offset){
 const t=smooth((Math.abs(offset)-5.8)/10);
 return t*(.32+.54*Math.cos(s*.043+offset*.135)+1.08*Math.sin(s*.015+offset*.083)+.58*Math.cos(s*.021-offset*.043));
}
export function roadForSeason(season){return season==='summer'?sampleSummerRoad:sampleRoad;}
function summerVehicleTerrain(s,o){
 if(Math.abs(o)<3.25)return summerTerrain(s,o);
 const crossing=crossingSite(Math.floor(s/CHUNK),sampleSummerRoad);
 return crossing?crossingDriveHeight(crossing,s,o,summerTerrain,sampleSummerRoad):summerTerrain(s,o);
}
export function terrainForSeason(season){return season==='summer'?summerVehicleTerrain:terrainElevation;}
