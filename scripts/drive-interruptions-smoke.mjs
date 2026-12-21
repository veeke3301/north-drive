// Run against a locally served production build; QA_DEPS contains the optional
// puppeteer-core and @sparticuz/chromium packages (not game dependencies).
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdir} from 'node:fs/promises';
const load=createRequire(resolve(process.env.QA_DEPS??'/tmp/nd-qa-tools','package.json'));
const use=async name=>(await import(pathToFileURL(load.resolve(name)).href)).default;
const [p,chrom]=await Promise.all(['puppeteer-core','@sparticuz/chromium'].map(use));
const url=process.argv[2]??'http://127.0.0.1:5189/north-drive/';
const photos=process.env.QA_SCREENSHOTS;
if(photos)await mkdir(photos,{recursive:true});
const b=await p.launch({executablePath:await chrom.executablePath(),args:[...chrom.args,'--enable-unsafe-swiftshader']});
const ready=async(p,id)=>p.waitForSelector(id,{visible:true,timeout:30000});
const state=(p,v)=>p.waitForFunction(value=>document.querySelector('#drive').dataset.state===value,{timeout:10000},v);
const shot=(p,name)=>photos?p.screenshot({path:resolve(photos,name+'.png')}):Promise.resolve();
try{
 for(const mobile of [false,true]){
   const page=await b.newPage(),error=[];
   page.on('pageerror',e=>error.push(e.message));
   await page.setViewport({width:mobile?740:800,height:mobile?390:450,deviceScaleFactor:1,hasTouch:mobile,isMobile:mobile,isLandscape:true});
   await page.evaluateOnNewDocument(()=>{
     localStorage.setItem('north-drive.preferences.v1',JSON.stringify({quality:'low',reducedMotion:true}));
     window.interruptionProof={blur:false,repeats:0,touch:[]};
     window.addEventListener('keydown',e=>{if(e.code==='KeyW'&&e.isTrusted&&e.repeat)window.interruptionProof.repeats++;});
     window.addEventListener('blur',e=>{window.interruptionProof.blur=e.isTrusted;});
     document.addEventListener('pointerdown',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.dataset.input)window.interruptionProof.touch.push(e.target.dataset.input);});
   });
   await page.goto(url);await ready(page,'#start');await (mobile?page.tap('#start'):page.click('#start'));await state(page,'driving');
   let ghostKph=null,coastKph=null;
   if(!mobile){
     await page.keyboard.down('w');
     await page.waitForFunction(()=>+document.querySelector('#speed').textContent>=3,{timeout:35000});
     await page.keyboard.press('Escape');
     await ready(page,'#resume');await page.click('#restart');
     await page.keyboard.down('w'); // trusted *repeat* of the W held pre-pause
     await page.waitForFunction(()=>document.querySelector('#trip-time').textContent>='00:02',{timeout:35000});
     ghostKph=+await page.$eval('#speed',e=>e.textContent);
     await page.keyboard.up('w');
     // This road starts uphill: even a correct idle car rolls backwards.
     // Compare against a clean restart on the same road, not 0 km/h.
     await page.keyboard.press('Escape');await ready(page,'#restart');await page.click('#restart');
     await page.waitForFunction(()=>document.querySelector('#trip-time').textContent>='00:02',{timeout:35000});
     coastKph=+await page.$eval('#speed',e=>e.textContent);
     assert.ok(Math.abs(ghostKph-coastKph)<=1,'OS repeat changed the no-input coast speed');
     await page.keyboard.down('w');await page.waitForFunction(()=>+document.querySelector('#speed').textContent>=5,{timeout:30000});
     await page.keyboard.up('w');
   }else{
     const client=await page.createCDPSession();const button=async(input,id)=>({...await(await ready(page,'[data-input="'+input+'"]')).clickablePoint(),id});
     const gas=await button('throttle',1),right=await button('right',2);
     await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[gas,right]});
     assert.equal(await page.$$eval('[data-input].active',items=>items.length),2);
     await client.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
     assert.equal(await page.$$eval('[data-input].active',items=>items.length),0);
   }
   // A real focus transition into a temporary sibling browsing context leaves
   // the game visibly present while delivering a trusted window blur event.
   await page.evaluate(()=>{
     const f=document.createElement('iframe');f.id='qa-focus';
     f.style.cssText='position:fixed;left:8px;top:8px;width:60px;height:40px;z-index:10000';
     f.srcdoc='<input aria-label="temporary focus target" style="width:45px">';document.body.append(f);
   });
   const frame=await(await ready(page,'#qa-focus')).contentFrame();await frame.waitForSelector('input');await frame.click('input');
   await state(page,'paused');
   const proof=await page.evaluate(()=>({...window.interruptionProof,visible:document.visibilityState,focus:document.activeElement?.id}));
   assert.ok(proof.blur);assert.equal(proof.visible,'visible');assert.equal(proof.focus,'qa-focus');
   if(mobile){assert.ok(proof.touch.includes('throttle')&&proof.touch.includes('right'));}else assert.ok(proof.repeats>=1);
   await page.evaluate(()=>document.querySelector('#qa-focus').remove());
   await shot(page,'paused-after-focus-loss-'+(mobile?'mobile':'desktop'));
   await (mobile?page.tap('#resume'):page.click('#resume'));await state(page,'driving');
   assert.equal(await page.$$eval('[data-input].active',items=>items.length),0);
   assert.deepEqual(error,[]);
   console.log(JSON.stringify({profile:mobile?'mobile':'desktop',ghostKph,coastKph,proof,resumed:true}));
   await page.close();
 }
}finally{await b.close();}
