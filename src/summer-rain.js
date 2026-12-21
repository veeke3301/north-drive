export const RAIN_ROUTE='summer-rain';
export const RAIN_LEVEL=.53;
export const SUMMER_RAIN_KEY='north-drive.map.summer-rain';
export const RAIN_WIPER_LABELS=Object.freeze({
 auto:'Авто',off:'Выкл.',slow:'Медленно',medium:'Средне',fast:'Быстро',
});
export const RAIN_WIPER_SHORT=Object.freeze({auto:'АВТ',off:'—',slow:'1',medium:'2',fast:'3'});
const cycle=Object.freeze(Object.keys(RAIN_WIPER_LABELS));
export function nextRainWiper(mode){return cycle[(cycle.indexOf(mode)+1)%cycle.length];}
export function normalizeRainWiper(mode){return Object.hasOwn(RAIN_WIPER_LABELS,mode)?mode:'auto';}
export function readSummerRain(storage){try{return storage?.getItem(SUMMER_RAIN_KEY)==='1';}catch{return false;}}
export function writeSummerRain(storage,on){try{storage?.setItem(SUMMER_RAIN_KEY,on?'1':'0');return !!storage;}catch{return false;}}

export const RAIN_CLIMATE=Object.freeze({
 top:0x697f8d,horizon:0xb1bdc2,glow:0xc2cbd0,cloud:0xb2bec5,
 sunX:-.68,sunY:.38,sunZ:-.64,hemiSky:0xbfcfdb,hemiGround:0x7d826c,earth:0x565e4d,
 key:0xc6d4de,fill:0xc7d6df,ambient:1.55,energy:1.62,fillEnergy:.41,clouds:.95,sunDisc:0,
 fogCold:0x9caab2,fogWarm:0xaeb8bb,desktopFog:.0091,mobileFog:.0113,
});
