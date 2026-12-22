import {makeSignalLenses,signalLens} from './turn-signals.js';
import * as T from 'three';

/** Original low-poly reconstruction of the facelift E 63 S, not OEM CAD. */
export const W212_EXT_REFERENCES=Object.freeze({
 manufacturer:'https://www.mercedes-benz.jp/news/release/2013/20130514_1_e.pdf#page=13',
 front:'https://commons.wikimedia.org/wiki/File:Mercedes-Benz_E_63_AMG_S_4MATIC_(W_212,_Facelift)_%E2%80%93_Frontansicht,_5._Juli_2014,_D%C3%BCsseldorf.jpg',
 rear:'https://commons.wikimedia.org/wiki/File:Mercedes-Benz_E_63_AMG_S_4MATIC_(W_212,_Facelift)_%E2%80%93_Heckansicht,_5._Juli_2014,_D%C3%BCsseldorf.jpg',
});
const mat=(name,color,metalness,roughness,emissive=0)=>Object.assign(new T.MeshStandardMaterial({color,metalness,roughness,emissive,emissiveIntensity:0,side:T.DoubleSide}),{name:'W212 '+name});
const dark=mat('satin black',0x252a2e,.34,.43),hole=mat('deep recess',0x101419,.07,.66);
const alloy=mat('brushed alloy',0xacb5ba,.78,.28),glass=mat('smoked optical bezel',0x59646a,.44,.28);
const silver=mat('light reflector',0xaeb8be,.57,.27),plate=mat('plate',0xc8ccca,.04,.62);
const smooth=(v)=>{v=Math.max(0,Math.min(v,1));return v*v*(3-2*v);};
const mix=(a,b,u)=>a+(b-a)*u;
const mirror=(p)=>[...p.map(([x,y])=>[-x,y]).reverse(),...p];
const openRing=(x,y,rx,ry,n=16)=>Array.from({length:n},(_,i)=>[x+rx*Math.cos(i*2*Math.PI/n),y+ry*Math.sin(i*2*Math.PI/n)]);
const close=p=>[...p,p[0]];
export function w212Depth(y,u,front){
 const fade=smooth((1-Math.abs(u))/.19);
 if(front)return fade*(.063+.008*smooth((y-.58)/.13));
 return -fade*(.055+.006*smooth((y-.49)/.16));
}
// u runs across the curved nose, then past the corner along the fender.
// These continuously projected ribbons avoid the detached dots/black slit
// of projecting a headlamp onto a single vertical front plane.
export function w212Fascia(c,paint,{facePt,sideAt,sweptAt,linePath,shell}){
 const items=[], signals=makeSignalLenses(),beam=mat('LED guide',0xd1dde0,.26,.23,0xe6f6ff),red=mat('rear light',0x951d2b,.29,.30,0xf02030);
 function project(u,y,d,s,layer){
   if(u<=1)return facePt(c,u*s,y,d,layer);
   const r=(u-1)/.56,end=d<0?c.frontZ:c.rearZ;
   const z=end-d*r*(d<0?.46:.34),p=sideAt(c,s,z,y,.004+layer*.35);
   const start=facePt(c,.998*s,y,d,layer), edge=smooth(r/.14);
   return [mix(start[0],p[0],edge),y,mix(start[2],sweptAt(c,z,1),edge)];
 }
 function skin(p,d,m,s=1,l=.009){
   const outline=p.map(([x,y])=>new T.Vector2(x,y));
   const tris=T.ShapeUtils.triangulateShape(outline,[]);
   if(!tris.length)return;
   // Split each polygon triangle at longitudinal skin columns. Across a
   // wide grille a long diagonal chord otherwise falls behind the convex
   // bumper and makes blotches of paint show through the black recess.
   const verts=[],ix=[],dx=.105;
   const clip=(poly,x,less)=>{
     if(!poly.length)return [];
     const out=[];let a=poly.at(-1),inA=less?a[0]<=x:a[0]>=x;
     for(const b of poly){
       const inB=less?b[0]<=x:b[0]>=x;
       if(inA!==inB){const v=(x-a[0])/(b[0]-a[0]);out.push([x,mix(a[1],b[1],v)]);}
       if(inB)out.push(b);
       a=b;inA=inB;
     }
     return out;
   };
   for(const tri of tris){
     const f=tri.map(i=>p[i]),lo=Math.floor(Math.min(...f.map(v=>v[0]))/dx),hi=Math.ceil(Math.max(...f.map(v=>v[0]))/dx);
     for(let j=lo;j<hi;j++){
       const slice=clip(clip(f,j*dx,false),(j+1)*dx,true);
       if(slice.length<3)continue;
       const start=verts.length/3;
       for(const [x,y] of slice)verts.push(...project(x,y,d,s,l));
       for(let k=2;k<slice.length;k++)ix.push(start,start+k-1,start+k);
     }
   }
   items.push(shell(verts,ix,m));
 }
 const line=(p,d,m,s=1,l=.018,w=.008,h=.006)=>items.push(linePath(p.map(([x,y])=>project(x,y,d,s,l)),w,h,m));
 // Separate projected bands keep the asymmetrically swept left/right leaves
 // readably separated; no grill texture or photographed badge is embedded.
 const grille=mirror([[0,.841],[.231,.837],[.411,.819],[.469,.799],[.458,.722],[.406,.650],[.326,.633],[0,.625]]);
 skin(grille,-1,hole);line(close(grille),-1,dark,1,.014,.013,.008);
 for(const s of [-1,1]){
   skin([[.061,.769],[.241,.765],[.448,.770],[.443,.748],[.205,.742],[.054,.747]],-1,alloy,s,.024);
   skin([[.05,.739],[.235,.734],[.426,.739],[.416,.723],[.218,.714],[.047,.720]],-1,alloy,s,.024);
 }
 // Faceted three-point medallions follow body depth, not a flat floating decal.
 function badge(d,cy,rx,ry){
   const ring=openRing(0,cy,rx,ry,27);
   skin(ring,d,dark,1,.026);line(close(ring),d,alloy,1,.031,.009,.007);
   for(let j=0;j<3;j++){
     const a=Math.PI/2+j*2*Math.PI/3,vec=[Math.cos(a),Math.sin(a)];
     skin([[vec[0]*rx*.87,cy+vec[1]*ry*.87],[-vec[1]*rx*.125,cy+vec[0]*ry*.125],[vec[1]*rx*.125,cy-vec[0]*ry*.125]],d,alloy,1,.037);
   }
 }
 badge(-1,.739,.088,.071);
 const lamp=[[.473,.729],[.481,.779],[.528,.808],[.690,.824],[.892,.820],[1.046,.808],[1.263,.822],[1.347,.821],[1.226,.774],[1.031,.714],[.896,.683],[.733,.678],[.550,.697]];
 for(const s of [-1,1]){
   skin(lamp,-1,glass,s,.009);line(close(lamp),-1,dark,s,.014,.009,.006);
   const optics=[[.574,.742,.055,.039],[.813,.749,.062,.043]];
   for(const [x,y,rx,ry] of optics){
     skin(openRing(x,y,rx+.012,ry+.008),-1,silver,s,.018);
     skin(openRing(x,y,rx,ry),-1,dark,s,.022);
     skin(openRing(x+.007,y+.002,rx*.58,ry*.59),-1,glass,s,.026);
   }
   // The facelift has ONE cover on each side, with two distinct eyebrows.
   line([[.505,.754],[.522,.782],[.558,.792],[.643,.795],[.675,.784],[.689,.757]],-1,beam,s,.028,.012,.008);
   line([[.708,.768],[.722,.789],[.758,.799],[.887,.799],[1.006,.782],[1.116,.786],[1.25,.81]],-1,beam,s,.028,.012,.008);
   line([[.779,.811],[.878,.813],[.963,.805],[1.046,.798],[1.145,.797]],-1,signalLens(signals,s),s,.034,.010,.008);
   skin([[.606,.545],[.692,.575],[.878,.577],[.982,.556],[1.018,.514],[.983,.376],[.924,.336],[.720,.347],[.651,.403]],-1,hole,s);
   // Trim of the A-wing rises up over the corner intakes; black flic crosses each inlet.
   line([[.401,.326],[.492,.353],[.558,.418],[.611,.516],[.665,.557],[.736,.582],[.899,.588],[.974,.568]],-1,alloy,s,.018,.020,.012);
   skin([[.659,.395],[.777,.418],[.993,.485],[.983,.460],[.805,.398],[.674,.380]],-1,dark,s,.025);
 }
 const mouth=mirror([[0,.495],[.505,.495],[.559,.469],[.506,.392],[.407,.323],[0,.304]]);
 skin(mouth,-1,hole);
 for(let i=0;i<4;i++){const y=.329+.040*i,x=.399+.039*i;line([[-x,y],[0,y-.012],[x,y]],-1,dark,1,.015,.006,.003);}
 line(mirror([[0,.294],[.441,.302],[.525,.329],[.688,.310],[.942,.322]]),-1,alloy,1,.015,.019,.012);
 skin([[-.197,.548],[-.190,.621],[.190,.621],[.197,.548]],-1,plate,1,.020);
 // Rear trunk panel extends well beyond the number plate; lamps have a horizontal
 // two-tiered red light guide and narrow clear bands, not solid rectangles.
 skin(mirror([[0,.692],[.282,.682],[.313,.540],[.228,.519],[0,.511]]),1,dark);
 skin([[-.22,.557],[-.22,.643],[.22,.643],[.22,.557]],1,plate,1,.015);
 badge(1,.761,.042,.034);
 const lens=[[.336,.696],[.338,.746],[.391,.791],[.587,.801],[.825,.804],[1.03,.791],[1.373,.799],[1.458,.784],[1.362,.700],[1.219,.656],[.989,.630],[.752,.625],[.553,.636],[.419,.665]];
 for(const s of [-1,1]){
   skin(lens,1,red,s,.008);line(close(lens),1,dark,s,.012,.007,.004);
   line([[.365,.734],[.461,.755],[.838,.764],[1.012,.755],[1.196,.755],[1.357,.767]],1,silver,s,.017,.007,.006);
   line([[.610,.754],[.770,.758],[.923,.754],[1.053,.750],[1.158,.752]],1,signalLens(signals,s),s,.025,.010,.008);
   line([[.405,.701],[.583,.687],[.893,.682],[1.017,.691],[1.212,.711],[1.37,.734]],1,silver,s,.018,.007,.005);
   line([[.247,.666],[.401,.677],[.525,.681],[.719,.675]],1,alloy,s,.022,.010,.008);
 }
 skin(mirror([[0,.423],[.51,.435],[.808,.454],[.969,.444],[.918,.305],[.329,.303],[0,.300]]),1,hole);
 for(const s of [-1,1]){
   const pipe=[[.547,.351],[.563,.407],[.590,.419],[.856,.427],[.879,.412],[.868,.354],[.842,.340],[.578,.335]];
   skin(pipe,1,alloy,s,.015);
   for(let i=0;i<2;i++){const a=.58+i*.143;skin([[a,.354],[a+.006,.399],[a+.126,.406],[a+.120,.355]],1,hole,s,.024);}
   line([[.792,.487],[.887,.493],[1.00,.514],[1.12,.522]],1,red,s,.018,.010,.006);
 }
 for(const x of [-.26,0,.26])line([[x,.300],[x,.360],[x,.392]],1,dark,1,.025,.014,.044);
 return {items,glow:[beam],tail:red,signals};
}
export function w212Panels(c,paint,{zAt,sideAt,sweptAt,topPoint,shell,linePath}){
 const parts=[];
 const top=(t,u,h=.004)=>{const p=topPoint(c,zAt(c,t),u);p[1]+=h;return p;};
 for(const s of [-1,1]){
   const flank=(t,y,h=.005)=>{const z=zAt(c,t),q=sideAt(c,s,z,y,h);q[2]=sweptAt(c,z,1);return q;};
   const path=(p,mat,w,h)=>parts.push(linePath(p,w,h,mat));
   // Bonnet shut-line beside gently rising longitudinal folds.
   path([[-.482,.418],[-.462,.548],[-.411,.694],[-.328,.798],[-.244,.866]].map(([t,u])=>top(t,u*s)),dark,.005,.004);
   path([[-.460,.337],[-.405,.369],[-.338,.411],[-.249,.435]].map(([t,u])=>top(t,u*s,.004)),paint,.017,.007);
   const door=[[.302,.887],[.144,.846],[-.015,.818],[-.157,.799],[-.252,.778]].map(([t,y])=>flank(t,y));
   path(door,paint,.014,.014);
   const skirt=[[-.221,.257],[-.171,.230],[.022,.231],[.156,.264],[.210,.296]].map(([t,y])=>flank(t,y,.014));
   path(skirt,alloy,.016,.010);
   const lip=[[.280,.403],[.196,.386],[.084,.360],[-.062,.319],[-.19,.309]].map(([t,y])=>flank(t,y));
   path(lip,paint,.016,.009);
   const vent=[[-.249,.735],[-.226,.739],[-.213,.721],[-.226,.697],[-.249,.693]].map(([t,y])=>flank(t,y,.010));
   parts.push(shell(vent.flat(),[0,1,2,0,2,3,0,3,4],alloy,'fender-biturbo-plinth'));
   path([[.350,.82],[.387,.809],[.448,.780],[.480,.748]].map(([t,u])=>top(t,u*s)),dark,.005,.004);
 }
 const spoiler=Array.from({length:15},(_,j)=>top(.459,(j-7)*.119,.022));
 parts.push(linePath(spoiler,.031,.024,paint));
 return new T.Group().add(...parts);
}

// One closed painted upper shell. Exterior glass is inset inside the A/C steel,
// not substituted for the entire pillar; viewing from oblique angles no longer
// leaves the floating geometry visible on the earlier shared greenhouse.
export function w212Greenhouse(c,paint,{zAt,shapeAt,profileAt,shell,linePath,tint,blackGlass}){
 const g=new T.Group(),[first,b,k,d,e,last]=c.design.glass;
 const cross=(t)=>{
   const [u,h]=profileAt(c.design.glass,t),z=zAt(c,t),[sw,,level]=shapeAt(c,z);
   return {z,width:u*c.width*.5,y:t===k[0]?c.height:h,sideWidth:c.width*.5*sw*.964,low:level-.048};
 };
 const top=(t,u,l=0)=>{const a=cross(t);return [a.width*u,a.y-.038*u*u+l,a.z];};
 const side=(t,v,s,l=0)=>{
   const a=cross(t);
   return [s*(mix(a.sideWidth,a.width,v)+.004*Math.sin(v*Math.PI)+l),
     mix(a.low,a.y-.038,v),a.z];
 };
 const grid=(xs,ys,fn,m,label)=>{
   const p=[],ix=[];
   for(let j=0;j<ys.length;j++)for(let i=0;i<xs.length;i++){
     p.push(...fn(xs[i],ys[j]));if(i&&j){const q=j*xs.length+i,r=q-xs.length;ix.push(r-1,r,q,r-1,q,q-1);}
   }g.add(shell(p,ix,m,label));
 };
 const range=(a,b,n)=>Array.from({length:n+1},(_,j)=>mix(a,b,j/n));
 const ts=[...new Set([...c.design.glass.map(s=>s[0]),...range(first[0],last[0],18)])].sort((a,b)=>a-b);
 grid(range(-1,1,6),ts,(u,t)=>top(t,u),paint,'w212-painted-shell-roof');
 for(const s of [-1,1])grid(range(0,1,3),ts,(v,t)=>side(t,v,s),paint,'w212-painted-shell-side');
 // A slight bow across the base and head of each windshield leaves slender
 // body-colour pillars and a dark gasket around the glass. No photo textures.
 for(const front of [true,false]){
   const f=front?first[0]:last[0],h=front?b[0]+.019:e[0]-.008,dir=front?1:-1;
   const panel=(u,v)=>{
     const u2=u*u,base=f+dir*(.008+.008*u2),roof=h-dir*(.004+.008*u2);
     return top(mix(base,roof,v),u*(front?.923:.902),.0055);
   };
   grid(range(-1,1,10),range(0,1,8),panel,tint,front?'w212-windscreen':'w212-backlight');
   for(const v of [0,1])g.add(linePath(range(-1,1,12).map(u=>panel(u,v)),.012,.013,dark));
 }
 for(const s of [-1,1]){
   const a=first[0]+.017,end=last[0]-.045,bp=c.design.pillar;
   const upper=t=>Math.max(.085,Math.min(.959,smooth((t-a)/.153)*1.32+.08,.11+smooth((end-t)/.125)*1.17));
   const sill=t=>.054+.11*smooth((t-.155)/.16);
   const surf=(t,v)=>side(t,mix(sill(t),upper(t),v),s,.007);
   const ts=range(a,end,26);
   grid(range(0,1,3),ts,(v,t)=>surf(t,v),blackGlass,'w212-side-glass');
   for(const v of [0,1])g.add(linePath(ts.filter((_,i)=>!(i%2)).map(t=>surf(t,v)),.010,.012,dark));
   for(const [t,h] of [[bp,.045],[end-.051,.013]])g.add(linePath([surf(t,0),surf(t,.5),surf(t,1)],h,.025,dark));
 }
 return g;
}
