import test from 'node:test';
import assert from 'node:assert/strict';
import { CHUNK, sampleRoad, worldPoint } from '../src/road.js';
import { winterBiome } from '../src/vegetation.js';
import { chunkOrigin, planChunkWindow } from '../src/road-stream.js';

function applyPlan(loaded, plan) {
  for (const index of plan.evict) loaded.delete(index);
  for (const index of plan.build) loaded.add(index);
}
function range(first, last) {
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}

test('streamed road pre-generates the leading edge and evicts old chunks on long drives and reversals', () => {
  for (const mobile of [false, true]) {
    const loaded = new Set();
    const travel = (start, finish, step) => {
      for (let distance = start; step > 0 ? distance <= finish : distance >= finish; distance += step) {
        const current = Math.floor(distance / CHUNK);
        const hadCurrent = loaded.has(current);
        const plan = planChunkWindow(distance, Math.sign(step) * 55, loaded, mobile);
        if (hadCurrent) assert.ok(plan.build.length <= 1, 'normal frames build at most one chunk');
        assert.equal(plan.index, current);
        applyPlan(loaded, plan);
        assert.ok(loaded.size <= (mobile ? 7 : 8), 'active chunk count stays bounded');
        for (const i of range(plan.first, plan.last)) {
          assert.ok(loaded.has(i), 'covered chunk should exist: ' + i);
        }
        for (const i of loaded) {
          assert.ok(i >= plan.retainFirst && i <= plan.retainLast, 'obsolete chunk should be evicted: ' + i);
        }
      }
    };
    travel(-180, 6000, 5);
    travel(6000, -180, -5);
    assert.ok([...loaded].every(i => i < 10));
  }
});

test('streamer handles recovery jumps and avoids allocation churn at a boundary', () => {
  const loaded = new Set();
  for (const s of [79.7, 80.4, 79.9, 80.6, 79.8]) {
    const plan = planChunkWindow(s, 0, loaded);
    if (loaded.size > 6) {
      assert.deepEqual(plan.evict, []);
      assert.deepEqual(plan.build, []);
    }
    applyPlan(loaded, plan);
  }
  assert.ok(loaded.has(3), 'teleport target is already preloaded');
  const shortJump = planChunkWindow(CHUNK * 3 + 1, 0, loaded, false, 1);
  assert.ok(shortJump.build.length > 1, 'a multi-chunk jump fills its entire new view');
  applyPlan(loaded, shortJump);
  for (const index of range(shortJump.first, shortJump.last)) assert.ok(loaded.has(index));
  const jump = planChunkWindow(CHUNK * 900000 + 35, 29, loaded);
  assert.deepEqual(jump.evict, [...loaded]);
  applyPlan(loaded, jump);
  assert.deepEqual([...loaded].sort((a,b) => a-b), range(jump.first, jump.last));
  assert.equal(jump.index, 900000);
});

test('neighboring Float32 chunk-local seam vertices remain aligned even far from world origin', () => {
  for (const rightIndex of [-10000000, -200, -1, 0, 1, 2, 200, 10000000]) {
    const s = rightIndex * CHUNK;
    const r = sampleRoad(s);
    const [activeX, activeZ] = chunkOrigin(rightIndex);
    for (const offset of [-r.width / 2, -r.width / 4, 0, r.width / 4, r.width / 2]) {
      const [x,y,z] = worldPoint(s, offset, 0.02, r);
      const rendered = index => {
        const [ownX,ownZ] = chunkOrigin(index);
        return [
          Math.fround(x-ownX) + ownX-activeX,
          Math.fround(y),
          Math.fround(z-ownZ) + ownZ-activeZ
        ];
      };
      const a = rendered(rightIndex - 1), b = rendered(rightIndex);
      assert.ok(Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2]) < 0.00015);
    }
  }
});

test('winter landscape varies gradually and reproducibly across chunks', () => {
  const coverage = [], clearings = [], birches = [];
  for (let i = -10; i < 45; i++) {
    const border = i * CHUNK;
    const side = i % 2 ? -1 : 1;
    const a = winterBiome(border - 0.001, side), b = winterBiome(border + 0.001, side);
    for (const key of ['cover', 'grove', 'meadow', 'gully']) {
      assert.ok(Number.isFinite(a[key]));
      assert.ok(Math.abs(a[key] - b[key]) < 0.0001, key + ' jumps at ' + border);
    }
    assert.deepEqual(a, winterBiome(border - 0.001, side));
    coverage.push(a.cover);
    clearings.push(a.meadow);
    birches.push(a.grove);
  }
  assert.ok(Math.max(...coverage) / Math.min(...coverage) > 3, 'forest noticeably thins into clearings');
  assert.ok(Math.max(...clearings) > 0.7 && Math.min(...clearings) < 0.1);
  assert.ok(Math.max(...birches) > 0.4 && Math.min(...birches) < 0.15);
});
