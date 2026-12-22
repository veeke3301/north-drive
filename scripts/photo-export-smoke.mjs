// Requires Puppeteer, Chromium and pngjs in QA_DEPS. Run against Vite preview:
// QA_DEPS=/path/to/qa-tools QA_SCREENSHOTS=/tmp/nd-photos node scripts/photo-export-smoke.mjs http://127.0.0.1:4173/ desktop
// Use mode 'touch' for a narrow emulated phone; QA_VERSION and QA_ASSET pin an exact build.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {join,resolve} from 'node:path';
import {mkdtemp,mkdir,readFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
const [url,mode='desktop']=process.argv.slice(2),mobile=mode==='touch';
assert.ok(['desktop','touch'].includes(mode));
const req=createRequire(resolve(process.env.QA_DEPS||'/tmp/nd-qa-tools','package.json'));
const use=async n=>(await import(pathToFileURL(req.resolve(n)).href)).default;
const [puppeteer,chromium,{PNG}]=await Promise.all(['puppeteer-core','@sparticuz/chromium','pngjs'].map(use));
const out=process.env.QA_SCREENSHOTS,downloads=await mkdtemp(join(tmpdir(),'nd-photo-download-'));
if(out)await mkdir(out,{recursive:true});
const browser=await puppeteer.launch({executablePath:await chromium.executablePath(),args:[...chromium.args,'--enable-unsafe-swiftshader']});
const page=await browser.newPage(),errors=[];page.setDefaultTimeout(75000);page.on('pageerror',e=>errors.push(e.message));
const client=await page.createCDPSession();await client.send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:downloads});
const viewport=mobile?{width:620,height:300}:{width:960,height:540};
await page.setViewport({...viewport,isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1});
if(mobile)await client.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:0,bottom:15,left:24,right:31}});
const el=id=>page.waitForSelector(id,{visible:true}),tap=async s=>{const e=await el(s);return mobile?e.tap():e.click();};
const wait=(f,...args)=>page.waitForFunction(f,{timeout:75000,polling:150},...args);
const state=s=>wait(v=>document.querySelector('#drive').dataset.state===v,s);
const trip=()=>page.evaluate(()=>{
 const d=document.getElementById('drive').dataset;
 return ['distance','speed','gear','trip-time','world-time'].map(k=>document.getElementById(k).textContent)
   .concat([d.state,d.season,d.summerRain,d.winterDusk,document.getElementById('camera').dataset.view]);
});
await page.evaluateOnNewDocument(mobile=>{
 localStorage.setItem('north-drive.preferences.v1',JSON.stringify({quality:'low',transmission:'manual',reducedMotion:true}));
 localStorage.setItem('north-drive.camera',mobile?'cockpit':'chase');localStorage.setItem('north-drive.time-cycle.v1','1');
 if(mobile)localStorage.setItem('north-drive.time-of-day.v1','810');
 const encode=HTMLCanvasElement.prototype.toBlob;
 HTMLCanvasElement.prototype.toBlob=function(cb,type,...rest){
   if(this.id==='scene'){
     window.qaShot={width:this.width,height:this.height,type};
     if(window.qaNoPng){queueMicrotask(()=>cb(null));return;}
   }
   return encode.call(this,cb,type,...rest);
 };
},mobile);
const rgba=(png,x,y)=>Array.from(png.data.slice((png.width*y+x)*4,(png.width*y+x)*4+4));
const decode=bin=>PNG.sync.read(Buffer.from(bin));
try{
 await page.goto(url,{waitUntil:'domcontentloaded'});await el('#start');
 const build=await page.$eval('[data-build-version]',e=>e.textContent),asset=await page.$eval('script[type="module"][src]',e=>new URL(e.src).pathname.split('/').at(-1));
 if(process.env.QA_VERSION)assert.equal(build,process.env.QA_VERSION);
 if(process.env.QA_ASSET)assert.equal(asset,process.env.QA_ASSET);
 const camera=mobile?'cockpit':'chase';await page.select('#season-select',mobile?'summer-rain':'winter-dusk');
 await tap('#start');await state('driving');
 if(mobile){
   await tap('[data-input="shift-up"]');const point=await(await el('[data-input="throttle"]')).clickablePoint();
   await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...point,id:1}]});
 }else{await page.keyboard.press('Shift');await page.keyboard.down('w');}
 await wait(()=>document.querySelector('#distance').textContent!=='0,00'&&document.querySelector('#gear').textContent==='2'&&+document.querySelector('#speed').textContent>=10);
 if(mobile)await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});else await page.keyboard.up('w');
 await tap('#pause');await state('paused');const frozen=await trip();assert.equal(frozen.at(-1),camera);
 await page.evaluate(()=>{
   const mark=document.createElement('div');mark.id='qa-ui-mark';
   mark.style='position:fixed;left:1px;top:4px;width:66px;height:53px;z-index:2147483647;pointer-events:none;background:#ff00f5';
   document.body.append(mark);
 });
 const withHud=decode(await page.screenshot());assert.deepEqual(rgba(withHud,30,30),[255,0,245,255],'DOM sentinel visible in browser, not in raw shot');
 // Encoding failure must not silently download a black or unusable file.
 await page.evaluate(()=>{window.qaNoPng=true;});await tap('#save-photo');
 await wait(()=>document.querySelector('#photo-status').textContent.includes('Не удалось')&&!document.querySelector('#save-photo').disabled);
 assert.ok(await page.$eval('#photo-preview',e=>e.hidden));assert.deepEqual(await readdir(downloads),[]);
 await page.evaluate(()=>{window.qaNoPng=false;});await tap('#save-photo');await el('#photo-preview');
 assert.deepEqual(await trip(),frozen);
 const preview=await page.$eval('#photo-preview',async e=>({href:e.href,
   bytes:Array.from(new Uint8Array(await(await fetch(e.href)).arrayBuffer()))}));
 assert.match(preview.href,/^blob:/);
 let fallbackHit=null;
 if(mobile){
   fallbackHit=await page.$eval('#photo-preview',e=>{
     const status=document.getElementById('photo-status'),row=e.getBoundingClientRect(),pane=e.closest('.pause-pane').getBoundingClientRect();
     const x=row.left+row.width/2,y=row.top+row.height/2;
     e.addEventListener('click',event=>{event.preventDefault();window.qaPreviewTap=[event.isTrusted,event.pointerType];},{once:true});
     return {x,y,hit:document.elementFromPoint(x,y)===e,nearButton:status.previousElementSibling?.id==='save-photo',
       inViewport:x>pane.left&&x<pane.right&&y>pane.top&&y<pane.bottom&&x<innerWidth&&y<innerHeight};
   });
   assert.ok(fallbackHit.hit&&fallbackHit.nearButton&&fallbackHit.inViewport,JSON.stringify(fallbackHit));
   const {x,y}=fallbackHit;
   await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:2}]});
   await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await wait(()=>window.qaPreviewTap?.[0]===true&&window.qaPreviewTap?.[1]==='touch');
 }

 let chosen;
 for(let i=0;i<60&&!chosen;i++){
   chosen=(await readdir(downloads)).find(f=>f.endsWith('.png'));if(!chosen)await new Promise(r=>setTimeout(r,200));
 }
 assert.ok(chosen,'the browser made a real PNG download');assert.match(chosen,new RegExp('^north-drive-e34-'+camera+'-[0-9T-Z-]+\\.png$'));
 const file=await readFile(join(downloads,chosen)),movie=decode(file);
 assert.deepEqual(file,Buffer.from(preview.bytes),'native download and manual preview contain identical PNG bytes');
 const trace=await page.evaluate(()=>window.qaShot);
 assert.deepEqual([movie.width,movie.height],[trace.width,trace.height]);assert.equal(trace.type,'image/png');
 assert.ok(movie.width>200&&movie.height>120);
 const swatches=new Set();let sentinel=0,light=0,count=0,opaque=0;
 for(let y=0;y<movie.height;y+=4)for(let x=0;x<movie.width;x+=4){
   const [r,g,b,a]=rgba(movie,x,y);count++;if(a===255)opaque++;if(Math.max(r,g,b)>36)light++;
   if(r===255&&g===0&&b===245)sentinel++;
   swatches.add([r>>3,g>>3,b>>3].join(','));
 }
 assert.equal(sentinel,0);assert.ok(light/count>.20&&swatches.size>45&&opaque===count,
   JSON.stringify({light:light/count,colors:swatches.size,alpha:opaque/count}));
 assert.equal(await page.$eval('#scene',e=>e.getContext('webgl2').getContextAttributes().preserveDrawingBuffer),false);
 if(out){
   const {copyFile}=await import('node:fs/promises');
   await copyFile(join(downloads,chosen),resolve(out,mode+'-'+chosen));
   await page.$eval('#qa-ui-mark',e=>e.remove());await page.screenshot({path:resolve(out,mode+'-pause-preview.png')});
 }
 await tap('#resume');await state('driving');
 if(mobile)assert.equal(await page.$eval('#pause-menu',e=>e.hidden),true);
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({mode,build,asset,camera,frozen,png:[movie.width,movie.height],bytes:file.length,colors:swatches.size,chosen,fallbackHit,errors}));
}finally{await browser.close();await rm(downloads,{recursive:true,force:true});}
