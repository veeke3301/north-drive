// Two local dev servers, no private inspection hooks in the game bundle.
// QA_DEPS=... QA_SCREENSHOTS=... node scripts/summer-station-smoke.mjs <candidate> <baseline> desktop|mobile
import assert from 'node:assert/strict';import {summerStationSite} from '../src/summer-station.js';
import {createRequire} from 'node:module';import {resolve} from 'node:path';import {pathToFileURL} from 'node:url';import {mkdir,writeFile} from 'node:fs/promises';
const [cand,base,mode]=process.argv.slice(2),mobile=mode==='mobile',out=process.env.QA_SCREENSHOTS;
const check=u=>assert.ok(['localhost','127.0.0.1'].includes(new URL(u).hostname));check(base);check(cand);
const rq=createRequire(resolve(process.env.QA_DEPS||'/tmp/nd-qa-tools','package.json')),use=async n=>(await import(pathToFileURL(rq.resolve(n)).href)).default;
const [p,c,{PNG}]=await Promise.all(['puppeteer-core','@sparticuz/chromium','pngjs'].map(use));
const b=await p.launch({executablePath:await c.executablePath(),args:[...c.args,'--enable-unsafe-swiftshader'],protocolTimeout:300000});
if(out)await mkdir(out,{recursive:true});
try{
 const frames={},s=summerStationSite(8).s;
 for(const [name,url] of [['baseline',base],['candidate',cand]]){
  const page=await b.newPage(),errs=[];const fixture=new URL('__qa_forecourt.html',url).href;
  page.on('pageerror',e=>errs.push(String(e)));page.on('console',e=>{if(e.type()==='error')errs.push(e.text())});
  await page.setViewport({width:mobile?740:1100,height:mobile?390:640,deviceScaleFactor:1,hasTouch:mobile,isMobile:mobile,isLandscape:true});
  await page.setRequestInterception(true);
  page.on('request',r=>r.url()===fixture?r.respond({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><style>*{margin:0}canvas{width:100vw;height:100dvh;display:block}</style><canvas></canvas>'}):r.continue());
  await page.goto(fixture,{waitUntil:'domcontentloaded'});
  await page.evaluate(async({mobile})=>{
   const [{createView},{createCar}]=await Promise.all(['./src/render.js','./src/physics.js'].map(u=>import(u)));
   const canvas=document.querySelector('canvas'),v=createView(canvas,{season:'summer',quality:mobile?'low':'balanced',reducedMotion:true}),car=createCar('e34');
   window.frameAt=({s,yaw=0,rain=false})=>{
    v.setSummerRain(rain);Object.assign(car,{s,offset:1.55,yaw,v:0,speed:0});
    v.frame(car,'hood',.25,1/60,false,null,true);const d=v.getDiagnostics();return {png:canvas.toDataURL(),draws:d.drawCalls,chunks:d.chunks.length,resource:d.geometries,mat:d.rain.pavement};
   };
  },{mobile});
  for(const [kind,pose] of [['approach',{s:s-39}],['entrance',{s:s-23}],['pass',{s:s-17,yaw:.25}],['rain',{s:s-36,rain:true}],['quiet',{s:s+400}],['return',{s:s-39}]]){
   const r=await page.evaluate(s=>window.frameAt(s),pose);const bytes=Buffer.from(r.png.split(',')[1],'base64');
   (frames[kind]??={})[name]=PNG.sync.read(bytes);if(out)await writeFile(resolve(out,mode+'-'+kind+'-'+name+'.png'),bytes);
   delete r.png;assert.ok(r.chunks>=4&&r.chunks<=8);
   assert.equal(r.mat,kind==='rain'?(mobile?'damp':'reflected'):'dry');
   console.log(JSON.stringify({name,kind,mode,...r}));
  }
  assert.deepEqual(errs,[]);await page.close();
 }
 for(const [kind,{baseline:a,candidate:d}] of Object.entries(frames)){
  let n=0;for(let i=0;i<a.data.length;i+=4)if(Math.max(...[0,1,2].map(j=>Math.abs(a.data[i+j]-d.data[i+j])))>15)n++;
  console.log(JSON.stringify({kind,mode,changed:n}));if(kind==='quiet')assert.equal(n,0);else assert.ok(n>90);
 }
}finally{await b.close();}
