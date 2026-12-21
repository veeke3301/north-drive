/*
 Stage 3 game settings and control modes against a production subpath.
 npm install --prefix /tmp/nd-qa-tools puppeteer-core @sparticuz/chromium
 QA_DEPS=/tmp/nd-qa-tools QA_SCREENSHOTS=/tmp node scripts/settings-browser-smoke.mjs http://127.0.0.1:4173/north-drive/
*/
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { mkdir } from 'node:fs/promises';

const requireQA = createRequire(resolve(process.env.QA_DEPS ?? '/tmp/nd-qa-tools', 'package.json'));
const use = async name => (await import(pathToFileURL(requireQA.resolve(name)).href)).default;
const [puppeteer, chromium] = await Promise.all(['puppeteer-core','@sparticuz/chromium'].map(use));
const url = process.argv[2] ?? 'http://127.0.0.1:4173/';
const screenshots = process.env.QA_SCREENSHOTS;
if(screenshots)await mkdir(screenshots,{recursive:true});
const browser = await puppeteer.launch({executablePath:await chromium.executablePath(),args:[...chromium.args,'--enable-unsafe-swiftshader']});
const value=(p, sel)=>p.$eval(sel,e=>e.value);
const checked=(p,sel)=>p.$eval(sel,e=>e.checked);
const state=p=>p.$eval('#drive',e=>e.dataset.state);
const canvasWidth=p=>p.$eval('#scene',c=>c.width);
const selection = (p,id)=>p.$eval(id,e=>e.getAttribute('aria-selected'));
const prefKey='north-drive.preferences.v1';
const settingRoot='#settings-dialog';
const waitDraws=(p,timeout=30000)=>p.waitForFunction(()=>window.__ndSettings?.draws>24,{timeout,polling:150});
const visible=(p,sel)=>p.waitForSelector(sel,{visible:true,timeout:20000});
const hidden=(p,sel)=>p.waitForSelector(sel,{hidden:true,timeout:20000});
const ready=async p=>{await visible(p,'#start');await waitDraws(p);};
const prefs=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),prefKey);

async function shot(p,filename){
  if(!screenshots)return;
  await waitDraws(p);
  await p.screenshot({path:resolve(screenshots,filename+'.png')});
}
async function setRange(p,selector,n){
  const [min,step]=await p.$eval(selector,e=>[Number(e.min),Number(e.step)]);
  await p.focus(selector);
  await p.keyboard.press('Home');
  for(let i=0;i<Math.round((n-min)/step);i++)await p.keyboard.press('ArrowRight');
  assert.equal(Number(await value(p,selector)),n);
}
async function openSettings(p,selector){
  await visible(p,selector);
  await p.click(selector);
  await visible(p,settingRoot);
  assert.equal(await p.$eval(settingRoot,e=>e.open),true);
}
async function watch(p){
  await p.evaluateOnNewDocument(()=>{
    const state=window.__ndSettings={draws:0,volumeTargets:[],mixTargets:[],audio:[],pointers:[]};
    for (const name of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']) {
      const current=WebGL2RenderingContext.prototype[name];
      WebGL2RenderingContext.prototype[name]=function(...args){
        state.draws++;
        return current.apply(this,args);
      };
    }
    const audio=window.AudioContext||window.webkitAudioContext;
    if(audio){
      const ctxGain=audio.prototype.createGain;
      const ids=new WeakMap(),gains=new WeakMap();
      audio.prototype.createGain=function(...args){
        const result=ctxGain.apply(this,args);
        const i=gains.get(this)??0;gains.set(this,i+1);ids.set(result.gain,i);
        if(i===0)state.audio.push(this);
        return result;
      };
      const target=AudioParam.prototype.setTargetAtTime;
      AudioParam.prototype.setTargetAtTime=function(volume,...args){
        const id=ids.get(this);
        if(id===0)state.volumeTargets.push(volume);
        if(id===1||id===2)state.mixTargets.push({id,volume});
        return target.call(this,volume,...args);
      };
    }
    document.addEventListener('pointerdown',e=>{
      const target=e.target?.closest?.('#touch-wheel,[data-input]');
      if(target)state.pointers.push({id:e.pointerId,name:target.dataset.input??'wheel',trusted:e.isTrusted,type:e.pointerType});
    },true);
  });
}
try{
  const desktop=await browser.newPage(), desktopErrors=[];
  await desktop.setViewport({width:1100,height:640,deviceScaleFactor:1});
  await desktop.setCacheEnabled(false);
  await watch(desktop);
  desktop.on('pageerror',e=>desktopErrors.push(e.message));
  await desktop.goto(url,{waitUntil:'domcontentloaded'});
  await ready(desktop);
  await shot(desktop,'desktop-menu');
  await openSettings(desktop,'#menu-settings');
  assert.equal(await selection(desktop,'#tab-graphics'),'true');
  await shot(desktop,'desktop-settings-graphics');
  await desktop.select('#setting-quality','high');
  await desktop.waitForFunction(()=>{const c=document.querySelector('#scene');return c.width>=c.clientWidth*.96;},{timeout:10000});
  const high=await canvasWidth(desktop);
  await desktop.select('#setting-quality','low');
  await desktop.waitForFunction(v=>document.querySelector('#scene')?.width < v*0.81,{timeout:10000},high);
  const low=await canvasWidth(desktop);
  assert.ok(low<high);
  if(!await checked(desktop,'#setting-reduced-motion'))await desktop.click('#setting-reduced-motion');
  assert.equal(await checked(desktop,'#setting-reduced-motion'),true);
  await desktop.focus('#tab-graphics');
  await desktop.keyboard.press('ArrowRight');
  assert.equal(await selection(desktop,'#tab-audio'),'true','tab keyboard navigation');
  await setRange(desktop,'#setting-volume',35);
  await setRange(desktop,'#setting-engine',65);
  await setRange(desktop,'#setting-environment',25);
  await shot(desktop,'desktop-settings-audio');
  await desktop.click('#tab-controls');
  await setRange(desktop,'#setting-steering',120);
  assert.equal((await prefs(desktop)).steering,120);
  await desktop.click('#settings-close');
  await hidden(desktop,settingRoot);
  assert.equal(await state(desktop),'menu');
  await desktop.click('#start');
  assert.equal(await state(desktop),'driving');
  await desktop.waitForFunction(()=>window.__ndSettings?.audio.some(c=>c.state==='running'),{timeout:10000});
  const targets=await desktop.evaluate(()=>window.__ndSettings.volumeTargets);
  assert.ok(targets.some(v=>Math.abs(v-.77*.35)<.03),'changing volume affects the live WebAudio master gain');
  await desktop.click('#pause');
  await openSettings(desktop,'#pause-settings');
  await desktop.click('#tab-audio');
  await setRange(desktop,'#setting-engine',60);
  await setRange(desktop,'#setting-environment',20);
  const mixes=await desktop.evaluate(()=>window.__ndSettings.mixTargets);
  assert.ok(mixes.some(({id,volume})=>id===1&&Math.abs(volume-.6)<0.02),'engine slider changes engine gain');
  assert.ok(mixes.some(({id,volume})=>id===2&&Math.abs(volume-.2)<0.02),'road & wind slider changes separate ambience gain');
  await setRange(desktop,'#setting-engine',65);
  await setRange(desktop,'#setting-environment',25);
  await desktop.click('#settings-close');
  await desktop.click('#resume');
  await shot(desktop,'desktop-chase');
  await desktop.click('#camera');
  await shot(desktop,'desktop-cockpit');
  await desktop.click('#pause');
  await openSettings(desktop,'#pause-settings');
  const frozen=await desktop.$eval('#speed',e=>e.textContent);
  await desktop.keyboard.press('Escape');
  await hidden(desktop,settingRoot);
  assert.equal(await state(desktop),'paused','closing settings does not resume a paused drive');
  assert.equal(await desktop.$eval('#speed',e=>e.textContent),frozen);
  await desktop.click('#resume');
  assert.equal(await state(desktop),'driving');
  await desktop.reload({waitUntil:'domcontentloaded'});
  await ready(desktop);
  await openSettings(desktop,'#menu-settings');
  assert.equal(await value(desktop,'#setting-quality'),'low');
  assert.equal(await checked(desktop,'#setting-reduced-motion'),true);
  await desktop.click('#tab-audio');
  assert.equal(await value(desktop,'#setting-volume'),'35');
  assert.equal(await value(desktop,'#setting-engine'),'65');
  assert.equal(await value(desktop,'#setting-environment'),'25');
  await desktop.click('#tab-controls');
  assert.equal(await value(desktop,'#setting-steering'),'120');
  await desktop.click('#settings-reset');
  const restored=(await prefs(desktop))??{quality:'auto',volume:100,steering:100,reducedMotion:false};
  assert.equal(restored.quality,'auto');
  assert.equal(restored.volume,100);
  assert.equal(restored.steering,100);
  assert.equal(restored.reducedMotion,false);
  if(await selection(desktop,'#tab-controls')!=='true')await desktop.click('#tab-controls');
  assert.equal(await value(desktop,'#setting-steering'),'100');
  // Camera preference may be separate from the settings schema; clear this temporary test profile.
  await desktop.evaluate(()=>localStorage.clear());
  assert.deepEqual(desktopErrors,[]);
  console.log('desktop settings passed',JSON.stringify({high,low,targets}));
  await desktop.close();

  const mobile=await browser.newPage(), mobileErrors=[];
  await mobile.setViewport({width:740,height:390,deviceScaleFactor:1,hasTouch:true,isMobile:true,isLandscape:true});
  await mobile.setCacheEnabled(false);
  await watch(mobile);
  mobile.on('pageerror',e=>mobileErrors.push(e.message));
  await mobile.goto(url,{waitUntil:'domcontentloaded'});
  await ready(mobile);
  await shot(mobile,'mobile-menu');
  await openSettings(mobile,'#menu-settings');
  await mobile.click('#tab-controls');
  await mobile.select('#setting-touch-mode','wheel');
  if(!await checked(mobile,'#setting-swap-sides'))await mobile.click('#setting-swap-sides');
  await shot(mobile,'mobile-settings-controls');
  await mobile.click('#settings-close');
  await mobile.tap('#start');
  const [wheel,gas,hand]=await Promise.all([
    visible(mobile,'#touch-wheel'),visible(mobile,'[data-input=throttle]'),visible(mobile,'[data-input=handbrake]')
  ]);
  assert.equal(await mobile.evaluate(()=>Boolean(document.querySelector('[data-input=left]')?.getClientRects().length)),false,'wheel replaces direction buttons');
  const [w,g,h]=await Promise.all([wheel.clickablePoint(),gas.clickablePoint(),hand.clickablePoint()]);
  assert.ok(g.x<w.x,'swap sides actually places gas to the left of wheel');
  await shot(mobile,'mobile-chase-wheel');
  const input=await mobile.createCDPSession();
  const touch=(type,points)=>input.send('Input.dispatchTouchEvent',{type,touchPoints:points});
  const start=[{x:w.x,y:w.y,id:1},{x:g.x,y:g.y,id:2}];
  await touch('touchStart',start);
  await touch('touchMove',[{...start[0],x:w.x+48},start[1]]);
  await mobile.waitForFunction(()=>Math.abs(Number.parseFloat(document.querySelector('#touch-wheel')?.style.getPropertyValue('--wheel-angle')))>=20,{timeout:10000});
  await mobile.waitForFunction(()=>Number(document.querySelector('#speed')?.textContent)>=5,{timeout:25000,polling:150});
  await touch('touchStart',[{...start[0],x:w.x+48},start[1],{x:h.x,y:h.y,id:3}]);
  await mobile.waitForFunction(()=>document.querySelector('[data-input=throttle]')?.classList.contains('active') && document.querySelector('[data-input=handbrake]')?.classList.contains('active'),{timeout:10000});
  const touches=await mobile.evaluate(()=>window.__ndSettings.pointers);
  for(const name of ['wheel','throttle','handbrake'])assert.ok(touches.some(e=>e.name===name&&e.trusted&&e.type==='touch'),name+' receives real touch while others are held');
  await touch('touchEnd',[]);
  await mobile.waitForFunction(()=>document.querySelectorAll('.pedal.active').length===0&&document.querySelector('#touch-wheel')?.style.getPropertyValue('--wheel-angle')==='0deg',{timeout:10000});
  await mobile.reload({waitUntil:'domcontentloaded'});
  await ready(mobile);
  await openSettings(mobile,'#menu-settings');
  await mobile.click('#tab-controls');
  assert.equal(await value(mobile,'#setting-touch-mode'),'wheel');
  assert.equal(await checked(mobile,'#setting-swap-sides'),true);
  await mobile.setViewport({width:390,height:740,deviceScaleFactor:1,hasTouch:true,isMobile:true,isLandscape:false});
  await visible(mobile,'#settings-close');
  await mobile.click('#settings-close');
  await hidden(mobile,settingRoot);
  assert.deepEqual(mobileErrors,[]);
  console.log('mobile wheel, layout, persistence and portrait controls passed',JSON.stringify(touches));
  await mobile.close();
}finally{await browser.close();}
