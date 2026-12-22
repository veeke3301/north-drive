import test from 'node:test';
import assert from 'node:assert/strict';
import {createCar,resetCar,stepCar} from '../src/physics.js';
import {sampleSummerRoad} from '../src/season.js';
import {sampleRoad} from '../src/road.js';
import {createAudio} from '../src/audio.js';
import {roadGrainMix,roadGrainLoop,ROAD_GRAIN_RATE} from '../src/road-grain-audio.js';

test('rolling audio reacts to the first tire shoulder contact, before the HUD changes',()=>{
 const s=80,dry=sampleSummerRoad(s),edge=dry.width/2;
 const middle=createCar(),right=createCar(),left=createCar();
 for(const c of [middle,right,left])Object.assign(c,{s,v:12.5});
 right.offset=edge-.4;left.offset=-right.offset;
 for(const c of [middle,right,left])stepCar(c,{},1/120,dry);
 assert.equal(middle.shoulderLoad,0);assert.equal(middle.snowLoad,0);
 assert.equal(right.surface,'asphalt');assert.equal(left.surface,'asphalt');
 assert.ok(Math.abs(right.shoulderLoad-.5)<1e-10);
 assert.equal(right.shoulderLoad,left.shoulderLoad);
 assert.equal(right.snowLoad,0);
 assert.equal(roadGrainMix(middle).gain,0);
 assert.ok(roadGrainMix(right).gain>.013);
 const values=Array.from({length:41},(_,i)=>{
   const c=createCar();Object.assign(c,{s,offset:edge-1.1+i*.055,v:12.5});
   stepCar(c,{},1/120,dry);return c.shoulderLoad;
 });
 assert.equal(values[0],0);assert.equal(values.at(-1),1);
 assert.ok(values.every((v,i)=>!i||v>=values[i-1]));
 const winter=createCar();winter.v=12.5;stepCar(winter,{},1/120,sampleRoad(0));
 assert.equal(winter.shoulderLoad,0);assert.ok(winter.snowLoad>.9);
 assert.ok(roadGrainMix(winter).gain>.015);
 assert.ok(roadGrainMix(winter,true).gain<roadGrainMix(winter).gain);
 resetCar(winter);assert.equal(winter.shoulderLoad,0);assert.equal(winter.snowLoad,0);
 assert.equal(roadGrainMix({...right,speed:0}).gain,0);
});

test('one small road texture buffer is deterministic and colored',()=>{
 const pcm=roadGrainLoop();
 assert.equal(ROAD_GRAIN_RATE,24000);assert.equal(pcm.length,76800);
 assert.deepEqual(pcm,roadGrainLoop());
 let squares=0,deltas=0,peak=0;
 for(let i=0;i<pcm.length;i++){
   squares+=pcm[i]**2;deltas+=(pcm[i]-pcm[(i+1)%pcm.length])**2;
   peak=Math.max(peak,Math.abs(pcm[i]));
 }
 assert.ok(Math.sqrt(squares/pcm.length)>.065 && peak<.8);
 assert.ok(deltas/squares<1.5);
});

test('rolling texture is lazy; mute, mixer, pause and garage silence it',()=>{
 const gains=[],sources=[];
 const param=(value=0)=>({value,target:value,setTargetAtTime(next){this.target=next;}});
 const node=props=>({...props,connect(next){this.next=next;return next;}});
 class AudioContext {
   constructor(){this.currentTime=1;this.sampleRate=48000;this.state='running';this.destination=node({});}
   createGain(){const n=node({gain:param()});gains.push(n);return n;}
   createDynamicsCompressor(){return node({threshold:param(),knee:param()});}
   createPeriodicWave(){return {};}
   createOscillator(){return node({frequency:param(),setPeriodicWave(){},start(){}});}
   createBiquadFilter(){return node({frequency:param(),Q:param()});}
   createBuffer(_channels,length){const data=new Float32Array(length);return {getChannelData:()=>data};}
   createBufferSource(){const n=node({playbackRate:param(1),start(){this.started=true;}});sources.push(n);return n;}
 }
 const saved=globalThis.window;globalThis.window={AudioContext};
 const audio=createAudio(),s={speed:45,rpm:2200,surface:'asphalt',slip:0,shoulderLoad:0,snowLoad:0};
 try{
   audio.unlock();audio.setActive(true);audio.update(s,{},false);
   assert.equal(sources.length,1);
   s.shoulderLoad=.5;audio.update(s,{},false);assert.equal(sources.length,2);
   const [master,,ambient]=gains,grain=sources[1].next.next.next;
   assert.equal(grain.next,ambient);assert.equal(ambient.next,master);
   assert.ok(grain.gain.target>.013);
   audio.setMuted(true);audio.update(s,{},false);assert.equal(grain.gain.target,0);
   audio.setMuted(false);
   audio.setLevels({engine:100,volume:100,environment:0});
   audio.update(s,{},false);assert.equal(grain.gain.target,0);
   audio.setLevels({engine:100,volume:0,environment:100});
   audio.update(s,{},false);assert.equal(grain.gain.target,0);
   audio.setLevels({engine:100,volume:100,environment:100});
   audio.update(s,{},false);assert.ok(grain.gain.target>0);
   audio.setActive(false);audio.update(s,{},false);assert.equal(grain.gain.target,0);
   audio.setActive(true);audio.update({...s,speed:0}, {},false);
   assert.equal(grain.gain.target,0);assert.equal(sources.length,2);
 }finally{
   if(saved===undefined)delete globalThis.window;else globalThis.window=saved;
 }
});
