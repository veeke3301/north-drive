import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdtemp,mkdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {makeProof,verifyProof} from '../scripts/pages-proof.mjs';

test('Pages verification identifies a stale index even when its title is unchanged',async()=>{
 const root=await mkdtemp(join(tmpdir(),'nd-pages-proof-'));
 const files={
   'index.html':'<title>NORTH DRIVE · Дороги России</title><p>new build</p>',
   'sw.js':'/* new worker */',
   'assets/game.js':'let driving = true;',
 };
 const seen=[];
 let failAsset=false;
 const server=createServer((req,res)=>{
   const u=new URL(req.url,'http://127.0.0.1');
   assert.ok(u.pathname.startsWith('/north-drive/'));
   assert.equal(u.searchParams.get('nd-release'),'my-candidate');
   const name=u.pathname.slice('/north-drive/'.length)||'index.html';
   const attempt=Number(u.searchParams.get('check'));
   seen.push([name,attempt]);
   if(name==='sw.js'&&failAsset){res.end('/* old worker */');return;}
   res.end(name==='index.html'&&attempt===1?files[name].replace('new build','old build'):files[name]);
 });
 try{
   await mkdir(join(root,'assets'));
   for(const [name,value] of Object.entries(files))await writeFile(join(root,name),value);
   const proof=await makeProof(root);
   assert.deepEqual(Object.keys(proof),['assets/game.js','index.html','sw.js']);
   await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok);});
   const url='http://127.0.0.1:'+server.address().port+'/north-drive/';
   const log=[];
   assert.equal(await verifyProof(url,proof,{attempts:2,waitMs:0,revision:'my-candidate',report:s=>log.push(s)}),3);
   assert.deepEqual(seen.filter(([,a])=>a===1),[['index.html',1]]);
   assert.match(log[0],/root.*does not match/);
   failAsset=true;
   await assert.rejects(verifyProof(url,proof,{attempts:2,waitMs:0,revision:'my-candidate'}),/sw.js does not match/);
   await assert.rejects(verifyProof(url,{...proof,'../elsewhere.js':proof['sw.js']}),/Invalid published manifest/);
 }finally{
   server.closeAllConnections();
   if(server.listening)await new Promise(ok=>server.close(ok));
   await rm(root,{recursive:true,force:true});
 }
});
