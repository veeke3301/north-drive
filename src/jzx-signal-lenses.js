import {BufferAttribute} from 'three';
import {makeSignalLenses} from './turn-signals.js';

// The approved optional body has one merged amber front material and one
// merged clear rear strip. Keep the centre/reverse sections non-flashing.
export function bindJzxSignalLenses(body){
 const pairs=[];
 for(const [name,rear] of [['amber',false],['silver',true]]){
   const mesh=body.getObjectByName(name);
   if(!mesh?.geometry.index)continue;
   const geom=mesh.geometry,positions=geom.getAttribute('position'),index=geom.index.array,parts=[[],[],[]];
   for(let i=0;i<index.length;i+=3){
     const a=index[i],b=index[i+1],c=index[i+2];
     const x=positions.getX(a),y=positions.getX(b),z=positions.getX(c);
     const edge=rear?.62:.5;
     const side=Math.max(x,y,z)<-edge?1:Math.min(x,y,z)>edge?2:0;
     parts[side].push(a,b,c);
   }
   if(!parts[1].length||!parts[2].length)continue;
   const base=mesh.material,pair=makeSignalLenses(base,false);
   geom.setIndex(new BufferAttribute(new Uint16Array(parts.flat()),1));geom.clearGroups();
   let offset=0;
   parts.forEach((v,i)=>{if(v.length)geom.addGroup(offset,v.length,i);offset+=v.length;});
   mesh.material=[base,pair.left,pair.right];pairs.push(pair);
 }
 return pairs;
}
