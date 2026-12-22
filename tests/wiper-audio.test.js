import test from 'node:test';
import assert from 'node:assert/strict';
import {CABINS} from '../src/cabins.js';
import {makeWindshieldFilm} from '../src/windshield-film.js';
import {wiperPulse,WIPER_SAMPLE_RATE} from '../src/wiper-audio.js';
import {createAudio} from '../src/audio.js';

test('rubber wiper pulses are deterministic, distinct and start/end at zero',()=>{
 const one=wiperPulse('reverse'),two=wiperPulse('park');
 assert.equal(WIPER_SAMPLE_RATE,24000);
 assert.equal(one.length,3552);assert.equal(two.length,2232);
 assert.equal(wiperPulse('loading'),null);
 for(const a of [one,two]){
   assert.equal(a[0],0);assert.equal(a.at(-1),0);
   let square=0,peak=0,edge=0;
   for(let i=0;i<a.length;i++){
     assert.ok(Number.isFinite(a[i]));
     square+=a[i]*a[i];peak=Math.max(peak,Math.abs(a[i]));
     if(i<24||i>a.length-25)edge=Math.max(edge,Math.abs(a[i]));
   }
   assert.ok(Math.sqrt(square/a.length)>.016&&peak<.25&&edge<.003);
 }
 assert.deepEqual(one,wiperPulse('reverse'));
});

test('one sound event only when rainy or snowy rubber actually reaches a physical edge',()=>{
 for(const wet of ['rain','snow']){
   const got=[],f=makeWindshieldFilm(CABINS.e34,{onWiperEdge:(...args)=>got.push(args)});
   f.configure({[wet]:.78,wipers:'fast'});
   f.step(.25);f.step(.16);assert.deepEqual(got,[]);
   f.step(.01);assert.deepEqual(got,[['reverse',wet]]);
   for(let i=0;i<60;i++)f.step(0);
   assert.equal(got.length,1);
   f.step(.25);f.step(.16);assert.deepEqual(got,[['reverse',wet],['park',wet]]);
   f.configure({[wet]:0});f.step(.25);f.step(.25);
   assert.equal(got.length,2);
 }
});

test('cab audio filters duplicate/paused/muted edges and frees completed sources',()=>{
 const gainNodes=[],sources=[],contexts=[];
 const param=(value=0)=>({value,target:value,setTargetAtTime(next){this.target=next;}});
 const node=props=>({...props,connect(next){this.next=next;return next;},disconnect(){this.disconnected=true;}});
 class AudioContext {
   constructor(){this.currentTime=1;this.sampleRate=48000;this.state='running';this.destination=node({});contexts.push(this);}
   createGain(){const n=node({gain:param()});gainNodes.push(n);return n;}
   createDynamicsCompressor(){return node({threshold:param(),knee:param()});}
   createPeriodicWave(){return {};}
   createOscillator(){return node({frequency:param(),setPeriodicWave(){},start(){}});}
   createBiquadFilter(){return node({frequency:param(),Q:param()});}
   createBuffer(_channels,length,sampleRate){const data=new Float32Array(length);return {sampleRate,getChannelData:()=>data};}
   createBufferSource(){const n=node({start(){this.started=true;},stop(when){this.stops=when;}});sources.push(n);return n;}
 }
 const saved=globalThis.window;globalThis.window={AudioContext};
 const audio=createAudio(),car={speed:0,rpm:850,surface:'asphalt',slip:0};
 try{
   assert.equal(audio.wiperStroke('reverse',true),false);
   assert.equal(contexts.length,0);
   audio.unlock();audio.setActive(true);
   const ctx=contexts[0],ambient=gainNodes[2],master=gainNodes[0];
   assert.equal(audio.wiperStroke('reverse',false),false);
   assert.equal(audio.wiperStroke('reverse',true),true);
   assert.equal(sources.length,2);
   const reverse=sources.at(-1);
   assert.equal(reverse.next.next,ambient);assert.equal(ambient.next,master);
   assert.equal(audio.wiperStroke('reverse',true),false);
   ctx.currentTime=1.42;assert.equal(audio.wiperStroke('park',true,'snow'),true);
   const park=sources.at(-1);
   assert.notEqual(park.buffer,reverse.buffer);
   assert.ok(park.next.gain.value<reverse.next.gain.value);
   assert.equal(reverse.next.gain.target,0);assert.ok(reverse.stops>1.42);
   reverse.onended();
   assert.ok(reverse.disconnected&&reverse.next.disconnected);
   ctx.currentTime=2;audio.setActive(false);
   assert.equal(park.next.gain.target,0);assert.equal(master.gain.target,0);
   assert.equal(audio.wiperStroke('reverse',true),false);
   audio.setActive(true);
   assert.equal(sources.length,3);
   audio.setMuted(true);assert.equal(audio.wiperStroke('reverse',true),false);
   audio.setMuted(false);
   audio.setLevels({volume:100,engine:0,environment:0});
   assert.equal(audio.wiperStroke('reverse',true),false);
   audio.setLevels({volume:0,engine:0,environment:100});
   assert.equal(audio.wiperStroke('reverse',true),false);
   audio.setLevels({volume:100,engine:0,environment:100});
   assert.equal(audio.wiperStroke('reverse',true),true);
   assert.equal(sources.at(-1).buffer,reverse.buffer);
   audio.update(car,{throttle:0},false);
   assert.equal(sources.at(-1).next.gain.target,0);
 }finally{
   if(saved===undefined)delete globalThis.window;else globalThis.window=saved;
 }
});
