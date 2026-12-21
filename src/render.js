import * as T from 'three';
import {CHUNK,sampleRoad,worldPoint,terrainElevation,seeded} from './road.js';
import {vegetation,winterBiome} from './vegetation.js';
import {qualityProfile} from './preferences.js';
import {makeGarageModel} from './garage-models.js';
import {createShowroom} from './showroom.js';
import {chunkOrigin,planChunkWindow} from './road-stream.js';

const PI=Math.PI, TAU=2*PI, clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const vec=(...a)=>new T.Vector3(...a);
const pal=(hex)=>new T.Color(hex);
const m=(color,roughness=.68,metalness=0,more={})=>new T.MeshStandardMaterial({color,roughness,metalness,...more});
const ground=m(0xffffff,.93,0,{vertexColors:true,side:T.DoubleSide});
const asphalt=m(0xffffff,.87,0,{vertexColors:true,side:T.DoubleSide});
const paint=m(0xfaf0d2,.74);
const foliageMat=m(0xffffff,1,0,{vertexColors:true,side:T.DoubleSide});
const brushMat=m(0xffffff,1,0,{vertexColors:true,side:T.DoubleSide});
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

function snowRelief(){
 const rng=seeded(81),canvas=document.createElement('canvas');canvas.width=canvas.height=256;
 const cx=canvas.getContext('2d',{alpha:false}), img=cx.createImageData(256,256);
 for(let y=0;y<256;y++) for(let x=0;x<256;x++){
   const k=(y*256+x)*4, fx=x*TAU/256,fy=y*TAU/256;
   const shade=197+rng()*30+10*Math.sin(fx*7+Math.sin(fy*10))+
     9*Math.sin(fy*3+fx*5)+6*Math.cos(fy*19-fx*13)+3*Math.sin(fx*46+fy*31);
   img.data[k]=shade;img.data[k+1]=shade;img.data[k+2]=shade;img.data[k+3]=255;
 }
 cx.putImageData(img,0,0);
 const tex=new T.CanvasTexture(canvas);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=4;return tex;
}

function snowSprite(){
 const c=document.createElement('canvas');c.width=c.height=32;
 const cx=c.getContext('2d'),g=cx.createRadialGradient(16,16,1,16,16,15);
 g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.21,'rgba(255,255,255,.91)');
 g.addColorStop(.51,'rgba(255,255,255,.42)');g.addColorStop(1,'rgba(255,255,255,0)');
 cx.fillStyle=g;cx.fillRect(0,0,32,32);return new T.CanvasTexture(c);
}

function assetSky(scene){
 const mat=new T.ShaderMaterial({
  uniforms:{top:{value:pal(0x477792)},horizon:{value:pal(0xa6b6bf)},sun:{value:pal(0xffcc9a)},sunDir:{value:vec(-.60,.13,-.78).normalize()}},
  vertexShader:`varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform vec3 top,horizon,sun,sunDir; varying vec3 v;
    float hash(vec2 p){return fract(sin(dot(p,vec2(57.21,105.97)))*4231.47);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
    void main(){vec3 d=normalize(v);float h=max(d.y,0.); float glow=max(dot(sunDir,d),0.);
    vec3 col=mix(horizon,top,1.-exp(-h*4.9)); col=mix(col,sun,pow(glow,11.)*exp(-h*3.)*.84);
    vec2 p=d.xz/(max(.05,h)+.09)*vec2(1.7,3.8);float f=.54*noise(p)+.28*noise(p*2.08)+.12*noise(p*4.15)+.06*noise(p*8.21);
    float c=smoothstep(.35,.68,f)*smoothstep(.006,.17,h);
    vec3 lightEdge=mix(vec3(.32,.43,.50),sun,pow(glow,7.)*.6);
    vec3 shade=mix(vec3(.21,.29,.36),lightEdge,smoothstep(.37,.54,f));
    col=mix(col,shade,c*.75);
    float disc=smoothstep(.99951,.99976,glow);
    col+=sun*(pow(glow,185.)*.21+disc*2.1)*mix(1.,.55,c);gl_FragColor=vec4(col,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`,
  side:T.BackSide,depthWrite:false,fog:false
 });
 const sky=new T.Mesh(new T.SphereGeometry(195,28,18),mat);
 sky.renderOrder=-10;scene.add(sky);return sky;
}

function ribbon(start,rows,columns,kind,mat,point){
 const pos=[],col=[],uv=[],indices=[];
 const lane=pal(0x656c71), groove=pal(0x354049), ice=pal(0x7b929c), flake=pal(0xc5d5d9), bank=pal(0xd2dce0), shadow=pal(0x95afb9), gravel=pal(0x808c90);
 for(let i=0;i<=rows;i++){
   const s=start+i*CHUNK/rows, h=sampleRoad(s);
   for(let j=0;j<columns.length;j++){
     let u=columns[j],edge=h.width*.5;
     let x=kind==='road'?edge*u:Math.sign(u)*(edge+Math.abs(u));
     const terrain=kind==='road'?0:terrainElevation(s,x)-.018;
     pos.push(...point(s,x,terrain,h));
     let color;
     if(kind==='road'){
       const weave=.04*Math.sin(s*.11)+.02*Math.sin(s*.38)+.009*Math.sin(s*.91);
       const track=Math.exp(-((Math.abs(u+weave)-.47)**2)/.040),rim=Math.abs(u)**7;
       const dirty=.06*Math.sin(s*.71+u*5)+.058*Math.cos(s*.27-u*9);
       color=lane.clone().lerp(groove,track*.70).lerp(ice,h.ice*(.82-track*.38))
           .lerp(flake,clamp(rim*.82+h.snow*(.69-track*.63)+dirty,0,.92));
     } else {
       const wave=.11+.11*Math.cos(s*.11+x*.38)+.17*Math.sin(s*.04-x*.45)+.11*Math.sin(s*.44+x*.90);
       const shoulder=Math.max(0,1.9-(Math.abs(x)-edge))/1.9;
       const twigShade=(1-winterBiome(s,Math.sign(x)).meadow)*.076;
       color=bank.clone().lerp(shadow,clamp(wave+twigShade,0,.58))
          .lerp(gravel,shoulder*(.10+.16*Math.sin(s*.17+x*.21)**2));
     }
     col.push(color.r,color.g,color.b);uv.push(x/(kind==='road'?4:6),(s-start)/(kind==='road'?4:8));
     if(i>0&&j>0){const n=i*columns.length+j;indices.push(n-columns.length-1,n-columns.length,n,n-columns.length-1,n,n-1);}
   }
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(col,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geo.setIndex(indices);geo.computeVertexNormals();
 // Use two-sided finite differences at tile edges so adjacent normals do not
 // depend on which half of the same continuous slope a tile happens to own.
 const normals=geo.getAttribute('normal');
 const sample=(s,u)=>{
   const h=sampleRoad(s),edge=h.width*.5;
   const o=kind==='road'?edge*u:Math.sign(u)*(edge+Math.abs(u));
   return point(s,o,kind==='road'?0:terrainElevation(s,o)-.018,h);
 };
 for(const row of [0,rows]){
   const s=start+row*CHUNK/rows,h=CHUNK/rows;
   for(let j=0;j<columns.length;j++){
     const u=columns[j],l=sample(s,columns[Math.max(0,j-1)]),r=sample(s,columns[Math.min(columns.length-1,j+1)]);
     const back=sample(s-h,u),front=sample(s+h,u);
     const wx=r[0]-l[0],wy=r[1]-l[1],wz=r[2]-l[2];
     const dx=front[0]-back[0],dy=front[1]-back[1],dz=front[2]-back[2];
     const nx=wy*dz-wz*dy,ny=wz*dx-wx*dz,nz=wx*dy-wy*dx,mag=Math.hypot(nx,ny,nz)||1;
     normals.setXYZ(row*columns.length+j,nx/mag,ny/mag,nz/mag);
   }
 }
 const a=new T.Mesh(geo,mat);a.receiveShadow=true;return a;
}
const box=new T.BoxGeometry(1,1,1);
const matrix=new T.Matrix4(),obj=new T.Object3D();
const tints=[0xc9d2c7,0xf5f2e5,0xc0cbd0,0xe9efe6,0xc9d1c5,0xc3cbc0,0xcdd4d6]; 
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
 const rng=seeded(i*237+618),start=i*CHUNK,group=new T.Group();
 const [ox,oz]=chunkOrigin(i);
 const point=(s,o,y,h)=>{const a=worldPoint(s,o,y,h);return [a[0]-ox,a[1],a[2]-oz];};
 group.add(ribbon(start,40,[-1,-.89,-.75,-.60,-.45,-.30,-.16,0,.16,.30,.45,.60,.75,.89,1],'road',asphalt,point));
 const half=[.000001,.7,1.3,1.8,2.4,3.2,4.2,6,9,13,19,29,43,61,88];
 group.add(ribbon(start,40,half.map(x=>-x).reverse(),'snow',ground,point),
   ribbon(start,40,half,'snow',ground,point));

 const spruce=[[],[],[]], birch=[[],[]], ferns=[], farSpruce=[], farBirch=[];
 const marks=[],poles=[],signs=[];
 const softMin=mobile?27:34,detailRadius=mobile?23:35;
 const attempts=mobile?52:85;
 for(let side of [-1,1]){
   const placements=[];
   for(let j=0;j<attempts;j++){
     const s=start+rng()*CHUNK,h=sampleRoad(s),xsample=rng(),biome=winterBiome(s,side);
     const clustered=.72+.35*Math.sin(s*.155+xsample*12+side*.6);
     if(rng()>biome.cover*clustered && j>5) continue;
     const nearGap=3.0+biome.meadow*15;
     const dist=nearGap+Math.pow(xsample,.70)*56;
     const offset=side*(h.width*.5+dist);
     const near=dist<detailRadius;
     const tall=1.5+Math.pow(rng(),.66)*(biome.meadow>.63?9.8:15.5);
     const f=(dist<9&&rng()<.35)?.46:1, height=tall*f;
     // Keep a minimum visual clearance between larger trunks.
     const spread=(height>7?2.55:1.55);
     if(placements.some(([a,b,q])=>(s-a)**2+(dist-b)**2<(spread+q)**2*.38))continue;
     placements.push([s,dist,spread]);
     const [x,y,z]=point(s,offset,terrainElevation(s,offset)-.02,h);
     const yaw=TAU*rng(),lean=(rng()-.5)*.11,tint=tints[Math.floor(rng()*tints.length)];
     if(rng()<.08+biome.grove*.75){
       const type=rng()<.52?0:1, width=height*(.73+rng()*.52);
       (near?birch[type]:farBirch).push([x,y,z,width,height,width,yaw,tint,lean]);
     } else {
       const t=Math.floor(rng()*3), r=height*(.73+rng()*.61);
       (near?spruce[t]:farSpruce).push([x,y,z,r,height,r,yaw,tint,lean]);
     }
   }
   for(let j=0;j<(mobile?27:49);j++){
     const s=start+rng()*CHUNK,h=sampleRoad(s),biome=winterBiome(s,side);
     if(rng()>biome.meadow*.63+.36)continue;
     const o=side*(h.width*.5+1.50+rng()**1.5*softMin),height=.10+rng()*.46;
     const [x,y,z]=point(s,o,terrainElevation(s,o)-.055,h);
     ferns.push([x,y,z,height*(.8+rng()),height,height*.88,rng()*TAU,undefined,-.10+rng()*.22]);
   }
 }
 for(let d=0;d<CHUNK;d+=8){
   const s=start+d+2.25,h=sampleRoad(s),p=point(s,0,.025,h);
   const wear=.45+.55*Math.sin(s*.04)**2, color = h.snow>.67 ? 0xb7bdb7 : 0xe9e6d3;
   marks.push([...p,.089,.014,2.2*wear,h.heading,color]);
 }
 for(let d of [5,42]){
   const s=start+d,h=sampleRoad(s);
   for(let side of [-1,1]){
     const offset=side*(h.width*.5+.71),p=point(s,offset,terrainElevation(s,offset),h);
     poles.push([p[0],p[1]+.55,p[2],.055,1.10,.055,0,0xe2e7e9],
                [p[0],p[1]+.88,p[2],.061,.12,.061,0,side<0?0xc65146:0x313e4b]);
   }
 }
 if(i%3===0){
   const s=start+32,h=sampleRoad(s),off=h.width*.5+1.10;
   const p=point(s,off,terrainElevation(s,off),h);
   poles.push([p[0],p[1]+1.13,p[2],.046,2.26,.046,0,0x77818a]);
   signs.push([p[0],p[1]+2.02,p[2],1.28,.43,.037,h.heading]);
   const q=point(s-.024,off,terrainElevation(s,off),h);
   marks.push([q[0],q[1]+2.02,q[2],.90,.045,.02,h.heading,0xced0d0]);
 }
 const batches=[
   ...vegetation.spruce.map((g,n)=>instances(g,foliageMat,spruce[n],true)),
   ...vegetation.birch.map((g,n)=>instances(g,foliageMat,birch[n],true)),
   instances(vegetation.spruceFar,foliageMat,farSpruce),
   instances(vegetation.birchFar,foliageMat,farBirch),
   instances(vegetation.brush,brushMat,ferns),
   instances(box,paint,marks),instances(box,silver,poles),instances(box,signM,signs),
 ];
 for(const a of batches) if(a)group.add(a);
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
     const hub=new T.Group(), tire=new T.Group(), face=-side;
     hub.position.set(.82*side,.344,z);tire.rotation.z=PI/2;
     tire.add(mesh(wheelTire,rubber,[0,0,0],[1,1,1],true),mesh(cyl,silver,[0,.126*face,0],[.235,.035,.235]),mesh(cyl,dark,[0,.147*face,0],[.174,.012,.174]));
     for(let k=0;k<10;k++){
       const a=k*(PI*2/10), spoke=block(.045,.018,.14,Math.sin(a)*.107,.159*face,Math.cos(a)*.107,silver);
       spoke.rotation.y=a;tire.add(spoke);
     }
     tire.add(mesh(cyl,silver,[0,.17*face,0],[.063,.045,.063]));
     hub.add(tire);car.add(hub);wheels.push({hub,tire,front:z<0,angle:0});
   }
 }
 return {car,wheels,paint:carPaint,lamps:[frontLamp],tail:tailLamp,lightX:.63,lightY:.737,lightZ:-2.32};
}
function makeCockpit(){
 const cockpit=new T.Group(),cockpitPaint=carPaint.clone();
 const cabin=m(0x202a33,.94), trim=m(0x36434b,.84);
 cockpit.add(loft([[-2.25,.78,.70,.78],[-1.42,.84,.72,.86],[-.83,.88,.77,.95]],cockpitPaint),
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
 return {cockpit,wheelRotor,instruments,cockpitPaint};
}

export function createView(canvas,options={}){
 const mobile=matchMedia('(pointer:coarse)').matches;
 const osReduced=matchMedia('(prefers-reduced-motion: reduce)');
 let reduced=osReduced.matches||Boolean(options.reducedMotion);
 let graphic=options.quality,profile=qualityProfile(graphic,mobile);
 const gl=new T.WebGLRenderer({canvas,antialias:!mobile,powerPreference:'high-performance'});
 gl.outputColorSpace=T.SRGBColorSpace;gl.toneMapping=T.ACESFilmicToneMapping;gl.toneMappingExposure=1.03;
 gl.shadowMap.enabled=profile.shadows;gl.shadowMap.type=T.PCFShadowMap;
 const scene=new T.Scene();scene.fog=new T.FogExp2(0xa6b8bf,mobile?.0112:.0094);
 const sky=assetSky(scene),cam=new T.PerspectiveCamera(59,1,.045,220);
 const hemi=new T.HemisphereLight(0xcfe3f7,0x7d8c96,1.58);scene.add(hemi);
 const sun=new T.DirectionalLight(0xffd0a6,2.9);scene.add(sun,sun.target);
 const bounce=new T.DirectionalLight(0xc3deef,.33);bounce.position.set(12,5,7);scene.add(bounce);
 sun.castShadow=profile.shadows;sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.left=-24;sun.shadow.camera.right=24;
 sun.shadow.camera.top=30;sun.shadow.camera.bottom=-24;sun.shadow.camera.far=115;sun.shadow.bias=-.0002;sun.shadow.normalBias=.08;
 if(!asphalt.map){asphalt.map=asphaltTexture();asphalt.needsUpdate=true;}
 if(!ground.bumpMap){ground.bumpMap=snowRelief();ground.bumpScale=.058;ground.needsUpdate=true;}
 const modelCache=new Map([['e34',makeCar()]]),{cockpit,wheelRotor,instruments,cockpitPaint}=makeCockpit();
 let rig=modelCache.get('e34'),car=rig.car,wheels=rig.wheels,showroom=null,garageWasOpen=false;
 const headRest=new WeakMap(),tailRest=new WeakMap();
 let rigID='e34',garageView=null;
 scene.add(car,cockpit);
 function setVehicle(id,hex){
   let model=modelCache.get(id);
   if(!model){model=makeGarageModel(id);modelCache.set(id,model);}
   if(rig!==model){
     rig.car.removeFromParent();rig=model;rigID=id;car=rig.car;wheels=rig.wheels;
     scene.add(car);lastView='';
   }
   rig.paint.color.setHex(hex);cockpitPaint.color.copy(rig.paint.color);
 }
 function carLights(lights,garage){
   for(const mat of rig.lamps){
      if(!headRest.has(mat))headRest.set(mat,mat.emissiveIntensity);
      mat.emissiveIntensity=garage?(lights?3.7:.062):headRest.get(mat);
   }
   if(!tailRest.has(rig.tail))tailRest.set(rig.tail,rig.tail.emissiveIntensity);
   rig.tail.emissiveIntensity=garage?(lights?.96:.045):tailRest.get(rig.tail);
 }
 function garageFrame({yaw,pitch,zoom,lights}){
   garageView={yaw,pitch,zoom,lights};
   if(!showroom)showroom=createShowroom(gl,mobile);
   if(car.parent!==showroom.scene)showroom.scene.add(car);
   car.visible=true;car.position.set(0,.006,0);car.rotation.set(0,0,0);
   for(const w of wheels){w.hub.rotation.set(0,0,0);w.tire.rotation.x=0;w.angle=0;}
   carLights(lights,true);showroom.setLights(lights,rig);
   const garageCam=showroom.cam,portrait=vw/vh<.97;
   garageCam.aspect=vw/vh;
   garageCam.fov=portrait?54:42;
   garageCam.setViewOffset(vw,vh,0,Math.round(vh*(portrait?.12:.125)),vw,vh);
   const radius=zoom*(portrait?1.34:1);
   garageCam.position.set(Math.sin(yaw)*Math.cos(pitch)*radius,.67+Math.sin(pitch)*radius,Math.cos(yaw)*Math.cos(pitch)*radius);
   garageCam.lookAt(0,.62,0);
   garageWasOpen=true;gl.render(showroom.scene,garageCam);
 }
 
 const chunks=new Map();
 const sprite=snowSprite(),data=seeded(1914),count=mobile?89:152,flakes=new Float32Array(count*3),vals=[];
 for(let i=0;i<count;i++)vals.push([data()*2-1,data(),data()*2-1,.40+data()*.81]);
 const snowGeo=new T.BufferGeometry(),snowAttr=new T.BufferAttribute(flakes,3);
 snowGeo.setAttribute('position',snowAttr);snowAttr.setUsage(T.DynamicDrawUsage);
 snowGeo.setDrawRange(0,Math.floor(count*profile.snow));
 const snowMesh=new T.Points(snowGeo,new T.PointsMaterial({color:0xe7f2f7,size:.072,opacity:.53,map:sprite,transparent:true,depthWrite:false}));
 snowMesh.frustumCulled=false;scene.add(snowMesh);
 const dustCount=mobile?42:66,dust=new Float32Array(dustCount*3),dustAttr=new T.BufferAttribute(dust,3),dustGeo=new T.BufferGeometry(),dustP=[];
 for(let i=0;i<dustCount;i++)dustP.push([data(),data(),data(),data()]);
 dustGeo.setAttribute('position',dustAttr);dustAttr.setUsage(T.DynamicDrawUsage);
 const dustMat=new T.PointsMaterial({color:0xe0edf3,size:.35,opacity:0,map:sprite,transparent:true,depthWrite:false});
 const dustMesh=new T.Points(dustGeo,dustMat);dustMesh.frustumCulled=false;scene.add(dustMesh);

 let lastView='',lastTick=0,quality=1,vw=0,vh=0,frames=0,total=0;
 let originIndex=null,originX=0,originZ=0,lastPlan=null;
 const rover=vec(),desired=vec(),aim=vec(),smoothLook=vec(),heading=vec(),right=vec();
 function resize(){
   vw=Math.max(1,canvas.clientWidth);vh=Math.max(1,canvas.clientHeight);
   gl.setPixelRatio(Math.min(window.devicePixelRatio || 1,profile.pixelCap)*profile.scale*quality);
   gl.setSize(vw,vh,false);cam.aspect=vw/vh;cam.updateProjectionMatrix();
 }
 function setSettings(next){
   reduced=osReduced.matches||Boolean(next.reducedMotion);
   if(next.quality===graphic)return;
   graphic=next.quality;profile=qualityProfile(graphic,mobile);
   quality=1;frames=0;total=0;
   gl.shadowMap.enabled=profile.shadows;sun.castShadow=profile.shadows;
   snowGeo.setDrawRange(0,Math.floor(count*profile.snow));resize();
 }
 resize();window.addEventListener('resize',resize);
 function frame(state,view,elapsed,dt,menu=false,garage=null){
   if(garage){garageFrame(garage);return;}
   if(garageWasOpen||car.parent!==scene){scene.add(car);garageWasOpen=false;lastView='';}
   garageView=null;carLights(false,false);
   const h=sampleRoad(state.s), rise=terrainElevation(state.s,state.offset);
   let [x,y,z]=worldPoint(state.s,state.offset,rise,h);
   const plan=planChunkWindow(state.s,state.v,chunks,mobile,originIndex);
   lastPlan=plan;
   for(const j of plan.evict){
     const chunk=chunks.get(j);
     scene.remove(chunk.group);
     chunk.group.traverse(n=>{if(n.isInstancedMesh)n.dispose();else if(n.isMesh)n.geometry.dispose();});
     chunks.delete(j);
   }
   if(originIndex!==plan.index){
     const [nextX,nextZ]=chunkOrigin(plan.index);
     if(originIndex!==null){
       const dx=originX-nextX,dz=originZ-nextZ;
       cam.position.x+=dx;cam.position.z+=dz;
       smoothLook.x+=dx;smoothLook.z+=dz;
     }
     originIndex=plan.index;originX=nextX;originZ=nextZ;
     for(const chunk of chunks.values())chunk.group.position.set(chunk.x-originX,0,chunk.z-originZ);
   }
   for(const j of plan.build){
     const group=createChunk(j,mobile),[cx,cz]=chunkOrigin(j);
     group.position.set(cx-originX,0,cz-originZ);
     chunks.set(j,{group,x:cx,z:cz});
     scene.add(group);
   }
   x-=originX;z-=originZ;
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
   {
     sun.position.set(rover.x-45,rover.y+18,rover.z-44);
     sun.target.position.copy(rover).addScaledVector(heading,5);
   }
   for(let i=0;i<snowGeo.drawRange.count;i++){
     const [a,b,c,pace]=vals[i],n=i*3;
     flakes[n]=x+a*16+Math.sin(elapsed*.42+c*10)*1.1;
     flakes[n+1]=y+((b+1-(elapsed*pace*.19)%1)%1)*11;
     flakes[n+2]=z+c*21+Math.cos(elapsed*.48+a*9)*1.55;
   }
   snowAttr.needsUpdate=true;
   const pocket=winterBiome(state.s,1).gully;
   scene.fog.density=(mobile?.0104:.0088)+pocket*.0026+profile.fog;
   sun.intensity=2.58+.35*(1-pocket);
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
   if(frames>=105){if(profile.adaptive&&total/frames>.025&&quality>.59){quality=Math.max(.56,quality*.81);resize();}frames=0;total=0;}
   gl.render(scene,cam);
 }
 function getDiagnostics(){
   return {chunks:[...chunks.keys()].sort((a,b)=>a-b), origin:[originX,originZ],
     originIndex,window:lastPlan&&[lastPlan.first,lastPlan.last],
     garage:garageView&&{...garageView,vehicle:rigID,paintHex:rig.paint.color.getHex(),spots:showroom.spots.map(x=>x.intensity)},
     geometries:gl.info.memory.geometries, drawCalls:gl.info.render.calls,
     triangles:gl.info.render.triangles};
 }
 return {frame,getDiagnostics,setSettings,setVehicle};
}
