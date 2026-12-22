// Short original loop of continuously rolling rubber/snow texture. The
// amplitude envelope is cyclic grain, not scheduled impacts or click events.
export const ROAD_GRAIN_RATE=24000;
const unit=v=>Math.max(0,Math.min(1,Number(v)||0));
const smooth=t=>t*t*(3-2*t);
export function roadGrainMix(state,cockpit=false){
 const speed=Math.max(0,Math.min(145,Number(state.speed)||0));
 const shoulder=unit(state.shoulderLoad),snow=unit(state.snowLoad);
 const rolling=smooth(unit((speed-4)/41));
 return {
   gain:rolling*(.028*shoulder+.018*snow*(1-.49*shoulder))*(cockpit?.60:1),
   cutoff:(710+680*snow+speed*3.1)*(cockpit?.73:1),
   rate:.63+speed*.011,
 };
}
export function roadGrainLoop(){
 const length=76800,points=128,data=new Float32Array(length),env=new Float32Array(points);
 let seed=0x9e828235;
 const random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)/4294967296;};
 for(let i=0;i<points;i++)env[i]=.38+.62*random()**1.25;
 for(let i=0;i<length;i++)data[i]=random()*2-1;
 let fast=0,body=0,ground=0;
 const excite=white=>{fast+=.38*(white-fast);body+=.145*(fast-body);ground+=.022*(body-ground);};
 for(let i=length-1400;i<length;i++)excite(data[i]);
 for(let i=0;i<length;i++){
   const white=data[i];excite(white);
   const p=i*points/length,j=Math.floor(p),t=smooth(p-j);
   const grit=env[j]+(env[(j+1)%points]-env[j])*t;
   data[i]=grit*(.49*(fast-body)+.86*(body-ground)+.055*white);
 }
 return data;
}
export function makeRoadGrainAudio(ctx,ambientMix){
 const data=roadGrainLoop(),buffer=ctx.createBuffer(1,data.length,ROAD_GRAIN_RATE);
 buffer.getChannelData(0).set(data);
 const source=ctx.createBufferSource(),high=ctx.createBiquadFilter(),low=ctx.createBiquadFilter(),mix=ctx.createGain();
 source.buffer=buffer;source.loop=true;source.playbackRate.value=.63;
 high.type='highpass';high.frequency.value=89;high.Q.value=.54;
 low.type='lowpass';low.frequency.value=710;low.Q.value=.63;
 mix.gain.value=0;
 source.connect(high).connect(low).connect(mix).connect(ambientMix);
 source.start();
 let gain=0,cutoff=710,rate=.63;
 function set(next){
   const t=ctx.currentTime;
   if(next.gain!==gain){gain=next.gain;mix.gain.setTargetAtTime(gain,t,.072);}
   if(gain&&next.cutoff!==cutoff){cutoff=next.cutoff;low.frequency.setTargetAtTime(cutoff,t,.10);}
   if(gain&&next.rate!==rate){rate=next.rate;source.playbackRate.setTargetAtTime(rate,t,.11);}
 }
 return {set,stop:()=>set({gain:0})};
}
