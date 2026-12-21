import * as T from 'three';
import {CHUNK,sampleRoad,seeded,terrainElevation} from './road.js';
import {addRouteStop} from './route-stops.js';
import {openPondGround} from './roadside-pond.js';

const TAU=Math.PI*2;
const clamp=(v,l,h)=>Math.max(l,Math.min(v,h));
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
const colour=new T.Color();
const origin=new T.Object3D();
const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.89,side:T.DoubleSide});
const opaque=new T.MeshStandardMaterial({roughness:.85});
const lines = [0x938265,0x776b50,0x8c9176,0xb7af8f];
const greens = [0x82985a,0x849b62,0x9cad65,0xa3a368];
const blossoms=[0xe7d8a4,0xe3cc62,0xcf9beb];
const winterStones=[0xb2b8b4,0x969b96,0x808179];
const summerStones=[0x8e9282,0xa4a28a,0x75786e];
function noise(s,side){
  return Math.sin(s*.051+side*2.7)*.46+Math.sin(s*.024+side*.8)*.33+Math.sin(s*.098+.4)*.21;
}

function plants(summer=false,flowers=false){
  const pos=[],rgb=[],idx=[],rng=seeded(flowers?717:summer?81:303);
  function vertex(x,y,z,c){pos.push(x,y,z);rgb.push(c.r,c.g,c.b);return pos.length/3-1;}
  function quad(a,b,c,d){idx.push(a,b,c,a,c,d);}
  const dark=new T.Color(summer?0x718356:0x9c8b6a);
  const light=new T.Color(summer?0xd4dbad:0xf3e7c8);
  for(let i=0;i<(flowers?7:13);i++){
    const a=TAU*(i/13+rng()*.08),dx=Math.cos(a),dz=Math.sin(a);
    const reach=.17+.57*rng(),bx=reach*dx,bz=reach*dz,top=.44+rng()*.56;
    const spread=flowers?.023:summer?.042:.036;
    const c0=dark.clone().multiplyScalar(.50+rng()*.22),c1=dark.clone().lerp(light,.25+rng()*.43);
    const off=(rng()-.5)*.28;
    const left=vertex(bx*.31-dz*spread,0,bz*.31+dx*spread,c0), right=vertex(bx*.31+dz*spread,0,bz*.31-dx*spread,c0);
    const m1=vertex(bx*.70+dz*spread*.68,top*.63,bz*.70-dx*spread*.68,c1),m2=vertex(bx*.70-dz*spread*.68,top*.63,bz*.70+dx*spread*.68,c1);
    const tip=vertex(bx+off,top,bz+off,c1);quad(left,right,m1,m2);idx.push(m2,m1,tip);
    if(flowers){
      const center=vertex(bx+off,top+.018,bz+off,new T.Color(0xffe6a1));
      for(let j=0;j<5;j++){
        const f=j*TAU/5,p=.068+(rng()*.024), petal=light.clone().lerp(new T.Color(0xe4a7be),(i%3)*.26);
        const vx=Math.cos(f),vz=Math.sin(f);
        const q=vertex(bx+off+vx*p*.43-vz*.045,top+.035,bz+off+vz*p*.43+vx*.045,petal);
        const m=vertex(bx+off+vx*p,top+.044,bz+off+vz*p,petal);
        const n=vertex(bx+off+vx*p*.43+vz*.045,top+.035,bz+off+vz*p*.43-vx*.045,petal);
        quad(center,q,m,n);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));geo.setIndex(idx);geo.computeVertexNormals();
  return geo;
}
function shrubMesh(summer){
  const pos=[],rgb=[],idx=[],rng=seeded(summer?451:329);
  const wood=new T.Color(summer?0x69543e:0x665848),leaf=new T.Color(summer?0x829c47:0x777a58);
  const shine=new T.Color(summer?0xbcc674:0xc2bba1);
  function vertex(x,y,z,c){pos.push(x,y,z);rgb.push(c.r,c.g,c.b);return pos.length/3-1;}
  function stalk(a,b,base,taper){
    const sides=4,first=pos.length/3;
    for(const [p,w,c] of [[a,base,wood],[b,taper,wood.clone().lerp(shine,.25)]]){
      for(let j=0;j<sides;j++){
        const t=TAU*j/sides;vertex(p[0]+Math.cos(t)*w,p[1],p[2]+Math.sin(t)*w,c);
      }
    }
    for(let n=0;n<sides;n++){
      const m=(n+1)%sides;idx.push(first+n,first+m,first+sides+m,first+n,first+sides+m,first+sides+n);
    }
  }
  for(let i=0;i<7;i++){
    const a=TAU*(i/7+rng()*.07),dx=Math.cos(a),dz=Math.sin(a);
    const reach=.26+rng()*.32,h=.44+rng()*.58;
    const base=[dx*.05,0,dz*.05],join=[dx*reach*.52,h*.56,dz*reach*.52],top=[dx*reach,h,dz*reach];
    stalk(base,join,.021,.014);stalk(join,top,.013,.003);
    for(let side of [-1,1]){
      const x=join[0]+dx*reach*.28-dz*.19*side,z=join[2]+dz*reach*.28+dx*.19*side;
      const tip=[x,h*.81-rng()*.09,z],tint=leaf.clone().lerp(shine,rng()*.53);
      stalk(join,tip,.009,.0025);
      if(summer||rng()<.28){
        const w=summer?.12:.079,p=[x+dx*.05,tip[1],z+dz*.05];
        const k=vertex(p[0]-dz*w,p[1]-.06,p[2]+dx*w,leaf);
        const j=vertex(p[0],p[1]+.09,p[2],tint);
        const l=vertex(p[0]+dz*w,p[1]-.055,p[2]-dx*w,leaf);
        const m=vertex(p[0]+dx*.12,p[1]-.045,p[2]+dz*.12,tint);
        idx.push(k,j,m,j,l,m,k,m,l);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  geo.setIndex(idx);geo.computeVertexNormals();
  return geo;
}

let assets;
function geometry(){
  if(assets)return assets;
  const rock=new T.IcosahedronGeometry(1,0);
  const stone=rock.getAttribute('position');
  for(let i=0;i<stone.count;i++){
    const y=stone.getY(i);
    stone.setY(i,y>0?y*(.83+.14*Math.abs(stone.getX(i))):y*.35);
  }
  stone.needsUpdate=true;rock.computeVertexNormals();
  const log=new T.CylinderGeometry(.13,.185,1,7,1);
  log.rotateX(Math.PI/2);
  return assets={grassWinter:plants(),grassSummer:plants(true),flowers:plants(true,true),shrubWinter:shrubMesh(false),shrubSummer:shrubMesh(true),rock,log,block:new T.BoxGeometry(1,1,1)};
}
function instances(geo,material,list,name){
  if(!list.length)return null;
  const m=new T.InstancedMesh(geo,material,list.length);
  m.name='scenery:'+name;
  for(let i=0;i<list.length;i++){
    const e=list[i];
    origin.position.set(...e.at);
    origin.scale.set(...e.size);
    origin.rotation.set(e.pitch||0,e.yaw||0,e.roll||0);
    origin.updateMatrix();m.setMatrixAt(i,origin.matrix);
    if(e.colour!==undefined)m.setColorAt(i,colour.setHex(e.colour));
  }
  m.computeBoundingSphere();
  return m;
}

// The random stream belongs to this layer, so enabling it cannot change the
// existing tree placement, road geometry, or gameplay physics. Each object is
// indexed by the same 80 m chunk that owns its instance buffers.
export function planScenery({index,mobile=false,season='winter',point,road=sampleRoad,terrain=terrainElevation,pond=null}){
  const summer=season==='summer',rng=seeded(Math.imul(index,65521)+(summer?13907:2049));
  const start=index*CHUNK,grass=[],flowers=[],shrubs=[],rocks=[],logs=[],props=[];
  const place=(s,o,y=0)=>{const h=road(s);return point(s,o,terrain(s,o,h)+y,h);};
  const pick=a=>a[Math.floor(rng()*a.length)];

  for(const side of [-1,1]){
    const count=mobile?32:55;
    for(let i=0;i<count;i++){
      const s=start+1+rng()*(CHUNK-2),local=noise(s,side);
      // Some natural verges are cleared; others have clustered tufts reaching
      // well into the field. Clumps never enter the driving area.
      if(rng()>.57+local*.29)continue;
      const range=summer?29:22,dist=2.1+Math.pow(rng(),1.72)*range;
      const h=road(s),o=side*(h.width*.5+dist);
      const height=(summer?.24:.12)+(summer?.58:.42)*rng()**1.3;
      const clump={at:place(s,o,-.017),size:[height*(.73+rng()*.52),height,height*.86],
        yaw:rng()*TAU,roll:(rng()-.5)*.38,colour:pick(summer?greens:lines)};
      grass.push(clump);
      // Patches add localized density, not a row along every verge.
      if(!mobile&&local>.31&&dist<11&&rng()<.30){
        const s2=clamp(s+mix(-1.7,1.7,rng()),start+1,start+CHUNK-1),o2=o+side*mix(.4,1.7,rng());
        grass.push({...clump,at:place(s2,o2,-.017),size:clump.size.map(dim=>dim*.63),yaw:rng()*TAU});
      }
      if(summer&&local>.10&&dist<14&&rng()<.32&&flowers.length<(mobile?16:30)){
        const len=.21+rng()*.36;
        flowers.push({at:place(s,o+side*.65),size:[len*1.35,len,len*1.25],yaw:rng()*TAU,colour:pick(blossoms)});
      }
    }
    for(let i=0;i<(mobile?7:13);i++){
      const s=start+3+rng()*(CHUNK-6),dist=2.65+rng()**1.25*23;
      if(rng()<.20)continue;
      const o=side*(road(s).width*.5+dist);
      const width=.12+rng()**2*.64;
      rocks.push({at:place(s,o,.018+width*.11),size:[width,.10+width*(summer?.54:.45),width*(.72+rng()*.38)],
        yaw:rng()*TAU,roll:(rng()-.5)*.35,colour:pick(summer?summerStones:winterStones)});
    }
    if(!mobile && rng()<.57){
      const s=start+5+rng()*(CHUNK-10),o=side*(road(s).width*.5+11+rng()*13);
      logs.push({at:place(s,o,.19),size:[.8+rng()*.65,.8+rng()*.6,2.4+rng()*2.9],
        yaw:rng()*TAU,roll:(rng()-.5)*.24,colour:summer?0x827353:0x716757});
    }
  }

  // Short, occasional village/smallholding boundary. Make rail pitches
  // follow the ground; the same posts remain safely outside the road on bends.
  if(index===0||rng()<.20){
    const side=index===0?-1:rng()<.5?1:-1,length=5+Math.floor(rng()*4);
    const startFence=start+10+rng()*29,posts=[];
    for(let i=0;i<length;i++){
      const s=startFence+i*(mobile?3.4:3.1),o=side*(road(s).width*.5+6.6);
      if(s>start+CHUNK-2)break;
      const at=place(s,o),postColour=summer?0x7d6a53:0x756b61;
      posts.push(at);
      props.push({at:[at[0],at[1]+.51,at[2]],size:[.13,1.08,.14],yaw:rng()*.22,colour:postColour});
      if(!summer) props.push({at:[at[0],at[1]+1.074,at[2]],size:[.15,.048,.161],yaw:0,colour:0xbabeb7});
    }
    for(let i=1;i<posts.length;i++){
      const p=posts[i-1],q=posts[i],dx=q[0]-p[0],dy=q[1]-p[1],dz=q[2]-p[2];
      const dist=Math.hypot(dx,dz),yaw=Math.atan2(dx,dz);
      for(const h of [.43,.80])props.push({at:[(p[0]+q[0])*.5,(p[1]+q[1])*.5+h,(p[2]+q[2])*.5],
        size:[.069,.104,Math.hypot(dist,dy)+.089],yaw,pitch:-Math.atan2(dy,dist),colour:summer?0x826957:0x7c746a});
    }
  }

  // Tiny paired reflector patches, much shorter than existing marker posts.
  if(rng()<.65||index===0){
    const s=start+11+rng()*52,side=rng()<.5?1:-1;
    for(let i=0;i<2;i++){
      const along=s+i*2.4,h=road(along),o=side*(h.width*.5+1.6),at=place(along,o);
      props.push({at:[at[0],at[1]+.31,at[2]],size:[.12,.64,.12],yaw:h.heading,colour:summer?0x626a5a:0x666560});
      props.push({at:[at[0],at[1]+.56,at[2]],size:[.126,.074,.126],yaw:h.heading,colour:i?0xdbb385:0xb45034});
    }
  }
  // Transitional scrub grows in scattered patches between the mowing line
  // and taller canopy. A separate seed preserves familiar object locations.
  const br=seeded(Math.imul(index,7109)+(summer?911:1147));
  for(const side of [-1,1])for(let i=0;i<(mobile?8:15);i++){
    const s=start+2+br()*(CHUNK-4),g=noise(s,side),dist=3.7+br()**1.4*39;
    if(br()>(summer?.61:.51)+g*.27)continue;
    const h=road(s),o=side*(h.width*.5+dist),height=(summer?.48:.35)+br()*(summer?1.12:.9);
    const shrub={at:place(s,o,-.02),size:[height*(.73+br()*.67),height,height*(.8+br()*.28)],
      yaw:br()*TAU,roll:(br()-.5)*.24,colour:summer?0xe4eacb:0xe9e0ca};
    if(openPondGround(pond,s,o))shrubs.push(shrub);
  }
  return {grass,flowers,shrubs,rocks,logs,props};
}

export function addScenery(options){
  const {group,season}=options,out=planScenery(options),geo=geometry();
  const all=[
    instances(season==='summer'?geo.grassSummer:geo.grassWinter,mat,out.grass,'grass'),
    instances(geo.flowers,mat,out.flowers,'flowers'),
    instances(season==='summer'?geo.shrubSummer:geo.shrubWinter,mat,out.shrubs,'scrub'),
    instances(geo.rock,opaque,out.rocks,'rocks'),
    instances(geo.log,opaque,out.logs,'deadwood'),
    instances(geo.block,opaque,out.props,'fence-reflectors'),
  ];
  for(const mesh of all)if(mesh)group.add(mesh);
  addRouteStop({road:sampleRoad,terrain:terrainElevation,...options});
  return Object.fromEntries(Object.entries(out).map(([k,v])=>[k,v.length]));
}

export function addChunkScenery(group,options){
  return addScenery({...options,group});
}
