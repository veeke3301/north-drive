import * as T from 'three';
import {CHUNK,seeded} from './road.js';

const TAU=Math.PI*2;
const saturate=x=>Math.min(1,Math.max(0,x));
const smooth=x=>{const t=saturate(x);return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
const safeOffset=34;

// Keep long forest or meadow stretches intact. The patch and its bank both
// fit inside one 80 m streamed tile. Site selection does not use a draw tier.
export function pondSite(index,season,road,terrain){
 const winter=season==='winter',region=Math.floor(index/30);
 const random=seeded(Math.imul(region,16661)+(winter?8333:7121));
 const selected=region===0?(winter?4:6):region*30+6+Math.floor(random()*18);
 if(index!==selected)return null;
 const s=selected*CHUNK+CHUNK*.5,side=region===0?(winter?1:-1):(random()<.5?-1:1);
 const width=16+random()*2.2,length=24+random()*3.3,phase=random()*TAU;
 const offset=side*(58.2+random()*1.25);
 const y=road(s).y;
 const levels=[terrain(s,offset),terrain(s-8,offset-6),terrain(s+8,offset+6)];
 const level=y+(levels[0]+levels[1]+levels[2])/3-.53;
 return {index,s,side,offset,width,length,phase,level,winter};
}
function outline(theta,pond){
 return 1+.08*Math.sin(3*theta+pond.phase)+.045*Math.cos(5*theta-pond.phase)+.032*Math.sin(2*theta+.9);
}
export function pondRadius(pond,s,offset){
 const x=(offset-pond.offset)/pond.width,y=(s-pond.s)/pond.length;
 return Math.hypot(x,y)/outline(Math.atan2(y,x),pond);
}
function coordinate(pond,angle,radius){
 const scale=outline(angle,pond)*radius;
 return [pond.s+Math.sin(angle)*pond.length*scale,pond.offset+Math.cos(angle)*pond.width*scale];
}
export function pondTerrain(pond,s,offset,terrain,road,h=road(s)){
 const natural=terrain(s,offset);
 if(!pond||Math.abs(offset)<=safeOffset||offset*pond.side<0)return natural;
 const r=pondRadius(pond,s,offset);
 if(r>=1.23)return natural;
 const floor=pond.level-.9+.43*smooth(r/.90);
 const bank=mix(floor,pond.level+.34,smooth((r-.82)/.254));
 // Return to the unmodified terrain before crossing a tile boundary,
 // including on the road-facing edge a driver can reach.
 const blend=(1-smooth((r-1.08)/.15))*smooth((Math.abs(offset)-safeOffset)/4);
 return mix(natural,bank-h.y,blend);
}
export function pondShoreTint(pond,s,offset){
 if(!pond||Math.abs(offset)<safeOffset||offset*pond.side<0)return 0;
 const r=pondRadius(pond,s,offset);
 return smooth((r-.83)/.18)*(1-smooth((r-1.07)/.135))*smooth((Math.abs(offset)-safeOffset)/4);
}
export const openPondGround=(pond,s,offset)=>!pond||Math.abs(offset)<=safeOffset||offset*pond.side<0||pondRadius(pond,s,offset)>1.05;

// The neighbouring tile still uses the original coarse ribbon. Refined
// vertices meet that exact piecewise-linear surface at both ends.
export function pondSeamHeight(s,column,start,coarse,sample){
 const value=sample(column);
 if(!coarse||coarse.includes(column))return value;
 const edge=Math.min(Math.abs(s-start),Math.abs(s-start-CHUNK));
 if(edge>=6)return value;
 const i=coarse.findIndex(x=>x>column);
 if(i<=0)return value;
 const a=coarse[i-1],b=coarse[i];
 return mix(mix(sample(a),sample(b),(column-a)/(b-a)),value,smooth(edge/6));
}

const uniforms=T.UniformsUtils;
const waterMaterial=new Map();
export function setRoadsideWaterTime(seconds,reduced){
 const mat=waterMaterial.get(false);
 if(mat)mat.uniforms.phase.value=reduced?0:((seconds%240)+240)%240*TAU/240;
}
function material(winter){
 if(waterMaterial.has(winter))return waterMaterial.get(winter);
 const mat=new T.ShaderMaterial({
  uniforms:uniforms.merge([T.UniformsLib.fog,{
   shallow:{value:new T.Color(winter?0x879a9d:0x5d7768)},mid:{value:new T.Color(winter?0x506e81:0x315d64)},
   sky:{value:new T.Color(winter?0xa9bbc0:0x8db0bd)},ice:{value:winter?1:0},phase:{value:0},
  }]),
  fog:true,
  vertexShader:`
    varying vec2 vUv; varying vec3 vSurface;
    #include <fog_pars_vertex>
    void main() {
      vUv=uv;
      vec4 mvPosition=modelViewMatrix*vec4(position,1.0); vSurface=mvPosition.xyz;
      gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader:`
    uniform vec3 shallow; uniform vec3 mid; uniform vec3 sky; uniform float ice; uniform float phase;
    varying vec2 vUv; varying vec3 vSurface;
    #include <fog_pars_fragment>
    void main() {
      vec2 p=vUv;
      float r=length(p);
      float rip=sin(p.x*66.0 + p.y*119.0 + sin(p.y*38.0)*2.1 - phase*19.0)*.019
        +sin(p.x*37.0-p.y*88.0 + phase*12.0)*.021;
      float wisps=sin((p.x+p.y*.76)*22.0+1.6*sin(p.y*18.0))*.033;
      float grain=sin(p.x*44.0+p.y*56.0)*sin(p.y*46.0-p.x*63.0)*.035;
      float bank=smoothstep(.50,1.015,r);
      vec3 deep=mix(mid,shallow,bank);
      float distanceFade=smoothstep(14.0,191.0,length(vSurface));
      vec3 summer=mix(deep,sky,.26+.36*distanceFade) + rip*(1.0-distanceFade*.80);
      float frost=smoothstep(.31,.91,sin(p.x*6.0-p.y*8.0)*.55+sin(p.y*17.0+p.x*11.0)*.28+.17);
      vec3 frozen=mix(deep,sky,clamp(frost*.67+bank*.26+distanceFade*.23,.08,.92))+wisps+grain;
      gl_FragColor=vec4(mix(summer,frozen,ice),1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`
 });
 waterMaterial.set(winter,mat);return mat;
}

const reeds=new Map();
const reedMaterial=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.98});
function reedGeometry(winter){
 if(reeds.has(winter))return reeds.get(winter);
 const rng=seeded(winter?312:392),p=[],c=[],i=[],colour=new T.Color();
 const vertex=(x,y,z,hex)=>{p.push(x,y,z);colour.setHex(hex);c.push(colour.r,colour.g,colour.b);return p.length/3-1;};
 const root=winter?0x787359:0x4a6138,tip=winter?0xc0ad7a:0xa09d5b;
 for(let j=0;j<8;j++){
   const angle=j*2.39,h=.41+rng()*.66, bend=.25+rng()*.17,w=.016+rng()*.018;
   const u=Math.cos(angle),v=Math.sin(angle),x=u*.15,z=v*.15;
   const a=vertex(x+v*w,0,z-u*w,root),b=vertex(x-v*w,0,z+u*w,root);
   const d=vertex(x+u*bend*.31-v*w,h*.60,z+v*bend*.31+u*w,tip);
   const f=vertex(x+u*bend*.31+v*w,h*.60,z+v*bend*.31-u*w,tip);
   const t=vertex(x+u*bend,h,z+v*bend,tip);
   i.push(a,b,d,a,d,f,f,d,t);
   if(j%2===0){
     const x1=x+u*bend*.32,z1=z+v*bend*.32,k=h*.08;
     const a1=vertex(x1+v*.039,h+k,z1-u*.039,0x776038);
     const b1=vertex(x1-v*.039,h+k,z1+u*.039,0x776038);
     const c1=vertex(x1-v*.032,h*.81,z1+u*.032,0x695536);
     const d1=vertex(x1+v*.032,h*.81,z1-u*.032,0x695536);
     i.push(a1,b1,c1,a1,c1,d1);
   }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));
 g.setAttribute('color',new T.Float32BufferAttribute(c,3));
 g.setIndex(i);g.computeVertexNormals();reeds.set(winter,g);return g;
}
export function addRoadsidePond({group,pond,mobile,road,terrain,point}){
 if(!pond)return null;
 const p=[],uv=[],indices=[];
 const n=mobile?28:40,ring=1.074;
 const add=(s,o,u,v)=>{
   const h=road(s);
   p.push(...point(s,o,pond.level-h.y,h));uv.push(u,v);
 };
 add(pond.s,pond.offset,0,0);
 for(let i=0;i<n;i++){
   const angle=i*TAU/n,[s,o]=coordinate(pond,angle,ring);
   add(s,o,Math.cos(angle)*ring,Math.sin(angle)*ring);
   indices.push(0,1+i,1+(i+1)%n);
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeBoundingSphere();
 const water=new T.Mesh(g,material(pond.winter));water.name=pond.winter?'scenery:pond-ice':'scenery:pond-water';
 group.add(water);
 const rng=seeded(Math.imul(pond.index,1567)+(pond.winter?757:938));
 const m=mobile?17:28,batch=new T.InstancedMesh(reedGeometry(pond.winter),reedMaterial,m);
 const proxy=new T.Object3D();
 for(let i=0;i<m;i++){
   const a=TAU*(i+rng()*.65)/m;
   const [s,o]=coordinate(pond,a,1.028+rng()*.071),h=road(s);
   const scale=(pond.winter?.63:.94)+rng()*(pond.winter?.55:.66);
   proxy.position.set(...point(s,o,Math.max(terrain(s,o),pond.level-h.y-.14)-.06,h));
   proxy.scale.set(scale*(1+rng()*.51),scale,scale);proxy.rotation.y=rng()*TAU;
   proxy.updateMatrix();batch.setMatrixAt(i,proxy.matrix);
 }
 batch.name='scenery:reeds';batch.computeBoundingSphere();group.add(batch);
 return {water,batch};
}
