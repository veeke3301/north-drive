import {PRIORA_CLOCKS,makePrioraCluster,makePrioraDash,makePrioraCenterStack,paintPrioraClocks} from './priora-cockpit.js';
import {E34_CLOCKS,makeE34Binnacle,makeE34Dash,makeE34CenterStack,paintE34Clocks} from './e34-cockpit.js';
import {vehiclePaint} from './reflections.js';
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {getVehicle} from './vehicles.js';
import {makeDriverHands} from './driver-hands.js';

const PI=Math.PI, clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const freeze=(a)=>Object.freeze(a);
export const CABINS=freeze({
 e34:freeze({side:'left',driverX:-.363,eyeY:1.324,eyeZ:.302,view:63,dashY:.931,dashZ:-.815,width:.850,deck:1.428,roofY:1.525,hoodLow:.782,hoodBack:.972,hoodFront:-2.25,hoodWidth:.835,
  palette:[0x283039,0x35404a,0x504840,0x8d8982,0xd18f58],cluster:'amber-twin',wheel:'four',trim:'dark',console:'classic',dashAngle:-.12}),
 priora:freeze({side:'left',driverX:-.343,eyeY:1.342,eyeZ:.291,view:64,dashY:.923,dashZ:-.755,width:.809,deck:1.408,roofY:1.531,hoodLow:.682,hoodBack:.903,hoodFront:-2.09,hoodWidth:.770,
  palette:[0x353c3b,0x535a58,0x687372,0x939d98,0x8bbea0],cluster:'green-round',wheel:'wide-three',trim:'molded',console:'vertical',dashAngle:-.04}),
 f90:freeze({side:'left',driverX:-.379,eyeY:1.346,eyeZ:.346,view:65,dashY:.935,dashZ:-.848,width:.902,deck:1.445,roofY:1.504,hoodLow:.790,hoodBack:.959,hoodFront:-2.43,hoodWidth:.874,
  palette:[0x202730,0x36434a,0x53646e,0x9caab1,0x70b0d1],cluster:'digital-widescreen',wheel:'cut-three',trim:'metal',console:'screen',dashAngle:-.16}),
 jzx100:freeze({side:'right',driverX:.350,eyeY:1.315,eyeZ:.313,view:64,dashY:.923,dashZ:-.772,width:.834,deck:1.376,roofY:1.517,hoodLow:.724,hoodBack:.918,hoodFront:-2.30,hoodWidth:.822,
  palette:[0x292b31,0x41444a,0x343338,0x696b71,0xe8c384],cluster:'tourer-analog',wheel:'tourer-four',trim:'smoked',console:'cassette',dashAngle:.07}),
 w212:freeze({side:'left',driverX:-.365,eyeY:1.351,eyeZ:.313,view:63,dashY:.964,dashZ:-.864,width:.891,deck:1.452,roofY:1.564,hoodLow:.761,hoodBack:.964,hoodFront:-2.39,hoodWidth:.851,
  palette:[0x272b30,0x3e454d,0x545e69,0xb0b8b9,0xc97961],cluster:'silver-triple',wheel:'silver-three',trim:'silver',console:'inset',dashAngle:-.04}),
});
export function cabinSpec(id){return Object.hasOwn(CABINS,id)?CABINS[id]:CABINS.e34;}
const bGeo=new T.BoxGeometry(1,1,1);
const capGeo=new T.CylinderGeometry(1,1,1,18);
const rotAxis=new T.Vector3(0,1,0);
const shells=new Map();

function material(color,roughness=.91,metalness=.02,extras={}){
 return new T.MeshStandardMaterial({color,roughness,metalness,...extras});
}
function block(w,h,d,x,y,z,mat){
 const a=new T.Mesh(bGeo,mat);a.scale.set(w,h,d);a.position.set(x,y,z);return a;
}
function rod(a,b,s,t,mat){
 const p=new T.Vector3(...a),d=new T.Vector3(...b).sub(p),mesh=new T.Mesh(bGeo,mat);
 mesh.quaternion.setFromUnitVectors(rotAxis,d.clone().normalize());mesh.position.copy(p.addScaledVector(d,.5));mesh.scale.set(s,d.length(),t);return mesh;
}
function tube(axes,geo,mat){
 const a=new T.Mesh(geo,mat);a.scale.set(...axes.scale);a.position.set(...axes.pos);a.rotation.x=axes.xRot||0;return a;
}
function flat(vertices,idx,mat){
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(vertices.flat(),3));
 g.setIndex(idx);g.computeVertexNormals();return new T.Mesh(g,mat);
}
function face(mat,width,height,x,y,z,rx=0){
 const p=new T.Mesh(new T.PlaneGeometry(width,height),mat);p.position.set(x,y,z);p.rotation.x=rx;return p;
}
function tone(hex,k){
 const c=new T.Color(hex).multiplyScalar(k);return '#'+c.getHexString();
}
function bake(group){
 group.updateMatrixWorld(true);
 const buckets=new Map();
 group.traverse(mesh=>{
   if(!mesh.isMesh)return;
   const source=mesh.geometry;
   const copy=source.index?source.toNonIndexed():source.clone();
   copy.applyMatrix4(mesh.matrixWorld);
   if(!mesh.material.map)copy.deleteAttribute('uv');
   const list=buckets.get(mesh.material)||[];
   list.push(copy);buckets.set(mesh.material,list);
 });
 const packed=new T.Group();
 for(const [mat,items] of buckets){
   const joined=mergeGeometries(items,false);
   for(const g of items)g.dispose();
   if(joined)packed.add(new T.Mesh(joined,mat));
 }
 return packed;
}
function grain(color,strength){
 const key=color+':'+strength;
 if(shells.has(key))return shells.get(key);
 const cv=document.createElement('canvas');cv.width=cv.height=128;
 const cx=cv.getContext('2d',{alpha:false}),img=cx.createImageData(128,128);
 const [r,g,b]=[(color>>16)&255,(color>>8)&255,color&255];
 let rng=6487;
 for(let y=0;y<128;y++)for(let x=0;x<128;x++){
   const k=(y*128+x)*4;
   rng=(Math.imul(rng,1664525)+1013904223)|0;
   const v=(rng/2147483648)*strength+
     Math.sin(y*.19+Math.sin(x*.13)*2)*strength*.38+
     Math.sin(y*.61+Math.sin(x*.16)*4)*strength*.29;
   img.data[k]=r+v;img.data[k+1]=g+v;img.data[k+2]=b+v;img.data[k+3]=255;
 }
 cx.putImageData(img,0,0);
 const tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;shells.set(key,tex);return tex;
}

const dashStations=[-.99,-.75,-.53,-.28,0,.28,.53,.75,.99];
function dashLeadingEdge(cfg,x){
 const {width:w,dashY:y,dashZ:z,driverX:d}=cfg;
 const hump=.078*Math.exp(-((x*w-d)**2)/.088),shoulder=Math.abs(x)**1.92*.077;
 return [x*w,y+.111+hump-.035*shoulder,z-.35+shoulder];
}

function moldedDash(cfg,mats){
 const {width:w,dashY:y,dashZ:z,driverX:d,console:t}=cfg,group=new T.Group();
 const a=cfg.dashAngle;
 const sideCurve=q=>Math.abs(q)**1.92*.077;
 const top=dashStations,pos=[],idx=[];
 for(const x of top){
   const hump=.078*Math.exp(-((x*w-d)**2)/.088);
   const shoulder=sideCurve(x),stack=t==='vertical'?.072*Math.exp(-(x*x)/.15):0;
   pos.push(dashLeadingEdge(cfg,x),
     [x*w,y+.109+hump+stack,z-.20+a*x],
     [x*w,y+.035+hump*.72+stack*.6,z+.049+shoulder+a*x],
     [x*w,y-.073+hump*.23,z+.091+shoulder+a*x],
     [x*w,y-.250,z+.046+shoulder]);
 }
 for(let i=1;i<top.length;i++)for(let j=1;j<5;j++){
   const p=(i-1)*5+j-1,k=i*5+j-1;
   idx.push(p,k,k+1,p,k+1,p+1);
 }
 mats.leather.side=T.DoubleSide;
 group.add(flat(pos,idx,mats.leather));
 for(const side of [-1,1]){
   const y0=y-.045,z0=z+.095;
   const trimCenter=.46*w*side;
   const strip=block(w*.51,.053,.025,trimCenter,y0,z0+side*.08*a,mats.trim);
   strip.rotation.y=a*.45;group.add(strip);
   const lower=block(w*.53,.115,.049,trimCenter,y0-.091,z0-.006,mats.lower);
   lower.rotation.y=a*.45;group.add(lower);
 }
 return group;
}
function skinGrid(rows,mat){
 const n=rows[0].length,pos=rows.flat(),idx=[];
 for(let i=1;i<rows.length;i++)for(let j=0;j<n-1;j++){
   const a=(i-1)*n+j,k=i*n+j;
   idx.push(a,k,k+1,a,k+1,a+1);
 }
 return flat(pos,idx,mat);
}
function hoodRows(cfg){
 const d=cfg.hoodFront,e=cfg.hoodBack,w=cfg.hoodWidth,y=cfg.hoodLow;
 return [
   dashStations.map(x=>[x*w*.85,y+.024-.069*Math.abs(x)**2,d-.005*(1-Math.abs(x))]),
   dashStations.map(x=>[x*w*.98,y+.081-.047*Math.abs(x)**2,d+.44+.07*Math.abs(x)**2]),
   dashStations.map(x=>[x*w,e-.035-.055*Math.abs(x)**2,-1.288-.012*Math.abs(x)]),
 ];
}
function bonnet(cfg,mats){
 const rows=hoodRows(cfg),edge=dashStations.map(x=>dashLeadingEdge(cfg,x));
 const hood=skinGrid(rows,mats.paint);
 const cowl=skinGrid([rows.at(-1),edge],mats.liner);
 // A closed nose and solid inner wings eliminate shots through the old
 // single hood plane at the corners, without adding opaque window meshes.
 const front=rows[0],parts=[hood,cowl,skinGrid([front,front.map(([x,,z])=>[x*.99,.47,z+.025])],mats.paint)];
 for(const i of [0,dashStations.length-1]){
   const top=[...rows.map(r=>r[i]),edge[i]];
   parts.push(skinGrid([top,top.map(([x,,z])=>[x*.99,.458,z])],mats.liner));
 }
 mats.paint.side=T.DoubleSide;
 const g=new T.Group();g.add(...parts);return g;
}
function doorsAndRoof(cfg,mats,decorated=true){
 const {width:w,dashY:y,dashZ:z,roofY}=cfg,g=new T.Group();
 const liner=[[-w*.78,roofY+.004,-.196], [w*.78,roofY+.004,-.196],
   [-w*.83,roofY+.044,.55], [w*.83,roofY+.044,.55],
   [-w*.70,roofY+.024,1.31], [w*.70,roofY+.024,1.31]];
 const frontDoorZ=-.748,backDoorZ=.659,rearShelfZ=1.27,floorY=.452,beltY=y+.060;
 for(const s of [-1,1]){
   const edge=dashLeadingEdge(cfg,s*.99);
   const a=[s*(w*.95),y+.070,z-.12], b=liner[s>0?1:0];
   g.add(rod(a,b,.055,.076,mats.pillar));
   const fixedInnerX=s*w*.955,doorInnerX=s*(w-.038),doorOuterX=s*(w+.056);
   // Continuous front door jamb, dashboard end cap and door cap. All
   // faces stay below the side-glass belt except for the narrow A pillar.
   const dashEnd=[edge,[a[0],a[1]+.025,a[2]],[doorInnerX,beltY,frontDoorZ]];
   const footwell=dashEnd.map(([x,,z])=>[x,floorY,z]);
   g.add(skinGrid([dashEnd,footwell],mats.liner),
     skinGrid([dashEnd,[[edge[0],edge[1],edge[2]],[a[0]+s*.049,a[1]+.025,a[2]],[doorOuterX,beltY,frontDoorZ]]],mats.liner),
     skinGrid([[[doorInnerX,beltY,frontDoorZ],[doorInnerX,beltY,backDoorZ]],[[doorOuterX,beltY+.025,frontDoorZ],[doorOuterX,beltY+.025,backDoorZ]]],mats.liner),
     skinGrid([[[fixedInnerX,floorY,frontDoorZ],[fixedInnerX,floorY,backDoorZ]],[[doorInnerX,beltY,frontDoorZ],[doorInnerX,beltY,backDoorZ]]],mats.liner),
     skinGrid([[[doorInnerX,beltY,backDoorZ],[doorInnerX*.90,beltY+.016,rearShelfZ]],[[fixedInnerX,floorY,backDoorZ],[fixedInnerX*.90,floorY,rearShelfZ]]],mats.liner));
   if(decorated)g.add(block(.077,.071,backDoorZ-frontDoorZ,s*(w-.027),y+.052,(frontDoorZ+backDoorZ)*.5,mats.leather),
     block(.044,.045,.71,s*(w-.043),y-.035,-.054,mats.trim),
     block(.065,.085,.261,s*(w-.077),y-.154,.108,mats.leather),
     block(.039,.042,.147,s*(w-.099),y-.077,-.200,mats.metal));
   // Roof rail anchors the headliner at the A pillar and retains the
   // opening between belt line and rail for an unobstructed side view.
   g.add(rod(b,liner[s>0?3:2],.053,.066,mats.pillar),
     rod(liner[s>0?3:2],liner[s>0?5:4],.053,.066,mats.pillar));
   if(decorated){
     const seat=block(.38,.541,.127,s*.38,.841,.780,mats.leather);
     seat.rotation.x=-.19;g.add(seat);
   }
 }
 g.add(rod(liner[0],liner[1],.031,.063,mats.pillar),
   flat(liner,[0,1,3,0,3,2,2,3,5,2,5,4],mats.liner),
   skinGrid([[[-w*.94,floorY,rearShelfZ],[w*.94,floorY,rearShelfZ]],[[-w*.94,beltY+.016,rearShelfZ],[w*.94,beltY+.016,rearShelfZ]]],mats.liner),
   skinGrid([[[-w*.94,beltY+.016,rearShelfZ],[w*.94,beltY+.016,rearShelfZ]],[[-w*.89,beltY+.021,rearShelfZ+.173],[w*.89,beltY+.021,rearShelfZ+.173]]],mats.liner));
 for(const side of [-1,1]){
   const trim=block(.239,.016,.215,side*.468,roofY-.018,-.024,mats.pillar);
   trim.rotation.y=side*.09;g.add(trim);
 }
 return g;
}
function vent(w,h,x,y,z,style,mats){
 const g=new T.Group();
 if(style==='round'){
   const disk=tube({pos:[x,y,z],scale:[w*.5,.014,w*.5],xRot:PI/2},capGeo,mats.dark);
   const ring=tube({pos:[x,y,z+.015],scale:[w*.485,w*.485,w*.37],xRot:0},new T.TorusGeometry(1,.080,6,24),mats.metal);g.add(disk,ring);
   for(let i=-1;i<=1;i++)g.add(block(w*(i===0?.73:.61),h*.060,.013,x,y+i*h*.180,z+.021,mats.lower));
 }else{
   g.add(block(w,h,.031,x,y,z,mats.trim),block(w*.91,h*.80,.017,x,y,z+.021,mats.dark));
   for(let j=0;j<4;j++)g.add(block(w*.82,h*.059,.015,x,y+h*(.245-j*.159),z+.033,mats.lower));
   g.add(block(.013,h*.63,.018,x-w*.09,y,z+.034,mats.metal));
 }
 return g;
}
function knob(radius,x,y,z,mat){
 return tube({pos:[x,y,z],scale:[radius,.023,radius],xRot:PI/2},capGeo,mat);
}
function staticScreen(type,accent){
 const cv=document.createElement('canvas');cv.width=256;cv.height=85;
 const cx=cv.getContext('2d');const grad=cx.createLinearGradient(0,0,0,85);
 grad.addColorStop(0,'#1b2b35');grad.addColorStop(1,'#0e181f');cx.fillStyle=grad;cx.fillRect(0,0,256,85);
 cx.fillStyle=accent;cx.font='bold 20px system-ui';cx.fillText(type==='screen'?'NORTH DRIVE':type==='inset'?'АУДИО':'СЕВЕРНЫЙ ЛЕС',16,33);
 cx.fillStyle='#8495a0';cx.font='13px system-ui';cx.fillText(type==='screen'?'СЕВЕРНЫЙ ЛЕС':'NORTH DRIVE',16,63);
 if(type==='screen'){
   cx.strokeStyle='#496371';cx.lineWidth=1.5;cx.beginPath();cx.moveTo(187,84);
   cx.bezierCurveTo(188,53,221,47,197,35);cx.bezierCurveTo(188,29,177,28,185,0);cx.stroke();
   cx.fillStyle=accent;cx.beginPath();cx.arc(213,44,4,0,2*PI);cx.fill();
 }
 const tx=new T.CanvasTexture(cv);tx.colorSpace=T.SRGBColorSpace;return new T.MeshBasicMaterial({map:tx});
}
function consoles(cfg,mats){
 const {console:k,dashY:y,dashZ:z,driverX:d,width:w}=cfg;
 const g=new T.Group(),c=mats.accent;
 const layout={
   classic:[.33,.293,.999,'square'],
   vertical:[.308,.355,.985,'round'],
   screen:[.43,.272,1.04,'square'],
   cassette:[.32,.299,.955,'square'],
   inset:[.39,.347,.993,'square'],
 };
 const [ww,hh,top,ventStyle]=layout[k],shift=k==='classic'?d*.085:k==='cassette'?d*.065:0;
 const back=z+.16;
 const stack=block(ww,hh,.093,shift,y-.134,back,mats.trim);stack.rotation.x=-.16;g.add(stack);
 const dashSide=-(Math.sign(d)||-1);
 g.add(vent(k==='vertical'?.087:.118,k==='vertical'?.087:.061,dashSide*w*.79,y+.012,z+.116,ventStyle,mats),
   vent(k==='vertical'?.080:.113,k==='vertical'?.080:.060,-dashSide*w*.82,y+.030,z+.123,ventStyle,mats));
 if(k==='screen'||k==='inset'){
   const screenW=k==='screen'?.335:.265,tempY=k==='screen'?top+.084:top+.032;
   g.add(block(screenW+.025,.124,.050,shift,tempY,back-.050,mats.dark),
     face(staticScreen(k, c),screenW,.105,shift,tempY,back-.021));
   if(k==='screen'){
     // 2017 dashboard layout: freestanding glass display above twin vents,
     // horizontal satin blade and console-mounted rotary control.
     const faceZ=back-.021;
     g.add(block(screenW+.017,.005,.009,shift,tempY-.057,faceZ+.005,mats.metal),
       block(ww+.018,.012,.021,shift,y-.076,back+.070,mats.metal),
       block(.191,.035,.025,shift,y-.154,back+.071,mats.dark),
       block(.066,.010,.008,shift,y-.151,back+.086,mats.trim));
     for(const side of [-1,1]){
       g.add(knob(.029,side*.138,y-.154,back+.083,mats.metal),
         knob(.023,side*.138,y-.154,back+.093,mats.dark));
       g.add(block(w*.37,.010,.008,side*w*.58,y-.057,z+.126,mats.metal));
     }
     for(let i=0;i<8;i++)g.add(block(.015,.006,.010,(i-3.5)*.021,y-.197,back+.078,mats.dark));
     const controlZ=back+.365;
     g.add(tube({pos:[.104,y-.235,controlZ],scale:[.037,.018,.037]},capGeo,mats.metal),
       tube({pos:[.104,y-.223,controlZ],scale:[.031,.010,.031]},capGeo,mats.dark));
   }
 }
 if(k==='classic')g.add(makeE34CenterStack(cfg,mats,{block,vent,knob}));
 if(k==='cassette'){
   // Japanese-market analog stack: twin dashboard outlets, small climate
   // indicator and a double-DIN radio, not an exposed tablet.
   const warm=new T.MeshBasicMaterial({color:0xb99155}), turquoise=new T.MeshBasicMaterial({color:0x849f92});
   const panelZ=back+.076;
   g.add(block(.269,.114,.021,shift,y-.169,panelZ,mats.dark),
     block(.187,.025,.013,shift,y-.126,panelZ+.014,mats.lower),
     block(.108,.010,.008,shift+.006,y-.126,panelZ+.023,turquoise),
     block(.204,.009,.009,shift,y-.164,panelZ+.018,mats.metal),
     block(.122,.013,.008,shift+.028,y-.184,panelZ+.018,warm),
     knob(.017,shift-.101,y-.189,panelZ+.018,mats.metal),
     knob(.014,shift+.104,y-.189,panelZ+.018,mats.dark));
   for(let i=0;i<7;i++)g.add(block(.015,.006,.008,shift+(i-3)*.024,y-.211,panelZ+.016,mats.lower));
   const passenger=-w*.54;
   g.add(block(.301,.007,.013,passenger,y-.096,back-.032,mats.trim),
     block(.072,.014,.013,passenger,y-.151,back-.025,mats.dark));
   const archX=d+.284;
   g.add(block(.080,.051,.030,archX,y-.088,back,mats.trim));
   for(let i=-1;i<=1;i++)g.add(block(.017,.026,.008,archX+i*.023,y-.089,back+.023,mats.dark));
 }
 if(k==='vertical')g.add(block(ww*.78,.041,.020,shift,y-.087,back+.063,mats.dark),
   face(staticScreen(k,c),ww*.67,.035,shift,y-.087,back+.077));
 if(k!=='classic')for(const s of [-1,1]){
   const vy=k==='vertical'?y+.067:y-.037,vz=k==='vertical'?back+.027:back+.073;
   g.add(vent(ww*.389,k==='vertical'?.087:.054,shift+s*ww*.232,vy,vz,ventStyle,mats));
 }
 if(k!=='classic')for(let j=-1;j<=1;j++){
   g.add(knob(k==='cassette'?.016:.020,shift+j*ww*.248,y-.254,back+.072,mats.metal));
   const small=block(.019,.011,.029,shift+j*ww*.243,y-.213,back+.068,mats.lower);g.add(small);
 }
 g.add(block(ww*.82,.114,.38,shift,y-.342,back+.287,mats.lower),
   block(ww*.65,.044,.23,shift,y-.270,back+.316,mats.trim));
 const light=new T.MeshBasicMaterial({color:cfg.palette[4]});
 if(k==='screen'||k==='inset'){
   for(const s of [-1,1])g.add(block(w*.46,.004,.007,s*w*.42,y-.052,z+.120,light));
 }
 return g;
}
function e34Gauges(cfg,mats){
 const profile=getVehicle('e34'),cv=document.createElement('canvas');
 cv.width=E34_CLOCKS.textureWidth;cv.height=E34_CLOCKS.textureHeight;
 const ctx=cv.getContext('2d',{alpha:false}),tx=new T.CanvasTexture(cv);
 ctx.scale(cv.width/E34_CLOCKS.width,cv.height/E34_CLOCKS.height);
 // Downsample the small instrument face properly at the normal eye point.
 // The logical canvas layout and physical speed/RPM scales stay unchanged.
 tx.colorSpace=T.SRGBColorSpace;tx.generateMipmaps=true;tx.minFilter=T.LinearMipmapLinearFilter;
 const g=makeE34Binnacle(cfg,mats,tx),read={speed:0,rpm:profile.idleRpm,gear:1};
 function update(state){
   const speed=Math.max(0,Number(state.speed)||0),rpm=Math.max(0,Number(state.rpm)||0),gear=state.gear;
   // No event/state data is invented for the decorative, unpowered auxiliary faces.
   Object.assign(read,{speed,rpm,gear});
   paintE34Clocks(ctx,{speed,rpm,gear,redline:profile.redline});
   tx.needsUpdate=true;
 }
 update(read);
 return {g,update,read};
}
function prioraGauges(cfg,mats){
 const profile=getVehicle('priora'),cv=document.createElement('canvas');
 cv.width=PRIORA_CLOCKS.width;cv.height=PRIORA_CLOCKS.height;
 const ctx=cv.getContext('2d',{alpha:false}),tx=new T.CanvasTexture(cv);
 tx.colorSpace=T.SRGBColorSpace;
 const g=makePrioraCluster(cfg,mats,tx),read={speed:0,rpm:profile.idleRpm,gear:1};
 function update(state){
   const speed=Math.max(0,Number(state.speed)||0),rpm=Math.max(0,Number(state.rpm)||0),gear=state.gear;
   Object.assign(read,{speed,rpm,gear});
   paintPrioraClocks(ctx,{speed,rpm,gear,redline:profile.redline});
   tx.needsUpdate=true;
 }
 update(read);
 return {g,update,read};
}
function gauges(id,cfg,mats){
 const profile=getVehicle(id),kind=cfg.cluster,d=cfg.driverX;
 const width=kind==='digital-widescreen'?.557:kind==='green-round'?.474:kind==='tourer-analog'?.515:.498;
 const height=kind==='digital-widescreen'?.159:kind==='tourer-analog'?.150:.192;
 const y=cfg.dashY+.187+(kind==='digital-widescreen'?.044:kind==='tourer-analog'?.023:0),z=cfg.dashZ+.196;
 const cv=document.createElement('canvas');cv.width=560;cv.height=194;
 const ctx=cv.getContext('2d',{alpha:false});
 const tx=new T.CanvasTexture(cv);tx.colorSpace=T.SRGBColorSpace;
 const g=new T.Group();
 const angle=-.045;
 const c=cfg.palette[4];
 const scales=kind==='green-round'?[220,8]:kind==='digital-widescreen'?[320,8]:kind==='silver-triple'?[320,8]:kind==='tourer-analog'?[180,8]:[280,8];
 const bezel=block(width+.044,height+.04,.063,d,y,z-.016,mats.dark);
 bezel.rotation.x=angle;g.add(bezel);
 const hood=block(width+.061,.024,.139,d,y+height*.56,z-.016,mats.leather);
 hood.rotation.x=-.06;g.add(hood);
 const screen=face(new T.MeshBasicMaterial({map:tx}),width,height,d,y,z+.022,angle);
 g.add(screen);
 const read={speed:0,rpm:profile.idleRpm,gear:1};
 function txt(s,x,y,tint,size=16,align='center',bold=false){
   ctx.textAlign=align;ctx.fillStyle=tint;ctx.font=(bold?'bold ':'')+size+'px system-ui, sans-serif';ctx.fillText(String(s),x,y);
 }
 function arc(cx,cy,r,a0,a1,w,col){
   ctx.beginPath();ctx.arc(cx,cy,r,a0,a1);ctx.strokeStyle=col;ctx.lineWidth=w;ctx.stroke();
 }
 function drawDial(cx,cy,r,max,step,v,title,tint,needle,redline=0){
   const start=.75*PI,len=1.5*PI;
   const shade=ctx.createRadialGradient(cx,cy,r*.15,cx,cy,r);
   shade.addColorStop(0,'#1b252b');shade.addColorStop(.83,'#141b20');shade.addColorStop(1,'#0c1015');
   ctx.fillStyle=shade;ctx.beginPath();ctx.arc(cx,cy,r,0,PI*2);ctx.fill();
   const chr=kind==='silver-triple'?'#dce4e5':kind==='green-round'?'#637f76':kind==='amber-twin'?'#606469':'#7b8488';
   arc(cx,cy,r-1,0,2*PI,kind==='silver-triple'?3:1.55,chr);
   if(redline)arc(cx,cy,r-9,start+redline/max*len,start+len,3.8,'#b6554e');
   const count=Math.floor(max/step);
   for(let i=0;i<=count*4;i++){
     const a=start+i/(count*4)*len,major=i%4===0,mid=i%2===0;
     const cos=Math.cos(a),sin=Math.sin(a),lower=r-(major?15:mid?12:9),outer=r-5;
     ctx.lineWidth=major?2:1.1;ctx.strokeStyle=major?tint:'#57646b';
     ctx.beginPath();ctx.moveTo(cx+cos*lower,cy+sin*lower);ctx.lineTo(cx+cos*outer,cy+sin*outer);ctx.stroke();
     if(major){const tr=r-26;txt(i/4*step,cx+cos*tr,cy+sin*tr+4,tint,r<53?11:14);}
   }
   const a=start+clamp(v/max,0,1)*len,dx=Math.cos(a),dy=Math.sin(a);
   ctx.beginPath();ctx.moveTo(cx-dx*8,cy-dy*8);ctx.lineTo(cx+dx*(r-8),cy+dy*(r-8));ctx.lineWidth=2.7;ctx.strokeStyle=needle;ctx.stroke();
   ctx.fillStyle=needle;ctx.beginPath();ctx.arc(cx,cy,4,0,2*PI);ctx.fill();
   txt(title,cx,cy+r*.57,tint,12);
 }
 const update=(s)=>{
   const speed=Math.max(0,Number(s.speed)||0), rpm=Math.max(0,Number(s.rpm)||0),gear=s.gear<0?'R':String(s.gear||1);
   Object.assign(read,{speed,rpm,gear:s.gear});
   ctx.fillStyle=kind==='digital-widescreen'?'#111922':'#11181d';ctx.fillRect(0,0,560,194);
   if(kind==='digital-widescreen'){
     // The launch-car digital panel recreates two circular instruments;
     // both needles are driven by live telemetry rather than static labels.
     drawDial(131,91,77,320,40,speed,'КМ/Ч','#deeced','#f5e5dd');
     drawDial(429,91,77,8,1,rpm/1000,'×1000','#deeced','#f38c72',profile.redline/1000);
     txt(gear,280,113,'#fffff8',46,'center',true);
     ctx.fillStyle='#426c96';ctx.fillRect(264,46,8,13);
     ctx.fillStyle='#3c446b';ctx.fillRect(274,46,8,13);
     ctx.fillStyle='#b64146';ctx.fillRect(284,46,8,13);
     txt('СЕВЕРНЫЙ ЛЕС',280,151,'#b3c2ca',12,'center',true);
     txt(Math.round(speed),131,179,'#deeced',16,'center',true);
     txt((rpm/1000).toFixed(1),429,179,'#deeced',16,'center',true);
   }else if(kind==='tourer-analog'){
     const gold='#cfaa6e', needle='#ed9b52';
     ctx.fillStyle='#161514';ctx.fillRect(10,11,540,172);
     drawDial(157,91,67,180,20,speed,'КМ/Ч',gold,needle);
     drawDial(382,91,65,8,1,rpm/1000,'×1000',gold,needle,profile.redline/1000);
     for(const [x,caption] of [[56,'F'],[496,'H']]){
       arc(x,92,29,-Math.PI*.82,-Math.PI*.18,1.3,'#9b7955');
       txt(caption,x,78,'#b9935f',10);
       txt(caption==='F'?'E':'C',x,109,'#b9935f',10);
     }
     ctx.fillStyle='#313223';ctx.fillRect(226,136,102,25);
     txt('D   '+gear,278,154,'#a6b981',16,'center',true);
   }else{
     const highlight=kind==='amber-twin'?'#e7bf9c':kind==='green-round'?'#c2e0cd':kind==='ivory-triple'?'#f0eaca':'#e0e6e8';
     const needle=kind==='green-round'?'#d8fbeb':kind==='silver-triple'?'#f58f78':'#f6a878';
     const r=kind==='green-round'?75:81;
     drawDial(kind==='ivory-triple'?124:140,90,r,scales[0],scales[0]===220?20:scales[0]===200?20:40,speed,'КМ/Ч',highlight,needle);
     drawDial(kind==='ivory-triple'?436:420,90,r,scales[1],1,rpm/1000,'×1000',highlight,needle,profile.redline/1000);
     if(kind.includes('triple')){
       const dialR=kind==='silver-triple'?42:34;
       arc(280,88,dialR,0,2*PI,kind==='silver-triple'?3.2:1.8,kind==='silver-triple'?'#b9c1c6':'#677577');
     }
     txt(gear,280,106,kind==='amber-twin'?'#f2ae75':highlight,kind==='silver-triple'?38:32,'center',true);
     txt(kind==='green-round'?'ПЕРЕДАЧА':'DRIVE',280,130,'#859ca3',11);
     if(kind==='amber-twin'){
       ctx.fillStyle='#452e22';ctx.fillRect(210,151,140,21);
       txt(Math.round(speed)+' КМ/Ч',280,166,'#e3a671',13);
     }
   }
   tx.needsUpdate=true;
 };
 update({speed:0,rpm:profile.idleRpm,gear:1});
 return {g,update,read};
}
function steeringWheel(cfg,mats){
 const outer=cfg.wheel,d=cfg.driverX;
 const wheel=new T.Group();wheel.position.set(d,cfg.dashY+.118,cfg.dashZ+.434);wheel.rotation.x=-.18;
 const moving=new T.Group();
 const rimRadius=outer==='four'?.173:outer==='wide-three'?.169:outer==='cut-three'?.171:.168;
 const tourer=outer==='tourer-four';
 const metal=outer==='silver-three'||outer==='cut-three';
 const angles=52,rim=[];
 for(let i=0;i<angles;i++){
   const a=i/angles*PI*2, x=Math.cos(a)*rimRadius,y=Math.sin(a)*rimRadius*(outer==='four'?.965:1);
   rim.push(new T.Vector3(x,y,Math.sin(a*2)*.003));
 }
 const path=new T.CatmullRomCurve3(rim,true),rGeo=new T.TubeGeometry(path,52,metal?.017:.018,8,true);
 moving.add(new T.Mesh(rGeo,mats.dark));
 const lowerY=outer==='four'?-.03:-.072;
 if(outer==='four'||tourer){
   for(const s of [-1,1]){
     moving.add(rod([s*.039,.011,-.003],[s*.158,tourer?.033:.042,-.010],tourer?.042:.033,.026,mats.leather),
       rod([s*.036,-.039,-.005],[s*(tourer?.120:.151),tourer?-.097:-.076,-.010],tourer?.038:.047,.027,mats.leather));
   }
 }else{
   for(const s of [-1,1]){
     moving.add(rod([s*.022,.006,-.003],[s*.162,.045,-.012],.049,.030,metal?mats.metal:mats.leather));
     moving.add(block(.062,.025,.016,s*.097,.038,.015,mats.dark));
   }
   if(outer==='cut-three'){
     const red=material(0x9d2629,.43,.06);
     for(const s of [-1,1]){
       moving.add(rod([s*.041,-.035,-.005],[s*.017,-rimRadius+.013,-.009],.016,.031,mats.metal));
       moving.add(block(.035,.015,.013,s*.089,.070,.020,red));
       for(let i=0;i<2;i++)moving.add(block(.021,.012,.016,s*(.079+i*.026),.023,.022,mats.dark));
     }
   }else moving.add(rod([0,-.041,-.005],[0,-rimRadius+.011,-.011],metal?.044:.052,.033,metal?mats.metal:mats.leather));
 }
 const center=tube({pos:[0,lowerY*.13,.012],scale:[tourer?.075:outer==='four'?.071:.067,.045,tourer?.051:outer==='four'?.060:.067],xRot:PI/2},capGeo,mats.leather);
 moving.add(center,block(.075,.019,.016,0,lowerY*.15,.038,mats.lower));
 const detail=block(.029,.006,.014,0,.063,.021,mats.trim);
 if(tourer){
   const horn=new T.Mesh(new T.TorusGeometry(.015,.002,5,20),mats.metal);horn.scale.x=1.36;horn.position.set(0,.001,.057);moving.add(horn);
 }else moving.add(detail);
 const rotor=bake(moving);wheel.add(rotor);
 return {wheel,rotor,rimRadius};
}
export function makeCabin(id){
 const cfg=cabinSpec(id),p=cfg.palette;
 const mats={
   leather:material(p[0],.85,.02,{emissive:p[0],emissiveIntensity:.13}),lower:material(p[1],.88),
   pillar:material(p[1],.93,.01,{emissive:p[1],emissiveIntensity:.19}),liner:material(p[0],.94,.01,{side:T.DoubleSide,emissive:p[0],emissiveIntensity:.11}),
   trim:cfg.trim==='wood'?material(0xffffff,.46,.19,{map:grain(p[2],13)}):material(p[2],cfg.trim==='metal'?.44:.68,cfg.trim==='metal'?.59:.18),
   metal:material(p[3],.38,.67),dark:material(0x161b21,.76),
   paint:vehiclePaint(0x374a5a,.32,.50),accent:tone(p[4],1.22),
 };
 const baseConsole=id==='priora'?makePrioraCenterStack(cfg,mats,{block,knob}):consoles(cfg,mats);
 function staticShell(shared){
   const parts=new T.Group();
   // Keep the factory static meshes identical until a licensed shell loads.
   // Shared parts have a separate firewall behind the borrowed dash openings.
   if(!shared){
     if(id==='e34'){
       mats.leather.side=T.DoubleSide;
       parts.add(makeE34Dash(cfg,mats,{dashLeadingEdge,dashStations,skinGrid,block}));
     }else if(id==='priora'){
       mats.leather.side=T.DoubleSide;
       parts.add(makePrioraDash(cfg,mats,{dashLeadingEdge,dashStations,skinGrid,block}));
     }else parts.add(moldedDash(cfg,mats));
   }
   parts.add(bonnet(cfg,mats),doorsAndRoof(cfg,mats,!shared),baseConsole,
     block(cfg.width*2.00,.061,2.38,0,.469,.100,mats.lower),
     block(cfg.width*1.80,.30,.080,0,.628,cfg.dashZ+.04,mats.lower));
   if(shared)parts.add(block(cfg.width*1.98,.49,.032,0,.864,cfg.dashZ-.17,mats.liner));
   return bake(parts);
 }
 const cabin=staticShell(false),factory=id==='w212'?cabin.children.slice():null;
 const cluster=id==='e34'?e34Gauges(cfg,mats):id==='priora'?prioraGauges(cfg,mats):gauges(id,cfg,mats),{wheel,rotor,rimRadius}=steeringWheel(cfg,mats);
 const driver=makeDriverHands(cfg,wheel,rimRadius);
 cabin.add(cluster.g,wheel,driver.root,driver.brake,driver.selector);
 let alternate;
 function selectSharedTrim(surface){
   if(!factory)return false;
   if(surface&&!alternate){
     alternate=staticShell(true);
     alternate.name='licensed-w212-shared-trim';alternate.add(surface);
     cabin.add(alternate);
   }
   for(const part of factory)part.visible=!surface;
   if(alternate)alternate.visible=Boolean(surface);
   return Boolean(surface);
 }
 return {cabin,cfg,rotor,driver,paint:mats.paint,selectSharedTrim,updateInstruments:cluster.update,readings:cluster.read};
}
