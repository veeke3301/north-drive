import * as T from 'three';
import {CHUNK,sampleRoad,seeded,terrainElevation} from './road.js';
import {pondSite} from './roadside-pond.js';
import {routePanelSite} from './route-panels.js';
import {planUtilityTile} from './rural-utility-lines.js';
import {planWinterCurveGuides} from './winter-curve-guides.js';
import {vegetation as winterVegetation} from './vegetation.js';

// The creek must also clear any newly added native winter tree/brush LOD.
const nativePlants=Object.values(winterVegetation).flat();

const BLOCK=28,SLOTS=[5,9,15,21],REACH=82;
const clamp=t=>Math.max(0,Math.min(1,t));
const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
function proposal(index){
 if(index<3||pondSite(index,'winter',sampleRoad,terrainElevation)||routePanelSite(index,'winter')
  ||planUtilityTile(index,'winter',sampleRoad).sections.length||planWinterCurveGuides(index).length)return null;
 const rng=seeded(Math.imul(index,23351)+7089);
 const s=index*CHUNK+29+(rng()-.5)*1.8,h=sampleRoad(s);
 if(Math.abs(h.grade)>.063||Math.abs(h.curve)>.00165)return null;
 return {index,s,level:h.y-1.77-rng()*.16,half:4.05+rng()*.34,bend:rng()*6.28,skew:(rng()-.5)*.11};
}
// One narrow crossing per selected ~2.24 km corridor, never stacked on a
// homestead, utility line, route sign, bus stop, sharp bend guide or pond.
export function winterCreekSite(index){
 if(!Number.isSafeInteger(index)||index<0||!SLOTS.includes(index%BLOCK))return null;
 const start=index-index%BLOCK,block=start/BLOCK;
 const first=block===0?0:Math.floor(seeded(Math.imul(block,29873)+9151)()*SLOTS.length);
 for(let k=0;k<SLOTS.length;k++){const n=SLOTS[(first+k)%SLOTS.length];const c=proposal(start+n);if(c)return c.index===index?c:null;}
 return null;
}
export function winterChannel(c,o){
 const x=o*.045,mid=c.s+c.skew*o+1.54*Math.sin(x)+1.4*(Math.sin(o*.085+c.bend)-Math.sin(c.bend));
 return {s:mid,w:c.half*(.94+.10*Math.cos(o*.063+c.bend)+.056*Math.sin(o*.121))};
}
export function winterCreekGround(c,s,o,base=terrainElevation,h=sampleRoad(s)){
 const natural=base(s,o,h);
 if(!c||Math.abs(o)>=REACH+2||Math.abs(s-c.s)>19)return natural;
 const ch=winterChannel(c,o),r=Math.abs(s-ch.s)/ch.w;
 if(r>=1.80)return natural;
 // The verge strip, unlike the unmodified roadway ribbon, goes down to a
 // continuous streambed even at its inner edge. The soffit is a separate
 // bridge part. This leaves an actual open span, not an earthen ramp.
 const floor=c.level-.64+.12*r*r;
 const rim=mix(floor,c.level+.29,smooth((r-.60)/.69));
 return mix(natural,rim-h.y,(1-smooth((r-1.19)/.61))*(1-smooth((Math.abs(o)-70)/14)));
}
export function winterCreekDriveHeight(c,s,o,base=terrainElevation,h=sampleRoad(s)){
 const natural=base(s,o,h),edge=Math.abs(o)-h.width*.5;
 if(!c||edge<=.52)return natural; // whole existing roadway/deck stays put
 const bed=winterCreekGround(c,s,o,base,h),ch=winterChannel(c,o);
 const ice=Math.abs(s-ch.s)/ch.w<1.17&&Math.abs(o)<70?c.level-h.y+.008:-Infinity;
 return mix(natural,Math.max(bed,ice),smooth((edge-.52)/1.21));
}

const bridgeMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.80,metalness:.08,side:T.DoubleSide});
bridgeMat.name='winter:bridge-steel-concrete';
const iceMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.49,metalness:.075,side:T.DoubleSide});
iceMat.name='winter:creek-ice';
iceMat.customProgramCacheKey=()=> 'north-drive-frozen-creek-v2';
iceMat.onBeforeCompile=shader=>{
 shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute vec2 ndChannel;varying vec2 vNdChannel;')
 .replace('#include <begin_vertex>','#include <begin_vertex>\nvNdChannel=ndChannel;');
 shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vNdChannel;')
 .replace('#include <color_fragment>',`#include <color_fragment>
   vec2 q=vNdChannel;
   // Sparse angular hairlines in the ice, not blue waves or long
   // parallel black tracks. Branches taper out between windblown patches.
   float j=floor(q.x*.28),t=fract(q.x*.28);
   float edge=.19+mix(.28*sin(j*4.77),.28*sin((j+1.)*4.77),t);
   float mainLine=abs(q.y-edge);
   float splinter=abs(q.y-edge+.36*max(0.,t-.37))+.20*abs(t-clamp(t,.37,.83));
   float width=fwidth(q.y)+.11*fwidth(q.x);
   float seams=(1.-smoothstep(.003,.010+width,min(mainLine,splinter)))*
     (1.-smoothstep(.025,.19,width))*smoothstep(-.4,.3,sin(q.x*.22+.71));
   float rime=.16*sin(q.x*.35+q.y*2.6)+.07*sin(q.x*.76-q.y*4.8);
   float drift=smoothstep(.71,.91,abs(q.y)+rime);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.69,.75,.76),drift*.68);
   float bloom=smoothstep(.72,1.52,sin(q.x*.43+q.y*2.4)+.67*cos(q.x*.67-q.y*6.8));
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.54,.65,.66),bloom*.095);
   diffuseColor.rgb*=1.-.115*seams*(1.-drift);
 `);
};
function makeIce(c,mobile,point,road){
 const pos=[],rgb=[],idx=[],uv=[],paint=new T.Color(),centre=new T.Color(0x779699),snow=new T.Color(0xbcc9c8);
 const n=mobile?28:40,lanes=[-1.20,-.94,-.66,-.32,0,.32,.66,.94,1.20];
 for(let k=0;k<=n;k++){
   const o=REACH*(2*k/n-1),ch=winterChannel(c,o),end=1-.86*smooth((Math.abs(o)-71)/11);
   for(const v of lanes){
     const s=ch.s+ch.w*v*end,h=road(s);
     pos.push(...point(s,o,c.level-h.y,h));uv.push(o,v);
     paint.copy(centre).lerp(snow,.57*smooth((Math.abs(v)-.24)/.78));
     // Deck shadow at the crossing stays legible on low without shadow maps.
     paint.multiplyScalar((.89+.083*Math.sin(o*.22+v*1.27)+.031*Math.cos(o*.73-v*2.17))*
       (.61+.39*smooth((Math.abs(o)-3.5)/4.3)));rgb.push(paint.r,paint.g,paint.b);
     const j=uv.length/2-1;
     if(k&&j%lanes.length){const p=j-lanes.length;idx.push(p-1,p,j,p-1,j,j-1);}
   }
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));g.setAttribute('ndChannel',new T.Float32BufferAttribute(uv,2));
 g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere();return g;
}
const UP=new T.Vector3(0,1,0),V=(...v)=>new T.Vector3(...v);
const unitCube=new T.BoxGeometry(1,1,1);
function makeBridge(c,point,road){
 const pos=[],rgb=[],idx=[],paint=new T.Color(),q=new T.Quaternion(),m=new T.Matrix4(),v=V(),d=V(),sc=V();
 const concrete=0x9ca5a3,fascia=0x89938f,shadow=0x656e68,snow=0xd6e0e0,metal=0x526561,cap=0x9aa7a1,oxide=0x736d5b;
 function vertex(p,hex,shade=1){pos.push(...p);paint.setHex(hex).multiplyScalar(shade);rgb.push(paint.r,paint.g,paint.b);return pos.length/3-1;}
 function quad(ps,hex,f=1){const vs=ps.map(p=>vertex(p,hex,f));idx.push(vs[0],vs[1],vs[2],vs[0],vs[2],vs[3]);}
 function beam(a,b,w,th,colour){
   const pa=V(...a),pb=V(...b);d.subVectors(pb,pa);sc.set(w,d.length(),th);q.setFromUnitVectors(UP,d.normalize());
   m.compose(pa.add(pb).multiplyScalar(.5),q,sc);
   const p=unitCube.attributes.position,n=unitCube.attributes.normal,k=pos.length/3;
   for(let j=0;j<p.count;j++)vertex(v.fromBufferAttribute(p,j).applyMatrix4(m).toArray(),colour,.92+.045*n.getX(j)+.026*n.getZ(j));
   for(const id of unitCube.index.array)idx.push(k+id);
 }
 const half=7.65,S=c.s;
 const edge=(s,side,off,y)=>{const h=road(s);return point(s,side*(h.width*.5+off),y,h);};
 const floor=(s,o,y)=>point(s,o,y,road(s));
 for(const side of [-1,1]){
   const at=(s,d,y)=>edge(s,side,d,y);
   // Concrete lip and beam webs follow the existing curve and grade.
   for(let j=0;j<8;j++){
     const a=S-half+2*half*j/8,b=S-half+2*half*(j+1)/8;
     quad([at(a,-.008,-.020),at(b,-.008,-.020),at(b,.66,-.020),at(a,.66,-.020)],snow);
     quad([at(a,.66,-.020),at(b,.66,-.020),at(b,.66,-.24),at(a,.66,-.24)],j%3===0?concrete:fascia);
     quad([at(a,.66,-.24),at(b,.66,-.24),at(b,-.01,-.24),at(a,-.01,-.24)],shadow);
     // Keep the 0.016 m longitudinal join below the old road rather
     // than putting two near-coplanar strips on the drivable lane.
     quad([at(a,-.01,-.12),at(b,-.01,-.12),at(b,-.01,-.24),at(a,-.01,-.24)],shadow);
   }
   for(let j=0;j<5;j++){
     const s=S-half+.58+(2*half-1.16)*j/4;
     beam(at(s,.39,-.07),at(s,.39,.87),.108,.118,metal);
     beam(at(s,.39,-.083),at(s,.39,.113),.24,.185,oxide);
     if(j){const prev=s-(2*half-1.16)/4;
       beam(at(prev,.39,.81),at(s,.39,.81),.091,.10,metal);
       beam(at(prev,.39,.864),at(s,.39,.864),.084,.033,cap);
       beam(at(prev,.39,.422),at(s,.39,.422),.071,.069,metal);
       for(const frac of [.27,.50,.73]){const k=prev+(s-prev)*frac;beam(at(k,.39,.390),at(k,.39,.79),.044,.049,metal);}
     }
   }
   for(const sign of [-1,1]){
     const s=S+sign*half,inner=s-sign*.35,outer=s+sign*.94;
     beam(at(inner,.49,-.18),at(inner,.49,.73),.32,.37,concrete);
     beam(at(inner,.49,.73),at(inner,.49,.78),.35,.41,snow);
     beam(at(inner,.49,.54),at(outer,.51,.28),.106,.094,metal);
     beam(at(outer,.51,-.19),at(outer,.51,.33),.084,.117,metal);
     beam(at(inner,.49,.60),at(inner,.49,.69),.329,.381,side>0?0xc0ad8e:0xaf7366);
   }
 }
 for(const sign of [-1,1]){
   const a=S+sign*(half-.36),b=a+sign*.57,h=road(a),k=road(b);
   const span=h.width*.5+.66,span2=k.width*.5+.70;
   const lower=c.level-.41;
   const top=(s,o)=>floor(s,o,-.225);
   const foot=(s,o)=>floor(s,o,lower-road(s).y);
   quad([top(a,-span),top(a,span),foot(a,span),foot(a,-span)],concrete);
   quad([top(b,-span2),top(a,-span),foot(a,-span),foot(b,-span2)],fascia);
   quad([top(a,span),top(b,span2),foot(b,span2),foot(a,span)],fascia);
   for(const side of [-1,1]){
     const t=a+sign*2.08,ht=road(t),back=side*(ht.width*.5+1.52);
     quad([top(a,side*span),floor(t,back,-.25),floor(t,back,-.96),foot(a,side*span)],fascia);
   }
 }
 for(let j=0;j<8;j++){
   const a=S-half+2*half*j/8,b=S-half+2*half*(j+1)/8;
   quad([edge(a,-1,.0,-.224),edge(b,-1,.0,-.224),edge(b,1,.0,-.224),edge(a,1,.0,-.224)],shadow);
   for(const o of [-2.30,2.30]){
     quad([floor(a,o,-.22),floor(b,o,-.22),floor(b,o,-.53),floor(a,o,-.53)],metal);
     quad([floor(a,o-.085,-.53),floor(b,o-.085,-.53),floor(b,o+.085,-.53),floor(a,o+.085,-.53)],oxide);
   }
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere();return g;
}
function clearChannel(group,c,point,road,vegetation){
 const boxes=[],forms=new Set(vegetation),M=new T.Matrix4(),box=new T.Box3(),tint=new T.Color();
 const sample=(o,v)=>{const ch=winterChannel(c,o),s=ch.s+ch.w*v;return V(...point(s,o,0,road(s)));};
 for(let a=-REACH;a<REACH;a+=4){
   const r=new T.Box3().setFromPoints([sample(a,-1.45),sample(a,1.45),sample(a+4,-1.45),sample(a+4,1.45)]);
   r.min.y=-Infinity;r.max.y=Infinity;boxes.push(r);
 }
 for(const n of group.children){
   if(!n.isInstancedMesh||(!forms.has(n.geometry)&&!n.name.startsWith('scenery:')))continue;
   if(!n.geometry.boundingBox)n.geometry.computeBoundingBox();let k=0;
   for(let j=0;j<n.count;j++){
     n.getMatrixAt(j,M);box.copy(n.geometry.boundingBox).applyMatrix4(M);
     if(boxes.some(b=>b.intersectsBox(box)))continue;
     if(j!==k){n.setMatrixAt(k,M);if(n.instanceColor){n.getColorAt(j,tint);n.setColorAt(k,tint);}}
     k++;
   }
   if(k!==n.count){n.count=k;n.instanceMatrix.needsUpdate=true;if(n.instanceColor)n.instanceColor.needsUpdate=true;n.computeBoundingSphere();}
 }
}
export function addWinterCreek({group,c,mobile,point,road=sampleRoad,vegetation=nativePlants}){
 if(!c)return null;
 clearChannel(group,c,point,road,vegetation);
 const water=new T.Mesh(makeIce(c,mobile,point,road),iceMat),bridge=new T.Mesh(makeBridge(c,point,road),bridgeMat);
 water.name='winter:frozen-creek';bridge.name='winter:creek-bridge';water.receiveShadow=true;bridge.receiveShadow=true;
 group.add(water,bridge);group.userData.winterCreek=c;return {water,bridge};
}
