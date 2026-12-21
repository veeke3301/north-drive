import test from 'node:test';
import assert from 'node:assert/strict';
import {createCar,stepCar} from '../src/physics.js';
import {VEHICLES} from '../src/vehicles.js';

test('gas and full steering together can launch from rest on the winter road',()=>{
  for(const {id} of VEHICLES){
    for(const direction of [-1,1]){
      const car=createCar(id);
      // The unpatched E34 plateaued near 1.16 km/h here, with normal steering.
      for(let i=0;i<360;i++)stepCar(car,{steer:direction,throttle:1},1/120);
      assert.ok(car.speed>7, `${id} steer=${direction}: ${car.speed} km/h`);
      assert.ok(car.distance>3 && car.s>1,`${id}: moves forward from the start`);
      assert.ok(car.yaw*direction>.3,`${id}: steering still changes heading`);
    }
  }
});
