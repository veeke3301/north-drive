import {makeE34QuarterPillar} from './e34-quarter-pillar.js';
import {vehiclePaint} from './reflections.js';
import {w212Depth,w212Fascia,w212Panels,w212Greenhouse,W212_EXT_REFERENCES} from './w212-detail.js';
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {DEFAULT_WHEEL_STYLE,WHEEL_STYLES} from './garage.js';
import {EXTERIOR_SPECS,tyreRadius} from './exterior-specs.js';
import {e34Fascia,e34PanelDetails,E34_EXT_REFERENCES} from './e34-detail.js';
import {jzx100Fascia,jzx100PanelDetails,jzx100FasciaDepth,JZX100_EXT_REFERENCES} from './jzx100-detail.js';
import {f90Fascia,f90PanelDetails,f90FasciaDepth,F90_EXT_REFERENCES} from './f90-detail.js';

import {prioraFascia,prioraFasciaDepth,prioraPanelDetails,prioraGreenhouse,PRIORA_EXT_REFERENCES} from './priora-detail.js';

const TAU=Math.PI*2;
const boxGeo=new T.BoxGeometry(1,1,1);
const capGeo=new T.CylinderGeometry(1,1,1,32);
const unitY=new T.Vector3(0,1,0);
const m=(color,metalness=0,roughness=.70,glow=0x000000)=>new T.MeshStandardMaterial({color,roughness,metalness,emissive:glow,emissiveIntensity:0});
const materials={
 tint:m(0x26373e,.30,.32), blackGlass:m(0x19282e,.34,.29),
 chrome:m(0xa6b1b1,.76,.25), trim:m(0x23282a,.19,.63), gasket:m(0x181b1c,.06,.74),
 brake:m(0x8b3836,.43,.44), rubber:m(0x15191b,.01,.90), well:m(0x22282a,.012,.81),
 rim:m(0x9ca5a8,.76,.32), smoked:m(0x66808d,.65,.38),
 plate:m(0xc9cbc5,.14,.56), depth:m(0x485155,.49,.59),
};
const prioraWheelCover=m(0x9ca5a8,.58,.36);prioraWheelCover.side=T.DoubleSide;
const style={
 e34:{
 shoulder:.085,relief:.018,body:[
 [-.50,.899,.329,.850],[-.475,.950,.267,.849],[-.427,.984,.212,.854],[-.305,.999,.193,.872],[-.177,1,.196,.895],[-.05,.988,.193,.919],[.159,.997,.195,.938],[.300,1,.197,.930],[.389,.987,.226,.921],[.460,.957,.263,.902],[.486,.925,.304,.881],[.50,.912,.349,.870]],
 glass:[[-.191,.936,.897],[-.055,.757,1.365],[.041,.741,1.382],[.136,.728,1.379],[.205,.699,1.351],[.317,.892,.932]],frontDoor:-.185,pillar:.039,backDoor:.278,bumper:'classic',rim:'directional-five',dish:.045,
 },
 priora:{
 shoulder:.071,relief:.011,body:[
 [-.5,.858,.323,.819],[-.475,.931,.255,.845],[-.423,.979,.223,.874],[-.312,1,.192,.901],[-.216,.996,.188,.924],[-.065,.992,.183,.932],[.124,.997,.185,.949],[.264,1,.192,.962],[.362,.993,.209,.967],[.433,.972,.226,.955],[.478,.931,.262,.938],[.50,.898,.319,.914]],
 glass:[[-.255,.934,.904],[-.097,.769,1.393],[.027,.763,1.420],[.143,.730,1.400],[.206,.695,1.351],[.342,.892,.958]],frontDoor:-.222,pillar:.048,backDoor:.279,bumper:'small',rim:'priora-cover',dish:.029,
 },
 f90:{
 shoulder:.124,relief:.008,body:[
 [-.50,.869,.287,.846],[-.475,.937,.232,.851],[-.425,.992,.169,.866],[-.329,1,.150,.876],[-.205,.991,.168,.936],[-.039,.978,.172,.962],[.134,.982,.173,.970],[.302,1,.162,.972],[.423,.971,.191,.925],[.483,.925,.274,.856],[.50,.890,.344,.833]],
 glass:[[-.245,.924,.919],[-.111,.754,1.421],[.027,.743,1.466],[.143,.717,1.456],[.230,.654,1.376],[.350,.865,.953]],frontDoor:-.219,pillar:.045,backDoor:.304,bumper:'wide',rim:'split',dish:.026,
 },
 jzx100:{
 shoulder:.089,relief:.019,body:[
 [-.50,.908,.333,.803],[-.472,.947,.264,.814],[-.411,.996,.188,.828],[-.292,1,.160,.855],[-.202,.976,.167,.889],[-.052,.981,.172,.899],[.127,.985,.171,.915],[.287,1,.168,.931],[.423,.969,.222,.898],[.479,.938,.292,.836],[.50,.903,.330,.793]],
 glass:[[-.233,.911,.865],[-.101,.739,1.377],[.029,.727,1.392],[.144,.688,1.382],[.227,.646,1.325],[.342,.880,.921]],frontDoor:-.198,pillar:.037,backDoor:.306,bumper:'japan',rim:'five',dish:.036,
 },
 w212:{
 shoulder:.112,relief:.012,body:[
 [-.50,.884,.304,.863],[-.473,.950,.251,.872],[-.419,.998,.188,.878],[-.31,1,.165,.884],[-.209,.984,.182,.933],[-.050,.981,.186,.958],[.150,.986,.179,.973],[.302,1,.172,.980],[.419,.980,.208,.925],[.482,.927,.297,.862],[.50,.896,.339,.840]],
 glass:[[-.248,.928,.901],[-.111,.752,1.422],[.025,.748,1.457],[.131,.714,1.447],[.216,.661,1.391],[.328,.894,.966]],frontDoor:-.216,pillar:.041,backDoor:.299,bumper:'amg',rim:'split',dish:.030,
 },
};
const clip=(x,a,b)=>Math.max(a,Math.min(b,x));
const lerp=(a,b,t)=>a+(b-a)*t;
const easing=x=>clip(x,0,1)**2*(3-2*clip(x,0,1));
function mesh(g,mat,x=0,y=0,z=0){const v=new T.Mesh(g,mat);v.position.set(x,y,z);return v;}
function block(w,h,l,x,y,z,mat){const o=mesh(boxGeo,mat,x,y,z);o.scale.set(w,h,l);return o;}
function shell(p,indices,mat,name=''){
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));
 g.setIndex(indices);g.computeVertexNormals();
 const a=mesh(g,mat);a.name=name;a.castShadow=true;a.receiveShadow=true;return a;
}
function makeRod(a,b,w,h,mat){
 const p=new T.Vector3(...a),d=new T.Vector3(...b).sub(p);
 const o=block(w,d.length(),h,0,0,0,mat);
 o.quaternion.setFromUnitVectors(unitY,d.clone().normalize());o.position.copy(p.addScaledVector(d,.5));return o;
}
function linePath(path,width,height,mat){
 const g=new T.Group();
 for(let i=1;i<path.length;i++)g.add(makeRod(path[i-1],path[i],width,height,mat));
 return g;
}
function pack(parts,name=''){
 const group=new T.Group(),buckets=new Map();group.name=name;
 const scene=new T.Group();scene.add(...parts);scene.updateMatrixWorld(true);
 scene.traverse(o=>{
   if(!o.isMesh)return;
   const tmp=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();
   tmp.applyMatrix4(o.matrixWorld);if(!o.material.map)tmp.deleteAttribute('uv');
   const b=buckets.get(o.material)||[];
   b.push(tmp);buckets.set(o.material,b);
 });
 for(const [m,g] of buckets){const geometry=mergeGeometries(g,false);for(const a of g)a.dispose();
   if(geometry){const o=mesh(geometry,m);o.castShadow=true;o.receiveShadow=true;group.add(o);}}
 return group;
}
function profileAt(rows,t){
 if(t<=rows[0][0])return rows[0].slice(1);
 if(t>=rows.at(-1)[0])return rows.at(-1).slice(1);
 let i=1;while(rows[i][0]<t)i++;
 const a=rows[i-1],b=rows[i],l=rows[i-2]||a,r=rows[i+1]||b,u=(t-a[0])/(b[0]-a[0]);
 return [1,2,3].map(k=>{
   const dx=b[0]-a[0],s=(b[k]-a[k])/dx;
   const ms=(x,y)=>(x*y<=0?0:2*x*y/(x+y));
   const m0=a===l?s:ms(s,(a[k]-l[k])/(a[0]-l[0])),m1=b===r?s:ms(s,(r[k]-b[k])/(r[0]-b[0]));
   return (2*u*u*u-3*u*u+1)*a[k]+(u*u*u-2*u*u+u)*dx*m0+(-2*u*u*u+3*u*u)*b[k]+(u*u*u-u*u)*dx*m1;
 });
}
function zAt(c,t){return c.frontZ+(t+.5)*c.length;}
function tAt(c,z){return (z-c.frontZ)/c.length-.5;}
function shapeAt(c,z){return profileAt(c.design.body,tAt(c,z));}
function arches(c,z,low){
 const f=z<0,ax=(f?-1:1)*c.wheelbase*.5,r=tyreRadius(c.tyres[f?0:1]);
 const dif=Math.abs(z-ax),arc=r+(c.id==='priora'?.031:.034);
 const blend=easing((arc+.031-dif)/.044);
 const rise=Math.sqrt(Math.max(0,arc*arc-dif*dif));
 return Math.max(low,lerp(low,r+rise+.006,blend));
}
function sideAt(c,side,z,y,add=0){
 const [w,b,t]=shapeAt(c,z),depth=clip((y-b)/(t-b),0,1);
 const belly=depth<.42?lerp(.915,1,easing(depth/.42)):lerp(1,.964,easing((depth-.91)/.09));
 return [side*(c.width*.5*w*belly+add),y,z];
}
function sweptAt(c,z,u){
 const a=clip((c.frontZ+.340-z)/.340,0,1),b=clip((z-c.rearZ+.330)/.330,0,1);
 return z+u**2*(a*(c.id==='w212'?.161:c.id==='f90'?.155:c.id==='jzx100'?.112:c.id==='priora'?.196:.067)-b*(c.id==='w212'?.149:c.id==='f90'?.102:c.id==='jzx100'?.107:c.id==='priora'?.151:.052));
}
function surfaceTop(c,top,u,z){
 const t=tAt(c,z),abs=Math.abs(u);
 const hood=(c.id==='e34'?1-easing((t+.249)/.12):0)*.014*Math.exp(-((abs-.33)**2)/.071);
 const wing=c.id==='priora'?.076*easing((abs-.40)/.60)*(1-easing((t+.5)/.13)):0;
 return top-fasciaShoulder(c,z)*abs**3.12+hood+wing;
}
function topPoint(c,z,u){
 const [w,,top]=shapeAt(c,z);
 return [u*c.width*.5*w*.977,surfaceTop(c,top,u,z),sweptAt(c,z,Math.abs(u))];
}
function e34Inset(y,u,front){
 const fade=1-easing((Math.abs(u)-.972)/.028);
 if(front){
   const head=easing((y-.640)/.044)*(1-easing((y-.800)/.045));
   const air=easing((y-.375)/.028)*(1-easing((y-.521)/.045));
   const bumper=easing((y-.479)/.021)*(1-easing((y-.649)/.022));
   return (.041*head+.013*air+.032*bumper)*fade;
 }
 const lights=easing((y-.657)/.032)*(1-easing((y-.826)/.041));
 const bar=easing((y-.536)/.022)*(1-easing((y-.634)/.026));
 // Stamped plate well lives below the taller centre of the E34 boot lid.
 const plate=(1-easing((Math.abs(u)-.31)/.054))*easing((y-.601)/.025)*(1-easing((y-.720)/.022));
 return -(.029*lights+.033*bar+.026*plate)*fade;
}
function bodyGeometry(c,paint){
 const points=[],indices=[];
 const zSet=new Set(c.design.body.map(p=>zAt(c,p[0])));
 const rowsTarget=c.id==='w212'?46:c.id==='priora'?59:c.id==='e34'?76:c.id==='f90'?53:c.id==='jzx100'?51:98;
 for(let p=0;p<=rowsTarget;p++)zSet.add(zAt(c,p/rowsTarget-.5));
 for(let d of [-1,1]){
   const r=tyreRadius(c.tyres[d<0?0:1])+.036,ax=d*c.wheelbase*.5;
   const arcs=c.id==='w212'?16:c.id==='priora'?18:c.id==='e34'?22:c.id==='f90'?18:c.id==='jzx100'?18:32;
   for(let j=0;j<=arcs;j++)zSet.add(ax+Math.cos(j*Math.PI/arcs)*(r+.021));
 }
 const zz=[...zSet].sort((a,b)=>a-b),columns=[0,.18,.38,.60,.82,1];
 const swept=(z,u)=>sweptAt(c,z,u);
 const ridge=(top,u,z)=>surfaceTop(c,top,u,z);
 const row=(z)=>{const [w,low,top]=shapeAt(c,z);return {z,w:c.width*.5*w,low,top};};
 for(const sign of [-1,1]){
   let base=points.length/3,rows=0;
   for(const z of zz){
     const x=row(z),b=arches(c,z,x.low), top=ridge(x.top,1,z);
     for(const a of columns){
       const y=lerp(b,top,a), p=sideAt(c,sign,z,y);
       points.push(p[0],y,swept(z,1));
     }
     if(rows++)for(let k=1;k<columns.length;k++){
       const q=base+(rows-1)*columns.length+k,q0=q-columns.length;
       if(sign===1)indices.push(q0-1,q0,q,q0-1,q,q-1);
       else indices.push(q0-1,q,q0,q0-1,q-1,q);
     }
   }
 }
 const across=[-1,-.91,-.76,-.55,-.26,0,.26,.55,.76,.91,1],pTop=points.length/3;
 for(let i=0;i<zz.length;i++){
   const z=zz[i],x=row(z);
   for(let j=0;j<across.length;j++){
     const u=across[j],y=ridge(x.top,u,z);
     const xx=Math.abs(u)===1?sideAt(c,Math.sign(u),z,y)[0]:u*x.w*.977;
     points.push(xx,y,swept(z,Math.abs(u)));
     if(i&&j){const q=pTop+i*across.length+j,p=q-across.length;indices.push(p-1,q,q-1,p-1,p,q);}
   }
 }
 const o=shell(points,indices,paint,'body-shell');
 // Reversed-side normals from imported hardware no longer expose invisible rockers.
 paint.side=T.DoubleSide;
 const ends=new T.Group();
 for(const d of [-1,1]){
   const z=d<0?c.frontZ:c.rearZ,x=row(z),p=[],idx=[];
   if(c.id==='w212'||c.id==='e34'||c.id==='f90'||c.id==='jzx100'||c.id==='priora'){
     const levels=[0,.16,.27,.39,.50,.605,.650,.694,.766,.819,.872,.93,1];
     const samples=[-1,-.96,-.91,-.83,-.72,-.56,-.39,-.23,-.09,0,.09,.23,.39,.56,.72,.83,.91,.96,1];
     for(let j=0;j<samples.length;j++){
       const u=samples[j],top=ridge(x.top,u,z),zz=swept(z,Math.abs(u)),tx=u*x.w*.977;
       for(let k=0;k<levels.length;k++){
         const y=lerp(x.low+.013,top,levels[k]);
         const xx=c.id==='priora'?u*lerp(x.w*.977,Math.abs(sideAt(c,1,z,y)[0]),easing((Math.abs(u)-.65)/.35)):tx;
         p.push(xx,y,zz+(c.id==='w212'?w212Depth(y,u,d<0):c.id==='priora'?prioraFasciaDepth(y,u,d<0):c.id==='f90'?f90FasciaDepth(y,u,d<0):c.id==='jzx100'?jzx100FasciaDepth(y,u,d<0):e34Inset(y,u,d<0)));
         if(j&&k){const n=j*levels.length+k,v=n-levels.length;idx.push(v-1,n-1,n,v-1,n,v);}
       }
     }
   }else{
     for(let j=0;j<across.length;j++){
       const u=across[j],y=ridge(x.top,u,z),zz=swept(z,Math.abs(u)),tx=u*x.w*.977;
       p.push(tx,x.low+.013,zz,tx,y,zz);
       if(j){const index=(j-1)*2;idx.push(index,index+2,index+3,index,index+3,index+1);}
     }
   }
   ends.add(shell(p,idx,paint,'bumper-shell'));
 }
 return {o,ends};
}
function archesAndSides(c,paint){
 const g=new T.Group();
 for(const side of [-1,1]){
   for(const end of [-1,1]){
     const z0=end*c.wheelbase*.5,rad=tyreRadius(c.tyres[end<0?0:1]);
     const r=rad+(c.id==='priora'?.033:c.id==='e34'?(end<0?.035:.042):.036);
     const pts=[],idx=[],lip=[],li=[];
     for(let j=0;j<=26;j++){
       const a=.02+j/26*(Math.PI-.04),z=z0+r*Math.cos(a);
       const y=rad+r*Math.sin(a),pos=sideAt(c,side,z,y,.004);
       pts.push(...pos,pos[0]-side*.098,y+.020,z);lip.push(...pos,...sideAt(c,side,z,y+.014,.008));
       if(j){const n=j*2;idx.push(n-2,n-1,n+1,n-2,n+1,n);li.push(n-2,n-1,n+1,n-2,n+1,n);}
     }
     g.add(shell(pts,idx,materials.well,'tyre-aperture-return'),shell(lip,li,paint,'body-arch-lip'));
   }
   const [start,middle,end]=[c.design.frontDoor,c.design.pillar,c.design.backDoor];
   const cut=(z,hi=.0,bot=.0)=>{
     const zz=zAt(c,z),[w,low,top]=shapeAt(c,zz);
     return [[zz,low+.036+bot],[zz+.011,lerp(low,top,.44)],[zz+.025,top-.058+hi]].map(([x,y])=>sideAt(c,side,x,y,.003));
   };
   g.add(linePath(cut(start,.009,.038),.006,.005,materials.gasket),
     linePath(cut(middle,.012,.003),.006,.005,materials.gasket),
     linePath(c.id==='priora'?[[.184,.259],[.190,.387],[.201,.487],[.216,.593],[.245,.677],[.270,.790],[.278,.925]].map(([t,y])=>sideAt(c,side,zAt(c,t),y,.004)):cut(end,.006,.094),.006,.005,materials.gasket));
   const path=[];for(let i=0;i<=26&&c.id!=='e34'&&c.id!=='priora';i++){const z=zAt(c,-.47+i*.941/26),[,lo,hi]=shapeAt(c,z), y=lerp(lo,hi,c.id==='e34'?.52:.64);
     if(y>=arches(c,z,lo)+.025)path.push(sideAt(c,side,z,y,c.id==='e34'?.003:.002));else if(path.length>1){g.add(linePath(path.splice(0),.010,.007,c.id==='e34'?materials.trim:paint));}}
   if(path.length>1)g.add(linePath(path,.010,.007,c.id==='e34'?materials.trim:paint));
   for(const t of c.id==='priora'?[]:[middle-.041,end-.068]){
     const z=zAt(c,t),[,lo,hi]=shapeAt(c,z),y=lerp(lo,hi,.83),p=sideAt(c,side,z,y,.014);
     g.add(block(.027,.027,.125,p[0],y,z,c.id==='f90'||c.id==='priora'?paint:materials.trim));
   }
   const mirrorX=side*(c.mirrorWidth*.5-.089), mz=zAt(c,start+.008), my=c.design.glass[0][2]+.112;
   const base=block(.115,.046,.110,side*(c.width*.5-.023),my-.030,mz,materials.trim);
   const oval=new T.SphereGeometry(1,14,9);
   const rounded=c.id==='w212'||c.id==='e34'||c.id==='f90'||c.id==='jzx100'||c.id==='priora';
   const mirror=rounded?mesh(oval,paint,mirrorX,my,mz+.038):block(.178,.104,.161,mirrorX,my,mz+.038,paint);
   if(rounded){mirror.scale.set(.089,.052,.084);if(c.id==='e34')mirror.rotation.y=side*.095;}else oval.dispose();
   mirror.name='mirror-housing';
   const glass=(c.id==='w212'||c.id==='f90'||c.id==='jzx100'||c.id==='priora')?mesh(new T.CircleGeometry(1,16),materials.smoked,mirrorX,my+.002,mz+.107):
     block(.135,.070,.009,mirrorX,my+.006,mz+.123,materials.chrome);
   if(c.id==='w212'||c.id==='f90'||c.id==='jzx100'||c.id==='priora'){
     glass.scale.set(.073,.035,1);
     glass.rotation.y=-side*.16;
     g.add(makeRod([side*(c.width*.465),my+.028,mz-.029],[mirrorX-side*.056,my+.030,mz+.009],.030,.029,paint));
   }
   g.add(base,mirror,glass);
 }
 materials.well.side=T.DoubleSide;
 return g;
}
function greenhouse(c,paint){
 const row=c.design.glass,base=c.width*.5;
 const [a,b,k,d,e,f]=row, parts=[];
 const params=[b[0],lerp(b[0],k[0],.48),k[0],d[0],e[0]];
 const topSide=(t,s)=>{
   const [w,y]=profileAt(row,t);return [s*w*base,y-.025,zAt(c,t)];
 };
 const baseSide=(t,s)=>{
   const [w,low,y]=shapeAt(c,zAt(c,t));
   return [s*w*base*.926,y-.027,zAt(c,t)];
 };
 // Crown reaches the nominal height; margins are lower with the roof's lateral bow.
 const pp=[],ix=[],across=[-1,-.77,-.44,0,.44,.77,1];
 for(let i=0;i<params.length;i++){
   const t=params[i],[w,y]=profileAt(row,t);
   for(let j=0;j<across.length;j++){
     const u=across[j],topY=t===k[0]?c.height:y+.005;
     pp.push(w*base*u,topY-.025*u*u,zAt(c,t));
     if(i&&j){const q=i*across.length+j,p=q-across.length;ix.push(p-1,p,q,p-1,q,q-1);}
   }
 }
 parts.push(shell(pp,ix,paint,'roof-crown'));
 for(const [front,outer,upper] of [[true,a,b],[false,f,e]]){
   const ps=[],is=[];
   for(let i=0;i<=7;i++){
     const u=i/7,tn=lerp(outer[0],upper[0],u),w=lerp(outer[1],upper[1],u),y=lerp(outer[2],upper[2]-.007,u);
     for(let j=0;j<across.length;j++){
       const x=across[j],bow=(1-x*x)*.022;
       ps.push(x*w*base,y-x*x*.040,zAt(c,tn)+(front?-bow:bow));
       if(i&&j){const q=i*across.length+j,r=q-across.length;is.push(r-1,r,q,r-1,q,q-1);}
     }
   }
   parts.push(shell(ps,is,materials.tint,front?'front-windscreen':'rear-windscreen'));
 }
 for(let sign of [-1,1]){
   const w0=a[0]+.018,w1=b[0],w2=c.design.pillar,w3=e[0],w4=f[0]-.028;
   const lower=(t)=>baseSide(t,sign);
   function upper(t){
     if(t<=w1){
       const u=(t-a[0])/(w1-a[0]);return [sign*base*lerp(a[1],b[1],u),lerp(a[2],b[2]-.039,u),zAt(c,t)];
     }
     if(t>=w3){
       const u=(t-e[0])/(f[0]-e[0]);return [sign*base*lerp(e[1],f[1],u),lerp(e[2]-.032,f[2],u),zAt(c,t)];
     }
     return topSide(t,sign);
   }
   const kink=c.id==='e34'?w4-.043:w4;
   if(c.id==='e34'){
     const high=upper(w4-.023),bel=lower(kink),mid=[lerp(high[0],bel[0],.57),bel[1]+.050,zAt(c,w4-.003)];
     const backGlass=materials.blackGlass;
     const prior=upper(kink-.028),base=lower(kink-.028);
     parts.push(shell([...base,...prior,...high,...mid,...bel],[0,1,3,1,2,3,0,3,4],backGlass,'hofmeister-quarter-panekink'));
     parts.push(linePath([prior,high,mid,bel],.021,.020,paint),makeRod(base,prior,.014,.017,materials.trim));
     parts.push(makeE34QuarterPillar(c,sign,paint,{
       windowEdge:[upper(kink),high,mid,bel],rearUpper:e,rearFoot:f,zAt,topPoint,shell,
     }));
   }
   const sets=[[w0,lerp(w0,w1,.57),w1,lerp(w1,w2,.53),w2-.008],
      [w2+.008,lerp(w2,w3,.60),w3,lerp(w3,kink,.55),kink]];
   for(const set of sets){
     const n=set.length, pos=[],idx=[];
     for(let j=0;j<n;j++){
       const t=set[j],lo=lower(t),hi=upper(t);
       pos.push(...lo,...hi);
       if(j){const q=j*2;idx.push(q-2,q,q+1,q-2,q+1,q-1);}
     }
     parts.push(shell(pos,idx,materials.blackGlass,'side-quarter-shape'));
     parts.push(linePath(set.map(lower),.018,.014,materials.gasket),linePath(set.map(upper),.018,.016,paint));
   }
   parts.push(makeRod(lower(w0),topSide(w1,sign),.046,.029,paint),
     makeRod(lower(w2),upper(w2),c.id==='priora'?.074:.052,.035,materials.trim),
     ...(c.id==='e34'?[]:[makeRod(upper(w3),lower(w4),.088,.039,paint)]));
 }
 materials.tint.side=materials.blackGlass.side=T.DoubleSide;
 return new T.Group().add(...parts);
}

const assemblyLights={
 priora:{
  front:[[.39,.718],[.84,.821],[.985,.836],[.991,.777],[.904,.708],[.764,.663],[.468,.659]],
  drl:[[.433,.692],[.868,.754],[.924,.761],[.883,.715],[.734,.681],[.479,.666]],
  tail:[[.44,.855],[.751,.903],[.959,.913],[.986,.843],[.945,.755],[.709,.741],[.468,.795]],
 },
 f90:{
  front:[[.475,.797],[.723,.830],[.985,.880],[.997,.841],[.969,.794],[.706,.745],[.519,.748]],
  drl:[[.503,.785],[.589,.766],[.669,.770],[.704,.788],[.696,.798],[.596,.786],[.520,.793]],
  tail:[[.316,.867],[.631,.885],[.956,.917],[.986,.876],[.957,.814],[.606,.800],[.337,.811]],
 },
 jzx100:{
  front:[[.366,.761],[.672,.787],[.990,.825],[.992,.769],[.953,.707],[.410,.705]],
  drl:[[.413,.761],[.897,.795],[.917,.740],[.887,.722],[.429,.722]],
  tail:[[.275,.838],[.612,.856],[.957,.875],[.989,.827],[.955,.765],[.311,.753]],
 },
 w212:{
  front:[[.437,.804],[.691,.844],[.978,.889],[.995,.852],[.947,.790],[.768,.763],[.482,.757]],
  drl:[[.471,.801],[.598,.787],[.789,.803],[.946,.855],[.963,.851],[.917,.818],[.796,.786],[.508,.774]],
  tail:[[.368,.879],[.778,.913],[.970,.915],[.991,.871],[.930,.804],[.625,.786],[.392,.817]],
 },
};
function fasciaShoulder(c,z){
 const distance=Math.min(z-c.frontZ,c.rearZ-z);
 return c.design.shoulder*(.28+.72*easing(distance/.47));
}
function facePt(c,frac,y,dir,layer=.010){
 const front=dir<0,z=front?c.frontZ:c.rearZ;
 const row=front?c.design.body[0]:c.design.body.at(-1),u=clip(frac,-.998,.998);
 const bodyWidth=c.width*.5*row[1];
 // The skin's farthest front/rear point is in the center. All lights lie on
 // the same mildly swept face, so drawing a taller lens cannot jump onto the hood.
 const px=u*bodyWidth*.967;
 const top=surfaceTop(c,row[3],u,z);
 const py=clip(y,row[2]+.017,top-.004);
 const xx=c.id==='priora'?u*lerp(bodyWidth*.977,Math.abs(sideAt(c,1,z,py)[0]),easing((Math.abs(u)-.65)/.35)):px;
 return [xx,py,clip(sweptAt(c,z,Math.abs(u))+(c.id==='w212'?w212Depth(py,u,front):c.id==='e34'?e34Inset(py,u,front):c.id==='f90'?f90FasciaDepth(py,u,front):c.id==='jzx100'?jzx100FasciaDepth(py,u,front):c.id==='priora'?prioraFasciaDepth(py,u,front):0)+(front?-layer:layer),c.frontZ+.0005,c.rearZ-.0005)];
}
function facade(c,shape,dir,mat,side=1,gap=.008){
 const geometry=[],idx=[],n=shape.length;
 const project=([frac,y])=>facePt(c,frac*side,y,dir,gap);
 const center=shape.reduce((a,[x,y])=>[a[0]+x/n,a[1]+y/n],[0,0]);geometry.push(...project(center));
 for(let j=0;j<n;j++){
   const a=shape[j],b=shape[(j+1)%n];
   geometry.push(...project(a),...project([lerp(a[0],b[0],.5),lerp(a[1],b[1],.5)]));
 }
 for(let j=0;j<n*2;j++)idx.push(0,j+1,(j+1)%(n*2)+1);
 mat.side=T.DoubleSide;mat.polygonOffset=true;mat.polygonOffsetFactor=-1;mat.polygonOffsetUnits=-1;
 return shell(geometry,idx,mat,'skin-bound-fascia');
}
const lens=(base,emit)=>m(base,.29,.26,emit);
function ellipse(cx,cy,rx,ry,n=25){
 return Array.from({length:n},(_,i)=>{const a=i*TAU/n;return [cx+rx*Math.cos(a),cy+ry*Math.sin(a)];});
}
function fascia(c,paint){
 const items=[],w=c.width*.5;
 const frosted=lens(0xb4bdba,0xffefcf), dRL=lens(c.id==='e34'?0xe9ddd0:0xc2d7d9,c.id==='e34'?0xffd0a6:0xe9f9ff);
 const red=lens(0xa32a33,0xea1728),amber=lens(0xba692d,0xc0580a);
 const edge=(x,y,dir,layer=.014)=>facePt(c,x,y,dir,layer);
 const roundRect=(x,y,r,s)=>[[x-r*.93,y-s],[x+r*.86,y-s],[x+r,y-s*.65],[x+r,y+s*.68],[x+r*.85,y+s],[x-r*.9,y+s],[x-r,y+s*.60],[x-r,y-s*.54]];
 const bands={
  e34:{gg:.709,grR:.119,grY:.078,lower:.402,side:.590,sideY:.391,r:.251,rr:.049,rearY:.592},
  priora:{gg:.620,grR:.284,grY:.060,lower:.416,side:.668,sideY:.417,r:.190,rr:.060,rearY:.613},
  f90:{gg:.705,grR:.194,grY:.062,lower:.436,side:.692,sideY:.430,r:.237,rr:.090,rearY:.613},
  jzx100:{gg:.698,grR:.326,grY:.054,lower:.415,side:.697,sideY:.430,r:.184,rr:.054,rearY:.653},
  w212:{gg:.705,grR:.353,grY:.082,lower:.393,side:.723,sideY:.407,r:.223,rr:.075,rearY:.639},
 }[c.id];
 for(const d of [-1,1]){
   if(c.id==='e34'){
     items.push(facade(c,roundRect(.670,.755,.312,.067),-1,materials.trim,d));
     for(const cx of [.515,.736]){
       items.push(facade(c,ellipse(cx,.755,.099,.063),-1,materials.chrome,d,.013),
         facade(c,ellipse(cx,.755,.082,.054),-1,frosted,d,.015),
         facade(c,ellipse(cx,.755,cx>.6?.060:.041,cx>.6?.047:.037),-1,dRL,d,.023));
     }
     items.push(facade(c,roundRect(.929,.750,.039,.037),-1,amber,d,.013));
     items.push(facade(c,roundRect(.684,.747,.260,.064),1,red,d,.014),
       facade(c,roundRect(.736,.771,.160,.017),1,amber,d,.018));
   }else{
     const lamp=assemblyLights[c.id];
     const backing=c.id==='jzx100'?materials.chrome:materials.trim;
     items.push(facade(c,lamp.front,-1,backing,d),facade(c,lamp.drl,-1,c.id==='jzx100'?frosted:dRL,d,.021),
       facade(c,lamp.tail,1,red,d,.014));
     if(c.id==='f90'){
       items.push(facade(c,[[.711,.805],[.818,.802],[.931,.824],[.968,.845],[.940,.849],[.832,.827],[.730,.826]],-1,dRL,d,.024));
       items.push(facade(c,[[.379,.853],[.628,.860],[.933,.881],[.953,.864],[.673,.835],[.405,.834]],1,red,d,.023));
     }
     if(c.id==='priora'||c.id==='jzx100'){
       items.push(facade(c,c.id==='priora'?[[.861,.791],[.982,.830],[.972,.775],[.889,.754]]:roundRect(.951,.766,.032,.029),-1,amber,d,.023));
     }
     const rearClear=c.id==='jzx100'?roundRect(.475,.805,.151,.018):roundRect(.707,.832,.171,.016);
     items.push(facade(c,rearClear,1,materials.chrome,d,.024));
   }
   const side=roundRect(bands.side,bands.sideY,bands.r,bands.rr);
   items.push(facade(c,side,-1,materials.gasket,d,.012));
   for(let j=0;j<(c.id==='e34'?2:3);j++){
     const y=bands.sideY-bands.rr*.53+j*bands.rr*.53;
     items.push(linePath([edge((bands.side-bands.r*.83)*d,y,-1,.020),
       edge(bands.side*d,y,-1,.020),edge((bands.side+bands.r*.79)*d,y,-1,.021)],.012,.013,materials.depth));
   }
   if(c.id==='e34'||c.id==='f90'){
     const x=c.id==='e34'?.158:.228;
     items.push(facade(c,roundRect(x,bands.gg,bands.grR,bands.grY),-1,materials.chrome,d,.011),
       facade(c,roundRect(x,bands.gg,bands.grR*.84,bands.grY*.84),-1,materials.gasket,d,.017));
     for(let j=-2;j<=2;j++){
       const zc=(x+j*bands.grR*.30)*d;
       items.push(makeRod(edge(zc,bands.gg-bands.grY*.69,-1,.025),edge(zc,bands.gg+bands.grY*.71,-1,.025),.012,.009,materials.depth));
     }
   }
   const outlets=c.id==='f90'||c.id==='w212'?2:1;
   for(let j=0;j<outlets;j++){
     const xx=(c.id==='jzx100'?0.70:(outlets===2?.75:.62))+j*.099;
     if(c.id==='priora'&&d>0)continue;
     items.push(facade(c,roundRect(xx,c.id==='e34'?.367:.391,.049,.026),1,materials.chrome,d,.010),
       facade(c,roundRect(xx,c.id==='e34'?.367:.391,.036,.018),1,materials.gasket,d,.020));
   }
 }
 if(c.id!=='e34'&&c.id!=='f90'){
   items.push(facade(c,roundRect(0,bands.gg,bands.grR,bands.grY),-1,materials.trim,1,.012));
   for(let j=-1;j<=1;j++){
     const y=bands.gg+j*bands.grY*.48;
     items.push(linePath([edge(-bands.grR*.89,y,-1,.019),edge(0,y,-1,.019),edge(bands.grR*.89,y,-1,.019)],c.id==='w212'?.016:.011,.006,materials.chrome));
   }
 }
 items.push(facade(c,roundRect(0,bands.lower,.342,.050),-1,materials.trim,1,.012),
   facade(c,roundRect(0,bands.rearY,.196,.040),1,materials.plate,1,.012),
   facade(c,roundRect(0,c.id==='e34'?.526:.570,.189,.041),-1,materials.plate,1,.012));
 if(c.id==='jzx100'){
   items.push(facade(c,roundRect(0,.808,.333,.032),1,red,1,.012));
 } 
 if(c.id==='f90'||c.id==='w212'){
   items.push(facade(c,roundRect(0,.354,.572,.025),1,materials.gasket,1,.014));
 }
 return {items,glow:[frosted,dRL],tail:red};
}

const tyreGeos=new Map();
function wheelTyre(radius,width,segments=40){
 const id=radius+':'+width+':'+segments;
 if(!tyreGeos.has(id)){
   const items=[[.75,-.51],[.87,-.51],[.947,-.475],[.984,-.39],[1,-.24],[1,.24],[.984,.39],[.947,.475],[.87,.51],[.75,.51],[.75,-.51]];
   tyreGeos.set(id,new T.LatheGeometry(items.map(([r,a])=>new T.Vector2(radius*r,width*a)),segments));
 }
 return tyreGeos.get(id);
}
function wheels(c){
 const g=new T.Group(),out=[];
 const kind=c.design.rim,spokes={basket:10,six:6,'priora-cover':6,split:5,five:5,multispoke:9,'directional-five':5}[kind];
 for(const side of [-1,1])for(const front of [true,false]){
   const tyreSpec=c.tyres[front?0:1],radius=tyreRadius(tyreSpec),width=tyreSpec[0]/1000;
   const rad=tyreSpec[2]*.0254*.5,track=front?c.frontTrack:c.rearTrack;
   const z=(front?-1:1)*c.wheelbase*.5;
   const hub=new T.Group(),tire=new T.Group();hub.position.set(side*track*.5,radius,z);tire.rotation.z=Math.PI*.5;
   const a=mesh(wheelTyre(radius,width,c.id==='w212'?32:c.id==='e34'?34:40),materials.rubber);a.castShadow=true;tire.add(a);
   const end=-side*(width*.498-.007),dish=c.design.dish;
   const rimParts=[],style=c.id==='e34'?materials.rim:c.id==='jzx100'?materials.chrome:materials.rim;
   const lip=mesh(new T.LatheGeometry([new T.Vector2(rad*.93,end-side*.012),new T.Vector2(rad,end-side*.012),
     new T.Vector2(rad,end+side*.015),new T.Vector2(rad*.929,end+side*.025)],36),materials.chrome);
   rimParts.push(lip);
   const backing=mesh(capGeo,materials.trim,0,end+side*dish,0);backing.scale.set(rad*.957,.022,rad*.957);rimParts.push(backing);
   const rotor=mesh(new T.RingGeometry(rad*.32,rad*.76,35),materials.depth,0,end+side*dish*.75,0);rotor.rotation.x=side<0?-Math.PI*.5:Math.PI*.5;rimParts.push(rotor);
   rimParts.push(block(rad*.20,.025,rad*.44,rad*.63,end+side*dish*.57,0,c.id==='priora'?materials.depth:materials.brake));
   for(let i=0;i<spokes;i++){
     const a=i*TAU/spokes;
     const radAt=(r,angle,y)=>[Math.sin(angle)*r,y,Math.cos(angle)*r];
     if(kind==='priora-cover'){
       // Stock-style 14-inch pressed cover, flat hub and six rounded scalloped openings;
       // the holes are real gaps, not black shapes painted on a flat silver disc.
       const pts=[],ix=[];
       for(let j=0;j<=8;j++){
         const t=j/8,phase=a+(t-.5)*Math.PI*2/spokes,opening=Math.sin(Math.PI*t)**1.55;
         const ri=.86-.32*opening,ro=.93;
         pts.push(...radAt(rad*ri,phase,end-side*(.006+.010*(1-ri))),...radAt(rad*ro,phase,end+side*.003));
         if(j){let q=2*j;ix.push(q-2,q,q+1,q-2,q+1,q-1);}
       }
       const built=prioraWheelCover;
       rimParts.push(shell(pts,ix,built,'2170-round-cover-edge'));
       const q=[...radAt(rad*.28,a-.35,end-side*.013),...radAt(rad*.28,a+.35,end-side*.013),
         ...radAt(rad*.91,a+.123,end+side*.002),...radAt(rad*.91,a-.123,end+side*.002)];
       rimParts.push(shell(q,[0,1,2,0,2,3],built,'2170-stamped-rib'));
     }else if(kind==='directional-five'){
       const f=(r,phase,axial)=>radAt(rad*r,a+side*phase,end+side*axial),p=[
         ...f(.244,-.30,.006),...f(.254,.23,.004),...f(.508,.263,.011),...f(.944,.386,.011),
         ...f(.949,.064,.012),...f(.716,-.099,.010),...f(.414,-.313,.003),
       ];
       // The five sweeping cast blades are original geometry; material is shared below.
       style.side=T.DoubleSide;
       rimParts.push(shell(p,[0,1,2,0,2,6,6,2,5,2,3,4,2,4,5],style,'directional-spoke'));
     }else if(kind==='split'||kind==='basket'){
       const mid=radAt(rad*.47,a,end+side*dish*.23);
       rimParts.push(makeRod(radAt(rad*.22,a,end),mid,rad*.105,.015,style),
         makeRod(mid,radAt(rad*.909,a+.14,end+side*.008),rad*.072,.014,style),
         makeRod(mid,radAt(rad*.909,a-.14,end+side*.008),rad*.072,.014,style));
     }else{
       const a0=radAt(rad*.23,a,end), b=radAt(rad*.92,a+(.05*side),end+side*.005);
       rimParts.push(makeRod(a0,b,rad*(kind==='five'?.21:kind==='six'?.15:.102),.016,style));
     }
   }
   const cap=mesh(capGeo,style,0,end-side*.009,0);const capRatio=kind==='priora-cover'?.32:.238;cap.scale.set(rad*capRatio,.021,rad*capRatio);rimParts.push(cap);
   const bolts=kind==='priora-cover'?4:5;
   for(let j=0;j<bolts;j++){
     const a=j*TAU/bolts;
     const bolt=mesh(capGeo,materials.depth,Math.cos(a)*rad*.172,end-side*.023,Math.sin(a)*rad*.172);
     bolt.scale.set(.008,.010,.008);rimParts.push(bolt);
   }
   tire.add(pack(rimParts,'factory-rim'));
   hub.add(tire);g.add(hub);out.push({hub,tire,front,angle:0,rimRadius:rad,faceOffset:end,tyreRadius:radius});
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
 const spec=EXTERIOR_SPECS[id];
 if(!spec)throw new RangeError('Unknown vehicle geometry');
 const c={...spec,design:style[id]};
 const car=new T.Group(), paint=vehiclePaint(0xa6a6a6), roll=wheels(c);
 const front=id==='w212'?w212Fascia(c,paint,{facePt,sideAt,sweptAt,linePath,shell}):id==='e34'?e34Fascia(c,paint,{facade,facePt,sideAt,sweptAt,shell,linePath,makeRod,mesh}):
   id==='f90'?f90Fascia(c,paint,{facade,facePt,linePath,makeRod,mesh}):
   id==='jzx100'?jzx100Fascia(c,paint,{facade,facePt,linePath,mesh}):
   id==='priora'?prioraFascia(c,paint,{facade,facePt,linePath,shell,sideAt,sweptAt,materials}):fascia(c,paint);
 const {o,ends}=bodyGeometry(c,paint);
 const greenhouseMesh=id==='w212'?w212Greenhouse(c,paint,{zAt,shapeAt,profileAt,shell,linePath,tint:materials.tint,blackGlass:materials.blackGlass}):id==='priora'?prioraGreenhouse(c,paint,{zAt,shapeAt,shell,linePath,profileAt,tint:materials.tint,blackGlass:materials.blackGlass}):greenhouse(c,paint);
 const details=archesAndSides(c,paint);
 if(id==='priora')details.add(prioraPanelDetails(c,paint,{zAt,sideAt,sweptAt,topPoint,shell,linePath,block},front.signals));
 if(id==='w212')details.add(w212Panels(c,paint,{zAt,sideAt,sweptAt,topPoint,shell,linePath}));
 if(id==='e34')details.add(e34PanelDetails(c,paint,{shapeAt,sideAt,zAt,topPoint,shell,linePath,block}));
 if(id==='f90')details.add(f90PanelDetails(c,paint,{shapeAt,sideAt,zAt,topPoint,shell,linePath,block}));
 if(id==='jzx100')details.add(jzx100PanelDetails(c,paint,{shapeAt,sideAt,zAt,topPoint,shell,linePath,block},front.signals));
 const body=pack([o,ends,greenhouseMesh],'dimensioned-shell');
 const shellBounds=new T.Box3().setFromObject(body,true);
 const shellSize=shellBounds.getSize(new T.Vector3());
 const trim=pack([details,...front.items],'trim-details');
 trim.traverse(a=>{
   if(!a.isMesh)return;
   const p=a.geometry.getAttribute('position');
   for(let j=0;j<p.count;j++)p.setZ(j,clip(p.getZ(j),c.frontZ+.0003,c.rearZ-.0003));
   a.geometry.computeVertexNormals();
 });
 car.add(body,trim,roll.mesh);car.name=id+'-exterior';
 const dimensions={length:shellSize.z,width:shellSize.x,height:shellBounds.max.y,
   wheelbase:(roll.wheels[1].hub.position.z-roll.wheels[0].hub.position.z),
   frontTrack:Math.abs(roll.wheels[2].hub.position.x-roll.wheels[0].hub.position.x),
   rearTrack:Math.abs(roll.wheels[3].hub.position.x-roll.wheels[1].hub.position.x)};
 // Anchor the bonnet view above this body's own nose, behind the front trim.
 const hoodMount=Object.freeze({y:topPoint(c,c.frontZ+.07,0)[1]+.44,z:c.frontZ+.98});
 return {hoodMount,car,wheels:roll.wheels,paint,lamps:front.glow,tail:front.tail,signalLenses:front.signals?[front.signals]:[],spec,dimensions,reference:id==='w212'?W212_EXT_REFERENCES:id==='priora'?PRIORA_EXT_REFERENCES:id==='e34'?E34_EXT_REFERENCES:id==='f90'?F90_EXT_REFERENCES:id==='jzx100'?JZX100_EXT_REFERENCES:null,lightX:c.width*.36,lightY:.747,lightZ:c.frontZ};
}
