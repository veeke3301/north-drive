/*
  Run against Vite preview or a static dist server:
  QA_DEPS=/tmp/nd-qa-tools QA_SCREENSHOTS=/tmp/touch-proof QA_SAFE=1 QA_WORLD=1 \
  node scripts/touch-appearance-smoke.mjs http://127.0.0.1:4173/ portrait
  Profiles: portrait, landscape, short. Requires Puppeteer and Chromium.
*/
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const rq=createRequire(resolve(process.env.QA_DEPS??'/tmp/nd-qa-tools','package.json'));
const use=async n=>(await import(pathToFileURL(rq.resolve(n)).href)).default;
const [p,chrom]=await Promise.all(['puppeteer-core','@sparticuz/chromium'].map(use));
const url=process.argv[2]||'http://127.0.0.1:4173/',which=process.argv[3]||'portrait',output=process.env.QA_SCREENSHOTS;
assert.ok(['portrait','landscape','short'].includes(which));
if(output)await mkdir(output,{recursive:true});
const [w,h]=which==='portrait'?[320,568]:which==='short'?[568,260]:[667,375];
const b=await p.launch({executablePath:await chrom.executablePath(),args:[...chrom.args,'--enable-unsafe-swiftshader']});
const page=await b.newPage(),error=[];page.on('pageerror',e=>error.push(e.message));
const boxes=await page.createCDPSession(); const safe=w<h?{top:44,bottom:34,left:5,right:12}:{top:0,bottom:21,left:30,right:35};
await page.setViewport({width:w,height:h,isMobile:true,hasTouch:true,deviceScaleFactor:1,isLandscape:w>h});
if(process.env.QA_SAFE==='1')await boxes.send('Emulation.setSafeAreaInsetsOverride',{insets:safe});
await page.evaluateOnNewDocument(()=>{
 if(window.top!==window)return;
 const key='north-drive.preferences.v1';
 if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify({quality:'low',reducedMotion:true}));
 window.qaTouches=[];
 for(const name of ['pointerdown','pointercancel'])document.addEventListener(name,e=>{
  const target=e.target.closest?.('[data-input],#touch-wheel');
  if(target)window.qaTouches.push({name,id:e.pointerId,isTrusted:e.isTrusted,type:e.pointerType,key:target.dataset.input??'wheel'});
 },true);
});
const wait=(fn,...args)=>page.waitForFunction(fn,{timeout:85000,polling:150},...args);
const state=s=>wait(v=>document.querySelector('#drive').dataset.state===v,s);
const ready=s=>page.waitForSelector(s,{visible:true,timeout:85000});
const point=async(s,frac=.5)=>{await ready(s);return page.$eval(s,(e,f)=>{e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect(),x=r.left+r.width*f,y=r.top+r.height/2;return {x,y,hit:e.contains(document.elementFromPoint(x,y))};},frac);};
const tap=async(s,frac)=>{const a=await point(s,frac);assert.ok(a.hit,s+': '+JSON.stringify(a));await page.touchscreen.tap(a.x,a.y);};
const prefs=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('north-drive.preferences.v1')));
const settings=async(from='menu',world=false)=>{if(from==='pause')await tap('#pause');await tap('#'+from+'-settings');await state('settings');if(world)await tap('#setting-custom-time');await tap('#tab-controls');};
const drive=async(from='menu')=>{await tap('#settings-close');await state(from==='pause'?'paused':'menu');await tap(from==='pause'?'#resume':'#start');await state('driving');};
const range=async(s,v,side)=>{await tap('#setting-touch-'+s,side?0.98:0.02);assert.equal(await page.$eval('#setting-touch-'+s,e=>+e.value),v);};
const rects=()=>page.evaluate(()=>{
 const get=e=>{const {x,y,width,height}=e.getBoundingClientRect(),a=getComputedStyle(e),skin=getComputedStyle(e,'::before');const t=e.matches('button')?document.createRange():null;t?.selectNodeContents(e);const text=t?.getBoundingClientRect().width??0;return {x,y,width,height,text,color:a.color,fill:a.opacity,glass:+skin.opacity,transform:skin.transform,bg:skin.backgroundImage,hit:e.contains(document.elementFromPoint(x+width/2,y+height/2))};};
 return {controls:Object.fromEntries([...document.querySelectorAll('#touch-controls button,#touch-wheel')].filter(e=>e.checkVisibility()).map(e=>[e.dataset.input??'wheel',get(e)])),hud:Object.fromEntries(['#instruments','.journey','.tools'].map(s=>[s,get(document.querySelector(s))]))};
});
const clash=(a,b)=>a.x+a.width>b.x+.05&&b.x+b.width>a.x+.05&&a.y+a.height>b.y+.05&&b.y+b.height>a.y+.05;
const layout=async alpha=>{const {controls,hud}=await rects();const es=Object.entries(controls);assert.ok(es.length>=3);for(const [k,r] of es){assert.ok(r.width>=44&&r.height>=44&&r.x>=0&&r.y>=0&&r.x+r.width<=w&&r.y+r.height<=h&&r.hit,k+' '+JSON.stringify(r));assert.ok(r.text<=r.width-2,k+' clipped text');assert.equal(r.fill,'1');assert.equal(r.glass,alpha);assert.notEqual(r.bg,'none');for(const [l,s] of es)if(k!==l)assert.ok(!clash(r,s),k+' overlaps '+l);for(const [l,s] of Object.entries(hud))assert.ok(!clash(r,s),k+' overlaps '+l);}
 for(const s of ['.journey','.tools'])assert.ok(!clash(hud['#instruments'],hud[s]),'instruments overlap '+s+' '+JSON.stringify([hud['#instruments'],hud[s]]));return controls;};
const selector=k=>k==='wheel'?'#touch-wheel':'[data-input='+k+']';
const press=async keys=>{const saved=(await rects()).controls;const points=[];for(const [i,k] of keys.entries()){const {x,y,hit}=await point(selector(k));assert.ok(hit);points.push({x,y,id:i+1});}
 await boxes.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points});
 if(keys.includes('wheel')){await boxes.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...points[0],x:points[0].x+24},...points.slice(1)]});await wait(()=>Math.abs(parseFloat(document.querySelector('#touch-wheel').style.getPropertyValue('--wheel-angle')))>10);}
 await wait(ss=>ss.every(s=>document.querySelector(s).classList.contains('active')),keys.map(selector));
 const held=(await rects()).controls;for(const k of keys){assert.equal(held[k].width,saved[k].width);assert.equal(held[k].height,saved[k].height);assert.equal(held[k].fill,'1');assert.equal(held[k].color,saved[k].color);assert.ok(held[k].glass<saved[k].glass);assert.notEqual(held[k].transform,'none');assert.notEqual(held[k].bg,saved[k].bg);}
 if(output&&keys.includes('wheel'))await page.screenshot({path:resolve(output,which+'-three-held.png')});
 await boxes.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});await wait(ss=>ss.every(s=>!document.querySelector(s).classList.contains('active')),keys.map(selector));
 const events=await page.evaluate(()=>window.qaTouches.slice(-6));assert.equal(new Set(events.filter(e=>e.name==='pointerdown').map(e=>e.id)).size,3);
 for(const k of keys)for(const name of ['pointerdown','pointercancel'])assert.ok(events.some(e=>e.key===k&&e.name===name&&e.isTrusted&&e.type==='touch'),k+' '+name);
};
try{
 await page.goto(url,{waitUntil:'domcontentloaded'});await settings('menu',process.env.QA_WORLD==='1');
 assert.equal(await page.$eval('#setting-touch-size',e=>+e.value),100);assert.equal(await page.$eval('#setting-touch-opacity',e=>+e.value),100);
 await page.select('#setting-transmission','manual');await range('size',80,false);await range('opacity',100,true);await drive();
 const small=await layout(1);await tap(selector('shift-up'));await wait(()=>document.querySelector('#gear').textContent==='2');
 await settings('pause');await range('size',125,true);await range('opacity',70,false);await drive('pause');const max=await layout(.7);
 assert.ok(max.throttle.width>small.throttle.width&&max.throttle.height>small.throttle.height&&max['shift-up'].width>small['shift-up'].width);await press(['left','throttle','handbrake']);
 await settings('pause');await page.select('#setting-touch-mode','wheel');await tap('#setting-swap-sides');await drive('pause');
 const wheel=await layout(.7);assert.ok(wheel.wheel.x>wheel.throttle.x);await press(['wheel','throttle','handbrake']);
 const preReload=await prefs();assert.equal(preReload.touchSize,125);assert.equal(preReload.touchOpacity,70);assert.equal(preReload.swapSides,true);assert.equal(preReload.transmission,'manual');
 await page.reload({waitUntil:'domcontentloaded',timeout:85000});await settings();assert.equal(await page.$eval('#out-touchSize',e=>e.value),'125%');assert.equal(await page.$eval('#out-touchOpacity',e=>e.value),'70%');assert.deepEqual(await prefs(),preReload);await drive();
 const actual=await layout(.7);assert.deepEqual(actual,wheel);assert.deepEqual(error,[]);
 if(output)await page.screenshot({path:resolve(output,which+'-persisted.png')});
 console.log(JSON.stringify({w,h,small:[small.throttle.width,small.throttle.height],max:[max.throttle.width,max.throttle.height],shift:[small['shift-up'].width,max['shift-up'].width],wheel:wheel.wheel.width,alpha:actual.throttle.glass,prefs:preReload,trustedThreeFinger:true}));
}finally{await b.close();}
