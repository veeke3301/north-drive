/*
 Real WebGL2 context loss and restoration, not scripted DOM events.
 npm run build; QA_DEPS=/tmp/nd-qa-tools node scripts/webgl-recovery-smoke.mjs dist
 Set QA_SCREENSHOTS to capture diagnostic frames in Chromium.
*/
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {pathToFileURL} from 'node:url';
const from=createRequire(resolve(process.env.QA_DEPS??'/tmp/nd-qa-tools','package.json'));
const use=async name=>(await import(pathToFileURL(from.resolve(name)).href)).default;
const [p,chrom]=await Promise.all(['puppeteer-core','@sparticuz/chromium'].map(use));
const root=resolve(process.argv[2]??'dist'),shots=process.env.QA_SCREENSHOTS;
if(shots)await mkdir(shots,{recursive:true});
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml'};
const server=createServer(async (req,res)=>{
 const path=new URL(req.url,'http://127.0.0.1').pathname;
 if(!path.startsWith('/north-drive/'))return res.writeHead(404).end();
 const file=resolve(root,path.slice('/north-drive/'.length)||'index.html');
 if(!file.startsWith(root+sep))return res.writeHead(404).end();
 try{const data=await readFile(file);res.writeHead(200,{'content-type':mime[extname(file)]??'application/octet-stream'}).end(data);}
 catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port+'/north-drive/';
let b;
try{
 b=await p.launch({executablePath:await chrom.executablePath(),args:[...chrom.args,'--enable-unsafe-swiftshader']});
 for(const mobile of [false,true]){
   const page=await b.newPage(),error=[],label=mobile?'mobile':'desktop';
   const ready=id=>page.waitForSelector(id,{visible:true,timeout:25000});
   const tap=id=>mobile?page.tap(id):page.click(id);
   const state=v=>page.waitForFunction(value=>document.querySelector('#drive').dataset.state===value,{timeout:15000},v);
   const draw=count=>page.waitForFunction(n=>window.qaDraws>=n,{timeout:25000,polling:150},count);
   const shot=name=>shots?page.screenshot({path:resolve(shots,label+'-'+name+'.png')}):Promise.resolve();
   const hud=()=>page.evaluate(()=>({speed:document.querySelector('#speed').textContent,time:document.querySelector('#trip-time').textContent,km:document.querySelector('#distance').textContent,vehicle:document.querySelector('#drive').dataset.vehicle,season:document.querySelector('#drive').dataset.season,camera:document.querySelector('#camera').dataset.view}));
   page.on('pageerror',e=>error.push(e.message));
   await page.setViewport({width:mobile?740:800,height:mobile?390:450,deviceScaleFactor:1,hasTouch:mobile,isMobile:mobile,isLandscape:true});
   await page.evaluateOnNewDocument(()=>{
     localStorage.setItem('north-drive.preferences.v1',JSON.stringify({quality:'low',reducedMotion:true}));
     window.qaDraws=0;
     for(const name of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
       const current=WebGL2RenderingContext.prototype[name];
       WebGL2RenderingContext.prototype[name]=function(...args){window.qaDraws++;return current.apply(this,args);};
     }
   });
   await page.goto(url,{waitUntil:'domcontentloaded'});
   await ready('#start');await draw(30);await page.select('#season-select','summer');
   await tap('#menu-garage');await ready('[data-vehicle="jzx100"]');await tap('button[data-vehicle="jzx100"]');
   await tap('#garage-start');await state('driving');
   for(let i=0;i<2&&await page.$eval('#camera',e=>e.dataset.view)!=='cockpit';i++)await tap('#camera');
   const cdp=await page.createCDPSession();
   if(mobile){
     const center=await(await ready('[data-input=throttle]')).clickablePoint();
     await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...center,id:1}]});
   }else await page.keyboard.down('w');
   await page.waitForFunction(()=>+document.querySelector('#speed').textContent>=7,{timeout:30000,polling:150});
   if(mobile)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   else await page.keyboard.up('w');
   await page.evaluate(()=>{
     const canvas=document.querySelector('#scene'),gl=canvas.getContext('webgl2');
     const extension=gl.getExtension('WEBGL_lose_context');
     if(!extension)throw Error('Missing WEBGL_lose_context');
     window.qaWebGL={restore:()=>extension.restoreContext(),events:[]};
     for(const t of ['webglcontextlost','webglcontextrestored'])canvas.addEventListener(t,e=>window.qaWebGL.events.push([t,e.isTrusted,gl.isContextLost()]));
     extension.loseContext();
   });
   await state('unsupported');await page.waitForFunction(()=>window.qaWebGL.events.length===1,{timeout:15000});
   assert.match(await page.$eval('#graphics-message-title',e=>e.textContent),/временно/);
   const frozen=await hud(),lastDraw=await page.evaluate(()=>window.qaDraws);await shot('context-lost');
   await page.evaluate(()=>window.qaWebGL.restore());
   await state('paused');await ready('#resume');await draw(lastDraw+30);
   assert.deepEqual(await hud(),frozen,'same vehicle, route, camera, trip and speed held while waiting');
   await shot('context-recovered-paused');
   await tap('#resume');await state('driving');await draw(lastDraw+60);
   const events=await page.evaluate(()=>window.qaWebGL.events);
   assert.deepEqual(events,[['webglcontextlost',true,true],['webglcontextrestored',true,false]]);
   assert.equal(await page.$$eval('[data-input].active',items=>items.length),0);
   assert.deepEqual(error,[]);
   console.log(JSON.stringify({profile:label,frozen,events,redrawn:true,resumed:true}));
   await page.close();
 }
}finally{if(b)await b.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
