import * as T from 'three';

export const WIPER_MODES=Object.freeze(['off','slow','medium','fast','auto']);
const modes=Object.freeze({off:null,slow:[1.36,2.4],medium:[1.16,.52],fast:[.83,.08]});
const cap=(v,l=0,h=1)=>Math.max(l,Math.min(h,Number(v)||0));
const smooth=(t)=>t*t*(3-2*t);
const mix=(a,b,t)=>a+(b-a)*t;
const positive=(v)=>Math.max(0,Number(v)||0);
const randomFor=(seed)=>{
 let n=seed|0||1;
 return ()=>{n^=n<<13;n^=n>>>17;n^=n<<5;return (n>>>0)/4294967296;};
};

export function windshieldAperture(cfg){
 // Same attachment landmarks as cabin A pillars and headlining. A chart
 // unit equals the full windshield width even at its narrower upper edge,
 // so an on-glass arc is not stretched just because this is a trapezoid.
 const lower={width:cfg.width*.95,y:cfg.dashY+.070,z:cfg.dashZ-.126};
 const upper={width:cfg.width*.78,y:cfg.roofY+.004,z:-.202};
 return {lower,upper,aspect:Math.hypot(upper.y-lower.y,upper.z-lower.z)/(2*lower.width),
   taper:(1-upper.width/lower.width)*.5};
}

export function makeWindshieldFilm(cfg,{mobile=false,seed=48713,onWiperEdge}={}){
 const aperture=windshieldAperture(cfg),{aspect,taper}=aperture;
 const mirrored=cfg.side==='right',rand=randomFor(seed),capacity=mobile?62:106,particles=[];
 // All stations in glass chart metres/full width. Wiping contact begins at
 // the blade rubber, not at the arm's lower hinge.
 const blades=[
   {x:.229,y:-.015,inner:.154,outer:.427,park:.093,top:2.084},
   {x:.657,y:-.020,inner:.144,outer:.333,park:.139,top:1.817},
 ];
 let rain=0,snow=0,mode='off',phase=0,cycle=null,pause=0,incoming=0,countCleared=0,flights=0,dryTime=0;
 const kind=()=>rain>.001?'rain':snow>.001?'snow':null;
 const schedule=()=>mode==='auto'?
   (kind()==='snow'?(snow>=.74?modes.medium:snow>=.20?modes.slow:null):
    rain>=.62?modes.fast:rain>=.33?modes.medium:rain>.025?modes.slow:null):modes[mode];
 const angle=(blade,p)=>mix(blade.park,blade.top,smooth(1-Math.abs(2*p-1)));
 function emit(kind){
   const budget=kind==='snow'?Math.floor(capacity*.72):capacity;
   if(particles.length>=budget)return;
   if(kind==='snow'){
     // Crystals settle irregularly. The cool upper/side rim collects more
     // than the portion of the windshield close to the warm dash. There
     // is no full-pane opacity blanket, so a dirty peripheral strip never
     // causes an opaque curtain across the road.
     const edge=rand()<.49,fromTop=rand()<.68;
     const y=edge&&fromTop?aspect*(.68+rand()*.32):rand()*aspect;
     const lo=y/aspect*taper+.016,hi=1-lo;
     const x=edge&&!fromTop?(rand()<.5?lo+.13*rand():hi-.13*rand()):mix(lo,hi,rand());
     const r=.0026+rand()**1.65*.0052;
     particles.push({x,y,r,sheen:rand(),phase:rand()*Math.PI*2,flake:true});
   }else{
     const y=rand()*aspect,xMin=y/aspect*taper;
     const r=.0027+rand()**1.95*.0075;
     particles.push({x:mix(xMin+.012,1-xMin-.012,rand()),y,r,sheen:rand(),phase:rand()*Math.PI*2});
   }
 }
 function sweep(from,to){
   if(from===to||!particles.length)return;
   for(let i=particles.length-1;i>=0;i--){
     const d=particles[i];
     const x=mirrored?1-d.x:d.x;
     let cleared=false;
     for(const blade of blades){
       const dx=x-blade.x,dy=d.y-blade.y,len=Math.hypot(dx,dy);
       if(len<blade.inner-d.r||len>blade.outer+d.r)continue;
       const a=Math.atan2(dy,dx),pad=(d.r+.004)/len;
       const start=angle(blade,from),end=angle(blade,to);
       if(a>=Math.min(start,end)-pad&&a<=Math.max(start,end)+pad){cleared=true;break;}
     }
     if(cleared){particles.splice(i,1);countCleared++;}
   }
 }
 function advanceWipers(dt){
   let remaining=dt;
   // Split at the reversal and at park so no sector is skipped even at a
   // sparse mobile frame cadence or when the selector changes mid-sweep.
   for(let n=0;remaining>1e-8&&n<8;n++){
     if(!cycle){
       const active=schedule();
       if(!active)return;
       if(pause>remaining){pause-=remaining;return;}
       remaining-=pause;pause=0;phase=0;cycle=active;
     }
     const next=phase<.5?.5:1,until=(next-phase)*cycle[0];
     const step=Math.min(remaining,until);
     const target=step===until?next:phase+step/cycle[0];
     const reverses=phase<.5&&target===.5;
     sweep(phase,target);phase=target;remaining-=step;
     if(reverses&&kind())onWiperEdge?.('reverse',kind());
     if(phase===1){
       const finished=cycle;cycle=null;phase=0;pause=finished[1];flights++;
       if(kind())onWiperEdge?.('park',kind());
     }
   }
 }
 function configure(next={}){
   const before=kind();
   if(next.rain!==undefined)rain=cap(next.rain);
   if(next.snow!==undefined)snow=cap(next.snow);
   const after=kind();
   if(after&&before!==after&&particles.some(p=>Boolean(p.flake)!==(after==='snow'))){
     particles.length=0;countCleared=0;phase=0;cycle=null;pause=0;incoming=0;
   }
   if(WIPER_MODES.includes(next.wipers)&&next.wipers!==mode){
     mode=next.wipers;pause=0; // immediate engagement; an existing sweep parks first.
   }
 }
 function step(dt,{speed=0,reducedMotion=false}={}){
   const seconds=cap(dt,0,.25);
   if(!seconds)return;
   // A selected dry cabin has no overlay; any old film drains while hidden.
   const weather=kind();
   if(!weather){
     dryTime+=seconds;
     if(dryTime>.42)particles.length=0;
     countCleared=0;phase=0;cycle=null;pause=0;incoming=0;
     return;
   }
   dryTime=0;
   incoming+=seconds*(weather==='snow'?1+13*snow:2+28*rain);
   while(incoming>=1){incoming--;emit(weather);}
   // Snow crystals adhere to the cold glass; unlike drops, a flake is not
   // dragged across the pane by the car's speed in a single frame.
   if(!reducedMotion&&weather==='rain'){
     const airflow=cap(positive(speed)/145),pull=(airflow-.25)*.017;
     for(let i=particles.length-1;i>=0;i--){
       const d=particles[i],mass=.5+d.r*72;
       d.y+=seconds*pull*mass;d.x+=seconds*Math.cos(d.phase)*.0028*mass;
       const edge=d.y/aspect*taper+.007;
       if(d.y<0||d.y>aspect||d.x<edge||d.x>1-edge)particles.splice(i,1);
     }
   }
   advanceWipers(seconds);
 }
 function endpoints(){
   return blades.map(b=>{
     const a=angle(b,phase),x=(u)=>mirrored?1-u:u;
     const at=r=>[x(b.x+Math.cos(a)*r),b.y+Math.sin(a)*r];
     return {pivot:[x(b.x),b.y],base:at(b.inner),tip:at(b.outer),angle:a};
   });
 }
 function reads(){return {rain,mode,phase,moving:!!cycle,drops:particles.length,cleared:countCleared,sweeps:flights,mirrored,capacity,
   ...(kind()==='snow'?{snow,flakes:particles.length}:null)};}
 return {aperture,configure,step,endpoints,reads,particles,hasFilm:()=>kind()!==null};
}

function paintCrystal(ctx,{x,y,r,sheen,phase}){
 // Original silhouette and frosted branch marks, not beads of liquid or an
 // imported snow sprite. Keep alpha well below a solid white screen.
 ctx.beginPath();
 for(let i=0;i<9;i++){
   const angle=phase+i*Math.PI*2/9;
   const length=r*(.44+(i%3)*.10+sheen*.11);
   const px=x+Math.cos(angle)*length,py=y+Math.sin(angle)*length*.83;
   if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
 }
 ctx.closePath();ctx.fillStyle='rgba(190,213,223,.46)';ctx.fill();
 ctx.beginPath();
 for(let i=0;i<5;i++){
   const angle=phase+i*Math.PI*2/5,len=r*(.75+((i+2)%3)*.10);
   ctx.moveTo(x,y);ctx.lineTo(x+Math.cos(angle)*len,y+Math.sin(angle)*len*.87);
 }
 ctx.strokeStyle='rgba(222,239,244,.58)';ctx.lineWidth=.00081+sheen*.00065;ctx.stroke();
}

function paneGeometry({lower,upper,taper}){
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute([
   -lower.width,lower.y,lower.z,lower.width,lower.y,lower.z,
   -upper.width,upper.y,upper.z,upper.width,upper.y,upper.z,
 ],3));
 g.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,taper,1,1-taper,1],2));
 g.setIndex([0,1,3,0,3,2]);g.computeBoundingSphere();
 return g;
}

/** Place mesh in the cabin group once, configure intentional rain/wipers, then
 * update only from the displayed cockpit. No DOM canvas/texture while dry. */
export function makeWindshield(cfg,{mobile=false,seed,onWiperEdge,createCanvas=()=>document.createElement('canvas')}={}){
 const state=makeWindshieldFilm(cfg,{mobile,seed,onWiperEdge});
 const material=new T.MeshBasicMaterial({transparent:true,side:T.DoubleSide,forceSinglePass:true,depthWrite:false,toneMapped:false});
 const mesh=new T.Mesh(paneGeometry(state.aperture),material);
 mesh.visible=false;mesh.renderOrder=4;mesh.name='cockpit-windshield-film';
 let canvas=null,ctx,texture,clock=1,visible=false;
 const aspect=state.aperture.aspect;
 function prepare(){
   if(canvas)return;
   canvas=createCanvas();
   canvas.width=mobile?256:384;canvas.height=mobile?128:192;
   ctx=canvas.getContext('2d',{alpha:true});
   texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
   texture.generateMipmaps=false;texture.minFilter=T.LinearFilter;
   material.map=texture;material.needsUpdate=true;
 }
 function draw(){
   const w=canvas.width,h=canvas.height;
   ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,w,h);
   ctx.setTransform(w,0,0,-h/aspect,0,h);
   for(const d of state.particles){
     if(d.flake){paintCrystal(ctx,d);continue;}
     const {x,y,r,sheen}=d;
     const k=.74+.48*sheen;
     ctx.beginPath();ctx.ellipse(x,y,r*.79,r*k,-.20,0,Math.PI*2);
     ctx.fillStyle='rgba(29,43,51,.24)';ctx.fill();
     ctx.strokeStyle='rgba(8,19,25,.35)';ctx.lineWidth=.0011;ctx.stroke();
     ctx.beginPath();ctx.ellipse(x-r*.16,y+r*.28,r*.44,r*.20,-.26,0,Math.PI*2);
     ctx.fillStyle='rgba(225,242,248,.58)';ctx.fill();
     ctx.beginPath();ctx.ellipse(x+r*.27,y-r*.29,r*.23,r*.13,.60,0,Math.PI*2);
     ctx.fillStyle='rgba(148,185,196,.29)';ctx.fill();
   }
   const line=(a,b,width,style)=>{
     ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.lineWidth=width;ctx.strokeStyle=style;ctx.stroke();
   };
   ctx.lineCap='round';
   for(const {pivot,base,tip} of state.endpoints()){
     line(pivot,base,.0065,'rgba(14,20,24,.87)');
     line(base,tip,.0105,'rgba(9,14,18,.97)');
     const raised=v=>[v[0],v[1]+.003];
     line(raised(base),raised(tip),.0025,'rgba(80,90,94,.66)');
   }
   texture.needsUpdate=true;
 }
 function update({active=false,dt=0,speed=0,reducedMotion=false}={}){
   const wet=state.hasFilm();
   if(active)state.step(dt,{speed,reducedMotion});
   const next=active&&wet;
   mesh.visible=next;
   if(!next){visible=false;return;}
   prepare();
   clock+=cap(dt,0,.25);
   // Reduced motion still shows the physical blade on request, with no
   // drifting droplet animation. One upload per drawn texture, never per drop.
   const interval=reducedMotion?1/18:mobile?1/22:1/30;
   if(!visible||clock>=interval){clock=0;draw();}
   visible=true;
 }
 function dispose(){mesh.removeFromParent();mesh.geometry.dispose();material.dispose();texture?.dispose();}
 return {mesh,configure:state.configure,update,dispose,reads:state.reads};
}
