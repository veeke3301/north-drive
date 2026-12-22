import {makeSignalLenses,signalLens} from './turn-signals.js';
import * as T from 'three';

/** Original low-poly geometry, visually compared with BMW's 2017 launch photographs. */
export const F90_EXT_REFERENCES=Object.freeze({
 article:'https://www.press.bmwgroup.com/global/article/detail/T0273540EN/the-new-bmw-m5',
 front:'P90286977', side:'P90286990', rear:'P90286920', interior:'P90287011',
});

const material=(color,metalness=.1,roughness=.45,glow=0)=>{
 return new T.MeshStandardMaterial({color,metalness,roughness,emissive:glow,emissiveIntensity:0,side:T.DoubleSide});
};
const dark=material(0x171b21,.24,.52),opening=material(0x090d12,.04,.68);
const meshDark=material(0x303743,.33,.52), satin=material(0xb7c5cc,.75,.30);
const rail=material(0x222932,.46,.36), clear=material(0x8eabb8,.35,.32);
const skirt=material(0x26303b,.28,.44), smoked=material(0x31343b,.32,.45);
const plate=material(0xd0d5d9,.08,.54);
const pts=(x,y,w,h,n=24)=>Array.from({length:n},(_,i)=>{
 const t=i*Math.PI*2/n;return [x+w*Math.cos(t),y+h*Math.sin(t)];
});
const outline=(path)=>[...path,path[0]];
const inset=(poly,sx,sy)=>{
 const n=poly.length;
 const cx=poly.reduce((sum,p)=>sum+p[0],0)/n,cy=poly.reduce((sum,p)=>sum+p[1],0)/n;
 return poly.map(([x,y])=>[cx+(x-cx)*sx,cy+(y-cy)*sy]);
};
const kidney=[[.027,.728],[.040,.708],[.329,.703],[.410,.723],[.438,.761],[.444,.797],[.409,.821],[.314,.829],[.082,.828],[.036,.811]];
const head=[[.435,.762],[.456,.719],[.695,.727],[.931,.757],[.986,.787],[.980,.811],[.918,.817],[.727,.810],[.498,.797]];
const scoop=[[.585,.386],[.841,.380],[.917,.402],[.960,.463],[.961,.547],[.921,.570],[.684,.550],[.608,.511]];
const mouth=[[-.508,.437],[-.390,.354],[-.312,.345],[.312,.345],[.390,.354],[.508,.437],[.508,.493],[.379,.524],[-.379,.524],[-.508,.493]];
const tail=[[.198,.782],[.220,.748],[.439,.742],[.696,.743],[.886,.764],[.984,.792],[.979,.830],[.877,.835],[.685,.821],[.454,.804],[.245,.807]];
const diffuser=[[-.955,.399],[-.840,.389],[-.553,.380],[-.380,.359],[-.300,.345],[.300,.345],[.380,.359],[.553,.380],[.840,.389],[.955,.399],[.937,.470],[.755,.459],[.562,.450],[.356,.451],[-.356,.451],[-.562,.450],[-.755,.459],[-.937,.470]];
const recess=(frac)=>Math.min(1,Math.max(0,(1-Math.abs(frac))*8));
const smooth=(x)=>{const a=Math.max(0,Math.min(x,1));return a*a*(3-2*a);};

export function f90FasciaDepth(y,u,front){
 const fade=recess(u);
 if(front){
   const intake=1-smooth((y-.55)/.12);
   const upper=smooth((y-.67)/.05)*(1-smooth((y-.81)/.042));
   return fade*(.036+.012*intake+.022*upper);
 }
 return -fade*(.031+.009*(1-smooth((y-.45)/.15)));
}

export function f90Fascia(c,paint,{facade,facePt,linePath,makeRod,mesh}){
 const items=[],signals=makeSignalLenses();
 const led=material(0xd1e8ec,.21,.24,0xe7fbff);
 const mainBeam=material(0x536d82,.43,.28,0xdcf1ff);
 const tailRed=material(0x941b29,.32,.32,0xc80d20);
 const guide=material(0xa92436,.28,.29,0xfa283b);
 const reverse=material(0x979fae,.44,.33);
 const add=(poly,d,mat,s=1,gap=.008)=>items.push(facade(c,poly,d,mat,s,gap));
 const line=(poly,d,mat,s=1,gap=.012,w=.008,h=.008)=>
   items.push(linePath(poly.map(([u,y])=>facePt(c,u*s,y,d,gap)),w,h,mat));

 add(mouth,-1,opening,1,.009);line(outline(mouth),-1,skirt,1,.010,.018,.010);
 // Small diamond texture implied with staggered short lines rather than heavy mesh.
 for(let row=0;row<6;row++){
   const y=.365+row*.023, span=[.362,.397,.436,.469,.476,.455][row];
   line([[-span,y],[-span*.55,y],[0,y],[span*.55,y],[span,y]],-1,meshDark,1,.013,.005,.004);
   for(let j=0;j<7&&row%2===0;j++){
     const x=-span+(j+.60)*(2*span/7);
     line([[x,y-.007],[x+.013,y+.009]],-1,rail,1,.016,.004,.004);
   }
 }
 add([[-.193,.569],[.193,.569],[.201,.621],[.193,.634],[-.193,.634],[-.201,.621]],-1,dark,1,.009);
 add([[-.173,.578],[.173,.578],[.173,.626],[-.173,.626]],-1,plate,1,.013);
 add(diffuser,1,opening,1,.009);line(outline(diffuser),1,skirt,1,.011,.014,.010);
 add([[-.222,.563],[.222,.563],[.243,.684],[-.243,.684]],1,smoked,1,.010);
 add([[-.185,.582],[.185,.582],[.185,.636],[-.185,.636]],1,plate,1,.015);
 // Rear diffuser strakes are actual fins over the dark undertray.
 for(const x of [-.397,-.245,-.108,.108,.245,.397]){
   const [px,y,z]=facePt(c,x,.405,1,.014);
   const fin=new T.BoxGeometry(.016,.052,.086);
   const out=mesh(fin,skirt,px,y-.007,z-.018);out.rotation.x=-.26;items.push(out);
 }

 for(const s of [-1,1]){
   add(kidney,-1,satin,s,.009);add(inset(kidney,.915,.80),-1,opening,s,.014);
   for(let i=0;i<10;i++){
     const x=.067+i*.035, top=(i>7?.803:.813)-(i===9?.011:0);
     const low=.721+(i>6?(i-6)*.005:0);
     line([[x,low],[x+.002,(top+low)/2],[x,top]],-1,i===3||i===7?meshDark:rail,s,.019,.011,.006);
   }
   add(head,-1,dark,s,.009);line(outline(head),-1,clear,s,.011,.006,.007);
   for(const [x,y,w,h] of [[.570,.759,.078,.022],[.822,.776,.092,.024]]){
     const u=(p)=>[x+p[0]*w,y+p[1]*h];
     add([[-.74,-.53],[.64,-.51],[.83,.38],[.55,.65],[-.64,.52],[-.82,.05]].map(u),-1,mainBeam,s,.014);
     // Twin angular U-shaped LED light guides; deliberately separate from lenses.
     line([[-.92,.48],[-.90,-.27],[-.61,-.94],[.30,-.95],[.81,-.49],[.99,.23]].map(u),-1,led,s,.020,.012,.008);
   }
   line([[.482,.792],[.694,.800],[.878,.812],[.958,.813]],-1,clear,s,.021,.006,.005);
   line([[.693,.802],[.779,.807],[.876,.814],[.947,.816]],-1,signalLens(signals,s),s,.028,.010,.008);
   add(scoop,-1,opening,s,.009);line(outline(scoop),-1,skirt,s,.012,.016,.010);
   for(let j=0;j<5;j++){
     const y=.401+j*.031,x=.608+j*.015;
     line([[x,y],[.766,y+.005],[.890+j*.009,y+.009]],-1,meshDark,s,.015,.006,.005);
   }
   line([[.545,.549],[.622,.572],[.762,.597],[.919,.595]],-1,paint,s,.012,.024,.016);

   add(tail,1,dark,s,.009);add(inset(tail,.981,.893),1,tailRed,s,.015);
   // Upper/lower light guides cross a narrow shut line between lid and quarter.
   for(const y of [.779,.796]){
     line([[.232,y],[.441,y-.003],[.650,y-.002],[.842,y+.014],[.946,y+.019]],1,guide,s,.020,.010,.009);
   }
   line([[.728,.753],[.724,.777],[.714,.802],[.712,.818]],1,dark,s,.024,.006,.006);
   line([[.293,.753],[.476,.750],[.599,.755]],1,reverse,s,.021,.006,.005);
   line([[.616,.807],[.705,.819],[.824,.827],[.928,.827]],1,signalLens(signals,s),s,.025,.010,.008);
   line([[.923,.487],[.946,.520],[.952,.557]],1,tailRed,s,.014,.011,.008);

   // Four circular outlets with short cylindrical sleeves and a dark bore.
   for(const [x,y,r] of [[.686,.381,.043],[.802,.381,.043]]){
     const [px,,z]=facePt(c,x*s,y,1,.017);
     const sleeve=new T.CylinderGeometry(r,r*.95,.075,22,1,true);
     const pipe=mesh(sleeve,satin,px,y,z-.028);pipe.rotation.x=Math.PI/2;satin.side=T.DoubleSide;
     items.push(pipe);
     add(pts(x,y,.044/.865,.040),1,dark,s,.020);
     line(outline(pts(x,y,.044/.865,.041)),1,satin,s,.023,.009,.009);
   }
 }
 return {items,glow:[mainBeam,led],tail:guide,signals};
}

export function f90PanelDetails(c,paint,{shapeAt,sideAt,zAt,topPoint,shell,linePath,block}){
 const parts=[];
 const top=(t,u,dy=.004)=>{const [x,y,z]=topPoint(c,zAt(c,t),u);return [x,y+dy,z];};
 for(const s of [-1,1]){
   // Hood shutline tracks the edge of the fender; twin long hood ridges.
   parts.push(linePath([[ -.464,.87],[ -.392,.835],[ -.311,.811],[ -.234,.788]].map(([t,u])=>top(t,u*s)),.005,.004,dark));
   parts.push(linePath([[ -.475,.63],[ -.430,.58],[ -.346,.53],[ -.260,.58]].map(([t,u])=>top(t,u*s,.004)),.011,.005,paint));
   const side=(t,y,add=.007)=>sideAt(c,s,zAt(c,t),y,add);
   const shoulder=[];
   for(let i=0;i<19;i++){const t=-.183+i*.603/18,z=zAt(c,t),[,,hi]=shapeAt(c,z);shoulder.push(side(t,hi-.169));}
   parts.push(linePath(shoulder,.011,.007,paint));
   const rocker=[[-.196,.286],[-.144,.271],[.035,.255],[.174,.264],[.212,.296]].map(([t,y])=>side(t,y,.014));
   parts.push(linePath(rocker,.029,.015,skirt),linePath(rocker.map(p=>[p[0],p[1]+.026,p[2]]),.016,.010,paint));

   // Behind the front arch: short black gill, inset chrome edge.
   const gill=[[-.176,.726],[-.128,.756],[-.065,.762],[-.065,.745],[-.129,.733],[-.166,.703]].map(([t,y])=>side(t,y,.010));
   parts.push(shell(gill.flat(),[0,1,5,1,2,3,1,3,4,1,4,5],opening,'f90-fender-gill'));
   parts.push(linePath(gill.slice(0,4),.010,.007,satin));

   // Boot lid seam and shallow trailing-edge trunk lip.
   parts.push(linePath([[.353,.773],[.406,.747],[.466,.722],[.485,.691]].map(([t,u])=>top(t,u*s)),.007,.005,dark));
 }
 const spoiler=[];
 for(let i=0;i<=12;i++)spoiler.push(top(.471,(i-6)/6*.810,.014));
 parts.push(linePath(spoiler,.031,.013,paint));
 return new T.Group().add(...parts);
}
