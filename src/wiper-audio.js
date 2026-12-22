// Original cabin-only rubber brush + low geared-motor sound, synthesized once.
export const WIPER_SAMPLE_RATE=24000;
const seconds=Object.freeze({reverse:.148,park:.093});
export function wiperPulse(edge){
 if(!Object.hasOwn(seconds,edge))return null;
 const n=Math.round(WIPER_SAMPLE_RATE*seconds[edge]),data=new Float32Array(n);
 const reverse=edge==='reverse';
 let seed=reverse?0x2a829b1c:0x7160ba55,brush=0,wash=0,phase=0;
 for(let i=1;i<n-1;i++){
   const x=i/(n-1),t=i/WIPER_SAMPLE_RATE;
   seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
   const noise=(seed>>>0)/2147483648-1;
   brush+=.24*(noise-brush);wash+=.047*(brush-wash);
   const env=Math.sin(Math.PI*x)**1.35;
   const pace=reverse?135+105*x:190-79*x;
   phase+=2*Math.PI*pace/WIPER_SAMPLE_RATE;
   const motor=.049*Math.sin(phase)+.014*Math.sin(phase*2.02);
   const rubber=(brush-wash)*(.17+.16*Math.sin(Math.PI*x))+.015*noise;
   const body=Math.sin(2*Math.PI*(reverse?237:177)*t)*Math.exp(-x*7)*(reverse?.039:.067);
   data[i]=env*(rubber+motor+body);
 }
 return data;
}

export function makeWiperAudio(ctx,ambientMix){
 const buffers=new Map();
 let current=null,last=-Infinity;
 function stop(){
   if(!current)return;
   const voice=current,t=ctx.currentTime;
   current=null;
   voice.gain.gain.setTargetAtTime(0,t,.006);
   try{voice.source.stop(t+.028);}catch{ /* already ended */ }
 }
 function play(edge,weather='rain'){
   if(!Object.hasOwn(seconds,edge)||ctx.currentTime-last<.218)return false;
   let buffer=buffers.get(edge);
   if(!buffer){
     const pcm=wiperPulse(edge);
     buffer=ctx.createBuffer(1,pcm.length,WIPER_SAMPLE_RATE);
     buffer.getChannelData(0).set(pcm);
     buffers.set(edge,buffer);
   }
   stop();
   const source=ctx.createBufferSource(),gain=ctx.createGain(),voice={source,gain};
   source.buffer=buffer;
   gain.gain.value=(edge==='reverse'?.079:.068)*(weather==='snow'?.87:1);
   source.connect(gain).connect(ambientMix);
   source.onended=()=>{
     if(current===voice)current=null;
     source.disconnect();gain.disconnect();
   };
   source.start();current=voice;last=ctx.currentTime;
   return true;
 }
 return {play,stop};
}
