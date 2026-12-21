import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {seeded} from './road.js';
import {vegetation} from './vegetation.js';

const TAU=Math.PI*2;
const tint=new T.Color(),clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const step=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const ico=new T.IcosahedronGeometry(1,1),icoLite=new T.IcosahedronGeometry(1,0);
const place=new T.Matrix4(),escale=new T.Vector3(),position=new T.Vector3(),rotate=new T.Quaternion(),rEuler=new T.Euler();
const color=(hex)=>new T.Color(hex);
const green=[0x4d6939,0x597c3f,0x6a8547,0x607a42,0x718750];
const fir=[0x395b45,0x48664a,0x4e6d54,0x46654b,0x5c7450];
function piece(proto,pos,scale,angles,base,rng){
 const geo=proto.index?proto.toNonIndexed():proto.clone();
 geo.deleteAttribute('uv');
 place.compose(position.set(...pos),rotate.setFromEuler(rEuler.set(...angles)),escale.set(...scale));
 geo.applyMatrix4(place);
 const p=geo.getAttribute('position'),n=geo.getAttribute('normal'),values=[];
 for(let i=0;i<p.count;i++){
   const k=Math.max(.56,Math.min(1.35,.90+.18*n.getY(i)+.08*Math.sin(p.getX(i)*149+p.getY(i)*81+p.getZ(i)*55)));
   tint.copy(base).multiplyScalar(k*(rng?(.90+.20*rng()):1));
   values.push(tint.r,tint.g,tint.b);
 }
 geo.setAttribute('color',new T.Float32BufferAttribute(values,3));return geo;
}
function combine(parts){
 const result=mergeGeometries(parts,false);
 for(const p of parts)p.dispose();
 result.computeBoundingSphere();return result;
}
function summerTree(seed,kind,far=false){
 const rng=seeded(seed),parts=[];
 if(kind==='birch'){
   const geometry=vegetation.birch[seed%vegetation.birch.length];
   parts.push(geometry.index?geometry.toNonIndexed():geometry.clone());
   const clusters=far?12:24;
   for(let q=0;q<clusters;q++){
     const a=q*2.39+rng()*.52,y=.43+rng()*.52;
     const r=(.075+.165*Math.sin((y-.37)*1.62*Math.PI))*(.5+rng()*.53);
     const wx=.038+rng()*.063,hy=.058+rng()*.085;
     parts.push(piece(far||q%4!==0?icoLite:ico,[Math.cos(a)*r,y,Math.sin(a)*r],[wx,hy,wx*(.66+rng()*.57)],
       [rng()*.7,a,rng()*.4],color(green[q%green.length]),rng));
   }
 }else{
   const hex=0x5d5842,tube=new T.CylinderGeometry(.010,.022,.90,5);
   parts.push(piece(tube,[0,.458,0],[1,1,1],[0,0,0],color(hex)));
   tube.dispose();
   for(let q=0;q<(far?17:31);q++){
     const a=q*2.39+rng()*.4,y=.21+rng()*.76,s=(1.03-y)*(.11+rng()*.16);
     const wx=.028+s*.46;
     const dy=.039+(1-y)*.06;
     parts.push(piece(q%6===0&&!far?ico:icoLite,[Math.cos(a)*s,y,Math.sin(a)*s],[wx,dy,wx*(.69+rng()*.37)],
       [rng()*.61,a,rng()*.32],color(fir[q%fir.length]),rng));
   }
 }
 return combine(parts);
}

function summerGrass(seed){
 const rng=seeded(seed),pos=[],cols=[],idx=[];
 const paints=[0x748e45,0x6e8644,0x859952,0x9ca55e,0x546d39];
 for(let i=0;i<13;i++){
   const a=TAU*rng(),x=(rng()-.5)*.8,z=(rng()-.5)*.8;
   const h=.29+rng()*.66,w=.024+rng()*.028,k=.087+rng()*.301;
   const d=[Math.cos(a),Math.sin(a)],r=[-d[1],d[0]],n=pos.length/3;
   pos.push(x-w*r[0],0,z-w*r[1],x+w*r[0],0,z+w*r[1],
      x+d[0]*k*.35-w*r[0]*.63,h*.61,z+d[1]*k*.35-w*r[1]*.63,
      x+d[0]*k*.35+w*r[0]*.63,h*.61,z+d[1]*k*.35+w*r[1]*.63,
      x+d[0]*k,h,z+d[1]*k);
   const p=color(paints[i%paints.length]);
   for(const v of [.57,.78,.85,1.0,1.27])cols.push(p.r*v,p.g*v,p.b*v);
   idx.push(n,n+1,n+3,n,n+3,n+2,n+2,n+3,n+4);
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 g.setAttribute('color',new T.Float32BufferAttribute(cols,3));g.setIndex(idx);g.computeVertexNormals();return g;
}

function house(seed,shop=false){
 const rng=seeded(seed),b=new T.BoxGeometry(1,1,1),parts=[];
 const timber=color(shop?0x8c9469:seed%2===0?0x866956:0x9a7a5a),roof=color(shop?0x627177:0x6f6259);
 const trim=color(0xe4ddbb),foundation=color(0x858376),glass=color(0x3e6268),lathe=color(0x614d43);
 const block=(p,s,c,a=[0,0,0])=>parts.push(piece(b,p,s,a,c,rng));
 block([0,.23,0],[5.3,.46,4.0],foundation);block([0,1.58,0],[5.13,2.52,3.83],timber);
 for(const j of [1,-1]){
   block([0,3.09,j*1.04],[5.52,.118,2.49],roof,[j*.48,0,0]);
   const p=shop?1.34:1.55;
   for(let n=-1;n<=1;n++){
     if(n===0&&!shop)continue;
     block([n*p,1.78,j*1.935],[shop?.56:.69,.66,.035],trim);
     block([n*p,1.78,j*1.963],[shop?.48:.57,.52,.034],glass);
     block([n*p,1.78,j*1.985],[.038,.55,.026],trim);
   }
   for(let k=0;k<8;k++)block([0,.48+k*.295,j*1.934],[5.14,.026,.016],lathe);
 }
 // Close roof ends and face windows toward the approaching player.
 for(const side of [-1,1]){
   const gable=new T.BufferGeometry();
   const x=side*2.568;
   gable.setAttribute('position',new T.Float32BufferAttribute([
     x,2.77,-2.04,x,2.77,2.04,x,3.69,0
   ],3));gable.computeVertexNormals();
   parts.push(piece(gable,[0,0,0],[1,1,1],[0,0,0],timber,rng));gable.dispose();
   for(const z of [-.97,.97]){
     block([side*2.573,1.66,z],[.045,.72,.68],trim);
     block([side*2.600,1.66,z],[.028,.55,.49],glass);
     block([side*2.621,1.66,z],[.022,.54,.037],trim);
   }
 }
 block([0,.92,1.949],[.59,1.41,.039],lathe);
 block([0,.255,2.08],[1.22,.19,.48],foundation);
 block([-1.50,3.26,-.36],[.36,1.10,.38],color(0x786355));
 block([-1.50,3.83,-.36],[.45,.086,.46],color(0x544d46));
 b.dispose();
 return combine(parts);
}
let cached=null;
export function getSummerAssets(){
 return cached??=( {
  birch:[summerTree(48,'birch'),summerTree(92,'birch')],
  birchFar:summerTree(51,'birch',true), pine:summerTree(58,'pine'),
  pineFar:summerTree(15,'pine',true), grass:summerGrass(528),
  homes:[house(144),house(19),house(70,true)]
 });
}

// Slow, overlapping envelopes keep visual transitions continuous across tiles.
export function summerLandscape(s,side=1){
 const plain=.55*Math.sin(s*.0038+.53)+.30*Math.cos(s*.0071-side*.89)+.22*Math.sin(s*.0141+side*.61);
 const meadow=step(-.30,.72,plain);
 const grove=step(-.20,.69,.66*Math.cos(s*.0081+side*.66)+.22*Math.sin(s*.0161+1.35));
 const villageStrength=step(.16,.78,.66*Math.cos(s*.0053-.31)+.33*Math.sin(s*.014-1.10))*
   (side>0?1:.40);
 const fields=step(-.34,.73,Math.sin(s*.00527+.60))*.83+meadow*.17;
 return {meadow,grove,fields,villageStrength,cover:clamp(.27+.66*(1-meadow)+.13*grove-.16*villageStrength,.22,.93)};
}
