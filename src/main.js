import './style.css';
import {createView} from './render.js';
import {createAudio} from './audio.js';
import {createCar,resetCar,stepCar} from './physics.js';
import {sampleRoad} from './road.js';
import {DEFAULT_PREFERENCES,normalizePreferences,readPreferences,writePreferences,qualityProfile} from './preferences.js';
import {initPwa} from './pwa.js';

const by=id=>document.getElementById(id);
const ui=Object.fromEntries(['drive','scene','hud','speed','gear','rpm','distance','trip-time','surface','tach-fill','menu','pause-menu','unsupported','start','pause','camera','camera-name','mute','resume','restart','reset-position','exit','retry','touch-wheel','menu-settings','pause-settings','settings-dialog','settings-close','settings-reset','settings-save-status','setting-haptics-row'].map(id=>[id,by(id)]));
const audio=createAudio(),held=new Set(),contacts=new Map();
const pedals=Array.from(document.querySelectorAll('[data-input]'));
const fields=Array.from(document.querySelectorAll('[data-pref]'));
const tabs=Array.from(ui['settings-dialog'].querySelectorAll('[role=tab]'));
const mobile=matchMedia('(pointer:coarse)').matches;
const supportsHaptics=typeof navigator.vibrate==='function'&&mobile;
const store=()=>{try{return window.localStorage;}catch{return null;}};
const getSetting=(k,fb)=>{try{return store()?.getItem('north-drive.'+k)??fb;}catch{return fb;}};
const saveSetting=(k,v)=>{try{store()?.setItem('north-drive.'+k,v);}catch{ /* storage may be disabled */ }};
let prefs=readPreferences(store());
let car=createCar(),state='menu',returnState='menu',settingsTrigger=null;
let camera=getSetting('camera','chase')==='cockpit'?'cockpit':'chase',muted=getSetting('muted','0')==='1';
let view, frameId, last=performance.now(), elapsed=0, accumulator=0, uiLast=-1, audioLast=0, lost=false;
let wheelPointer=null,wheelAim=0,wheelValue=0;
const wheel=ui['touch-wheel'],settings=ui['settings-dialog'];
const keys={KeyW:'throttle',ArrowUp:'throttle',KeyS:'brake',ArrowDown:'brake',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',Space:'handbrake'};
const STEP=1/120,clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const turnLimit=1.99;

function input(){
 const vals=new Set(contacts.values());
 for(const key of held){if(keys[key])vals.add(keys[key]);}
 const digital=+vals.has('right')-+vals.has('left');
 return {throttle:+vals.has('throttle'),brake:+vals.has('brake'),
   steer:clamp(digital+(prefs.touchMode==='wheel'?wheelValue:0),-1,1),
   steeringSensitivity:prefs.steering/100,handbrake:vals.has('handbrake')};
}
function syncPedals(){const p=new Set(contacts.values());for(const button of pedals)button.classList.toggle('active',p.has(button.dataset.input));}
function paintWheel(){wheel.style.setProperty('--wheel-angle',Math.round(wheelValue*114)+'deg');}
function release(){
 held.clear();contacts.clear();syncPedals();
 wheelPointer=null;wheelAim=0;wheelValue=0;wheel.classList.remove('active');paintWheel();
}
function feedback(){if(prefs.haptics&&supportsHaptics){try{navigator.vibrate(12);}catch{ /* browser policy */ }}}
for(const b of pedals){
 b.addEventListener('pointerdown',e=>{
   if(state!=='driving'||(e.pointerType==='mouse'&&e.button!==0))return;
   e.preventDefault();contacts.set(e.pointerId,b.dataset.input);try{b.setPointerCapture(e.pointerId);}catch{ /* synthetic pointer */ }
   feedback();syncPedals();audio.unlock();
 });
 const end=e=>{contacts.delete(e.pointerId);syncPedals();};
 for(const k of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(k,end);
 b.addEventListener('contextmenu',e=>e.preventDefault());
}
wheel.addEventListener('pointerdown',e=>{
 if(state!=='driving'||prefs.touchMode!=='wheel'||wheelPointer||(e.pointerType==='mouse'&&e.button!==0))return;
 e.preventDefault();
 const b=wheel.getBoundingClientRect(),cx=b.left+b.width/2,cy=b.top+b.height/2;
 const dx=e.clientX-cx,dy=e.clientY-cy;
 wheelPointer={id:e.pointerId,cx,cy,r:b.width/2,x:e.clientX,angle:Math.atan2(dy,dx),drag:Math.hypot(dx,dy)<b.width*.21,total:wheelValue*turnLimit};
 try{wheel.setPointerCapture(e.pointerId);}catch{ /* synthetic pointer */ }
 wheel.classList.add('active');feedback();audio.unlock();
});
wheel.addEventListener('pointermove',e=>{
 const p=wheelPointer;
 if(!p||e.pointerId!==p.id)return;
 if(p.drag)wheelAim=clamp((e.clientX-p.x)/p.r,-1,1);
 else{
   const dx=e.clientX-p.cx,dy=e.clientY-p.cy;
   if(Math.hypot(dx,dy)<p.r*.21)return;
   const a=Math.atan2(dy,dx),delta=Math.atan2(Math.sin(a-p.angle),Math.cos(a-p.angle));
   p.total=clamp(p.total+delta,-turnLimit,turnLimit);p.angle=a;wheelAim=p.total/turnLimit;
 }
 wheelValue=wheelAim;paintWheel();
});
function endWheel(e){if(wheelPointer?.id===e.pointerId){wheelPointer=null;wheelAim=0;wheel.classList.remove('active');}}
for(const type of ['pointerup','pointercancel','lostpointercapture'])wheel.addEventListener(type,endWheel);
wheel.addEventListener('contextmenu',e=>e.preventDefault());
for(const ev of ['pointerup','pointercancel'])window.addEventListener(ev,e=>{if(contacts.delete(e.pointerId))syncPedals();endWheel(e);});

function syncView(){
 ui.camera.dataset.view=camera;ui['camera-name'].textContent=camera==='chase'?'СЗАДИ':'САЛОН';
 ui.mute.setAttribute('aria-pressed',String(muted));
 ui.mute.setAttribute('aria-label',muted?'Включить звук':'Отключить звук');
 audio.setMuted(muted);
}
function applyPreferences(){
 ui.drive.dataset.quality=prefs.quality;
 ui.drive.dataset.qualityProfile=qualityProfile(prefs.quality,mobile).key;
 ui.drive.dataset.touchMode=prefs.touchMode;
 ui.drive.dataset.swapSides=String(prefs.swapSides);
 ui.drive.classList.toggle('reduce-motion',prefs.reducedMotion);
 for(const b of pedals)if(b.dataset.input==='left'||b.dataset.input==='right')b.hidden=prefs.touchMode==='wheel';
 wheel.hidden=prefs.touchMode!=='wheel';
 ui['setting-haptics-row'].hidden=!supportsHaptics;
 view?.setSettings(prefs);
 audio.setLevels(prefs);
 for(const f of fields){
   const value=prefs[f.dataset.pref];
   if(f.type==='checkbox')f.checked=value;else f.value=String(value);
   const out=by('out-'+f.dataset.pref);if(out)out.value=value+'%';
 }
}
function persistPreferences(){
 const saved=writePreferences(store(),prefs);
 const note=saved?'Изменения сохраняются на этом устройстве.':'Браузер не разрешил сохранить параметры после закрытия игры.';
 if(ui['settings-save-status'].textContent!==note)ui['settings-save-status'].textContent=note;
}
function show(next){
 state=next;ui.drive.dataset.state=state;
 ui.menu.hidden=state!=='menu'&&!(state==='settings'&&returnState==='menu');
 ui['pause-menu'].hidden=state!=='paused';
 ui.unsupported.hidden=state!=='unsupported';
 if(state!=='driving'){release();accumulator=0;}
 if(state==='menu'||state==='paused')ui.drive.classList.remove('hud-hidden');
 audio.setActive(state==='driving');
}
function begin(){
 car=createCar();uiLast=-1;
 audio.unlock();show('driving');
 if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
 drawHud();
}
function pause(){
 if(state==='driving'){show('paused');ui.resume.focus({preventScroll:true});}
 else if(state==='paused'){audio.unlock();show('driving');ui.resume.blur();}
}
function toggleCamera(){camera=camera==='chase'?'cockpit':'chase';saveSetting('camera',camera);syncView();}
function toggleMute(){muted=!muted;saveSetting('muted',muted?'1':'0');audio.unlock();syncView();}

function activeTab(tab,focus=false){
 for(const t of tabs){
   const selected=t===tab;
   t.setAttribute('aria-selected',String(selected));t.tabIndex=selected?0:-1;
   by(t.getAttribute('aria-controls')).hidden=!selected;
 }
 if(focus)tab.focus();
}
for(const tab of tabs)tab.addEventListener('click',()=>activeTab(tab));
settings.querySelector('[role=tablist]').addEventListener('keydown',e=>{
 const index=tabs.indexOf(e.target);
 if(index<0||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
 const newIndex=e.key==='Home'?0:e.key==='End'?tabs.length-1:(index+tabs.length+(e.key==='ArrowRight'?1:-1))%tabs.length;
 e.preventDefault();activeTab(tabs[newIndex],true);
});
function openSettings(trigger){
 if(state!=='menu'&&state!=='paused')return;
 returnState=state;settingsTrigger=trigger;
 if(typeof settings.showModal==='function')settings.showModal();
 else {settings.setAttribute('open','');settings.setAttribute('aria-modal','true');}
 show('settings');settings.querySelector('[aria-selected=true]').focus({preventScroll:true});
}
function finishSettings(){
 if(state==='settings')show(returnState);
 settingsTrigger?.focus({preventScroll:true});settingsTrigger=null;
}
function closeSettings(){
 if(typeof settings.close==='function')settings.close();
 else {settings.removeAttribute('open');settings.removeAttribute('aria-modal');}
 finishSettings();
}
settings.addEventListener('cancel',e=>{e.preventDefault();closeSettings();});
settings.addEventListener('close',()=>{if(state==='settings')finishSettings();});
ui['settings-close'].addEventListener('click',closeSettings);
ui['menu-settings'].addEventListener('click',e=>openSettings(e.currentTarget));
ui['pause-settings'].addEventListener('click',e=>openSettings(e.currentTarget));
ui['settings-reset'].addEventListener('click',()=>{
 release();prefs={...DEFAULT_PREFERENCES};applyPreferences();persistPreferences();
});
for(const f of fields)f.addEventListener('input',()=>{
 const key=f.dataset.pref,value=f.type==='checkbox'?f.checked:f.type==='range'?f.valueAsNumber:f.value;
 if(key==='touchMode'||key==='swapSides')release();
 prefs=normalizePreferences({...prefs,[key]:value});applyPreferences();persistPreferences();
});
ui.start.addEventListener('click',begin);
ui.pause.addEventListener('click',pause);
ui.resume.addEventListener('click',pause);
ui.restart.addEventListener('click',begin);
ui.exit.addEventListener('click',()=>{car=createCar();show('menu');ui.start.focus({preventScroll:true});});
ui['reset-position'].addEventListener('click',()=>{resetCar(car);drawHud();pause();});
ui.camera.addEventListener('click',toggleCamera);
ui.mute.addEventListener('click',toggleMute);
ui.retry.addEventListener('click',()=>location.reload());
window.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.metaKey||e.altKey||state==='unsupported')return;
 if(state==='settings'){if(e.key==='Escape'&&typeof settings.showModal!=='function')closeSettings();return;}
 if(state==='menu')return;
 if((keys[e.code]&&state==='driving')||['Escape','KeyC','KeyM','KeyR','KeyH'].includes(e.code)){
   e.preventDefault();
   if(keys[e.code]&&state==='driving'){held.add(e.code);audio.unlock();return;}
   if(e.repeat)return;
   if(e.code==='Escape')pause();
   if(state!=='driving')return;
   if(e.code==='KeyC')toggleCamera();
   if(e.code==='KeyM')toggleMute();
   if(e.code==='KeyR'){resetCar(car);drawHud();}
   if(e.code==='KeyH')ui.drive.classList.toggle('hud-hidden');
 }
});
window.addEventListener('keyup',e=>{held.delete(e.code);});
window.addEventListener('blur',release);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='driving')pause();});
ui.scene.addEventListener('webglcontextlost',e=>{
 e.preventDefault();lost=true;cancelAnimationFrame(frameId);
 if(state==='settings')closeSettings();
 show('unsupported');
});
const km=new Intl.NumberFormat('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2});
const names={ice:'ЛЁД',asphalt:'АСФАЛЬТ',snow:'СНЕГ'};
function drawHud(){
 ui.speed.textContent=String(Math.round(car.speed));
 ui.gear.textContent=car.gear<0?'R':String(car.gear);
 ui.rpm.textContent=String(Math.round(car.rpm/10)*10);
 ui.surface.textContent=names[car.surface]||'СНЕГ';
 ui.distance.textContent=km.format(car.distance/1000);
 const seconds=Math.floor(car.time);
 const part=n=>String(n).padStart(2,'0');
 ui['trip-time'].textContent=(seconds>=3600?part(Math.floor(seconds/3600))+':':'')+part(Math.floor(seconds/60)%60)+':'+part(seconds%60);
 ui['tach-fill'].style.transform='scaleX('+Math.min(1,car.rpm/7500)+')';
}
function loop(now){
 if(lost)return;
 const dt=Math.max(0,Math.min((now-last)/1000,.080));last=now;
 if(state==='menu'||state==='driving')elapsed+=dt;
 if(state==='driving'){
   if(!wheelPointer&&wheelValue){wheelValue*=Math.exp(-dt*12);if(Math.abs(wheelValue)<.005)wheelValue=0;paintWheel();}
   const a=input();accumulator+=dt;
   while(accumulator>=STEP){stepCar(car,a,STEP,sampleRoad(car.s));accumulator-=STEP;}
   if(elapsed-uiLast>.050){drawHud();uiLast=elapsed;}
   if(elapsed-audioLast>.035){audio.update(car,a,camera==='cockpit');audioLast=elapsed;}
 }
 try {view.frame(car,camera,elapsed,dt,state==='menu'||(state==='settings'&&returnState==='menu'));}
 catch(e){console.error(e);if(state==='settings')closeSettings();show('unsupported');return;}
 frameId=requestAnimationFrame(loop);
}
syncView();applyPreferences();drawHud();initPwa();
try {view=createView(ui.scene,prefs);frameId=requestAnimationFrame(loop);}
catch(e){console.error(e);show('unsupported');}
