import {makeSignalLenses,signalLens} from './turn-signals.js';
import * as T from 'three';

const TAU=Math.PI*2;
const coat=(color,metalness=.1,roughness=.65,emissive=0x000000)=>
 new T.MeshStandardMaterial({color,metalness,roughness,emissive,emissiveIntensity:0});

const grille=coat(0x15191c,.15,.61), fins=coat(0x3c474c,.38,.48), bumper=coat(0x25292e,.14,.67);
const chrome=coat(0xabb3b4,.79,.27), smoked=coat(0x334049,.39,.35);
const trim=coat(0x454d55,.31,.52), reflector=coat(0x7d919b,.74,.27);
const red=coat(0xa41f25,.21,.38,0xe3161c);
const redLight=red;
const amber=coat(0xb9672c,.24,.31,0xb36a24), clear=coat(0xb8c5c7,.44,.30);
const lensLow=coat(0xd0d5cf,.31,.25,0xffdbad),lensHigh=coat(0xb0c3c4,.34,.30,0xf5ebce), fog=coat(0xa5aaa0,.26,.33,0xffd49a);
const darkLens=coat(0x6b7b7f,.36,.25),plate=coat(0xd5d3c7,.19,.56);
const trimTip=grille,darkGap=grille;
const mix=(x,y,n)=>x+(y-x)*n;

export const E34_EXT_REFERENCES=Object.freeze({
 manufacturer:'1992 BMW M5 sedan brochure, pp. 4, 5, 9; BMW Group Classic 3.8 sedan',
 features:Object.freeze(['quad-round-lamps','narrow-kidneys','amber-corners','bumper-impact-strips',
   'rectangular-fog-lamps','two-tone-sills','segmented-tail-lamps','paired-left-exhaust','directional-five-spoke']),
});
const ellipse=(cx,cy,rx,ry,n=32)=>Array.from({length:n},(_,i)=>{const a=i*TAU/n;return [cx+rx*Math.cos(a),cy+ry*Math.sin(a)];});
const chamfer=(x,y,s,h,k=.14)=>{
 const a=s*k,b=h*k;
 return [[x-s+a,y-h],[x+s-a,y-h],[x+s,y-h+b],[x+s,y+h-b],
   [x+s-a,y+h],[x-s+a,y+h],[x-s,y+h-b],[x-s,y-h+b]];
};
function ring(c,outline,inset,dir,mat,side,layer,{facePt,shell}){
 const p=[],ix=[],n=outline.length;
 for(let j=0;j<n;j++){
   p.push(...facePt(c,outline[j][0]*side,outline[j][1],dir,layer),...facePt(c,inset[j][0]*side,inset[j][1],dir,layer));
   const a=j*2,m=(j+1)%n*2;ix.push(a,m,m+1,a,m+1,a+1);
 }
 mat.side=T.DoubleSide;return shell(p,ix,mat,'e34-outlined-insert');
}
function roundLamp(c,side,center,ry,rx,k,api){
 const {facade,facePt,linePath}=api,out=[];
 const y=.753;
 out.push(facade(c,ellipse(center,y,rx*1.085,ry*1.08),-1,smoked,side,.010));
 out.push(ring(c,ellipse(center,y,rx,ry),ellipse(center,y,rx*.901,ry*.897),-1,chrome,side,.024,api));
 out.push(facade(c,ellipse(center,y,rx*.897,ry*.891),-1,k===0?lensLow:lensHigh,side,.027));
 if(k===0){
   const projR=ry*.46,projX=rx*.45;
   out.push(ring(c,ellipse(center+.005,y-.003,projX,projR,24),ellipse(center+.005,y-.003,projX*.73,projR*.72,24),-1,reflector,side,.031,api));
   out.push(facade(c,ellipse(center+.005,y-.003,projX*.70,projR*.69,24),-1,darkLens,side,.034));
 }else{
   for(let j=-2;j<=2;j++){
     const x=center+rx*j*.245,h=ry*Math.sqrt(1-(j*.245)**2)*.75;
     out.push(linePath([facePt(c,x*side,y-h,-1,.033),facePt(c,x*side,y+h,-1,.033)],.0026,.0048,reflector));
   }
 }
 return out;
}

export function e34Fascia(c,paint,api){
 const {facePt,facade,linePath,makeRod,mesh}=api,items=[],signals=makeSignalLenses(amber);
 const q=(x,y,dir,layer=.016)=>facePt(c,x,y,dir,layer);
 const line=(shape,dir,layer,mat,w=.007,h=.007)=>linePath(shape.map(([x,y])=>q(x,y,dir,layer)),w,h,mat);
 for(const side of [-1,1]){
   // The two lamps sit in one black grille, not on the hood skin.
   const bezel=[[.213,.678],[.881,.679],[.873,.704],[.872,.800],[.882,.825],[.220,.831]];
   items.push(facade(c,bezel,-1,grille,side,.010));
   for(let j=0;j<7;j++){
     const y=.691+j*.017;
     for(const [a,b] of [[.226,.415],[.655,.680]]){
       items.push(line([[side*a,y],[side*mix(a,b,.42),y],[side*b,y]],-1,.018,fins,.007,.007));
     }
   }
   items.push(...roundLamp(c,side,.771,.061,.092,0,api),...roundLamp(c,side,.533,.061,.092,1,api));
   const marker=[[.867,.695],[.944,.698],[.983,.717],[.984,.792],[.951,.811],[.886,.821]];
   items.push(facade(c,marker,-1,signalLens(signals,side),side,.024));
   // Narrow upright pre-wide-grille kidneys, physically inlaid chrome perimeter.
   const kidney=[[.018,.710],[.041,.690],[.167,.690],[.203,.711],[.208,.792],[.181,.816],[.040,.819],[.016,.803]];
   const ctr=[.112,.753],inset=kidney.map(([x,y])=>[ctr[0]+(x-ctr[0])*.842,ctr[1]+(y-ctr[1])*.831]);
   items.push(facade(c,inset,-1,grille,side,.016),ring(c,kidney,inset,-1,chrome,side,.028,api));
   for(let j=0;j<7;j++){
     const x=side*(.041+j*.023);
     items.push(makeRod(q(x,.709,-1,.025),q(x,.799,-1,.025),.006,.007,fins));
   }
   // OEM-style low, rectangular fog housings on the sport apron.
   items.push(facade(c,chamfer(.733,.464,.147,.048),-1,grille,side,.012),
     facade(c,chamfer(.732,.466,.106,.032),-1,fog,side,.020));
   for(let j=-3;j<=3;j++){
     const x=(.732+j*.025)*side;
     items.push(makeRod(q(x,.443,-1,.026),q(x,.487,-1,.026),.0032,.0052,reflector));
   }

   const tail=[[.305,.656],[.938,.666],[.982,.685],[.988,.791],[.956,.829],[.318,.816]];
   items.push(facade(c,tail,1,grille,side,.009));
   // Red center/trailing cells under the upper amber/clear band and a black separator.
   items.push(facade(c,[[.317,.669],[.941,.680],[.968,.700],[.972,.756],[.314,.751]],1,red,side,.017),
     facade(c,[[.335,.688],[.934,.695],[.942,.721],[.333,.719]],1,redLight,side,.022),
     facade(c,[[.649,.767],[.972,.777],[.964,.815],[.656,.812]],1,signalLens(signals,side),side,.022),
     facade(c,[[.324,.762],[.623,.769],[.628,.809],[.324,.808]],1,clear,side,.022));
   for(const y of [.689,.735,.758]){
     items.push(line([[.318*side,y],[.963*side,y+.006]],1,.030,trimTip,.0031,.006));
   }
 }
 // Continuous impact rub strips; dark intake and matching basement lip.
 for(const d of [-1,1]){
   const y=d<0?.637:.599;
   items.push(facade(c,chamfer(0,y,.961,d<0?.020:.022,.19),d,bumper,1,.022));
   items.push(facade(c,chamfer(0,d<0?.553:.738,.302,d<0?.055:.061,.22),d,grille,1,.015),
     facade(c,chamfer(0,d<0?.553:.738,.272,d<0?.045:.048,.12),d,plate,1,.027));
 }
 items.push(facade(c,chamfer(0,.448,.576,.068,.20),-1,grille,1,.010),
   facade(c,chamfer(0,.368,.782,.025,.17),-1,trim,1,.014),
   facade(c,chamfer(0,.434,.325,.025,.20),1,trim,1,.013));
 for(let j=0;j<5;j++){
   const y=.408+j*.019;
   items.push(line([[-.55,y],[-.26,y],[0,y],[.26,y],[.55,y]],-1,.019,fins,.007,.009));
 }
 items.push(line([[-.906,.844],[-.55,.855],[0,.852],[.55,.855],[.906,.844]],1,.008,darkGap,.008,.007));
 // Two actual hollow exhaust tips on the left, placed underneath the rear apron.
 const tailZ=c.rearZ-.059;
 for(const x of [-.675,-.606]){
   const base=[x,.333,tailZ];
   const lip=new T.Mesh(new T.TorusGeometry(.025,.0038,6,24),chrome);lip.position.set(x,.333,tailZ+.018);items.push(lip);
   const elbow=mesh(new T.CylinderGeometry(.023,.026,.072,20,1,true),chrome,...base);
   elbow.rotation.x=Math.PI*.5;items.push(elbow);
   const inner=mesh(new T.CircleGeometry(.022,20),grille,x,.333,tailZ+.008);items.push(inner);
 }
 return {items,glow:[lensLow,lensHigh,fog],tail:red,signals};
}

export function e34PanelDetails(c,paint,{shapeAt,sideAt,zAt,topPoint,shell,linePath,block}){
 const items=[],depth=.0022;
 for(const side of [-1,1]){
   const points=[],indices=[];
   for(let j=0;j<=32;j++){
     const t=mix(-.178,.207,j/32),z=zAt(c,t),[,lo]=shapeAt(c,z);
     const y=lo+.013, railY=lo+.080+.010*Math.sin(j/32*Math.PI);
     points.push(...sideAt(c,side,z,y,.004),...sideAt(c,side,z,railY,.009));
     if(j){const n=j*2;indices.push(n-2,n,n+1,n-2,n+1,n-1);}
   }
   trim.side=T.DoubleSide;
   items.push(shell(points,indices,trim,'e34-sill-extension'));
   const mold=[];
   for(let j=0;j<=32;j++){
     const z=zAt(c,mix(-.279,.316,j/32));
     mold.push(sideAt(c,side,z,.566,depth));
   }
   items.push(linePath(mold,.024,.016,bumper));
   const hood=[];
   for(let i=0;i<24;i++){
     const t=mix(-.488,-.199,i/23),u=side*mix(.269,.750,(i/23)**.85);
     const pt=topPoint(c,zAt(c,t),u);pt[1]+=.0013;hood.push(pt);
   }
   items.push(linePath(hood,.007,.003,darkGap));
   const apronCorner=zAt(c,.451);
   items.push(linePath([sideAt(c,side,zAt(c,.30),.578,.002),sideAt(c,side,zAt(c,.409),.579,.006),
    sideAt(c,side,apronCorner,.588,.006)],.027,.018,bumper));
   if(side>0){
     const t=.268,outline=[[t-.022,.622],[t+.014,.622],[t+.018,.634],[t+.018,.698],
       [t+.009,.705],[t-.019,.705],[t-.023,.696],[t-.023,.635],[t-.022,.622]];
     items.push(linePath(outline.map(([a,y])=>sideAt(c,side,zAt(c,a),y,.004)),.006,.004,darkGap));
   }
 }
 return new T.Group().add(...items);
}
