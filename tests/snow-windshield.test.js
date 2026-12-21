import test from 'node:test';
import assert from 'node:assert/strict';
import {CABINS as cabins} from '../src/cabins.js';
import {makeWindshieldFilm,makeWindshield} from '../src/windshield-film.js';

const advance=(f,sec,speed=0)=>{for(let a=0;a<sec-1e-8;a+=.02)f.step(Math.min(.02,sec-a),{speed});};
const crystal=(x,y)=>({x,y,r:.005,sheen:.5,phase:.7,flake:true});

test('winter film is opt-in, sparse and adhered to the glass; changing precipitation replaces it',()=>{
 for(const id of ['e34','jzx100']){
   const cfg=cabins[id],f=makeWindshieldFilm(cfg,{mobile:id==='jzx100',seed:2199});
   advance(f,2,70);assert.equal(f.reads().drops,0);assert.equal(f.reads().snow,undefined);
   f.configure({rain:0,snow:.72,wipers:'off'});advance(f,6,75);
   const max=Math.floor(f.reads().capacity*.72);
   assert.ok(f.particles.length>=40&&f.particles.length<=max);
   assert.ok(f.particles.every(p=>p.flake));assert.equal(f.reads().snow,.72);
   const location=f.particles.map(p=>[p.x,p.y]);
   advance(f,.36,130);
   assert.deepEqual(f.particles.slice(0,location.length).map(p=>[p.x,p.y]),location,'adhered flakes do not behave like running rain');
   f.configure({rain:.8,snow:0});advance(f,.5,30);
   assert.ok(f.particles.length&&f.particles.every(p=>!p.flake));
   assert.equal(f.reads().snow,undefined);
   f.configure({rain:0,snow:0});advance(f,.6);
   assert.equal(f.particles.length,0);
 }
});

test('the same blade clears snow only in the glass sector actually reached, with mirror symmetry',()=>{
 for(const id of ['e34','jzx100']){
   const f=makeWindshieldFilm(cabins[id]),x=v=>id==='jzx100'?1-v:v;
   f.configure({rain:0,snow:.31,wipers:'off'});
   const reachable=crystal(x(.229+.30*Math.cos(.88)),-.015+.30*Math.sin(.88));
   const justArm=crystal(x(.229+.078*Math.cos(.88)),-.015+.078*Math.sin(.88));
   const corner=crystal(x(.104),f.aperture.aspect*.95);
   f.particles.push(reachable,justArm,corner);f.configure({wipers:'fast'});
   advance(f,.11,55);assert.ok(f.particles.includes(reachable));
   advance(f,.26,58);assert.ok(!f.particles.includes(reachable));
   advance(f,.48,30);assert.ok(f.particles.includes(justArm)&&f.particles.includes(corner));
   assert.ok(f.reads().cleared>=1);
 }
});

test('snow mode reuses the bounded render plane and allocates no texture while outside',()=>{
 const cfg=cabins.e34;
 let count=0;
 const glass=makeWindshield(cfg,{mobile:true,createCanvas:()=>{
   count++;return {getContext:()=>new Proxy({}, {get:()=>()=>{}})};
 }});
 glass.configure({rain:0,snow:.68,wipers:'auto'});
 glass.update({active:false,dt:.18,reducedMotion:true});
 assert.equal(glass.mesh.visible,false);assert.equal(count,0);
 for(let i=0;i<15;i++)glass.update({active:true,dt:.1,reducedMotion:true});
 assert.equal(glass.mesh.visible,true);assert.equal(count,1);
 assert.equal(glass.mesh.geometry.index.count,6);assert.equal(glass.mesh.material.forceSinglePass,true);
 assert.equal(glass.mesh.material.map.image.width,256);assert.ok(glass.reads().moving||glass.reads().sweeps>0);
 glass.configure({snow:0});glass.update({active:true,dt:.1});
 assert.equal(glass.mesh.visible,false);glass.dispose();
});
