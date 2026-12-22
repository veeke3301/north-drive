import * as T from 'three';

const PI=Math.PI, clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
export const F90_CLOCKS=Object.freeze({width:512,height:192,speedMax:330,rpmMax:8000});
export const f90ClusterOrigin=cfg=>[cfg.driverX+.002,cfg.dashY+.219,cfg.dashZ+.190];
export const f90NeedleAngle=(value,max)=>PI*(.774+1.452*clamp(value/max,0,1));

// Closed profiles used by the hood, separate display and fascia. Ordering
// is counter-clockwise when viewed from the front seats.
const visor=[[-.80,-1],[.80,-1],[.96,-.73],[1,-.28],[.95,.36],[.83,.75],
 [.61,.91],[.27,.985],[0,1],[-.27,.985],[-.61,.91],[-.83,.75],[-.95,.36],[-1,-.28],[-.96,-.73]];
const tablet=[[-.94,-1],[.94,-1],[1,-.70],[.952,.75],[.902,1],[-.902,1],[-.952,.75],[-1,-.70]];
const airBand=[[-.91,-1],[.91,-1],[1,-.49],[.89,.71],[.75,1],[-.79,1],[-.92,.70],[-1,-.44]];
const trimBand=[[-.81,-1],[.83,-1],[.99,-.67],[1,.54],[.84,1],[-.86,1],[-1,.61],[-.987,-.54]];

function loop(profile,x,y,z,w,h,tilt=0){
 return profile.map(([a,b])=>[x+a*w*.5,y+b*h*.5,z+b*h*.5*tilt]);
}
function panel(points,mat,[x,y,w,h]){
 const center=points.reduce((s,p)=>s.map((v,j)=>v+p[j]/points.length),[0,0,0]);
 const corners=[center,...points],index=[];
 for(let i=1;i<points.length;i++)index.push(0,i,i+1);
 index.push(0,points.length,1);
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(corners.flat(),3));
 geo.setAttribute('uv',new T.Float32BufferAttribute(corners.flatMap(([px,py])=>[(px-x)/w+.5,(py-y)/h+.5]),2));
 geo.setIndex(index);geo.computeVertexNormals();return new T.Mesh(geo,mat);
}
const seal=profile=>[...profile,profile[0]];
function surround(grid,m,faces){return grid(faces.map(seal),m);}

export function makeF90Dash(cfg,mats,{dashLeadingEdge,dashStations,skinGrid,block}){
 const {width:w,driverX:d,dashY:y,dashZ:z}=cfg,g=new T.Group();
 const s=[...dashStations,-.86,-.64,-.42,-.19,.17,.41,.62,.87].sort((a,b)=>a-b);
 const edge=s.map(a=>{
   const hi=Math.max(1,dashStations.findIndex(k=>k>=a)),lo=hi-1,
     t=(a-dashStations[lo])/(dashStations[hi]-dashStations[lo]),b=dashLeadingEdge(cfg,dashStations[hi]);
   return dashLeadingEdge(cfg,dashStations[lo]).map((v,i)=>v+(b[i]-v)*t);
 });
 const shelf=s.map(a=>{
   const x=a*w,e=Math.abs(a)**1.9*.066,gauge=.145*Math.exp(-((x-d)**4)/.014);
   return [[x,y+.124+gauge*.72,z-.214+e],[x,y+.113+gauge,z-.076+e],
     [x,y+.075+gauge*.77,z+.037+e],[x,y-.012+gauge*.32,z+.097+e],
     [x,y-.198+gauge*.18,z+.070+e],[x,y-.252,z+.054+e]];
 });
 g.add(skinGrid([edge,...Array.from({length:6},(_,i)=>shelf.map(row=>row[i]))],mats.leather),
   skinGrid([edge.map(([x,yy,zz])=>[x,yy-.009,zz-.025]),
     edge.map(([x,yy,zz])=>[x,yy-.009,zz+.034])],mats.liner));
 const seam=block(.403,.012,.014,.512,y-.114,z+.124,mats.dark);
 seam.rotation.y=-.123;
 const lid=block(.461,.098,.029,.523,y-.168,z+.113,mats.lower);
 lid.rotation.y=-.123;lid.rotation.x=-.14;
 g.add(lid,seam,block(.063,.013,.012,.535,y-.143,z+.146,mats.dark));
 return g;
}

export function makeF90Cluster(cfg,mats,tx,{skinGrid}){
 const [x,y,z]=f90ClusterOrigin(cfg),g=new T.Group(),tilt=-.092;
 // A deep molded surround and its opaque backing remain behind the lens.
 // The lens itself is masked geometrically, so no square corner can leak
 // outside the hood in elevated or tall mobile viewports.
 const back=loop(visor,x,y,z-.084,.463,.138,tilt),opening=loop(visor,x,y,z+.004,.497,.151,tilt);
 g.add(panel(back,mats.liner,[x,y,.463,.138]),
   surround(skinGrid,mats.leather,[loop(visor,x,y-.008,z-.151,.600,.198,-.14),
     loop(visor,x,y+.002,z+.034,.552,.184,tilt),loop(visor,x,y,z+.046,.527,.169,tilt),opening]));
 const dial=panel(loop(visor,x,y,z-.007,.512,.151,tilt),new T.MeshBasicMaterial({map:tx}),[x,y,.515,.151]);
 dial.name='f90-live-digital-binnacle';g.add(dial);return g;
}

function makeCenterDisplay(){
 const cv=document.createElement('canvas');cv.width=256;cv.height=96;
 const cx=cv.getContext('2d',{alpha:false}),grad=cx.createLinearGradient(0,0,0,96);
 grad.addColorStop(0,'#1b2028');grad.addColorStop(1,'#111922');cx.fillStyle=grad;cx.fillRect(0,0,256,96);
 const tiles=[{title:'МАШИНА',x:7,c:'#71413c'},{title:'АУДИО',x:88,c:'#41515e'},{title:'ПОЕЗДКА',x:169,c:'#3d5761'}];
 for(const {title,x,c} of tiles){
   cx.fillStyle=c;cx.fillRect(x,15,79,64);cx.fillStyle='#19252a';cx.fillRect(x+2,29,75,47);
   cx.fillStyle='#c2c9cd';cx.font='600 8px sans-serif';cx.fillText(title,x+6,25);
 }
 cx.strokeStyle='#7d8c93';cx.lineWidth=1.6;cx.beginPath();cx.moveTo(20,54);cx.lineTo(27,45);
 cx.lineTo(63,45);cx.lineTo(71,53);cx.lineTo(73,62);cx.lineTo(18,62);cx.closePath();cx.stroke();
 for(let i=0;i<9;i++)cx.fillRect(98+i*6,63-(i%3)*5,3,7+(i%3)*5);
 cx.strokeStyle='#677e85';cx.beginPath();cx.moveTo(179,62);cx.lineTo(206,62);cx.lineTo(218,40);cx.lineTo(237,40);cx.stroke();
 cx.fillStyle='#b4c3c4';cx.font='600 7px sans-serif';cx.fillText('NORTH DRIVE',7,90);
 const tx=new T.CanvasTexture(cv);tx.colorSpace=T.SRGBColorSpace;
 tx.minFilter=T.LinearMipmapLinearFilter;tx.generateMipmaps=true;
 return new T.MeshBasicMaterial({map:tx,color:0xbbc5c8});
}

export function makeF90CenterStack(cfg,mats,{skinGrid,block,knob,disc}){
 const {dashY:y,dashZ:z,width:w}=cfg,g=new T.Group(),x=.070;
 const piano=new T.MeshStandardMaterial({color:0x171b21,roughness:.56,metalness:.22,
     emissive:0x29323a,emissiveIntensity:.09,side:T.DoubleSide}),
   bright=new T.MeshStandardMaterial({color:0x838991,roughness:.51,metalness:.41,emissive:0x596068,emissiveIntensity:.13,side:T.DoubleSide}),
   smoke=new T.MeshStandardMaterial({color:0x232e3b,roughness:.62,metalness:.22,emissive:0x222a37,emissiveIntensity:.10}),
   red=new T.MeshStandardMaterial({color:0xb44840,roughness:.59,emissive:0x9c2528,emissiveIntensity:.13}),
   accent=new T.MeshBasicMaterial({color:0x2d566f});
 const df=[x,y+.194,z+.016],dt=-.145;
 const front=loop(tablet,...df,.328,.115,dt);
 const rear=loop(tablet,df[0],df[1]-.017,df[2]-.044,.317,.103,dt);
 g.add(surround(skinGrid,piano,[rear,front]),panel(rear,piano,[x,df[1]-.017,.317,.103]),
   panel(front,piano,[x,df[1],.328,.115]),
   panel(loop(tablet,x,df[1]+.002,df[2]+.002,.300,.095,dt),makeCenterDisplay(),[x,df[1]+.002,.300,.095]));
 // The display is supported by a low wedge, not floating above the pad.
 g.add(block(.223,.030,.077,x,y+.136,z+.004,piano));

 // Two connected trapezoidal vents in an individual satin surround with
 // bottom thumbwheels and hazard switch; no freestanding square blocks.
 const zy=z+.163,vy=y+.052,tw=.421,th=.089;
 g.add(surround(skinGrid,bright,[loop(airBand,x,vy,zy-.037,.446,.113,-.043),
   loop(airBand,x,vy,zy+.011,.450,.108,-.043),loop(airBand,x,vy,zy+.014,tw,th,-.043)]),
   panel(loop(airBand,x,vy,zy,tw,th,-.043),piano,[x,vy,tw,th]));
 function outlet(xx,yy,zz,ww,hh){
   const points=loop(airBand,xx,yy,zz,ww,hh,-.043);
   g.add(panel(points,piano,[xx,yy,ww,hh]));
   for(let j=0;j<4;j++)g.add(block(ww*(j===3?.89:.94),.0042,.016,xx,yy+(.27-j*.158)*hh,zz+.008,mats.lower));
   g.add(block(.031,.005,.009,xx-.005,yy+.005,zz+.018,bright));
 }
 for(const side of [-1,1]){
   outlet(x+side*.112,vy+.006,zy+.015,.153,.063);
   g.add(block(.026,.005,.008,x+side*.111,vy-.033,zy+.022,smoke));
   const ux=side*w*.799,uy=y+.009,uz=z+.154;
   g.add(panel(loop(airBand,ux,uy,uz-.007,.142,.069,-.047),bright,[ux,uy,.142,.069]));
   outlet(ux,uy,uz,.127,.057);
 }
 g.add(panel(loop(airBand,x,vy-.001,zy+.020,.050,.064,0),smoke,[x,vy,.05,.064]),
   panel([[x-.0065,vy-.010,zy+.022],[x+.0065,vy-.010,zy+.022],[x,vy+.001,zy+.022]],red,[x,vy,.016,.018]),
   knob(.017,-.181,vy-.007,zy+.006,bright),knob(.013,-.181,vy-.007,zy+.017,red));

 // The broad satin ribbon rounds into the HVAC stack, then follows the
 // passenger dash. Narrow embedded ambient strip is deliberately restrained.
 const ribbon=[[-.874,y-.047,z+.140],[-.608,y-.058,z+.154],[-.181,y-.064,z+.161],
   [.300,y-.059,z+.166],[.545,y-.051,z+.157],[.720,y-.013,z+.131],[.852,y+.001,z+.113]];
 const ribbonBack=ribbon.map(([a,b,c])=>[a,b+.015,c-.021]);
 g.add(skinGrid([ribbonBack,ribbon.map(([a,b,c])=>[a,b+.008,c]),ribbon],bright));
 for(const [a,b] of [[-.817,-.531],[.303,.778]]){
   const strip=block(b-a,.003,.006,(a+b)*.5,y-.064,z+.149,accent);strip.rotation.z=a<0?-.029:.060;g.add(strip);
 }
 const lowerX=x-.016,lowerY=y-.147,lowerZ=z+.203;
 const band=loop(trimBand,lowerX,lowerY,lowerZ,.358,.162,-.205);
 const behind=loop(trimBand,lowerX,lowerY+.002,lowerZ-.042,.385,.186,-.205);
 g.add(surround(skinGrid,bright,[behind,loop(trimBand,lowerX,lowerY,lowerZ-.007,.373,.172,-.205),band]),
  panel(band,piano,[lowerX,lowerY,.358,.162]),
  block(.257,.006,.010,lowerX,lowerY+.039,lowerZ+.014,smoke),
  block(.195,.020,.008,lowerX,lowerY-.036,lowerZ+.018,smoke));
 for(let i=0;i<7;i++)g.add(block(.018,.006,.009,lowerX+(i-3)*.035,lowerY+.020,lowerZ+.017,mats.lower));
 for(let i=0;i<6;i++)g.add(block(.015,.006,.009,lowerX+(i-2.5)*.032,lowerY-.060,lowerZ+.021,mats.lower));
 for(const side of [-1,1]){
   const kx=lowerX+side*.128;
   g.add(knob(.023,kx,lowerY-.038,lowerZ+.010,bright),knob(.018,kx,lowerY-.038,lowerZ+.023,piano));
 }
 // Tapered gloss-black tunnel and independent rotary controller. No
 // physical/dynamic controls are duplicated or moved by these fittings.
 const bridge=block(.308,.090,.277,.012,y-.308,z+.409,mats.lower);bridge.rotation.x=-.16;
 g.add(bridge,block(.240,.013,.237,.005,y-.276,z+.470,piano),
   disc(.034,.009,.107,y-.252,z+.525,bright),disc(.029,.012,.107,y-.239,z+.525,piano),
   block(.046,.008,.039,.106,y-.257,z+.581,smoke));
 return g;
}

const ink='#e1e8ec',cold='#7e9ead',redNeedle='#f36a58';
export function paintF90Clocks(ctx,{speed,rpm,gear,redline}){
 const {width:w,height:h,speedMax,rpmMax}=F90_CLOCKS;
 const arc=(x,y,r,a,b,width,color)=>{
   ctx.beginPath();ctx.arc(x,y,r,a,b);ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
 };
 const text=(s,x,y,px,color)=>{
   ctx.font=`600 ${px}px sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=color;ctx.fillText(String(s),x,y);
 };
 function dial(x,y,r,max,steps,n,format,limit=0){
   const min=f90NeedleAngle(0,max),end=f90NeedleAngle(max,max);
   // Open, brushed-look halo matching the early F90's circular graphics,
   // not the later trapezoidal layout. All marks are drawn, not printed.
   arc(x,y,r+3,min,end,2.1,'#9dacb4');arc(x,y,r-7,min,end,1.35,'#35424a');
   if(limit>0)arc(x,y,r+2,f90NeedleAngle(limit,max),end,4.0,'#9f4139');
   for(let i=0;i<=steps*3;i++){
     const major=i%3===0,a=f90NeedleAngle(i*max/(steps*3),max),c=Math.cos(a),s=Math.sin(a),l=major?12:6;
     ctx.strokeStyle=major?ink:cold;ctx.lineWidth=major?2.45:1.55;ctx.beginPath();
     ctx.moveTo(x+(r-l)*c,y+(r-l)*s);ctx.lineTo(x+r*c,y+r*s);ctx.stroke();
     if(major){const str=format(i/3);if(str!==null)text(str,x+(r-23)*c,y+(r-23)*s,16,ink);}
   }
   const a=f90NeedleAngle(n,max),c=Math.cos(a),s=Math.sin(a);
   ctx.beginPath();ctx.moveTo(x+c*(r-5),y+s*(r-5));
   ctx.lineTo(x-c*11-s*2.7,y-s*11+c*2.7);ctx.lineTo(x-c*11+s*2.7,y-s*11-c*2.7);ctx.closePath();
   ctx.fillStyle=redNeedle;ctx.fill();ctx.beginPath();ctx.arc(x,y,4.0,0,2*PI);ctx.fill();
 }
 ctx.fillStyle='#101419';ctx.fillRect(0,0,w,h);
 // Put the numerical speed and gear slightly below the steering rim arc:
 // they remain quick to read even while the upper gauge marks are behind it.
 dial(166,99,70,speedMax,11,speed,i=>i===11||i%3===0?i*30:null);
 dial(346,99,70,rpmMax,8,rpm,i=>i%2===0?i:null,redline);
 text(Math.round(speed),166,131,25,ink);text('km/h',166,149,10,cold);
 text((rpm/1000).toFixed(1),346,131,23,ink);text('×1000',346,149,11,cold);
 ctx.fillStyle='#25333c';ctx.fillRect(238,107,36,45);
 text(gear<0?'R':gear||1,256,130,30,ink);
 // Outboard fuel/temperature outlines only. No fictional live readings.
 arc(69,118,20,PI*.78,PI*1.52,1.4,'#586d79');arc(443,118,20,PI*1.48,PI*2.22,1.4,'#586d79');
}
