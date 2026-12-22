import {BufferGeometry,Float32BufferAttribute,Color} from 'three';
import {seeded} from './road.js';
import {birchFanUV,BIRCH_BARK_UV} from './birch-foliage.js';
const TAU=Math.PI*2;
const point=(x=0,y=0,z=0)=>[x,y,z];
const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const travel=(a,d,len)=>a.map((v,i)=>v+d[i]*len);
const scale=(a,k)=>a.map(v=>v*k);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const normalize=a=>scale(a,1/(Math.hypot(...a)||1));
const axis=a=>[Math.cos(a),0,Math.sin(a)];
const colour=hex=>new Color(hex);
const clamp=(v,l,h)=>Math.max(l,Math.min(v,h));
const birchLeaf=[0x617b3e,0x567841,0x648345,0x6d8544,0x819454].map(colour);
const pineLeaf=[0x335744,0x3f6344,0x476947,0x3d5d42,0x516f4a].map(colour);
const paleBark=colour(0xcdc6b3),greyBark=colour(0x9a967e),scar=colour(0x514c38);
const pineBark=colour(0x73563c),youngBark=colour(0xa57d50);
const occlusion=colour(0x283b25);
const mixScalar=(a,b,t)=>a+(b-a)*t;

function builder(leafCards){
 const pos=[],rgb=[],idx=[],uv=[];
 const add=(p,c,tex=BIRCH_BARK_UV)=>{pos.push(...p);rgb.push(c.r,c.g,c.b);if(leafCards)uv.push(...tex);return pos.length/3-1;};
 const tri=(a,b,c)=>idx.push(a,b,c);
 function build(kind,far){
   const geo=new BufferGeometry();
   geo.setAttribute('position',new Float32BufferAttribute(pos,3));
   geo.setAttribute('color',new Float32BufferAttribute(rgb,3));
   if(kind==='birch')geo.setAttribute('uv',new Float32BufferAttribute(uv,2));
   geo.setIndex(idx);geo.computeVertexNormals();geo.computeBoundingSphere();
   geo.userData={kind,far};return geo;
 }
 return {add,tri,build};
}
function stem(g,centers,widths,sides,paint){
 const rings=[];
 for(let i=0;i<centers.length;i++){
   const prev=centers[i?i-1:i],next=centers[i<centers.length-1?i+1:i];
   const up=normalize(next.map((v,d)=>v-prev[d]));
   const right=normalize(cross(up,Math.abs(up[0])<.9?[1,0,0]:[0,0,1]));
   const front=cross(right,up),ring=[];
   for(let j=0;j<sides;j++){
     const a=j*TAU/sides,r=widths[i]*(1+.12*Math.sin(a*3+1.23));
     const p=travel(travel(centers[i],right,Math.cos(a)*r),front,Math.sin(a)*r);
     ring.push(g.add(p,paint(i,j,a)));
   }
   if(i){const p=rings[i-1];for(let j=0;j<sides;j++){
     const k=(j+1)%sides;g.tri(p[j],p[k],ring[k]);g.tri(p[j],ring[k],ring[j]);
   }}
   rings.push(ring);
 }
}
// Two intersecting, cupped branch fans use the baked leaf cutouts. A
// silhouette has real gaps instead of the solid faces of a sphere.
function leafFan(g,root,a,len,width,lift,roll,base,tile,far){
 const directions=axis(a),across=axis(a+Math.PI*.5);
 const pos=(u,v)=>{
   const w=Math.sin(u*Math.PI*.85+.18)*width*(1-.18*u);
   return [
     clamp(root[0]+directions[0]*u*len+across[0]*w*v,-.365,.365),
     root[1]+u*lift+Math.sin(u*Math.PI)*.016+w*v*roll,
     clamp(root[2]+directions[2]*u*len+across[2]*w*v,-.365,.365)
   ];
 };
 const ink=(u,v)=>occlusion.clone().lerp(base,clamp(.72+.24*u+.055*v,0,1))
   .multiplyScalar(.97+.16*u+.05*v);
 const vert=(u,v)=>g.add(pos(u,v),ink(u,v),birchFanUV(tile,(v+1)*.5,u));
 if(far){
   const a=vert(0,-1),b=vert(1,-1),c=vert(1,1),d=vert(0,1),e=vert(.50,0);
   g.tri(a,b,e);g.tri(b,c,e);g.tri(c,d,e);g.tri(d,a,e);
 }else{
   const i=[];
   for(const u of [0,.5,1])for(const v of [-1,0,1])i.push(vert(u,v));
   for(const j of [0,1,3,4]){g.tri(i[j],i[j+3],i[j+4]);g.tri(i[j],i[j+4],i[j+1]);}
 }
}
function birch(g,rng,seed,far){
 const bend=(rng()-.36)*.114,drift=(rng()-.60)*.108,narrow=seed%2===0?.92:1.04;
 const trunk=y=>[y*(bend+.039*Math.sin(5.1*y)),y,drift*y+.016*Math.sin(y*4.4)*y];
 const knots=far?9:19,centers=[],radii=[];
 const bark=(row,j,a)=>paleBark.clone().lerp(greyBark,.18+.21*Math.sin(a+.7)**2+(row/knots)*.22 + (row<3?.13:0))
   .lerp(scar,(Math.sin(row*3.71+j*.82+seed)>.62&&row>2)?.72:(row<2?.36:.07));
 for(let j=0;j<=knots;j++){
   const y=.962*j/knots;centers.push(trunk(y));radii.push(.021*(1-y)**.77+.0014);
 }
 stem(g,centers,radii,far?4:6,bark);
 const count=far?7:9,start=rng()*TAU;
 for(let j=0;j<count;j++){
   const t=j/(count-1),y=.285+t*.475,base=trunk(y),a=start+j*2.39996+(rng()-.5)*.51;
   const d=axis(a);
   const length=narrow*(.137+.082*Math.sin((.12+.90*t)*Math.PI))*(.80+rng()*.24);
   const elbow=add(travel(base,d,length*.53),point(0,(1-y)*.25,0));
   const tip=add(travel(base,d,length),point(0,(1-y)*(.42+rng()*.10),0));
   stem(g,[base,elbow,tip],[.0073*(1-y)+.003,.0044*(1-y)+.0014,.0011],far?3:4,
     (i,j)=>bark(7+i*2,j,a).lerp(greyBark,i*.16));
   const spread=.062+.023*(1-t)+rng()*.024;
   const bg=birchLeaf[(j+seed)%birchLeaf.length];
   for(let k=0;k<(far?2:3);k++){
     const anchor=lerp(elbow,tip,.05+k*.34),turn=a+(k===1?-1:1)*(.52+.20*k)+(.44*rng()-.22);
     const len=spread*(1.70+rng()*.50),wide=spread*(.77+rng()*.26);
     const rise=.020+(1-t)*.027+rng()*.028;
     const tile=(j+k+seed)%4;
     leafFan(g,anchor,turn,len,wide,rise,(k===1?-1:1)*(.26+rng()*.52),bg,tile,far);
     leafFan(g,anchor,turn+(.92+(k%2?-.21:.21)),len*.87,wide*.81,rise*.89,-.30-rng()*.52,bg,(tile+1)%4,far);
   }
 }
 const crown=trunk(.855);
 for(let i=0;i<2;i++)leafFan(g,crown,start+i*2.35,.105,.065,.132,.52-i*.79,birchLeaf[2+i],i+1,far);
}

function needles(g,from,to,w,bush,base,shade,rng){
 const d=normalize([to[0]-from[0],0,to[2]-from[2]]);
 const normal=[-d[2],0,d[0]],p=lerp(from,to,.50+rng()*.16);
 const top=g.add(add(p,point(0,bush,0)),base);
 const left=g.add(travel(p,normal,w),base.clone().multiplyScalar(.82+rng()*.21));
 const bottom=g.add(add(p,point(0,-bush*.56,0)),shade);
 const right=g.add(travel(p,normal,-w*.94),shade.clone().lerp(base,.63));
 const root=g.add(from,shade),tip=g.add(to,base);
 g.tri(root,left,top);g.tri(root,top,right);g.tri(root,bottom,left);g.tri(root,right,bottom);
 g.tri(tip,top,left);g.tri(tip,right,top);g.tri(tip,left,bottom);g.tri(tip,bottom,right);
}
function pine(g,rng,far){
 const bend=(rng()-.37)*.105,drift=(rng()-.50)*.07,spin=rng()*TAU;
 const trunk=y=>[bend*y+.016*Math.sin(y*6.2),y,(drift*y+.014*Math.sin(y*4.9))*y];
 const stemCount=far?4:11;
 const centers=[],radii=[];
 const bark=(row,j,a)=>pineBark.clone().lerp(youngBark,(row/stemCount)*.66+.084*Math.sin(a*2.3))
   .multiplyScalar(.77+.21*((j+row*2)%7)/6);
 for(let j=0;j<=stemCount;j++){
   const y=.976*j/stemCount;centers.push(trunk(y));radii.push(.021*(1-y)**.72+.0016);
 }
 stem(g,centers,radii,far?4:6,bark);
 const count=far?8:11,dark=colour(0x2a4636);
 for(let j=0;j<count;j++){
   const t=j/(count-1),y=.415+t*.49+(rng()-.54)*.058;
   const a=spin+j*2.39996+(rng()-.5)*.49,d=axis(a);
   const length=(.118+.127*Math.sin((.12+.92*t)*Math.PI))*(.78+rng()*.37);
   const root=trunk(y),elbow=add(travel(root,d,length*.55),point(0,-.013+.032*t,0));
   const tip=add(travel(root,d,length),point(0,.035+rng()*.073,0));
   stem(g,far?[root,tip]:[root,elbow,tip],
     far?[.0069,.0009]:[.007*(1-t)+.003,.0035,.00075],3,(i,k)=>bark(3+i*2,k,a));
   const c=pineLeaf[j%pineLeaf.length],w=length*(.23+rng()*.11);
   const trunkward=lerp(root,elbow,mixScalar(.92,.16,t));
   needles(g,trunkward,tip,w,.027+rng()*.021,c,dark,rng);
   for(let n=0;n<(far?2:6);n++){
     const side=n%2===0?-1:1,axisTip=axis(a+side*(.42+.135*n+(rng()-.50)*.35));
     const from=lerp(root,tip,.45+.074*n);
     const extent=w*(1.12+rng()*.58)*(1-.045*n);
     const end=travel(from,axisTip,extent);end[1]+=.018+rng()*.043;
     needles(g,travel(from,d,-.018),end,w*(.27+rng()*.15),.015+rng()*.018,c,dark,rng);
   }
 }
 const top=trunk(.972),tip=add(top,point(.009,.034,-.012));
 needles(g,trunk(.846),tip,.029,.026,pineLeaf[2],dark,rng);
 if(!far)for(let k=0;k<4;k++){
   const a=spin+k*1.72,p=travel(trunk(.906),axis(a),.047);
   needles(g,trunk(.865+k*.009),add(p,point(0,.078-k*.008,0)),.019,.021,pineLeaf[k%pineLeaf.length],dark,rng);
 }
}
export function growSummerTree(seed,kind,far=false){
 const rng=seeded(seed),g=builder(kind==='birch');
 if(kind==='birch')birch(g,rng,seed,far);else pine(g,rng,far);
 return g.build(kind,far);
}
