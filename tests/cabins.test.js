import test from 'node:test';
import assert from 'node:assert/strict';
import {CABINS,cabinSpec} from '../src/cabins.js';
import {VEHICLES} from '../src/vehicles.js';

test('five vehicles have distinct and plausibly placed cockpit layouts',()=>{
  const keys=VEHICLES.map(v=>v.id);
  assert.deepEqual(Object.keys(CABINS),keys);
  assert.equal(new Set(keys.map(id=>cabinSpec(id).cluster)).size,keys.length);
  assert.equal(new Set(keys.map(id=>cabinSpec(id).console)).size,keys.length);
  for(const id of keys){
    const c=cabinSpec(id);
    assert.ok(Object.isFrozen(c));
    assert.equal(c.side,id==='jzx100'?'right':'left');
    assert.equal(Math.sign(c.driverX),id==='jzx100'?1:-1);
    assert.ok(c.eyeY>c.dashY+.235&&c.eyeY<c.roofY);
    assert.ok(c.eyeZ>0&&c.dashZ<-.70&&c.hoodFront < c.dashZ);
  }
  assert.equal(cabinSpec('invalid-id'),CABINS.e34);
});
