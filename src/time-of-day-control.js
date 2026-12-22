import {normalizeMinutes,proposedMinutes,readMinutes,writeMinutes,wallClockLabel} from './time-of-day.js';

export function bindTimeOfDay({checkbox,slider,label,range,storage,route,onChange,onSave=()=>{}}){
 let minutes=readMinutes(storage()),last=minutes,pending=false;
 function refresh(){
   checkbox.checked=minutes!==null;
   range.hidden=minutes===null;
   slider.disabled=minutes===null;
   slider.value=String(minutes??last??proposedMinutes(route()));
   label.value=wallClockLabel(minutes??last??proposedMinutes(route()));
   slider.setAttribute('aria-valuetext',label.value);
 }
 function commit(){
   if(!pending)return;
   pending=false;onChange(minutes,{commit:true});onSave(writeMinutes(storage(),minutes));
 }
 function set(next){
   minutes=normalizeMinutes(next);
   if(minutes!==null)last=minutes;
   pending=true;refresh();commit();
 }
 checkbox.addEventListener('change',()=>set(checkbox.checked?(last??proposedMinutes(route())):null));
 slider.addEventListener('input',()=>{
   if(!checkbox.checked)return;
   minutes=last=normalizeMinutes(slider.valueAsNumber);
   pending=true;refresh();onChange(minutes,{commit:false});
 });
 slider.addEventListener('change',commit);
 refresh();
 return {refresh,commit,minutes:()=>minutes,reset:()=>{last=null;set(null);}};
}
