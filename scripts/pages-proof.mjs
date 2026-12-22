import {createHash} from 'node:crypto';
import {readdir,readFile} from 'node:fs/promises';
import {join,resolve,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const digestPattern=/^[a-f0-9]{64}$/;
function validPath(name){
 return name.split('/').every(part=>/^[\w.-]+$/.test(part)&&part!=='.'&&part!=='..');
}
export async function makeProof(root){
 const rootPath=resolve(root),files=Object.create(null);
 async function scan(dir){
   for(const entry of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)){
     const full=join(dir,entry.name),key=full.slice(rootPath.length+1).split(sep).join('/');
     if(!validPath(key))throw new Error('Unsupported published path: '+key);
     if(entry.isDirectory())await scan(full);
     else if(entry.isFile())files[key]=sha(await readFile(full));
     else throw new Error('Published paths must be regular files: '+key);
   }
 }
 await scan(rootPath);
 if(!files['index.html']||!files['sw.js'])throw new Error('Output is missing index.html or sw.js');
 return files;
}
export async function verifyProof(base,proof,{attempts=8,waitMs=8000,revision='',report=()=>{}}={}){
 const root=new URL(base);
 if(!['http:','https:'].includes(root.protocol)||root.username||root.password)throw new Error('Expected a Pages HTTP URL');
 root.search='';root.hash='';
 if(!root.pathname.endsWith('/'))root.pathname+='/';
 if(!proof||typeof proof!=='object'||Array.isArray(proof)||!Object.hasOwn(proof,'index.html')||!Object.hasOwn(proof,'sw.js'))
   throw new Error('Expected build manifest with the HTML and service worker');
 const entries=Object.entries(proof);
 if(entries.some(([name,hash])=>!validPath(name)||typeof hash!=='string'||!digestPattern.test(hash)))
   throw new Error('Invalid published manifest entry');
 async function check(name,expected,attempt){
   const url=new URL(name,root);
   // Use a release-scoped query only for the smoke test, not the player link.
   url.searchParams.set('nd-release',revision||proof['index.html'].slice(0,12));
   url.searchParams.set('check',String(attempt));
   const response=await fetch(url,{headers:{'cache-control':'no-cache'},signal:AbortSignal.timeout(14000)});
   if(!response.ok)throw new Error(name+' returned HTTP '+response.status);
   const actual=sha(Buffer.from(await response.arrayBuffer()));
   if(actual!==expected)throw new Error((name||'<root>')+' does not match this build yet');
 }
 for(let attempt=1;attempt<=attempts;attempt++){
   try{
     await check('',proof['index.html'],attempt);
     // Keep the public Pages check cheap even if a future release adds assets.
     for(let i=0;i<entries.length;i+=4)
       await Promise.all(entries.slice(i,i+4).map(([name,value])=>check(name,value,attempt)));
     return entries.length;
   }catch(error){
     report('Attempt '+attempt+': '+error.message);
     if(attempt===attempts)throw error;
     await delay(waitMs);
   }
 }
 throw new Error('No Pages verification attempts configured');
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const [mode,value]=process.argv.slice(2);
 if(mode==='snapshot')console.log(JSON.stringify(await makeProof(value??'dist')));
 else if(mode==='verify'){
   const count=await verifyProof(value,JSON.parse(process.env.PAGES_PROOF??'null'),{revision:process.env.GITHUB_SHA,report:console.warn});
   console.log('Verified '+count+' published files and the default route: '+value);
 }else throw new Error('Use snapshot <dist> or verify <pages-url>');
}
