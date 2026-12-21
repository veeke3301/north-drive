const names=['dashboard','upholstery','seat-casings','door-moulding','door-soft']
  .map(name=>'nd-shared-w212-'+name);
const maxBytes=620000,maxTriangles=32000;

export function verifySharedW212(bytes){
 const v=new DataView(bytes),n=bytes.byteLength,u=i=>v.getUint32(i,true);
 if(n<36||n>maxBytes||u(0)!==0x46546c67||u(4)!==2||u(8)!==n||u(16)!==0x4e4f534a)throw Error('Invalid shared W212 GLB header');
 const size=u(12),binOffset=28+size;
 if(size%4||binOffset>n||u(binOffset-4)!==0x004e4942||u(binOffset-8)!==n-binOffset)throw Error('Invalid shared W212 binary chunk');
 const json=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,size)));
 if(json.buffers?.length!==1||json.buffers[0].uri||json.buffers[0].byteLength!==n-binOffset||
    ['images','textures','skins','animations','cameras','extensionsUsed','extensionsRequired'].some(k=>json[k]?.length)||
    json.meshes?.length!==names.length||json.nodes?.length!==names.length||
    names.some(name=>!json.nodes.some(node=>node.name===name&&Number.isInteger(node.mesh))))throw Error('Invalid shared W212 asset structure');
 let tris=0;
 for(const mesh of json.meshes){
   const parts=mesh.primitives;
   if(parts?.length!==1||parts[0].mode&&parts[0].mode!==4||parts[0].extensions)throw Error('Invalid W212 surface');
   tris+=json.accessors?.[parts[0].indices]?.count/3;
 }
 if(!Number.isInteger(tris)||tris<=0||tris>maxTriangles)throw Error('W212 triangle budget exceeded');
 return tris;
}
