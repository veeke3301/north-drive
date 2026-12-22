import * as T from 'three';

const TAU=Math.PI*2;
const limit=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
export const W212_DIALS=Object.freeze({
 width:600,height:208,speedMax:320,rpmMax:8000,
 centers:Object.freeze([[111,106,82],[300,101,96],[489,106,82]].map(Object.freeze))
});
export function w212Angle(value,max){return Math.PI*(.73+1.54*limit(value/max,0,1));}
export function w212ClockAngles(minute){
 if(!Number.isFinite(minute))return null;
 const n=limit(Math.floor(minute),0,1439);
 return [(n%720)/720*TAU,(n%60)/60*TAU];
}
function canvas(w,h){
 const cv=document.createElement('canvas');cv.width=w;cv.height=h;
 return {cv,ctx:cv.getContext('2d',{alpha:false})};
}
function texture(w,h){
 const {cv,ctx}=canvas(w,h),tx=new T.CanvasTexture(cv);
 tx.colorSpace=T.SRGBColorSpace;tx.generateMipmaps=true;tx.minFilter=T.LinearMipmapLinearFilter;return {ctx,tx};
}
const ring=(ctx,x,y,r,from,to,color,width)=>{
 ctx.beginPath();ctx.arc(x,y,r,from,to);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
};
function line(ctx,x,y,a,inner,outer,color,width){
 const c=Math.cos(a),s=Math.sin(a);
 ctx.beginPath();ctx.moveTo(x+c*inner,y+s*inner);ctx.lineTo(x+c*outer,y+s*outer);
 ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
}
function text(ctx,s,x,y,color,size,weight=500){
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=color;
 ctx.font=weight+' '+size+'px Arial,sans-serif';ctx.fillText(String(s),x,y);
}
function pad(ctx,x,y,r){
 const v=ctx.createRadialGradient(x-r*.25,y-r*.4,r*.10,x,y,r);
 v.addColorStop(0,'#262d30');v.addColorStop(.8,'#1a2024');v.addColorStop(1,'#111517');
 ctx.fillStyle=v;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();
 ring(ctx,x,y,r-2,0,TAU,'#b3afaa',2);ring(ctx,x,y,r-6,0,TAU,'#566267',1);
}
function marks(ctx,x,y,r,count,major,labels,start=.73*Math.PI,end=2.27*Math.PI){
 for(let i=0;i<=count;i++){
   const a=start+(end-start)*i/count,key=i%major===0;
   line(ctx,x,y,a,r-(key?13:8),r-3,key?'#eeeae1':'#929899',key?2.5:1.25);
   if(key&&labels)text(ctx,labels(i),x+Math.cos(a)*(r-24),y+Math.sin(a)*(r-24),'#e1e2df',r>87?13:12,600);
 }
}
export function paintW212Scales(ctx,redline){
 const [left,main,right]=W212_DIALS.centers;
 ctx.fillStyle='#13171a';ctx.fillRect(0,0,600,208);
 for(const d of [left,main,right])pad(ctx,...d);
 const [x,y,r]=left;
 // Unpowered auxiliary scale faces only: fuel and coolant are not simulated.
 for(let i=0;i<2;i++){
   const ox=x+(i?18:-18),range=(i?[1.67,2.29]:[.71,1.33]).map(n=>n*Math.PI);
   ring(ctx,ox,y,r*.58,...range,'#797e7e',1.8);
   marks(ctx,ox,y,r*.63,8,2,null,...range);
 }
 text(ctx,'½',x-24,y-37,'#d7d9d4',12);text(ctx,'°C',x+23,y-36,'#d7d9d4',10);
 text(ctx,'—',x-22,y+15,'#909999',14);text(ctx,'—',x+23,y+15,'#909999',14);
 marks(ctx,...main,64,8,i=>i*5);
 marks(ctx,...right,32,4,i=>i/4);
 ring(ctx,right[0],right[1],right[2]-16,w212Angle(redline,8000),w212Angle(8000,8000),'#ae4e40',4);
 text(ctx,'×1000',right[0],right[1]+35,'#cbd0cf',11);
 text(ctx,'км/ч',main[0],main[1]+55,'#afb7b6',10);
}
export function paintW212Telemetry(ctx,state){
 const [,[x,y,r],[rx,ry,rr]]=W212_DIALS.centers;
 const a=w212Angle(state.speed,320),b=w212Angle(state.rpm,8000);
 // A rim pointer moves around the central multifunction screen, not through it.
 line(ctx,x,y,a,r-28,r-8,'#f76850',4.2);
 line(ctx,rx,ry,b,-8,rr-12,'#fc6953',3.3);
 ctx.fillStyle='#8c8c88';ctx.beginPath();ctx.arc(rx,ry,4.2,0,TAU);ctx.fill();
 ctx.fillStyle='#11191d';ctx.fillRect(x-35,y-26,70,50);
 text(ctx,Math.round(state.speed),x,y-8,'#f4f4ed',23,650);
 const gear=state.gear<0?'R':state.gear===0?'N':Number.isInteger(state.gear)?String(state.gear):'–';
 text(ctx,gear,x,y+13,'#c7c9c4',13,650);
}
function mesh(points,index,mat,uv){
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));
 if(uv)geo.setAttribute('uv',new T.Float32BufferAttribute(uv.flat(),2));
 geo.setIndex(index);geo.computeVertexNormals();return new T.Mesh(geo,mat);
}
const circular=(x,y,z,rx,ry,n=48)=>Array.from({length:n+1},(_,j)=>{
 const a=j/n*TAU;return [x+rx*Math.cos(a),y+ry*Math.sin(a),z-ry*Math.sin(a)*.10];
});
export function makeW212Cluster(cfg,m,profile,{skinGrid,bake}){
 const g=new T.Group(),staticParts=new T.Group(),{ctx,tx}=texture(600,208),staticFace=canvas(600,208);
 paintW212Scales(staticFace.ctx,profile.redline);
 const x=cfg.driverX,y=cfg.dashY+.215,z=cfg.dashZ+.183,f=.00080;
 // Three actual recessed barrels, with a larger centre and metal lips; a
 // single atlas is mapped onto three circular faces, not a square billboard.
 // One upholstered shell joins the three tubes to the deck and shades them.
 // The sculpted front lip stays behind the bright rings at the driver's eye.
 const brow=[[-.273,-.051],[-.256,-.006],[-.237,.039],[-.211,.064],[-.173,.083],[-.146,.088],
   [-.116,.087],[-.083,.095],[-.042,.103],[0,.106],[.046,.102],[.085,.095],
   [.118,.087],[.148,.088],[.174,.083],[.211,.065],[.237,.040],[.257,-.006],[.273,-.051]];
 const section=(dz,lower,scale=1)=>brow.map(([u,h])=>[x+u*scale,y+h-lower,z+dz]);
 staticParts.add(skinGrid([section(-.215,.122,1.12),section(-.135,.045,1.065),
   section(-.071,.013,1.035),section(-.005,0),section(.005,.007),section(-.014,.016,.985)],m.leather));
 for(const side of [-1,1]){
   const wing=side<0?brow.slice(0,6):brow.slice(-6);
   const upper=wing.map(([u,h])=>[x+u,y+h-.014,z-.012]);
   staticParts.add(skinGrid([upper,upper.map(([px,,pz])=>[px,y-.12,pz-.045])],m.leather));
 }
 const points=[],indices=[],uv=[];
 for(const [cx,cy,r] of W212_DIALS.centers){
   const mx=x+(cx-300)*f,my=y+(104-cy)*f,rad=r*f;
   const near=z+.021,back=z-.041;
   const a=circular(mx,my,near,rad+.013,rad+.013),b=circular(mx,my,near+.002,rad+.005,rad+.005);
   staticParts.add(skinGrid([circular(mx,my,back,rad+.018,rad+.018),a],m.leather),
     skinGrid([b,a],m.metal),skinGrid([b,circular(mx,my,z-.010,rad-.001,rad-.001)],m.dark));
   const base=points.length;
   points.push([mx,my,z-.008]);uv.push([cx/600,1-cy/208]);
   for(let i=0;i<=48;i++){
     const a=i/48*TAU,dx=Math.cos(a)*r,dy=Math.sin(a)*r;
     points.push([mx+dx*f,my+dy*f,z-.008-dy*f*.10]);uv.push([(cx+dx)/600,1-(cy-dy)/208]);
     if(i)indices.push(base,base+i,base+i+1);
   }
 }
 const live=mesh(points,indices,new T.MeshBasicMaterial({map:tx}),uv);live.name='w212-live-triple-tubes';
 g.add(bake(staticParts),live);
 let previous='',previousGear=null;
 const read={speed:0,rpm:profile.idleRpm,gear:1};
 function update(s){
   read.speed=Math.max(0,Number(s.speed)||0);read.rpm=Math.max(0,Number(s.rpm)||0);read.gear=s.gear;
   const key=Math.round(read.speed)+':'+Math.round(read.speed*2)+':'+Math.round(read.rpm/20);
   if(previous===key&&previousGear===read.gear)return;
   previous=key;previousGear=read.gear;
   ctx.drawImage(staticFace.cv,0,0);paintW212Telemetry(ctx,read);tx.needsUpdate=true;
 }
 update(read);return {g,update,read};
}
function strip(points,up,depth,skinGrid,mat){
 return skinGrid([points.map(([x,y,z])=>[x,y+up,z-depth]),points],mat);
}
export function makeW212Dash(cfg,m,{dashLeadingEdge,dashStations,skinGrid,block,knob}){
 const g=new T.Group(),{width:w,dashY:y,dashZ:z,driverX:d}=cfg;
 const front=dashStations.map(q=>dashLeadingEdge(cfg,q));
 const cols=[...dashStations,-.88,-.62,-.42,-.19,.13,.42,.66,.87].sort((a,b)=>a-b);
 function at(q){
   const j=Math.max(1,dashStations.findIndex(a=>a>=q)),i=j-1,t=(q-dashStations[i])/(dashStations[j]-dashStations[i]);
   return front[i].map((n,k)=>n+(front[j][k]-n)*t);
 }
 const rows=cols.map(q=>{
   const x=q*w,driver=Math.exp(-((x-d)**4)/.0038),center=Math.exp(-((x-.065)**4)/.0011);
   const hump=.110*driver+.033*center,end=.051*Math.abs(q)**1.85;
   return [at(q),[x,y+.128+hump*.48,z-.19+end],[x,y+.092+hump,z-.049+end],
     [x,y+.070+hump*.70,z+.018+end],[x,y+.029+hump*.24,z+.085+end],[x,y-.234,z+.105+end]];
 });
 g.add(skinGrid(rows[0].map((_,i)=>rows.map(v=>v[i])),m.leather));
 // Wraparound satin fascia and a thin folded highlight instead of a bright flat stripe.
 const trim=[[-.874,y+.005,z+.155],[-.677,y-.026,z+.149],[-.413,y-.038,z+.134],
   [-.168,y-.032,z+.156],[.085,y-.027,z+.186],[.294,y-.019,z+.176],[.564,y+.003,z+.156],[.843,y+.034,z+.148]];
 g.add(strip(trim,.066,.005,skinGrid,m.trim),strip(trim,.004,-.003,skinGrid,m.metal),
   block(.42,.112,.045,.53,y-.116,z+.128,m.lower),block(.089,.012,.014,.52,y-.085,z+.153,m.dark));
 const x=.074,sy=y+.135,sz=z+.076;
 const panel=(ww,hh,dep,xx,yy,zz,mat)=>g.add(block(ww,hh,dep,xx,yy,zz,mat));
 // Build the four surfaces of the recessed display opening: the upper hood
 // projects beyond the glass, but does not protrude into the road sightline.
 panel(.309,.125,.043,x,sy,sz-.020,m.dark);
 panel(.339,.016,.105,x,sy+.067,sz-.003,m.leather);
 panel(.333,.014,.07,x,sy-.066,sz-.003,m.lower);
 for(const s of [-1,1])panel(.020,.130,.092,x+s*.16,sy,sz-.008,m.leather);
 const display=texture(256,96),c=display.ctx;
 c.fillStyle='#10191d';c.fillRect(0,0,256,96);
 c.fillStyle='#34464b';c.fillRect(7,15,242,1);c.fillRect(7,76,242,1);
 text(c,'NORTH DRIVE',128,44,'#c0c6c1',21,600);text(c,'БОРТОВАЯ СИСТЕМА',128,66,'#8e9f9e',10);
 const screen=new T.Mesh(new T.PlaneGeometry(.275,.094),new T.MeshBasicMaterial({map:display.tx}));
 screen.position.set(x,sy,sz+.003);g.add(screen);
 const stackZ=z+.196,vy=y+.018;
 panel(.421,.081,.037,x,vy,stackZ-.012,m.trim);
 function outlet(xx,yy,zz,ww,hh){
   panel(ww+.008,hh+.008,.017,xx,yy,zz-.004,m.metal);
   panel(ww,hh,.014,xx,yy,zz+.001,m.dark);
   for(let j=0;j<4;j++)panel(ww*.93,.0028,.011,xx,yy+(1.5-j)*hh*.205,zz+.012,m.lower);
   for(const s of [-1,1])panel(.0038,hh*.81,.009,xx+s*ww*.221,yy,zz+.012,m.trim);
   panel(.023,.005,.009,xx,yy+.003,zz+.018,m.metal);
 }
 for(const s of [-1,1]){
   outlet(x+s*.115,vy,stackZ,.149,.061);
   outlet(s*w*.83,y+.029,z+.167,.102,.056);
 }
 const cy=vy+.001,cz=stackZ+.019;
 panel(.067,.064,.017,x,cy,cz-.003,m.metal);panel(.059,.055,.010,x,cy,cz+.005,m.dark);
 const clock=texture(80,72);const ck=clock.ctx;ck.fillStyle='#c7c6bb';ck.fillRect(0,0,80,72);
 for(let i=0;i<12;i++)line(ck,40,36,i*TAU/12,24,29,'#30332e',i%3?2.5:4);
 const face=new T.Mesh(new T.PlaneGeometry(.052,.049),new T.MeshBasicMaterial({map:clock.tx}));face.position.set(x,cy,cz+.012);g.add(face);
 const liveClock=new T.Group();liveClock.name='w212-world-clock';liveClock.position.set(x,cy,cz+.0135);
 const hands=[.013,.018].map((len,i)=>{
   const pivot=new T.Group(),hand=block(i?.0022:.0027,len,.0008,0,len*.41,i*.0008,m.dark);
   pivot.add(hand);liveClock.add(pivot);return pivot;
 });
 function setMinutes(n){const a=w212ClockAngles(n);liveClock.visible=Boolean(a);
   if(a)hands.forEach((v,i)=>{v.rotation.z=-a[i];});}
 setMinutes(null); // world clock is optional; do not imply a made-up time.
 const ry=y-.105,rz=z+.205;
 panel(.337,.113,.029,x,ry,rz,m.dark);
 for(let j=0;j<4;j++){
   panel(.054,.017,.007,x-.122,ry+(.041-j*.023),rz+.020,m.lower);
   for(let i=0;i<3;i++)panel(.020,.016,.007,x+.089+i*.023,ry+(.041-j*.023),rz+.020,m.lower);
 }
 panel(.114,.004,.006,x,ry+.033,rz+.021,m.trim);
 g.add(knob(.018,x,ry-.007,rz+.018,m.metal),knob(.013,x,ry-.007,rz+.025,m.dark));
 for(let j=0;j<11;j++)panel(.024,.017,.011,x+(j-5)*.026,ry-.070,rz+.020,j===5?m.dark:m.trim);
 panel(.316,.078,.031,x,ry-.132,rz+.014,m.lower);
 panel(.243,.020,.013,x,ry-.123,rz+.035,m.dark);
 for(const s of [-1,1])g.add(knob(.017,x+s*.138,ry-.128,rz+.035,m.metal));
 panel(.256,.10,.39,.010,y-.342,z+.439,m.lower);
 panel(.214,.031,.24,.010,y-.275,z+.435,m.trim);
 return {g,liveClock,setMinutes};
}
