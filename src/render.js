import {addWinterCreek,winterCreekSite,winterCreekGround,winterCreekDriveHeight} from './winter-creek.js';
import {addRuralUtilityLines} from './rural-utility-lines.js';
import {addRoutePanel} from './route-panels.js';
import {applyTurnSignals,readTurnSignals} from './turn-signals.js';
import {driveHeadlightStrength} from './drive-headlights.js';
import {loadSharedW212} from './licensed-w212-cabin.js';
import {selectGuestBody} from './licensed-jzx.js';
import {makeCockpitCamera} from './cockpit-camera.js';
import {makeChaseCamera} from './chase-camera.js';
import {makeHoodCamera} from './hood-camera.js';
import * as T from 'three';
import {CHUNK,sampleRoad,worldPoint,terrainElevation,seeded} from './road.js';
import {vegetation,winterBiome} from './vegetation.js';
import {planWinterForestDepth,useWinterForestDepth,winterForestDepthAllowed} from './winter-forest-depth.js';
import {normalizePreferences,qualityProfile} from './preferences.js';
import {makeGarageModel,setWheelStyle} from './garage-models.js';
import {makeCabin} from './cabins.js';
import {createShowroom} from './showroom.js';
import {createReflections} from './reflections.js';
import {chunkOrigin,planChunkWindow} from './road-stream.js';
import {createSummerChunk,SUMMER_PAVEMENT,summerRoadMaterial} from './summer-map.js';
import {RAIN_LEVEL,RAIN_ROUTE,normalizeRainWiper} from './summer-rain.js';
import {SNOW_LEVEL,snowPointBudget} from './winter-snow.js';
import {createRainField} from './rain-field.js';
import {makeWindshield} from './windshield-film.js';
import {makeRearViewMirror} from './rear-view-mirror.js';
import {makeWetAsphalt} from './wet-asphalt.js';
import {normalizeSeason,roadForSeason,terrainForSeason} from './season.js';
import {createSceneLighting,createRoadSurface,climateProfile} from './scene-lighting.js';
import {dryFogLightingKey} from './dry-fog.js';
import {normalizeMinutes,reflectionMinute,resolveTimeOfDay} from './time-of-day.js';
import {createWinterLowBeams,duskLightingKey} from './winter-dusk.js';
import {createWinterLanterns} from './winter-lanterns.js';
import {addScenery} from './scenery.js';
import {addWinterCurveGuides} from './winter-curve-guides.js';
import {addWinterHomestead} from './winter-homestead.js';
import {addRoadsidePond,openPondGround,pondShoreTint,pondSeamHeight,pondSite,pondTerrain,setRoadsideWaterTime} from './roadside-pond.js';

const PI=Math.PI, TAU=2*PI, clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const vec=(...a)=>new T.Vector3(...a);
const pal=(hex)=>new T.Color(hex);
const m=(color,roughness=.68,metalness=0,more={})=>new T.MeshStandardMaterial({color,roughness,metalness,...more});
const ground=m(0xffffff,.93,0,{vertexColors:true,side:T.DoubleSide});
const asphalt=m(0xffffff,.87,0,{vertexColors:true,side:T.DoubleSide});
const paint=m(0xfaf0d2,.74);
const foliageMat=m(0xffffff,1,0,{vertexColors:true,side:T.DoubleSide});
const brushMat=m(0xffffff,1,0,{vertexColors:true,side:T.DoubleSide});
const silver=m(0x778490,.48,.56);

function snowRelief(){
 const rng=seeded(81),canvas=document.createElement('canvas');canvas.width=canvas.height=256;
 const cx=canvas.getContext('2d',{alpha:false}), img=cx.createImageData(256,256);
 for(let y=0;y<256;y++) for(let x=0;x<256;x++){
   const k=(y*256+x)*4, fx=x*TAU/256,fy=y*TAU/256;
   const shade=197+rng()*30+10*Math.sin(fx*7+Math.sin(fy*10))+
     9*Math.sin(fy*3+fx*5)+6*Math.cos(fy*19-fx*13)+3*Math.sin(fx*46+fy*31);
   img.data[k]=shade;img.data[k+1]=shade;img.data[k+2]=shade;img.data[k+3]=255;
 }
 cx.putImageData(img,0,0);
 const tex=new T.CanvasTexture(canvas);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=4;return tex;
}

function snowSprite(){
 const c=document.createElement('canvas');c.width=c.height=32;
 const cx=c.getContext('2d'),g=cx.createRadialGradient(16,16,1,16,16,15);
 g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.21,'rgba(255,255,255,.91)');
 g.addColorStop(.51,'rgba(255,255,255,.42)');g.addColorStop(1,'rgba(255,255,255,0)');
 cx.fillStyle=g;cx.fillRect(0,0,32,32);return new T.CanvasTexture(c);
}

function ribbon(start,rows,columns,kind,mat,point,pond=null,ground=terrainElevation,coarse=null){
 const pos=[],col=[],uv=[],indices=[];
 const lane=pal(0x656c71), groove=pal(0x354049), ice=pal(0x7b929c), flake=pal(0xc5d5d9), bank=pal(0xd2dce0), shadow=pal(0x95afb9), gravel=pal(0x808c90),reedBank=pal(0x8e8d7e);
 const heightAt=(s,u,h)=>{
   if(kind==='road')return 0;
   const at=v=>ground(s,Math.sign(v)*(h.width*.5+Math.abs(v)),h);
   return (pond?pondSeamHeight(s,u,start,coarse,at):at(u))-.018;
 };
 for(let i=0;i<=rows;i++){
   const s=start+i*CHUNK/rows, h=sampleRoad(s);
   for(let j=0;j<columns.length;j++){
     let u=columns[j],edge=h.width*.5;
     let x=kind==='road'?edge*u:Math.sign(u)*(edge+Math.abs(u));
     const terrain=heightAt(s,u,h);
     pos.push(...point(s,x,terrain,h));
     let color;
     if(kind==='road'){
       const weave=.04*Math.sin(s*.11)+.02*Math.sin(s*.38)+.009*Math.sin(s*.91);
       const track=Math.exp(-((Math.abs(u+weave)-.47)**2)/.040),rim=Math.abs(u)**7;
       const dirty=.06*Math.sin(s*.71+u*5)+.058*Math.cos(s*.27-u*9);
       color=lane.clone().lerp(groove,track*.70).lerp(ice,h.ice*(.82-track*.38))
           .lerp(flake,clamp(rim*.82+h.snow*(.69-track*.63)+dirty,0,.92));
     } else {
       const wave=.11+.11*Math.cos(s*.11+x*.38)+.17*Math.sin(s*.04-x*.45)+.11*Math.sin(s*.44+x*.90);
       const shoulder=Math.max(0,1.9-(Math.abs(x)-edge))/1.9;
       const twigShade=(1-winterBiome(s,Math.sign(x)).meadow)*.076;
       color=bank.clone().lerp(shadow,clamp(wave+twigShade,0,.58))
          .lerp(gravel,shoulder*(.10+.16*Math.sin(s*.17+x*.21)**2));
       if(pond)color.lerp(reedBank,pondShoreTint(pond,s,x)*.37);
     }
     col.push(color.r,color.g,color.b);uv.push(x/(kind==='road'?4:6),kind==='road'?((start%4+4)%4+s-start)/4:(s-start)/8);
     if(i>0&&j>0){const n=i*columns.length+j;indices.push(n-columns.length-1,n-columns.length,n,n-columns.length-1,n,n-1);}
   }
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(col,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geo.setIndex(indices);geo.computeVertexNormals();
 // Use two-sided finite differences at tile edges so adjacent normals do not
 // depend on which half of the same continuous slope a tile happens to own.
 const normals=geo.getAttribute('normal');
 const sample=(s,u)=>{
   const h=sampleRoad(s),edge=h.width*.5;
   const o=kind==='road'?edge*u:Math.sign(u)*(edge+Math.abs(u));
   return point(s,o,heightAt(s,u,h),h);
 };
 for(const row of [0,rows]){
   const s=start+row*CHUNK/rows,h=CHUNK/rows;
   for(let j=0;j<columns.length;j++){
     const u=columns[j],l=sample(s,columns[Math.max(0,j-1)]),r=sample(s,columns[Math.min(columns.length-1,j+1)]);
     const back=sample(s-h,u),front=sample(s+h,u);
     const wx=r[0]-l[0],wy=r[1]-l[1],wz=r[2]-l[2];
     const dx=front[0]-back[0],dy=front[1]-back[1],dz=front[2]-back[2];
     const nx=wy*dz-wz*dy,ny=wz*dx-wx*dz,nz=wx*dy-wy*dx,mag=Math.hypot(nx,ny,nz)||1;
     normals.setXYZ(row*columns.length+j,nx/mag,ny/mag,nz/mag);
   }
 }
 const a=new T.Mesh(geo,mat);a.receiveShadow=true;return a;
}
const box=new T.BoxGeometry(1,1,1);
const matrix=new T.Matrix4(),obj=new T.Object3D();
const tints=[0xc9d2c7,0xf5f2e5,0xc0cbd0,0xe9efe6,0xc9d1c5,0xc3cbc0,0xcdd4d6]; 
function instances(geometry,material,list,shadow=false) {
 if(!list.length)return null;
 const mesh=new T.InstancedMesh(geometry,material,list.length);
 for(let i=0;i<list.length;i++){
   const [x,y,z,sx,sy,sz,ry,color,rz=0]=list[i];
   obj.position.set(x,y,z); obj.rotation.set(0,ry,rz);
   obj.scale.set(sx,sy,sz);obj.updateMatrix();matrix.copy(obj.matrix);
   mesh.setMatrixAt(i,matrix);if(color!==undefined)mesh.setColorAt(i,pal(color));
 }
 mesh.castShadow=shadow;mesh.receiveShadow=shadow;mesh.computeBoundingSphere();return mesh;
}

function createChunk(i,mobile,winterLanterns){
 const rng=seeded(i*237+618),start=i*CHUNK,group=new T.Group();
 const [ox,oz]=chunkOrigin(i),pond=pondSite(i,'winter',sampleRoad,terrainElevation);
 const creek=winterCreekSite(i);
 const groundAt=creek?(s,o,h)=>winterCreekGround(creek,s,o,terrainElevation,h):pond?(s,o,h)=>pondTerrain(pond,s,o,terrainElevation,sampleRoad,h):terrainElevation;
 const point=(s,o,y,h)=>{const a=worldPoint(s,o,y,h);return [a[0]-ox,a[1],a[2]-oz];};
 group.add(ribbon(start,40,[-1,-.89,-.75,-.60,-.45,-.30,-.16,0,.16,.30,.45,.60,.75,.89,1],'road',asphalt,point));
 const half=[.000001,.7,1.3,1.8,2.4,3.2,4.2,6,9,13,19,29,43,61,88];
 for(const side of [-1,1]){
   const basin=pond?.side===side?pond:null;
   const cols=basin?[...half,34,38,47,51,55,64,69,75,82].sort((a,b)=>a-b):half;
   group.add(ribbon(start,40,side<0?cols.map(x=>-x).reverse():cols,'snow',ground,point,basin,groundAt,side<0?half.map(x=>-x).reverse():half));
 }

 const spruce=[[],[],[]], birch=[[],[]], ferns=[], farSpruce=[], farBirch=[], spruceDepth=[], occupied=[];
 const depthAllowed=winterForestDepthAllowed(i,pond);
 const marks=[],poles=[];
 const softMin=mobile?27:34,detailRadius=mobile?23:35;
 const attempts=mobile?52:85;
 for(let side of [-1,1]){
   const placements=[];occupied.push(placements);
   for(let j=0;j<attempts;j++){
     const s=start+rng()*CHUNK,h=sampleRoad(s),xsample=rng(),biome=winterBiome(s,side);
     const clustered=.72+.35*Math.sin(s*.155+xsample*12+side*.6);
     if(rng()>biome.cover*clustered && j>5) continue;
     const nearGap=3.0+biome.meadow*15;
     const dist=nearGap+Math.pow(xsample,.70)*56;
     const offset=side*(h.width*.5+dist);
     const near=dist<detailRadius;
     const tall=1.5+Math.pow(rng(),.66)*(biome.meadow>.63?9.8:15.5);
     const f=(dist<9&&rng()<.35)?.46:1, height=tall*f;
     // Keep a minimum visual clearance between larger trunks.
     const spread=(height>7?2.55:1.55);
     if(placements.some(([a,b,q])=>(s-a)**2+(dist-b)**2<(spread+q)**2*.38))continue;
     placements.push([s,dist,spread]);
     const [x,y,z]=point(s,offset,groundAt(s,offset,h)-.02,h);
     const yaw=TAU*rng(),lean=(rng()-.5)*.11,tint=tints[Math.floor(rng()*tints.length)];
     if(rng()<.08+biome.grove*.75){
       const type=rng()<.52?0:1, width=height*(.73+rng()*.52);
       if(openPondGround(pond,s,offset))(near?birch[type]:farBirch).push([x,y,z,width,height,width,yaw,tint,lean]);
     } else {
       const t=Math.floor(rng()*3), r=height*(.73+rng()*.61);
       if(openPondGround(pond,s,offset)){
         const batch=near?spruce[t]:useWinterForestDepth(dist,biome,depthAllowed)?spruceDepth:farSpruce;
         batch.push([x,y,z,r,height,r,yaw,tint,lean]);
       }
     }
   }
   for(let j=0;j<(mobile?27:49);j++){
     const s=start+rng()*CHUNK,h=sampleRoad(s),biome=winterBiome(s,side);
     if(rng()>biome.meadow*.63+.36)continue;
     const o=side*(h.width*.5+1.50+rng()**1.5*softMin),height=.10+rng()*.46;
     const [x,y,z]=point(s,o,terrainElevation(s,o)-.055,h);
     const plume=[x,y,z,height*(.8+rng()),height,height*.88,rng()*TAU,undefined,-.10+rng()*.22];
     if(openPondGround(pond,s,o))ferns.push(plume);
   }
 }
 for(const item of planWinterForestDepth({index:i,mobile,allowed:depthAllowed,occupied})){
   const {s,offset,h,height,width,yaw,tint,lean}=item;
   const [x,y,z]=point(s,offset,groundAt(s,offset,h)-.02,h);
   spruceDepth.push([x,y,z,width,height,width,yaw,tint,lean]);
 }
 for(let d=0;d<CHUNK;d+=8){
   const s=start+d+2.25,h=sampleRoad(s),p=point(s,0,.025,h);
   const wear=.45+.55*Math.sin(s*.04)**2, color = h.snow>.67 ? 0xb7bdb7 : 0xe9e6d3;
   marks.push([...p,.089,.014,2.2*wear,h.heading,color]);
 }
 for(let d of [5,42]){
   const s=start+d,h=sampleRoad(s);
   for(let side of [-1,1]){
     const offset=side*(h.width*.5+.71),p=point(s,offset,terrainElevation(s,offset),h);
     poles.push([p[0],p[1]+.55,p[2],.055,1.10,.055,0,0xe2e7e9],
                [p[0],p[1]+.88,p[2],.061,.12,.061,0,side<0?0xc65146:0x313e4b]);
   }
 }
 const batches=[
   ...vegetation.spruce.map((g,n)=>instances(g,foliageMat,spruce[n],true)),
   ...vegetation.birch.map((g,n)=>instances(g,foliageMat,birch[n],true)),
   instances(vegetation.spruceFar,foliageMat,farSpruce),
   instances(vegetation.spruceDepth,foliageMat,spruceDepth),
   instances(vegetation.birchFar,foliageMat,farBirch),
   instances(vegetation.brush,brushMat,ferns),
   instances(box,paint,marks),instances(box,silver,poles),
 ];
 for(const a of batches) if(a)group.add(a);
 addScenery({group,index:i,mobile,point,terrain:groundAt,pond,season:'winter'});
 addRoadsidePond({group,pond,mobile,point,road:sampleRoad,terrain:groundAt});
 winterLanterns.add({group,index:i,point,terrain:groundAt});
 addWinterCurveGuides({group,index:i,point,terrain:groundAt});
 addRoutePanel({group,index:i,season:'winter',road:sampleRoad,terrain:groundAt,point});
 addWinterHomestead({group,index:i,point,terrain:groundAt,surfaces:group.children.slice(1,3)});
 addRuralUtilityLines({group,index:i,season:'winter',road:sampleRoad,terrain:terrainElevation,point,
   trees:[...vegetation.spruce,...vegetation.birch,vegetation.spruceFar,vegetation.birchFar]});
 if(creek)addWinterCreek({group,c:creek,mobile,point});
 return group;
}

export function createView(canvas,options={}){
 const mobile=matchMedia('(pointer:coarse)').matches;
 const osReduced=matchMedia('(prefers-reduced-motion: reduce)');
 let reduced=osReduced.matches||Boolean(options.reducedMotion);
 let graphic=options.quality,profile=qualityProfile(graphic,mobile);
 let {cockpitFov,chaseDistance}=normalizePreferences(options);
 const gl=new T.WebGLRenderer({canvas,antialias:!mobile,powerPreference:'high-performance'});
 gl.outputColorSpace=T.SRGBColorSpace;gl.toneMapping=T.ACESFilmicToneMapping;gl.toneMappingExposure=1.03;
 gl.shadowMap.enabled=profile.shadows;gl.shadowMap.type=T.PCFShadowMap;
 const scene=new T.Scene(),lighting=createSceneLighting(scene,mobile);
 const winterLights=createWinterLowBeams(scene,mobile),winterLanterns=createWinterLanterns(scene);
 const reflection=createReflections(gl,mobile);
 const rearMirror=makeRearViewMirror(gl,scene,mobile,lighting.sky);let mirrorEnabled=options.rearViewMirror===true;
 let hasLastRoadFrame=false;
 canvas.addEventListener('webglcontextrestored',()=>{hasLastRoadFrame=false;reflection.reset();rearMirror.reset();});
 const cam=new T.PerspectiveCamera(59,1,.045,220);
 const road=createRoadSurface(),drySummer=summerRoadMaterial(road.map);
 asphalt.map=road.map;
 function applyLightingQuality(){
   lighting.setQuality(profile);
   // Keep the cheaper shader on normal mobile profiles; High adds fine grain.
   asphalt.bumpMap=profile.key==='high'?road.bumpMap:null;
   asphalt.bumpScale=.011;asphalt.needsUpdate=true;
 }
 applyLightingQuality();
 if(!ground.bumpMap){ground.bumpMap=snowRelief();ground.bumpScale=.058;ground.needsUpdate=true;}
 const modelCache=new Map([['e34',makeGarageModel('e34')]]), cabinCache=new Map([['e34',makeCabin('e34')]]);
 let cabinRig=cabinCache.get('e34'), cockpit=cabinRig.cabin;
 let rig=modelCache.get('e34'),car=rig.car,wheels=rig.wheels,showroom=null,garageWasOpen=false;
 const headRest=new WeakMap(),tailRest=new WeakMap();
 let rigID='e34',rigWheelStyle='factory',garageView=null;
 scene.add(car,cockpit);
 function setVehicle(id,hex,wheelStyle='factory',bodyChoice='studio',bodyStatus=()=>{}){
   let model=modelCache.get(id);
   if(!model){model=makeGarageModel(id);modelCache.set(id,model);}
   if(rig!==model){
     applyTurnSignals(rig.signalLenses,0);rig.car.removeFromParent();rig=model;rigID=id;car=rig.car;wheels=rig.wheels;
     scene.add(car);lastView='';
     if(!cabinCache.has(id))cabinCache.set(id,makeCabin(id));
     cockpit.removeFromParent();cabinRig.driver.update({},0,0,false);cabinRig=cabinCache.get(id);cockpit=cabinRig.cabin;scene.add(cockpit);
   }
   rig.paint.color.setHex(hex);cabinRig.paint.color.copy(rig.paint.color);
   for(const wheel of rig.wheels)rigWheelStyle=setWheelStyle(wheel,wheelStyle);
   if(id==='jzx100')selectGuestBody(rig,bodyChoice==='guest',bodyStatus);
 }
 let cabinChoice='studio',cabinState='studio',cabinTask=null,sharedW212=null,cabinNotify=()=>{};
 function reportCabin(status){
   if(cabinState===status)return;
   cabinState=status;cabinNotify(status);
 }
 function setCabinOption(requested,notify=()=>{}){
   const next=rigID==='w212'&&requested==='peter'?'peter':'studio';
   cabinNotify=notify;
   if(next!==cabinChoice){
     cabinChoice=next;
     if(next==='studio')cabinCache.get('w212')?.selectSharedTrim(null);
     cabinState=next==='peter'?'queued':'studio';
   }
   cabinNotify(cabinState);
 }
 function activateW212Cabin(){
   if(rigID!=='w212'||cabinChoice!=='peter'||cabinState==='peter')return;
   if(sharedW212){cabinRig.selectSharedTrim(sharedW212);reportCabin('peter');return;}
   if(cabinTask||cabinState==='fallback')return;
   reportCabin('loading');
   // Choosing it in the garage never starts a download. This only runs in
   // the actual first-person driving view. Keep the original cabin visible.
   cabinTask=loadSharedW212().then(surface=>{sharedW212=surface;}).catch(()=>{
     if(cabinChoice==='peter')reportCabin('fallback');
   }).finally(()=>{cabinTask=null;});
 }
 function carLights(lights,garage,beam=0){
   for(const mat of rig.lamps){
      if(!headRest.has(mat))headRest.set(mat,mat.emissiveIntensity);
      mat.emissiveIntensity=garage?(lights?3.7:.062):(1-beam)*headRest.get(mat)+beam*1.48;
   }
   if(!tailRest.has(rig.tail))tailRest.set(rig.tail,rig.tail.emissiveIntensity);
   rig.tail.emissiveIntensity=garage?(lights?.96:.045):(1-beam)*tailRest.get(rig.tail)+beam*.66;
 }
 function garageFrame({yaw,pitch,zoom,lights}){
   garageView={yaw,pitch,zoom,lights};
   if(!showroom)showroom=createShowroom(mobile);
   if(car.parent!==showroom.scene)showroom.scene.add(car);
   car.visible=true;car.position.set(0,.006,0);car.rotation.set(0,0,0);
   for(const w of wheels){w.hub.rotation.set(0,0,0);w.tire.rotation.x=0;w.angle=0;}
   applyTurnSignals(rig.signalLenses,0);carLights(lights,true);showroom.setLights(lights,rig);
   reflection.apply(profile,'showroom',car,rig.paint,{room:showroom,car,wheelStyle:rigWheelStyle});
   const garageCam=showroom.cam,portrait=vw/vh<.97;
   garageCam.aspect=vw/vh;
   garageCam.fov=portrait?54:42;
   garageCam.setViewOffset(vw,vh,0,Math.round(vh*(portrait?.12:.125)),vw,vh);
   const radius=zoom*(portrait?1.34:1);
   garageCam.position.set(Math.sin(yaw)*Math.cos(pitch)*radius,.67+Math.sin(pitch)*radius,Math.cos(yaw)*Math.cos(pitch)*radius);
   garageCam.lookAt(0,.62,0);
   garageWasOpen=true;gl.render(showroom.scene,garageCam);
 }
 
 const chunks=new Map();
 let season='winter',winterDusk=false,summerRain=false,winterSnow=false,dryFog=false,activeRoad=roadForSeason(season),activeTerrain=terrainForSeason(season);
 let rainField=null,windshield=null,glassCabin=null,glassWeather=null,rainMat=null,rainKey=null,lastWeatherFrame=null;
 let wiperMode=normalizeRainWiper(options.wiperMode);
 let driveHeadlights='auto',appliedBeam=0;
 let turnSignals=0;
 function setTurnSignals(mask){turnSignals=mask;}
 function setDriveHeadlights(mode){driveHeadlights=mode;}
 const raining=()=>season==='summer'&&summerRain;
 const snowing=()=>season==='winter'&&winterSnow;
 const climate=()=>dryFogLightingKey(raining()?RAIN_ROUTE:duskLightingKey(season,winterDusk||winterSnow),dryFog);
 let minutes=null,probeMinute=null,lightClock=resolveClock(null),roadProbe={key:climate()};
 function resolveClock(at){
   const key=climate(),base=climateProfile(key),day=key===RAIN_ROUTE||base.dryFog?base:climateProfile(season);
   return resolveTimeOfDay({minutes:at,base,day,season,defaultBeam:season==='winter'&&(winterDusk||winterSnow)});
 }
 function refreshLighting(){
   lightClock=resolveClock(minutes);
   lighting.setClimate(lightClock.climate,minutes!==null,raining()||snowing());
   const environmentKey=probeMinute===null?climate():'clock:'+climate()+':'+probeMinute;
   if(roadProbe.key!==environmentKey)roadProbe={key:environmentKey,
     environmentClimate:probeMinute===null?undefined:resolveClock(probeMinute).climate};
 }
 function setTimeOfDay(next,{commit=true}={}){
   const at=normalizeMinutes(next),previous=minutes,anchor=probeMinute;
   minutes=at;
   if(at===null){probeMinute=null;if(previous!==null)reflection.dropManual();}
   else if(commit)probeMinute=reflectionMinute(at);
   if(minutes!==previous||probeMinute!==anchor)refreshLighting();
 }
 function refreshWeather(){
   const kind=raining()?'rain':snowing()?'snow':null;
   if(kind!==glassWeather){resetWindshield();glassWeather=kind;}
   if(!raining())clearRain();
   applySnowProfile();refreshLighting();
 }
 function resetWindshield(){
   windshield?.dispose();windshield=glassCabin=null;lastWeatherFrame=null;
 }
 function swapSummerMaterial(material){
   for(const {group} of chunks.values()){
     const strip=group.getObjectByName(SUMMER_PAVEMENT);
     if(strip)strip.material=material;
   }
 }
 function clearRain(){
   rainField?.dispose();rainField=null;
   if(rainMat){swapSummerMaterial(drySummer);rainMat.dispose();rainMat=null;rainKey=null;}
 }
 function updateWetRoad(environment){
   const env=profile.key==='low'?null:environment;
   if(rainKey&&rainKey.environment===env&&rainKey.quality===profile.key)return;
   const next=makeWetAsphalt(drySummer,{wetness:1,environment:env,season,quality:profile.key,mobile});
   swapSummerMaterial(next?.material??drySummer);rainMat?.dispose();rainMat=next;
   rainKey={quality:profile.key,environment:env};
 }
 function setWiperMode(mode){
   wiperMode=normalizeRainWiper(mode);
   windshield?.configure({wipers:wiperMode});
 }
 function setDryFog(on){
   const next=Boolean(on);
   if(next===dryFog)return;
   const previous=climate();dryFog=next;
   if(climate()!==previous)refreshLighting();
 }
 function setSummerRain(on){
   const next=Boolean(on);
   if(summerRain===next)return;
   summerRain=next;refreshWeather();
 }
 const tileOrigin=i=>season==='winter'?chunkOrigin(i):[activeRoad(i*CHUNK).x,-i*CHUNK];
 function removeTile(i){
   const tile=chunks.get(i);
   if(!tile)return;
   scene.remove(tile.group);
   tile.group.traverse(n=>{if(n.isInstancedMesh)n.dispose();else if(n.isMesh)n.geometry.dispose();});
   chunks.delete(i);
 }
 function setSeason(choice){
   const next=normalizeSeason(choice);
   if(next===season)return;
   hasLastRoadFrame=false;
   season=next;activeRoad=roadForSeason(next);activeTerrain=terrainForSeason(next);
   for(const i of chunks.keys())removeTile(i);
   originIndex=null;originX=0;originZ=0;lastView='';lastPlan=null;
   const summer=next==='summer';
   refreshWeather();
   snowMesh.visible=!summer;
   dustMat.color.setHex(summer?0xc4b88e:0xe0edf3);
 }

 function setWinterDusk(on){
   const next=Boolean(on);
   if(winterDusk===next)return;
   winterDusk=next;refreshLighting();
 }
 function setWinterSnow(on){
   const next=Boolean(on);
   if(winterSnow===next)return;
   winterSnow=next;refreshWeather();
 }

 const sprite=snowSprite(),data=seeded(1914),count=snowPointBudget(mobile,1),
   maxSnow=snowPointBudget(mobile,1,true),flakes=new Float32Array(maxSnow*3),vals=[];
 for(let i=0;i<count;i++)vals.push([data()*2-1,data(),data()*2-1,.40+data()*.81]);
 // Preserve the exact RNG stream of the existing snow and dust. Only the
 // optional boost occupies the extra fixed part of the same snow geometry.
 const gust=seeded(839111);
 for(let i=count;i<maxSnow;i++)vals.push([gust()*2-1,gust(),gust()*2-1,.40+gust()*.81]);
 const snowGeo=new T.BufferGeometry(),snowAttr=new T.BufferAttribute(flakes,3);
 snowGeo.setAttribute('position',snowAttr);snowAttr.setUsage(T.DynamicDrawUsage);
 snowGeo.setDrawRange(0,snowPointBudget(mobile,profile.snow));
 const snowMesh=new T.Points(snowGeo,new T.PointsMaterial({color:0xe7f2f7,size:.072,opacity:.53,map:sprite,transparent:true,depthWrite:false}));
 snowMesh.frustumCulled=false;scene.add(snowMesh);
 function applySnowProfile(){
   snowGeo.setDrawRange(0,snowPointBudget(mobile,profile.snow,snowing(),reduced));
   snowMesh.material.opacity=snowing()?.60:.53;
 }
 const dustCount=mobile?42:66,dust=new Float32Array(dustCount*3),dustAttr=new T.BufferAttribute(dust,3),dustGeo=new T.BufferGeometry(),dustP=[];
 for(let i=0;i<dustCount;i++)dustP.push([data(),data(),data(),data()]);
 dustGeo.setAttribute('position',dustAttr);dustAttr.setUsage(T.DynamicDrawUsage);
 const dustMat=new T.PointsMaterial({color:0xe0edf3,size:.35,opacity:0,map:sprite,transparent:true,depthWrite:false});
 const dustMesh=new T.Points(dustGeo,dustMat);dustMesh.frustumCulled=false;scene.add(dustMesh);

 let lastView='',lastTick=0,quality=1,vw=0,vh=0,frames=0,total=0;
 let originIndex=null,originX=0,originZ=0,lastPlan=null;
 const rover=vec(),desired=vec(),aim=vec(),smoothLook=vec(),heading=vec(),right=vec();
 const followCockpit=makeCockpitCamera(),followChase=makeChaseCamera(),followHood=makeHoodCamera();
 function resize(){
   vw=Math.max(1,canvas.clientWidth);vh=Math.max(1,canvas.clientHeight);
   gl.setPixelRatio(Math.min(window.devicePixelRatio || 1,profile.pixelCap)*profile.scale*quality);
   gl.setSize(vw,vh,false);cam.aspect=vw/vh;cam.updateProjectionMatrix();
 }
 function setSettings(next){
   if(typeof next.rearViewMirror==='boolean')mirrorEnabled=next.rearViewMirror;
   if(!mirrorEnabled||next.quality==='low')rearMirror.release();
   ({cockpitFov,chaseDistance}=normalizePreferences({cockpitFov,chaseDistance,...next}));
   const previousReduced=reduced;reduced=osReduced.matches||Boolean(next.reducedMotion);
   if(next.quality===graphic){if(reduced!==previousReduced)applySnowProfile();return;}
   graphic=next.quality;profile=qualityProfile(graphic,mobile);
   quality=1;frames=0;total=0;
   gl.shadowMap.enabled=profile.shadows;applyLightingQuality();
   applySnowProfile();resize();
 }
 resize();window.addEventListener('resize',resize);
 function frame(state,view,elapsed,dt,menu=false,garage=null,drive=false){
   if(garage){
     rearMirror.release();
     hasLastRoadFrame=false;
     winterLights.update({enabled:false});winterLanterns.update({enabled:false});cabinRig.driver.update(state,0,dt,false);
     windshield?.update({active:false});if(rainField)rainField.mesh.visible=false;
     lastWeatherFrame=null;garageFrame(garage);return;
   }
   if(garageWasOpen||car.parent!==scene){scene.add(car);garageWasOpen=false;lastView='';}
   garageView=null;
   const lightMode=menu?'auto':driveHeadlights;
   const beam=appliedBeam=driveHeadlightStrength(lightMode,lightClock.beam);
   carLights(beam>0,false,beam);applyTurnSignals(rig.signalLenses,menu?0:turnSignals);
   const plan=planChunkWindow(state.s,state.v,chunks,mobile,originIndex);
   lastPlan=plan;
   for(const j of plan.evict)removeTile(j);
   if(originIndex!==plan.index){
     const [nextX,nextZ]=tileOrigin(plan.index);
     if(originIndex!==null){
       const dx=originX-nextX,dz=originZ-nextZ;
       cam.position.x+=dx;cam.position.z+=dz;
       smoothLook.x+=dx;smoothLook.z+=dz;
     }
     originIndex=plan.index;originX=nextX;originZ=nextZ;
     for(const chunk of chunks.values())chunk.group.position.set(chunk.x-originX,0,chunk.z-originZ);
   }
   for(const j of plan.build){
     const group=season==='summer'?createSummerChunk(j,mobile,asphalt.map,rainMat?.material??drySummer):createChunk(j,mobile,winterLanterns),[cx,cz]=tileOrigin(j);
     group.position.set(cx-originX,0,cz-originZ);
     chunks.set(j,{group,x:cx,z:cz});
     scene.add(group);
   }
   const h=activeRoad(state.s),creek=season==='winter'&&Math.abs(state.offset)>h.width*.5+.52?chunks.get(plan.index)?.group.userData.winterCreek:null;
   const rise=creek?winterCreekDriveHeight(creek,state.s,state.offset,activeTerrain,h):activeTerrain(state.s,state.offset);
   let [x,y,z]=worldPoint(state.s,state.offset,rise,h);x-=originX;z-=originZ;
   const yaw=h.heading-state.yaw;
   heading.set(-Math.sin(yaw),0,-Math.cos(yaw));right.set(Math.cos(yaw),0,-Math.sin(yaw));
   rover.set(x,y+.012,z);
   car.position.copy(rover);car.rotation.set(h.grade*.48,yaw,state.roll,'YXZ');
   cockpit.position.copy(car.position);cockpit.rotation.copy(car.rotation);
   winterLights.update({enabled:beam>.02,strength:beam,high:lightMode==='high',anchor:rover,rotation:car.quaternion,heading,grade:h.grade,vehicle:rigID});
   winterLanterns.update({enabled:season==='winter'&&winterDusk&&!winterSnow&&lightClock.beam>.18,position:rover,chunks});
   car.visible=view!=='cockpit'||menu;cockpit.visible=!car.visible;
   if(!cockpit.visible)cabinRig.driver.update(state,0,dt,false);
   for(const w of wheels){
     w.angle=(w.angle+state.v*dt/(w.tyreRadius||.34))%(2*PI);
     w.tire.rotation.x=w.angle;
     w.hub.rotation.y=w.front?-state.steer*.35:0;
   }
   if(menu){
     const a=.56+(reduced?0:Math.sin(elapsed*.22)*.33);
     desired.copy(rover).addScaledVector(heading,-4.8*Math.cos(a)).addScaledVector(right,4.8*Math.sin(a));
     desired.y+=1.80;aim.copy(rover).addScaledVector(right,-1.30).addScaledVector(heading,.45);aim.y+=.86;
   }else if(view==='cockpit'){
     activateW212Cabin();
     cabinRig.rotor.rotation.z=-state.steer*1.52;
     cabinRig.driver.update(state,cabinRig.rotor.rotation.z,dt);
     if(elapsed-lastTick>.048||lastView!=='cockpitdrive'){cabinRig.updateInstruments(state,minutes);lastTick=elapsed;}
   }
   const raw=view+(menu?'menu':'drive');
   if(cockpit.visible){
      const fov=followCockpit(cam,smoothLook,cabinRig.cfg,car,heading,h.grade,state,dt,reduced,lastView!==raw,cockpitFov/100);
      if(cam.fov!==fov){cam.fov=fov;cam.updateProjectionMatrix();}
      lastView=raw;
   }else if(!menu){
      const fov=view==='hood'
         ?followHood(cam,smoothLook,rig.hoodMount,car,heading,h.grade,state,dt,reduced,lastView!==raw)
         :followChase(cam,smoothLook,rover,heading,h.grade,state.speed,dt,reduced,lastView!==raw,chaseDistance/100);
      if(Math.abs(cam.fov-fov)>.025){cam.fov=fov;cam.updateProjectionMatrix();}
      lastView=raw;
   }else{
      if(lastView!==raw||cam.position.distanceTo(desired)>26){
         cam.position.copy(desired);smoothLook.copy(aim);lastView=raw;
      }else{
         const k=1-Math.exp(-Math.max(dt,1/130)*8);cam.position.lerp(desired,k);smoothLook.lerp(aim,k);
      }
      const fov=clamp(53+(cam.aspect<1?23:0)+state.speed*.064,52,79);
      if(Math.abs(cam.fov-fov)>.13){cam.fov=fov;cam.updateProjectionMatrix();}
   }
   cam.lookAt(smoothLook);
   lighting.update({rover,heading,pocket:season==='winter'?winterBiome(state.s,1).gully:0,profile,camera:cam,originX,originZ});
   const windySnow=snowing()&&!reduced;
   for(let i=0;snowMesh.visible&&i<snowGeo.drawRange.count;i++){
     const [a,b,c,pace]=vals[i],n=i*3;
     const gust=windySnow?Math.sin(elapsed*.56+c*2.7+a*2.4)*.68:0;
     flakes[n]=x+a*16+Math.sin(elapsed*.42+c*10)*1.1+gust;
     flakes[n+1]=y+((b+1-(elapsed*pace*.19)%1)%1)*11;
     flakes[n+2]=z+c*21+Math.cos(elapsed*.48+a*9)*1.55+gust*.34;
   }
   if(snowMesh.visible)snowAttr.needsUpdate=true;
   const intensity=clamp(state.speed/140+(state.slip+state.spin)*.24,0,.45)*(h.snow>.4||state.surface==='snow'?1:.35);
   dustMat.opacity=menu||raining()?0:intensity;
   if(dustMat.opacity>.012){
     for(let i=0;i<dustCount;i++){
       const [p,q,t,v]=dustP[i],n=i*3,a=(elapsed*(.71+.28*v)+p)%1;
       const spread=(q<.5?-1:1)*(.67+a*(q+1)*1.25);
       const trail=-1.52-a*(.95+state.speed*.032);
       dust[n]=x+right.x*spread+heading.x*trail;
       dust[n+1]=y+.13+a*(.23+t*.66);
       dust[n+2]=z+right.z*spread+heading.z*trail;
     }
     dustAttr.needsUpdate=true;
   }
   if(dt>0&&dt<.2){frames++;total+=dt;}
   if(frames>=105){if(profile.adaptive&&total/frames>.025&&quality>.59){quality=Math.max(.56,quality*.81);resize();}frames=0;total=0;}
   if(season==='summer')setRoadsideWaterTime(elapsed,reduced);
   if(cockpit.visible)reflection.apply(profile,roadProbe.key,cockpit,cabinRig.paint,roadProbe);
   else reflection.apply(profile,roadProbe.key,car,rig.paint,{...roadProbe,wheelStyle:rigWheelStyle});
   if(raining()){
     if(!rainField){rainField=createRainField(mobile);scene.add(rainField.mesh);}
     rainField.update(rover,heading,elapsed,profile.key,reduced);
     updateWetRoad(cockpit.visible?cabinRig.paint.envMap:rig.paint.envMap);
   }
   if(glassWeather){
     const weatherDt=lastWeatherFrame===null?0:clamp(elapsed-lastWeatherFrame,0,.08);
     if(cockpit.visible){
       if(cockpit!==glassCabin){
         resetWindshield();glassCabin=cockpit;windshield=makeWindshield(cabinRig.cfg,{mobile,onWiperEdge:options.onWiperEdge});
         cockpit.add(windshield.mesh);windshield.configure({rain:raining()?RAIN_LEVEL:0,snow:snowing()?SNOW_LEVEL:0,wipers:wiperMode});
       }
       windshield.update({active:true,dt:weatherDt,speed:state.speed,reducedMotion:reduced});
     }else windshield?.update({active:false});
     lastWeatherFrame=elapsed;
   }
   rearMirror.update({enabled:mirrorEnabled&&profile.key!=='low'&&!menu,drive,cabin:cockpit,id:rigID,cfg:cabinRig.cfg,viewer:cam,elapsed});
   gl.render(scene,cam);
   hasLastRoadFrame=!menu;
 }
 function redrawLastRoadFrame(){
   if(!hasLastRoadFrame||gl.getContext().isContextLost())return false;
   // Do not call frame(): that would move the camera, animate effects and
   // spend road streaming work. Repaint the current scene and camera only.
   gl.render(scene,cam);
   return true;
 }
 function getDiagnostics(){
   return {season,mirror:rearMirror.diagnostics(),chunks:[...chunks.keys()].sort((a,b)=>a-b), origin:[originX,originZ],
     originIndex,window:lastPlan&&[lastPlan.first,lastPlan.last],vehicle:rigID,wheelStyle:rigWheelStyle,
     cockpit:cockpit.visible&&!garageView&&{vehicle:rigID,driverSide:cabinRig.cfg.side,cluster:cabinRig.cfg.cluster,steeringAngle:cabinRig.rotor.rotation.z,driverHands:cabinRig.driver.read,sharedCabin:rigID==='w212'?cabinState:'studio',...cabinRig.readings},
     garage:garageView&&{...garageView,vehicle:rigID,wheelStyle:rigWheelStyle,paintHex:rig.paint.color.getHex(),dimensions:rig.dimensions,spots:showroom.spots.map(x=>x.intensity)},
     signals:rig.signalLenses.map(readTurnSignals),
     geometries:gl.info.memory.geometries, drawCalls:gl.info.render.calls,
     triangles:gl.info.render.triangles,clock:{minutes,probeMinute,sunHeight:lightClock.sunHeight,headlights:appliedBeam,automaticHeadlights:lightClock.beam},dusk:{selected:winterDusk,...winterLights.diagnostics(),lantern:winterLanterns.diagnostics()},reflections:reflection.diagnostics(),
     fog:{selected:Boolean(lightClock.climate.dryFog),key:climate(),density:lighting.fog.density},
     rain:{selected:raining(),streaks:rainField?.mesh.visible?rainField.count():0,pavement:rainMat?.coat?'reflected':rainMat?'damp':'dry',
       glass:raining()&&windshield?.mesh.visible?windshield.reads():null,wipers:wiperMode},
     snowfall:{selected:snowing(),points:snowMesh.visible?snowGeo.drawRange.count:0,
       glass:snowing()&&windshield?.mesh.visible?windshield.reads():null,wipers:wiperMode}};
 }
 setSeason(options.season);
 setWinterDusk(options.winterDusk);
 setWinterSnow(options.winterSnow);
 setSummerRain(options.summerRain);
 setDryFog(options.dryFog);
 setTimeOfDay(options.timeOfDay);
 return {frame,redrawLastRoadFrame,getDiagnostics,setSettings,setVehicle,setCabinOption,setSeason,setWinterDusk,setWinterSnow,setSummerRain,setDryFog,setWiperMode,setDriveHeadlights,setTurnSignals,setTimeOfDay,resetWindshield,setLightingSeason:lighting.setSeason};
}
