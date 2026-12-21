import * as T from 'three';
import {seeded} from './road.js';

export function rainLineCount(mobile,quality,reduced=false){
 const max=mobile?128:220;
 return Math.floor(max*(quality==='high'?1:quality==='low'?.57:.80)*(reduced?.57:1));
}

/** A single car-local range of world rain. Fixed-size geometry, no sprites,
 * material captures or per-droplet meshes. World camera clips it normally. */
export function createRainField(mobile){
 const maximum=rainLineCount(mobile,'high'),rng=seeded(109831),seeds=[];
 const positions=new Float32Array(maximum*6);
 const geometry=new T.BufferGeometry();
 const attr=new T.BufferAttribute(positions,3);attr.setUsage(T.DynamicDrawUsage);
 geometry.setAttribute('position',attr);
 const material=new T.LineBasicMaterial({color:0xcbdbe3,transparent:true,opacity:.35,depthWrite:false,toneMapped:false});
 const mesh=new T.LineSegments(geometry,material);
 mesh.name='summer-rain-streaks';mesh.frustumCulled=false;mesh.renderOrder=1;mesh.visible=false;
 for(let i=0;i<maximum;i++){
   seeds.push({x:(rng()-.5)*24,z:(rng()-.62)*33,y:rng(),pace:.56+rng()*.52,len:.22+rng()*.27});
 }
 let count=0,last=null;
 function update(rover,heading,time,quality,reduced){
   mesh.visible=true;mesh.position.copy(rover);
   const next=rainLineCount(mobile,quality,reduced);
   if(last&&last[0]===time&&last[1]===heading.x&&last[2]===heading.z&&last[3]===next&&last[4]===reduced)return;
   count=next;geometry.setDrawRange(0,count*2);
   const period=reduced?0:time; // elapsed monotonic; reduced mode keeps the streak field stationary.
   for(let i=0;i<count;i++){
     const {x,z,y,pace,len}=seeds[i],p=i*6;
     const fall=(y-((period*pace*.80)%1)+1)%1;
     const nx=-x*heading.z-z*heading.x+fall*.55;
     const nz=x*heading.x-z*heading.z+fall*.29;
     const lift=.12+fall*8.6;
     positions[p]=nx;positions[p+1]=lift;positions[p+2]=nz;
     positions[p+3]=nx+.12*len;positions[p+4]=lift+len;positions[p+5]=nz+.08*len;
   }
   attr.needsUpdate=true;last=[time,heading.x,heading.z,count,reduced];
 }
 function dispose(){mesh.removeFromParent();geometry.dispose();material.dispose();}
 return {mesh,update,dispose,count:()=>count};
}
