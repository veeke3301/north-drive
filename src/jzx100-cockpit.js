import * as T from 'three';

const PI=Math.PI, clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const warm='#e6bc7e', needle='#ed9b53', warning='#a44936';
export const JZX_CLOCKS=Object.freeze({width:512,height:192,speedMax:180,rpmMax:8000});
export function jzxNeedleAngle(v,max){return PI*(.755+1.49*clamp(v/max,0,1));}
export function jzxClusterOrigin(cfg){return [cfg.driverX-.002,cfg.dashY+.207,cfg.dashZ+.189];}

// A molded continuous pad; its foremost edge is shared with the existing
// cowl and windscreen mesh. A shallow bridge overlaps that older seam.
export function makeJzxDash(cfg,mats,{dashLeadingEdge,dashStations,skinGrid,block}){
 const {width:w,dashY:y,dashZ:z,driverX:d}=cfg,g=new T.Group();
 const across=[...dashStations,-.87,-.34,-.16,.13,.35,.47,.59,.725,.85].sort((a,b)=>a-b);
 const leading=across.map(s=>{
   const i=Math.max(1,dashStations.findIndex(k=>k>=s)),a=dashStations[i-1],b=dashStations[i],t=(s-a)/(b-a);
   const end=dashLeadingEdge(cfg,b);
   return dashLeadingEdge(cfg,a).map((v,j)=>v+(end[j]-v)*t);
 });
 g.add(skinGrid([leading.map(([x,yy,zz])=>[x,yy-.009,zz-.025]),
   leading.map(([x,yy,zz])=>[x,yy-.009,zz+.032])],mats.liner));
 const sweep=(s,f)=>{
   const x=s*w, arch=Math.exp(-((x-d)**4)/.013),
     shoulder=Math.abs(s)**1.92*.071, rise=.130*arch+.021*Math.exp(-((x+.10)**2)/.024);
   // Higher shoulder on the right, descending softly toward the passenger.
   return [[x,y+.127+rise*.74,z-.220+shoulder],
     [x,y+.106+rise,z-.068+shoulder],
     [x,y+.061+rise*.79,z+.045+shoulder],
     [x,y-.025+rise*.28,z+.091+shoulder],
     [x,y-.260+rise*.12,z+.062+shoulder]][f];
 };
 // The first row interpolates on exactly the original cowl's segments.
 g.add(skinGrid([leading,...Array.from({length:5},(_,i)=>across.map(s=>sweep(s,i)))],mats.leather));
 const box=block(.487,.169,.034,-.483,y-.129,z+.122,mats.lower);
 box.rotation.y=-.068;box.rotation.x=-.14;g.add(box);
 const latch=block(.065,.017,.013,-.471,y-.090,z+.148,mats.dark);
 latch.rotation.y=-.068;g.add(latch);
 return g;
}

let woven;
function smokedWeave(){
 if(woven)return woven;
 const cv=document.createElement('canvas');cv.width=cv.height=64;
 const cx=cv.getContext('2d',{alpha:false}),img=cx.createImageData(64,64);
 // A small original graphite/brown repeating twill, not scanned carbon.
 for(let y=0;y<64;y++)for(let x=0;x<64;x++){
   const j=4*(64*y+x), side=((x>>1)+(y>>1))%4,
     v=(side<2?60:41)+7*Math.sin((x-y)*PI*.5)+(x%2-y%2)*2;
   img.data[j]=v;img.data[j+1]=v-2;img.data[j+2]=v-6;img.data[j+3]=255;
 }
 cx.putImageData(img,0,0);
 const tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;
 tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;tex.anisotropy=2;
 woven=new T.MeshStandardMaterial({map:tex,color:0xffffff,roughness:.55,metalness:.18,
   emissive:0x282319,emissiveIntensity:.13});
 return woven;
}

export function makeJzxCenterStack(cfg,mats,{block,knob}){
 const {dashY:y,dashZ:z}=cfg,g=new T.Group(),smoke=smokedWeave();
 const ash=new T.MeshStandardMaterial({color:0x303638,roughness:.72,emissive:0x303638,emissiveIntensity:.12}),
   lcd=new T.MeshStandardMaterial({color:0x555449,roughness:.59,emissive:0x574e36,emissiveIntensity:.10}),
   orange=new T.MeshStandardMaterial({color:0x6a483d,roughness:.71,emissive:0x7d312a,emissiveIntensity:.17});
 function outlet(x0,y0,z0,w0,h0){
   g.add(block(w0,h0,.027,x0,y0,z0,mats.leather),
     block(w0*.86,h0*.82,.011,x0,y0,z0+.014,mats.dark));
   for(let j=-2;j<=2;j++)g.add(block(w0*.79,.004,.013,x0,y0+j*h0*.136,z0+.018,ash));
   g.add(block(.015,.006,.010,x0-.007,y0,z0+.028,mats.lower));
 }
 // Two low horizontal vents with a thumbwheel and to their right the small
 // clock and hazard button. The outside vents sit lower on the shoulders.
 const bx=-.103;
 g.add(block(.327,.108,.042,bx+.012,y+.108,z+.118,mats.leather));
 outlet(bx-.091,y+.105,z+.135,.106,.066);
 outlet(bx+.024,y+.105,z+.136,.106,.067);
 outlet(-.690,y+.035,z+.147,.102,.080);
 outlet(.704,y+.062,z+.170,.104,.080);
 g.add(block(.012,.036,.012,bx-.033,y+.105,z+.160,ash),
   block(.047,.021,.015,bx+.117,y+.126,z+.151,mats.dark),
   block(.027,.005,.006,bx+.117,y+.125,z+.162,lcd),
   block(.035,.015,.013,bx+.117,y+.088,z+.151,ash),
   block(.010,.004,.005,bx+.117,y+.089,z+.160,orange));
 const nx=bx+.033;
 // Tapered lower edge, rounded shoulders and fewer specular ledges than
 // a box: the facade is dark woven trim, its opaque carrier sits behind it.
 const profile=new T.Shape();
 profile.moveTo(-.124,.126);profile.quadraticCurveTo(-.149,.126,-.148,.103);
 profile.lineTo(-.122,-.096);profile.quadraticCurveTo(-.117,-.129,-.084,-.132);
 profile.lineTo(.103,-.129);profile.quadraticCurveTo(.127,-.127,.130,-.101);
 profile.lineTo(.148,.105);profile.quadraticCurveTo(.148,.126,.124,.126);profile.closePath();
 const fascia=new T.ShapeGeometry(profile,4),uv=fascia.getAttribute('uv');
 for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/.298+.5,uv.getY(i)/.260+.5);
 const stack=new T.Mesh(fascia,smoke);
 stack.position.set(nx,y-.097,z+.192);stack.rotation.x=-.19;g.add(stack,
   block(.249,.229,.072,nx,y-.096,z+.140,mats.leather));
 // Radio is deliberately a generic period in-dash unit, not an aftermarket
 // head unit or active entertainment/climate UI. Controls are decorative.
 g.add(block(.245,.085,.027,nx,y-.013,z+.194,mats.dark),
   block(.186,.012,.008,nx-.005,y+.008,z+.213,ash),
   block(.117,.016,.006,nx+.018,y-.019,z+.214,lcd),
   knob(.013,nx-.102,y-.019,z+.212,ash),
   block(.240,.056,.028,nx,y-.097,z+.208,mats.dark),
   block(.074,.021,.007,nx-.005,y-.089,z+.225,lcd),
   knob(.014,nx+.093,y-.104,z+.228,mats.lower),
   block(.186,.045,.038,nx+.008,y-.169,z+.228,mats.dark),
   block(.078,.006,.008,nx+.009,y-.167,z+.252,ash));
 for(let i=0;i<6;i++){
   g.add(block(.020,.006,.008,nx-.089+i*.034,y-.039,z+.214,ash),
     block(.018,.006,.011,nx-.080+i*.027,y-.112,z+.226,ash));
 }
 // Matching narrow right-side insert and stopper for the switch bank.
 const driver=block(.500,.060,.019,.443,y-.040,z+.159,smoke);
 driver.rotation.y=-.064;g.add(driver,
   block(.062,.035,.012,.699,y-.040,z+.190,mats.dark),
   block(.018,.010,.008,.699,y-.040,z+.199,ash));
 // The rise of the console stays under the unchanged moving shifter and
 // parking-brake control; these are shells, not duplicate moving controls.
 const ramp=block(.247,.102,.226,-.012,y-.289,z+.392,mats.lower);
 ramp.rotation.x=-.16;g.add(ramp,
   block(.199,.016,.208,-.008,y-.276,z+.511,smoke),
   block(.153,.013,.224,-.047,y-.291,z+.708,ash));
 return g;
}

export function makeJzxBinnacle(cfg,mats,tx,{skinGrid}){
 const [x,y,z]=jzxClusterOrigin(cfg),g=new T.Group();
 const contour=(w,h,depth,crown)=>{
   // Soft trapezoid, shallow-domed at the top and flat across the bottom.
   const points=[[-.84,-1],[.84,-1],[.97,-.78],[1,-.38],[.94,.37],[.83,.72],
     [.56,.89],[.24,.975],[0,1],[-.24,.975],[-.56,.89],[-.83,.72],
     [-.94,.37],[-1,-.38],[-.97,-.78],[-.84,-1]];
   return points.map(([u,v])=>[x+u*w*.5,y+v*h*.5,z+depth+crown*Math.max(0,v)-.080*v*h*.5]);
 };
 const footprint=contour(.522,.151,-.041,0);
 const closed=footprint.map(()=>[x,y,z-.041]);
 g.add(skinGrid([closed,footprint],mats.liner),
   skinGrid([contour(.584,.187,-.104,0),contour(.548,.178,.018,.024),
     contour(.513,.151,.032,.029),contour(.482,.131,-.009,.004)],mats.leather));
 // Crop the textured face to the aperture instead of letting the two
 // corners of a plane stick through the highest edge of the curved hood.
 const points=[[x,y,z-.017],...contour(.510,.150,-.017,0)],indices=[];
 for(let i=1;i<points.length-1;i++)indices.push(0,i,i+1);
 const panel=new T.BufferGeometry();
 panel.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));
 panel.setAttribute('uv',new T.Float32BufferAttribute(points.flatMap(([px,py])=>[(px-x)/.502+.5,(py-y)/.149+.5]),2));
 panel.setIndex(indices);panel.computeVertexNormals();
 const dial=new T.Mesh(panel,new T.MeshBasicMaterial({map:tx}));
 dial.name='jzx100-live-analog-face';g.add(dial);
 return g;
}

export function paintJzxClocks(ctx,{speed,rpm,gear,redline}){
 const {width:w,height:h,speedMax,rpmMax}=JZX_CLOCKS;
 const arc=(x,y,r,a,b,width,color)=>{
   ctx.beginPath();ctx.arc(x,y,r,a,b);ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
 };
 const label=(s,x,y,px,color)=>{
   ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=color;
   ctx.font=`600 ${px}px sans-serif`;ctx.fillText(String(s),x,y);
 };
 function dial(x,y,r,max,steps,n,limit,fmt){
   if(limit>0)arc(x,y,r-2,jzxNeedleAngle(limit,max),jzxNeedleAngle(max,max),5,warning);
   for(let i=0;i<=steps*5;i++){
     const major=i%5===0,a=jzxNeedleAngle(i*max/(steps*5),max),c=Math.cos(a),s=Math.sin(a),
       len=major?14:7;
     ctx.beginPath();ctx.moveTo(x+(r-len)*c,y+(r-len)*s);ctx.lineTo(x+r*c,y+r*s);
     ctx.lineWidth=major?2.45:1.55;ctx.strokeStyle=major?warm:'#a78454';ctx.stroke();
     if(major){const text=fmt(i/5);if(text!==null)label(text,x+(r-27)*c,y+(r-27)*s,21,warm);}
   }
   const a=jzxNeedleAngle(n,max),c=Math.cos(a),s=Math.sin(a);
   ctx.beginPath();ctx.moveTo(x+c*(r-5),y+s*(r-5));
   ctx.lineTo(x-c*11-s*3.4,y-s*11+c*3.4);ctx.lineTo(x-c*11+s*3.4,y-s*11-c*3.4);
   ctx.closePath();ctx.fillStyle=needle;ctx.fill();
   ctx.beginPath();ctx.arc(x,y,5,0,2*PI);ctx.fill();
 }
 ctx.fillStyle='#11100f';ctx.fillRect(0,0,w,h);
 dial(169,105,66,speedMax,9,speed,0,i=>i%2===0||i===9?i*20:null);
 dial(343,105,66,rpmMax,8,rpm,redline,i=>i%2===0?i:null);
 label('km/h',169,133,14,warm);label('×1000',343,133,14,warm);
 // Outer markings only; this build does not know fuel or coolant levels.
 for(const [x,a,b] of [[53,'F','E'],[458,'H','C']]){
   arc(x,103,23,-PI*.76,-PI*.24,1.4,'#a68255');
   label(a,x-14,84,11,warm);label(b,x+14,84,11,warm);
 }
 ctx.fillStyle='#382e20';ctx.fillRect(242,115,28,30);
 label(gear<0?'R':gear||1,256,130,21,'#dfba78');
}
