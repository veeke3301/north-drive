import {BufferGeometry,Float32BufferAttribute,IcosahedronGeometry,Color} from 'three';
import {seeded} from './road.js';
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
const poly=Array.from({length:2},(_,i)=>new IcosahedronGeometry(1,i).getAttribute('position').array);
const birchLeaf=[0x526c32,0x59753a,0x526e39,0x657d3d,0x728a47].map(colour);
const pineLeaf=[0x335744,0x3f6344,0x476947,0x3d5d42,0x516f4a].map(colour);
const paleBark=colour(0xcdc6b3),greyBark=colour(0x9a967e),scar=colour(0x514c38);
const pineBark=colour(0x73563c),youngBark=colour(0xa57d50);
const occlusion=colour(0x283b25);
const mixScalar=(a,b,t)=>a+(b-a)*t;

function builder(){
 const pos=[],rgb=[],idx=[];
 const add=(p,c)=>{pos.push(...p);rgb.push(c.r,c.g,c.b);return pos.length/3-1;};
 const tri=(a,b,c)=>idx.push(a,b,c);
 function build(kind,far){
   const geo=new BufferGeometry();
   geo.setAttribute('position',new Float32BufferAttribute(pos,3));
   geo.setAttribute('color',new Float32BufferAttribute(rgb,3));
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
// Connected leaf masses are perturbed by coherent local directions so
// neighbouring faces share both their vertices and colour.
function lobe(g,center,radii,yaw,base,detail,phase){
 const source=poly[detail],vertices=new Map(),paint=new Color(),cx=Math.cos(yaw),sz=Math.sin(yaw);
 let pending=[];
 for(let k=0;k<source.length;k+=3){
   const d=[source[k],source[k+1],source[k+2]],key=d.join(',');
   let id=vertices.get(key);
   if(id===undefined){
     const x=d[0],y=d[1],z=d[2];
     const billow=.94+.15*Math.sin(x*6.2+phase+.9*y)*Math.sin(z*5.6-y*3.1-phase)+.066*Math.cos(8.9*y+z*2.7+phase);
     const X=x*radii[0]*billow,Z=z*radii[2]*billow;
     const Y=y*radii[1]*(y>0?billow:mixScalar(1,billow,.56));
     paint.copy(occlusion).lerp(base,clamp(.83+y*.22+Math.sin(x*7.3+z*4.4+phase)*.08,.41,1))
       .multiplyScalar(clamp(1.02+y*.15-x*.067+.07*Math.sin(z*18.1+y*16.5+x*8.6),.69,1.31));
     id=g.add([center[0]+cx*X-sz*Z,center[1]+Y,center[2]+sz*X+cx*Z],paint);
     vertices.set(key,id);
   }
   pending.push(id);
   if(pending.length===3){g.tri(...pending);pending=[];}
 }
}
function raggedEdge(g,from,to,angle,w,base,rng){
 const across=axis(angle+Math.PI*.5);
 const paint=base.clone().multiplyScalar(.82+rng()*.23);
 const mid=lerp(from,to,.50);mid[1]+=.008+rng()*.017;
 const i=g.add(from,paint),j=g.add(travel(mid,across,w),base),k=g.add(to,base);
 const l=g.add(travel(mid,across,-w*.82),paint);
 g.tri(i,j,k);g.tri(k,l,i);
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
   const spread=.071+.024*(1-t)+rng()*.024;
   const bg=birchLeaf[(j+seed)%birchLeaf.length];
   const core=lerp(elbow,tip,.45);core[1]+=.036;
   lobe(g,core,[spread*1.28,.083+.035*(1-t),spread*.94],a,bg,far?0:1,a+j*.74);
   const outer=lerp(elbow,tip,.97);outer[1]+=.019;
   lobe(g,outer,[spread*.86,.068+.033*(1-t),spread*.77],a,bg,0,a+1.9);
   if(!far)for(let k=0;k<5;k++){
     const q=a+((k%2?1:-1)*(.51+.28*k)),forward=axis(q);
     const center=lerp(elbow,tip,.30+k*.14),jag=travel(center,forward,spread*(.88+rng()*.48));
     jag[1]+=.03+rng()*.055;
     raggedEdge(g,center,jag,q,.018+rng()*.014,bg,rng);
   }
 }
 const crown=trunk(.911);
 lobe(g,crown,[narrow*.079,.082,narrow*.075],start,birchLeaf[2],far?0:1,start+2.9);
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
 const rng=seeded(seed),g=builder();
 if(kind==='birch')birch(g,rng,seed,far);else pine(g,rng,far);
 return g.build(kind,far);
}
