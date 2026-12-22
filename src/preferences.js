import {DEFAULT_LAYOUT,normalizeLayout} from './touch-layout.js';
import {DEFAULT_DRIVE_KEYS,normalizeDriveKeys} from './drive-keys.js';
import {HANDLING_MODES} from './handling-modes.js';

export const PREFERENCE_KEY='north-drive.preferences.v1';
export const DEFAULT_PREFERENCES=Object.freeze({
 quality:'auto',volume:100,engine:100,environment:100,steering:100,touchMode:'buttons',transmission:'auto',
 showJourney:true,showInstruments:true,swapSides:false,reducedMotion:false,haptics:false,touchSize:100,touchOpacity:100,dryFog:false,
 cockpitFov:100,chaseDistance:100,rearViewMirror:false,stabilityAssist:true,handlingMode:'comfort',driveKeys:DEFAULT_DRIVE_KEYS,touchLayout:DEFAULT_LAYOUT,
});
const choice={handlingMode:Object.keys(HANDLING_MODES),quality:['auto','low','balanced','high'],touchMode:['buttons','wheel'],transmission:['auto','manual']};
const ranges={volume:[0,100],engine:[0,100],environment:[0,100],steering:[55,135],touchSize:[80,125],touchOpacity:[70,100],
 cockpitFov:[85,100],chaseDistance:[80,135]};
export function normalizePreferences(raw){
 const cfg={...DEFAULT_PREFERENCES};
 if(!raw||typeof raw!=='object')return cfg;
 for(const [key,value] of Object.entries(raw)){
   if(key==='touchLayout')cfg.touchLayout=normalizeLayout(value);
   if(key==='driveKeys')cfg.driveKeys=normalizeDriveKeys(value);
   if(Object.hasOwn(choice,key)&&choice[key].includes(value))cfg[key]=value;
   if(Object.hasOwn(ranges,key)&&typeof value==='number'&&Number.isFinite(value)){
     const [lo,hi]=ranges[key];cfg[key]=Math.max(lo,Math.min(hi,Math.round(value)));
   }
   if(Object.hasOwn(DEFAULT_PREFERENCES,key)&&typeof DEFAULT_PREFERENCES[key]==='boolean'&&typeof value==='boolean')cfg[key]=value;
 }
 return cfg;
}
export function readPreferences(storage){
 try{return normalizePreferences(JSON.parse(storage?.getItem(PREFERENCE_KEY)||'null'));}catch{return {...DEFAULT_PREFERENCES};}
}
export function writePreferences(storage,values){
 try{if(!storage)return false;storage.setItem(PREFERENCE_KEY,JSON.stringify(normalizePreferences(values)));return true;}catch{return false;}
}
const PROFILE=Object.freeze({
 low:{scale:.65,pixelCap:1.10,shadows:false,snow:.32,fog:.0024},
 balanced:{scale:.85,pixelCap:1.45,shadows:false,snow:.68,fog:.0006},
 high:{scale:1,pixelCap:1.75,shadows:true,snow:1,fog:0},
});
export function qualityProfile(quality,mobile){
 const adaptive=quality==='auto'||!Object.hasOwn(PROFILE,quality);
 const key=adaptive?(mobile?'balanced':'high'):quality;
 return {...PROFILE[key],key,adaptive};
}
