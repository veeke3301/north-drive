import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {acceptsReflection,createReflections,makeSkyRadiance,reflectionProfile,vehiclePaint} from '../src/reflections.js';
import {climateProfile} from '../src/scene-lighting.js';

test('road lighting probe uses each map’s sun, sky and ground rather than a generic studio texture',()=>{
 const ys=[];
 for(const season of ['winter','summer']){
   const cfg=climateProfile(season),sample=makeSkyRadiance(season);
   const sun=new T.Vector3(cfg.sunX,cfg.sunY,cfg.sunZ).normalize();
   const bright=sample(sun.x,sun.y,sun.z),opposite=sample(-sun.x,sun.y,-sun.z);
   assert.ok(bright.r>opposite.r*2,'same map sun lobe is strong enough for physical highlights');
   assert.ok(bright.r>1,'probe preserves HDR energy in linear light');
   const sky=sample(0,1,0),ground=sample(0,-1,0);
   assert.ok(sky.b>sky.r && sky.b>ground.b,'sky and ground give opposite side reflections');
   ys.push(ground);
 }
 assert.notEqual(ys[0].b,ys[1].b);
 assert.equal(ys[0].r,makeSkyRadiance('winter')(0,-1,0).r,'deterministic, no frame noise');
});

test('direct-only modes do not touch WebGL probe APIs and bound light to vehicle materials',()=>{
 const low=reflectionProfile('low',false),mobile=reflectionProfile('balanced',true),desktop=reflectionProfile('high',false);
 assert.deepEqual(low,{enabled:false,size:0,strength:0});
 assert.equal(mobile.size,64);assert.equal(desktop.size,128);assert.ok(desktop.strength>mobile.strength);
 const paint=vehiclePaint(0x9a772a),steel=new T.MeshStandardMaterial({metalness:.8,roughness:.31});
 const rubber=new T.MeshStandardMaterial({metalness:.0,roughness:.8});
 assert.equal(acceptsReflection(paint,paint),true);assert.equal(acceptsReflection(steel,paint),true);
 assert.equal(acceptsReflection(rubber,paint),false);
 const g=new T.Group();for(const mat of [paint,steel,rubber])g.add(new T.Mesh(new T.BoxGeometry(),mat));
 const probe=createReflections({extensions:{has:()=>false}},true);
 probe.apply({key:'low'},'winter',g,paint);
 probe.apply({key:'high'},'winter',g,paint);
 assert.deepEqual(probe.diagnostics(),{source:'direct',captures:0,probes:0,materials:2});
 assert.equal(paint.clearcoat,0);assert.equal(paint.envMap,null);
 probe.reset();probe.apply({key:'balanced'},'summer',g,paint);
 assert.equal(probe.diagnostics().captures,0);
});
