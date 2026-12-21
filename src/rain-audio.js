// Original colored rain wash with short roof/glass-like impacts.
// Fixed small buffer, generated lazily on the first audible rain update.
export const RAIN_SAMPLE_RATE=24000;
const clamp=(value,lo,hi)=>Math.max(lo,Math.min(hi,Number(value)||0));
export function rainLoop(sampleRate=RAIN_SAMPLE_RATE){
 const rate=Math.round(clamp(sampleRate,12000,48000)),n=Math.round(rate*4.8);
 const samples=new Float32Array(n);
 let seed=0x5cfc931d;
 const random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)/4294967296;};
 for(let i=0;i<n;i++)samples[i]=random()*2-1;
 let wash=0,slow=0;
 const k=1-Math.exp(-2*Math.PI*880/rate),l=1-Math.exp(-2*Math.PI*105/rate);
 for(let i=n-Math.min(1400,n);i<n;i++){
   wash+=k*(samples[i]-wash);slow+=l*(wash-slow);
 }
 for(let i=0;i<n;i++){
   const white=samples[i];wash+=k*(white-wash);slow+=l*(wash-slow);
   samples[i]=.094*white+.57*(wash-slow);
 }
 for(let j=0;j<390;j++){
   const at=Math.floor(random()*n),large=j<34;
   const amp=(large?.11:.044)*(.4+.9*random()),tone=(large?440:780)+random()*(large?650:2950);
   const length=Math.round(rate*(large?.011:.0055)*(1+.45*random()));
   for(let i=0;i<length;i++){
     const x=i/length,decay=x*Math.exp(-7*x)*15;
     const a=2*Math.PI*tone*i/rate;
     samples[(at+i)%n]+=amp*decay*(.68*Math.sin(a)+.32*(random()*2-1));
   }
 }
 return samples;
}
export function rainMix(amount,kph,cockpit){
 const rain=clamp(amount,0,1),flow=clamp(kph,0,140)/140;
 return cockpit
   ?{gain:rain*(.045+flow*.010),cutoff:1220+flow*440}
   :{gain:rain*(.052+flow*.019),cutoff:4400+flow*2700};
}
export function makeRainAudio(ctx,ambientMix){
 const data=rainLoop(),buffer=ctx.createBuffer(1,data.length,RAIN_SAMPLE_RATE);
 buffer.getChannelData(0).set(data);
 const source=ctx.createBufferSource(),high=ctx.createBiquadFilter(),low=ctx.createBiquadFilter(),gain=ctx.createGain();
 source.buffer=buffer;source.loop=true;
 high.type='highpass';high.frequency.value=155;high.Q.value=.57;
 low.type='lowpass';low.frequency.value=1220;low.Q.value=.54;
 gain.gain.value=0;
 source.connect(high).connect(low).connect(gain).connect(ambientMix);
 source.start();
 let lastGain=0,lastCutoff=1220;
 return function setRain(amount,kph=0,cockpit=false){
   const next=rainMix(amount,kph,cockpit),t=ctx.currentTime;
   if(next.gain!==lastGain){gain.gain.setTargetAtTime(next.gain,t,.11);lastGain=next.gain;}
   if(next.gain&&next.cutoff!==lastCutoff){low.frequency.setTargetAtTime(next.cutoff,t,.14);lastCutoff=next.cutoff;}
 };
}
