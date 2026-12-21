/*
 Real WebGL2 menu, desktop keyboard and native touch mobile verification
 for a locally served production build. QA_DEPS points to Chromium tooling.
*/
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {mkdir} from 'node:fs/promises';

const requireQA=createRequire(resolve(process.env.QA_DEPS??'/tmp/nd-qa-tools','package.json'));
const use=async name=>(await import(pathToFileURL(requireQA.resolve(name)).href)).default;
const [puppeteer,chromium]=await Promise.all(['puppeteer-core','@sparticuz/chromium'].map(use));
const url=process.argv[2]??'http://127.0.0.1:5189/north-drive/';
const shots=process.env.QA_SCREENSHOTS;
if(shots)await mkdir(shots,{recursive:true});
const browser=await puppeteer.launch({executablePath:await chromium.executablePath(),args:[...chromium.args,'--enable-unsafe-swiftshader']});
const ready=(p,id)=>p.waitForSelector(id,{visible:true,timeout:25000});
const hud=(p)=>p.evaluate(()=>({season:document.querySelector('#drive').dataset.season,
  route:document.querySelector('#route-hud-name').textContent,surface:document.querySelector('#surface').textContent,
  speed:+document.querySelector('#speed').textContent,time:document.querySelector('#trip-time').textContent}));
const atSpeed=(p,n)=>p.waitForFunction(speed=>+document.querySelector('#speed')?.textContent>=speed,{timeout:36000,polling:150},n);
const season=(p,value)=>p.waitForFunction(v=>document.querySelector('#drive').dataset.season===v,{},value);
const tap=async(p,id,m)=>m?p.tap(id):p.click(id);
try{
 for(const mobile of [false,true]){
   const page=await browser.newPage(),errors=[];
   const label=mobile?'mobile':'desktop';
   await page.setViewport({width:mobile?740:1100,height:mobile?390:640,deviceScaleFactor:1,hasTouch:mobile,isMobile:mobile,isLandscape:true});
   page.on('pageerror',e=>errors.push(e.message));
   page.on('console',e=>{if(e.type()==='error'){errors.push(e.text()); console.error(label,e.text());}});
   await page.evaluateOnNewDocument(()=>{
     if(!localStorage.getItem('north-drive.preferences.v1')){
       localStorage.setItem('north-drive.preferences.v1',JSON.stringify({quality:'low',reducedMotion:true}));
     }
     window.__summerProof={calls:0,touch:[]};
     for(const key of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
       const draw=WebGL2RenderingContext.prototype[key];
       WebGL2RenderingContext.prototype[key]=function(...args){window.__summerProof.calls++;return draw.apply(this,args);};
     }
     document.addEventListener('pointerdown',e=>{
       const input=e.target?.closest?.('[data-input]')?.dataset.input;
       if(input)window.__summerProof.touch.push({id:e.pointerId,input,trusted:e.isTrusted,type:e.pointerType});
     });
   });
   await page.goto(url,{waitUntil:'domcontentloaded'});
   await ready(page,'#season-select');await season(page,'winter');
   assert.equal((await hud(page)).route,'СЕВЕРНЫЙ ЛЕС');
   await page.waitForFunction(()=>window.__summerProof.calls>70,{timeout:20000,polling:150});
   if(shots)await page.screenshot({path:resolve(shots,'winter-menu-'+label+'.png')});
   await page.select('#season-select','summer');await season(page,'summer');await page.reload({waitUntil:'domcontentloaded'});
   await ready(page,'#season-select');await season(page,'summer'); console.log(label,'loaded summer');
   assert.equal(await page.$eval('#season-select',e=>e.value),'summer');
   assert.equal((await hud(page)).route,'РУССКАЯ ГЛУБИНКА');
   await page.waitForFunction(()=>window.__summerProof.calls>70,{timeout:20000,polling:150});
   if(shots)await page.screenshot({path:resolve(shots,'summer-menu-'+label+'.png')});
   await tap(page,'#start',mobile);await ready(page,'#speed');
   const cdp=await page.createCDPSession();
   if(mobile){
     const key=await ready(page,'[data-input=throttle]'),point=await key.clickablePoint();
     await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...point,id:1}]});
   }else await page.keyboard.down('w');
   await atSpeed(page,16); console.log(label,'accelerated');
   if(mobile)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   else await page.keyboard.up('w');
   const driving=await hud(page);
   assert.equal(driving.surface,'АСФАЛЬТ');
   if(shots)await page.screenshot({path:resolve(shots,'summer-road-'+label+'.png')});
   await tap(page,'#camera',mobile);
   await page.waitForFunction(()=>document.querySelector('#camera')?.dataset.view==='cockpit');
   if(shots)await page.screenshot({path:resolve(shots,'summer-cockpit-'+label+'.png')});
   await tap(page,'#pause',mobile);await ready(page,'#pause-menu');
   assert.equal(await page.$eval('#route-pause-name',x=>x.textContent),'РУССКАЯ ГЛУБИНКА');
   await tap(page,'#exit',mobile);await ready(page,'#season-select');
   await page.select('#season-select','winter');await season(page,'winter');
   await tap(page,'#start',mobile);
   assert.equal((await hud(page)).route,'СЕВЕРНЫЙ ЛЕС');
   assert.equal((await hud(page)).surface,'СНЕГ');
   const proof=await page.evaluate(()=>window.__summerProof);
   if(mobile)assert.ok(proof.touch.some(e=>e.input==='throttle'&&e.trusted&&e.type==='touch'));
   assert.deepEqual(errors,[]);
   console.log(JSON.stringify({profile:label,driving,drawCalls:proof.calls}));
   await page.close();
 }
}finally{await browser.close();}
