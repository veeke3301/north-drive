const clamp=(a,b,c)=>Math.min(c,Math.max(b,a));
export function createAudio(){
 let ctx,master,motor,sub,throat,noise,grit,scrub,airFilter,wind,engineMix,ambientMix,muted=false,active=false, levels={volume:1,engine:1,environment:1};
 function setup() {
   const Context=window.AudioContext||window.webkitAudioContext;
   if(!Context)return;
   ctx=new Context();
   master=ctx.createGain();master.gain.value=0;
   engineMix=ctx.createGain();engineMix.gain.value=levels.engine;engineMix.connect(master);
   ambientMix=ctx.createGain();ambientMix.gain.value=levels.environment;ambientMix.connect(master);
   const comp=ctx.createDynamicsCompressor();comp.threshold.value=-16;comp.knee.value=20;master.connect(comp).connect(ctx.destination);
   const wave=(amps)=>{
     const re=new Float32Array(amps.length+1),im=new Float32Array(amps.length+1);
     amps.forEach((v,i)=>{re[i+1]=v*Math.sin(i*.68);im[i+1]=v*Math.cos(i*.68);});
     return ctx.createPeriodicWave(re,im);
   };
   const engine=ctx.createOscillator(),exhaust=ctx.createOscillator();
   engine.setPeriodicWave(wave([.61,1,.72,.48,.21,.23,.18,.095,.07]));
   exhaust.setPeriodicWave(wave([.80,.4,.75,.19,.15,.10,.08]));
   motor=ctx.createGain();motor.gain.value=.022;sub=ctx.createGain();sub.gain.value=.034;
   throat=ctx.createBiquadFilter();throat.type='lowpass';throat.frequency.value=485;throat.Q.value=.75;
   engine.connect(motor).connect(throat);exhaust.connect(sub).connect(throat);throat.connect(engineMix);
   const src=ctx.createBufferSource(), buffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
   const pcm=buffer.getChannelData(0);let r=6533211,last=0;
   for(let i=0;i<pcm.length;i++){r=(Math.imul(r,1664525)+1013904223)|0;last=last*.14+(r/2147483648)*.86;pcm[i]=last;}
   src.buffer=buffer;src.loop=true;
   noise=ctx.createBiquadFilter();noise.type='bandpass';noise.Q.value=.71;
   grit=ctx.createGain();grit.gain.value=0;src.connect(noise).connect(grit).connect(ambientMix);
   const slipFilter=ctx.createBiquadFilter();slipFilter.type='bandpass';slipFilter.frequency.value=1550;slipFilter.Q.value=1.5;
   scrub=ctx.createGain();scrub.gain.value=0;src.connect(slipFilter).connect(scrub).connect(ambientMix);
   airFilter=ctx.createBiquadFilter();airFilter.type='lowpass';airFilter.frequency.value=425;
   wind=ctx.createGain();wind.gain.value=0;src.connect(airFilter).connect(wind).connect(ambientMix);
   engine.start();exhaust.start();src.start();
   return {engine,exhaust};
 }
 let nodes;
 function target(node,value,constant=.07){node.setTargetAtTime(value,ctx.currentTime,constant);}
 function output(){if(ctx)target(master.gain,active&&!muted?.77*levels.volume:0,.085);}
 return {
   unlock(){
     try {if(!ctx)nodes=setup();if(ctx?.state!=='running')ctx?.resume().catch(()=>{});}catch { /* gameplay remains available */ }
   },
   setActive(v){active=v;output();},
   setMuted(v){muted=v;output();},
   setLevels({volume,engine,environment}){
     levels={volume:clamp(volume/100,0,1),engine:clamp(engine/100,0,1),environment:clamp(environment/100,0,1)};
     if(ctx&&engineMix&&ambientMix){
       target(engineMix.gain,levels.engine,.055);
       target(ambientMix.gain,levels.environment,.055);
       output();
     }
   },
   update(s,input,cockpit){
     if(!ctx||!nodes||ctx.state!=='running'||!active)return;
     const load=Number(input.throttle||0),rpm=clamp(s.rpm,700,7450),speed=s.speed;
     const fire=rpm/20;
     target(nodes.engine.frequency,fire,.055);target(nodes.exhaust.frequency,fire*.5,.060);
     target(motor.gain,.044+.063*load+.029*rpm/7200);
     target(sub.gain,(cockpit?.041:.052)+.034*load);
     target(throat.frequency,(cockpit?400:645)+rpm*(cockpit?.119:.222)+145*load);
     target(noise.frequency,s.surface==='asphalt'?470+speed*2.9:590+speed*4.2);
     target(grit.gain,Math.min(.115,speed*.00071)*(s.surface==='asphalt'?.7:1.04));
     target(scrub.gain,Math.min(.085,Math.max(0,s.slip-.09)*.15)*Math.min(1,speed/23)*(s.surface==='asphalt'?1:.45));
     target(wind.gain,Math.min(.116,(speed/150)**2*.075)*(cockpit?.6:1));
     target(airFilter.frequency,400+speed*5.7);
   }
 };
}
