import {SIGNAL_KEYS,toggleTurnSignal,turnSignalMask} from './turn-signals.js';
import {DRIVE_HEADLIGHTS,nextDriveHeadlights} from './drive-headlights.js';
import {bindTouchLayout} from './touch-layout.js';
import './style.css';
import './touch-layout.css';
import './fullscreen.css';
import {initFullscreen} from './fullscreen.js';
import {bindDriveInterruptions,pressDrivingKey} from './drive-interruptions.js';
import {bindWebGLRecovery,restoreGraphicsState} from './webgl-recovery.js';
import {createView} from './render.js';
import {VIEW_LABELS,normalizeCameraView,nextCameraView} from './hood-camera.js';
import {bindTimeOfDay} from './time-of-day-control.js';
import {createDrivingClock,wallClockLabel} from './time-of-day.js';
import {DUSK_ROUTE,readWinterDusk,writeWinterDusk} from './winter-dusk.js';
import {SNOW_ROUTE,readWinterSnow,writeWinterSnow} from './winter-snow.js';
import {RAIN_ROUTE,RAIN_LEVEL,RAIN_WIPER_LABELS,RAIN_WIPER_SHORT,nextRainWiper,normalizeRainWiper,readSummerRain,writeSummerRain} from './summer-rain.js';
import {createAudio} from './audio.js';
import {createCar,resetCar,stepCar} from './physics.js';
import {handlingProfile} from './handling-modes.js';
import {makeShiftQueue,SHIFT_KEYS,SHIFT_PEDALS} from './manual-transmission.js';
import {MAPS,normalizeSeason,readSeason,writeSeason} from './season.js';
import {roadForWetMode} from './wet-road.js';
import {dryFogAvailable} from './dry-fog.js';
import {DEFAULT_PREFERENCES,normalizePreferences,readPreferences,writePreferences,qualityProfile} from './preferences.js';
import {assignDrivingKey,DEFAULT_DRIVE_KEYS,DRIVE_ACTION_NAMES,drivingKeyMap,keyTitle} from './drive-keys.js';
import {initPwa} from './pwa.js';
import {bindPhotoCapture,photoFilename} from './photo-capture.js';
import {getVehicle,VEHICLES} from './vehicles.js';
import {createTripStats} from './trip-stats.js';
import {bindTripStatsPanel} from './trip-stats-panel.js';
import {bindRouteShare} from './route-share-panel.js';
import {readGarage,writeGarage,PAINTS,WHEEL_STYLES,selectedPaint,selectedWheels,selectedCabin,wheelOrbit,wheelZoom} from './garage.js';

const by=id=>document.getElementById(id);
const ui=Object.fromEntries(['drive','scene','hud','speed','gear','rpm','distance','trip-time','world-time','surface','tach-fill','menu','pause-menu','unsupported','start','pause','camera','camera-name','headlights','headlight-mode','headlight-status','wipers','wiper-mode','mute','resume','restart','reset-position','exit','retry','touch-wheel','menu-settings','pause-settings','settings-dialog','settings-close','settings-reset','settings-save-status','setting-muted','setting-haptics-row','cabin-alert'].map(id=>[id,by(id)]));
const audio=createAudio(),held=new Set(),contacts=new Map(),gearShifts=makeShiftQueue();
const pedals=Array.from(document.querySelectorAll('[data-input]'));
const turnSignalButtons=[...document.querySelectorAll('[data-turn-signal]')];
const fields=Array.from(document.querySelectorAll('[data-pref]'));
const tabs=Array.from(ui['settings-dialog'].querySelectorAll('[role=tab]'));
const mobile=matchMedia('(pointer:coarse)').matches;
const supportsHaptics=typeof navigator.vibrate==='function'&&mobile;
const store=()=>{try{return window.localStorage;}catch{return null;}};
const tripStats=createTripStats(store,VEHICLES.map(vehicle=>vehicle.id));
window.addEventListener('pagehide',tripStats.flush);
document.addEventListener('visibilitychange',()=>{if(document.hidden)tripStats.flush();});
const getSetting=(k,fb)=>{try{return store()?.getItem('north-drive.'+k)??fb;}catch{return fb;}};
const saveSetting=(k,v)=>{try{store()?.setItem('north-drive.'+k,v);}catch{ /* storage may be disabled */ }};
let prefs=readPreferences(store());
const touchLayout=bindTouchLayout({by,pedals,read:()=>prefs,write:layout=>{
 prefs=normalizePreferences({...prefs,touchLayout:layout});touchLayout.apply();persistPreferences();
}});
let garage=readGarage(store());
let toyotaBody=getSetting('jzx100Body','studio')==='guest'?'guest':'studio';
let car=createCar(garage.vehicle),state='menu',returnState='menu',settingsTrigger=null;
let camera=normalizeCameraView(getSetting('camera','chase')),muted=getSetting('muted','0')==='1';
let view, frameId, last=performance.now(), elapsed=0, accumulator=0, uiLast=-1, audioLast=0, lost=false;
let wheelPointer=null,wheelAim=0,wheelValue=0;
const wheel=ui['touch-wheel'],settings=ui['settings-dialog'];
let keys=drivingKeyMap(prefs.driveKeys),bindTarget=null;
const keybind=by('drive-keys'),keybindStatus=by('keybind-status');
const bindButtons=[...keybind.querySelectorAll('[data-drive-bind]')];
const keyHints=[...document.querySelectorAll('[data-drive-hint]')];
const STEP=1/120,clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const turnLimit=1.99;
const garageIds=['garage-panel','garage-orbit','garage-back','garage-zoom-in','garage-zoom-out','garage-vehicles',
 'garage-body-row','garage-body-style','garage-body-credit','garage-body-status',
 'garage-cabin-row','garage-cabin-style','garage-cabin-credit','garage-cabin-status','garage-color','garage-color-swatch','garage-wheel-style','garage-lights','garage-engine','garage-start','garage-note',
 'garage-model-index','garage-model-name','garage-model-variant','garage-model-drive','garage-model-power','garage-model-weight','menu-garage','menu-car-label','menu-car-drive'];
const g=Object.fromEntries(garageIds.map(id=>[id,by(id)]));
const orbit=g['garage-orbit'],driveLabel={RWD:'Задний',FWD:'Передний',AWD:'Полный'};
const catalogLabels={e34:'BMW E34',priora:'LADA Priora',f90:'BMW F90',jzx100:'Toyota JZX100',w212:'Mercedes W212'};
const baseNote='Кузова собраны по заводским габаритам. Формы и игровые характеристики остаются приближёнными.';
let orbitView={yaw:2.33,pitch:.225,zoom:6.16},orbitPointer=null,lights=false,engine=false,previewCar=car;
for(const info of VEHICLES){
 const b=document.createElement('button');b.type='button';b.dataset.vehicle=info.id;
 b.textContent=catalogLabels[info.id]||info.name;b.setAttribute('aria-label',info.name);
 g['garage-vehicles'].append(b);
}
for(const [id,p] of Object.entries(PAINTS)){
 const opt=document.createElement('option');opt.value=id;opt.textContent=p.name;g['garage-color'].append(opt);
}
for(const [id,rim] of Object.entries(WHEEL_STYLES)){
 const opt=document.createElement('option');opt.value=id;opt.textContent=rim.name;g['garage-wheel-style'].append(opt);
}
const vehicleButtons=[...g['garage-vehicles'].querySelectorAll('[data-vehicle]')];
const selectedInfo=()=>getVehicle(garage.vehicle);
function syncGarage(){
 const info=selectedInfo(), paintId=selectedPaint(garage), selected=PAINTS[paintId], wheelStyle=selectedWheels(garage);
 const ord=VEHICLES.indexOf(info)+1;
 const order=n=>String(n).padStart(2,'0');
 ui.drive.dataset.vehicle=info.id;ui.drive.dataset.paint=paintId;
 ui.drive.dataset.wheelStyle=wheelStyle;
 g['garage-panel'].dataset.vehicle=info.id;g['garage-panel'].dataset.paint=paintId;
 g['garage-panel'].dataset.wheelStyle=wheelStyle;
 g['garage-panel'].dataset.lights=String(lights);g['garage-panel'].dataset.engine=String(engine);
 const guest=info.id==='jzx100'&&toyotaBody==='guest';
 const shownName=guest?'Toyota Mark II JZX100':info.name;
 g['menu-car-label'].textContent=shownName;
 g['menu-car-drive'].textContent=driveLabel[info.drive]+' привод';
 g['garage-model-index'].textContent=order(ord)+' / '+order(VEHICLES.length);
 g['garage-model-name'].textContent=shownName;g['garage-model-variant'].textContent=(guest?'Профиль Tourer V · ':'')+info.variant;
 g['garage-model-drive'].textContent=driveLabel[info.drive];
 g['garage-model-power'].textContent=info.powerHp;g['garage-model-weight'].textContent=info.mass;
 g['garage-body-row'].hidden=info.id!=='jzx100';
 g['garage-body-style'].value=toyotaBody;
 g['garage-body-credit'].hidden=info.id!=='jzx100'||toyotaBody!=='guest';
 if(info.id!=='jzx100'){g['garage-panel'].dataset.body='studio';ui.drive.dataset.body='studio';}
 g['garage-color'].value=paintId;
 g['garage-wheel-style'].value=wheelStyle;
 g['garage-color-swatch'].style.backgroundColor='#'+selected.color.toString(16).padStart(6,'0');
 g['garage-lights'].setAttribute('aria-pressed',String(lights));
 g['garage-engine'].setAttribute('aria-pressed',String(engine));
 for(const b of vehicleButtons)b.setAttribute('aria-pressed',String(b.dataset.vehicle===info.id));
 const cabin=selectedCabin(garage),hasCabin=info.id==='w212';
 g['garage-cabin-row'].hidden=!hasCabin;
 g['garage-cabin-style'].value=cabin;
 g['garage-cabin-credit'].hidden=!hasCabin||cabin!=='peter';
 if(!hasCabin||cabin!=='peter')cabinStatus('studio');
 view?.setVehicle(info.id,selected.color,wheelStyle,toyotaBody,status=>{
   if(garage.vehicle!=='jzx100')return;
   g['garage-panel'].dataset.body=status;ui.drive.dataset.body=status;
   g['garage-body-status'].textContent=status==='loading'?'Загрузка модели…':status==='fallback'?'Модель не загрузилась; показан кузов NORTH DRIVE.':'';
 });
 if(view)view.setCabinOption(cabin,cabinStatus);
 else if(cabin==='peter')cabinStatus('queued');
 audio.setVehicle(info);
}
function cabinStatus(status){
 if(garage.vehicle!=='w212')status='studio';
 ui.drive.dataset.cabin=status;g['garage-panel'].dataset.cabin=status;
 const notes={queued:'Появится в поездке при выборе вида из салона.',loading:'Загружается салон…',
   fallback:'Не удалось загрузить салон. Сейчас используется штатный.'};
 const note=notes[status]||'';
 if(g['garage-cabin-status'].textContent!==note)g['garage-cabin-status'].textContent=note;
 const alert=status==='fallback'?note:'';
 if(ui['cabin-alert'].textContent!==alert)ui['cabin-alert'].textContent=alert;
 ui['cabin-alert'].hidden=!alert;
}
function syncOrbit(){
 orbit.dataset.yaw=orbitView.yaw.toFixed(3);
 orbit.dataset.pitch=orbitView.pitch.toFixed(3);
 orbit.dataset.zoom=orbitView.zoom.toFixed(3);
}
function garageSave(){
 const ok=writeGarage(store(),garage);
 g['garage-note'].textContent=ok?baseNote:baseNote+' Браузер заблокировал сохранение выбора.';
}
function openGarage(){
 if(state!=='menu')return;
 orbitView={yaw:2.33,pitch:.225,zoom:6.16};lights=false;engine=false;
 previewCar=createCar(garage.vehicle);syncOrbit();syncGarage();
 show('garage');g['garage-back'].focus({preventScroll:true});
}
function exitGarage(){
 if(state!=='garage')return;
 engine=false;lights=false;syncGarage();show('menu');
 g['menu-garage'].focus({preventScroll:true});
}
function changeZoom(delta){orbitView=wheelZoom(orbitView,delta);syncOrbit();}
for(const b of vehicleButtons)b.addEventListener('click',()=>{
 if(state!=='garage'||b.dataset.vehicle===garage.vehicle)return;
 garage={...garage,vehicle:b.dataset.vehicle};previewCar=createCar(garage.vehicle);
 syncGarage();garageSave();
});
g['garage-body-style'].addEventListener('change',()=>{
 if(state!=='garage'||garage.vehicle!=='jzx100')return;
 toyotaBody=g['garage-body-style'].value==='guest'?'guest':'studio';saveSetting('jzx100Body',toyotaBody);syncGarage();
});
g['garage-cabin-style'].addEventListener('change',()=>{
 if(state!=='garage'||garage.vehicle!=='w212')return;
 garage={...garage,w212Cabin:g['garage-cabin-style'].value==='peter'?'peter':'studio'};
 syncGarage();garageSave();
});
g['garage-color'].addEventListener('change',()=>{
 const id=g['garage-color'].value;
 if(!Object.hasOwn(PAINTS,id))return;
 garage={...garage,paint:{...garage.paint,[garage.vehicle]:id}};
 syncGarage();garageSave();
});
g['garage-wheel-style'].addEventListener('change',()=>{
 if(state!=='garage')return;
 const id=g['garage-wheel-style'].value;
 if(!Object.hasOwn(WHEEL_STYLES,id))return;
 garage={...garage,wheels:{...garage.wheels,[garage.vehicle]:id}};
 syncGarage();garageSave();
});
g['menu-garage'].addEventListener('click',openGarage);
g['garage-back'].addEventListener('click',exitGarage);
g['garage-zoom-in'].addEventListener('click',()=>changeZoom(-.55));
g['garage-zoom-out'].addEventListener('click',()=>changeZoom(.55));
g['garage-lights'].addEventListener('click',()=>{lights=!lights;syncGarage();});
g['garage-engine'].addEventListener('click',()=>{
 const supported=Boolean(window.AudioContext||window.webkitAudioContext);
 if(!supported){g['garage-note'].textContent='Этот браузер не поддерживает звук мотора.';return;}
 if(!engine&&muted){
   g['garage-note'].textContent='Отключите «Без звука» в разделе «Параметры → Звук», чтобы услышать мотор.';return;
 }
 if(!engine&&(prefs.volume===0||prefs.engine===0)){
   g['garage-note'].textContent='В разделе «Параметры → Звук» проверьте общую громкость и громкость двигателя.';return;
 }
 engine=!engine;g['garage-note'].textContent=baseNote;
 if(engine)audio.unlock();
 syncGarage();audio.setActive(engine);
 if(engine){const info=selectedInfo();audio.update({...previewCar,rpm:info.idleRpm}, {throttle:0},false);}
});
g['garage-start'].addEventListener('click',begin);
orbit.addEventListener('pointerdown',e=>{
 if(e.pointerType==='mouse'&&e.button!==0)return;
 if(orbitPointer)return;
 orbitPointer={id:e.pointerId,x:e.clientX,y:e.clientY};orbit.classList.add('dragging');
 try{orbit.setPointerCapture(e.pointerId);}catch{ /* no capture for synthetic events */ }
});
orbit.addEventListener('pointermove',e=>{
 if(!orbitPointer||e.pointerId!==orbitPointer.id)return;
 orbitView=wheelOrbit(orbitView,e.clientX-orbitPointer.x,e.clientY-orbitPointer.y);
 orbitPointer.x=e.clientX;orbitPointer.y=e.clientY;syncOrbit();
});
for(const t of ['pointerup','pointercancel','lostpointercapture'])orbit.addEventListener(t,e=>{
 if(orbitPointer?.id!==e.pointerId)return;orbitPointer=null;orbit.classList.remove('dragging');
});
orbit.addEventListener('wheel',e=>{e.preventDefault();changeZoom(clamp(e.deltaY*.004,-.55,.55));},{passive:false});
orbit.addEventListener('keydown',e=>{
 if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-'].includes(e.key))return;
 e.preventDefault();
 if(e.key==='+'||e.key==='=')changeZoom(-.39);
 else if(e.key==='-')changeZoom(.39);
 else {orbitView=wheelOrbit(orbitView,e.key==='ArrowLeft'?21:e.key==='ArrowRight'?-21:0,e.key==='ArrowUp'?15:e.key==='ArrowDown'?-15:0);syncOrbit();}
});


function input(){
 const vals=new Set(contacts.values());
 for(const key of held){if(keys[key])vals.add(keys[key]);}
 const digital=+vals.has('right')-+vals.has('left');
 return {throttle:+vals.has('throttle'),brake:+vals.has('brake'),
   steer:clamp(digital+(prefs.touchMode==='wheel'?wheelValue:0),-1,1),
   steeringSensitivity:prefs.steering/100,handbrake:vals.has('handbrake'),stabilityAssist:prefs.stabilityAssist,handlingMode:prefs.handlingMode};
}
function syncPedals(){const p=new Set(contacts.values());for(const button of pedals)button.classList.toggle('active',p.has(button.dataset.input));}
function paintWheel(){wheel.style.setProperty('--wheel-angle',Math.round(wheelValue*114)+'deg');}
function release(){
 held.clear();contacts.clear();gearShifts.clear();syncPedals();
 wheelPointer=null;wheelAim=0;wheelValue=0;wheel.classList.remove('active');paintWheel();
}
function feedback(){if(prefs.haptics&&supportsHaptics){try{navigator.vibrate(12);}catch{ /* browser policy */ }}}
for(const b of pedals){
 b.addEventListener('pointerdown',e=>{
   if(state!=='driving'||(e.pointerType==='mouse'&&e.button!==0)||contacts.has(e.pointerId))return;
   const shift=SHIFT_PEDALS[b.dataset.input];
   if(shift&&prefs.transmission!=='manual')return;
   e.preventDefault();contacts.set(e.pointerId,b.dataset.input);try{b.setPointerCapture(e.pointerId);}catch{ /* synthetic pointer */ }
   if(shift)gearShifts.push(shift);
   feedback();syncPedals();audio.unlock();
 });
 const end=e=>{contacts.delete(e.pointerId);syncPedals();};
 for(const k of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(k,end);
 if(SHIFT_PEDALS[b.dataset.input])b.addEventListener('click',e=>{
   // Accessible keyboard/assistive button activation has no pointer-down.
   if(e.detail===0&&state==='driving'&&prefs.transmission==='manual')gearShifts.push(SHIFT_PEDALS[b.dataset.input]);
 });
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
 ui.camera.dataset.view=camera;ui['camera-name'].textContent=VIEW_LABELS[camera];
 const next=VIEW_LABELS[nextCameraView(camera)],viewLabel='Вид: '+VIEW_LABELS[camera]+'. Следующий вид: '+next+'.';
 ui.camera.title=viewLabel+' (C)';ui.camera.setAttribute('aria-label',viewLabel);
 ui.mute.setAttribute('aria-pressed',String(muted));
 ui.mute.title=(muted?'Включить звук':'Отключить звук')+' (M)';
 ui['setting-muted'].checked=muted;
 audio.setMuted(muted);
}
function refreshKeyBindings(){
 keys=drivingKeyMap(prefs.driveKeys);
 for(const b of bindButtons){
   const action=b.dataset.driveBind,title=keyTitle(prefs.driveKeys[action]),armed=bindTarget===b;
   b.querySelector('kbd').textContent=armed?'Нажмите клавишу':title;
   b.setAttribute('aria-label',DRIVE_ACTION_NAMES[action]+': '+title+(armed?' (ожидание клавиши)':''));
   b.setAttribute('aria-pressed',String(armed));
 }
 for(const hint of keyHints)hint.textContent=keyTitle(prefs.driveKeys[hint.dataset.driveHint]);
}
function cancelKeyBinding(message=''){
 if(!bindTarget)return;
 bindTarget=null;keybindStatus.textContent=message;refreshKeyBindings();
}
function applyPreferences(){
 refreshKeyBindings();
 ui.drive.dataset.quality=prefs.quality;
 ui.drive.dataset.qualityProfile=qualityProfile(prefs.quality,mobile).key;
 ui.drive.dataset.touchMode=prefs.touchMode;
 ui.drive.dataset.showJourney=String(prefs.showJourney);
 ui.drive.dataset.showInstruments=String(prefs.showInstruments);
 touchLayout.apply();
 ui.drive.style.setProperty('--touch-scale',String(prefs.touchSize/100));
 ui.drive.style.setProperty('--touch-glass-alpha',String(prefs.touchOpacity/100));
 const manual=prefs.transmission==='manual';
 ui.drive.dataset.transmission=prefs.transmission;
 ui.drive.dataset.stabilityAssist=String(prefs.stabilityAssist);
 ui.drive.dataset.handlingMode=prefs.handlingMode;
 by('setting-handling-note').textContent=handlingProfile(prefs.handlingMode).description;
 by('touch-shifts').hidden=!manual;by('manual-hints').hidden=!manual;
 ui.gear.title=manual?'Ручное переключение':'Автоматическая коробка';
 ui.drive.dataset.swapSides=String(prefs.swapSides);
 ui.drive.classList.toggle('reduce-motion',prefs.reducedMotion);
 for(const b of pedals)if(b.dataset.input==='left'||b.dataset.input==='right')b.hidden=prefs.touchMode==='wheel';
 wheel.hidden=prefs.touchMode!=='wheel';
 ui['setting-haptics-row'].hidden=!supportsHaptics;
 by('setting-rear-view-mirror').disabled=qualityProfile(prefs.quality,mobile).key==='low';
 view?.setSettings(prefs);
 audio.setLevels(prefs);
 for(const f of fields){
   const value=prefs[f.dataset.pref];
   if(f.type==='checkbox')f.checked=value;else f.value=String(value);
   const out=by('out-'+f.dataset.pref);if(out){out.value=value+'%';f.setAttribute('aria-valuetext',out.value);}
 }
 syncDryFog();
}
function persistPreferences(){
 const saved=writePreferences(store(),prefs);
 const note=saved?'Изменения сохраняются на этом устройстве.':'Браузер не разрешил сохранить параметры после закрытия игры.';
 if(ui['settings-save-status'].textContent!==note)ui['settings-save-status'].textContent=note;
}
const drivingClock=createDrivingClock();
function show(next){
 if(state==='driving'&&next!=='driving')tripStats.flush();
 if(next!=='menu')statsPanel.close(false);
 if(next!==state)routeShare.close(false);
 if(state==='paused'&&next!=='paused')photoCapture.reset();
 drivingClock.reset();
 state=next;ui.drive.dataset.state=state;
 ui.headlights.disabled=state!=='driving';
 for(const el of turnSignalButtons)el.disabled=state!=='driving';
 ui.menu.hidden=state!=='menu'&&!(state==='settings'&&returnState==='menu');
 ui['pause-menu'].hidden=state!=='paused';
 ui.unsupported.hidden=state!=='unsupported';
 g['garage-panel'].hidden=state!=='garage';
 if(state!=='driving'){release();accumulator=0;}
 if(state==='menu')skyClock.endTrip();
 if(state==='menu'||state==='paused')ui.drive.classList.remove('hud-hidden');
 audio.setActive(state==='driving'||(state==='garage'&&engine));
}
const routeSelect=by('season-select');
let season=readSeason(store());
let winterSnow=season==='winter'&&readWinterSnow(store());
// Snow is its own presentation. Keep the underlying winter choice so
// switching snow off restores daylight or the dedicated dusk route.
let winterDusk=season==='winter'&&readWinterDusk(store());
let summerRain=season==='summer'&&readSummerRain(store());
let routeRoad=roadForWetMode(season,summerRain),sharedFog=null;
let wiperMode=normalizeRainWiper(getSetting('wiperMode','auto'));
const selectedRoute=()=>winterSnow?SNOW_ROUTE:winterDusk?DUSK_ROUTE:summerRain?RAIN_ROUTE:season;
const effectiveFog=()=>dryFogAvailable(selectedRoute())&&(sharedFog??prefs.dryFog);
const rainToggle=by('setting-summer-rain'),rainNote=by('setting-summer-rain-note'),summerRainNote=rainNote.textContent;
const snowToggle=by('setting-winter-snow'),snowNote=by('setting-winter-snow-note'),winterSnowNote=snowNote.textContent;
const fogToggle=by('setting-dry-fog'),fogNote=by('setting-dry-fog-note'),fogTag=by('route-fog-tag'),clearFogNote=fogNote.textContent;
function syncDryFog(){
 const available=dryFogAvailable(selectedRoute()),active=effectiveFog();
 fogToggle.disabled=!available;fogToggle.checked=active;
 const precipitation=summerRain?'дождь':winterSnow?'снегопад':null;
 const note=available?clearFogNote:precipitation?
   'Пока идёт '+precipitation+', отдельный туман отключён. Ваш выбор сохранён.':'Для этого варианта действует собственная погода.';
 if(fogNote.textContent!==note)fogNote.textContent=note;
 fogTag.hidden=!active;ui.drive.dataset.dryFog=String(active);
 view?.setDryFog(active);
}
function drawWorldTime(time){
 const clock=ui['world-time'];clock.hidden=time===null;
 if(time!==null){clock.dateTime=wallClockLabel(time);clock.textContent='Время '+clock.dateTime;}
}
const skyClock=bindTimeOfDay({
 checkbox:by('setting-custom-time'),automatic:by('setting-auto-time'),slider:by('setting-time-of-day'),label:by('out-time-of-day'),
 range:by('time-of-day-range'),storage:store,route:selectedRoute,
 onChange:(time,opts)=>{view?.setTimeOfDay(time,opts);drawWorldTime(time);},
 onSave:saved=>{ui['settings-save-status'].textContent=saved?'Изменения сохраняются на этом устройстве.':'Браузер не разрешил сохранить время после закрытия игры.';},
});
let driveHeadlights='auto';
function setDriveHeadlights(mode,announce=false){
 driveHeadlights=mode;
 const {label,short}=DRIVE_HEADLIGHTS[mode],name='Фары: '+label;
 ui.headlights.dataset.mode=mode;ui['headlight-mode'].textContent=short;
 ui.headlights.setAttribute('aria-label',name.replace(/\.$/,'')+'. Сменить режим.');
 ui.headlights.title=name+' (L)';
 ui['headlight-status'].textContent=announce?name:'';
 view?.setDriveHeadlights(mode);
}
function cycleDriveHeadlights(){
 if(state==='driving')setDriveHeadlights(nextDriveHeadlights(driveHeadlights),true);
}
const signalStatus=by('signal-status'),signalText={off:'Поворотники выключены',left:'Левый поворотник включён',
 right:'Правый поворотник включён',hazard:'Аварийная сигнализация включена'};
let signalMode='off',signalSince=0,signalPhase=-1;
function refreshTurnSignals(){
 const mask=turnSignalMask(signalMode,elapsed-signalSince);
 if(mask===signalPhase)return;
 signalPhase=mask;
 for(const el of turnSignalButtons)el.dataset.lit=String(el.dataset.turnSignal==='left'?Boolean(mask&1):
   el.dataset.turnSignal==='right'?Boolean(mask&2):mask===3);
 view?.setTurnSignals(mask);
}
function setTripSignal(mode,announce=false){
 signalMode=mode;signalSince=elapsed;
 for(const el of turnSignalButtons)el.setAttribute('aria-pressed',String(mode===el.dataset.turnSignal));
 signalStatus.textContent=announce?signalText[mode]:'';
 refreshTurnSignals();
}
function chooseTripSignal(mode){
 if(state==='driving')setTripSignal(toggleTurnSignal(signalMode,mode),true);
}
const canWipe=()=>summerRain||winterSnow;
function syncWiperControls(){
 const shown=canWipe();ui.wipers.hidden=!shown;ui.drive.dataset.wipers=shown?wiperMode:'off';
 ui.wipers.dataset.mode=wiperMode;ui['wiper-mode'].textContent=RAIN_WIPER_SHORT[wiperMode];
 ui.wipers.setAttribute('aria-label','Дворники: '+RAIN_WIPER_LABELS[wiperMode]+'. Сменить режим.');
 ui.wipers.title='Дворники: '+RAIN_WIPER_LABELS[wiperMode]+' (E)';
 view?.setWiperMode(wiperMode);
}
function cycleWipers(){
 if(state!=='driving'||!canWipe())return;
 wiperMode=nextRainWiper(wiperMode);saveSetting('wiperMode',wiperMode);syncWiperControls();
}
const routeDescription=by('route-description'),winterDescription=routeDescription.textContent;
function syncRoute(){
 const map=MAPS[season],names=[by('route-hud-name'),by('route-pause-name')],dusk=winterDusk&&!winterSnow;
 routeSelect.value=selectedRoute();ui.drive.dataset.season=season;
 rainToggle.disabled=season!=='summer';rainToggle.checked=summerRain;
 rainNote.textContent=rainToggle.disabled?'Доступно на летней карте «Русская глубинка».':summerRainNote;
 snowToggle.disabled=season!=='winter';snowToggle.checked=winterSnow;
 snowNote.textContent=snowToggle.disabled?'Доступно на зимней карте «Северный лес».':
   winterDusk?'После выключения вернутся обычные сумерки без снегопада на стекле.':winterSnowNote;
 ui.drive.dataset.winterDusk=String(dusk);ui.drive.dataset.summerRain=String(summerRain);
 ui.drive.dataset.winterSnow=String(winterSnow);
 for(const node of names)node.textContent=winterSnow?(node===names[0]?'ЛЕС · СНЕГОПАД':'СЕВЕРНЫЙ ЛЕС · СНЕГОПАД'):
   winterDusk?'СЕВЕРНЫЙ ЛЕС · СУМЕРКИ':summerRain?
   (node===names[0]?'ГЛУБИНКА · ДОЖДЬ':'РУССКАЯ ГЛУБИНКА · ДОЖДЬ'):map.name.toLocaleUpperCase('ru');
 by('route-id').textContent='МАРШРУТ '+map.number;
 by('route-card-number').textContent=map.number;by('route-card-label').textContent=summerRain?'ЛЕТНИЙ МАРШРУТ · ДОЖДЬ':winterSnow?'ЗИМНИЙ МАРШРУТ · СНЕГОПАД':map.label;
 by('route-card-name').textContent=map.name;
 routeDescription.textContent=winterSnow?
   'Снег ложится на стекло в сумерках. Дворники: кнопка рядом с камерой или E.':
   winterDusk?'Синие сумерки в тайге, снег в свете фар.':summerRain?
   'Мокрая дорога, дождь и рабочие дворники. Режим щёток: кнопка рядом с камерой или E.':season==='winter'?winterDescription:map.description;
 view?.setSeason(season);view?.setWinterDusk(dusk);view?.setWinterSnow(winterSnow);view?.setSummerRain(summerRain);syncDryFog();syncWiperControls();skyClock.refresh();
}
// Update the weather while the trip is paused, not through the route picker.
function bindWeatherToggle(toggle,forSeason,current,set){
 toggle.addEventListener('change',()=>{
   if(state!=='settings'||season!==forSeason){toggle.checked=current();return;}
   const saved=set(toggle.checked);
   syncRoute();
   ui['settings-save-status'].textContent=saved?'Изменения сохраняются на этом устройстве.':'Погода изменена, но браузер не разрешил сохранить её после закрытия игры.';
 });
}
bindWeatherToggle(rainToggle,'summer',()=>summerRain,on=>{
 summerRain=on;
 routeRoad=roadForWetMode(season,summerRain);
 return writeSummerRain(store(),on);
});
bindWeatherToggle(snowToggle,'winter',()=>winterSnow,on=>{
 winterSnow=on;
 return writeWinterSnow(store(),on);
});
routeSelect.addEventListener('change',()=>{
 if(state!=='menu'){routeSelect.value=selectedRoute();return;}
 winterSnow=routeSelect.value===SNOW_ROUTE;summerRain=routeSelect.value===RAIN_ROUTE;
 winterDusk=routeSelect.value===DUSK_ROUTE||(winterSnow&&readWinterDusk(store()));
 season=summerRain?'summer':normalizeSeason(routeSelect.value);routeRoad=roadForWetMode(season,summerRain);
 if(season==='winter'){
   if(!winterSnow)writeWinterDusk(store(),winterDusk);
   writeWinterSnow(store(),winterSnow);
 }
 else writeSummerRain(store(),summerRain);
 sharedFog=null;writeSeason(store(),season);previewRoute();
});
function previewRoute(){
 car=createCar(garage.vehicle);car.surface=routeRoad(0).surface;
 syncRoute();drawHud();
}
function applySharedRoute({route,fog}){
 // Only this open session changes. The recipient's preferences are not
 // written, including when a link overrides the currently saved fog.
 winterSnow=route===SNOW_ROUTE;summerRain=route===RAIN_ROUTE;
 winterDusk=route===DUSK_ROUTE||(winterSnow&&readWinterDusk(store()));
 season=summerRain?'summer':normalizeSeason(route);
 routeRoad=roadForWetMode(season,summerRain);sharedFog=fog;
 previewRoute();ui.start.focus({preventScroll:true});
}
function begin(){
 engine=false;lights=false;syncGarage();car=createCar(garage.vehicle);car.surface=routeRoad(0).surface;uiLast=-1;
 setTripSignal('off');setDriveHeadlights('auto');view?.resetWindshield();skyClock.beginTrip();
 audio.unlock();show('driving');
 if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
 drawHud();
}
function pause(){
 if(state==='driving'){show('paused');ui.resume.focus({preventScroll:true});}
 else if(state==='paused'){audio.unlock();show('driving');ui.resume.blur();}
}
function toggleCamera(){camera=nextCameraView(camera);if(camera!=='cockpit')audio.stopWipers();saveSetting('camera',camera);syncView();}
function setMute(next){
 muted=next;saveSetting('muted',muted?'1':'0');syncView();
}
function toggleMute(){
 if(muted)audio.unlock();
 setMute(!muted);
}

function activeTab(tab,focus=false){
 if(tab.id!=='tab-controls')cancelKeyBinding();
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
 cancelKeyBinding();
 skyClock.commit();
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
 cancelKeyBinding();keybindStatus.textContent='';
 release();sharedFog=null;prefs={...DEFAULT_PREFERENCES};applyPreferences();setMute(false);skyClock.reset();persistPreferences();
});
keybind.addEventListener('toggle',()=>{if(!keybind.open)cancelKeyBinding();});
by('keybind-reset').addEventListener('click',()=>{
 cancelKeyBinding();release();
 prefs={...prefs,driveKeys:DEFAULT_DRIVE_KEYS};
 applyPreferences();persistPreferences();
 keybindStatus.textContent='Восстановлены стандартные клавиши.';
});
for(const button of bindButtons){
 button.addEventListener('click',()=>{
   if(state!=='settings'||!keybind.open)return;
   if(bindTarget===button){cancelKeyBinding('Назначение отменено.');return;}
   button.focus({preventScroll:true});bindTarget=button;
   keybindStatus.textContent='Нажмите новую клавишу. Esc — отмена.';
   refreshKeyBindings();
 });
 button.addEventListener('blur',()=>{if(bindTarget===button)cancelKeyBinding();});
 button.addEventListener('keydown',e=>{
   if(state!=='settings'||bindTarget!==button)return;
   if(e.key==='Tab'){cancelKeyBinding();return;}
   if(e.key==='Escape'){
     e.preventDefault();e.stopPropagation();cancelKeyBinding('Назначение отменено.');return;
   }
   // Do not swallow OS/browser shortcuts even while capture is waiting.
   if(!e.altKey&&!e.ctrlKey&&!e.metaKey){e.preventDefault();e.stopPropagation();}
   if(e.repeat)return;
   const action=button.dataset.driveBind;
   const result=assignDrivingKey(prefs.driveKeys,action,e);
   if(result.error){keybindStatus.textContent=result.error;return;}
   cancelKeyBinding();release();
   prefs={...prefs,driveKeys:result.keys};applyPreferences();persistPreferences();
   keybindStatus.textContent=DRIVE_ACTION_NAMES[action]+': '+keyTitle(result.keys[action])+'.';
 });
}
ui['setting-muted'].addEventListener('change',e=>setMute(e.currentTarget.checked));
for(const f of fields)f.addEventListener('input',()=>{
 const key=f.dataset.pref,value=f.type==='checkbox'?f.checked:f.type==='range'?f.valueAsNumber:f.value;
 if(key==='dryFog'){if(f.disabled)return;sharedFog=null;}
 if(key==='touchMode'||key==='swapSides'||key==='transmission')release();
 prefs=normalizePreferences({...prefs,[key]:value});applyPreferences();persistPreferences();
});
ui.start.addEventListener('click',begin);
ui.pause.addEventListener('click',pause);
ui.resume.addEventListener('click',pause);
// Use the existing, temporary H mode; the saved per-panel choices stay intact.
// Enter via Pause so a sixth top-bar tool never covers the road on short screens.
by('hud-minimal').addEventListener('click',()=>{
 if(state!=='paused')return;
 pause();ui.drive.classList.add('hud-hidden');
 by('hud-restore').focus({preventScroll:true});
});
by('hud-restore').addEventListener('click',()=>{
 if(state!=='driving')return;
 ui.drive.classList.remove('hud-hidden');ui.pause.focus({preventScroll:true});
});
ui.restart.addEventListener('click',begin);
ui.exit.addEventListener('click',()=>{car=createCar(garage.vehicle);show('menu');ui.start.focus({preventScroll:true});});
ui['reset-position'].addEventListener('click',()=>{resetCar(car,routeRoad(car.s));drawHud();pause();});
ui.camera.addEventListener('click',toggleCamera);
ui.wipers.addEventListener('click',cycleWipers);
ui.headlights.addEventListener('click',cycleDriveHeadlights);
for(const el of turnSignalButtons)el.addEventListener('click',()=>chooseTripSignal(el.dataset.turnSignal));
ui.mute.addEventListener('click',toggleMute);
ui.retry.addEventListener('click',()=>location.reload());
const statsPanel=bindTripStatsPanel({dialog:by('stats-dialog'),trigger:by('menu-stats'),closeButton:by('stats-close'),
 rows:by('vehicle-stats'),status:by('stats-note'),menu:ui.menu,vehicles:VEHICLES,stats:tripStats,canOpen:()=>state==='menu'});
const routeShare=bindRouteShare({
 dialog:by('route-share-dialog'),triggers:[by('menu-share-route'),by('pause-share-route')],
 closeButton:by('route-share-close'),title:by('route-share-title'),field:by('route-share-link'),
 copy:by('route-share-copy'),system:by('route-share-system'),status:by('route-share-status'),
 incoming:by('route-incoming'),incomingTitle:by('route-incoming-title'),accept:by('route-accept'),
 snapshot:()=>({route:selectedRoute(),fog:effectiveFog()}),canShare:()=>state==='menu'||state==='paused',
 canApply:()=>state==='menu',onApply:applySharedRoute,
});
const photoCapture=bindPhotoCapture({canvas:ui.scene,button:by('save-photo'),status:by('photo-status'),preview:by('photo-preview'),
 canCapture:()=>state==='paused'&&!lost,redraw:()=>view?.redrawLastRoadFrame(),filename:()=>photoFilename(car.vehicleId,camera)});

window.addEventListener('keydown',e=>{
 if(routeShare.handleKey(e))return;
 const shift=SHIFT_KEYS[e.code];
 if(shift&&state==='driving'&&prefs.transmission==='manual'&&!e.metaKey&&!e.altKey){
   // Ctrl reports ctrlKey=true on its own keydown.
   e.preventDefault();if(pressDrivingKey(held,e))gearShifts.push(shift);return;
 }
 if(e.ctrlKey||e.metaKey||e.altKey||state==='unsupported')return;
 if(state==='settings'){if(e.key==='Escape'&&typeof settings.showModal!=='function')closeSettings();return;}
 if(state==='garage'){if(e.key==='Escape'){e.preventDefault();exitGarage();}return;}
 if(state==='menu')return;
 if(state==='driving'&&!e.shiftKey&&!e.isComposing&&Object.hasOwn(SIGNAL_KEYS,e.code)){
   e.preventDefault();if(!e.repeat)chooseTripSignal(SIGNAL_KEYS[e.code]);return;
 }
 if((keys[e.code]&&state==='driving')||(state==='driving'&&(e.code==='KeyL'||(e.code==='KeyE'&&canWipe())))||['Escape','KeyC','KeyM','KeyR','KeyH'].includes(e.code)){
   e.preventDefault();
   if(keys[e.code]&&state==='driving'){if(pressDrivingKey(held,e))audio.unlock();return;}
   if(e.repeat)return;
   if(e.code==='Escape')pause();
   if(state!=='driving')return;
   if(e.code==='KeyC')toggleCamera();
   if(e.code==='KeyE')cycleWipers();
   if(e.code==='KeyL')cycleDriveHeadlights();
   if(e.code==='KeyM')toggleMute();
   if(e.code==='KeyR'){gearShifts.clear();resetCar(car,routeRoad(car.s));drawHud();}
   if(e.code==='KeyH')ui.drive.classList.toggle('hud-hidden');
 }
});
window.addEventListener('keyup',e=>{held.delete(e.code);});
bindDriveInterruptions(window,document,()=>{
 // Do not steal focus from the destination window. Getting focus back is
 // not consent to unpause; the driver's Resume button/Escape still works.
 cancelKeyBinding();
 if(state==='driving')show('paused');else release();
 if(state==='garage'&&engine){engine=false;syncGarage();audio.setActive(false);}
});
const graphicsTitle=by('graphics-message-title'),graphicsDetail=by('graphics-message-detail');
const graphicsInitial=[graphicsTitle.textContent,graphicsDetail.textContent,ui.retry.textContent];
function suspendGraphics(){
 const target=restoreGraphicsState(state,returnState);
 if(state==='settings')closeSettings();
 if(state==='garage'){
   if(orbitPointer){orbitPointer=null;orbit.classList.remove('dragging');}
   if(engine){engine=false;syncGarage();}
 }
 lost=true;cancelAnimationFrame(frameId);
 graphicsTitle.textContent='Графика временно прервана';
 graphicsDetail.textContent=target==='paused'
   ?'Ждём восстановления 3D. Перезагрузка завершит текущую поездку.'
   :'Ждём восстановления 3D. Можно подождать или перезагрузить игру.';
 ui.retry.textContent='ПЕРЕЗАГРУЗИТЬ';
 show('unsupported');
 return target;
}
function resumeGraphics(target){
 lost=false;last=performance.now();accumulator=0;
 [graphicsTitle.textContent,graphicsDetail.textContent,ui.retry.textContent]=graphicsInitial;
 show(target);
 if(document.hasFocus()){
   ({paused:ui.resume,garage:g['garage-back'],menu:ui.start})[target]?.focus({preventScroll:true});
 }
 frameId=requestAnimationFrame(loop);
}
const km=new Intl.NumberFormat('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2});
const names={ice:'ЛЁД',asphalt:'АСФАЛЬТ',snow:'СНЕГ',grass:'ТРАВА'};
function drawHud(){
 ui.speed.textContent=String(Math.round(car.speed));
 ui.gear.textContent=car.gear<0?'R':String(car.gear);
 ui.rpm.textContent=String(Math.round(car.rpm/10)*10);
 ui.surface.textContent=names[car.surface]||'СНЕГ';
 ui.distance.textContent=km.format(car.distance/1000);
 const seconds=Math.floor(car.time);
 const part=n=>String(n).padStart(2,'0');
 ui['trip-time'].textContent=(seconds>=3600?part(Math.floor(seconds/3600))+':':'')+part(Math.floor(seconds/60)%60)+':'+part(seconds%60);
 ui['tach-fill'].style.transform='scaleX('+Math.min(1,car.rpm/getVehicle(car.vehicleId).redline)+')';
}
function loop(now){
 if(lost)return;
 const dt=Math.max(0,Math.min((now-last)/1000,.080));last=now;
 if(state==='menu'||state==='driving'||state==='garage')elapsed+=dt;
 if(state==='driving'){
   if(!wheelPointer&&wheelValue){wheelValue*=Math.exp(-dt*12);if(Math.abs(wheelValue)<.005)wheelValue=0;paintWheel();}
   const a=input(),manual=prefs.transmission==='manual';accumulator+=dt;
   if(manual)a.transmission='manual';
   while(accumulator>=STEP){
     if(manual)a.shift=gearShifts.take(car.shiftTime>STEP);
     const before=car.distance;
     stepCar(car,a,STEP,routeRoad(car.s));accumulator-=STEP;
     tripStats.record(car.vehicleId,car.distance-before,car.speed);
   }
   tripStats.checkpoint(now);
   skyClock.advance(drivingClock.delta(now,!document.hidden));
   refreshTurnSignals();
   if(elapsed-uiLast>.050){drawHud();uiLast=elapsed;}
   if(elapsed-audioLast>.035){audio.update(car,a,camera==='cockpit',summerRain?RAIN_LEVEL:0);audioLast=elapsed;}
 }
 if(state==='garage'&&engine&&elapsed-audioLast>.05){
   const info=selectedInfo();audio.update({...previewCar,rpm:info.idleRpm+Math.sin(elapsed*2.7)*16}, {throttle:0},false);audioLast=elapsed;
 }
 try {view.frame(car,camera,elapsed,dt,state==='menu'||(state==='settings'&&returnState==='menu'),state==='garage'?{...orbitView,lights}:null,state==='driving');}
 catch(e){console.error(e);if(state==='settings')closeSettings();show('unsupported');return;}
 frameId=requestAnimationFrame(loop);
}
syncView();applyPreferences();syncGarage();syncOrbit();car.surface=routeRoad(0).surface;syncRoute();drawHud();drawWorldTime(skyClock.current());initPwa();initFullscreen();
try {
 view=createView(ui.scene,{...prefs,season,winterDusk:winterDusk&&!winterSnow,winterSnow,summerRain,wiperMode,timeOfDay:skyClock.minutes(),
   onWiperEdge:(edge,weather)=>audio.wiperStroke(edge,state==='driving'&&camera==='cockpit',weather)});
 bindWebGLRecovery(ui.scene,{suspend:suspendGraphics,restore:resumeGraphics});
 syncGarage();frameId=requestAnimationFrame(loop);
}
catch(e){console.error(e);show('unsupported');}
