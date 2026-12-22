import './route-share.css';
import {parseRouteLink,routeLink,routeLinkLabel} from './route-share.js';

export function bindRouteShare({
 dialog,triggers,closeButton,title,field,copy,system,status,incoming,incomingTitle,accept,
 snapshot,canShare,canApply,onApply,win=window,
}){
 const native=typeof dialog.showModal==='function';
 let trigger=null,pending=null,operation=0,fallbackBackdrop=null;
 const open=()=>dialog.hasAttribute('open');
 const restore=()=>{
   if(!fallbackBackdrop)return;
   const {el,inert,hidden}=fallbackBackdrop;el.inert=inert;
   if(hidden===null)el.removeAttribute('aria-hidden');else el.setAttribute('aria-hidden',hidden);
   fallbackBackdrop=null;
 };
 function close(restoreFocus=true){
   if(!open())return;
   operation++;
   if(native)dialog.close();
   else{dialog.removeAttribute('open');dialog.removeAttribute('aria-modal');restore();}
   if(restoreFocus)trigger?.focus({preventScroll:true});
   trigger=null;
 }
 function showLink(event){
   if(open()||!canShare())return;
   const payload=snapshot(),href=routeLink(win.location.href,payload);
   if(!href)return;
   trigger=event.currentTarget;operation++;
   field.value=href;title.textContent=routeLinkLabel(payload);status.textContent='';
   const hasShare=typeof win.navigator.share==='function';
   let supported=hasShare;
   try{if(hasShare&&win.navigator.canShare)supported=win.navigator.canShare({url:href});}catch{supported=false;}
   system.hidden=!supported;
   if(native)dialog.showModal();
   else{
     dialog.setAttribute('open','');dialog.setAttribute('aria-modal','true');
     const el=trigger.closest('.overlay');
     if(el){fallbackBackdrop={el,inert:el.inert,hidden:el.getAttribute('aria-hidden')};el.inert=true;el.setAttribute('aria-hidden','true');}
   }
   closeButton.focus({preventScroll:true});
 }
 function manual(){
   field.focus({preventScroll:true});field.select();
   status.textContent='Выделите ссылку или удерживайте поле, затем скопируйте вручную.';
 }
 async function copyLink(){
   const token=++operation;
   try{
     if(!win.navigator.clipboard?.writeText){manual();return;}
     await win.navigator.clipboard.writeText(field.value);
     if(open()&&token===operation)status.textContent='Ссылка скопирована.';
   }catch{if(open()&&token===operation)manual();}
 }
 async function systemShare(){
   if(system.hidden)return;
   const token=++operation;
   try{await win.navigator.share({title:title.textContent, url:field.value});}
   catch(error){if(open()&&token===operation&&error?.name!=='AbortError')manual();}
 }
 function syncIncoming(){
   pending=parseRouteLink(win.location.hash);
   incoming.hidden=!pending;
   if(pending)incomingTitle.textContent=routeLinkLabel(pending);
 }
 function applyIncoming(){
   if(!pending||!canApply())return;
   const route=pending;pending=null;incoming.hidden=true;onApply(route);
 }

 for(const button of triggers)button.addEventListener('click',showLink);
 closeButton.addEventListener('click',()=>close());
 copy.addEventListener('click',copyLink);system.addEventListener('click',systemShare);
 dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
 accept.addEventListener('click',applyIncoming);win.addEventListener('hashchange',syncIncoming);
 syncIncoming();
 return {close,handleKey(event){
   if(!open())return false;
   if(!native&&event.key==='Escape'){event.preventDefault();close();}
   return true; // Keep drive shortcuts from reaching behind this dialog.
 }};
}
