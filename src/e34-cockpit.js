import {BufferGeometry,Float32BufferAttribute,Group,Mesh,MeshBasicMaterial,CanvasTexture,LinearMipmapLinearFilter,MeshStandardMaterial,SRGBColorSpace} from 'three';

export const E34_CLOCKS=Object.freeze({
 width:640,height:244,textureWidth:512,textureHeight:196,speedLimit:300,rpmLimit:8000,
 inset:Object.freeze({width:.417,height:.164}),
});
export const e34BinnacleCenter=cfg=>[cfg.driverX,cfg.dashY+.186,cfg.dashZ+.173];
const around=[
 [-.227,-.101],[-.227,.025],[-.205,.069],[-.162,.097],[-.087,.111],
 [0,.115],[.087,.111],[.162,.097],[.205,.069],[.227,.025],[.227,-.101],
];
const inside=[
 [-.208,-.082],[-.208,.024],[-.188,.056],[-.146,.080],[-.075,.082],
 [0,.082],[.075,.082],[.146,.080],[.188,.056],[.208,.024],[.208,-.082],
];
function mesh(positions,indices,material,uv){
 const g=new BufferGeometry();
 g.setAttribute('position',new Float32BufferAttribute(positions,3));
 if(uv)g.setAttribute('uv',new Float32BufferAttribute(uv,2));
 g.setIndex(indices);g.computeVertexNormals();
 return new Mesh(g,material);
}
function ring(outline,[dx,dy,dz,sx,sy,rise]){
 return outline.map(([x,y])=>[dx+x*sx,dy+y*sy+rise,dz]);
}
/* Handmade continuous plastic hood, integrated into the dash instead of a
   floating rectangle. The face is tilted away low and sits inside the rim. */
export function makeE34Binnacle(cfg,mats,texture){
 const g=new Group(),center=e34BinnacleCenter(cfg),[x,y,z]=center;
 g.name='e34-analog-binnacle';
 const outlines=[
  ring(around,[x,y,z-.238,1.10,.66,-.034]),
  ring(around,[x,y,z-.126,1.04,.92,-.008]),
  ring(around,[x,y,z-.027,1,1,0]),
  ring(around,[x,y,z+.004,1,.985,-.002]),
  ring(inside,[x,y,z-.013,1,1,0]),
 ];
 const indices=[],n=around.length;
 for(let r=1;r<outlines.length;r++)for(let i=0;i<n;i++){
   const j=(i+1)%n,a=(r-1)*n,b=r*n;
   indices.push(a+i,b+i,b+j,a+i,b+j,a+j);
 }
 const shell=mesh(outlines.flat(2),indices,mats.leather);
 shell.name='e34-binnacle-hood';g.add(shell);
 const marks=[],uv=[],points=[...inside,[0,0]];
 for(const [a,b] of points){
   marks.push(x+a,y+b,z-.016-b*.12);
   uv.push(.5+a/E34_CLOCKS.inset.width,.5+b/E34_CLOCKS.inset.height);
 }
 const faceIndices=[];
 for(let i=0;i<n;i++)faceIndices.push(n,(i+1)%n,i);
 const dial=mesh(marks,faceIndices,new MeshBasicMaterial({map:texture}),uv);
 dial.name='e34-live-analog-face';
 g.add(dial);
 return g;
}

// A small original tile for the recessed air outlet; no downloaded textures.
let ventFinish;
function e34VentFinish(){
 if(ventFinish)return ventFinish;
 const im=document.createElement('canvas');im.width=256;im.height=96;
 const c=im.getContext('2d',{alpha:false});
 c.fillStyle='#41454a';c.fillRect(0,0,256,96);
 c.fillStyle='#20262b';c.fillRect(2,2,252,92);
 for(let j=0;j<9;j++){
   const y=4+j*10;
   c.fillStyle='#444b50';c.fillRect(5,y+3,246,3);
   c.fillStyle='#656a6d';c.fillRect(6,y+6,244,1.5);
 }
 const tex=new CanvasTexture(im);tex.colorSpace=SRGBColorSpace;tex.generateMipmaps=true;tex.minFilter=LinearMipmapLinearFilter;
 ventFinish=new MeshStandardMaterial({map:tex,color:0xbbbdc1,roughness:.80,metalness:.03});
 return ventFinish;
}
/* E34-only shelf and soft rollover above the glovebox. The first row is
   literally the existing windshield/cowl edge, shared with the bonnets and
   A-pillar seals. Nothing here changes the seating or future glass mounting. */
export function makeE34Dash(cfg,mats,{dashLeadingEdge,dashStations,skinGrid,block}){
 const g=new Group(),{width:w,dashY:y,dashZ:z,driverX:d}=cfg;
 const stations=[...new Set([...dashStations,-.92,-.79,-.67,-.55,-.43,-.31,-.18,-.045,.09,.23,.39,.56,.67,.73,.88])].sort((a,b)=>a-b);
 const cowl=dashStations.map(x=>dashLeadingEdge(cfg,x));
 // Resample the unchanged, piecewise-linear cowl edge. Evaluating a smooth
 // curve at new stations could otherwise leave a hairline under the glass.
 const existingEdge=x=>{
   const i=Math.max(1,dashStations.findIndex(s=>s>=x));
   const a=dashStations[i-1],b=dashStations[i],u=(x-a)/(b-a);
   return cowl[i-1].map((v,k)=>v+(cowl[i][k]-v)*u);
 };
 const shoulder=x=>Math.abs(x)**1.92*.077;
 const shoulderTop=x=>Math.exp(-((x*w-d)**2)/.101);
 const row=(depth,lift,roll,shift)=>stations.map(x=>[
   x*w,y+lift+roll*shoulderTop(x)+shift*shoulder(x),z+depth+.68*shoulder(x),
 ]);
 g.add(skinGrid([stations.map(existingEdge),row(-.19,.110,.062,-.18),row(-.034,.077,.055,-.15),
   row(.068,.005,.029,-.05),row(.094,-.078,.011,0),row(.054,-.248,0,0)],mats.leather));
 // A recessed continuous closure overlaps the tessellated joint on both
 // sides without changing the existing windshield mounting curve.
 const seam=stations.map(existingEdge);
 g.add(skinGrid([seam.map(([x,h,z0])=>[x,h-.006,z0-.009]),
   seam.map(([x,h,z0])=>[x,h-.006,z0+.009])],mats.liner));
 // The original register sits in the flat leading shelf. Projecting it on
 // the sloping rollover instead makes its rows nearly edge-on to the eye.
 // A single mipmapped material resolves the vanes without flickering on Low.
 const front=stations.map(existingEdge),back=row(-.19,.110,.062,-.18);
 const surf=(x,t)=>{
   const i=Math.max(1,stations.findIndex(q=>q*w>=x)),l=i-1,u=(x/w-stations[l])/(stations[i]-stations[l]);
   const mix=(a,b,k)=>a+(b-a)*k;
   return [x,...[1,2].map(j=>mix(mix(front[l][j],front[i][j],u),mix(back[l][j],back[i][j],u),t)+(j===1?.003:0))];
 };
 const gp=[],idx=[],uv=[],n=18;
 for(const t of [.09,.17,.84,.93]){
   const corner=t<.16||t>.85?.010:0,lo=-.067+corner+t*.019,hi=.388-corner+t*.016;
   for(let j=0;j<n;j++){
     const u=j/(n-1);gp.push(...surf(lo+(hi-lo)*u,t));uv.push(u,1-(t-.09)/.84);
   }
 }
 for(let r=1;r<4;r++)for(let j=0;j<n-1;j++){
   const k=(r-1)*n+j;idx.push(k,k+n,k+n+1,k,k+n+1,k+1);
 }
 const register=mesh(gp,idx,e34VentFinish(),uv);register.name='e34-dashboard-air-register';g.add(register);
 // Tight side trim and horizontal glovebox seam, under rather than over
 // the broad upper deck. No bright modern metal bar across the passenger side.
 for(const s of [-1,1]){
   const edge=block(w*.51,.035,.021,s*.47*w,y-.048,z+.095+s*.016,mats.trim);
   edge.rotation.y=-.068;g.add(edge);
 }
 g.add(block(.378,.101,.027,.449,y-.155,z+.082,mats.lower),
   block(.092,.014,.014,.478,y-.112,z+.098,mats.dark));
 // Shallow parallel defrost registers molded into the E34 shelf.
 for(const side of [-1,1]){
   for(let i=0;i<5;i++){
     const x=side*(.56+i*.025);
     const slit=block(.012,.006,.064,x,y+.104+.058*shoulderTop(x/w),z-.225+.073*(i/4),mats.dark);
     slit.rotation.y=side*.16;g.add(slit);
   }
 }
 return g;
}
export function makeE34CenterStack(cfg,mats,{block,vent,knob}){
 const g=new Group(),y=cfg.dashY,z=cfg.dashZ;
 g.name='e34-center-stack';
 // Local shell turns toward the driver; the steering, gear and parking
 // brake assemblies are intentionally still on their existing coordinates.
 g.position.set(cfg.driverX*.10,y,z+.230);
 g.rotation.y=-.18;
 const parts=[
  block(.326,.211,.040,0,-.125,-.016,mats.dark),
  block(.309,.008,.012,0,-.078,.011,mats.trim),
  block(.213,.030,.012,-.021,-.120,.009,mats.dark),
  block(.111,.011,.007,-.021,-.114,.019,mats.trim),
  knob(.014,.110,-.125,.012,mats.lower),
  block(.298,.038,.016,0,-.173,.009,mats.lower),
 ];
 for(const s of [-1,1])parts.push(vent(.141,.065,s*.077,-.031,.003,'square',mats));
 for(let i=0;i<6;i++)parts.push(block(.017,.010,.009,-.097+i*.035,-.144,.017,mats.lower));
 for(const x of [-.092,0,.092])parts.push(knob(.018,x,-.195,.017,mats.dark));
 g.add(...parts);
 return g;
}
const START=Math.PI*.75,SWEEP=Math.PI*1.5;
export function e34NeedleAngle(value,max){
 const v=Number.isFinite(value)?Math.min(max,Math.max(0,value)):0;
 return START+SWEEP*(v/max);
}
export function paintE34Clocks(ctx,{speed,rpm,gear,redline}){
 const text=(s,x,y,color,size=14)=>{
   ctx.textAlign='center';ctx.fillStyle=color;ctx.font='650 '+size+'px system-ui, sans-serif';
   ctx.fillText(String(s),x,y);
 };
 const arc=(x,y,r,a,b,color,width)=>{
   ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.arc(x,y,r,a,b);ctx.stroke();
 };
 const line=(x,y,x2,y2,color,width)=>{
   ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.stroke();
 };
 const radial=(x,y,a,r)=>[x+Math.cos(a)*r,y+Math.sin(a)*r];
 function needle(x,y,r,a){
   const mx=Math.cos(a),my=Math.sin(a),tip=radial(x,y,a,r-9);
   ctx.beginPath();ctx.moveTo(...tip);ctx.lineTo(x-mx*10+my*3.2,y-my*10-mx*3.2);
   ctx.lineTo(x-mx*10-my*3.2,y-my*10+mx*3.2);ctx.closePath();
   ctx.fillStyle='#ff8055';ctx.fill();
   ctx.beginPath();ctx.arc(x,y,5.3,0,Math.PI*2);ctx.fillStyle='#25262a';ctx.fill();
 }
 function dial(x,y,r,max,inc,value,caption,kRed){
   ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle='#111114';ctx.fill();
   arc(x,y,r-1,START,START+SWEEP,'#3b3b40',1.8);
   if(kRed)arc(x,y,r-8,e34NeedleAngle(kRed,max),START+SWEEP,'#c84d38',5.0);
   const count=max/inc;
   for(let n=0;n<=count*4;n++){
     const a=START+SWEEP*n/(count*4),major=n%4===0,stem=major?15:n%2===0?10:7;
     const a0=radial(x,y,a,r-4-stem),a1=radial(x,y,a,r-4);
     line(a0[0],a0[1],a1[0],a1[1],major?'#ded6c9':'#8c8275',major?2.45:1.55);
     const labeled=max===300?n%12===0:n%8===0;
     if(major&&labeled){
       const [tx,ty]=radial(x,y,a,r-29);
       text(n/4*inc,tx,ty+6,'#fff2e4',max===300?22:24);
     }
   }
   text(caption,x,y+r*.49,'#d7c8b7',14);
   needle(x,y,r,e34NeedleAngle(value,max));
 }
 const aux=(x,unit,left,right)=>{
   const y=141,r=40;
   ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle='#111114';ctx.fill();
   arc(x,y,r-4,START,START+SWEEP,'#4e453c',1.5);
   for(let n=0;n<=8;n++){
     const a=START+SWEEP*n/8,p0=radial(x,y,a,r-8-(n%4===0?9:5)),p1=radial(x,y,a,r-7);
     line(...p0,...p1,'#b3a89a',n%4===0?1.8:1);
   }
   text(left,x-18,y+23,'#bcb19e',12);text(right,x+18,y+23,'#bcb19e',12);text(unit,x,y-9,'#bcb19e',11);
 };
 ctx.fillStyle='#17171a';ctx.fillRect(0,0,E34_CLOCKS.width,E34_CLOCKS.height);
 ctx.fillStyle='#111114';ctx.fillRect(18,189,604,34);
 aux(63,'ТОПЛ.', '0','1');
 dial(206,105,91,E34_CLOCKS.speedLimit,20,speed,'km/h',0);
 dial(434,105,91,E34_CLOCKS.rpmLimit/1000,1,rpm/1000,'1/min ×1000',redline/1000);
 aux(577,'°C','C','H');
 ctx.fillStyle='#35251a';ctx.fillRect(275,192,90,25);
 text('ПЕР. '+(gear<0?'R':gear||1),320,210,'#f3a768',14);
 for(const x of [198,379,407,422]){
   ctx.fillStyle='#292521';ctx.fillRect(x,201,18,6);
 }
}
