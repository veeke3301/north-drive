import {BufferGeometry,BufferAttribute,Group,Mesh} from 'three';

// Reader for our build-time-repacked, self-contained, fixed-layout GLB only.
// Does not load any linked file, image, extension, external URI or script.
export function decodeJzxBody(bytes,all){
 const v=new DataView(bytes),n=bytes.byteLength;
 const u=i=>v.getUint32(i,true);
 if(n<36||n>450000||u(0)!==0x46546c67||u(4)!==2||u(8)!==n||u(16)!==0x4e4f534a)throw Error('Invalid body header');
 const jsonSize=u(12),binPos=28+jsonSize;
 if(jsonSize%4||binPos>n||u(binPos-4)!==0x004e4942||u(binPos-8)!==n-binPos)throw Error('Invalid embedded body data');
 const g=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,jsonSize)));
 if(g.buffers?.length!==1||g.buffers[0].uri||g.buffers[0].byteLength!==n-binPos||g.meshes?.length!==1)throw Error('Invalid model structure');
 const group=new Group();
 const attr=(i,arity,kind)=>{
   const a=g.accessors[i],b=g.bufferViews[a?.bufferView],width=kind===5126?4:2;
   if(!a||!b||a.sparse||a.normalized||b.buffer!==0||b.byteStride||b.byteOffset%width||a.byteOffset||
     a.componentType!==kind||a.type!==(arity===1?'SCALAR':'VEC3')||!Number.isSafeInteger(a.count)||a.count<=0||
     b.byteLength!==a.count*arity*width||b.byteOffset<0||b.byteOffset+b.byteLength>n-binPos)throw Error('Invalid model geometry');
   const off=binPos+b.byteOffset;
   return new BufferAttribute(kind===5126?new Float32Array(bytes,off,a.count*arity):new Uint16Array(bytes,off,a.count),arity);
 };
 try{
   for(const p of g.meshes[0].primitives){
     const key=g.materials[p.material]?.name;
     if(!Object.hasOwn(all,key))throw Error('Unknown body material');
     const geom=new BufferGeometry(),mesh=new Mesh(geom,all[key]);
     mesh.name=key;mesh.castShadow=key!=='glass';mesh.receiveShadow=true;group.add(mesh);
     geom.setAttribute('position',attr(p.attributes.POSITION,3,5126));
     geom.setAttribute('normal',attr(p.attributes.NORMAL,3,5126));
     geom.setIndex(attr(p.indices,1,5123));geom.computeBoundingSphere();
   }
   if(!group.children.length)throw Error('Missing body mesh');
   group.name='licensed-jzx100-body';return group;
 }catch(error){for(const m of group.children)m.geometry.dispose();throw error;}
}
