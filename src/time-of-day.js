import {Color} from 'three';

export const WORLD_TIME_KEY='north-drive.time-of-day.v1';
export const AUTO_TIME_KEY='north-drive.time-cycle.v1';
export const DAY_MINUTES=1440;
export const REAL_SECONDS_PER_GAME_MINUTE=2;
export const MANUAL_PROBE_LIMIT=2;
const relativeLatitude=55.6*Math.PI/180;
const toRadians=Math.PI/180;
const scale=(v)=>Math.max(0,Math.min(1,v));
const mix=(a,b,t)=>a+(b-a)*t;
const ease=(lo,hi,v)=>{const a=scale((v-lo)/(hi-lo));return a*a*(3-2*a);};

export function normalizeMinutes(value){
 return Number.isFinite(value)?Math.min(DAY_MINUTES-1,Math.max(0,Math.round(value))):null;
}
export function readMinutes(storage){
 try{
   const raw=storage?.getItem(WORLD_TIME_KEY);
   const v=typeof raw==='string'&&/^\d{1,4}$/.test(raw)?Number(raw):null;
   return v!==null&&v<DAY_MINUTES?v:null;
 }catch{return null;}
}
export function writeMinutes(storage,value){
 try{
   const min=normalizeMinutes(value);
   if(min===null)storage?.removeItem(WORLD_TIME_KEY);
   else storage?.setItem(WORLD_TIME_KEY,String(min));
   return Boolean(storage);
 }catch{return false;}
}
export function readAutoTime(storage){
 try{return storage?.getItem(AUTO_TIME_KEY)==='1';}catch{return false;}
}
export function writeAutoTime(storage,on){
 try{
   if(on)storage?.setItem(AUTO_TIME_KEY,'1');
   else storage?.removeItem(AUTO_TIME_KEY);
   return Boolean(storage);
 }catch{return false;}
}
// Unlike the physics timestep this uses elapsed time between active frames.
// A long discontinuity (sleep, debugger, context interruption) is not driving.
export function createDrivingClock(){
 let previous=null;
 return {
   reset(){previous=null;},
   delta(now,visible){
     if(!visible||!Number.isFinite(now)){previous=null;return 0;}
     const seconds=previous===null?0:(now-previous)/1000;
     previous=now;
     return seconds>0&&seconds<=5?seconds:0;
   },
 };
}
export function advanceClockMinute(start,seconds){
 return (start+Math.floor(Math.max(0,Number.isFinite(seconds)?seconds:0)/REAL_SECONDS_PER_GAME_MINUTE))%DAY_MINUTES;
}
export function wallClockLabel(value){
 const min=normalizeMinutes(value);
 if(min===null)return '';
 const pad=x=>String(x).padStart(2,'0');
 return pad(Math.floor(min/60))+':'+pad(min%60);
}
export function proposedMinutes(route){
 return route==='winter-snow'||route==='winter-dusk'?17*60+20:
   route==='winter'?10*60+30:route==='summer-rain'?14*60+15:13*60+10;
}
export function reflectionMinute(value){
 const min=normalizeMinutes(value);
 return min===null?null:Math.round(min/120)*120%DAY_MINUTES;
}

function solarVector(minute,summer){
 // Representative 55.6° latitude and seasonal declination, not real-time
 // ephemeris. X is east, -Z is north, and noon is always 12:00 game time.
 const dec=(summer?19:-16)*toRadians,h=(minute/60-12)*15*toRadians;
 const lat=relativeLatitude,sx=-Math.cos(dec)*Math.sin(h);
 const sy=Math.sin(lat)*Math.sin(dec)+Math.cos(lat)*Math.cos(dec)*Math.cos(h);
 const sz=-(Math.cos(lat)*Math.sin(dec)-Math.sin(lat)*Math.cos(dec)*Math.cos(h));
 return [sx,sy,sz];
}
const NIGHT=Object.freeze({
 top:0x101b34,horizon:0x30435f,glow:0x56647b,cloud:0x35455c,earth:0x344256,
 hemiSky:0x859ec8,hemiGround:0x566578,key:0x7d91b3,fill:0x8e9fbb,
 fogCold:0x2a3a50,fogWarm:0x3c4656
});

/** Resolve the same clock for visible sky, light, fog and the preview/settled
 * probe. An unset override returns the original route profile by identity. */
export function resolveTimeOfDay({minutes,base,day=base,season,defaultBeam=false}){
 const m=normalizeMinutes(minutes);
 if(m===null)return {minutes:null,climate:base,beam:defaultBeam?1:0,sunHeight:base.sunY,daylight:null};
 const summer=season==='summer',rain=summer&&day.sunDisc===0;
 const [sunX,sunY,sunZ]=solarVector(m,summer);
 const daylight=ease(-.185,.31,sunY),direct=ease(-.025,.33,sunY);
 const warmth=ease(-.19,-.045,sunY)*(1-ease(.07,.26,sunY))*(rain?.26:1);
 const beam=1-ease(-.15,.095,sunY);
 const a=new Color(),b=new Color();
 function tint(n,d,t=daylight,warm,amount=0){
   a.setHex(n).lerp(b.setHex(d),t);
   if(warm)a.lerp(b.setHex(warm),warmth*amount);
   return a.getHex();
 }
 const climate={
   ...day,sunX,sunY,sunZ,
   sunDisc:(day.sunDisc??1)*ease(-.025,.047,sunY),
   top:tint(NIGHT.top,day.top,daylight,0x775775,.17),
   horizon:tint(NIGHT.horizon,day.horizon,daylight,0xefaf7d,.61),
   glow:tint(NIGHT.glow,day.glow,daylight,0xffbd83,.65),
   cloud:tint(NIGHT.cloud,day.cloud,daylight,0xc28b80,.32),
   earth:tint(NIGHT.earth,day.earth??(summer?0x5d633e:0x82919b)),
   hemiSky:tint(NIGHT.hemiSky,day.hemiSky,daylight,0xe5b69a,.24),
   hemiGround:tint(NIGHT.hemiGround,day.hemiGround),
   key:tint(NIGHT.key,day.key,direct,0xffac73,.68),
   fill:tint(NIGHT.fill,day.fill),
   fogCold:tint(NIGHT.fogCold,day.fogCold,daylight,0x746777,.22),
   fogWarm:tint(NIGHT.fogWarm,day.fogWarm,daylight,0xbf816c,.47),
   ambient:mix(summer?.40:.48,day.ambient,daylight),
   energy:day.energy*direct,
   fillEnergy:mix(.075,day.fillEnergy,daylight),
   desktopFog:day.desktopFog*(1+.21*(1-daylight)),
   mobileFog:day.mobileFog*(1+.18*(1-daylight)),
 };
 return {minutes:m,climate,beam,sunHeight:sunY,daylight};
}
