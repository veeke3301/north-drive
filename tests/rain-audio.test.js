import test from 'node:test';
import assert from 'node:assert/strict';
import {rainLoop,rainMix,RAIN_SAMPLE_RATE} from '../src/rain-audio.js';
import {createAudio} from '../src/audio.js';

test('original rain loop is deterministic, bounded and colored rather than white hiss',()=>{
 const samples=rainLoop(),again=rainLoop();
 assert.equal(samples.length,Math.round(RAIN_SAMPLE_RATE*4.8));
 assert.deepEqual(samples,again);
 let dc=0,squares=0,rough=0,peak=0;
 for(let i=0;i<samples.length;i++){
   const x=samples[i],next=samples[(i+1)%samples.length];
   assert.ok(Number.isFinite(x));dc+=x;squares+=x*x;
   rough+=(next-x)**2;peak=Math.max(peak,Math.abs(x));
 }
 assert.ok(Math.abs(dc/samples.length)<.002 && peak<.8);
 assert.ok(Math.sqrt(squares/samples.length)>.055);
 assert.ok(rough/squares<1.6,'neighbor correlation distinguishes this from white noise');
 assert.ok(Math.abs(samples[0]-samples.at(-1))<.25,'wrap does not make a transient click');
 assert.deepEqual(rainMix(0,200,true),{gain:0,cutoff:1660});
 const inside=rainMix(.53,80,true),outside=rainMix(.53,80,false);
 assert.ok(outside.gain>inside.gain&&outside.cutoff>inside.cutoff);
 assert.ok(outside.gain>0&&outside.gain<.08);
});
test('audio routes rain through environment and master, stops on pause, and starts only with rain',()=>{
 const gains=[],filters=[],sources=[];
 const param=(value=0)=>({value,target:value,setTargetAtTime(next){this.target=next;}});
 const node=props=>({...props,connect(next){this.next=next;return next;}});
 class AudioContext {
   constructor(){this.currentTime=1;this.sampleRate=48000;this.state='running';this.destination=node({});}
   createGain(){const n=node({gain:param()});gains.push(n);return n;}
   createDynamicsCompressor(){return node({threshold:param(),knee:param()});}
   createPeriodicWave(){return {};}
   createOscillator(){return node({frequency:param(),setPeriodicWave(){},start(){}});}
   createBiquadFilter(){const n=node({frequency:param(),Q:param()});filters.push(n);return n;}
   createBuffer(_channels,length){const data=new Float32Array(length);return {getChannelData:()=>data};}
   createBufferSource(){const n=node({start(){this.started=true;}});sources.push(n);return n;}
 }
 const saved=globalThis.window;globalThis.window={AudioContext};
 try{
   const audio=createAudio(),s={speed:45,rpm:2200,surface:'asphalt',slip:0};
   audio.setLevels({volume:65,engine:80,environment:75});
   audio.unlock();audio.setActive(true);audio.update(s,{throttle:.3},false);
   assert.equal(sources.length,1,'dry running keeps only the existing road noise');
   audio.update(s,{throttle:0},false,.53);
   assert.equal(sources.length,2,'opt-in lazily creates one additional rain source');
   const [master,engine,ambient]=gains;
   const source=sources[1],low=source.next.next,rain=low.next;
   assert.equal(source.loop,true);assert.ok(source.started);
   assert.equal(rain.next,ambient);assert.equal(ambient.next,master);assert.notEqual(rain.next,engine);
   const outside=rain.gain.target,upper=low.frequency.target;assert.ok(outside>0&&upper>4000);
   audio.update(s,{throttle:0},true,.53);
   assert.ok(rain.gain.target<outside&&low.frequency.target<upper);
   audio.setLevels({volume:65,engine:80,environment:0});
   assert.equal(ambient.gain.target,0);
   audio.setLevels({volume:0,engine:80,environment:75});
   assert.equal(master.gain.target,0);
   audio.setLevels({volume:65,engine:80,environment:75});
   assert.equal(master.gain.target,.77*.65);assert.equal(ambient.gain.target,.75);
   audio.setMuted(true);assert.equal(master.gain.target,0);
   audio.setMuted(false);assert.equal(master.gain.target,.77*.65);
   audio.setActive(false);
   assert.equal(rain.gain.target,0);assert.equal(master.gain.target,0);
   audio.update(s,{throttle:0},false,.53);assert.equal(rain.gain.target,0,'hidden/paused update cannot rearm rain');
   audio.setActive(true);audio.update(s,{throttle:0},false);
   assert.equal(rain.gain.target,0,'garage update does not reuse driving weather');
   assert.equal(sources.length,2,'no new graph on wet/dry or camera changes');
 }finally{
   if(saved===undefined)delete globalThis.window;else globalThis.window=saved;
 }
});
