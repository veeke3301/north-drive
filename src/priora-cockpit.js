import {BufferGeometry,DoubleSide,Float32BufferAttribute,Group,Mesh,MeshBasicMaterial,MeshStandardMaterial} from 'three';

export const PRIORA_CLOCKS=Object.freeze({width:560,height:206,speedLimit:200,rpmLimit:8000});
const UPPER=[
 [-.211,-.081],[-.224,-.027],[-.214,.027],[-.178,.074],[-.125,.099],[-.054,.116],
 [.008,.118],[.079,.106],[.147,.082],[.196,.042],[.217,-.015],[.213,-.082],[.168,-.100],
 [-.171,-.100],
];
const INNER=[
 [-.199,-.073],[-.206,-.023],[-.195,.021],[-.162,.063],[-.115,.084],[-.051,.100],
 [.008,.105],[.074,.095],[.133,.075],[.179,.036],[.200,-.015],[.198,-.072],
 [.158,-.087],[-.158,-.087],
];
export const prioraClusterOrigin=cfg=>[cfg.driverX,cfg.dashY+.166,cfg.dashZ+.198];

function mesh(points,indices,material,uv){
 const g=new BufferGeometry();
 g.setAttribute('position',new Float32BufferAttribute(points.flat(),3));
 if(uv)g.setAttribute('uv',new Float32BufferAttribute(uv,2));
 g.setIndex(indices);g.computeVertexNormals();
 return new Mesh(g,material);
}
function surface(sections,material,closed=false){
 const n=sections[0].length,indices=[];
 for(let r=1;r<sections.length;r++)for(let i=0;i<n-(closed?0:1);i++){
   const j=(i+1)%n,a=(r-1)*n,b=r*n;
   indices.push(a+i,b+i,b+j,a+i,b+j,a+j);
 }
 return mesh(sections.flat(),indices,material);
}
export function makePrioraCluster(cfg,mats,texture){
 const g=new Group(),[x,y,z]=prioraClusterOrigin(cfg),ring=(outline,depth,sx,sy,lift)=>
   outline.map(([a,b])=>[x+a*sx,y+b*sy+lift,z+depth]);
 const shell=surface([
   ring(UPPER,-.248,1.12,.66,-.05),ring(UPPER,-.145,1.055,.83,-.023),
   ring(UPPER,-.028,1,.99,0),ring(UPPER,.002,.993,.99,-.002),ring(INNER,-.019,1,1,0),
 ],mats.leather,true);
 shell.name='priora-2170-moulded-binnacle';g.add(shell);
 const marks=[],uv=[],loops=[...INNER,[0,0]];
 for(const [a,b] of loops){marks.push([x+a,y+b,z-.025-b*.11]);uv.push(.5+a/.414,(b+.090)/.196);}
 const indices=[];
 for(let n=0;n<INNER.length;n++)indices.push(INNER.length,(n+1)%INNER.length,n);
 const face=mesh(marks,indices,new MeshBasicMaterial({map:texture}),uv);
 face.name='priora-live-analog-face';g.add(face);
 return g;
}

/* Authored pre-facelift padded visor and passenger airbag shelf. Keep the
   original cowl and windscreen mounting curve; close the cut on both sides. */
export function makePrioraDash(cfg,mats,{dashStations,dashLeadingEdge,skinGrid,block}){
 const {width:w,driverX:d,dashY:y,dashZ:z}=cfg,g=new Group();
 const xs=[...new Set([...dashStations,-.9,-.65,-.40,-.19,-.07,.08,.19,.38,.63,.88])].sort((a,b)=>a-b);
 const cowl=dashStations.map(x=>dashLeadingEdge(cfg,x));
 const seam=x=>{
   const i=Math.max(1,dashStations.findIndex(k=>k>=x)),a=dashStations[i-1],b=dashStations[i],u=(x-a)/(b-a);
   return cowl[i-1].map((v,k)=>v+(cowl[i][k]-v)*u);
 };
 const crown=x=>Math.exp(-((x*w-d)**2)/.085);
 const shoulder=x=>Math.abs(x)**1.92*.077;
 const row=(depth,lift,flair)=>xs.map(x=>[x*w,y+lift+flair*crown(x)-.10*shoulder(x),z+depth+.75*shoulder(x)]);
 const edge=xs.map(seam);
 g.add(skinGrid([edge,row(-.203,.107,.079),row(-.050,.078,.050),row(.061,.026,.031),
   row(.091,-.071,.016),row(.046,-.258,0)],mats.leather),
   skinGrid([edge.map(([a,b,c])=>[a,b-.006,c-.011]),edge.map(([a,b,c])=>[a,b-.006,c+.011])],mats.liner));
 // Distinct passenger-side glovebox plane and inset catch, not room-side chrome.
 g.add(block(.378,.126,.029,.479,y-.139,z+.105,mats.lower),
   block(.096,.012,.014,.488,y-.096,z+.128,mats.dark),
   block(.324,.006,.014,.476,y-.071,z+.120,mats.trim));
 for(const side of [-1,1]){
   const slit=block(.147,.005,.033,side*.628,y+.117,z-.305,mats.dark);
   slit.rotation.y=side*.16;g.add(slit);
 }
 return g;
}

/* Downward-sloping satin waterfall with actual bounded recesses for the
   two rectangular vents and the DIN bay. Controls below it are the stock rig. */
const stackRows=[
 [ .124,.141,.082],[ .103,.163,.108],[ .073,.170,.138],[ .012,.177,.187],
 [-.073,.176,.212],[-.087,.172,.219],[-.153,.171,.245],[-.217,.161,.273],
 [-.268,.145,.303],[-.290,.129,.312],
];
const satin=new MeshStandardMaterial({color:0x98a0a4,roughness:.57,metalness:.20,side:DoubleSide});
const slot=new MeshStandardMaterial({color:0x11151a,roughness:.87,side:DoubleSide});
const hazard=new MeshStandardMaterial({color:0xac493b,roughness:.65});
export function makePrioraCenterStack(cfg,mats,{block,knob}){
 const {dashY:y,dashZ:z,width}=cfg,g=new Group(),origin=.048;
 g.name='priora-2170-silver-center-stack';
 const v=(x,h,d)=>[origin+x,y+h,z+d];
 const depth=h=>{
   const j=Math.max(1,stackRows.findIndex(n=>n[0]<=h));
   const [y0,,d0]=stackRows[j-1],[y1,,d1]=stackRows[j];
   return d0+(d1-d0)*(y0-h)/(y0-y1);
 };
 const pt=(x,h,delta=0)=>v(x,h,depth(h)+delta);
 const strips=(y0,y1,lo0,hi0,lo1,hi1,mat=satin,d=0)=>mesh([
   pt(lo0,y0,d),pt(hi0,y0,d),pt(hi1,y1,d),pt(lo1,y1,d),
 ],[0,2,1,0,3,2],mat);
 const cut=(h,l,a,b)=>{
   const rim=[pt(a,h),pt(b,h),pt(b,l),pt(a,l)];
   const recessed=[pt(a+.004,h-.004,-.027),pt(b-.004,h-.004,-.027),pt(b-.004,l+.004,-.027),pt(a+.004,l+.004,-.027)];
   g.add(surface([rim,recessed],mats.trim,true),mesh(recessed,[0,2,1,0,3,2],slot));
 };
 const register=[[-.146,-.031],[.031,.146]];
 for(let i=0;i<stackRows.length-1;i++){
   const [a,wa]=stackRows[i],[b,wb]=stackRows[i+1];
   if(i===2){
     const left=register[0],right=register[1];
     g.add(strips(a,b,-wa,left[0],-wb,left[0]),strips(a,b,left[1],right[0],left[1],right[0]),strips(a,b,right[1],wa,right[1],wb));
     for(const [lo,hi] of register)cut(a,b,lo,hi);
   }else if(i===5){
     g.add(strips(a,b,-wa,-.145,-wb,-.145),strips(a,b,.145,wa,.145,wb));cut(a,b,-.145,.145);
   }else g.add(strips(a,b,-wa,wa,-wb,wb));
 }
 for(const [lo,hi] of register){
   for(let j=0;j<5;j++){
     const h=.022+j*.009;
     g.add(block(hi-lo-.012,.004,.014,origin+(lo+hi)/2,y+h,z+depth(h)-.011,mats.lower));
   }
   const x0=origin+(lo+hi)/2;
   g.add(block(.020,.008,.008,x0,y+.045,z+depth(.045)-.003,mats.trim));
 }
 const centerVent=depth(.046);
 g.add(block(.044,.045,.009,origin,y+.046,z+centerVent+.007,mats.dark));
 g.add(mesh([pt(-.009,.042,.016),pt(.009,.042,.016),pt(0,.062,.016)],[0,1,2],hazard));
 const clockH=-.039,clockZ=z+depth(clockH)+.011;
 g.add(knob(.034,origin,y+clockH,clockZ,mats.metal),knob(.029,origin,y+clockH,clockZ+.006,mats.dark));
 for(let n=0;n<12;n++){
   const a=n*Math.PI/6,mark=block(.003,n%3===0?.009:.004,.002,
      origin+.022*Math.sin(a),y+clockH+.022*Math.cos(a),clockZ+.019,mats.metal);
   mark.rotation.z=-a;g.add(mark);
 }
 const hour=block(.003,.012,.003,origin-.004,y+clockH+.004,clockZ+.021,mats.lower);
 hour.rotation.z=.62;
 const minute=block(.002,.021,.002,origin+.008,y+clockH+.006,clockZ+.022,mats.metal);
 minute.rotation.z=-.88;g.add(hour,minute);
 for(const side of [-1,1]){
   g.add(block(.053,.023,.009,origin+side*.088,y-.044,z+depth(-.044)+.010,mats.dark));
   g.add(block(.011,.005,.004,origin+side*.092,y-.043,z+depth(-.044)+.017,mats.trim));
   const vent=block(.095,.038,.029,side*width*.85,y+.005,z+.126,mats.dark);
   vent.rotation.y=side*.11;g.add(vent);
   for(let k=0;k<4;k++)g.add(block(.075,.003,.008,side*width*.85,y-.004+k*.006,z+.144,mats.lower));
 }
 // Cassette/radio length and an unbranded pocket remain distinct levels.
 g.add(block(.278,.033,.020,origin,y-.178,z+depth(-.178)+.000,mats.trim),
   block(.096,.006,.005,origin,y-.17,z+depth(-.178)+.016,mats.dark));
 for(const x of [-.094,0,.094]){
   const h=-.229,p=z+depth(h)+.009;
   g.add(knob(.033,origin+x,y+h,p,mats.trim),knob(.029,origin+x,y+h,p+.004,mats.dark),
     block(.003,.009,.003,origin+x+.013,y+h+.014,p+.019,mats.metal));
 }
 g.add(block(.248,.062,.296,origin,y-.325,z+.373,mats.lower));
 return g;
}
const START=Math.PI*.94,SWEEP=Math.PI*1.10;
export function prioraNeedleAngle(v,max){
 v=Number.isFinite(v)?Math.max(0,Math.min(v,max)):0;
 return START+SWEEP*v/max;
}
export function paintPrioraClocks(ctx,{speed,rpm,gear,redline}){
 const arc=(x,y,r,a,b,width,color)=>{ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=width;ctx.arc(x,y,r,a,b);ctx.stroke();};
 const label=(s,x,y,color,size=14)=>{
   ctx.textAlign='center';ctx.font='650 '+size+'px system-ui, sans-serif';ctx.fillStyle=color;ctx.fillText(String(s),x,y);
 };
 const tick=(x,y,a,l,r,color,width)=>{
   ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=width;ctx.moveTo(x+Math.cos(a)*l,y+Math.sin(a)*l);
   ctx.lineTo(x+Math.cos(a)*r,y+Math.sin(a)*r);ctx.stroke();
 };
 function needle(x,y,a,r){
   const mx=Math.cos(a),my=Math.sin(a);
   ctx.beginPath();ctx.moveTo(x+mx*(r-8),y+my*(r-8));
   ctx.lineTo(x-mx*8+my*2.7,y-my*8-mx*2.7);ctx.lineTo(x-mx*8-my*2.7,y-my*8+mx*2.7);
   ctx.closePath();ctx.fillStyle='#ff7853';ctx.fill();
   ctx.beginPath();ctx.arc(x,y,5,0,Math.PI*2);ctx.fillStyle='#222329';ctx.fill();
 }
 function dial(x,y,r,max,inc,actual,unit,warning=0){
   arc(x,y,r-2,START,START+SWEEP,2,'#acb8ae');
   if(warning&&warning<max)arc(x,y,r-8,prioraNeedleAngle(warning,max),START+SWEEP,4.4,'#c24e37');
   const count=max/inc;
   for(let i=0;i<=count*4;i++){
     const a=START+SWEEP*i/(count*4),major=i%4===0,strong=major&&(max===8||i%8===0);
     tick(x,y,a,r-(major?15:9),r-4,major?'#e7e7dc':'#8c958c',major?2.45:1.55);
     if(major){const tr=r-27;label(i/4*inc,x+Math.cos(a)*tr,y+Math.sin(a)*tr+4,'#edf2e8',strong?16:11);}
   }
   label(unit,x,y+r*.24,'#c0d0be',13);
   needle(x,y,prioraNeedleAngle(actual,max),r);
 }
 function aux(x,y,r,legend){
   arc(x,y,r,START,START+SWEEP,1.8,'#89998c');
   for(let j=0;j<7;j++)tick(x,y,START+j/6*SWEEP,r-9,r-4,'#9dac9d',1.8);
   label(legend,x,y+14,'#bdc9be',12);
 }
 ctx.fillStyle='#222626';ctx.fillRect(0,0,PRIORA_CLOCKS.width,PRIORA_CLOCKS.height);
 dial(130,131,84,PRIORA_CLOCKS.rpmLimit/1000,1,rpm/1000,'×1000',redline/1000);
 dial(297,126,104,PRIORA_CLOCKS.speedLimit,20,speed,'km/h');
 aux(434,128,45,'°C');aux(504,147,34,'ТОПЛ.');
 ctx.fillStyle='#31443b';ctx.fillRect(257,147,82,28);
 label('ПЕР. '+(gear<0?'R':gear||1),298,166,'#c5e0bb',15);
}
