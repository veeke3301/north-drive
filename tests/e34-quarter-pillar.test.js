import test from 'node:test';
import assert from 'node:assert/strict';
import {Raycaster,Vector3} from 'three';
import {makeGarageModel} from '../src/garage-models.js';
test('E34 rear-window jamb is metal on both sides without plugging the real side or rear glass',()=>{
 const model=makeGarageModel('e34'),ray=new Raycaster(),v=(x,y,z)=>new Vector3(x,y,z);
 model.car.updateMatrixWorld(true);
 const first=(p,d)=>{ray.set(p,d);const h=ray.intersectObject(model.car,true)[0];assert.ok(h,'Unexpected hole at '+p.toArray());return h;};
 for(const s of [-1,1]){
   const side=(z,y)=>first(v(2.5*s,y,z),v(-s,0,0));
   // Garage observation against an original 1992 BMW factory photo, not
   // guessed windshield triangles: all four of these used to miss the car.
   for(const [z,y] of [[1.470,1.00],[1.493,.98],[1.517,.96],[1.540,.95]]){
     const hit=side(z,y);
     assert.equal(hit.object.material,model.paint,'quarter pillar must be opaque bodywork');
     assert.ok(hit.point.x*s>.72&&hit.point.x*s<.80,'pillar belongs to near-side body surface');
   }
   const sideGlass=side(1.00,1.10).object.material;
   assert.equal(sideGlass.color.getHex(),0x19282e,'existing tinted side pane');
   for(const [z,y] of [[1.20,1.10],[1.25,1.05],[1.295,1.04],[1.33,1.025]])
     assert.equal(side(z,y).object.material,sideGlass,'side-quarter daylight must stay open');
   const backGlass=first(v(0,1.12,4),v(0,0,-1)).object.material;
   assert.equal(backGlass.color.getHex(),0x26373e,'existing tinted rear pane');
   for(const [x,y] of [[.55,1.15],[.59,1.12],[.62,1.08],[.68,1.00]])
     assert.equal(first(v(s*x,y,4),v(0,0,-1)).object.material,backGlass,'do not cover rear windshield');
 }
});
