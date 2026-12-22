// Dev-server probe: compare the live mirror shell's projected vertices to the
// visible instrument and indicator bounds. No diagnostics in production code.
// QA_DEPS=/tmp/nd-qa-tools QA_SCREENSHOTS=/tmp/mirror node scripts/mirror-hud-smoke.mjs http://127.0.0.1:5173/
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
const req=createRequire(resolve(process.env.QA_DEPS||'/tmp/nd-qa-tools','package.json'));
const use=async n=>(await import(pathToFileURL(req.resolve(n)).href)).default;
const [p,c]=await Promise.all(['puppeteer-core','@sparticuz/chromium'].map(use));
const url=new URL(process.argv[2]||'http://127.0.0.1:5173/');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
const b=await p.launch({executablePath:await c.executablePath(),args:[...c.args,'--enable-unsafe-swiftshader']});
const out=process.env.QA_SCREENSHOTS;if(out)await mkdir(out,{recursive:true});
try{
 for(const car of ['e34','jzx100']){
   const context=await b.createBrowserContext(),page=await context.newPage(),error=[];
   page.on('pageerror',e=>error.push(e.message));await page.setBypassServiceWorker(true);
   await page.setViewport({width:740,height:390,deviceScaleFactor:1,hasTouch:true,isMobile:true,isLandscape:true});
   const client=await page.createCDPSession();
   await client.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:0,bottom:21,left:30,right:35}});
   await page.setRequestInterception(true);
   page.on('request',async r=>{
     if(new URL(r.url()).pathname!=='/src/rear-view-mirror.js')return r.continue();
     try{
       const resp=await fetch(r.url()),raw=await resp.text(),needle='assembly.panel.getWorldPosition(center);';
       assert.ok(raw.includes(needle));
       const src=raw.replace(needle,`window.qaMirrorBox=()=>{
         const shell=assembly.panel.children[0],pos=shell.geometry.getAttribute('position'),p=new T.Vector3(),xs=[],ys=[];
         for(let i=0;i<pos.count;i++){
           p.fromBufferAttribute(pos,i);shell.localToWorld(p).project(viewer);
           xs.push((p.x+1)*innerWidth/2);ys.push((1-p.y)*innerHeight/2);
         }return [Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];
       };\n`+needle);
       return r.respond({contentType:'text/javascript',body:src,status:200});
     }catch(e){error.push(String(e));return r.abort();}
   });
   await page.evaluateOnNewDocument(({id,scale})=>{
     localStorage.setItem('north-drive.camera','cockpit');
     localStorage.setItem('north-drive.garage.v1',JSON.stringify({vehicle:id}));
     localStorage.setItem('north-drive.preferences.v1',JSON.stringify({quality:'balanced',reducedMotion:true,rearViewMirror:true,transmission:'manual',
       touchSize:scale,swapSides:id==='jzx100',cockpitFov:id==='jzx100'?85:100,touchMode:id==='jzx100'?'wheel':'buttons'}));
     const jobs=new Map();let handle=0,t;
     requestAnimationFrame=fn=>{jobs.set(++handle,fn);return handle};cancelAnimationFrame=id=>jobs.delete(id);
     window.qaFrames=n=>{t??=performance.now();while(n--){t+=50;const q=[...jobs.values()];jobs.clear();for(const f of q)f(t);}};
   },{id:car,scale:Number(process.env.QA_TOUCH_SIZE)||100});
   await page.goto(url.href,{waitUntil:'domcontentloaded'});await page.waitForSelector('#start',{visible:true});
   await page.evaluate(()=>qaFrames(3));await page.tap('#start');await page.evaluate(()=>qaFrames(6));
   assert.equal(await page.$eval('#drive',e=>e.dataset.transmission),'manual');
   for(const [w,h] of [[740,390],[844,375],[740,346],[844,320],[600,320],[568,260]]){
     await page.setViewport({width:w,height:h,deviceScaleFactor:1,hasTouch:true,isMobile:true,isLandscape:true});
     await page.evaluate(()=>{window.dispatchEvent(new Event('resize'));qaFrames(8)});
     const data=await page.evaluate(()=>{
       const rect=sel=>{const r=document.querySelector(sel).getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]};
       return {mirror:qaMirrorBox(),instruments:rect('#instruments'),signals:rect('#signal-controls')};
     });
     const {mirror:m,instruments:i,signals:s}=data,noOverlap=(a,b)=>a[2]<=b[0]||a[0]>=b[2]||a[3]<=b[1]||a[1]>=b[3];
     assert.ok(m.every(Number.isFinite)&&m[2]-m[0]>25&&m[3]-m[1]>10);
     if(out)await page.screenshot({path:resolve(out,`${car}-${w}x${h}.png`)});
     console.log(JSON.stringify({car,w,h,...data,ok:noOverlap(m,i)&&noOverlap(m,s)}));
     assert.ok(noOverlap(m,i)&&noOverlap(m,s),'Live mirror overlapped: '+JSON.stringify(data));
   }
   assert.deepEqual(error,[]);await context.close();
 }
}finally{await b.close()}
