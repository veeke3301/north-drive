import test from 'node:test';
import assert from 'node:assert/strict';
import { CHUNK, sampleRoad, seeded, worldPoint } from '../src/road.js';
import { createCar, resetCar, stepCar } from '../src/physics.js';

const h = 1 / 120;
const flat = surface => ({ width: 250, grade: 0, slope: 0, curve: 0, surface });
function drive(car, input, seconds, surface = 'snow') {
  for (let i = 0; i < Math.round(seconds / h); i++) stepCar(car, input, h, flat(surface));
  return car;
}

test('road is smooth across generation boundaries and coherent far from the start', () => {
  for (const n of [-10, -1, 0, 1, 2, 20, 200, 12500]) {
    const s = n * CHUNK;
    const a = sampleRoad(s - 0.001), b = sampleRoad(s + 0.001);
    for (const key of ['x', 'y', 'heading', 'width', 'grip']) {
      assert.ok(Math.abs(a[key] - b[key]) < 0.005, key + ' discontinuity at ' + s);
    }
    const p = worldPoint(s, 0), q = worldPoint(s, 4), t = worldPoint(s + 0.001);
    const dot = (q[0] - p[0]) * (t[0] - p[0]) + (q[2] - p[2]) * (t[2] - p[2]);
    assert.ok(Math.abs(dot) < 0.00001, 'road shoulder offset perpendicular to tangent');
  }
  const surfaces = new Set();
  for (let s = 0; s < 3400; s += 4) {
    const r = sampleRoad(s);
    assert.ok(Object.values(r).filter(x => typeof x === 'number').every(Number.isFinite));
    assert.ok(r.width > 6 && r.width < 10);
    assert.ok(r.grip >= 0.27 && r.grip <= 0.8);
    surfaces.add(r.surface);
  }
  assert.deepEqual([...surfaces].sort(), ['asphalt', 'ice', 'snow']);
});

test('same procedural seed yields identical variation', () => {
  const values = seed => Array.from({ length: 10 }, seeded(seed));
  assert.deepEqual(values(73), values(73));
  assert.notDeepEqual(values(73), values(74));
  assert.ok(values(73).every(x => x >= 0 && x < 1));
});

test('throttle advances the car and accelerates better on asphalt than snow or ice', () => {
  const results = ['asphalt', 'snow', 'ice'].map(surface => drive(createCar(), { throttle: 1 }, 2, surface));
  assert.ok(results[0].speed > results[1].speed && results[1].speed > results[2].speed);
  for (const car of results) {
    assert.ok(car.speed > 5 && car.s > 0 && car.distance > 0);
    assert.ok(car.rpm > 1000 && car.gear === 1);
  }
  assert.ok(results[2].spin > results[0].spin);
});

test('handbrake increases slip on snow, countersteer reverses wheel angle, braking slows the car', () => {
  const initial = drive(createCar(), { throttle: 1 }, 3);
  const turn = drive({ ...initial }, { steer: 0.6 }, 0.6);
  const drift = drive({ ...initial }, { steer: 0.6, handbrake: true }, 0.6);
  assert.ok(drift.slip > turn.slip * 1.5);
  assert.ok(Math.abs(drift.yaw) > Math.abs(turn.yaw));
  assert.ok(drive(drift, { steer: -0.8 }, 0.35).steer < 0);
  assert.ok(drive({ ...initial }, { brake: 1 }, 0.4).speed < initial.speed);
});

test('reset preserves trip meters but puts the car back on the road; fresh game clears trip', () => {
  const car = drive(createCar(), { throttle: 1, steer: 0.5 }, 6);
  const { distance, time, s } = car;
  resetCar(car);
  assert.equal(car.speed, 0);
  assert.equal(car.vy, 0);
  assert.equal(car.yaw, 0);
  assert.equal(car.distance, distance);
  assert.equal(car.time, time);
  assert.equal(car.s, s);
  assert.equal(createCar().distance, 0);
});

test('steering sensitivity changes the actual yaw response, not just the input display', () => {
  const started = drive(createCar(), { throttle: 1 }, 3);
  const low = drive({ ...started }, { steer: 0.55, steeringSensitivity: 0.55 }, 0.38);
  const high = drive({ ...started }, { steer: 0.55, steeringSensitivity: 1.35 }, 0.38);
  assert.ok(Math.abs(high.yaw) > 1.3 * Math.abs(low.yaw));
  assert.equal(low.steer, high.steer, 'input remains identical while physics steering changes');
});
