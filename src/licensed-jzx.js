import {bindJzxSignalLenses} from './jzx-signal-lenses.js';
import {applyTurnSignals} from './turn-signals.js';
import {MeshStandardMaterial,DoubleSide} from 'three';
import {decodeJzxBody} from './licensed-jzx-decode.js';
import modelURL from './assets/jzx100-own-guest.glb?url';

// Only choosing the optional Toyota body triggers the same-origin asset request.
const models=new WeakMap();
const material=(color,metalness=0,roughness=.55,extra={})=>new MeshStandardMaterial({color,metalness,roughness,side:DoubleSide,...extra});
function materialsFor(rig){
 const head=material(0xc3cacc,.12,.17,{emissive:0xffe6be,emissiveIntensity:.055,transparent:true,opacity:.46,depthWrite:false});
 const tail=material(0x9b1920,.25,.32,{emissive:0xe32a28,emissiveIntensity:.035});
 return {head,tail,all:{paint:rig.paint,headlights:head,taillights:tail,
   seals:material(0x22252a,.03,.69),chrome:material(0xc8cecb,.77,.27),
   silver:material(0xb9c3c4,.64,.29),glass:material(0x566976,.23,.23,{transparent:true,opacity:.61,depthWrite:false}),
   interior:material(0x3e4148,0,.91),alloy:material(0x737574,.68,.44),amber:material(0xca7930,.12,.33),
   grille:material(0x303338,.08,.51),plate:material(0xc7c8be,.06,.65),rubber:material(0x1f2225,.02,.78),
   reflector:material(0xc3c6b7,.53,.26)}};
}
async function loadBody(rig){
 const response=await fetch(modelURL);
 if(!response.ok)throw Error('Optional body could not be fetched');
 const bytes=await response.arrayBuffer();
 const {all,head,tail}=materialsFor(rig);
 let body;
 try{body=decodeJzxBody(bytes,all);}
 catch(error){for(const mat of Object.values(all))if(mat!==rig.paint)mat.dispose();throw error;}
 body.visible=false;rig.car.add(body);
 return {body,head,tail,signals:bindJzxSignalLenses(body)};
}
function activate(rig,state,enabled){
 for(const piece of state.base)piece.visible=!enabled;
 if(state.asset)state.asset.body.visible=enabled;
 applyTurnSignals(rig.signalLenses,0);
 rig.signalLenses=enabled?state.asset.signals:state.signals;
 rig.lamps=enabled?[state.asset.head]:state.lamps;
 rig.tail=enabled?state.asset.tail:state.tail;
}
export function selectGuestBody(rig,requested,onStatus=()=>{}){
 let s=models.get(rig);
 if(!s){
   if(!requested){onStatus('studio');return;}
   s={base:[rig.car.getObjectByName('dimensioned-shell'),rig.car.getObjectByName('trim-details')],
     lamps:rig.lamps,tail:rig.tail,signals:rig.signalLenses,asset:null,task:null,selected:false,status:'studio'};
   models.set(rig,s);
 }
 s.selected=requested;s.notify=onStatus;
 if(!requested){activate(rig,s,false);s.status='studio';onStatus('studio');return;}
 if(s.asset){activate(rig,s,true);s.status='guest';onStatus('guest');return;}
 onStatus('loading');s.status='loading';
 if(!s.task){
   s.task=loadBody(rig).then(a=>{
     s.asset=a;
     if(s.selected){activate(rig,s,true);s.status='guest';s.notify('guest');}
   }).catch(()=>{
     if(s.selected){activate(rig,s,false);s.status='fallback';s.notify('fallback');}
   }).finally(()=>{s.task=null;});
 }
}
