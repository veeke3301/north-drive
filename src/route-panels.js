import * as T from 'three';
import {CHUNK} from './road.js';
import {stopSite} from './route-stops.js';

// A route number identifies an itinerary, NOT an odometer reading. The
// generator's longitudinal s is not arc length on a curved road.
export function routePanelSite(index,season){
 if(!Number.isSafeInteger(index)||index<0||!['winter','summer'].includes(season))return null;
 const stop=stopSite(index,season),route=index===0||(!stop&&index%12===0);
 if(!route&&!stop)return null;
 return {index,season,kind:route?'route':'stop',s:route?index*CHUNK+31:stop.s-21,
   width:route?3.04:2.05,height:route?.73:.53,verge:route?3.05:2.56,
   text:route?(season==='winter'?'СЕВЕРНЫЙ ЛЕС':'РУССКАЯ ГЛУБИНКА'):'ОСТАНОВКА',
   number:season==='winter'?'01':'02'};
}

export function routePanelPose(site,{road,terrain,point}){
 const s=site.s,h=road(s),o=h.width*.5+site.verge;
 const at=point(s,o,terrain(s,o,h),h),prior=road(s-32);
 // Turn the printed face toward the approaching driver's right-hand lane.
 // Use the chunk's local coordinate basis before taking the difference.
 const from=point(s-32,prior.width*.245,1.18,prior);
 return {at,yaw:Math.atan2(from[0]-at[0],from[2]-at[2])};
}

// Hand-drawn single-stroke Cyrillic road lettering. Coordinates use an
// eight-unit cap height; each string below is a polyline (x,y pairs).
// Rounded joins avoid gaps at oblique strokes at close camera distances.
const letters={
 'А':['08 30 68','16 56'], 'Б':['60 00 08 48 67 65 54 04'],
 'В':['08 00 40 61 63 44 04','44 65 67 48 08'],
 'Г':['08 00 60'], 'Е':['60 00 08 68','04 54'],
 'И':['00 08 60 68'], 'Й':['00 08 60 68','1-2 2-1 4-1 5-2'],
 'К':['00 08','60 04 68'], 'Л':['08 17 20 60 68'],
 'М':['08 00 34 60 68'], 'Н':['00 08','04 64','60 68'],
 'О':['20 40 61 67 48 28 07 01 20'], 'П':['08 00 60 68'],
 'Р':['08 00 40 61 63 44 04'], 'С':['61 50 20 01 07 28 48 67'],
 'Т':['00 60','30 38'], 'У':['00 34 60','34 17 08'],
 'Ш':['00 08 68 60','30 38'], 'Ы':['00 08 28 37 35 24 04','60 68'],
 'Я':['68 60 20 01 03 24 64','34 08'],
 '0':['20 40 61 67 48 28 07 01 20'], '1':['02 30 38','18 58'],
 '2':['02 01 20 40 61 63 06 08 68']
};
// Four native-size printed faces share one small sRGB atlas and one draw
// material. Colour, border and glyphs are ink on the *same* surface, not
// almost-coplanar decal meshes (which flicker on 16-bit depth buffers).
const forms=new Map(),W=1024,H=256,CW=512,CH=128,FH=121;
const white=0xf5f2e7,edge=0xacb4ae,blue=0x24558b,navy=0x344a60;
let plateMat;
const whiteUV=[.5/W,125.5/H];
const cell=site=>(site.season==='summer'?1:0)+(site.kind==='stop'?2:0);
const css=c=>'#'+c.toString(16).padStart(6,'0');
function inkAtlas(){
 // A canvas only exists while painting new artwork once at startup. The
 // source stays attached to the texture for browser WebGL context restore.
 const canvas=typeof document!=='undefined'?document.createElement('canvas'):
   typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(W,H):null;
 if(!canvas)return new T.Texture({width:W,height:H}); // Server-side geometry inspection.
 canvas.width=W;canvas.height=H;
 const ctx=canvas.getContext('2d',{alpha:false});
 ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);
 for(const season of ['winter','summer'])for(const kind of ['route','stop']){
   // Dimensions and titles come from the same plan as the mesh.
   let i=0;while(routePanelSite(i,season)?.kind!==kind)i++;
   const site=routePanelSite(i,season),n=cell(site),X=(n%2)*CW,Y=(n>>1)*CH;
   const w=site.width,h=site.height,route=kind==='route';
   ctx.save();ctx.translate(X+CW/2,H-Y);ctx.scale(CW/w,-FH/h);
   ctx.beginPath();ctx.rect(-w/2,0,w,h);ctx.clip();
   function flat(l,b,r,t,c){ctx.fillStyle=css(c);ctx.fillRect(l,b,r-l,t-b);}
   function poly(pts,r,c){
     ctx.strokeStyle=css(c);ctx.lineWidth=2*r;ctx.lineCap='round';ctx.lineJoin='round';
     ctx.beginPath();ctx.moveTo(...pts[0]);for(const p of pts.slice(1))ctx.lineTo(...p);ctx.stroke();
   }
   function line(a,b,r,c){poly([a,b],r,c);}
   function disc(x,y,r,c){ctx.fillStyle=css(c);ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();}
   function text(chars,x,cy,cap){
     const s=cap/8;
     for(const g of chars){
       if(g===' '){x+=4.4*s;continue;}
       for(const stroke of letters[g]){
         const pts=stroke.split(' ').map(p=>[x+Number(p[0])*s,cy+(4-Number(p.slice(1)))*s]);
         poly(pts,.61*s,white);
       }
       x+=8.7*s;
     }
   }
   flat(-w/2,0,w/2,h,blue);
   const inner=w/2-.046,t=h-.046,b=.046;
   poly([[-inner,b],[inner,b],[inner,t],[-inner,t],[-inner,b]],.011,white);
   if(route){
     const a=-w/2+.30;line([a,.16],[a,h-.15],.024,white);
     poly([[a-.103,h-.265],[a,h-.15],[a+.103,h-.265]],.024,white);
     const x=-w/2+.55;
     text('МАРШРУТ '+site.number,x,h-.18,.119);
     text(site.text,x,.239,season==='winter'?.185:.145);
   }else{
     const x=-w/2+.275;
     flat(x-.134,.12,x+.134,h-.10,white);flat(x-.10,.23,x+.10,h-.138,navy);
     for(const side of [-1,1]){
       flat(x+side*.084-.021,.075,x+side*.084+.021,.135,white);
       disc(x+side*.084,.164,.016,navy);
     }
     text(site.text,-w/2+.51,h/2,.149);
   }
   ctx.restore();
 }
 const tex=new T.CanvasTexture(canvas);tex.name='Road guide enamel';
 tex.colorSpace=T.SRGBColorSpace;tex.generateMipmaps=true;
 tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;tex.needsUpdate=true;
 return tex;
}
function shape(site){
 const pos=[],rgb=[],uv=[],idx=[],col=new T.Color(),n=cell(site);
 const x=(n%2)*CW,y=(n>>1)*CH,print=[
   [(x+.5)/W,(y+.5)/H],[(x+CW-.5)/W,(y+.5)/H],
   [(x+CW-.5)/W,(y+FH-.5)/H],[(x+.5)/W,(y+FH-.5)/H]];
 function quad(a,b,c,d,hex,uvs){
   const j=pos.length/3;col.setHex(hex);
   for(const [k,p] of [a,b,c,d].entries()){pos.push(...p);rgb.push(col.r,col.g,col.b);uv.push(...(uvs?.[k]??whiteUV));}
   idx.push(j,j+1,j+2,j,j+2,j+3);
 }
 function box(x,y,z,w,h,d,c,printed=false){
   const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2,f=z+d/2,k=z-d/2;
   quad([l,b,f],[r,b,f],[r,t,f],[l,t,f],printed?0xffffff:c,printed?print:null);
   quad([r,b,k],[l,b,k],[l,t,k],[r,t,k],c);
   quad([l,t,f],[r,t,f],[r,t,k],[l,t,k],c);
   quad([l,b,k],[r,b,k],[r,b,f],[l,b,f],c);
   quad([l,b,k],[l,b,f],[l,t,f],[l,t,k],c);quad([r,b,f],[r,b,k],[r,t,k],[r,t,f],c);
 }
 const {width:w,height:h}=site,route=site.kind==='route',y0=route?2.16:1.88,b=y0-h/2,t=y0+h/2;
 for(const x of (route?[-.82,.82]:[0])){
   box(x,y0/2-.055,-.052,.085,y0+.25,.073,0x838b88);
   box(x,.09,-.052,.13,.42,.12,0x91948e);
 }
 box(0,y0,0,w,h,.056,edge,true);
 for(const hy of [b+.12,t-.12])box(0,hy,-.041,w-.12,.048,.039,0x788786);
 if(site.season==='winter')box(0,t+.006,-.007,w-.022,.022,.073,0xd4dce0);
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere();return g;
}
export function addRoutePanel(args){
 const {index,season,group}=args,site=routePanelSite(index,season);if(!site)return null;
 const key=season+':'+site.kind;
 if(!forms.has(key))forms.set(key,shape(site));
 plateMat??=new T.MeshStandardMaterial({map:inkAtlas(),vertexColors:true,metalness:.065,roughness:.72});
 const mesh=new T.InstancedMesh(forms.get(key),plateMat,1);mesh.name='scenery:route-panel';
 const {at,yaw}=routePanelPose(site,args);
 mesh.setMatrixAt(0,new T.Matrix4().makeRotationY(yaw).setPosition(...at));
 mesh.userData.routePanel=site;mesh.receiveShadow=true;mesh.computeBoundingSphere();group.add(mesh);return mesh;
}
