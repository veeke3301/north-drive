import test from 'node:test';
import assert from 'node:assert/strict';
import {bindPhotoCapture,captureScenePng,photoFilename} from '../src/photo-capture.js';

const png=new Blob(['test bytes'],{type:'image/png'});
test('photo names encode vehicle, camera and a filesystem-safe unique timestamp',()=>{
 assert.equal(photoFilename('BMW E34','Chase',new Date('2026-12-22T13:02:11.234Z')),
   'north-drive-bmw-e34-chase-2026-12-22T13-02-11-234Z.png');
});
test('redraw and requesting a PNG copy happen immediately in the same call stack',async()=>{
 const log=[];let finish;
 const promise=captureScenePng({width:200,height:100,toBlob(fn,type){log.push(type);finish=fn;}},
   ()=>{log.push('render');return true;});
 assert.deepEqual(log,['render','image/png']);
 finish(png);
 assert.equal(await promise,png);
});
test('capture refuses a missing or lost canvas, a tainted frame or a missing PNG',async()=>{
 const valid={width:200,height:100,toBlob:()=>{throw new Error('tainted frame');}};
 await assert.rejects(captureScenePng(undefined,()=>true),/unavailable/);
 await assert.rejects(captureScenePng(valid,()=>false),/unavailable/);
 await assert.rejects(captureScenePng(valid,()=>true),/tainted frame/);
 await assert.rejects(captureScenePng({...valid,toBlob:fn=>fn(null)},()=>true),/encoding failed/);
 await assert.rejects(captureScenePng({...valid,toBlob:fn=>fn(new Blob(['not a PNG']))},()=>true),/encoding failed/);
});
test('leaving pause invalidates a delayed picture; blocked download leaves the fallback',async()=>{
 const page=new EventTarget(),button=new EventTarget(),status={},preview={removeAttribute(name){delete this[name];}};
 let finish,redraws=0,clicks=0,allowed=false,removed=0,options;
 button.ownerDocument={defaultView:page,body:{append(){}},createElement(){return{
   click(){clicks++;options=[this.target,this.rel];throw new Error('browser policy');},remove(){removed++;}
 };}};
 const capture=bindPhotoCapture({canvas:{width:10,height:10,toBlob(fn){finish=fn;}},button,status,preview,
   canCapture:()=>allowed,redraw:()=>++redraws,filename:()=> 'north-drive.png'});
 const click=()=>button.dispatchEvent(new Event('click'));
 click();assert.equal(redraws,0);allowed=true;
 click();click();assert.equal(redraws,1);assert.equal(button.disabled,true);
 const late=finish;capture.reset();click();const current=finish;late(png);
 await Promise.resolve();
 assert.equal(clicks,0);assert.equal(preview.hidden,true);assert.equal(button.disabled,true);
 current(png);await Promise.resolve();assert.equal(clicks,1);assert.equal(removed,1);assert.deepEqual(options,['_blank','noopener']);
 assert.equal(preview.hidden,false);assert.match(preview.href,/^blob:/);
 assert.match(status.textContent,/Откройте/);
 const saved=preview.href;assert.deepEqual(await(await fetch(saved)).blob(),png);
 page.dispatchEvent(new Event('pagehide'));
 assert.equal(preview.hidden,true);await assert.rejects(fetch(saved));
});
