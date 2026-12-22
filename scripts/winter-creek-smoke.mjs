// Two local dev servers, no private inspection hooks in the game bundle.
// QA_DEPS=... QA_SCREENSHOTS=... node scripts/winter-creek-smoke.mjs <candidate> <baseline> desktop|mobile
import assert from 'node:assert/strict';import {winterCreekSite} from '../src/winter-creek.js';
import {createRequire} from 'node:module';import {resolve} from 'node:path';import {pathToFileURL} from 'node:url';import {mkdir,writeFile} from 'node:fs/promises';
const [cand,base,mode]=process.argv.slice(2),mobile=mode==='mobile',out=process.env.QA_SCREENSHOTS;
const check=u=>assert.ok(['localhost','127.0.0.1'].includes(new URL(u).hostname));check(base);check(cand);
const rq=createRequire(resolve(process.env.QA_DEPS||'/tmp/nd-qa-tools','package.json')),use=async n=>(await import(pathToFileURL(rq.resolve(n)).href)).default;
const [p,c,{PNG}]=await Promise.all(['puppeteer-core','@sparticuz/chromium','pngjs'].map(use));
const b=await p.launch({executablePath:await c.executablePath(),args:[...c.args,'--enable-unsafe-swiftshader'],protocolTimeout:300000});
if(out)await mkdir(out,{recursive:true});
try{
 const frames={},fingerprints={},s=winterCreekSite(5).s;
 for(const [name,url] of [['baseline',base],['candidate',cand]]){
  const page=await b.newPage(),errs=[];const fixture=new URL('__qa_frozen.html',url).href;
  page.on('pageerror',e=>errs.push(String(e)));page.on('console',e=>{if(e.type()==='error')errs.push(e.text())});
  await page.setViewport({width:mobile?740:1100,height:mobile?390:640,deviceScaleFactor:1,hasTouch:mobile,isMobile:mobile,isLandscape:true});
  await page.setRequestInterception(true);
  page.on('request',r=>r.url()===fixture?r.respond({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><style>*{margin:0}canvas{width:100vw;height:100dvh;display:block}</style><canvas></canvas>'}):r.continue());
  await page.goto(fixture,{waitUntil:'domcontentloaded'});
  await page.evaluate(async({mobile})=>{
   const source=await(await fetch('./src/render.js')).text(),u=source.match(/from\s+["']([^"']*\/three\.js(?:\?[^"']*)?)["']/)[1];
   const T=await import(u),{sampleRoad,worldPoint}=await import('./src/road.js');
   const groups=new Set(),add=T.Scene.prototype.add,del=T.Scene.prototype.remove;
   T.Scene.prototype.add=function(...objs){for(const obj of objs)if(obj.isGroup&&obj.children[0]?.geometry?.attributes.position?.count===615)groups.add(obj);return add.apply(this,objs);};
   T.Scene.prototype.remove=function(...objs){for(const obj of objs)groups.delete(obj);return del.apply(this,objs);};
   let retired=0,last=null;
   const [{createView},{createCar}]=await Promise.all(['./src/render.js','./src/physics.js'].map(u=>import(u)));
   const canvas=document.querySelector('canvas'),v=createView(canvas,{season:'winter',quality:mobile?'low':'balanced',reducedMotion:true}),car=createCar('e34');
   window.frameAt=({s,yaw=0,offset=1.55,dusk=false})=>{
    v.setWinterDusk(dusk);Object.assign(car,{s,offset,yaw,v:0,speed:0});
    v.frame(car,'hood',.25,1/60,false,null,true);const d=v.getDiagnostics(),g=[...groups].find(o=>d.originIndex-Math.round(o.position.z/80)===5);
    let seam=null,exposed=null;
    if(g){
      const fingerprint=(attr,k)=>{let hash=2166136261;const values=attr.array,n=attr.count/41*3,bytes=new Uint8Array(values.buffer,values.byteOffset,values.byteLength),part=k===0?bytes.slice(0,n*4):bytes.slice((values.length-n)*4);for(const q of part)hash=Math.imul(hash^q,16777619);return hash>>>0;};
      seam=g.children.slice(0,3).flatMap(mesh=>['position','normal'].flatMap(key=>[0,1].map(k=>fingerprint(mesh.geometry.attributes[key],k))));
      const channel=g.userData.winterCreek;
      if(channel){
        const ice=g.getObjectByName('winter:frozen-creek'),bridge=g.getObjectByName('winter:creek-bridge');
        if(last!==ice.geometry){last=ice.geometry;for(const mesh of [ice,bridge])mesh.geometry.addEventListener('dispose',()=>retired++);}
        const ray=new T.Raycaster(),down=new T.Vector3(0,-1,0);exposed=0;
        for(const lateral of [-65,-47,-35,-18,-9,9,18,35,47,65]){
           const s=channel.s+channel.skew*lateral+1.54*Math.sin(lateral*.045)+1.4*(Math.sin(lateral*.085+channel.bend)-Math.sin(channel.bend));
           const at=worldPoint(s,lateral,0,sampleRoad(s));ray.set(new T.Vector3(at[0]-sampleRoad(400).x+g.position.x,channel.level+5,at[2]+400+g.position.z),down);
           const hit=ray.intersectObjects([ice,g.children[1],g.children[2]],false)[0];if(hit?.object===ice)exposed++;
        }
      }
    }
    return {seam,exposed,retired,png:canvas.toDataURL(),draws:d.drawCalls,chunks:d.chunks.length,resource:d.geometries,dusk:d.dusk.selected};
   };
  },{mobile});
  for(const [kind,pose] of [['approach',{s:s-31}],['span',{s:s-12}],['creek',{s:s-1,yaw:.98}],['bank',{s:s-.5,yaw:-1.52,offset:17.2}],['dusk-approach',{s:s-28,dusk:true}],['dusk-span',{s:s-12,dusk:true}],['quiet',{s:s+400}],['return',{s:s-31}]]){
   const r=await page.evaluate(s=>window.frameAt(s),pose);const bytes=Buffer.from(r.png.split(',')[1],'base64');
   (frames[kind]??={})[name]=PNG.sync.read(bytes);if(out)await writeFile(resolve(out,mode+'-'+kind+'-'+name+'.png'),bytes);
   delete r.png;
   if(kind==='approach'){fingerprints[name]=r.seam;assert.equal(r.seam?.length,12);}
   if(name==='candidate'&&kind!=='quiet')assert.equal(r.exposed,10,'Ice must be visible over the real streambed on both banks');
   if(name==='candidate'&&kind==='quiet')assert.equal(r.retired,2,'Evict both private geometries');
   delete r.seam;assert.ok(r.chunks>=4&&r.chunks<=8);
   assert.equal(r.dusk,kind.startsWith('dusk'));
   console.log(JSON.stringify({name,kind,mode,...r}));
  }
  assert.deepEqual(errs,[]);await page.close();
 }
 assert.deepEqual(fingerprints.candidate,fingerprints.baseline,'All six road and verge end rows and normals must match predecessor');
 for(const [kind,{baseline:a,candidate:d}] of Object.entries(frames)){
  let n=0;for(let i=0;i<a.data.length;i+=4)if(Math.max(...[0,1,2].map(j=>Math.abs(a.data[i+j]-d.data[i+j])))>15)n++;
  console.log(JSON.stringify({kind,mode,changed:n}));if(kind==='quiet')assert.equal(n,0);else assert.ok(n>90);
 }
}finally{await b.close();}
