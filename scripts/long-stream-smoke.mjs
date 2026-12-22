/**
 * Accelerated engine integration: a draw at every chunk boundary, not a timed
 * drive or FPS benchmark. Uses the same Vite-transformed Three instance as
 * createView, observes the actual meshes and WebGL buffer lifecycle.
 * QA_DEPS=/path/to/qa-tools node scripts/long-stream-smoke.mjs http://127.0.0.1:5173/
 * QA tools: puppeteer-core, @sparticuz/chromium (outside the game bundle).
 */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const rq=createRequire(resolve(process.env.QA_DEPS??'/tmp/nd-qa-tools','package.json'));
const use=async n=>(await import(pathToFileURL(rq.resolve(n)).href)).default;
const [puppeteer,chromium]=await Promise.all(['puppeteer-core','@sparticuz/chromium'].map(use));
const fixture=new URL('__qa_long_stream.html',process.argv[2]??'http://127.0.0.1:5173/').href;
const browser=await puppeteer.launch({executablePath:await chromium.executablePath(),
 args:[...chromium.args,'--enable-unsafe-swiftshader'],protocolTimeout:300000});
try{
 const page=await browser.newPage(),errors=[];
 await page.setViewport({width:320,height:180,deviceScaleFactor:1,isMobile:true,hasTouch:true,isLandscape:true});
 await page.setRequestInterception(true);
 page.on('pageerror',e=>errors.push(String(e)));
 page.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
 page.on('request',r=>r.url()===fixture?r.respond({status:200,contentType:'text/html',
 body:'<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" href="data:,"><canvas></canvas>'}):r.continue());
 await page.goto(fixture,{waitUntil:'domcontentloaded'});
 const result=await page.evaluate(async()=>{
  const fail=(ok,msg)=>{if(!ok)throw Error(msg);};
  const source=await(await fetch('./src/render.js')).text();
  const threeUrl=source.match(/from\s+["']([^"']*\/three\.js(?:\?[^"']*)?)["']/)?.[1];
  fail(threeUrl,'Vite DEV renderer import required');
  const [{Scene},{createView},{createCar},{CHUNK}]=await Promise.all(
   [threeUrl,'./src/render.js','./src/physics.js','./src/road.js'].map(u=>import(u)));
  const canvas=document.querySelector('canvas'),counts={},original=[];
  // Observe actual GL handle creation/deletion, including per-instance buffers
  // (not reflected in Three's geometry count). WeakSets do not retain handles.
  const proto=WebGL2RenderingContext.prototype;
  for(const type of ['Buffer','Texture','VertexArray']){
   const created=new WeakSet();counts[type]={created:0,deleted:0,peak:0,live:0};
   const c=counts[type],add=proto['create'+type],del=proto['delete'+type];
   original.push(()=>{proto['create'+type]=add;proto['delete'+type]=del;});
   proto['create'+type]=function(...args){
    const value=add.apply(this,args);if(value){created.add(value);++c.created;c.peak=Math.max(c.peak,++c.live);}return value;
   };
   proto['delete'+type]=function(v){if(v&&created.delete(v)){++c.deleted;--c.live;}return del.call(this,v);};
  }
  const obs={built:0,retired:0,owned:0,released:0},active=new Set(),records=new WeakMap();
  const add=Scene.prototype.add,remove=Scene.prototype.remove;
  // The two in-game road builders share the same 41x15 pavement, child 0.
  const roadTile=g=>g?.isGroup&&g.children[0]?.geometry?.getAttribute('position')?.count===41*15;
  Scene.prototype.add=function(...objs){for(const g of objs)if(roadTile(g)){
   const r={owned:0,released:0};records.set(g,r);active.add(g);obs.built++;
   g.traverse(n=>{
    const owner=n.isInstancedMesh?n:n.isMesh?n.geometry:null;
    if(!owner)return;
    ++r.owned;++obs.owned;
    owner.addEventListener('dispose',function once(){++r.released;++obs.released;owner.removeEventListener('dispose',once);});
   });
  }return add.apply(this,objs);};
  const pending=[];
  Scene.prototype.remove=function(...objs){for(const g of objs)if(active.delete(g)){pending.push(records.get(g));++obs.retired;}return remove.apply(this,objs);};
  const fingerprints=new Map(),seenJoins=new Set(),snapshots=[];
  let repeats=0,gap=0,normal=0,maxChunks=0,maxGeometries=0,frames=0;
  // Hash both end rows of pavement and the deterministic placement matrix
  // bytes. Don't key by random Three IDs; verify on reconstructed tile data.
  function fingerprint(g){
   let h=2166136261;
   const mix=v=>{h=Math.imul(h^v,16777619)>>>0;};
   const bytes=(buf,start=0,end=buf.byteLength)=>{
    const b=new Uint8Array(buf.buffer,buf.byteOffset+start,end-start);
    for(const v of b)mix(v);
   };
   const road=g.children[0].geometry;
   for(const name of ['position','normal','color','uv']){
    const a=road.getAttribute(name),b=a.array,row=15*a.itemSize*b.BYTES_PER_ELEMENT;
    bytes(b,0,row);bytes(b,b.byteLength-row,b.byteLength);
   }
   for(const n of g.children)if(n.isInstancedMesh){mix(n.count);bytes(n.instanceMatrix.array);}
   return h.toString(16);
  }
  try{
   const car=createCar(),view=createView(canvas,{quality:'low'}),gl=canvas.getContext('webgl2');
   fail(gl&&matchMedia('(pointer:coarse)').matches,'mobile WebGL 2 fixture');
   const frame=(season,distance)=>{
    Object.assign(car,{s:distance,v:28,speed:100.8});
    view.frame(car,'chase',++frames/30,1/30);
    const d=view.getDiagnostics(),idx=d.originIndex,byIndex=new Map();
    fail(d.season===season&&idx===Math.floor(distance/CHUNK),'wrong map/origin');
    fail(d.chunks.length===active.size&&active.size<=7,'inconsistent active tile count');
    for(let i=d.window[0];i<=d.window[1];i++)fail(d.chunks.includes(i),'hole in stream window '+i);
    for(const r of pending.splice(0))fail(r.owned===r.released,'retired tile kept an owned mesh/geometry');
    for(const g of active){
     const key=idx-Math.round(g.position.z/CHUNK),r=records.get(g);byIndex.set(key,g);
     if(!r.checked){
      const k=season+':'+key,h=fingerprint(g);
      if(fingerprints.has(k)){fail(fingerprints.get(k)===h,'regenerated tile mismatch '+k);++repeats;}
      else fingerprints.set(k,h);
      r.checked=true;
     }
    }
    for(const [i,left] of byIndex){
     const right=byIndex.get(i+1),key=season+':'+i;if(!right||seenJoins.has(key))continue;
     seenJoins.add(key);
     const a=left.children[0].geometry,b=right.children[0].geometry;
     for(let j=0;j<15;j++){
      const n=40*15+j,p=a.attributes.position,q=b.attributes.position;
      gap=Math.max(gap,Math.hypot(p.getX(n)+left.position.x-q.getX(j)-right.position.x,
       p.getY(n)-q.getY(j),p.getZ(n)+left.position.z-q.getZ(j)-right.position.z));
      const l=a.attributes.normal,r=b.attributes.normal;
      normal=Math.max(normal,Math.hypot(l.getX(n)-r.getX(j),l.getY(n)-r.getY(j),l.getZ(n)-r.getZ(j)));
     }
    }
    maxChunks=Math.max(maxChunks,active.size);maxGeometries=Math.max(maxGeometries,d.geometries);
    fail(!gl.isContextLost()&&d.drawCalls>5&&d.triangles>500,'lost/empty WebGL scene');
    return {geometries:d.geometries,buffers:counts.Buffer.live,textures:counts.Texture.live,vaos:counts.VertexArray.live};
   };
   // 64 ordinary single-tile advances per map (5120 m winter + 5120 m
   // summer); repeat the identical itinerary to distinguish lazy first-use
   // caches from positive per-journey growth.
   for(let lap=0;lap<2;lap++)for(const season of ['winter','summer']){
    view.setSeason(season);let last;
    for(let i=0;i<=64;i++) last=frame(season,i*CHUNK+24);
    gl.finish();
    snapshots.push({lap,season,...last});
   }
   fail(obs.owned-obs.released===[...active].reduce((n,g)=>n+records.get(g).owned,0),'unreleased tile resources');
   fail(gl.getError()===gl.NO_ERROR,'WebGL error after streamed journey');
   return {frames,metresPerMap:64*CHUNK,uniqueJoins:seenJoins.size,rebuiltComparisons:repeats,
    worstGapMetres:gap,worstNormalDelta:normal,maxChunks,maxGeometries,obs,counts,snapshots};
  }finally{Scene.prototype.add=add;Scene.prototype.remove=remove;for(const f of original)f();}
 });
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify(result,null,2));
 assert.ok(result.uniqueJoins>=128&&result.rebuiltComparisons>=128);
 assert.ok(result.worstGapMetres<.00002&&result.worstNormalDelta<.00002,'adjacent pavement mismatch');
 assert.ok(result.counts.Buffer.deleted>500&&result.obs.retired>230,'must actually evict resources');
 // The first winter pass need not have warmed summer's shared resources.
 // At the same summer finish after a repeat, the GL and geometry totals
 // must match after warming BOTH maps.
 for(const k of ['geometries','buffers','textures','vaos'])
  assert.equal(result.snapshots[3][k],result.snapshots[1][k],'resource slope at repeated end: '+k);
}finally{await browser.close();}
