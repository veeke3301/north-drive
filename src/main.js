import './style.css';
import {createView} from './render.js';
import {createAudio} from './audio.js';
import {createCar,resetCar,stepCar} from './physics.js';
import {sampleRoad} from './road.js';

const by=id=>document.getElementById(id);
const ui=Object.fromEntries(['drive','scene','hud','speed','gear','rpm','distance','trip-time','surface','tach-fill','menu','pause-menu','unsupported','start','pause','camera','camera-name','mute','resume','restart','reset-position','exit','retry'].map(id=>[id,by(id)]));
const audio=createAudio(),held=new Set(),contacts=new Map();
const pedals=Array.from(document.querySelectorAll('[data-input]'));
const getSetting=(k,fb)=>{try{return localStorage.getItem('north-drive.'+k)??fb;}catch{return fb;}};
const saveSetting=(k,v)=>{try{localStorage.setItem('north-drive.'+k,v);}catch{ /* private modes can disable storage */ }};
let car=createCar(),state='menu',camera=getSetting('camera','chase')==='cockpit'?'cockpit':'chase',muted=getSetting('muted','0')==='1';
let view, frameId, last=performance.now(), elapsed=0, accumulator=0, uiLast=-1, audioLast=0, lost=false;
const keys={KeyW:'throttle',ArrowUp:'throttle',KeyS:'brake',ArrowDown:'brake',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',Space:'handbrake'};
const STEP=1/120;
function input(){
 const vals=new Set(contacts.values());
 for(const key of held){if(keys[key])vals.add(keys[key]);}
 return {throttle:+vals.has('throttle'),brake:+vals.has('brake'),steer:+vals.has('right')-+vals.has('left'),handbrake:vals.has('handbrake')};
}
function syncPedals(){const p=new Set(contacts.values());for(const button of pedals)button.classList.toggle('active',p.has(button.dataset.input));}
function release(){held.clear();contacts.clear();syncPedals();}
for(const b of pedals){
 b.addEventListener('pointerdown',e=>{
   if(state!=='driving'||(e.pointerType==='mouse'&&e.button!==0))return;
   e.preventDefault();contacts.set(e.pointerId,b.dataset.input);try{b.setPointerCapture(e.pointerId);}catch{ /* synthetic pointer */ }
   syncPedals();audio.unlock();
 });
 const end=e=>{contacts.delete(e.pointerId);syncPedals();};
 for(const k of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(k,end);
 b.addEventListener('contextmenu',e=>e.preventDefault());
}
window.addEventListener('pointerup',e=>{if(contacts.delete(e.pointerId))syncPedals();});
window.addEventListener('pointercancel',e=>{if(contacts.delete(e.pointerId))syncPedals();});

function syncView(){
 ui.camera.dataset.view=camera;ui['camera-name'].textContent=camera==='chase'?'СЗАДИ':'САЛОН';
 ui.mute.setAttribute('aria-pressed',String(muted));
 ui.mute.setAttribute('aria-label',muted?'Включить звук':'Отключить звук');
 audio.setMuted(muted);
}
function show(next){
 state=next;ui.drive.dataset.state=state;
 ui.menu.hidden=state!=='menu';ui['pause-menu'].hidden=state!=='paused';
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
ui.scene.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;cancelAnimationFrame(frameId);show('unsupported');});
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
 if(state!=='paused')elapsed+=dt;
 let a;
 if(state==='driving'){
   a=input();accumulator+=dt;
   while(accumulator>=STEP){stepCar(car,a,STEP,sampleRoad(car.s));accumulator-=STEP;}
   if(elapsed-uiLast>.050){drawHud();uiLast=elapsed;}
   if(elapsed-audioLast>.035){audio.update(car,a,camera==='cockpit');audioLast=elapsed;}
 }
 try {view.frame(car,camera,elapsed,dt,state==='menu');} catch(e) {console.error(e);show('unsupported');return;}
 frameId=requestAnimationFrame(loop);
}
syncView();drawHud();
try {view=createView(ui.scene);frameId=requestAnimationFrame(loop);}
catch(e){console.error(e);show('unsupported');}
