import test from 'node:test';
import assert from 'node:assert/strict';
import {createTripStats,STATS_FLUSH_MS,TRIP_STATS_KEY} from '../src/trip-stats.js';

function local(original=null){
 let raw=original,writes=0,blocked=false;
 return {
   getItem:key=>{assert.equal(key,TRIP_STATS_KEY);return raw;},
   setItem:(key,txt)=>{assert.equal(key,TRIP_STATS_KEY);if(blocked)throw Error('quota');raw=txt;writes++;},
   inspect:()=>raw===null?null:JSON.parse(raw),get writes(){return writes;},block:on=>{blocked=on;},
 };
}
const make=store=>createTripStats(()=>store,['e34','priora','f90','jzx100','w212']);

test('only actual per-step deltas count through pause, settings, reload, and a different car',()=>{
 const store=local(),live=make(store);
 live.record('e34',.24,21.8);live.record('e34',.26,20.2);live.record('e34',4,0);
 assert.deepEqual(live.snapshot().cars.e34,{meters:4.5,topKph:21.8});
 for(let i=0;i<5;i++)assert.equal(live.flush(),true);
 assert.equal(store.writes,1);
 live.record('e34',.5,24);live.record('priora',2,18.3);live.flush();
 const reloaded=make(store);reloaded.flush();assert.equal(store.writes,2);
 assert.deepEqual(reloaded.snapshot().cars,{e34:{meters:5,topKph:24},priora:{meters:2,topKph:18.3},
   f90:{meters:0,topKph:0},jzx100:{meters:0,topKph:0},w212:{meters:0,topKph:0}});
 reloaded.record('e34',1,12);reloaded.record('priora',0,19);reloaded.flush();
 assert.deepEqual(store.inspect().vehicles,{e34:{meters:6,topKph:24},priora:{meters:2,topKph:19}});
});

test('checkpoints are throttled, page departure can save immediately, and zero movement does not write',()=>{
 const store=local(),stats=make(store);
 stats.record('e34',0,0);stats.checkpoint(100);
 stats.record('e34',1,12);stats.checkpoint(100+STATS_FLUSH_MS-1);assert.equal(store.writes,0);
 stats.checkpoint(100+STATS_FLUSH_MS);assert.equal(store.writes,1);
 stats.record('e34',.5,11);stats.flush();stats.flush();assert.equal(store.writes,2);
 assert.deepEqual(store.inspect().vehicles.e34,{meters:1.5,topKph:12});
});

test('write failure keeps local data in memory for one retry, and invalid physics values are ignored',()=>{
 const store=local(),stats=make(store);store.block(true);
 stats.record('e34',3,29);stats.record('e34',-9,-300);stats.record('e34',Infinity,NaN);stats.record('unknown',42,54);
 assert.equal(stats.flush(),false);assert.equal(store.writes,0);
 assert.deepEqual(stats.snapshot().cars.e34,{meters:3,topKph:29});
 assert.equal(stats.snapshot().persistent,false);store.block(false);
 assert.equal(stats.flush(),true);stats.flush();assert.equal(store.writes,1);
 assert.deepEqual(store.inspect().vehicles,{e34:{meters:3,topKph:29}});
 assert.equal(stats.snapshot().persistent,true);
});

test('a later write keeps previously recorded cars, newer additive entries, and extra fields',()=>{
 const store=local(JSON.stringify({version:1,vehicles:{e34:{meters:20,topKph:82,future:true},futureCar:{meters:5}},upgraded:true}));
 const a=make(store),b=make(store);
 a.record('e34',5,52);b.record('e34',3,95);b.record('w212',7,44);
 a.flush();b.flush();
 assert.deepEqual(store.inspect(),{version:1,upgraded:true,vehicles:{e34:{meters:28,topKph:95,future:true},w212:{meters:7,topKph:44},futureCar:{meters:5}}});
});

test('does not overwrite damaged or newer records; disabled storage is nonfatal',()=>{
 for(const raw of ['{broken',JSON.stringify({version:2,vehicles:{e34:{meters:1220}}})]){
   const store=local(raw),stats=make(store);
   stats.record('e34',2,15);assert.equal(stats.flush(),false);assert.equal(store.getItem(TRIP_STATS_KEY),raw);
 }
 const fallback=createTripStats(()=>{throw Error('private storage');},['e34']);
 fallback.record('e34',10,40);
 assert.equal(fallback.flush(),false);assert.equal(fallback.snapshot().persistent,false);
 assert.deepEqual(fallback.snapshot().cars.e34,{meters:10,topKph:40});
});
