import * as T from 'three';
import {CHUNK} from './road.js';
import {sampleSummerRoad as road,summerTerrain as terrain} from './season.js';
import {summerLandscape} from './summer-assets.js';
import {fieldForTile} from './farmland.js';
import {crossingSite} from './summer-crossing.js';
import {pondSite} from './roadside-pond.js';
import {routePanelSite} from './route-panels.js';
import {planUtilityTile} from './rural-utility-lines.js';

const OFFERS=[8,13,19,25,29],BLOCK=36;
const clearPad={x0:-11.9,x1:11.5,z0:-15,z1:15};
const buildingMat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.82,metalness:.065});
buildingMat.name='summer:station-building';

// At most one service station per 2.88 km block. Unsuitable terrain is left
// untouched, not forcibly levelled; selection is independent of LOD and RNG.
function siteAt(index){
 if(index===16||crossingSite(index,road)||pondSite(index,'summer',road,terrain)
   ||routePanelSite(index,'summer')||planUtilityTile(index,'summer',road).sections.length
   ||fieldForTile(index,road,summerLandscape)?.side===1)return null;
 const s=index*CHUNK+40;
 let low=Infinity,high=-Infinity;
 for(let d=-32;d<=32;d+=4){
   const h=road(s+d);
   if(summerLandscape(s+d,1).villageStrength>.62)return null;
   if(d%8===0)for(const e of [5,10,16,22]){
     const height=h.y+terrain(s+d,h.width*.5+e);low=Math.min(low,height);high=Math.max(high,height);
   }
 }
 if(high-low>1.8)return null;
 return {index,s,offset:road(s).width*.5+12,heading:road(s).heading};
}
export function summerStationSite(index){
 if(!Number.isSafeInteger(index)||index<0||!OFFERS.includes(index%BLOCK))return null;
 const start=index-index%BLOCK;
 for(const n of OFFERS){if(start+n>index)break;const site=siteAt(start+n);if(site)return n===index%BLOCK?site:null;}
 return null;
}

// Cut the apron into the *existing* verge material, not a second overlapping
// road quad. The two flared entries meet the asphalt edge without displacing
// it. Coordinates are verge distance and longitudinal metres from the site.
let apronMat;
export function stationVergeMaterial(base){
 if(apronMat)return apronMat;
 apronMat=base.clone();apronMat.name='summer:station-apron';
 apronMat.customProgramCacheKey=()=> 'north-drive-station-ground-v1';
 apronMat.onBeforeCompile=shader=>{
   shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute vec2 ndLot; varying vec2 vNdLot;')
    .replace('#include <begin_vertex>','#include <begin_vertex>\nvNdLot=ndLot;');
   shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
     varying vec2 vNdLot;
     float ndApronBox(vec2 p,vec2 c,vec2 b){vec2 q=abs(p-c)-b;return length(max(q,0.0))+min(max(q.x,q.y),0.0);}
     float ndApronInlet(vec2 p){vec2 a=vec2(-.2,23.),b=vec2(8.,10.4),v=b-a,w=p-a;return length(w-v*clamp(dot(w,v)/dot(v,v),0.,1.))-2.8;}
   `).replace('#include <color_fragment>',`#include <color_fragment>
     vec2 q=vNdLot;
     float d=min(ndApronBox(q,vec2(13.45,0.),vec2(8.95,12.25))-1.0,ndApronInlet(vec2(q.x,abs(q.y))));
     float wild=.15*sin(q.y*1.3+q.x*.8)+.09*sin(q.y*4.-q.x*3.);
     float roadLip=1.-smoothstep(-.10,.22,d+wild);
     float stone=1.-smoothstep(-.55,.65,d+wild);
     float aggregate=.020*sin(q.x*24.+q.y*13.)*sin(q.y*21.-q.x*11.)*(1.-smoothstep(.007,.15,fwidth(q.x)));
     vec3 gravel=vec3(.243,.217,.177)*(1.+.045*sin(q.x*.68+q.y*1.17)+aggregate);
     vec3 pavement=vec3(.143,.146,.140)*(1.+.046*sin(q.x*2.6+q.y*.48)+aggregate);
     float skirt=1.-smoothstep(-1.55,-.56,d+.07*sin(q.y*2.0));
     vec3 lot=mix(gravel,pavement,skirt*.94);
     // A graded damp contact patch under the canopy, not an extra shadow pass.
     lot*=.90+.10*smoothstep(-.70,2.1,ndApronBox(q,vec2(12.,0.),vec2(3.0,5.6)));
     diffuseColor.rgb=mix(diffuseColor.rgb,lot,max(stone*.85,roadLip));
   `);
 };
 return apronMat;
}

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),up=V(0,1,0);
const concrete=0xa9a594,enamel=0xc6c7ae,green=0x456d60,green2=0x364f47,trim=0x8c9788,
 iron=0x555e58,glass=0x465b56,black=0x333733,amber=0xbd9453;
const cube=new T.BoxGeometry(1,1,1);
function inkQuads(quad){
 const glyphs=[
   [[[0,0],[.32,.81],[.42,.81],[.74,0]],[[.14,.28],[.60,.28]]],
   [[[0,.70],[.13,.80],[.48,.80],[.62,.68],[.62,.50],[.46,.40],[.19,.40]],[[.42,.40],[.62,.29],[.62,.13],[.49,0],[.13,0],[0,.09]]],
   [[[.65,.68],[.51,.80],[.16,.80],[.025,.65],[.025,.15],[.16,0],[.51,0],[.65,.12]]]
 ];
 for(let k=0;k<3;k++)for(const path of glyphs[k])for(let j=1;j<path.length;j++){
   const [ax,ay]=path[j-1],[bx,by]=path[j],len=Math.hypot(bx-ax,by-ay),r=.053,x=(ay-by)*r/len,y=(bx-ax)*r/len;
   const o=k*.88-1.22;
   quad([[ax+x+o,ay+y],[ax-x+o,ay-y],[bx-x+o,by-y],[bx+x+o,by+y]]);
 }
}
function stationModel({site,point}){
 const pos=[],rgb=[],idx=[],paint=new T.Color(),m=new T.Matrix4(),q=new T.Quaternion(),sz=V(),tmp=V();
 const cp=point(site.s,site.offset,0),cos=Math.cos(site.heading),sin=Math.sin(site.heading);
 // Local x outwards, z toward an approaching driver. No horizontal
 // conversion of the whole trip to float32: all output is tile-local.
 const toWorld=(x,y,z)=>[cp[0]+x*cos+z*sin,y,cp[2]-x*sin+z*cos];
 const floor=(x,z)=>{const s=site.s-z/Math.hypot(1,road(site.s).slope),h=road(s);return h.y+terrain(s,site.offset+x)-.018;};
 function vertex(p,hex,f=1){pos.push(...toWorld(...p));paint.setHex(hex).multiplyScalar(f);rgb.push(paint.r,paint.g,paint.b);return pos.length/3-1;}
 function quad(ps,hex,f=1){const vs=ps.map(p=>vertex(p,hex,f));idx.push(vs[0],vs[1],vs[2],vs[0],vs[2],vs[3]);}
 function block(x,y,z,w,h,d,hex,rx=0,rz=0){
   const pp=cube.attributes.position,nn=cube.attributes.normal,v0=pos.length/3;
   m.compose(tmp.set(x,y,z),q.setFromEuler(new T.Euler(rx,0,rz)),sz.set(w,h,d));
   for(let j=0;j<pp.count;j++)vertex(V().fromBufferAttribute(pp,j).applyMatrix4(m).toArray(),hex,.88+.08*nn.getY(j)+.032*nn.getZ(j));
   for(const k of cube.index.array)idx.push(k+v0);
 }
 function pipe(from,to,r,hex){
   const a=V(...from),b=V(...to),axis=V().subVectors(b,a).normalize();
   const n=V().crossVectors(Math.abs(axis.y)>.9?V(0,0,1):up,axis).normalize(),k=V().crossVectors(axis,n);
   const lo=[],hi=[];
   for(let j=0;j<6;j++){
     const rad=n.clone().multiplyScalar(r*Math.cos(j*Math.PI/3)).addScaledVector(k,r*Math.sin(j*Math.PI/3));
     lo.push(vertex(a.clone().add(rad).toArray(),hex));hi.push(vertex(b.clone().add(rad).toArray(),hex));
   }
   for(let j=0;j<6;j++){const h=(j+1)%6;idx.push(lo[j],lo[h],hi[h],lo[j],hi[h],hi[j]);}
 }
 const roof=floor(0,0)+4.22;
 for(const z of [-4.25,4.25]){
   const g=floor(.95,z);
   block(.95,(roof+g-.22)*.5,z,.18,roof-g+.22,.21,trim);
   block(.95,g+.26,z,.29,.72,.32,green2);
 }
 // Thin folded metal roof, eaves, edge stripe, fluorescent covers.
 block(0,roof,0,7.85,.29,12.4,green);
 block(0,roof+.176,0,7.95,.067,12.5,enamel);
 block(0,roof-.135,0,7.91,.068,12.46,amber);
 block(0,roof-.182,0,7.68,.042,12.20,enamel);
 for(const z of [-3.65,0,3.65]){
   block(0,roof-.209,z,7.49,.056,.075,trim);
   block(-.6,roof-.246,z-.38,.18,.044,1.08,0xd3cdb4);
 }
 // Split plinths stop the island floating on a gentle hillside. Loop hoses
 // hang in a real arc down the exposed side; dispensers have no fake prices.
 for(const z of [-2.0,2.05]){
   const y=floor(0,z);
   block(0,y-.06,z,1.0,.38,2.58,concrete);
   block(0,y+.61,z,.56,1.01,.70,green);
   block(0,y+1.39,z,.62,.60,.78,enamel);
   block(-.316,y+1.47,z,.023,.24,.49,black);block(0,y+1.45,z+.399,.402,.201,.026,black);
   block(0,y+1.072,z+.371,.51,.077,.022,amber);
   block(-.328,y+1.49,z+.08,.012,.08,.23,0x83998c);
   block(0,y+1.73,z,.68,.092,.83,green);
   const ps=[[.00,1.48,.43],[.19,1.28,.49],[.31,.58,.52],[.35,.32,.61],[.23,.26,.68],[-.04,.34,.64],[-.17,.77,.52],[-.19,1.06,.46]];
   for(let j=1;j<ps.length;j++)pipe([ps[j-1][0],y+ps[j-1][1],z+ps[j-1][2]],[ps[j][0],y+ps[j][1],z+ps[j][2]],.033,black);
   pipe([-.19,y+1.06,z+.46],[-.17,y+1.24,z+.4],.053,green2);
 }
 // Freestanding service kiosk. Its front overlooks the pump islands.
 const x=8.3,z=-4.5;
 const y=Math.max(...[-1.85,1.85].flatMap(a=>[-2.65,2.65].map(b=>floor(x+a,z+b))))+.095;
 block(x,y-.30,z,3.76,.66,5.38,0x8d8a76);block(x,y+1.30,z,3.57,2.54,5.17,0xc0bdaa);
 for(let j=-2;j<=2;j++)block(x-1.8,y+1.37,z+j,.065,2.31,.04,0xa5a898);
 block(x,y+2.67,z,3.93,.19,5.56,green2);block(x,y+2.79,z,4.02,.08,5.64,trim);
 block(x-1.82,y+1.51,z+.12,.10,1.18,2.05,enamel);block(x-1.876,y+1.51,z+.12,.033,1.01,1.92,glass);
 block(x-1.904,y+1.51,z+.13,.036,1.04,.045,trim);
 block(x-1.85,y+.92,z-1.63,.10,1.81,.81,green2);block(x-1.913,y+1.2,z-1.63,.035,.83,.62,glass);
 block(x-1.924,y+.92,z-1.36,.06,.062,.060,amber);
 block(x-1.975,y-.052,z-1.64,.52,.17,1.04,concrete);
 block(x,y+1.58,z+2.605,1.65,.97,.061,enamel);block(x,y+1.58,z+2.644,1.47,.79,.035,glass);
 block(x+.22,y+1.58,z+2.67,.045,.8,.025,trim);
 // Enamel totem, original Cyrillic strokes (not a priced station or brand).
 const sx=-7.65,sz0=9.6,sg=floor(sx,sz0),head=sg+2.42;
 for(const a of [-.48,.48])block(sx+a,sg+1.12,sz0,.105,2.76,.11,iron);
 block(sx,head+.44,sz0,2.50,1.04,.15,enamel);
 block(sx,head+.44,sz0+.088,2.39,.93,.039,green2);
 block(sx,head-.054,sz0,2.53,.08,.18,amber);
 inkQuads(ps=>quad(ps.map(([a,b])=>[sx+a*.87,head+.085+b*.87,sz0+.113]),0xf4ecd6));
 // Shallow site lighting and pipe bollards on the forecourt; no runtime
 // lights, texture assets, real brands, or dynamic simulation.
 for(const z of [-3.65,3.63]){
   const y=floor(-.54,z);block(-.54,y+.29,z,.09,.75,.10,amber);block(-.54,y+.43,z,.093,.132,.103,green2);
 }
 const mesh=new T.BufferGeometry();
 mesh.setAttribute('position',new T.Float32BufferAttribute(pos,3));mesh.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
 mesh.setIndex(idx);mesh.computeVertexNormals();mesh.computeBoundingSphere();return mesh;
}

function removeIntrusions(group,site,point,trees){
 const center=point(site.s,site.offset,0),M=new T.Matrix4(),tint=new T.Color(),bounds=new T.Box3();
 const inv=new T.Matrix4().makeRotationY(-site.heading).multiply(new T.Matrix4().makeTranslation(-center[0],0,-center[2]));
 const natural=new Set(trees),combo=new T.Matrix4();
 for(const a of group.children){
   if(!a.isInstancedMesh||(!natural.has(a.geometry)&&!a.name.startsWith('scenery:')))continue;
   if(!a.geometry.boundingBox)a.geometry.computeBoundingBox();
   let keep=0,clearFence=false;
   for(let pass=0;pass<(a.name==='scenery:fence-reflectors'?2:1);pass++){
     keep=0;
     for(let i=0;i<a.count;i++){
       a.getMatrixAt(i,M);combo.multiplyMatrices(inv,M);bounds.copy(a.geometry.boundingBox).applyMatrix4(combo);
       const {min:l,max:h}=bounds,p=clearPad;
       const lot=!(h.x<p.x0||l.x>p.x1||h.z<p.z0||l.z>p.z1);
       const driveway=h.x>=-13.1&&l.x<=-2.8&&h.z>=-27.8&&l.z<=27.8;
       if(a.name==='scenery:fence-reflectors'&&pass===0){if((lot||driveway)&&M.elements[13]-l.y>.38)clearFence=true;continue;}
       if(lot||driveway||clearFence&&h.x>-7.1&&l.x<-3.5)continue;
       if(i!==keep){a.setMatrixAt(keep,M);if(a.instanceColor){a.getColorAt(i,tint);a.setColorAt(keep,tint);}}
       keep++;
     }
   }
   if(a.count!==keep){a.count=keep;a.instanceMatrix.needsUpdate=true;if(a.instanceColor)a.instanceColor.needsUpdate=true;a.computeBoundingSphere();}
 }
}

export function addSummerStation({group,site,point,trees}){
 if(!site)return null;
 removeIntrusions(group,site,point,trees);
 const mesh=new T.Mesh(stationModel({site,point}),buildingMat);
 mesh.name='summer:rural-station';mesh.receiveShadow=true;mesh.castShadow=false;group.add(mesh);return mesh;
}
