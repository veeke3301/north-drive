// Dev-server fixture, no QA seam in the shipped app. Renders two identical
// drives through the actual road renderer and its standard hood camera.
// QA_DEPS=/path/to/qa-tools QA_SCREENSHOTS=/tmp/shots node scripts/route-panels-smoke.mjs <candidate-url> <baseline-url> desktop|mobile
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdir,writeFile} from 'node:fs/promises';
const [cand,baseline,mode='desktop']=process.argv.slice(2),mobile=mode==='mobile';
for(const u of [cand,baseline])assert.ok(['localhost','127.0.0.1'].includes(new URL(u).hostname));
const rq=createRequire(resolve(process.env.QA_DEPS||'/tmp/nd-qa-tools','package.json'));
const use=async n=>(await import(pathToFileURL(rq.resolve(n)).href)).default;
const [puppeteer,chromium,{PNG}]=await Promise.all(['puppeteer-core','@sparticuz/chromium','pngjs'].map(use));
const browser=await puppeteer.launch({executablePath:await chromium.executablePath(),args:[...chromium.args,'--enable-unsafe-swiftshader']});
const out=process.env.QA_SCREENSHOTS;
if(out)await mkdir(out,{recursive:true});
try{
 for(const season of ['winter','summer']){
  const frames={};
  for(const [name,url] of [['baseline',baseline],['candidate',cand]]){
   const page=await browser.newPage(),errors=[];
   const width=mobile?740:1100,height=mobile?390:640;
   await page.setViewport({width,height,hasTouch:mobile,isMobile:mobile,isLandscape:true,deviceScaleFactor:1});
   page.on('pageerror',e=>errors.push(String(e)));page.on('console',e=>{if(e.type()==='error')errors.push(e.text());});
   const fixture=new URL('__qa_roadpanel.html',url).href;
   await page.setRequestInterception(true);
   page.on('request',r=>r.url()===fixture?r.respond({contentType:'text/html',body:
    '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><style>*{margin:0}canvas{width:100vw;height:100dvh;display:block}</style><canvas></canvas>'}):r.continue());
   await page.goto(fixture,{waitUntil:'domcontentloaded'});
   const info=await page.evaluate(async({season,mobile})=>{
    const [{createView},{createCar},{stopSite}]=await Promise.all(['./src/render.js','./src/physics.js','./src/route-stops.js'].map(u=>import(u)));
    const canvas=document.querySelector('canvas'),v=createView(canvas,{season,quality:mobile?'low':'balanced',reducedMotion:true});
    const car=createCar('e34');let i=1;
    while(!stopSite(i,season))i++;
    const stop=stopSite(i,season);
    window.qaPanelCapture=(kind)=>{
     car.s=kind==='start'?23:stop.s-21-9;
     car.offset=1.6;car.v=0;car.speed=0;
     v.frame(car,'hood',.25,1/60,false,null,true);
     const d=v.getDiagnostics();return {png:canvas.toDataURL(),draws:d.drawCalls,chunks:d.chunks};
    };
    return {stopIndex:i,s:stop.s};
   },{season,mobile});
   for(const kind of ['start','stop']){
    const {png,draws}=await page.evaluate(k=>window.qaPanelCapture(k),kind);
    const bytes=Buffer.from(png.split(',')[1],'base64');
    if(out)await writeFile(resolve(out,[mode,season,kind,name].join('-')+'.png'),bytes);
    frames[kind]??={};frames[kind][name]=PNG.sync.read(bytes);
    console.log(JSON.stringify({mode,season,kind,name,draws,stop:info.stopIndex}));
   }
   assert.deepEqual(errors,[]);await page.close();
  }
  for(const [kind,{baseline:a,candidate:b}] of Object.entries(frames)){
   assert.equal(a.width,b.width);assert.equal(a.height,b.height);
   let count=0,xmin=a.width,xmax=0,ymin=a.height,ymax=0;
   for(let y=0;y<a.height;y++)for(let x=0;x<a.width;x++){const k=(y*a.width+x)*4;
    if(Math.max(...[0,1,2].map(j=>Math.abs(a.data[k+j]-b.data[k+j])))<16)continue;
    count++;xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);ymin=Math.min(ymin,y);ymax=Math.max(ymax,y);}
   console.log(JSON.stringify({mode,season,kind,changed:count,bounds:[xmin,xmax,ymin,ymax],width:a.width,height:a.height}));
   assert.ok(count>25&&count<a.width*a.height*.065);
  }
 }
}finally{await browser.close();}
