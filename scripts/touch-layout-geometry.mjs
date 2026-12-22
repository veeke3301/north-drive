// Sweep real CSS layout without running the world. The separate touch-layout-smoke
// drives the production UI with trusted contacts and WebGL.
// QA_DEPS=/tmp/nd-qa-tools node scripts/touch-layout-geometry.mjs ./dist
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
const req=createRequire(resolve(process.env.QA_DEPS||'/tmp/nd-qa-tools','package.json'));
const use=async name=>(await import(pathToFileURL(req.resolve(name)).href)).default;
const [puppeteer,chromium]=await Promise.all(['puppeteer-core','@sparticuz/chromium'].map(use));
const dir=resolve(process.argv[2]||'dist'),raw=read(resolve(dir,'index.html'),'utf8');
const css=read(resolve(dir,raw.match(/href="\.\/(assets\/index-[^"]+\.css)"/)[1]),'utf8');
const html=raw.replace(/<script[^>]*>[\s\S]*?<\/script>/g,'').replace(/<link[^>]*>/g,'').replace('</head>',`<style>${css}</style></head>`);
const b=await puppeteer.launch({executablePath:await chromium.executablePath(),args:chromium.args});
try{
 const page=await b.newPage(),client=await page.createCDPSession();let cases=0;
 for(const [w,h] of [[320,568],[568,260],[667,375],[740,390],[844,390],[600,320]]){
   const safe=w<h?{top:44,bottom:34,left:5,right:12}:{top:0,bottom:21,left:30,right:35};
   await page.setViewport({width:w,height:h,isMobile:true,hasTouch:true,deviceScaleFactor:1});
   await client.send('Emulation.setSafeAreaInsetsOverride',{insets:safe});await page.setContent(html);
   for(const manual of [true,false])for(const swap of [true,false])for(const size of [80,100,125])for(const wheel of [true,false])for(const mirror of [true,false]){
     const issues=await page.evaluate(({manual,swap,size,wheel,safe,mirror})=>{
       const d=document.getElementById('drive');d.dataset.state='driving';document.querySelector('#camera').dataset.view=mirror?'cockpit':'chase';document.querySelector('#setting-rear-view-mirror').checked=mirror;d.dataset.touchMode=wheel?'wheel':'buttons';
       document.querySelector('#touch-wheel').hidden=!wheel;for(const e of document.querySelectorAll('.steer button'))e.hidden=wheel;
       d.dataset.transmission=manual?'manual':'auto';d.dataset.swapSides=String(swap);d.style.setProperty('--touch-scale',size/100);
       document.getElementById('touch-shifts').hidden=!manual;for(const id of ['menu','pause-menu','garage-panel'])document.getElementById(id).hidden=true;
       const rect=e=>e.getBoundingClientRect(),over=(a,b)=>a.left<b.right-.01&&b.left<a.right-.01&&a.top<b.bottom-.01&&b.top<a.bottom-.01;
       const sig=[...document.querySelectorAll('[data-turn-signal],#instruments')].map(rect);
       const els=[...document.querySelectorAll('#touch-controls button,#touch-wheel,.journey,.tools')].filter(e=>e.checkVisibility());
       return sig.flatMap((s,i)=>[...(s.left<safe.left||s.right>innerWidth-safe.right||s.top<safe.top||s.bottom>innerHeight-safe.bottom?['outside safe area '+i]:[]),
         ...els.filter(e=>over(s,rect(e))).map(e=>(e.dataset.input||e.id||e.className)+' #'+i)]);
     },{manual,swap,size,wheel,safe,mirror});
     assert.deepEqual(issues,[],JSON.stringify({w,h,manual,swap,size,wheel,mirror,issues}));cases++;
   }
 }
 console.log(JSON.stringify({cases,overlaps:0,offscreen:0}));
}finally{await b.close()}
