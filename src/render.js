import * as T from 'three';
import {CHUNK,sampleRoad,worldPoint,terrainElevation,seeded} from './road.js';

const PI=Math.PI, clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const vec=(...a)=>new T.Vector3(...a);
const pal=(hex)=>new T.Color(hex);
const m=(color,roughness=.68,metalness=0,more={})=>new T.MeshStandardMaterial({color,roughness,metalness,...more});
const ground=m(0xffffff,.93,0,{vertexColors:true,side:T.DoubleSide});
const asphalt=m(0xffffff,.87,0,{vertexColors:true,side:T.DoubleSide});
const paint=m(0xfaf0d2,.74);
const trunkM=m(0x59666e,.98,0,{vertexColors:false});
const pineM=m(0xffffff,.98,0,{vertexColors:true,side:T.DoubleSide});
const signM=m(0x31526b,.72);
const dark=m(0x21272e,.78);
const rubber=m(0x1b2024,.92);
const silver=m(0x778490,.48,.56);
const carPaint=m(0x304858,.3,.62);
const windowM=m(0x263e50,.20,.43);
const frontLamp=m(0xc9d2cc,.26,.25,{emissive:0xffe6ae,emissiveIntensity:.70});
const tailLamp=m(0x92292e,.29,.12,{emissive:0xec1f26,emissiveIntensity:.37});

function asphaltTexture(){
 const rng=seeded(88), c=document.createElement('canvas');c.width=c.height=256;
 const g=c.getContext('2d',{alpha:false}), img=g.createImageData(256,256);
 for(let y=0;y<256;y++) for(let x=0;x<256;x++){
   const a=(x+256*y)*4;
   const shade=174+(rng()-.5)*53+9*Math.sin(x*.15+Math.sin(y*.08)*3)+7*Math.cos(y*.14-x*.09);
   img.data[a]=shade;img.data[a+1]=shade+1;img.data[a+2]=shade+4;img.data[a+3]=255;
 }
 g.putImageData(img,0,0);
 for(let i=0;i<17;i++){
   let x=rng()*256,y=rng()*256;g.lineWidth=.4+rng()*.65;g.strokeStyle='rgba(48,52,59,.46)';
   g.beginPath();g.moveTo(x,y);
   for(let j=0;j<3+rng()*8;j++){x+=(rng()-.34)*13;y+=(rng()-.4)*12;g.lineTo(x,y);}
   g.stroke();
 }
 const tex=new T.CanvasTexture(c);tex.wrapS=tex.wrapT=T.RepeatWrapping;
 tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;return tex;
}

function assetSky(scene){
 const mat=new T.ShaderMaterial({
  uniforms:{top:{value:pal(0x678eaa)},horizon:{value:pal(0xb6bac6)},sun:{value:pal(0xf5c4a4)}, sunDir:{value:vec(-.47,.135,-.87).normalize()}},
  vertexShader:`varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform vec3 top,horizon,sun,sunDir; varying vec3 v;
    float hash(vec2 p){return fract(sin(dot(p,vec2(57.21,105.97)))*4231.47);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
    void main(){vec3 d=normalize(v);float h=max(d.y,0.); float glow=max(dot(sunDir,d),0.);
    vec3 col=mix(horizon,top,1.-exp(-h*5.));col=mix(col,sun,pow(glow,10.)*.56);
    vec2 p=d.xz/(max(.05,h)+.07)*vec2(1.7,3.8);float f=.57*noise(p)+.28*noise(p*2.08)+.15*noise(p*4.15);
    float c=smoothstep(.38,.70,f)*smoothstep(.012,.15,h);
    col=mix(col,mix(vec3(.29,.34,.43),sun,pow(glow,4.)*.52),c*.52);
    col+=sun*pow(glow,700.)*1.95;gl_FragColor=vec4(col,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`,
  side:T.BackSide,depthWrite:false,fog:false
 });
 const sky=new T.Mesh(new T.SphereGeometry(195,28,18),mat);
 sky.renderOrder=-10;scene.add(sky);return sky;
}

function ribbon(start,rows,columns,kind,mat){
 const pos=[],col=[],uv=[],indices=[];
 const lane=pal(0x656e76), groove=pal(0x303d48), ice=pal(0x7d8f9a), flake=pal(0xbcc9cf), bank=pal(0xd0dce4), shadow=pal(0x9aafbe);
 for(let i=0;i<=rows;i++){
   const s=start+i*CHUNK/rows, h=sampleRoad(s);
   for(let j=0;j<columns.length;j++){
     let u=columns[j],edge=h.width*.5;
     let x=kind==='road'?edge*u:Math.sign(u)*(edge+Math.abs(u));
     const terrain=kind==='road'?0:terrainElevation(s,x)-.018;
     pos.push(...worldPoint(s,x,terrain,h));
     let color;
     if(kind==='road'){
       const track=Math.exp(-((Math.abs(u)-.45)**2)/.048), rim=Math.abs(u)**5;
       color=lane.clone().lerp(groove,track*.54).lerp(ice,h.ice*(.82-track*.33)).lerp(flake,clamp(rim*.80+h.snow*(.68-track*.54),0,.87));
     } else {
       const wave=.28+.16*Math.cos(s*.11+x*.38)+.21*Math.sin(s*.04-x*.45);
       color=bank.clone().lerp(shadow,clamp(wave,0,.68));
     }
     col.push(color.r,color.g,color.b);uv.push(x/4,s/4);
     if(i>0&&j>0){const n=i*columns.length+j;indices.push(n-columns.length-1,n-columns.length,n,n-columns.length-1,n,n-1);}
   }
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(col,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geo.setIndex(indices);geo.computeVertexNormals();
 const a=new T.Mesh(geo,mat);a.receiveShadow=true;return a;
}
const cylinder=new T.CylinderGeometry(.68,1,1,6);
function spruceTier(seed) {
 const rng=seeded(seed), points=[], colors=[], idx=[], branches=20, rings=5;
 const fir=pal(0x536e73), deep=pal(0x233d44), snow=pal(0xc9d8e1);
 const widths=[], hangs=[], patches=[];
 for(let a=0;a<branches;a++){widths.push((a%2?.54:.95)+rng()*.18);hangs.push((rng()-.5)*.24);patches.push(rng());}
 for(let r=0;r<rings;r++){
   const h=[-.5,-.35,-.10,.17,.50][r], profile=[.79,1,.65,.38,.015][r];
   for(let a=0;a<branches;a++){
     const az=a*(PI*2/branches),rad=profile*widths[a],drift=.06*(r/(rings-1));
     points.push(Math.cos(az)*rad+drift,h+hangs[a]*(1-r/(rings-1)),Math.sin(az)*rad);
     const snowLevel=r===0?.025:r===1?Math.max(0,patches[a]-.46):r===2?Math.min(.95,patches[a]+.20):.60+patches[a]*.33;
     const c=deep.clone().lerp(fir,r*.15 + (a%2)*.14).lerp(snow,snowLevel);
     colors.push(c.r,c.g,c.b);
     if(r>0){const prev=(r-1)*branches,k=prev+a,n=prev+(a+1)%branches;idx.push(k,n,n+branches,k,n+branches,k+branches);}
   }
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(idx);geo.computeVertexNormals();return geo;
}
const foliage=[spruceTier(41),spruceTier(123)];
const box=new T.BoxGeometry(1,1,1);
const matrix=new T.Matrix4(),obj=new T.Object3D();
const barkColors=[0x45535b,0x69727a,0xbec5c8];
const needles=[0xe9f1f3,0xe5edef,0xf5f3ed,0xe9e9ee,0xeff4f7];
function instances(geometry,material,list,shadow=false) {
 if(!list.length)return null;
 const mesh=new T.InstancedMesh(geometry,material,list.length);
 for(let i=0;i<list.length;i++){
   const [x,y,z,sx,sy,sz,ry,color,rz=0]=list[i];
   obj.position.set(x,y,z); obj.rotation.set(0,ry,rz);
   obj.scale.set(sx,sy,sz);obj.updateMatrix();matrix.copy(obj.matrix);
   mesh.setMatrixAt(i,matrix);if(color!==undefined)mesh.setColorAt(i,pal(color));
 }
 mesh.castShadow=shadow;mesh.receiveShadow=shadow;mesh.computeBoundingSphere();return mesh;
}

function createChunk(i,mobile){
 const rng=seeded(i*237+618), start=i*CHUNK, group=new T.Group();
 group.add(ribbon(start,32,[-1,-.82,-.68,-.46,-.24,0,.24,.46,.68,.82,1],'road',asphalt));
 group.add(ribbon(start,32,[-88,-42,-23,-12,-6,-2,-.01],'snow',ground),
           ribbon(start,32,[.01,2,6,12,23,42,88],'snow',ground));
 const tree=[],branch=[],needlesL=[[],[]],marks=[],poles=[],signs=[];
 const density=.62+.35*Math.cos(start/199)+.14*Math.sin(start/53);
 const trees=Math.round((mobile?68:104)*density)+22;
 for(let j=0;j<trees;j++){
   const s=start+rng()*CHUNK, h=sampleRoad(s), side=rng()<.5?-1:1;
   const edge=h.width/2;const offset=side*(edge+2.7+Math.pow(rng(),1.42)*64);
   const p=worldPoint(s,offset,terrainElevation(s,offset),h);
   const height=3.9+rng()*7.8, yaw=rng()*PI*2, r=.9+height*.145;
   const birch=rng()<.13, tilt=(rng()-.5)*.11;
   tree.push([p[0],p[1]+height*.42,p[2],.10+height*.009,height*.84,.10+height*.009,yaw,birch?barkColors[2]:barkColors[j%2],tilt]);
   if(birch){
     for(let q=0;q<4;q++){
       const sign=q%2===0?-1:1;
       branch.push([p[0]+sign*(.20+q*.065),p[1]+height*(.45+q*.13),p[2],.033,height*.29,.037,yaw+q*.9,barkColors[2],sign*.47]);
     }
   }else{
     for(let k=0;k<4;k++){
       const f=1-k*.174, level=.30+k*.16;
       needlesL[(k+j)%2].push([p[0],p[1]+height*level,p[2],r*f,height*(k===3?.43:.37),r*f,yaw+k*.59,needles[(j+k)%needles.length],tilt]);
     }
   }
 }
 for(let d=0;d<CHUNK;d+=8){
   const s=start+d+2.25,h=sampleRoad(s),p=worldPoint(s,0,.026,h);
   marks.push([...p,.096,.018,2.4,h.heading, h.snow>.67?0xc2c4bf:0xffffff]);
 }
 for(let d of [5,42]){
   const s=start+d,h=sampleRoad(s);
   for(let side of [-1,1]){
     const offset=side*(h.width*.5+.71),p=worldPoint(s,offset,terrainElevation(s,offset),h);
     poles.push([p[0],p[1]+.55,p[2],.055,1.10,.055,0,0xe2e7e9],
                [p[0],p[1]+.88,p[2],.061,.12,.061,0,side<0?0xc65146:0x313e4b]);
   }
 }
 if(i%3===0){
   const s=start+32,h=sampleRoad(s),off=h.width*.5+1.10;
   const p=worldPoint(s,off,terrainElevation(s,off),h);
   poles.push([p[0],p[1]+1.13,p[2],.046,2.26,.046,0,0x77818a]);
   signs.push([p[0],p[1]+2.02,p[2],1.28,.43,.037,h.heading]);
   const q=worldPoint(s-.024,off,terrainElevation(s,off),h);
   marks.push([q[0],q[1]+2.02,q[2],.90,.045,.02,h.heading,0xced0d0]);
 }
 for(let a of [instances(cylinder,trunkM,tree,true),instances(cylinder,trunkM,branch),instances(foliage[0],pineM,needlesL[0],true),instances(foliage[1],pineM,needlesL[1],true),instances(box,paint,marks),instances(box,silver,poles),instances(box,signM,signs)])if(a)group.add(a);
 return group;
}

function mesh(geometry,mat,pos,scale,shadow=false){
 const a=new T.Mesh(geometry,mat);a.position.set(...pos);a.scale.set(...scale);
 a.castShadow=shadow;a.receiveShadow=shadow;return a;
}
function block(w,h,l,x,y,z,mat,shadow=false){return mesh(box,mat,[x,y,z],[w,h,l],shadow);}
function loft(sections, material) {
 const p=[];const ix=[];
 for(let [z,w,bottom,top] of sections){
   p.push(-w*.86,bottom,z,-w,bottom+.14,z,-w,top-.10,z,-w*.94,top,z,
          w*.94,top,z,w,top-.10,z,w,bottom+.14,z,w*.86,bottom,z);
 }
 for(let a=1;a<sections.length;a++)for(let i=0;i<8;i++){
   const j=(i+1)%8,k=(a-1)*8;
   ix.push(k+i,k+8+j,k+j,k+i,k+8+i,k+8+j);
 }
 for(let j=1;j<7;j++){
   const e=(sections.length-1)*8;ix.push(0,j,j+1,e,e+j+1,e+j);
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);
 const flat=g.toNonIndexed();g.dispose();flat.computeVertexNormals();return mesh(flat,material,[0,0,0],[1,1,1],true);
}
function cabinSides() {
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute([
   -.87,.95,-.87,.87,.95,-.87,.71,1.36,-.43,-.71,1.36,-.43,
   -.87,.95,1.43,.87,.95,1.43,.72,1.35,.86,-.72,1.35,.86
 ],3));
 g.setIndex([0,2,1,0,3,2,4,5,6,4,6,7,0,4,7,0,7,3,1,2,6,1,6,5]);
 const flat=g.toNonIndexed();g.dispose();flat.computeVertexNormals();return mesh(flat,windowM,[0,0,0],[1,1,1],true);
}
const cyl=new T.CylinderGeometry(1,1,1,24);
const wheelTire=new T.CylinderGeometry(.34,.34,.235,24,1);
const ring=new T.TorusGeometry(.164,.019,10,30);

function makeCar(){
 const car=new T.Group(), wheels=[];
 car.add(loft([
   [-2.32,.82,.39,.79],[-2.08,.88,.36,.83],[-1.63,.90,.36,.87],[-.76,.91,.36,.96],
   [.85,.91,.36,.97],[1.62,.90,.38,.93],[2.12,.87,.40,.87],[2.28,.82,.43,.83],
 ],carPaint),cabinSides(),
 block(1.50,.060,1.29,0,1.375,.22,carPaint,true),
 block(1.51,.060,.16,0,1.365,-.46,carPaint,true),
 block(1.56,.075,.16,0,1.348,.88,carPaint,true),
 block(1.67,.16,.12,0,.45,-2.31,dark,true),
 block(1.70,.16,.11,0,.47,2.25,dark,true),
 block(1.48,.062,.024,0,.56,-2.38,silver),
 block(1.57,.052,.025,0,.60,2.31,silver),
 block(.47,.13,.039,0,.61,2.33,m(0xd3cfc6,.6)),
 block(.54,.137,.064,0,.735,-2.31,dark)
 );
 for(let side of [-1,1]){
   const b=block(.040,.45,.045,.78*side,1.149,.30,dark);b.rotation.z=side*.29;car.add(b);
   const mirror=block(.21,.105,.18,.985*side,.99,-.67,carPaint);mirror.rotation.y=side*.14;car.add(mirror);
   car.add(block(.42,.10,.045,.63*side,.76,2.29,tailLamp),block(.34,.034,.02,.65*side,.81,2.30,m(0xff9949,.45,0,{emissive:0xb43b12,emissiveIntensity:.18})));
   car.add(block(.048,.15,.046,.09*side,.741,-2.36,silver));
   for(const x of [.505,.685]){
     const bulb=mesh(cyl,frontLamp,[x*side,.737,-2.32],[.075,.060,.075]);bulb.rotation.x=-PI/2;car.add(bulb);
   }
   for(let z of [-1.40,1.37]){
     const hub=new T.Group(), tire=new T.Group();
     hub.position.set(.82*side,.344,z);tire.rotation.z=PI/2;
     tire.add(mesh(wheelTire,rubber,[0,0,0],[1,1,1],true),mesh(cyl,silver,[0,.126*side,0],[.235,.035,.235]),mesh(cyl,dark,[0,.147*side,0],[.174,.012,.174]));
     for(let k=0;k<10;k++){
       const a=k*(PI*2/10), spoke=block(.045,.018,.14,Math.sin(a)*.107,.159*side,Math.cos(a)*.107,silver);
       spoke.rotation.y=a;tire.add(spoke);
     }
     tire.add(mesh(cyl,silver,[0,.17*side,0],[.063,.045,.063]));
     hub.add(tire);car.add(hub);wheels.push({hub,tire,front:z<0,angle:0});
   }
 }
 return {car,wheels};
}
function makeCockpit(){
 const cockpit=new T.Group();
 const cabin=m(0x202a33,.94), trim=m(0x36434b,.84);
 cockpit.add(loft([[-2.25,.78,.70,.78],[-1.42,.84,.72,.86],[-.83,.88,.77,.95]],carPaint),
   block(1.67,.17,.41,0,.98,-.75,cabin),
   block(1.67,.10,.045,0,1.052,-.59,trim),
   block(.63,.145,.29,-.39,1.075,-.59,cabin),
   block(.38,.30,.29,.12,.89,-.53,trim),
   block(.22,.075,.09,.13,1.005,-.38,dark),
   block(.47,.068,.025,.52,1.023,-.54,trim),
   block(1.58,.055,.28,0,1.56,-.39,cabin),
   block(1.56,.84,1.18,0,.525,.05,cabin));
 for(let d of [-1,1]){
   const pillar=block(.056,.66,.10,.78*d,1.27,-.62,cabin);
   pillar.rotation.x=.58;pillar.rotation.z=.29*d;cockpit.add(pillar);
   const door=block(.17,.44,1.04,.87*d,.86,.01,trim);
   cockpit.add(door,block(.062,.12,.27,1.00*d,1.024,-.63,carPaint),
     block(.044,.075,.20,1.02*d,1.026,-.56,m(0x8c9fa7,.38,.32)));
 }
 cockpit.add(block(.27,.073,.043,0,1.341,-.525,dark),block(.241,.055,.009,0,1.341,-.497,m(0x8798a3,.36,.33)));
 const canvas=document.createElement('canvas');canvas.width=384;canvas.height=144;
 const ctx=canvas.getContext('2d',{alpha:false});
 const tx=new T.CanvasTexture(canvas);tx.colorSpace=T.SRGBColorSpace;
 const face=new T.Mesh(new T.PlaneGeometry(.535,.185),new T.MeshBasicMaterial({map:tx}));
 face.position.set(-.389,1.094,-.419);cockpit.add(face);
 const wheel=new T.Group();wheel.position.set(-.39,1.076,-.206);wheel.rotation.x=-.19;
 const wheelRotor=new T.Group();wheel.add(wheelRotor);
 wheelRotor.add(mesh(ring,dark,[0,0,0],[1,1,1]),block(.29,.042,.034,0,-.015,0,trim),
   block(.05,.143,.032,0,-.077,0,trim),block(.112,.090,.042,0,-.007,.014,cabin));
 cockpit.add(wheel);
 const instruments=(s)=>{
   ctx.fillStyle='#19242c';ctx.fillRect(0,0,384,144);
   for(const [x,max,step,value,unit] of [[92,240,40,s.speed,'КМ/Ч'],[287,8,1,s.rpm/1000,'x1000']]){
     const y=70,r=59,a0=.76*PI,ar=1.48*PI;
     ctx.lineWidth=1.4;ctx.strokeStyle='#c9d2d7';ctx.beginPath();ctx.arc(x,y,r,a0,a0+ar);ctx.stroke();
     ctx.fillStyle='#bcccd3';ctx.font='13px sans-serif';ctx.textAlign='center';
     for(let v=0;v<=max;v+=step){
       const a=a0+v/max*ar,cs=Math.cos(a),sn=Math.sin(a);
       ctx.beginPath();ctx.moveTo(x+cs*r,y+sn*r);ctx.lineTo(x+cs*(r-6),y+sn*(r-6));ctx.stroke();
       ctx.fillText(v,x+cs*(r-18),y+sn*(r-18)+4);
     }
     const a=a0+clamp(value/max,0,1)*ar;
     ctx.strokeStyle='#f6a479';ctx.lineWidth=3.2;
     ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.cos(a)*(r-8),y+Math.sin(a)*(r-8));ctx.stroke();
     ctx.fillText(unit,x,y+34);
   }
   ctx.fillStyle='#f6b083';ctx.font='24px sans-serif';ctx.textAlign='center';ctx.fillText(s.gear<0?'R':s.gear,192,87);tx.needsUpdate=true;
 };
 return {cockpit,wheelRotor,instruments};
}

export function createView(canvas){
 const mobile=matchMedia('(pointer:coarse)').matches;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const gl=new T.WebGLRenderer({canvas,antialias:!mobile,powerPreference:'high-performance'});
 gl.outputColorSpace=T.SRGBColorSpace;gl.toneMapping=T.ACESFilmicToneMapping;gl.toneMappingExposure=1.1;
 gl.shadowMap.enabled=!mobile;gl.shadowMap.type=T.PCFShadowMap;
 const scene=new T.Scene();scene.fog=new T.FogExp2(0xb2c2d0,mobile?.015:.0128);
 const sky=assetSky(scene),cam=new T.PerspectiveCamera(59,1,.045,220);
 const hemi=new T.HemisphereLight(0xd6e9fc,0x8997a2,2.1);scene.add(hemi);
 const sun=new T.DirectionalLight(0xffcdad,2.05);scene.add(sun,sun.target);
 sun.castShadow=!mobile;sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.left=-24;sun.shadow.camera.right=24;
 sun.shadow.camera.top=30;sun.shadow.camera.bottom=-24;sun.shadow.camera.far=115;sun.shadow.bias=-.0002;sun.shadow.normalBias=.08;
 if(!asphalt.map){asphalt.map=asphaltTexture();asphalt.needsUpdate=true;}
 const {car,wheels}=makeCar(), {cockpit,wheelRotor,instruments}=makeCockpit();
 scene.add(car,cockpit);
 const chunks=new Map();
 const data=seeded(1914),count=mobile?118:190,flakes=new Float32Array(count*3),vals=[];
 for(let i=0;i<count;i++)vals.push([data()*2-1,data(),data()*2-1,.40+data()*.81]);
 const snowGeo=new T.BufferGeometry(),snowAttr=new T.BufferAttribute(flakes,3);
 snowGeo.setAttribute('position',snowAttr);snowAttr.setUsage(T.DynamicDrawUsage);
 const snowMesh=new T.Points(snowGeo,new T.PointsMaterial({color:0xe9f3fa,size:.044,opacity:.61,transparent:true,depthWrite:false}));
 snowMesh.frustumCulled=false;scene.add(snowMesh);
 const dustCount=mobile?42:66,dust=new Float32Array(dustCount*3),dustAttr=new T.BufferAttribute(dust,3),dustGeo=new T.BufferGeometry(),dustP=[];
 for(let i=0;i<dustCount;i++)dustP.push([data(),data(),data(),data()]);
 dustGeo.setAttribute('position',dustAttr);dustAttr.setUsage(T.DynamicDrawUsage);
 const dustMat=new T.PointsMaterial({color:0xe0edf3,size:.18,opacity:0,transparent:true,depthWrite:false});
 const dustMesh=new T.Points(dustGeo,dustMat);dustMesh.frustumCulled=false;scene.add(dustMesh);

 let lastView='',lastTick=0,quality=1,vw=0,vh=0,frames=0,total=0;
 const rover=vec(),desired=vec(),aim=vec(),smoothLook=vec(),heading=vec(),right=vec();
 function resize(){
   vw=Math.max(1,canvas.clientWidth);vh=Math.max(1,canvas.clientHeight);
   gl.setPixelRatio(Math.min(window.devicePixelRatio || 1,mobile?1.36:1.75)*quality);
   gl.setSize(vw,vh,false);cam.aspect=vw/vh;cam.updateProjectionMatrix();
 }
 resize();window.addEventListener('resize',resize);
 function frame(state,view,elapsed,dt,menu=false){
   const h=sampleRoad(state.s), rise=terrainElevation(state.s,state.offset);
   let [x,y,z]=worldPoint(state.s,state.offset,rise,h);
   const ix=Math.floor(state.s/CHUNK),origin=ix*CHUNK;
   z+=origin;
   for(let j=ix-2;j<=ix+3;j++){if(!chunks.has(j)){const g=createChunk(j,mobile);chunks.set(j,g);scene.add(g);}}
   for(const [j,g] of chunks){
     if(j<ix-2||j>ix+3){scene.remove(g);g.traverse(n=>{if(n.isInstancedMesh)n.dispose();else if(n.isMesh)n.geometry.dispose();});chunks.delete(j);}
     else g.position.z=origin;
   }
   const yaw=h.heading-state.yaw;
   heading.set(-Math.sin(yaw),0,-Math.cos(yaw));right.set(Math.cos(yaw),0,-Math.sin(yaw));
   rover.set(x,y+.012,z);
   car.position.copy(rover);car.rotation.set(h.grade*.48,yaw,state.roll,'YXZ');
   cockpit.position.copy(car.position);cockpit.rotation.copy(car.rotation);
   car.visible=view!=='cockpit'||menu;cockpit.visible=!car.visible;
   for(const w of wheels){
     w.angle=(w.angle+state.v*dt/.34)%(2*PI);
     w.tire.rotation.x=w.angle;
     w.hub.rotation.y=w.front?-state.steer*.35:0;
   }
   if(menu){
     const a=.56+(reduced?0:Math.sin(elapsed*.22)*.33);
     desired.copy(rover).addScaledVector(heading,-4.8*Math.cos(a)).addScaledVector(right,4.8*Math.sin(a));
     desired.y+=1.80;aim.copy(rover).addScaledVector(right,-1.30).addScaledVector(heading,.45);aim.y+=.86;
   }else if(view==='cockpit'){
     desired.copy(rover).addScaledVector(heading,-.41).addScaledVector(right,-.39);
     desired.y+=1.333+(reduced?0:Math.sin(state.s*2.7)*clamp(state.speed/1900,0,.021));
     aim.copy(desired).addScaledVector(heading,21);aim.y+=.8+h.grade*12;
     wheelRotor.rotation.z=-state.steer*1.52;
     if(elapsed-lastTick>.048){instruments(state);lastTick=elapsed;}
   }else{
     desired.copy(rover).addScaledVector(heading,-6.85).addScaledVector(right,.39);
     desired.y+=2.9+Math.min(state.speed*.004,.42);
     aim.copy(rover).addScaledVector(heading,15.2);aim.y+=1.05+h.grade*7;
   }
   const raw=view+(menu?'menu':'drive'), rate=view==='cockpit'&&!menu?17:8;
   if(lastView!==raw||cam.position.distanceTo(desired)>26){
      cam.position.copy(desired);smoothLook.copy(aim);lastView=raw;
   }else{
      const k=1-Math.exp(-Math.max(dt,1/130)*rate);cam.position.lerp(desired,k);smoothLook.lerp(aim,k);
   }
   const fov=view==='cockpit'&&!menu?clamp(65+(cam.aspect<1?14:0)+state.speed*.042,64,84):clamp(53+(cam.aspect<1?23:0)+state.speed*.064,52,79);
   if(Math.abs(cam.fov-fov)>.13){cam.fov=fov;cam.updateProjectionMatrix();}
   cam.lookAt(smoothLook);sky.position.copy(cam.position);
   if(gl.shadowMap.enabled){
     sun.position.copy(rover).add(vec(-33,40,-37));sun.target.position.copy(rover).addScaledVector(heading,14);
   }
   for(let i=0;i<count;i++){
     const [a,b,c,pace]=vals[i],n=i*3;
     flakes[n]=x+a*16+Math.sin(elapsed*.42+c*10)*1.1;
     flakes[n+1]=y+((b+1-(elapsed*pace*.19)%1)%1)*11;
     flakes[n+2]=z+c*21+Math.cos(elapsed*.48+a*9)*1.55;
   }
   snowAttr.needsUpdate=true;
   const intensity=clamp(state.speed/140+(state.slip+state.spin)*.24,0,.45)*(h.snow>.4||state.surface==='snow'?1:.35);
   dustMat.opacity=menu?0:intensity;
   if(dustMat.opacity>.012){
     for(let i=0;i<dustCount;i++){
       const [p,q,t,v]=dustP[i],n=i*3,a=(elapsed*(.71+.28*v)+p)%1;
       const spread=(q<.5?-1:1)*(.67+a*(q+1)*1.25);
       const trail=-1.52-a*(.95+state.speed*.032);
       dust[n]=x+right.x*spread+heading.x*trail;
       dust[n+1]=y+.13+a*(.23+t*.66);
       dust[n+2]=z+right.z*spread+heading.z*trail;
     }
     dustAttr.needsUpdate=true;
   }
   if(dt>0&&dt<.2){frames++;total+=dt;}
   if(frames>=105){if(total/frames>.025&&quality>.59){quality=Math.max(.56,quality*.81);resize();}frames=0;total=0;}
   gl.render(scene,cam);
 }
 return {frame};
}
