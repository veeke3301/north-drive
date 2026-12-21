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

// A needle spray is a tapered, folded volume; its ridgeline can carry isolated snow.
function spray(g, from, to, w, h, light, dark, frost, white){
 const dx=to[0]-from[0],dz=to[2]-from[2],len=Math.hypot(dx,dz)||1;
 const normal=[-dz/len,0,dx/len],p=mix(from,to,.50);
 const top=g.add([p[0],p[1]+h,p[2]],light.clone().lerp(white,frost*.88));
 const bottom=g.add([p[0],p[1]-h*.63,p[2]],dark);
 const left=g.add(offset(p,normal,w),light.clone().lerp(white,frost*.29));
 const right=g.add(offset(p,normal,-w*.86),dark.clone().lerp(light,.57));
 const root=g.add(from,dark), tip=g.add(to,light);
 g.tri(root,left,top);g.tri(root,top,right);g.tri(root,bottom,left);g.tri(root,right,bottom);
 g.tri(tip,top,left);g.tri(tip,right,top);g.tri(tip,left,bottom);g.tri(tip,bottom,right);
}

// Short, drooping side shoots and broken snow clusters prevent continuous cone bands.
function conifer(seed,far=false){
 const rng=seeded(seed),g=builder();
 const wood=c(0x51483b), shade=c(0x273b32), pine=c(0x415b43), fresh=c(0x5d745b), snow=c(0xe4eeed);
 const trunkBend=(rng()-.5)*.045,branchWide=.91+rng()*.18;
 stem(g,[[0,0,0],[trunkBend*.35,.31,.011],[trunkBend*.56,.65,0],[trunkBend,.97,-.01]],
   [.021,.014,.009,.002],far?4:6,(i,j)=>wood.clone().multiplyScalar(.60+.1*j));
 const layers=far?6:9,spin=rng()*TAU;
 for(let l=0;l<layers;l++){
   const y=.16+l*.80/layers+(rng()-.5)*.028;
   const lower=1-y, tierRadius=(.042+.214*lower**.73)*branchWide;
   const branches=far?4:(l<=2?5:6),phase=spin+l*1.72+(rng()-.5)*.3;
   for(let k=0;k<branches;k++) {
     const a=phase+k*TAU/branches+(rng()-.5)*.25,r=tierRadius*(.65+rng()*.51);
     const dir=[Math.cos(a),0,Math.sin(a)],normal=[-dir[2],0,dir[0]];
     const rise=(rng()-.48)*.061;
     const base=[trunkBend*y,y+(rng()-.5)*.041,.006];
     const tip=offset(base,dir,r);tip[1]+=rise-.039*lower;
     const outer=offset(base,dir,r*.35);outer[1]-=.022*lower;
     const bright=pine.clone().lerp(fresh,rng()*.51);
     const dust=rng()>.57 ? .22+rng()*.77 : rng()*.16;
     spray(g,base,tip,r*(far?.32:.21),.029*lower+.013,bright,shade,dust,snow);
     if(!far){
       for(let n=0;n<3;n++) {
         const fraction=.22+.20*n, spread=r*(.32-.055*n);
         const p=mix(base,tip,fraction),forward=mix(outer,tip,.45+.22*n);
         const side=n===1?-1:1;
         forward[1]-=.013+rng()*.023;
         const q=offset(forward,normal,spread*side);
         spray(g,p,q,spread*.36,.013+lower*.015,bright,shade,n===2?dust:rng()*(rng()>.57?.92:.15),snow);
         if(l>1&&n<2){
           const q2=offset(forward,normal,-spread*side*.73);
           spray(g,p,q2,spread*.27,.013+lower*.01,bright,shade,dust*.38,snow);
         }
       }
     }
   }
 }
 spray(g,[trunkBend,.86,0],[trunkBend+.014,1.015,.009],.022,.025,fresh,shade,.67,snow);
 return g.finish();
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
 spruce:[conifer(884),conifer(392),conifer(51)],
 spruceFar:conifer(97,true),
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
