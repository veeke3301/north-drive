import {BufferGeometry,Float32BufferAttribute,Group,Mesh,MeshStandardMaterial,
 CylinderGeometry,PlaneGeometry,CanvasTexture,SRGBColorSpace,LinearMipmapLinearFilter} from 'three';
// Original E34 center fascia. +Z points into cabin and the whole face is
// turned towards the left-hand seat; all distances below are local metres.
const tau=2*Math.PI;
function mesh(p,ix,mat){
 const g=new BufferGeometry();g.setAttribute('position',new Float32BufferAttribute(p.flat(),3));
 g.setIndex(ix);g.computeVertexNormals();return new Mesh(g,mat);
}
function rect(w,h,r,z,x=0,y=0){
 r=Math.min(r,w*.45,h*.45);const pts=[];
 for(const [sx,sy,start] of [[1,1,0],[-1,1,Math.PI/2],[-1,-1,Math.PI],[1,-1,Math.PI*1.5]]){
   for(let j=0;j<=2;j++){const a=start+j*Math.PI/4;pts.push([x+sx*(w/2-r)+r*Math.cos(a),y+sy*(h/2-r)+r*Math.sin(a),z]);}
 }
 return pts;
}
function loft(rings,mat,close=false){
 const n=rings[0].length,ix=[];
 for(let i=1;i<rings.length;i++)for(let j=0;j<n;j++){
   const k=(j+1)%n,a=(i-1)*n,b=i*n;ix.push(a+j,a+k,b+j,a+k,b+k,b+j);
 }
 if(close){const f=(rings.length-1)*n;for(let j=1;j<n-1;j++)ix.push(f,f+j,f+j+1);}
 return mesh(rings.flat(),ix,mat);
}
function molded(w,h,d,x,y,z,r,mat){
 return loft([rect(w,h,r,z-d,x,y),rect(w,h,r,z-.0015,x,y),rect(w-.002,h-.002,r*.90,z,x,y)],mat,true);
}
function recess(w,h,r,wall,x,y,z,depth,mat){
 return loft([rect(w,h,r,z-.009,x,y),rect(w,h,r,z-.001,x,y),rect(w-.003,h-.003,r,z,x,y),
   rect(w-2*wall,h-2*wall,Math.max(.001,r-wall*.75),z,x,y),
   rect(w-2*wall-.002,h-2*wall-.002,Math.max(.001,r-wall),z-depth,x,y)],mat);
}
function dial(r,depth,x,y,z,mat){
 const g=new Mesh(new CylinderGeometry(r,r*.95,depth,14,1),mat);g.rotation.x=Math.PI/2;g.position.set(x,y,z);return g;
}
let finishes;
function stackFinishes(){
 if(finishes)return finishes;
 const mat=(color,roughness,metalness=0)=>new MeshStandardMaterial({color,roughness,metalness});
 return finishes={plastic:mat(0x42464a,.78),key:mat(0x34383b,.64),slot:mat(0x151a1c,.89),legends:undefined};
}
// One mipmapped strip for tiny printed legends only. Air openings, paddles,
// passenger shelf, the head unit, buttons and HVAC knobs are actual geometry.
function legendMaterial(m){
 if(m.legends)return m.legends;
 const cv=document.createElement('canvas');cv.width=256;cv.height=64;
 const c=cv.getContext('2d',{alpha:true});c.clearRect(0,0,256,64);c.textBaseline='middle';
 c.fillStyle='#ccc6ae';c.font='bold 11px sans-serif';c.fillText('FM   AM',2,14);
 c.fillStyle='#b8b2a1';c.font='9px sans-serif';for(let i=0;i<6;i++)c.fillText(String(i+1),52+i*33,42);
 const tex=new CanvasTexture(cv);tex.colorSpace=SRGBColorSpace;tex.generateMipmaps=true;tex.minFilter=LinearMipmapLinearFilter;
 return m.legends=new MeshStandardMaterial({map:tex,color:0xdfdbcb,transparent:true,depthWrite:false,roughness:.88});
}
function airOutlet(m,block){
 const g=new Group();g.name='e34-vent-plenum';
 g.add(recess(.328,.080,.012,.006,0,-.023,.024,.016,m.plastic),
   molded(.318,.071,.008,0,-.023,.006,.010,m.slot));
 for(const side of [-1,1]){
   const x=side*.076;
   for(let j=0;j<5;j++){
     const y=-.046+j*.011;
     // Inset shallow blades: leading edge and upper slope reflect differently.
     g.add(molded(.124,.0045,.014,x,y,.016,.002,m.key));
   }
   const rocker=new Group();rocker.position.set(side*.146,-.023,.013);
   rocker.add(molded(.012,.050,.009,0,0,0,.005,m.key));
   for(let k=-2;k<=2;k++)rocker.add(block(.008,.002,.003,0,k*.007,.0018,m.plastic));
   g.add(rocker);
 }
 g.add(molded(.014,.054,.010,0,-.023,.019,.005,m.plastic));
 for(let j=-2;j<=2;j++)g.add(block(.011,.002,.003,0,-.023+j*.007,.0197,m.key));
 return g;
}
function radio(m,block){
 const g=new Group();g.name='e34-period-radio';const x=-.057,y=-.108;
 g.add(recess(.204,.064,.004,.003,x,y,.018,.007,m.key),molded(.199,.059,.009,x,y,.012,.003,m.slot));
 // DIN-size cassette door, two push controls and six raised station keys.
 g.add(molded(.102,.016,.005,x-.017,y+.014,.017,.002,m.key),block(.089,.002,.003,x-.018,y+.013,.0187,m.slot),
   molded(.033,.014,.003,x+.054,y+.014,.016,.003,m.plastic));
 for(let j=0;j<6;j++)g.add(molded(.018,.009,.006,x-.047+j*.023,y-.010,.019,.002,m.key));
 for(const [xx,r] of [[x-.079,.011],[x+.084,.0075]])g.add(dial(r,.012,xx,y-.008,.017,m.plastic));
 const labels=new Mesh(new PlaneGeometry(.153,.043),legendMaterial(m));labels.position.set(x+.005,y-.002,.02065);g.add(labels);
 // Adjacent onboard-computer keypad; dark, decorative unpowered LCD.
 const obx=.104;
 g.add(recess(.102,.064,.004,.003,obx,y,.018,.007,m.key),molded(.095,.059,.007,obx,y,.012,.002,m.slot),
   molded(.078,.013,.004,obx,y+.016,.016,.002,m.key));
 for(let row=0;row<2;row++)for(let j=0;j<5;j++)
   g.add(molded(.013,.009,.005,obx-.033+j*.0165,y-.001-row*.014,.018,.002,m.plastic));
 return g;
}
function climate(m,block){
 const g=new Group();g.name='e34-hvac-face';const y=-.190;
 g.add(recess(.317,.076,.007,.004,0,y,.018,.009,m.plastic),molded(.309,.066,.007,0,y,.010,.003,m.slot));
 // Two temperature wheels and a central blower with remnant scale marks.
 for(const x of [-.100,0,.100]){
   const r=x===0?.0168:.0185;
   g.add(dial(r+.003,.005,x,y-.004,.013,m.plastic),dial(r,.011,x,y-.004,.020,m.key));
   const marker=block(.0027,.010,.0018,x-.004,y+.003,.026,m.plastic);
   marker.rotation.z=-.42;g.add(marker);
   for(let j=0;j<5;j++){const a=.25+j*.66;
     const tick=block(.002,.0038,.0018,x+Math.cos(a)*(r+.006),y-.004+Math.sin(a)*(r+.006),.014,m.key);
     tick.rotation.z=a-Math.PI/2;g.add(tick);
   }
 }
 return g;
}
export function makeE34Fascia(cfg,mats,{block}){
 const g=new Group(),m=stackFinishes();g.name='e34-center-stack';
 g.position.set(cfg.driverX*.10,cfg.dashY,cfg.dashZ+.214);g.rotation.y=-.17;g.rotation.x=-.096;
 // One wrap from the original upper dash to the front lip, softly narrowing
 // into the center tunnel. The apertures are cut into separate forward faces.
 g.add(loft([rect(.341,.280,.018,-.146,0,-.076),rect(.348,.272,.017,-.052,0,-.090),
   rect(.342,.273,.014,-.002,0,-.100),rect(.337,.268,.012,.005,0,-.101)],mats.leather,true));
 g.add(airOutlet(m,block),radio(m,block),climate(m,block));
 return g;
}
