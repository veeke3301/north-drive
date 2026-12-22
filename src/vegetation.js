import {BufferGeometry,Float32BufferAttribute,Color} from 'three';
import {seeded} from './road.js';

const TAU=Math.PI*2;
const c=(x)=>new Color(x);
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const norm=(a)=>{const l=Math.hypot(...a)||1;return a.map(v=>v/l);};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const offset=(p,d,k)=>p.map((x,i)=>x+d[i]*k);

function builder(){
 const points=[], colors=[], idx=[];
 function add(p,col){points.push(...p);colors.push(col.r,col.g,col.b);return points.length/3-1;}
 function tri(a,b,c){idx.push(a,b,c);}
 function finish(){
   const geo=new BufferGeometry();
   geo.setAttribute('position',new Float32BufferAttribute(points,3));
   geo.setAttribute('color',new Float32BufferAttribute(colors,3));
   geo.setIndex(idx);geo.computeVertexNormals();geo.computeBoundingSphere();return geo;
 }
 return {add,tri,finish};
}
function stem(g, centers, widths, ringSides, tint){
 const rings=[];
 for(let i=0;i<centers.length;i++){
   const prev=centers[i>0?i-1:i],next=centers[i<centers.length-1?i+1:i];
   const up=norm(next.map((v,d)=>v-prev[d]));
   const right=norm(cross(up,Math.abs(up[0])<.9?[1,0,0]:[0,0,1]));
   const front=cross(right,up),ring=[];
   for(let j=0;j<ringSides;j++){
     const a=j*TAU/ringSides;
     ring.push(g.add(offset(offset(centers[i],right,Math.cos(a)*widths[i]),front,Math.sin(a)*widths[i]),tint(i,j)));
   }
   if(i){const p=rings[i-1];for(let j=0;j<ringSides;j++){
     const k=(j+1)%ringSides;g.tri(p[j],p[k],ring[k]);g.tri(p[j],ring[k],ring[j]);
   }}
   rings.push(ring);
 }
}

const unit=x=>Math.max(0,Math.min(1,x));
const sprigGreen=c(0x415c48),newNeedles=c(0x6a7956),needleShade=c(0x263e34);
const snowLight=c(0xe0e9e9),snowShade=c(0xadbdc1),spruceBark=c(0x514539);

// A woody branch bends down under snow and has a narrow raised fan above a
// shaded underside. Two upper edges carry the white cap instead of painting
// an entire triangle or whorl the same colour.
function bough(g,root,a,len,width,drop,rise,height,bark,cover,shape,coarse,compact=false){
 const dir=[Math.cos(a),0,Math.sin(a)],left=[-dir[2],0,dir[0]];
 const center=t=>{
   const p=offset(offset(root,dir,t*len),left,width*Math.sin(t*2.7)*shape*.39);
   p[1]+=rise*Math.sin(t*2.15)-drop*t*t;return p;
 };
 const green=sprigGreen.clone().lerp(newNeedles,bark),under=needleShade.clone().lerp(green,.19);
 const tip=g.add(center(1),green),start=g.add(root,under);
 let previous=null;
 for(const t of coarse?[.53]:[.21,.52,.79]){
   const p=center(t),w=width*(.62+.38*Math.sin(t*3.11))*(1.15-.52*t),h=height*(.84+.23*Math.sin(t*3.7));
   const frost=unit(cover*(.66+.36*Math.sin(t*2.7+shape*1.35)**2));
   const paint=[
     under.clone().lerp(green,.62),green.clone().lerp(snowLight,frost*.95),
     green.clone().lerp(snowShade,frost*.84),under.clone().lerp(green,.44),under,
   ];
   const sides=[
     offset(p,left,w),[p[0]+left[0]*w*.51,p[1]+h,p[2]+left[2]*w*.51],
     [p[0]-left[0]*w*.41,p[1]+h*.91,p[2]-left[2]*w*.41],
     offset(p,left,-w*(.87+.10*shape)),[p[0],p[1]-h*.47,p[2]],
   ];
   // At a distance, one snowy ridge keeps the fuller silhouette in budget
   // without allocating another material or adding a foliage pass.
   const ring=compact?[g.add(sides[0],paint[0]),g.add(mix(sides[1],sides[2],.48),paint[1]),
     g.add(sides[3],paint[3]),g.add(sides[4],paint[4])]:sides.map((v,k)=>g.add(v,paint[k]));
   for(let j=0;j<ring.length;j++){
     const k=(j+1)%ring.length;
     if(!previous)g.tri(start,ring[j],ring[k]);
     else {g.tri(previous[j],ring[j],ring[k]);g.tri(previous[j],ring[k],previous[k]);}
   }
   previous=ring;
 }
 for(let j=0;j<previous.length;j++)g.tri(tip,previous[(j+1)%previous.length],previous[j]);
 return center;
}

export function growWinterSpruce(seed,far=false){
 const rng=seeded(seed),g=builder(),spin=rng()*TAU;
 const bx=(rng()-.5)*.064,bz=(rng()-.5)*.067;
 const wide=.91+.19*rng(),crownBias=(rng()-.50)*.116;
 const trunk=y=>[bx*y+.012*Math.sin(5.1*y)*y,y,bz*y-.011*Math.sin(y*5.9)*y];
 const bark=(row,j)=>spruceBark.clone().multiplyScalar(.69+.08*j+.19*Math.sin(row*1.3+j*1.76)**2);
 const knots=far?[0,.33,.68,.98]:[0,.13,.29,.47,.66,.82,.99];
 stem(g,knots.map(trunk),knots.map(y=>.021*(1-y)**.81+.0013),far?4:6,bark);
 const levels=far?[.16,.33,.48,.64,.78,.9]:[.14,.24,.35,.45,.54,.66,.72,.83,.88];
 let primary=0,secondary=0;
 for(let l=0;l<levels.length;l++){
   const h=levels[l]+(rng()-.50)*(far?.050:.068);
   const count=l<levels.length-2?(far?4:5):(far?(l===levels.length-1?3:4):4);
   const phase=spin+l*2.39996+(rng()-.5)*.71;
   for(let k=0;k<count;k++){
     const a=phase+k*TAU/count+(rng()-.50)*(far?.52:.64);
     // A shallow windward gap and uneven branch starts disguise the whorl
     // without changing planting positions or creating floating cones.
     const y=Math.max(.083,h+(rng()-.50)*(far?.058:.105)),t=1-y;
     const sector=Math.cos(a-spin-.73*y);
     const len=(.047+.231*t**.81+crownBias*t)*wide*(.78+.23*rng()+.18*sector);
     const trunkward=trunk(y),jig=rng()-.5,snow=rng()>.30?.38+.59*rng():.09+.26*rng();
     const lift=.009+.022*rng(),drop=.024+.046*t+.011*jig;
     const axis=bough(g,trunkward,a,len,len*(far?.37:.31),drop,lift,.008+.021*t,.18+rng()*.49,snow,jig,far,far);
     primary++;
     if(!far)for(let q=0;q<2;q++){
       const sign=q?1:-1,from=axis(.30+q*.22+rng()*.11);
       const direction=a+sign*(.73+rng()*.46);
       const twig=len*(.39-.075*q+rng()*.15);
       bough(g,from,direction,twig,twig*(.33+.13*rng()),drop*(.44+rng()*.38),.009+.013*rng(),.006+.012*t,.24+rng()*.44,
         snow*(.41+.56*rng()),jig*sign,true);
       secondary++;
     }
   }
 }
 bough(g,trunk(.872),spin+.70,.053,.025,-.103,.039,.017,.51,.73,.11,true);
 const geo=g.finish();
 geo.userData={kind:'winter-spruce',far,primary,secondary};return geo;
}

// Under-canopy trees merge into a distant, backlit forest mass. Four
// staggered courses of wide branch fans leave irregular slivers of sky;
// only the upper ridge carries subdued frost. This is rigid 3D geometry,
// not camera-facing cards (no billboard rotation/sorting as the car moves).
export function growWinterSpruceDepth(seed){
 const rng=seeded(seed),g=builder(),spin=rng()*TAU;
 const bx=(rng()-.5)*.062,bz=(rng()-.5)*.075;
 const at=y=>[bx*y+.012*Math.sin(5.1*y)*y,y,bz*y];
 stem(g,[0,.36,.78,.982].map(at),[.019,.011,.006,.0012],3,(i,j)=>spruceBark.clone().multiplyScalar(.69+.08*j));
 const levels=[.24,.43,.62,.80];
 for(let l=0;l<levels.length;l++){
   const h=levels[l]+(rng()-.50)*.059;
   for(let k=0;k<3;k++){
     const a=spin+l*2.4+k*TAU/3+(rng()-.50)*.66;
     const y=h+(rng()-.5)*.146;
     const len=(.053+.271*(1-y)**.78)*(.76+.39*rng());
     const frost=.14+.28*rng();
     bough(g,at(y),a,len,len*(.42+.14*rng()),.035+.058*(1-y),
       .014+.032*rng(),.018+.032*(1-y),.05+.19*rng(),frost,rng()-.5,true,true);
   }
 }
 bough(g,at(.82),spin+.93,.061,.031,-.155,.045,.019,.15,.38,.16,true,true);
 const geo=g.finish();
 geo.userData={kind:'winter-spruce-depth'};return geo;
}

function birch(seed,far=false){
 const rng=seeded(seed),g=builder();
 const milk=c(0xc9d2ce),warm=c(0x8c9290),dark=c(0x344044),twig=c(0x515c59);
 const bend1=(rng()-.49)*.12,bend2=(rng()-.35)*.13;
 function at(y){return [bend1*y+.06*Math.sin(y*4.1)*y,y,bend2*y];}
 const bands=far?10:21,courses=[],radii=[];
 const scars=Array.from({length:bands+1},()=>[rng(),Math.floor(rng()*6)]);
 for(let i=0;i<=bands;i++){
   const y=i/bands;courses.push(at(y));radii.push(.020*(1-y)**.62+.002);
 }
 stem(g,courses,radii,far?4:6,(i,j)=>{
   const [patch,angle]=scars[i],ring=angle===j||j===((angle+1)%6);
   if(patch>.61&&ring)return dark;
   return milk.clone().lerp(warm,i/bands*.46+patch*.22);
 });
 const stems=far?5:9;
 for(let n=0;n<stems;n++){
   const angle=n*2.39+(rng()-.5)*.9;
   const y=.23+n*.62/stems,p=at(y),dir=[Math.cos(angle),0,Math.sin(angle)];
   const length=(1-y)*(.23+rng()*.20),hum=(.49+rng()*.29)*(1-y);
   const elbow=offset(p,dir,length*.67);elbow[1]+=hum*.40;
   const end=offset(p,dir,length);end[1]+=hum;
   stem(g,[p,elbow,end],[.009*(1-y)+.002,.0042,.0014],far?3:4,(i,j)=> i===0 ? milk : i===1 ? warm : twig);
   if(!far)for(let k=0;k<4;k++){
     const a=mix(elbow,end,k*.18+.07);
     const q=offset(a,[Math.cos(angle+.63*(-1)**k),0,Math.sin(angle+.63*(-1)**k)],length*(.19+rng()*.27));
     q[1]+=.044+rng()*.087;
     const knee=mix(a,q,.51);knee[1]-=.011;
     stem(g,[a,knee,q],[.003,.0019,.0006],3,()=>twig);
   }
 }
 return g.finish();
}

function brush(seed){
 const rng=seeded(seed),g=builder(),straw=c(0x77705a),shadow=c(0x4c5145),tip=c(0xa6a086);
 for(let i=0;i<10;i++){
   const x=(rng()-.5)*.7,z=(rng()-.5)*.7,h=.37+rng()*.65;
   const [sx,sz]=[(rng()-.44)*.70,(rng()-.35)*.68];
   const w=.026+rng()*.041,from=[x,0,z],mid=[x+sx*.27,h*.67,z+sz*.30],end=[x+sx,h,z+sz];
   const a=g.add([from[0]-w,from[1],from[2]-w*.23],shadow);
   const b=g.add([from[0]+w,from[1],from[2]+w*.23],straw);
   const e=g.add([mid[0]-w*.56,mid[1],mid[2]+w*.12],straw);
   const f=g.add([mid[0]+w*.64,mid[1],mid[2]-w*.14],tip);
   const t=g.add(end,tip); g.tri(a,b,f);g.tri(a,f,e);g.tri(e,f,t);
 }
 return g.finish();
}

export const vegetation = {
 spruce:[growWinterSpruce(884),growWinterSpruce(392),growWinterSpruce(51)],
 spruceFar:growWinterSpruce(97,true),
 spruceDepth:growWinterSpruceDepth(651),
 birch:[birch(21),birch(699)],
 birchFar:birch(89,true),
 brush:brush(954),
};

const ease=(a,b,n)=>{const t=Math.max(0,Math.min(1,(n-a)/(b-a)));return t*t*(3-2*t);};
export function winterBiome(s,side=1) {
 const hill=.54*Math.sin(s*.0037+.30)+.19*Math.sin(s*.0086+side*.64)+.30*Math.cos(s*.0014-1.42);
 const meadow=ease(.03,.52,hill);
 const grove=ease(.18,.70,.60*Math.cos(s*.0065+side*.9)+.40*Math.sin(s*.0113-.36)+meadow*.24-side*.07);
 const gully=ease(-.5,.4,Math.sin(s*.013-1.35));
 return {meadow,grove,gully,cover:Math.max(.15,Math.min(1,.95-.77*meadow+.045*side))};
}
