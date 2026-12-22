import * as T from 'three';
import {DUSK_CLIMATE,DUSK_ROUTE} from './winter-dusk.js';
import {RAIN_CLIMATE,RAIN_ROUTE} from './summer-rain.js';
import {DRY_FOG_KEYS,makeDryFogClimate} from './dry-fog.js';

const CLIMATES=Object.freeze({
 winter:Object.freeze({
   top:0x4381a7,horizon:0xb7cbd4,glow:0xffbd88,cloud:0xb3cad8,
   sunX:-.55,sunY:.218,sunZ:-.81,hemiSky:0xc9e1fa,hemiGround:0x768c9a,
   key:0xffd5a9,fill:0xc9e5fc,ambient:1.28,energy:3.30,fillEnergy:.41,clouds:.86,
   fogCold:0xa8becd,fogWarm:0xc8bdaf,desktopFog:.0091,mobileFog:.0108,
 }),
 summer:Object.freeze({
   top:0x428ac3,horizon:0xc4d8e0,glow:0xffd4a0,cloud:0xd9e6ef,
   sunX:-.68,sunY:.38,sunZ:-.64,hemiSky:0xcce7ff,hemiGround:0x8c9a79,
   key:0xffe6bd,fill:0xc7e4f8,ambient:1.31,energy:3.18,fillEnergy:.37,clouds:.61,
   fogCold:0xaac6d5,fogWarm:0xd1c9b0,desktopFog:.0077,mobileFog:.0095,
 }),
});
const FOG_CLIMATES=Object.freeze({
 [DRY_FOG_KEYS.winter]:makeDryFogClimate(CLIMATES.winter,'winter'),
 [DRY_FOG_KEYS.summer]:makeDryFogClimate(CLIMATES.summer,'summer'),
});
const up=new T.Vector3(0,1,0);
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
const smooth=x=>x*x*(3-2*x);
const color=hex=>new T.Color(hex);
const SHADOW_HALF=25;
export function nightStarVisibility(climate,timed=false,obscured=false){
 if(!timed||obscured||climate.dryFog||!Number.isFinite(climate.sunY))return 0;
 // Fade in below nautical twilight; the brightest stars appear first.
 const darkness=smooth(clamp((-.205-climate.sunY)/.133,0,1));
 const clear=1-smooth(clamp(((climate.clouds??1)-.88)/.07,0,1));
 return darkness*clear;
}

export function climateProfile(season){
 return (Object.hasOwn(FOG_CLIMATES,season)?FOG_CLIMATES[season]:null)??
   (season===DUSK_ROUTE?DUSK_CLIMATE:season===RAIN_ROUTE?RAIN_CLIMATE:season==='summer'?CLIMATES.summer:CLIMATES.winter);
}

// One camera-centered sky draw, with the same four broad noise octaves as
// the previous renderer; all actual landscape illumination uses this sun vector.
function buildSky(scene,lightDirection){
 const uniforms={
   top:{value:color(0)},horizon:{value:color(0)},sun:{value:color(0)},cloud:{value:color(0)},
   sunDir:{value:lightDirection},cloudAmount:{value:1},fineCloud:{value:0},sunDisc:{value:1},starAmount:{value:0},
 };
 const material=new T.ShaderMaterial({
   uniforms,side:T.BackSide,depthWrite:false,fog:false,
   vertexShader:`varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`uniform vec3 top,horizon,sun,cloud,sunDir;
   uniform float cloudAmount,fineCloud,sunDisc,starAmount;varying vec3 v;
   float hash(vec2 p){return fract(sin(dot(p,vec2(57.21,105.97)))*4231.47);}
   float noise(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
   float stars(vec3 d){
     // Upper-hemisphere stereographic grid: world-direction anchored, with
     // no azimuth seam, independent of vehicle position and render scale.
     vec2 grid=150.*d.xz/(1.+max(d.y,0.));
     vec2 key=floor(grid);
     float pixel=max(length(dFdx(grid)),length(dFdy(grid)));
     float seed=hash(key+vec2(23.41,71.79));
     if(seed<.980)return 0.;
     float magnitude=pow((seed-.980)/.020,2.);
     vec2 center=.25+.50*vec2(hash(key+vec2(17.16,-91.14)),hash(key+vec2(-42.25,8.48)));
     float r=mix(.034,.084,magnitude);
     float aa=clamp(pixel*.58,.017,.155);
     // A small covered area spreads smoothly over neighboring pixels. At
     // very low resolutions sub-pixel stars fade rather than popping.
     float core=1.-smoothstep(max(.001,r-aa*.38),r+aa,length(fract(grid)-center));
     float cover=pow(clamp(r/max(.001,pixel*.67),.0,1.),.73);
     return core*cover*mix(.023,.155,magnitude);
   }
   void main(){
     vec3 d=normalize(v);
     float h=max(d.y,0.);
     float toSun=max(dot(sunDir,d),0.);
     float air=exp(-h*4.65);
     vec3 c=mix(top,horizon,air);
     float warm=pow(toSun,16.)*(.46+.33*air);
     c=mix(c,sun,warm);
     vec2 q=d.xz/(max(.03,h)+.10);
     q=vec2(q.x*.90-q.y*.44,q.x*.44+q.y*.90)*vec2(1.48,3.06)+vec2(2.7,-3.9);
     float f=.57*noise(q)+.28*noise(q*2.08+vec2(7.5,-4.1))+.15*noise(q*4.23);
     if(fineCloud>.5)f=.94*f+.06*noise(q*8.15);
     float veil=smoothstep(.42,.69,f)*smoothstep(.014,.22,h)*cloudAmount;
     vec3 cloudShade=mix(cloud*.44,cloud,smoothstep(.44,.67,f));
     cloudShade=mix(cloudShade,sun,pow(toSun,11.)*smoothstep(.42,.56,f)*.36);
     c=mix(c,cloudShade,veil*.85);
     float disc=smoothstep(.999855,.99994,toSun);
     c+=sun*(pow(toSun,135.)*.33+disc*3.1*sunDisc)*(1.-veil*.72);
     // Leave the existing day/overcast sky and the separate road PMREM
     // unchanged. Local cloud coverage occludes the stars behind it.
     if(starAmount>0.){
       float visibility=starAmount*smoothstep(.072,.32,h)*(1.-smoothstep(.447,.620,f));
       c+=vec3(.85,.91,1.)*stars(d)*visibility;
     }
     gl_FragColor=vec4(c,1.);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
   }`,
 });
 const sky=new T.Mesh(new T.SphereGeometry(195,28,18),material);
 sky.renderOrder=-10;scene.add(sky);
 return {sky,uniforms};
}

export function createSceneLighting(scene,mobile){
 const lightDirection=new T.Vector3(),axisX=new T.Vector3(),axisY=new T.Vector3(),focus=new T.Vector3(),absolute=new T.Vector3();
 const {sky,uniforms}=buildSky(scene,lightDirection);
 const fog=scene.fog=new T.FogExp2();
 const hemi=new T.HemisphereLight(),sun=new T.DirectionalLight(),fill=new T.DirectionalLight();
 fill.position.set(12,5,7);
 scene.add(hemi,sun,sun.target,fill);
 const shadow=sun.shadow;
 shadow.mapSize.set(1024,1024);
 shadow.camera.left=-SHADOW_HALF;shadow.camera.right=SHADOW_HALF;
 shadow.camera.top=29;shadow.camera.bottom=-SHADOW_HALF;
 shadow.camera.near=.7;shadow.camera.far=128;
 shadow.bias=-.0002;shadow.normalBias=.054;shadow.camera.updateProjectionMatrix();
 let climate=CLIMATES.winter,customTime=false,wantsShadows=false;
 const fogCold=color(0),fogWarm=color(0);
 function setClimate(next,manual=false,obscured=false){
   climate=next;customTime=manual;
   sun.castShadow=wantsShadows&&(!customTime||climate.energy>.075);
   lightDirection.set(climate.sunX,climate.sunY,climate.sunZ).normalize();
   axisX.crossVectors(up,lightDirection).normalize();axisY.crossVectors(lightDirection,axisX).normalize();
   for(const name of ['top','horizon','cloud'])uniforms[name].value.setHex(climate[name]);
   uniforms.sun.value.setHex(climate.glow);uniforms.cloudAmount.value=climate.clouds;
   uniforms.sunDisc.value=climate.sunDisc??1;
   uniforms.starAmount.value=nightStarVisibility(climate,manual,obscured);
   hemi.color.setHex(climate.hemiSky);hemi.groundColor.setHex(climate.hemiGround);
   hemi.intensity=climate.ambient;sun.color.setHex(climate.key);
   fill.color.setHex(climate.fill);fill.intensity=climate.fillEnergy;
   fogCold.setHex(climate.fogCold);fogWarm.setHex(climate.fogWarm);
   fog.color.copy(fogCold);
 }
 function setSeason(season){setClimate(climateProfile(season));}
 function setQuality(profile){
   wantsShadows=profile.shadows;
   sun.castShadow=wantsShadows&&(!customTime||climate.energy>.075);
   uniforms.fineCloud.value=profile.key==='high'?1:0;
 }
 function update({rover,heading,pocket,profile,camera,originX=0,originZ=0}){
   sky.position.copy(camera.position);
   focus.copy(rover).addScaledVector(heading,7);
   // Snapping in absolute coordinates anchors the same shadow texels across
   // subpixel camera movement AND the floating-origin shifts at chunk seams.
   if(sun.castShadow){
     absolute.set(focus.x+originX,focus.y,focus.z+originZ);
     const alongX=absolute.dot(axisX),alongY=absolute.dot(axisY);
     const texelX=2*SHADOW_HALF/shadow.mapSize.x,texelY=(29+SHADOW_HALF)/shadow.mapSize.y;
     focus.addScaledVector(axisX,Math.round(alongX/texelX)*texelX-alongX)
       .addScaledVector(axisY,Math.round(alongY/texelY)*texelY-alongY);
   }
   sun.target.position.copy(focus);
   sun.position.copy(focus).addScaledVector(lightDirection,68);
   const valley=clamp(pocket??0,0,1);
   sun.intensity=climate.energy*(1-.13*valley);
   fog.density=(mobile?climate.mobileFog:climate.desktopFog)+valley*.00245+(profile.fog??0);
   const towardsSun=Math.max(0,heading.x*lightDirection.x+heading.z*lightDirection.z);
   fog.color.copy(fogCold).lerp(fogWarm,towardsSun**4*.45);
 }
 setSeason('winter');
 return {sky,sun,hemi,fog,setSeason,setClimate,setQuality,update};
}

function periodicHash(x,y){
 let h=Math.imul(x+0x5d1,0x45d9f3b)^Math.imul(y+0x78a9,0x119de1f3);
 h=Math.imul(h^(h>>>16),0x45d9f3b);
 return ((h^(h>>>16))>>>0)/4294967295;
}
function noise(x,y,size){
 const px=x*size,py=y*size,i=Math.floor(px),j=Math.floor(py);
 const a=smooth(px-i),b=smooth(py-j),wrap=z=>((z%size)+size)%size;
 const l=wrap(i),k=wrap(j),r=wrap(i+1),t=wrap(j+1);
 const h0=periodicHash(l,k),h1=periodicHash(l,t);
 return (h0+(periodicHash(r,k)-h0)*a)*(1-b)+(h1+(periodicHash(r,t)-h1)*a)*b;
}
export function asphaltTileValue(u,v){
 const broad=noise(u,v,4),patch=noise(u,v,14),grit=noise(u,v,99);
 // Three continuous periodic bands: patchy repair/wear, aggregate and grit.
 return clamp(152+29*broad+21*patch+40*grit,0,255);
}
function surfaceTexture(canvas,srgb){
 const texture=new T.CanvasTexture(canvas);
 texture.wrapS=texture.wrapT=T.RepeatWrapping;
 texture.anisotropy=4;
 if(srgb)texture.colorSpace=T.SRGBColorSpace;
 return texture;
}
export function createRoadSurface(){
 const albedo=document.createElement('canvas'),height=document.createElement('canvas');
 albedo.width=albedo.height=256;height.width=height.height=128;
 const a=albedo.getContext('2d',{alpha:false}),b=height.getContext('2d',{alpha:false});
 const ca=a.createImageData(256,256),ct=b.createImageData(128,128);
 for(let y=0;y<256;y++)for(let x=0;x<256;x++){
   const k=(y*256+x)*4,v=asphaltTileValue(x/256,y/256);
   ca.data[k]=v;ca.data[k+1]=v+2;ca.data[k+2]=v+4;ca.data[k+3]=255;
 }
 for(let y=0;y<128;y++)for(let x=0;x<128;x++){
   const k=(y*128+x)*4,v=24+197*noise(x/128,y/128,48);
   ct.data[k]=ct.data[k+1]=ct.data[k+2]=v;ct.data[k+3]=255;
 }
 a.putImageData(ca,0,0);b.putImageData(ct,0,0);
 return {map:surfaceTexture(albedo,true),bumpMap:surfaceTexture(height,false)};
}
