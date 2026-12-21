import test from 'node:test';
import assert from 'node:assert/strict';
import {SNOW_ROUTE,WINTER_SNOW_KEY,readWinterSnow,writeWinterSnow,snowPointBudget} from '../src/winter-snow.js';
import {DUSK_ROUTE,readWinterDusk,writeWinterDusk} from '../src/winter-dusk.js';
import {readSummerRain,writeSummerRain} from '../src/summer-rain.js';
import {normalizeSeason,roadForSeason} from '../src/season.js';
import {roadForWetMode} from '../src/wet-road.js';

test('snow is a separately saved winter variant; winter roadway and traction stay byte-for-byte unchanged',()=>{
 const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
 assert.notEqual(SNOW_ROUTE,DUSK_ROUTE);
 assert.equal(readWinterSnow(storage),false);
 assert.equal(writeWinterSnow(storage,true),true);
 assert.equal(readWinterSnow(storage),true);
 assert.equal(readWinterDusk(storage),false);assert.equal(readSummerRain(storage),false);
 assert.equal(values.get(WINTER_SNOW_KEY),'1');
 writeSummerRain(storage,true);writeWinterDusk(storage,true);writeWinterSnow(storage,false);
 assert.equal(readWinterSnow(storage),false);assert.equal(readWinterDusk(storage),true);assert.equal(readSummerRain(storage),true);
 assert.equal(normalizeSeason(SNOW_ROUTE),'winter');
 assert.equal(roadForWetMode(normalizeSeason(SNOW_ROUTE),false),roadForSeason('winter'));
});

test('one snowfall batch is bounded, preserves stock counts, and respects low graphics and reduced motion',()=>{
 assert.equal(snowPointBudget(false,1,false),152);assert.equal(snowPointBudget(true,1,false),89);
 assert.equal(snowPointBudget(false,1,true),188);assert.equal(snowPointBudget(true,1,true),111);
 for(const mobile of [false,true])for(const factor of [.32,.68,1]){
   const stock=snowPointBudget(mobile,factor),normal=snowPointBudget(mobile,factor,true),calm=snowPointBudget(mobile,factor,true,true);
   assert.ok(stock<calm&&calm<normal);
 }
});
