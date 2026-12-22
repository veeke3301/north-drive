import * as T from 'three';
import {CHUNK,seeded} from './road.js';
import {stopSite} from './route-stops.js';
import {crossingSite} from './summer-crossing.js';

const SPACING=[-74,-39,-4,31,66,103];
const CABLE_RADIUS=.025,STEPS=7,SIDES=4,TREE_REACH=16;
const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.83,metalness:.065,side:T.DoubleSide});
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),up=V(0,1,0);
export function utilitySection(stopIndex,season,road){
 const site=stopSite(stopIndex,season);if(!site||stopIndex<0)return null;
 // Leave the bridge and its low wet banks clear, rather than inventing a
 // foundation in the stream. This choice cannot depend on the current tile.
 if(season==='summer')for(let j=stopIndex-2;j<=stopIndex+2;j++){
   const c=crossingSite(j,road);if(c&&Math.abs(c.s-site.s)<124)return null;
 }
 const r=seeded(Math.imul(stopIndex,9419)+(season==='winter'?517:781));
 const poles=SPACING.map((delta,i)=>{
   const s=site.s+delta+(r()-.5)*3.2,h=road(s);
   return {s,offset:-(h.width*.5+3.46+r()*.19),height:6.68+r()*.25,
     heading:h.heading,terminal:i===0?-1:i===SPACING.length-1?1:0};
 });
 return {stopIndex,site:site.s,poles};
}

export function planUtilityTile(index,season,road){
 const start=index*CHUNK,end=start+CHUNK,sections=[],poles=[],spans=[];
 for(let j=index-3;j<=index+3;j++){
   const sec=utilitySection(j,season,road);if(!sec)continue;
   const pp=sec.poles;
   if(pp.at(-1).s<start-TREE_REACH||pp[0].s>end+TREE_REACH)continue;
   sections.push(sec);
   pp.forEach((pole,k)=>{
     if(pole.s>=start&&pole.s<end)poles.push(pole);
     if(!k)return;
     const a=pp[k-1],b=pole,ds=b.s-a.s;
     if(b.s<=start||a.s>=end)return;
     spans.push({a,b,t0:Math.max(0,(start-a.s)/ds),t1:Math.min(1,(end-a.s)/ds)});
   });
 }
 return {start,end,sections,poles,spans};
}
const base=(pole,road,terrain,point)=>{
 const h=road(pole.s);return V(...point(pole.s,pole.offset,terrain(pole.s,pole.offset,h),h));
};
const lateral=p=>V(Math.cos(p.heading),0,-Math.sin(p.heading));
const anchorY=(p,phase)=>p.height+(phase===0?.34:.015);
function anchor(p,foot,phase){
 return foot.clone().addScaledVector(lateral(p),phase*.79).addScaledVector(up,anchorY(p,phase));
}
const sag=(span,phase)=>.57+.087*(phase+1)+.010*(span.b.s-span.a.s-32);
export function utilityWirePoint(a,b,t,drop){
 return V().lerpVectors(a,b,t).addScaledVector(up,-4*drop*t*(1-t));
}
function stations(t0,t1){
 const ts=[t0];
 for(let k=1;k<STEPS;k++)if(k/STEPS>t0+1e-10&&k/STEPS<t1-1e-10)ts.push(k/STEPS);
 ts.push(t1);return ts;
}

function builder(){
 const pos=[],rgb=[],idx=[],col=new T.Color();
 function vertex(p,hex,shade=1){pos.push(p.x,p.y,p.z);col.setHex(hex).multiplyScalar(shade);rgb.push(col.r,col.g,col.b);return pos.length/3-1;}
 function tube(a,b,r0,r1,sides,hex,turn=0){
   const axis=V().subVectors(b,a).normalize();
   const n=V().crossVectors(Math.abs(axis.y)>.9?V(0,0,1):up,axis).normalize(),k=V().crossVectors(axis,n);
   const lo=[],hi=[];
   for(let j=0;j<sides;j++){
     const angle=turn+Math.PI*2*j/sides,p=n.clone().multiplyScalar(Math.cos(angle)).addScaledVector(k,Math.sin(angle));
     const shade=.91+.08*j/(sides-1);
     lo.push(vertex(a.clone().addScaledVector(p,r0),hex,shade));
     hi.push(vertex(b.clone().addScaledVector(p,r1),hex,shade));
   }
   for(let j=0;j<sides;j++){const f=(j+1)%sides;idx.push(lo[j],lo[f],hi[f],lo[j],hi[f],hi[j]);}
   for(let j=1;j<sides-1;j++)idx.push(lo[0],lo[j+1],lo[j],hi[0],hi[j],hi[j+1]);
 }
 function cable(span,phase,aa,bb){
   const delta=V().subVectors(bb,aa),right=V(delta.z,0,-delta.x).normalize(),drop=sag(span,phase);
   const ts=stations(span.t0,span.t1);let last;
   for(const t of ts){
     const center=utilityWirePoint(aa,bb,t,drop);
     const tangent=delta.clone().addScaledVector(up,-4*drop*(1-2*t)).normalize();
     const side=V().crossVectors(tangent,right).normalize(),ring=[];
     for(let j=0;j<SIDES;j++){
       const angle=2*Math.PI*j/SIDES;
       ring.push(vertex(center.clone().addScaledVector(right,CABLE_RADIUS*Math.cos(angle))
         .addScaledVector(side,CABLE_RADIUS*Math.sin(angle)),0x4d5351));
     }
     if(last)for(let j=0;j<SIDES;j++){const k=(j+1)%SIDES;idx.push(last[j],last[k],ring[k],last[j],ring[k],ring[j]);}
     last=ring;
   }
 }
 function pole(p,foot,winter){
   const h=p.height,side=lateral(p),fore=V(-Math.sin(p.heading),0,-Math.cos(p.heading));
   const at=(x,y,z=0)=>foot.clone().addScaledVector(side,x).addScaledVector(up,y).addScaledVector(fore,z);
   const sh=Math.PI/4+p.heading;
   const cement=winter?0x92908a:0x9b978c,iron=0x575955,porcelain=0xafb9aa;
   tube(at(0,-.52),at(0,h+.075),.201,.119,4,cement,sh);
   // Hinged steel crossarm, gussets, ceramic bells and a dark ground sleeve.
   tube(at(0,-.15),at(0,.37),.215,.201,4,0x77776f,sh);
   tube(at(-.96,h-.277),at(.96,h-.277),.066,.066,4,iron,Math.PI/4);
   for(const d of [-1,1])tube(at(0,h-.80),at(.69*d,h-.282),.028,.028,4,iron);
   for(const phase of [-1,0,1]){
     const x=phase*.79,y=anchorY(p,phase);
     tube(at(x,y-.303),at(x,y-.015),.027,.023,5,iron);
     for(const z of [-.145,-.079]){
       tube(at(x,y+z-.027),at(x,y+z+.025),.092,.052,6,porcelain);
     }
     tube(at(x,y-.060),at(x,y+.008),.052,.038,6,0x86978e);
   }
   if(winter)tube(at(-.91,h-.215),at(.91,h-.215),.025,.025,4,0xcacfc8,Math.PI/4);
   if(p.terminal){
     // The section terminates at a braced supply pole, not free in the air.
     tube(at(0,.10,p.terminal*1.72),at(0,h*.79),.095,.071,5,cement);
     tube(at(-.15,.03),at(-.15,h-.44),.029,.026,5,0x505751);
     tube(at(-.16,1.42),at(-.16,1.82),.158,.158,4,0x78817b,sh);
   }
 }
 function finish(){
   if(!idx.length)return null;
   const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
   geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));geo.setIndex(idx);geo.computeVertexNormals();geo.computeBoundingSphere();return geo;
 }
 return {pole,cable,finish};
}
function excludeTrees(group,treeForms,boxes){
 if(!boxes.length)return 0;
 const local=new T.Box3(),tree=new T.Box3(),m=new T.Matrix4(),color=new T.Color();
 let cut=0;
 for(const mesh of group.children){
   if(!mesh.isInstancedMesh||!treeForms.includes(mesh.geometry))continue;
   if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
   local.copy(mesh.geometry.boundingBox);let keep=0;
   for(let i=0;i<mesh.count;i++){
     mesh.getMatrixAt(i,m);tree.copy(local).applyMatrix4(m);
     if(boxes.some(box=>box.intersectsBox(tree))){cut++;continue;}
     if(keep!==i){mesh.setMatrixAt(keep,m);if(mesh.instanceColor){mesh.getColorAt(i,color);mesh.setColorAt(keep,color);}}
     keep++;
   }
   if(keep!==mesh.count){mesh.count=keep;mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;mesh.computeBoundingSphere();}
 }
 return cut;
}
export function addRuralUtilityLines({group,index,season,road,terrain,point,trees=[]}){
 const plan=planUtilityTile(index,season,road);
 if(!plan.sections.length)return null;
 const geometry=builder(),grounds=new Map(),foot=p=>{
   if(!grounds.has(p))grounds.set(p,base(p,road,terrain,point));return grounds.get(p);
 };
 for(const p of plan.poles)geometry.pole(p,foot(p),season==='winter');
 for(const sp of plan.spans)for(const ph of [-1,0,1])geometry.cable(sp,ph,anchor(sp.a,foot(sp.a),ph),anchor(sp.b,foot(sp.b),ph));
 // Retain small grass/shrubs and all houses. Only actually overlapping tree
 // volumes are cut. Include neighbouring stations to protect a seam-crossing crown.
 const boxes=[];
 for(const sec of plan.sections)sec.poles.forEach((p,k,all)=>{
   if(p.s>plan.start-TREE_REACH&&p.s<plan.end+TREE_REACH){
     boxes.push(new T.Box3().setFromPoints([foot(p),anchor(p,foot(p),0)]).expandByScalar(.42));
   }
   if(k===0)return;
   const a=all[k-1],b=p;if(a.s>plan.end+TREE_REACH||b.s<plan.start-TREE_REACH)return;
   const sp={a,b},left=[-1,0,1].map(ph=>anchor(a,foot(a),ph)),right=[-1,0,1].map(ph=>anchor(b,foot(b),ph));
   for(let j=0;j<STEPS;j++){
     const box=new T.Box3();
     for(const ph of [-1,0,1])for(const t of [j/STEPS,(j+1)/STEPS]){
       box.expandByPoint(utilityWirePoint(left[ph+1],right[ph+1],t,sag(sp,ph)));
     }
     boxes.push(box.expandByScalar(.18));
   }
 });
 const cut=excludeTrees(group,trees,boxes),geo=geometry.finish();if(!geo)return null;
 const mesh=new T.Mesh(geo,material);mesh.name='scenery:rural-utility-lines';
 mesh.receiveShadow=true;mesh.userData.utility={poles:plan.poles.length,spans:plan.spans.length,treesCut:cut};
 group.add(mesh);return mesh;
}
