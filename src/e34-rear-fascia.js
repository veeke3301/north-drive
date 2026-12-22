// Original sectional rear moulding of the pre-facelift E34 sedan. A real
// separate boot-lid lamp sits below the lid edge; the quarters turn the corner.
const mix=(a,b,t)=>a+(b-a)*t;
const sat=x=>Math.max(0,Math.min(x,1));
const curve=t=>t*t*(3-2*t);
function point(c,side,s,y,lift,api){
 const {facePt,sideAt,sweptAt}=api;
 if(s<=.90)return facePt(c,side*s,y,1,lift);
 const endZ=c.rearZ;
 // Bend round the projected rear skin, then follow the side sheet metal.
 // Both end points use the same local body section as the original shell.
 const sidePoint=(z,extra=0)=>{
   const p=sideAt(c,side,z,y,.004+lift+extra);p[2]=sweptAt(c,z,1);return p;
 };
 const edge=sidePoint(endZ-.021);
 if(s>=1.006)return sidePoint(endZ-.021-(s-1.006)*.79);
 const t=sat((s-.90)/.106),a=facePt(c,.90*side,y,1,lift);
 const x=edge[0],z=Math.min(c.rearZ-.002,a[2]);
 return [(1-t)*(1-t)*a[0]+2*(1-t)*t*x+t*t*x,y,(1-t)*(1-t)*a[2]+2*(1-t)*t*z+t*t*edge[2]];
}
const paths=[.355,.59,.63,.66,.72,.81,.875,.90,.923,.945,.967,.985,1.006,1.032,1.068,1.104,1.15,1.18,1.22];
function section(c,side,x0,x1,y0,y1,at,mat,api,tag,bevel=.003){
 const width=x1-x0,taper=s=>s>.91?-.012*curve(sat((s-.91)/.31)):0;
 // Two rows suffice on subpixel ribs; broad lenses keep a raised central ridge.
 const levels=(y1-y0)<.003?[0,1]:[0,.50,1],xs=[x0,x0+width*.035,...paths.filter(x=>x>x0+width*.05&&x<x1-width*.05),x1-width*.035,x1];
 const p=[],ix=[],N=levels.length;
 for(let i=0;i<xs.length;i++)for(let j=0;j<N;j++){
   const s=xs[i],v=levels[j],u=(s-x0)/width,trim=bevel*Math.min(1,Math.min(u,1-u)*30,Math.min(v,1-v)*7);
   const round=(Math.abs(v-.5)*2)**2;
   const by=mix(y0,y1,v)+taper(s),q=s+bevel*.65*round*(i===0?1:i===xs.length-1?-1:0);
   p.push(...point(c,side,q,by,at+trim,api));
   if(i&&j){const k=i*N+j;for(const ids of [[k-N-1,k-1,k],[k-N-1,k,k-N]])ix.push(...(side>0?ids:ids.reverse()));}
 }
 return api.shell(p,ix,mat,tag);
}
export function makeE34RearFascia(c,paint,m,api){
 const {facePt,linePath,shell}=api,out=[];
 const skin=(s,a,b,lo,hi,z,mat,name,rad)=>section(c,s,a,b,lo,hi,z,mat,api,name,rad);
 // Width/height are not an ornamental white rectangle: the real trunk has
 // a dark plate pocket below a substantially taller painted lid face.

 for(const side of [-1,1]){
   // The two flush outer rows and amber upper row wrap onto the rear wing.
   out.push(skin(side,.650,1.216,.620,.811,.007,m.seal,'e34-quarter-lamp-gasket',.002),
     skin(side,.658,1.203,.629,.675,.011,m.red,'e34-outer-lower-lens',.006),
     skin(side,.658,1.206,.681,.731,.011,m.red,'e34-outer-running-lens',.006),
     skin(side,.658,1.194,.738,.802,.011,m.signal(side),'e34-amber-corner-lens',.006));
   // The short boot-lid lamp is deliberately NOT as high as the outer lens.
   out.push(skin(side,.351,.641,.620,.732,.009,m.seal,'e34-lid-lamp-gasket',.001),
     skin(side,.360,.632,.630,.675,.015,m.red,'e34-lid-lower-lens',.004),
     skin(side,.360,.632,.681,.721,.015,m.red,'e34-lid-upper-lens',.004));
   // Thin, moulded ribs give grazing highlights without painting on a grille
   // of black stripes. They use the lamp material, so they also light up.
   for(const [x0,x1,y,mat,layer] of [[.664,1.197,.651,m.red,.018],[.664,1.20,.706,m.red,.018],
     [.665,1.187,.765,m.signal(side),.018],[.365,.627,.703,m.red,.020],[.365,.627,.652,m.red,.020]]){
     out.push(skin(side,x0,x1,y,y+.0025,layer,mat,'e34-lens-rib',.0009));
   }
   const a=facePt(c,side*.649,.730,1,.005), b=facePt(c,side*.660,.814,1,.006),
    d=facePt(c,side*.680,.858,1,.003);
   out.push(linePath([a,b,d],.004,.003,m.seal));
 }
 // Stamped inset with a small lip above the plate and a narrow shadow below.
 // The number plate itself is flat, whereas the pocket is concave. Do not
 // project the four plate corners to the stamped skin: that folds its face
 // and clips characters viewed obliquely. This is a fictional local number.
 const plateZ=y=>c.rearZ-.011-(y-.674)*.095;
 const flatPlaque=(w,h,r,mat,offset)=>{
   const xy=[[-w+r,-h],[w-r,-h],[w,-h+r],[w,h-r],[w-r,h],[-w+r,h],[-w,h-r],[-w,-h+r]],
    verts=[0,.675,plateZ(.675)+offset],ix=[];
   for(let j=0;j<xy.length;j++){const [x,v]=xy[j],y=.675+v;verts.push(x,y,plateZ(y)+offset);ix.push(0,j+1,(j+1)%xy.length+1);}
   return shell(verts,ix,mat,'e34-stamped-plate');
 };
 out.push(flatPlaque(.270,.055,.007,m.bumper,-.005),flatPlaque(.253,.046,.006,m.plate,0));
 const digits={M:[[0,0],[0,1],[.5,.51],[1,1],[1,0]],'0':[[.1,0],[.9,0],[1,.13],[1,.88],[.9,1],[.1,1],[0,.88],[0,.13],[.1,0]],
   '3':[[0,.95],[.81,1],[1,.80],[.86,.59],[.46,.50],[.82,.47],[1,.28],[.87,.08],[.68,0],[0,.06]],
   '4':[[.77,0],[.77,1],[0,.31],[1,.31]],H:[[0,0],[0,1],null,[0,.50],[1,.50],null,[1,0],[1,1]],
   P:[[0,0],[0,1],[.76,1],[1,.81],[.96,.65],[.74,.51],[0,.51]],'7':[[0,1],[1,1],[.25,0]]};
 const ink=[],glyphIx=[];
 const print=(a,b,width)=>{
   const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy),nx=-dy/l*width*.5,ny=dx/l*width*.5;
   const k=ink.length/3;
   for(const [x,y] of [[a[0]+nx,a[1]+ny],[a[0]-nx,a[1]-ny],[b[0]-nx,b[1]-ny],[b[0]+nx,b[1]+ny]])ink.push(x,y,plateZ(y)+.0018);
   glyphIx.push(k,k+1,k+2,k,k+2,k+3);
 };
 const glyph=(key,x,y,w,h,stroke)=>{
   let prev=null;for(const unit of digits[key]){
     if(!unit){prev=null;continue;}const yy=y+unit[1]*h,next=[x+unit[0]*w,yy];
     if(prev)print(prev,next,stroke);prev=next;
   }
 };
 for(const [key,x] of [['M',-.222],['0',-.157],['3',-.097],['4',-.037],['H',.024],['P',.081]])glyph(key,x,.650,.039,.050,.006);
 glyph('4',.162,.668,.026,.032,.004);glyph('7',.200,.668,.026,.032,.004);
 print([.150,.636],[.150,.714],.003);
 out.push(shell(ink,glyphIx,m.seal,'e34-fictional-plate-print'));
 const lip=[-.646,-.44,-.21,0,.21,.44,.646].map(x=>facePt(c,x,.735,1,.019));
 out.push(linePath(lip,.006,.010,paint));
 return out;
}
