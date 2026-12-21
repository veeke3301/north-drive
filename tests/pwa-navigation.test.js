import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const scope='https://north-drive.test/north-drive/';
const source=(await readFile(new URL('../pwa/sw.template.js',import.meta.url),'utf8'))
 .replace('__NORTH_DRIVE_VERSION__','"fixture"')
 .replace('__NORTH_DRIVE_PRECACHE__','["index.html"]')
 .replace('__NORTH_DRIVE_OPTIONAL__','[]');

function worker({status=200,offline=false,cached=true,brokenCache=false}={}){
 const listeners={},log=[];
 runInNewContext(source,{
   self:{registration:{scope},addEventListener:(type,fn)=>{listeners[type]=fn;}},
   caches:{open:async()=>({match:async url=>{
     assert.equal(url,scope+'index.html');log.push('cache');
     if(brokenCache)throw Error('storage denied');
     return cached?new Response('saved build'):undefined;
   }})},
   fetch:async()=>{
     log.push('network');if(offline)throw Error('offline');return new Response('fresh response',{status});
   },
   URL,Response,
 });
 return {log,navigate(path,method='GET'){
   let intercepted;listeners.fetch({request:{mode:'navigate',method,url:new URL(path,scope).href},respondWith:promise=>{intercepted=promise;}});
   return intercepted;
 }};
}

test('launch uses complete cached build only when offline or server returned 5xx',async()=>{
 for(const failure of [{status:503},{status:500},{offline:true}]){
   const w=worker(failure);
   const response=await w.navigate('index.html?from=home');
   assert.equal(response.status,200);assert.equal(await response.text(),'saved build');
   assert.deepEqual(w.log,['network','cache']);
 }
 for(const status of [200,401,404,429]){
   const w=worker({status}),response=await w.navigate('');
   assert.equal(response.status,status);assert.equal(await response.text(),'fresh response');
   assert.deepEqual(w.log,['network']);
 }
});

test('missing cache preserves server error and worker does not claim non-entry navigation',async()=>{
 for(const unavailable of [{cached:false},{brokenCache:true}]){
   const w=worker({status:503,...unavailable});
   assert.equal((await w.navigate('')).status,503);
 }
 const w=worker({offline:true,cached:false});
 assert.equal((await w.navigate('')).type,'error');
 assert.equal(w.navigate('nonexistent'),undefined);
 assert.equal(w.navigate('health'),undefined);
 assert.equal(w.navigate('', 'POST'),undefined);
 assert.equal(w.navigate('/elsewhere/'),undefined);
});
