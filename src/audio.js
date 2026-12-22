import {makeWiperAudio} from './wiper-audio.js';
import {makeRoadGrainAudio,roadGrainMix} from './road-grain-audio.js';
import {makeRainAudio} from './rain-audio.js';
const clamp=(a,b,c)=>Math.min(c,Math.max(b,a));
const tones={
 e34:[6,[.61,1,.72,.48,.21,.23,.18,.095,.07],[.80,.4,.75,.19,.15,.10,.08],.00,1],
 priora:[4,[.38,.66,1,.71,.43,.27,.12,.19,.08],[.48,.46,.54,.27,.23,.13],.00,1.14],
 f90:[8,[.83,.77,1,.48,.24,.31,.16,.12,.07],[.92,.72,.73,.32,.28,.14],.016,.86],
 jzx100:[6,[.46,.79,1,.72,.58,.21,.18,.13,.06],[.69,.55,.69,.32,.24,.13],.026,1.07],
 w212:[8,[1,.76,.53,.74,.36,.33,.23,.20,.10],[1,.55,.72,.36,.45,.25],.013,.72],
};
export function createAudio(){
 let ctx,master,motor,sub,throat,noise,grit,scrub,airFilter,wind,engineMix,ambientMix,turboGain,makeWave,muted=false,active=false, levels={volume:1,engine:1,environment:1};
 let configuration=tones.e34, current='e34';
 function setup() {
   const Context=window.AudioContext||window.webkitAudioContext;
   if(!Context)return;
   ctx=new Context();
   master=ctx.createGain();master.gain.value=0;
   engineMix=ctx.createGain();engineMix.gain.value=levels.engine;engineMix.connect(master);
   ambientMix=ctx.createGain();ambientMix.gain.value=levels.environment;ambientMix.connect(master);
   const comp=ctx.createDynamicsCompressor();comp.threshold.value=-16;comp.knee.value=20;master.connect(comp).connect(ctx.destination);
   makeWave=(amps)=>{
     const re=new Float32Array(amps.length+1),im=new Float32Array(amps.length+1);
     amps.forEach((v,i)=>{re[i+1]=v*Math.sin(i*.68);im[i+1]=v*Math.cos(i*.68);});
     return ctx.createPeriodicWave(re,im);
   };
   const engine=ctx.createOscillator(),exhaust=ctx.createOscillator(),turbo=ctx.createOscillator();
   turbo.type='sine';turbo.frequency.value=670;turboGain=ctx.createGain();turboGain.gain.value=0;turbo.connect(turboGain).connect(engineMix);
   engine.setPeriodicWave(makeWave(configuration[1]));
   exhaust.setPeriodicWave(makeWave(configuration[2]));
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
   engine.start();exhaust.start();turbo.start();src.start();
   return {engine,exhaust,turbo};
 }
 let nodes,rainTrack,rainUnavailable=false,wiperTrack,wiperUnavailable=false,grainTrack,grainUnavailable=false;
 function target(node,value,constant=.07){node.setTargetAtTime(value,ctx.currentTime,constant);}
 function output(){if(ctx)target(master.gain,active&&!muted?.77*levels.volume:0,.085);}
 return {
   unlock(){
     try {if(!ctx)nodes=setup();if(ctx?.state!=='running')ctx?.resume().catch(()=>{});}catch { /* gameplay remains available */ }
   },
   setVehicle(profile){
     if(profile.id===current)return;
     current=profile.id;configuration=tones[current]||tones.e34;
     if(nodes&&makeWave){
       nodes.engine.setPeriodicWave(makeWave(configuration[1]));
       nodes.exhaust.setPeriodicWave(makeWave(configuration[2]));
     }
   },
   setActive(v){active=v;if(!v){rainTrack?.(0);wiperTrack?.stop();grainTrack?.stop();}output();},
   setMuted(v){muted=v;if(v){wiperTrack?.stop();grainTrack?.stop();}output();},
   stopWipers(){wiperTrack?.stop();},
   wiperStroke(edge,cockpit,weather='rain'){
     if(!cockpit||!active||muted||!levels.volume||!levels.environment||!nodes||
        ctx?.state!=='running'||wiperUnavailable||(edge!=='reverse'&&edge!=='park'))return false;
     try {
       wiperTrack??=makeWiperAudio(ctx,ambientMix);
       return wiperTrack.play(edge,weather);
     }catch{wiperUnavailable=true;return false;}
   },
   setLevels({volume,engine,environment}){
     levels={volume:clamp(volume/100,0,1),engine:clamp(engine/100,0,1),environment:clamp(environment/100,0,1)};
     if(!levels.volume||!levels.environment){wiperTrack?.stop();grainTrack?.stop();}
     if(ctx&&engineMix&&ambientMix){
       target(engineMix.gain,levels.engine,.055);
       target(ambientMix.gain,levels.environment,.055);
       output();
     }
   },
   update(s,input,cockpit,rainStrength=0){
     if(!ctx||!nodes||ctx.state!=='running'||!active)return;
     if(rainStrength>0&&!rainTrack&&!rainUnavailable){
       try{rainTrack=makeRainAudio(ctx,ambientMix);}
       catch{rainUnavailable=true;/* Keep existing game audio available. */}
     }
     rainTrack?.(rainStrength,s.speed,cockpit);
     if(!cockpit)wiperTrack?.stop();
     const grain=!muted&&levels.volume&&levels.environment?roadGrainMix(s,cockpit):null;
     if(grain?.gain>0&&!grainTrack&&!grainUnavailable){
       try{grainTrack=makeRoadGrainAudio(ctx,ambientMix);}
       catch{grainUnavailable=true;/* Keep the existing road audio. */}
     }
     if(grain)grainTrack?.set(grain);else grainTrack?.stop();
     const load=Number(input.throttle||0),rpm=clamp(s.rpm,700,7450),speed=s.speed;
     const fire=rpm*configuration[0]/120;
     target(nodes.engine.frequency,fire,.055);target(nodes.exhaust.frequency,fire*.5,.060);
     target(motor.gain,.044+.063*load+.029*rpm/7200);
     target(sub.gain,(cockpit?.041:.052)+.034*load);
     target(throat.frequency,configuration[4]*((cockpit?400:645)+rpm*(cockpit?.119:.222)+145*load));
     target(turboGain.gain,configuration[3]*Math.min(1,rpm/4700)*load*load*(cockpit?.56:1),.115);
     target(nodes.turbo.frequency,540+rpm*.19+220*load,.115);
     target(noise.frequency,s.surface==='asphalt'?470+speed*2.9:590+speed*4.2);
     target(grit.gain,Math.min(.115,speed*.00071)*(s.surface==='asphalt'?.7:1.04));
     target(scrub.gain,Math.min(.085,Math.max(0,s.slip-.09)*.15)*Math.min(1,speed/23)*(s.surface==='asphalt'?1:.45));
     target(wind.gain,Math.min(.116,(speed/150)**2*.075)*(cockpit?.6:1));
     target(airFilter.frequency,400+speed*5.7);
   }
 };
}
