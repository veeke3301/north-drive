import test from 'node:test';
import assert from 'node:assert/strict';
import {CABINS as cabins} from '../src/cabins.js';
import {makeWindshield,makeWindshieldFilm,windshieldAperture} from '../src/windshield-film.js';

const advance=(film,seconds,step=.02)=>{for(let t=0;t<seconds-1e-8;t+=step)film.step(Math.min(step,seconds-t),{reducedMotion:true});};
const drop=(x,y)=>({x,y,r:.005,sheen:.5,phase:0});

test('open windshield lies against each specific A pillar, not a screen overlay',()=>{
 for(const cfg of Object.values(cabins)){
   const a=windshieldAperture(cfg);
   assert.equal(a.lower.width,cfg.width*.95);assert.equal(a.upper.width,cfg.width*.78);
   assert.ok(a.upper.y>a.lower.y&&a.upper.z>a.lower.z);
   assert.ok(a.aspect>.38&&a.aspect<.7&&a.taper>.05&&a.taper<.13);
   let allocated=0;
   const control=makeWindshield(cfg,{createCanvas:()=>{
     allocated++;
     return {getContext:()=>new Proxy({}, {get:()=>()=>{}})};
   }});
   control.update({active:true,dt:.1});
   assert.equal(allocated,0);assert.equal(control.mesh.visible,false);
   control.configure({rain:.6,wipers:'medium'});control.update({active:false,dt:.2});
   assert.equal(control.mesh.visible,false);assert.equal(allocated,0);
   control.update({active:true,dt:.2});
   assert.equal(allocated,1);assert.equal(control.mesh.visible,true);
   const p=control.mesh.geometry.attributes.position,uv=control.mesh.geometry.attributes.uv;
   assert.equal(p.count,4);assert.equal(control.mesh.geometry.index.count,6);
   assert.ok(Math.abs(p.getX(0)+a.lower.width)<1e-6&&Math.abs(uv.getX(2)-a.taper)<1e-6);
   control.configure({rain:0});control.update({active:true,dt:.25});
   assert.equal(control.mesh.visible,false);control.dispose();
 }
});

test('moving blades clear the actual annular sectors, never the whole pane or just the arm',()=>{
 const f=makeWindshieldFilm(cabins.e34);
 const wet=drop(.229+.32*Math.cos(.82),-.015+.32*Math.sin(.82));
 const between=drop(.229+.096*Math.cos(.82),-.015+.096*Math.sin(.82));
 const corner=drop(.090,f.aperture.aspect*.91);
 f.particles.push(wet,between,corner);
 f.configure({rain:.004,wipers:'medium'});advance(f,.13);
 assert.ok(f.particles.includes(wet),'no clearing ahead of the visible blade');
 advance(f,.36);
 assert.ok(!f.particles.includes(wet),'rubber swept over the drop');
 assert.ok(f.particles.includes(between),'arm y radius does not wipe');
 assert.ok(f.particles.includes(corner),'unswept outer corner remains damp');
 assert.equal(f.reads().cleared,1);
 f.configure({wipers:'off'});advance(f,1.3);
 assert.equal(f.reads().moving,false);assert.equal(f.reads().phase,0);assert.equal(f.reads().sweeps,1);
});

test('bounded deterministic accumulation and mirrored right-hand blades; auto reacts to rain',()=>{
 const a=makeWindshieldFilm(cabins.e34,{mobile:true,seed:8235}),b=makeWindshieldFilm(cabins.e34,{mobile:true,seed:8235});
 for(const c of [a,b]){c.configure({rain:1,wipers:'off'});advance(c,7);assert.equal(c.particles.length,62);}
 assert.deepEqual(a.particles,b.particles);
 const left=makeWindshieldFilm(cabins.e34),right=makeWindshieldFilm(cabins.jzx100);
 for(const c of [left,right]){c.configure({rain:.8,wipers:'auto'});advance(c,.27);assert.ok(c.reads().moving);}
 for(const key of ['pivot','base','tip']){
   for(let i=0;i<2;i++){
     assert.ok(Math.abs(left.endpoints()[i][key][0]+right.endpoints()[i][key][0]-1)<1e-9);
     assert.equal(left.endpoints()[i][key][1],right.endpoints()[i][key][1]);
   }
 }
 assert.equal(right.reads().mirrored,true);
 const mist=makeWindshieldFilm(cabins.e34);mist.configure({rain:.02,wipers:'auto'});advance(mist,3);
 assert.equal(mist.reads().sweeps,0);assert.equal(mist.reads().moving,false);
 a.configure({rain:0});advance(a,.6);assert.equal(a.particles.length,0);
});
