import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {DEFAULT_WHEEL_STYLE,WHEEL_STYLES} from './garage.js';

const TAU=Math.PI*2;
const boxGeo=new T.BoxGeometry(1,1,1);
const capGeo=new T.CylinderGeometry(1,1,1,24);
const materials={
 tint:new T.MeshStandardMaterial({color:0x233541,metalness:.42,roughness:.24}),
 chrome:new T.MeshStandardMaterial({color:0x9ca9ad,metalness:.78,roughness:.27}),
 trim:new T.MeshStandardMaterial({color:0x212930,metalness:.22,roughness:.63}),
 brake:new T.MeshStandardMaterial({color:0x724344,metalness:.52,roughness:.42}),
 rubber:new T.MeshStandardMaterial({color:0x171c22,roughness:.90}),
 rim:new T.MeshStandardMaterial({color:0x81949e,metalness:.77,roughness:.31}),
 plate:new T.MeshStandardMaterial({color:0xd9d4c7,metalness:.12,roughness:.52}),
};
const config={
 priora:{
   l:4.34,w:1.68,r:.294,axle:1.246,stance:.744,rim:.167,spokes:6,
   profile:[[ -.50,.87,.55,.497],[-.44,.95,.20,.662],[-.33,.99,.16,.753],[-.17,1,.16,.815],[.13,1,.17,.86],[.31,.99,.21,.854],[.45,.92,.27,.790],[.50,.85,.39,.721]],
   greenhouse:[[-.245,.73,.789],[-.101,.675,1.353],[.076,.65,1.396],[.224,.59,1.285],[.342,.72,.825]],
   nose:'swept',rear:'point',grill:'slot',
 },
 f90:{
   l:4.97,w:1.90,r:.354,axle:1.482,stance:.870,rim:.249,spokes:10,
   profile:[[-.50,.91,.36,.606],[-.459,.98,.17,.708],[-.385,1,.15,.817],[-.21,1,.17,.887],[.11,.98,.17,.918],[.31,1,.16,.907],[.45,.99,.20,.880],[.50,.90,.38,.790]],
   greenhouse:[[-.238,.79,.86],[-.095,.69,1.382],[.07,.69,1.403],[.191,.61,1.318],[.315,.73,.89]],
   nose:'blade',rear:'wide',grill:'twin',
 },
 jzx100:{
   l:4.71,w:1.76,r:.322,axle:1.365,stance:.789,rim:.206,spokes:5,
   profile:[[-.50,.91,.35,.684],[-.457,.97,.18,.742],[-.337,1,.17,.796],[-.21,1,.18,.864],[.16,1,.17,.883],[.306,.99,.18,.873],[.457,.97,.21,.835],[.50,.91,.34,.752]],
   greenhouse:[[-.241,.75,.832],[-.109,.68,1.331],[.091,.63,1.354],[.207,.55,1.279],[.318,.73,.869]],
   nose:'square',rear:'bar',grill:'bar',
 },
 w212:{
   l:4.88,w:1.875,r:.341,axle:1.425,stance:.854,rim:.228,spokes:7,
   profile:[[-.50,.90,.35,.723],[-.454,.99,.17,.791],[-.38,1,.15,.833],[-.21,.99,.18,.900],[.13,1,.17,.946],[.31,1,.17,.933],[.46,.98,.24,.894],[.50,.92,.385,.817]],
   greenhouse:[[-.248,.80,.879],[-.118,.71,1.420],[.085,.69,1.429],[.184,.63,1.342],[.317,.76,.922]],
   nose:'hook',rear:'sweep',grill:'cross',
 },
};
function m(color,metalness=0,roughness=.70,glow=0x000000) {
 return new T.MeshStandardMaterial({color,roughness,metalness,emissive:glow,emissiveIntensity:0});
}
function mesh(g,mat,x=0,y=0,z=0){
 const o=new T.Mesh(g,mat);o.position.set(x,y,z);return o;
}
function block(w,h,l,x,y,z,mat) {
 const o=mesh(boxGeo,mat,x,y,z);o.scale.set(w,h,l);return o;
}
function shell(pos,idx,mat){
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 g.setIndex(idx);g.computeVertexNormals();
 const a=mesh(g,mat);a.castShadow=true;a.receiveShadow=true;return a;
}
function loft(c,mat){
 const pos=[],idx=[],n=12,w=c.w*.5;
 for(const [z,wi,low,top] of c.profile){
   const x=w*wi, pan=top-low;
   for(const [ux,h] of [[-.83,0],[-.96,.14],[-1,.30],[-.998,.69],[-.94,.92],[-.79,1],[.79,1],[.94,.92],[.998,.69],[1,.30],[.96,.14],[.83,0]])
     pos.push(x*ux,low+h*pan,z*c.l);
 }
 for(let r=1;r<c.profile.length;r++)for(let j=0;j<n;j++){
   const k=(r-1)*n+j,a=(r-1)*n+(j+1)%n;idx.push(k,a+n,a,k,k+n,a+n);
 }
 for(let j=1;j<n-1;j++){
   const e=(c.profile.length-1)*n;idx.push(0,j,j+1,e,e+j+1,e+j);
 }
 return shell(pos,idx,mat);
}
function glazing(c,paint){
 const baseX=c.w*.5, pos=[],idx=[];
 for(const [z,s,y] of c.greenhouse){
   const x=baseX*s;
   pos.push(-x*.70,y,z*c.l,-x,y-.075,z*c.l,x,y-.075,z*c.l,x*.70,y,z*c.l);
 }
 for(let r=1;r<c.greenhouse.length;r++)for(let j=0;j<4;j++){
   const k=(r-1)*4+j,a=(r-1)*4+(j+1)%4;idx.push(k,a+4,a,k,k+4,a+4);
 }
 const g=new T.Group();
 const cabin=materials.tint.clone();cabin.side=T.DoubleSide;
 g.add(shell(pos,idx,cabin));
 const topA=c.greenhouse[1],topB=c.greenhouse[3],topMid=c.greenhouse[2];
 const roof=new T.Group();
 const roofPos=[],roofIdx=[];
 [topA,topMid,topB].forEach(([z,s,y],j)=>{
   const w=s*baseX;
   roofPos.push(-w*.98,y-.013,z*c.l,-w*.58,y+.03,z*c.l,w*.58,y+.03,z*c.l,w*.98,y-.013,z*c.l);
   if(j)for(let k=0;k<3;k++){const a=(j-1)*4+k;roofIdx.push(a,a+1,a+5,a,a+5,a+4);}
 });
 const roofMesh=shell(roofPos,roofIdx,paint);roof.add(roofMesh);g.add(roof);
 for(const side of [-1,1]){
   const b=topMid;
   const BZ=topMid[0]-.032;
   const bz=BZ*c.l;const baseLineY=c.profile[4][3]-.006;
   const pillar=block(.051,b[2]-baseLineY-.027,.066,b[1]*baseX*side+.040*side,(b[2]+baseLineY)*.50-.029,bz,materials.trim);
   pillar.rotation.z=-side*.22;g.add(pillar);
   const coat=block(.057,.053,.245,baseX*side*.993,baseLineY-.07,topA[0]*c.l-.10,paint);
   coat.scale.z*=1.03;coat.rotation.y=side*.19;g.add(coat);
   const mirror=block(.175,.09,.16,baseX*side*1.093,baseLineY+.045,topA[0]*c.l-.09,paint);
   mirror.rotation.y=-side*.14;g.add(mirror);
   const mirrorFace=block(.124,.064,.013,baseX*side*1.130,baseLineY+.044,topA[0]*c.l-.009,materials.chrome);
   mirrorFace.rotation.y=-side*.14;g.add(mirrorFace);
   for(const z of [-.045,.148]){
     const handle=block(.024,.024,.135,baseX*side*.997,baseLineY-.104,z*c.l,materials.chrome);
     const seam=block(.018,.28,.009,baseX*side*.999,baseLineY-.273,(z+.017)*c.l,materials.trim);g.add(handle,seam);
   }
   const rocker=block(.042,.07,c.l*.60,baseX*side*.94,.209,.035,materials.trim);g.add(rocker);
 }
 return g;
}

function panel(c,shape,direction,mat,side=1,gap=.017){
 const width=c.w*.5, sections=direction<0?c.profile:c.profile.slice().reverse();
 const nearZ=(x,y)=>{
   let prev=null;
   for(const [z,w,bottom,top] of sections){
     const u=x/w, h=u<.79?1:u<.94?1-(u-.79)*.08/.15:u<1?.92-(u-.94)*.23/.06:.69;
     const clearance=Math.min((w-x)*2.1,bottom+(top-bottom)*h-y);
     if(clearance>=0){
       if(!prev)return z*c.l;
       const t=-prev.clearance/(clearance-prev.clearance);
       return (prev.z+(z-prev.z)*Math.max(0,Math.min(1,t)))*c.l;
     }
     prev={z,clearance};
   }
   return sections[Math.min(2,sections.length-1)][0]*c.l;
 };
 const pos=[],idx=[], n=shape.length;
 const project=([vx,y])=>{const x=vx*.976;return [side*x*width,y,nearZ(x,y)+direction*gap];};
 const [cx,cy]=shape.reduce((a,[x,y])=>[a[0]+x/n,a[1]+y/n],[0,0]);
 pos.push(...project([cx,cy]));
 for(let i=0;i<n;i++){
   pos.push(...project(shape[i]), ...project([(shape[i][0]+shape[(i+1)%n][0])*.5,(shape[i][1]+shape[(i+1)%n][1])*.5]));
 }
 for(let i=0;i<n*2;i++)idx.push(0,i+1,(i+1)%(n*2)+1);
 if(mat.side!==T.DoubleSide)mat.side=T.DoubleSide;
 return shell(pos,idx,mat);
}
const optics={
 swept:[[.39,.632],[.94,.749],[.98,.668],[.84,.591],[.454,.596]],
 blade:[[.48,.746],[.99,.790],[.96,.683],[.64,.681],[.53,.702]],
 square:[[.42,.746],[.98,.750],[.97,.645],[.49,.648]],
 hook:[[.39,.742],[.916,.814],[.984,.752],[.93,.672],[.678,.679],[.535,.703]],
};
const rears={
 point:[[.45,.749],[.97,.806],[.99,.727],[.75,.654],[.49,.688]],
 wide:[[.37,.803],[.99,.837],[.985,.735],[.55,.724]],
 bar:[[.31,.791],[.96,.816],[.98,.727],[.33,.712]],
 sweep:[[.46,.800],[.94,.852],[.99,.759],[.81,.673],[.54,.689]],
};
function frontAndRear(c,paint){
 const a=new T.Group(),front=m(0xe4e9e9,.22,.33,0xffefd7),rear=m(0xc34147,.23,.31,0xb71419);
 const frontLedger=m(0xe5edec,.19,.25,0xfff0cc),glow=[front,frontLedger];
 const z=-c.l*.5-.007,w=c.w*.5;
 // Optics start in the front plane and wrap gently back to the fenders.
 for(const side of [-1,1]){
   a.add(panel(c,optics[c.nose],-1,front,side,.021));
   a.add(panel(c,optics[c.nose].map(([x,y])=>[.58+(x-.58)*.76,.705+(y-.705)*.38]),-1,frontLedger,side,.026));
   a.add(panel(c,rears[c.rear],1,rear,side,.023));
   const reverse=block(w*.195,.032,.016,w*side*.61,.736,c.l*.5+.024,materials.chrome);
   a.add(reverse);
   const inlet=block(w*.47,.11,.022,w*side*.57,.433,z-.008,materials.trim);
   inlet.rotation.z=-side*.032;
   a.add(inlet);
   for(let j=0;j<4;j++)a.add(block(w*.37,.009,.027,w*side*.57,.399+j*.025,z-.029,materials.chrome));
 }
 const centerGrillW=c.grill==='twin'?.67:c.grill==='cross'?.62:c.grill==='bar'?.59:.54;
 const grilleY=c.grill==='slot'?.61:.671;
 a.add(block(w*centerGrillW,.104,.026,0,grilleY,z-.028,materials.trim));
 for(let d=-3;d<=3;d++){
   if(c.grill==='twin')a.add(block(.015,.083,.012,d*.069,grilleY,z-.049,materials.chrome));
   else if(d>-3&&d<3)a.add(block(w*centerGrillW*.92,.012,.014,0,grilleY+d*.020,z-.05,materials.chrome));
 }
 if(c.grill==='twin')a.add(block(.026,.12,.021,0,grilleY,z-.043,paint));
 a.add(block(.33,.096,.018,0,.52,z-.031,materials.plate),block(.34,.094,.018,0,.62,c.l*.50+.022,materials.plate));
 a.add(block(w*1.80,.057,.055,0,.327,z+.032,paint),block(w*1.80,.058,.068,0,.382,c.l*.5-.031,materials.trim));
 return {mesh:a,glow,tail:rear};
}
function wheels(c){
 const g=new T.Group(),out=[];
 const tread=new T.CylinderGeometry(c.r,c.r,.211,29);
 for(const side of [-1,1])for(const z of [-c.axle,c.axle]){
   const hub=new T.Group(),tire=new T.Group();hub.position.set(side*c.stance,c.r,z);tire.rotation.z=Math.PI*.5;
   const tyre=mesh(tread,materials.rubber);tyre.castShadow=true;tire.add(tyre);
   const faceOffset=-side*.117;
   let a=mesh(capGeo,materials.rim,0,faceOffset,0);a.scale.set(c.rim,.036,c.rim);tire.add(a);
   a=mesh(capGeo,materials.trim,0,faceOffset-side*.025,0);a.scale.set(c.rim*.825,.008,c.rim*.825);tire.add(a);
   a=mesh(capGeo,materials.chrome,0,faceOffset-side*.053,0);a.scale.set(c.rim*.265,.021,c.rim*.265);tire.add(a);
   const caliper=block(c.rim*.28,.029,c.rim*.51,c.rim*.58,faceOffset-side*.025,0,materials.brake);tire.add(caliper);
   for(let i=0;i<c.spokes;i++){
     const rad=i*TAU/c.spokes, q=c.rim*.567;
     const spoke=block(c.rim*(c.spokes<=6?.26:.17),.014,c.rim*.70,Math.sin(rad)*q,faceOffset-side*.058,Math.cos(rad)*q,materials.rim);
     spoke.rotation.y=rad;tire.add(spoke);
   }
   hub.add(tire);g.add(hub);out.push({hub,tire,front:z<0,angle:0,rimRadius:c.rim,faceOffset});
 }
 return {mesh:g,wheels:out};
}
const meshAlloy=new T.MeshStandardMaterial({color:0xb99757,metalness:.70,roughness:.33});
const splitAlloy=new T.MeshStandardMaterial({color:0x6a818e,metalness:.80,roughness:.31});
const aftermarket=new Map(),wheelState=new WeakMap();
function rimGeometry(style){
 if(aftermarket.has(style))return aftermarket.get(style);
 const parts=[];
 const strut=(a,ar,b,br,width,height)=>{
   const x0=Math.sin(a)*ar,z0=Math.cos(a)*ar,x1=Math.sin(b)*br,z1=Math.cos(b)*br;
   parts.push(new T.BoxGeometry(width,height,Math.hypot(x1-x0,z1-z0)+.013)
    .rotateY(Math.atan2(x1-x0,z1-z0)).translate((x0+x1)*.5,.072,(z0+z1)*.5));
 };
 if(style==='mesh'){
   for(let j=0;j<12;j++){
     const a=j*TAU/12;
     strut(a,.22,a-.34,.90,.072,.062);
     strut(a,.22,a+.34,.90,.072,.062);
   }
 }else{
   for(let j=0;j<5;j++){
     const a=j*TAU/5;
     strut(a,.22,a,.56,.134,.072);
     strut(a,.51,a-.17,.91,.086,.061);
     strut(a,.51,a+.17,.91,.086,.061);
   }
 }
 const spokes=mergeGeometries(parts);
 for(const p of parts)p.dispose();
 const lip=new T.TorusGeometry(.906,style==='mesh'?.068:.052,6,36).rotateX(Math.PI*.5).translate(0,.086,0);
 const disc=new T.CylinderGeometry(.814,.814,.070,24).translate(0,-.076,0);
 const cap=new T.CylinderGeometry(style==='mesh'?.246:.275,style==='mesh'?.246:.275,.075,20).translate(0,.084,0);
 const result={spokes,lip,disc,cap};
 aftermarket.set(style,result);
 return result;
}

/** Refit only the visible rim; keep factory objects and tire/spin intact. */
export function setWheelStyle(wheel,choice=DEFAULT_WHEEL_STYLE){
 const style=typeof choice==='string'&&Object.hasOwn(WHEEL_STYLES,choice)?choice:DEFAULT_WHEEL_STYLE;
 let state=wheelState.get(wheel);
 if(!state){
   state={style:DEFAULT_WHEEL_STYLE,factory:wheel.tire.children.slice(1),variants:new Map()};
   wheelState.set(wheel,state);
 }
 if(state.style===style)return style;
 if(state.style===DEFAULT_WHEEL_STYLE)wheel.tire.remove(...state.factory);
 else wheel.tire.remove(state.variants.get(state.style));
 if(style===DEFAULT_WHEEL_STYLE){
   wheel.tire.add(...state.factory);
 }else{
   if(!state.variants.has(style)){
     const rim=rimGeometry(style),unit=wheel.rimRadius??.235;
     const face=wheel.faceOffset??(-Math.sign(wheel.hub.position.x)||1)*.124;
     const group=new T.Group();
     group.name='rim-'+style;
     group.position.y=face;
     group.scale.set(unit,Math.sign(face)*unit,unit);
     group.add(mesh(rim.disc,materials.trim),mesh(rim.lip,materials.chrome),
       mesh(rim.spokes,style==='mesh'?meshAlloy:splitAlloy),
       mesh(rim.cap,style==='mesh'?meshAlloy:materials.chrome));
     state.variants.set(style,group);
   }
   wheel.tire.add(state.variants.get(style));
 }
 state.style=style;
 return style;
}
export function makeGarageModel(id) {
 const c=config[id];
 if(!c)throw new RangeError('Unknown vehicle geometry');
 const car=new T.Group(), paint=m(0xa6a6a6,.51,.28),roll=wheels(c),ends=frontAndRear(c,paint);
 car.add(loft(c,paint),glazing(c,paint),ends.mesh,roll.mesh);
 return {car,wheels:roll.wheels,paint,lamps:ends.glow,tail:ends.tail,lightX:c.w*.36,lightY:.72,lightZ:-c.l*.5};
}
