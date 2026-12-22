import {makeSignalLenses,signalLens} from './turn-signals.js';
import * as T from 'three';

/** Facelift GF-JZX100 Tourer V, built in original geometry from visual references. */
export const JZX100_EXT_REFERENCES=Object.freeze({
 article:'https://toyota.jp/ucar/catalog/brand-TOYOTA/car-MARK_II/199808/1001166/',
 front:'https://commons.wikimedia.org/wiki/File:JZX100_Toyota_Mark_II.jpg',
 rear:'https://commons.wikimedia.org/wiki/File:Toyota_MARK_II_2.0_Grande_REGALIA_(X100)_rear.JPG',
 interior:'https://commons.wikimedia.org/wiki/File:Toyota_Mark_II_Tourer_V_(JZX100)_Interior.jpg',
});

const material=(color,metalness=.1,roughness=.45,glow=0)=>
 new T.MeshStandardMaterial({color,metalness,roughness,emissive:glow,emissiveIntensity:0,side:T.DoubleSide});
const rubber=material(0x161b20,.10,.53),voids=material(0x090d11,.04,.64);
const chrome=material(0xb9c4cb,.72,.24),reflector=material(0x9aaab6,.49,.28);
const grey=material(0x404b56,.18,.43),plate=material(0xd3dadb,.03,.54);
const amber=material(0xb66a32,.20,.36),reverse=material(0xacb9bc,.34,.30);
const tailLens=material(0x841d2b,.29,.34);
const smooth=(x)=>{const a=Math.max(0,Math.min(x,1));return a*a*(3-2*a);};
const close=(p)=>[...p,p[0]];
export function jzx100FasciaDepth(y,u,front){
 const fade=Math.min(1,Math.max(0,(1-Math.abs(u))*7));
 if(front) return fade*(.020+.025*(1-smooth((y-.464)/.077))+.011*smooth((y-.676)/.073));
 return -fade*(.021+.019*(1-smooth((y-.463)/.125)));
}
export function jzx100Fascia(c,paint,{facade,facePt,linePath,mesh}){
 const items=[],signals=makeSignalLenses(amber);
 const beam=material(0xb6c1ca,.41,.26,0xdbeeff);
 const tail=material(0x942837,.24,.31,0xc11432);
 const add=(p,d,m,s=1,z=.008)=>items.push(facade(c,p,d,m,s,z));
 const line=(p,d,m,s=1,z=.014,w=.008,h=.006)=>
  items.push(linePath(p.map(([u,y])=>facePt(c,u*s,y,d,z)),w,h,m));
 const grille=[[-.322,.769],[-.275,.700],[-.217,.691],[.217,.691],[.275,.700],[.322,.769],[.296,.781],[-.296,.781]];
 const inside=[[-.291,.765],[-.252,.710],[-.202,.703],[.202,.703],[.252,.710],[.291,.765]];
 add(grille,-1,chrome);add(inside,-1,voids,1,.013);
 for(let i=0;i<5;i++){
  const y=.708+i*.010,x=.213+i*.017;
  line([[-x,y],[-x*.52,y+.002],[0,y+.004],[x*.52,y+.002],[x,y]],-1,grey,1,.016,.005,.006);
 }
 add([[-.030,.761],[.030,.761],[.020,.735],[0,.726],[-.020,.735]],-1,chrome,1,.019);
 add([[-.016,.756],[.016,.756],[.010,.737],[0,.732],[-.010,.737]],-1,rubber,1,.023);
 const mouth=[[-.616,.438],[-.515,.379],[-.435,.364],[.435,.364],[.515,.379],[.616,.438],[.560,.470],[-.560,.470]];
 add(mouth,-1,voids);
 for(let i=0;i<4;i++){const y=.380+i*.019,x=.445+i*.042;line([[-x,y],[-x*.45,y],[0,y+.003],[x*.45,y],[x,y]],-1,grey,1,.013,.007,.006);}
 line([[-.92,.557],[-.51,.549],[0,.545],[.51,.549],[.92,.557]],-1,rubber,1,.013,.010,.007);
 const frontPlate=[[-.173,.471],[.173,.471],[.173,.529],[-.173,.529]];
 line(close(frontPlate),-1,rubber,1,.012,.012,.008);add(frontPlate,-1,plate,1,.019);
 add([[-.224,.401],[.224,.401],[.247,.567],[-.247,.567]],1,grey);
 add([[-.167,.436],[.167,.436],[.167,.508],[-.167,.508]],1,plate,1,.016);
 line([[-.965,.558],[-.557,.553],[0,.555],[.557,.553],[.965,.558]],1,paint,1,.013,.017,.007);
 line([[-.482,.720],[-.192,.718],[0,.719],[.192,.718],[.482,.720]],1,tailLens,1,.013,.028,.008);
 line([[-.479,.707],[-.202,.706],[0,.707],[.202,.706],[.479,.707]],1,reverse,1,.018,.009,.005);
 const lamp=[[.304,.700],[.346,.682],[.792,.679],[.946,.687],[.990,.708],[.969,.742],[.882,.766],[.377,.767]];
 const corner=[[.794,.690],[.927,.695],[.971,.711],[.951,.736],[.879,.752],[.833,.749]];
 const stop=[[.248,.739],[.269,.686],[.655,.690],[.915,.698],[.983,.716],[.974,.765],[.890,.775],[.562,.766],[.279,.768]];
 for(const s of [-1,1]){
  add(lamp,-1,rubber,s);line(close(lamp),-1,reflector,s,.013,.007,.006);
  add([[.342,.705],[.431,.693],[.786,.692],[.838,.735],[.827,.754],[.396,.753]],-1,beam,s,.014);
  for(const x of [.422,.531,.652,.762])line([[x,.697],[x+.013,.724],[x+.007,.749]],-1,reflector,s,.019,.008,.006);
  add(corner,-1,signalLens(signals,s),s,.021);
  line([[.824,.728],[.884,.727],[.933,.722],[.956,.714]],-1,reverse,s,.025,.004,.004);
  add([[.655,.461],[.688,.431],[.875,.438],[.942,.459],[.905,.476],[.700,.479]],-1,rubber,s);
  add([[.680,.462],[.712,.442],[.864,.448],[.921,.462],[.872,.471],[.710,.473]],-1,signalLens(signals,s),s,.014);
  const lens=[[.268,.737],[.282,.704],[.653,.704],[.909,.714],[.967,.724],[.959,.755],[.879,.762],[.560,.752],[.294,.756]];
  add(stop,1,rubber,s);add(lens,1,tailLens,s,.015);
  add([[.272,.735],[.655,.730],[.898,.738],[.962,.752],[.877,.764],[.556,.752],[.295,.755]],1,tail,s,.020);
  line([[.279,.703],[.479,.702],[.654,.704],[.912,.716],[.967,.726]],1,reverse,s,.022,.010,.007);
  line([[.688,.708],[.788,.710],[.901,.717],[.956,.725]],1,signalLens(signals,s),s,.028,.013,.008);
  line([[.654,.694],[.653,.731],[.647,.757]],1,rubber,s,.026,.008,.007);
  for(const x of [.331,.39,.45,.51,.57,.72,.79,.85,.91])line([[x,.731],[x+.006,.753]],1,tailLens,s,.024,.004,.004);
 }
 for(const x of [.66,.78]){
  const [px,y,z]=facePt(c,x,.384,1,.023);
  const sleeve=mesh(new T.CylinderGeometry(.032,.030,.067,16,1,true),chrome,px,y,z-.025);
  sleeve.rotation.x=Math.PI/2;items.push(sleeve);
  const cap=mesh(new T.CircleGeometry(.025,16),voids,px,y,z+.004);items.push(cap);
 }
 return {items,glow:[beam],tail,signals};
}

export function jzx100PanelDetails(c,paint,{shapeAt,sideAt,zAt,topPoint,shell,linePath,block},signals){
 const parts=[];
 const top=(t,u,dy=.004)=>{const [x,y,z]=topPoint(c,zAt(c,t),u);return [x,y+dy,z];};
 for(const s of [-1,1]){
  const side=(t,y,add=.007)=>sideAt(c,s,zAt(c,t),y,add);
  parts.push(linePath([[-.468,.858],[-.398,.846],[-.307,.839],[-.233,.820]].map(([t,u])=>top(t,u*s)),.006,.005,rubber));
  parts.push(linePath([[-.478,.50],[-.402,.46],[-.322,.44],[-.240,.49]].map(([t,u])=>top(t,u*s,.004)),.011,.005,paint));
  const mold=[];
  for(let i=0;i<21;i++){const t=-.437+i*.886/20,z=zAt(c,t),[,,hi]=shapeAt(c,z);mold.push(side(t,hi-.181));}
  parts.push(linePath(mold,.022,.011,paint),linePath(mold.map(p=>[p[0]+s*.005,p[1]+.006,p[2]]),.004,.003,rubber));
  const rocker=[[-.198,.309],[-.148,.268],[.05,.260],[.167,.271],[.211,.305]].map(([t,y])=>side(t,y,.015));
  parts.push(linePath(rocker,.029,.016,paint),linePath(rocker.map(p=>[p[0],p[1]-.012,p[2]]),.008,.007,rubber));
  parts.push(linePath([[.334,.800],[.387,.750],[.444,.713],[.476,.685],[.49,.674]].map(([t,u])=>top(t,u*s)),.006,.006,rubber));
  // Facelift amber corner wraps onto the front fender, visible in profile.
  const frontCorner=[[-.498,.738],[-.474,.750],[-.459,.738],[-.461,.713],[-.478,.705],[-.497,.709]].map(([t,y])=>side(t,y,.005));
  parts.push(shell(frontCorner.flat(),[0,1,2,0,2,3,0,3,4,0,4,5],signals?signalLens(signals,s):amber,'jzx-amber-fender-wrap'));
  parts.push(linePath(frontCorner.slice(0,3),.007,.005,reflector));
  const tailCorner=[[.464,.759],[.485,.756],[.492,.739],[.478,.720],[.451,.726],[.450,.744]].map(([t,y])=>side(t,y,.004));
  parts.push(shell(tailCorner.flat(),[0,1,2,0,2,3,0,3,4,0,4,5],tailLens,'jzx-tail-wrap'));
  const wingMount=top(.423,s*.650,.020);parts.push(block(.038,.043,.082,...wingMount,paint));
 }
 const wing=[];
 for(let i=0;i<=12;i++)wing.push(top(.431,(i-6)/6*.798,.048));
 parts.push(linePath(wing,.032,.019,paint));
 return new T.Group().add(...parts);
}
