import {makeSignalLenses,signalLens} from './turn-signals.js';
import * as T from 'three';

// VAZ-2170 four-door saloon, early front and rear bumpers (not Priora 2).
// The two 2007 MIMS photographs are visual references only; no pixels or meshes imported.
export const PRIORA_EXT_REFERENCES=Object.freeze({
 manufacturer:'https://static.lada.ru/vaz/files/exp_manual/re_lada_priora_22-10-08.pdf#page=80',
 front:'https://commons.wikimedia.org/wiki/File:LADA_Priora_2170_front.jpg',
 rear:'https://commons.wikimedia.org/wiki/File:LADA_Priora_2170_rear.JPG',
});
const mat=(color,metalness=.1,roughness=.46,emissive=0)=>new T.MeshStandardMaterial({color,metalness,roughness,emissive,emissiveIntensity:0,side:T.DoubleSide});
const rubber=mat(0x191c1e,.06,.65),fin=mat(0x3f4547,.34,.45),silver=mat(0xa6b2b4,.57,.30),clear=mat(0xb9c6c6,.35,.30);
const darkReflector=mat(0x74828a,.43,.32),amber=mat(0xc37825,.16,.37),red=mat(0x7e1d25,.20,.35),plate=mat(0xe0ded4,.05,.53);
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
const oval=(x,y,w,h,n=18)=>Array.from({length:n},(_,i)=>[x+w*Math.cos(i*2*Math.PI/n),y+h*Math.sin(i*2*Math.PI/n)]);
const rect=(x,y,w,h,k=.14)=>[[x-w+k*w,y-h],[x+w-k*w,y-h],[x+w,y-h+k*h],[x+w,y+h-k*h],[x+w-k*w,y+h],[x-w+k*w,y+h],[x-w,y+h-k*h],[x-w,y-h+k*h]];
export function prioraFasciaDepth(y,u,front){
 const fade=1-smooth((Math.abs(u)-.91)/.09);
 if(front)return fade*(.017+.036*smooth((y-.53)/.12)+.037*(1-smooth((y-.42)/.10)));
 return -fade*(.015+.025*smooth((y-.55)/.12)+.018*(1-smooth((y-.42)/.10)));
}

// Skin-bound path: central cap -> corner of the bumper -> curved side of the wing.
// Fraction u=1 is the end of the front/rear skin; the continuation behind the
// corner is parameterised along the real swept side surface, not a floating quad.
function wrap(c,d,s,u,y,l,api){
 const {facePt,sideAt,sweptAt}=api;
 if(u<=1)return facePt(c,u*s,y,d,l);
 const end=d<0?c.frontZ:c.rearZ;
 const z=end-d*(u-1)*.52,edge=facePt(c,.998*s,y,d,0);
 const [x]=sideAt(c,s,z,y,l*.68);
 const jitter=1-smooth((u-1)/.065);
 return [mix(x,edge[0]+s*l*.25,jitter),y,mix(sweptAt(c,z,1),edge[2]+d*l,jitter)];
}
export function prioraFascia(c,paint,api){
 const {facade,facePt,linePath,shell,materials}=api,items=[],signals=makeSignalLenses(amber);
 const beam=mat(0xc1ced0,.28,.24,0xffe6bb),tail=mat(0x9c202a,.19,.30,0xed2330);
 const add=(p,d,m,s=1,l=.009)=>items.push(facade(c,p,d,m,s,l));
 const line=(p,d,m,s=1,l=.016,width=.006)=>items.push(linePath(p.map(([u,y])=>facePt(c,u*s,y,d,l)),width,width,m));
 const wp=(p,d,s,m,l)=>{
   // Fan triangulation only used on convex polygons and smooth circles.
   const mid=p.reduce((q,[u,y])=>[q[0]+u/p.length,q[1]+y/p.length],[0,0]),v=[...wrap(c,d,s,...mid,l,api)],ix=[];
   p.forEach(([u,y],i)=>{v.push(...wrap(c,d,s,u,y,l,api));ix.push(0,1+i,1+(i+1)%p.length);});items.push(shell(v,ix,m));
 };
 const strip=(rows,d,s,m,l)=>{
   const p=[],ix=[];rows.forEach(([u,t,b],i)=>{p.push(...wrap(c,d,s,u,b,l,api),...wrap(c,d,s,u,t,l,api));if(i){const n=i*2;ix.push(n-2,n,n+1,n-2,n+1,n-1);}});items.push(shell(p,ix,m));
 };
 // Thin bright upper blade and oval badge, deep five-slat pre-facelift radiator grille.
 const grille=[[-.478,.751],[-.416,.682],[-.333,.624],[-.238,.613],[.238,.613],[.333,.624],[.416,.682],[.478,.751],[.389,.763],[.16,.767],[-.16,.767],[-.389,.763]];
 add(grille,-1,rubber);
 for(let i=0;i<5;i++){
   const y=.631+i*.026,x=.303+i*.037;
   line([[-x,y+.004],[-x*.52,y],[0,y-.003],[x*.52,y],[x,y+.004]],-1,fin,1,.020,.008);
 }
 line([[-.467,.753],[-.26,.760],[0,.762],[.26,.760],[.467,.753]],-1,silver,1,.027,.014);
 add(oval(0,.698,.077,.023,22),-1,materials.chrome,1,.031);add(oval(0,.699,.063,.017,22),-1,rubber,1,.035);
 line([[-.039,.693],[-.006,.692],[.021,.705],[.016,.711]],-1,silver,1,.040,.005);
 const low=[[-.806,.467],[-.743,.402],[-.589,.378],[.589,.378],[.743,.402],[.806,.467],[.665,.482],[-.665,.482]];
 add(low,-1,rubber);
 for(let j=0;j<3;j++){const y=.398+j*.028,x=.670+j*.043;line([[-x,y+.010],[-x*.68,y],[0,y-.003],[x*.68,y],[x,y+.010]],-1,fin,1,.014,.010);}
 add(rect(0,.548,.359,.067),-1,materials.gasket,1,.015);add(rect(0,.548,.338,.052),-1,materials.plate,1,.022);
 // Deep trunk recess and bright garnish above the plate, no wide red light on the lid.
 add([[-.497,.762],[-.459,.632],[.459,.632],[.497,.762],[.420,.799],[-.420,.799]],1,fin);
 add(rect(0,.708,.378,.057),1,materials.trim,1,.014);add(rect(0,.709,.356,.048),1,plate,1,.020);
 line([[-.49,.784],[-.245,.794],[0,.799],[.245,.794],[.49,.784]],1,silver,1,.020,.013);
 add(oval(0,.853,.051,.019),1,silver,1,.018);add(oval(0,.853,.038,.012),1,fin,1,.023);
 for(const s of [-1,1]){
   const head=[[.488,.725,.659],[.526,.747,.650],[.624,.769,.646],[.753,.793,.640],[.888,.824,.638],[.979,.848,.642],[1.030,.852,.650],[1.092,.846,.672],[1.155,.803,.753]];
   strip(head,-1,s,rubber,.010);
   strip(head.slice(1).map(([u,t,b])=>[u,t-.008,b+.008]),-1,s,silver,.017);
   // Three faceted halogen compartments under a common lens, not LED bars.
   for(const [u,y,w,h] of [[.581,.691,.057,.032],[.740,.714,.086,.053],[.923,.730,.092,.064]]){
     wp(oval(u,y,w,h),-1,s,darkReflector,.022);wp(oval(u,y+.002,w*.81,h*.82),-1,s,beam,.027);
     wp(oval(u+.010,y+.001,w*.34,h*.37,14),-1,s,darkReflector,.029);
     wp(oval(u+.019,y+.011,w*.20,h*.15,12),-1,s,clear,.032);
     for(const k of [-.65,.53]){
       const x=u+w*k;
       wp([[x-.004,y-.60*h],[x+.005,y-.64*h],[x+.015,y-.12*h],[x+.007,y+.57*h],[x+.002,y+.58*h],[x+.006,y-.12*h]],-1,s,silver,.031);
     }
   }
   strip([[1.032,.839,.665],[1.084,.830,.693],[1.135,.800,.748]],-1,s,darkReflector,.023);
   wp([[1.032,.808],[1.049,.832],[1.082,.822],[1.114,.793],[1.106,.757],[1.078,.744],[1.043,.769]],-1,s,signalLens(signals,s),.033);
   add(rect(.713,.436,.057,.032),-1,darkReflector,s,.019);
   // High triangular rear lamps on the rear quarters. The clear centre band
   // remains visible from the side; the boot itself is entirely painted.
   const rr=[[.638,.861,.644],[.658,.890,.636],[.741,.895,.632],[.857,.899,.630],[.970,.897,.638],[1.041,.889,.651],[1.125,.854,.670],[1.218,.790,.691],[1.278,.723,.707]];
   strip(rr,1,s,rubber,.010);
   strip(rr.slice(1,-1).map(([u,t,b])=>[u,t-.009,b+.008]),1,s,red,.018);
   strip([[.662,.865,.813],[.750,.880,.817],[.855,.884,.817],[.974,.877,.818],[1.043,.862,.815],[1.117,.832,.805],[1.150,.810,.799]],1,s,tail,.022);
   strip([[.666,.759,.724],[.700,.795,.711],[.777,.806,.712],[.897,.808,.716],[.984,.807,.725],[1.054,.803,.743],[1.107,.788,.754],[1.142,.770,.763]],1,s,clear,.025);
   wp(oval(.858,.760,.043,.030,14),1,s,signalLens(signals,s),.028);
   const re=[[.548,.445],[.579,.412],[.771,.413],[.817,.447],[.801,.465],[.577,.461]];add(re,1,red,s,.018);
   line([[.641,.883],[.622,.822],[.612,.701],[.620,.627],[.547,.605],[.26,.597],[0,.597]],1,rubber,s,.018,.006);
 }
 return {items,glow:[beam],tail,signals};
}

export function prioraPanelDetails(c,paint,{zAt,sideAt,sweptAt,topPoint,shell,linePath,block},signals){
 const parts=[];
 const top=(t,u,dy=.004)=>{let [x,y,z]=topPoint(c,zAt(c,t),u);return [x,y+dy,z];};
 for(const s of [-1,1]){
   const side=(t,y,h=.005)=>{const z=zAt(c,t),p=sideAt(c,s,z,y,h);p[2]=sweptAt(c,z,1);return p;};
   // Hood shoulders terminate at the swept headlamp; secondary creases run into the A-posts.
   parts.push(linePath([[-.481,.766],[-.438,.811],[-.367,.819],[-.293,.835],[-.245,.849]].map(([t,u])=>top(t,u*s)),.006,.005,rubber));
   parts.push(linePath([[-.487,.417],[-.429,.482],[-.356,.545],[-.301,.628],[-.248,.740]].map(([t,u])=>top(t,u*s)),.010,.005,paint));
   const strip=[[-.19,.449],[-.12,.450],[.04,.452],[.160,.460],[.204,.467]].map(([t,y])=>side(t,y,.009));
   parts.push(linePath(strip,.015,.013,paint),linePath(strip.map(p=>[p[0],p[1]-.010,p[2]]),.004,.003,rubber));
   for(const t of [.003,.234]){
     const p=side(t,.786,.009);
     parts.push(block(.010,.036,.126,...p,rubber),block(.018,.021,.111,p[0]+.006*s,p[1]+.004,p[2],paint));
   }
   // Oval amber fender repeater, present on the early 2170 without mirror indicators.
   const lens=Array.from({length:14},(_,i)=>side(-.231+.0085*Math.cos(i*Math.PI/7),.733+.016*Math.sin(i*Math.PI/7),.010));
   const ix=[];for(let i=1;i<lens.length-1;i++)ix.push(0,i,i+1);parts.push(shell(lens.flat(),ix,signals?signalLens(signals,s):amber));
   parts.push(linePath([[.328,.851],[.382,.789],[.445,.748],[.486,.707]].map(([t,u])=>top(t,u*s)),.006,.005,rubber));
   const ledge=[[-.20,.269],[-.13,.233],[.085,.232],[.189,.251]].map(([t,y])=>side(t,y,.012));
   parts.push(linePath(ledge,.024,.016,paint));
 }
 return new T.Group().add(...parts);
}

// A continuous steel shell under the glazing removes the light leaks between
// individual pane plates, and allows a genuinely painted C-pillar around the
// recognizable 2170 fixed quarterlight. All panes follow the same analytic skin.
export function prioraGreenhouse(c,paint,{zAt,shapeAt,shell,linePath,profileAt,tint,blackGlass}){
 const parts=[],roof=c.design.glass;
 const cross=t=>{
   const [w,y]=profileAt(roof,t);
   const z=zAt(c,t),[sw,,h]=shapeAt(c,z);
   return {z,w:w*c.width*.5,y,low:h-.035,sw:sw*c.width*.5*.956};
 };
 const top=(t,u,dy=0)=>{
   const q=cross(t);return [u*q.w,q.y-.032*u*u+dy,q.z];
 };
 const side=(s,t,v,out=0)=>{
   const q=cross(t);return [s*(mix(q.sw,q.w,v)+.006*Math.sin(Math.PI*v)+out),mix(q.low,q.y-.032,v),q.z];
 };
 const grid=(a,b,f,material,name)=>{
   const pts=[],ix=[];
   for(let i=0;i<a.length;i++)for(let j=0;j<b.length;j++){
     pts.push(...f(a[i],b[j]));
     if(i&&j){const q=i*b.length+j,v=q-b.length;ix.push(v-1,q,q-1,v-1,v,q);}
   }
   parts.push(shell(pts,ix,material,name));
 };
 const series=(n,a=0,b=1)=>Array.from({length:n+1},(_,i)=>mix(a,b,i/n));
 const t0=roof[0][0],t1=roof.at(-1)[0],cols=series(14,-1,1);
 // Exact nominal crown station is included in the sampling.
 const stations=[...new Set([...series(24,t0,t1),...roof.map(r=>r[0])])].sort((a,b)=>a-b);
 grid(stations,cols,(t,u)=>top(t,u),paint,'2170-roof-and-pillars');
 // Two triangles per segment instead of a separate six-face box at every
 // point on the windscreen seal. A miter tangent keeps tight corners closed.
 function seal(path,norm){
   const pp=[],ix=[],N=path.length-1,normal=new T.Vector3(...norm).normalize();
   for(let i=0;i<N;i++){
     const a=new T.Vector3(...path[(i+N-1)%N]),b=new T.Vector3(...path[(i+1)%N]);
     const edge=b.sub(a).normalize().cross(normal).normalize().multiplyScalar(.0042);
     const mid=new T.Vector3(...path[i]).addScaledVector(normal,.0012);
     pp.push(...mid.clone().sub(edge).toArray(),...mid.add(edge).toArray());
     const k=2*i,q=2*((i+1)%N);ix.push(k,q,q+1,k,q+1,k+1);
   }
   parts.push(shell(pp,ix,rubber,'2170-glass-weatherstrip'));
 }
 tint.side=T.DoubleSide;blackGlass.side=T.DoubleSide;
 for(const front of [true,false]){
   const bounds=u=>front?[-.247+.009*u*u,-.091-.013*u*u]:[.190+.009*u*u,.332-.013*u*u];
   const project=(v,u,dy=.0045)=>{const [a,b]=bounds(u);return top(mix(a,b,v),u,dy);};
   // Dense samples keep the visor/glass from sinking into the steel header as its curvature changes.
   const rows=series(20),uv=series(16,-.948,.948);
   grid(rows,uv,(v,u)=>project(v,u),tint,front?'2170-windscreen':'2170-backlight');
   const outline=[...uv.map(u=>project(0,u,.0058)),...rows.slice(1).map(v=>project(v,uv.at(-1),.0058)),
     ...[...uv].reverse().slice(1).map(u=>project(1,u,.0058)),...[...rows].reverse().slice(1).map(v=>project(v,uv[0],.0058))];
   seal(outline,[0,.77,front?-.64:.64]);
 }
 for(const s of [-1,1]){
   grid(stations,[0,.36,.71,1],(t,v)=>side(s,t,v),paint,'2170-side-stamping');
   const pane=(rails,name)=>{
     const pts=[],ix=[],topEdge=[],botEdge=[];
     for(let i=0;i<rails.length-1;i++){
       for(let j=0;j<(i===rails.length-2?5:4);j++){
         const a=rails[i],b=rails[i+1],f=j/4,t=mix(a[0],b[0],f);
         const lo=mix(a[1],b[1],f),hi=mix(a[2],b[2],f);const n=pts.length/3;
         const p=side(s,t,lo,.008),q=side(s,t,hi,.008);
         for(let k=0;k<=3;k++)pts.push(...side(s,t,mix(lo,hi,k/3),.008));
         topEdge.push(q);botEdge.push(p);
         if(n)for(let k=0;k<3;k++)ix.push(n-4+k,n+k,n+k+1,n-4+k,n+k+1,n-3+k);
       }
     }
     parts.push(shell(pts,ix,blackGlass,name));
     seal([...botEdge,...topEdge.reverse(),botEdge[0]],[s,.18,0]);
   };
   pane([[-.231,.12,.22],[-.217,.090,.817],[-.173,.073,.920],[-.106,.061,.936],[-.060,.064,.937],[.036,.070,.929]],'2170-front-door-glass');
   pane([[.056,.073,.929],[.134,.080,.930],[.183,.089,.908],[.214,.111,.861],[.233,.132,.786]],'2170-rear-door-glass');
   pane([[.247,.146,.748],[.262,.166,.701],[.281,.185,.581],[.301,.221,.309]],'2170-fixed-quarter-glass');
 }
 return new T.Group().add(...parts);
}
