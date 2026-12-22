import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Vector3} from 'three';
import {growWinterSpruce,vegetation} from '../src/vegetation.js';

function boxes(g){
 const p=g.attributes.position,parent=Array.from({length:p.count},(_,i)=>i);
 const root=i=>i===parent[i]?i:(parent[i]=root(parent[i]));
 const idx=g.index.array;
 for(let i=0;i<idx.length;i+=3){const a=root(idx[i]);parent[root(idx[i+1])]=a;parent[root(idx[i+2])]=a;}
 const shells=new Map(),v=new Vector3();
 for(let i=0;i<p.count;i++){
   const k=root(i);if(!shells.has(k))shells.set(k,new Box3());
   shells.get(k).expandByPoint(v.fromBufferAttribute(p,i));
 }
 return [...shells.values()];
}
test('winter spruce grows deterministic asymmetrical, connected envelopes under the previous draw budget',()=>{
 const near=vegetation.spruce,far=vegetation.spruceFar;
 for(const [g,limit] of [...near.map(g=>[g,2260]),[far,220]]){
   const {position,color,normal}=g.attributes;
   assert.equal(position.count,normal.count);assert.equal(position.count,color.count);
   assert.ok(g.index.count/3<=limit);
   assert.ok([position,color,normal].every(a=>a.array.every(Number.isFinite)));
   g.computeBoundingBox();const {min,max}=g.boundingBox;
   assert.ok(min.y>-.005&&min.y<.001);
   assert.ok(max.y>.98&&max.y<1.035);
   assert.ok(Math.max(Math.abs(min.x),Math.abs(max.x),Math.abs(min.z),Math.abs(max.z))<.32);
   assert.ok(Math.min(max.x-min.x,max.z-min.z)>.30);
   assert.ok(Math.abs((min.x+max.x)/2)+Math.abs((min.z+max.z)/2)>.009);
   const shapes=boxes(g),linked=shapes.filter(b=>b.min.y<.008);
   assert.equal(linked.length,1);
   for(let i=0;i<linked.length;i++){
     const a=linked[i].clone().expandByScalar(.012);
     for(const b of shapes)if(!linked.includes(b)&&a.intersectsBox(b))linked.push(b);
   }
   assert.equal(linked.length,shapes.length,'Foliage must connect to a branch or trunk');
 }
 assert.ok(far.index.count<near[0].index.count*.11);
 assert.notDeepEqual(near[0].attributes.position.array,near[1].attributes.position.array);
 assert.deepEqual(near[0].attributes.position.array,growWinterSpruce(884).attributes.position.array);
 assert.deepEqual(far.attributes.color.array,growWinterSpruce(97,true).attributes.color.array);
});
test('spruce cap colours are patchy and lie chiefly on upward-facing facets, with green undersides',()=>{
 for(const g of [...vegetation.spruce,vegetation.spruceFar]){
   const {position,color}=g.attributes,idx=g.index.array,v=new Vector3(),u=new Vector3(),origin=new Vector3();
   let snowy=0,up=0,needle=0;
   for(let j=0;j<idx.length;j+=3){
     const x=idx[j],y=idx[j+1],z=idx[j+2];
     const green=(color.getY(x)+color.getY(y)+color.getY(z))/3;
     if(green<.15)needle++;
     if(green<.32)continue;
     snowy++;
     origin.fromBufferAttribute(position,x);
     u.fromBufferAttribute(position,y).sub(origin);
     v.fromBufferAttribute(position,z).sub(origin);
     if(u.cross(v).normalize().y>.12)up++;
   }
   assert.ok(snowy>2&&snowy<idx.length/9&&needle>idx.length/8,JSON.stringify({snowy,needle}));
   assert.ok(up/snowy>.80,JSON.stringify({up,snowy}));
 }
});
