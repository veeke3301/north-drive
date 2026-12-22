import {advanceClockMinute,normalizeMinutes,proposedMinutes,readAutoTime,readMinutes,writeAutoTime,writeMinutes,wallClockLabel} from './time-of-day.js';

export function bindTimeOfDay({checkbox,automatic,slider,label,range,storage,route,onChange,onSave=()=>{}}){
 let minutes=readMinutes(storage()),last=minutes,pending=false;
 let auto=readAutoTime(storage()),trip=false,start=0,seconds=0,tickingMinute=null;
 const startMinute=()=>minutes??proposedMinutes(route());
 const current=()=>auto&&trip?tickingMinute:minutes;
 function restart(){start=tickingMinute=startMinute();seconds=0;}
 function emit(commit){onChange(current(),{commit});}
 function refresh(){
   checkbox.checked=minutes!==null;
   if(automatic)automatic.checked=auto;
   range.hidden=minutes===null;
   slider.disabled=minutes===null;
   slider.value=String(minutes??last??proposedMinutes(route()));
   label.value=wallClockLabel(minutes??last??proposedMinutes(route()));
   slider.setAttribute('aria-valuetext',label.value);
 }
 function commit(){
   if(!pending)return;
   pending=false;emit(true);onSave(writeMinutes(storage(),minutes));
 }
 function set(next){
   minutes=normalizeMinutes(next);
   if(minutes!==null)last=minutes;
   if(auto&&trip)restart();
   pending=true;refresh();commit();
 }
 function beginTrip(){
   trip=true;
   if(auto){restart();emit(true);}
 }
 function endTrip(){
   if(!trip)return;
   trip=false;
   if(auto)emit(true);
 }
 function advance(dt){
   if(!auto||!trip||!Number.isFinite(dt)||dt<=0)return;
   seconds+=dt;
   const next=advanceClockMinute(start,seconds);
   // Only one change per game minute. Renderer keeps its current PMREM
   // until the minute crosses an existing two-hour reflection bucket.
   if(next!==tickingMinute){tickingMinute=next;emit(true);}
 }
 function reset(){
   last=null;auto=false;
   const autoSaved=writeAutoTime(storage(),false);
   set(null);
   if(!autoSaved)onSave(false);
 }
 checkbox.addEventListener('change',()=>set(checkbox.checked?(last??proposedMinutes(route())):null));
 automatic?.addEventListener('change',()=>{
   auto=automatic.checked;
   if(trip){if(auto)restart();emit(true);}
   onSave(writeAutoTime(storage(),auto));
 });
 slider.addEventListener('input',()=>{
   if(!checkbox.checked)return;
   minutes=last=normalizeMinutes(slider.valueAsNumber);
   if(auto&&trip)restart();
   pending=true;refresh();emit(false);
 });
 slider.addEventListener('change',commit);
 refresh();
 return {refresh,commit,minutes:()=>minutes,current,beginTrip,endTrip,advance,reset};
}
