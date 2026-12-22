import {addSummerStation,summerStationSite,stationVergeMaterial} from './summer-station.js';
import {getSummerBirchMaterial} from './birch-foliage.js';
import {addRuralUtilityLines} from './rural-utility-lines.js';
import {wetRoadUV} from './wet-asphalt.js';
import {addRoutePanel} from './route-panels.js';
import * as T from 'three';
import {CHUNK,seeded,worldPoint} from './road.js';
import {sampleSummerRoad as road,summerTerrain as terrain} from './season.js';
import {getSummerAssets,summerLandscape} from './summer-assets.js';
import {addScenery} from './scenery.js';
import {stopSite} from './route-stops.js';
import {createSummerRoadPaint} from './summer-road-paint.js';
import {addSummerCrossing,crossingChannel,crossingSite,crossingTerrain} from './summer-crossing.js';
import {addSummerFieldAccess} from './summer-field-access.js';
import {cultivated,farmlandMaterial,fieldCoordinates,fieldForTile} from './farmland.js';
import {addRoadsidePond,openPondGround,pondRadius,pondShoreTint,pondSeamHeight,pondSite,pondTerrain} from './roadside-pond.js';

const TAU=Math.PI*2;
const clamp=(v)=>Math.max(0,Math.min(1,v));
const col=(c)=>new T.Color(c);
const palette={
 asphalt:col(0x74736d),wheel:col(0x4c4946),edge:col(0x786357),
 woods:col(0x476039),meadow:col(0x879853),field:col(0xaf9e59),
 row:col(0x887344),gravel:col(0x908679),reedBank:col(0x776b4d),streamBank:col(0x827358)
};
const terrainMat=new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.97,side:T.DoubleSide});
const cropMat=farmlandMaterial(terrainMat);
const roadMat=new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.86,side:T.DoubleSide});
export const SUMMER_PAVEMENT='summer-pavement';
export function summerRoadMaterial(texture){
 if(texture&&!roadMat.map){roadMat.map=texture;roadMat.needsUpdate=true;}
 return roadMat;
}
const natural=new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.94,side:T.DoubleSide});
const brushMat=new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:1,side:T.DoubleSide});
const dummy=new T.Object3D();
const rows=40;
const roadCols=[-1,-.97,-.89,-.75,-.53,-.34,-.17,0,.17,.34,.53,.75,.89,.97,1];
const vergeCols=[0,.34,.64,1,1.55,2.4,3.8,5.9,8.2,12,16,21,28,37,48,62,81,98];
function ribbon(start,columns,isRoad,point,side=1,pond=null,ground=terrain,field=null,crossing=null,station=null){
 const coords=[],rgb=[],uv=[],indices=[],crop=[],filmUV=[],lot=[];
 const p=new T.Color(),stop=!isRoad&&side===1?stopSite(start/CHUNK,'summer'):null;
 function sample(s,col,h=road(s)){
   const x=isRoad?col*h.width*.5:side*(col+h.width*.5+.000009);
   if(isRoad)return point(s,x,0,h);
   const elevation=pond?pondSeamHeight(s,col,start,vergeCols,v=>ground(s,side*(v+h.width*.5+.000009),h)):ground(s,x,h);
   return point(s,x,elevation-.018,h);
 }
 for(let i=0;i<=rows;i++){
   const s=start+i*2,h=road(s),bio=summerLandscape(s,side);
   for(let j=0;j<columns.length;j++){
     const v=columns[j];
     const x=isRoad?v*h.width*.5:side*(v+h.width*.5);
     coords.push(...sample(s,v,h));uv.push(x*.21,(s-start)*.25);
     if(station)lot.push(v,s-station.s);
     if(isRoad)filmUV.push(...wetRoadUV(x,start/CHUNK,i/rows));
     if(field){
       const pondClear=pond?clamp((pondRadius(pond,s,x)-1.12)/.24):1;
       crop.push(...fieldCoordinates(field,s,x,h,pondClear));
     }
     if(isRoad){
       const track=Math.exp(-((Math.abs(v)-.47)**2)/.049);
       p.copy(palette.asphalt).lerp(palette.wheel,.53*track)
        .lerp(palette.edge,Math.abs(v)**10*.38);
       p.multiplyScalar(.94+.05*Math.sin(s*.54+v*11)+.04*Math.sin(s*.127-v*23));
     }else{
       const row=Math.sin(x*2.35+s*.056+side*Math.sin(s*.037)*.56);
       const m=clamp(bio.meadow*.68+.27+.16*Math.sin(x*.31+s*.079));
       p.copy(palette.woods).lerp(palette.meadow,m)
        .lerp(palette.field,bio.fields*clamp((v-8)/18)*.73)
        .lerp(palette.row,bio.fields*clamp((v-17)/10)*(.12+.20*(row*.5+.5)));
       p.multiplyScalar(.91+.14*Math.sin(x*.721+s*.18)**2);
       p.lerp(palette.gravel,clamp(1.0-v*.68)*.85);
       if(pond)p.lerp(palette.reedBank,pondShoreTint(pond,s,x)*.76);
       if(crossing)p.lerp(palette.streamBank,clamp((1.42-crossingChannel(crossing,s,x))/.42)*.74);
       if(stop){
         const path=clamp((4.3-Math.abs(s-stop.s))/1.5)*clamp((stop.verge+1.4-v)/.9);
         p.lerp(palette.gravel,path*.91);
       }
     }
     rgb.push(p.r,p.g,p.b);
     if(i&&j){const n=i*columns.length+j,k=columns.length;indices.push(n-k-1,n-k,n,n-k-1,n,n-1);}
   }
 }
 const g=new T.BufferGeometry();
 for(const [name,values,size] of [['position',coords,3],['color',rgb,3],['uv',uv,2]])
    g.setAttribute(name,new T.Float32BufferAttribute(values,size));
 if(station)g.setAttribute('ndLot',new T.Float32BufferAttribute(lot,2));
 if(isRoad)g.setAttribute('ndFilmUv',new T.Float32BufferAttribute(filmUV,2));
 if(field)g.setAttribute('ndField',new T.Float32BufferAttribute(crop,4));
 g.setIndex(indices);g.computeVertexNormals();
 // Both left and right strips have a consistent winding and shared end slopes.
 const normals=g.getAttribute('normal');
 for(const i of [0,rows]){
   const s=start+i*2;
   for(let j=0;j<columns.length;j++){
     const v=columns[j],l=sample(s,columns[Math.max(0,j-1)]),r=sample(s,columns[Math.min(columns.length-1,j+1)]);
     const b=sample(s-2,v),f=sample(s+2,v);
     const wx=r[0]-l[0],wy=r[1]-l[1],wz=r[2]-l[2],dx=f[0]-b[0],dy=f[1]-b[1],dz=f[2]-b[2];
     const nx=wy*dz-wz*dy,ny=wz*dx-wx*dz,nz=wx*dy-wy*dx,mag=Math.hypot(nx,ny,nz)||1;
     normals.setXYZ(i*columns.length+j,nx/mag,ny/mag,nz/mag);
   }
 }
 const mesh=new T.Mesh(g,isRoad?roadMat:station?stationVergeMaterial(terrainMat):field?cropMat:terrainMat);mesh.receiveShadow=true;return mesh;
}
function batch(group,geometry,mat,list,shadow=false){
 if(!list.length)return;
 const mesh=new T.InstancedMesh(geometry,mat,list.length);
 for(let i=0;i<list.length;i++){
   const [x,y,z,sx,sy,sz,yaw,tint]=list[i];
   dummy.position.set(x,y,z);dummy.scale.set(sx,sy,sz);dummy.rotation.set(0,yaw,0);
   dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);
   if(tint!==undefined)mesh.setColorAt(i,col(tint));
 }
 mesh.castShadow=shadow;mesh.receiveShadow=shadow;mesh.computeBoundingSphere();group.add(mesh);
}
export function createSummerChunk(index,mobile,texture,pavement=summerRoadMaterial(texture)){
 const start=index*CHUNK,rng=seeded(index*1345+678),group=new T.Group(),summerAssets=getSummerAssets();
 const ox=road(start).x,oz=-start,pond=pondSite(index,'summer',road,terrain);
 const station=summerStationSite(index),field=fieldForTile(index,road,summerLandscape),crossing=crossingSite(index,road);
 const naturalGround=pond?(s,o,h)=>pondTerrain(pond,s,o,terrain,road,h):terrain;
 const ground=crossing?(s,o,h)=>crossingTerrain(crossing,s,o,naturalGround,road,h):naturalGround;
 const point=(s,o,y,h=road(s))=>{const [x,v,z]=worldPoint(s,o,y,h);return [x-ox,v,z-oz];};
 const strip=ribbon(start,roadCols,true,point);strip.name=SUMMER_PAVEMENT;strip.material=pavement;group.add(strip);
 for(const side of [-1,1]){
   const basin=pond?.side===side?pond:null;
   // Refine only beyond the drivable verge and only for the affected tile.
   const cols=basin?[...vergeCols,32,40,44,52,56,60,67,72,76].sort((a,b)=>a-b):vergeCols;
   group.add(ribbon(start,side<0?[...cols].reverse():cols,false,point,side,basin,ground,field?.side===side?field:null,crossing,side===1?station:null));
 }
 const birch=[[],[]],pine=[],farBirch=[],farPine=[],grass=[],houses=[[],[],[]];
 const tones=[0xe8ecdc,0xf5ebd0,0xd7e3ce,0xdde8dd];
 for(const side of [-1,1]){
   const used=[];
   for(let j=0;j<(mobile?41:64);j++){
     const s=start+rng()*CHUNK,h=road(s),bio=summerLandscape(s,side);
     const n=rng(),dist=3.1+bio.meadow*12+n**.76*53;
     if(rng()>bio.cover*.76 || (bio.villageStrength>.70&&dist<20))continue;
     if(used.some(([ps,dist2])=>(s-ps)**2+(dist-dist2)**2<7.0))continue;
     used.push([s,dist]);
     const o=side*(h.width*.5+dist),height=4+rng()*10,wide=height*(.73+rng()*.33),yaw=rng()*TAU;
     const item=[...point(s,o,ground(s,o,h),h),wide,height,wide,yaw,tones[Math.floor(rng()*tones.length)]];
     const near=dist<(mobile?19:31);
     const cluster=rng()<.24+bio.grove*.61?(near?birch[rng()<.54?0:1]:farBirch):(near?pine:farPine);
     if(openPondGround(pond,s,o)&&cultivated(field,s,o)<.61&&crossingChannel(crossing,s,o)>1.18)cluster.push(item);
   }
   for(let j=0;j<(mobile?24:42);j++){
     const s=start+rng()*CHUNK,h=road(s),dist=1.15+rng()**2*9.5,o=side*(h.width*.5+dist);
     const a=.23+rng()*.50;
     const tuft=[...point(s,o,ground(s,o,h)-.025,h),a,a,a,rng()*TAU];
     if(cultivated(field,s,o)<.80&&crossingChannel(crossing,s,o)>1.0)grass.push(tuft);
   }
   for(const at of [15,43,69]){
     const s=start+at,bio=summerLandscape(s,side);
     // A small opening settlement in the first few hundred meters makes
     // the new map distinguishable immediately, followed by spaced villages.
     if(!(index>=0&&index<=1&&side===1&&at!==15) && (bio.villageStrength<.72 || rng()<.5))continue;
     const h=road(s),o=side*(h.width*.5+7.5+rng()*3.2);
     const yaw=h.heading-side*Math.PI*.51;
     if(crossingChannel(crossing,s,o)>1.46)houses[((at+index*2)%3+3)%3].push([...point(s,o,ground(s,o,h)-.07,h),1,1,1,yaw]);
   }
 }
 const birchMat=getSummerBirchMaterial();
 birch.forEach((v,i)=>batch(group,summerAssets.birch[i],birchMat,v,!mobile));
 batch(group,summerAssets.pine,natural,pine,!mobile);
 batch(group,summerAssets.birchFar,birchMat,farBirch);
 batch(group,summerAssets.pineFar,natural,farPine);
 batch(group,summerAssets.grass,brushMat,grass);
 houses.forEach((v,i)=>batch(group,summerAssets.homes[i],natural,v,!mobile));
 group.add(createSummerRoadPaint(start,road,point));
 addScenery({group,index,mobile,point,road,terrain:ground,pond,season:'summer'});
 addRoadsidePond({group,pond,mobile,point,road,terrain:ground});
 addRoutePanel({group,index,season:'summer',road,terrain:ground,point});
 addSummerCrossing({group,crossing,mobile,point,road});
 if(index===16)addSummerFieldAccess({group,index,field,road,terrain:ground,point,surfaces:group.children.slice(1,3),vegetation:[...summerAssets.birch,summerAssets.pine,summerAssets.birchFar,summerAssets.pineFar,summerAssets.grass]});
 addRuralUtilityLines({group,index,season:'summer',road,terrain,point,
   trees:[...summerAssets.birch,summerAssets.pine,summerAssets.birchFar,summerAssets.pineFar]});
 if(station)addSummerStation({group,site:station,point,trees:[...summerAssets.birch,summerAssets.pine,summerAssets.birchFar,summerAssets.pineFar,summerAssets.grass]});
 return group;
}
