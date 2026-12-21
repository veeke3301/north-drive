import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GARAGE_KEY, PAINTS, factoryPaint, normalizeGarage, readGarage, writeGarage, selectedPaint,
  wheelOrbit, wheelZoom
} from '../src/garage.js';
import { VEHICLES, DEFAULT_VEHICLE_ID } from '../src/vehicles.js';

test('each vehicle has a factory paint, and painting one vehicle does not repaint its neighbors', () => {
  const empty = normalizeGarage(null);
  assert.equal(empty.vehicle,DEFAULT_VEHICLE_ID);
  const factory = VEHICLES.map(v=>factoryPaint(v.id));
  assert.equal(new Set(factory).size,VEHICLES.length);
  for(const name of factory)assert.ok(Number.isInteger(PAINTS[name].color));
  const garage=normalizeGarage({vehicle:'f90',paint:{f90:'ruby',e34:'pine'}});
  assert.equal(selectedPaint(garage),'ruby');
  assert.equal(selectedPaint(garage,'e34'),'pine');
  assert.equal(selectedPaint(garage,'w212'),factoryPaint('w212'));
});

test('garage recovery round-trips valid data and defaults when storage is corrupt or unavailable', () => {
  let saved;
  const store={getItem(key){assert.equal(key,GARAGE_KEY);return saved;},
    setItem(key,next){assert.equal(key,GARAGE_KEY);saved=next;}};
  saved='bad JSON';
  assert.deepEqual(readGarage(store),{vehicle:'e34',paint:{}});
  assert.equal(writeGarage(store,{vehicle:'jzx100',paint:{f90:'frost',e34:'not-a-color',unknown:'ruby'}}),true);
  assert.deepEqual(readGarage(store),{vehicle:'jzx100',paint:{f90:'frost'}});
  assert.deepEqual(normalizeGarage({vehicle:'bad',paint:[]}),{vehicle:'e34',paint:{}});
  const noStorage={getItem(){throw Error('disabled');},setItem(){throw Error('disabled');}};
  assert.deepEqual(readGarage(noStorage),{vehicle:'e34',paint:{}});
  assert.equal(writeGarage(noStorage,readGarage(store)),false);
});

test('garage orbit and zoom are directional, bounded vertically, and leave the old state untouched', () => {
  const home={yaw:.25,pitch:.25,zoom:5};
  const moved=wheelOrbit(home,90,-300);
  assert.ok(moved.yaw < home.yaw);
  assert.equal(moved.pitch,.58);
  assert.equal(wheelOrbit(home,0,500).pitch,.06);
  assert.equal(wheelZoom(home,-100).zoom,3.55);
  assert.equal(wheelZoom(home,100).zoom,8.35);
  assert.deepEqual(home,{yaw:.25,pitch:.25,zoom:5});
});
