export const SNOW_ROUTE='winter-snow';
export const SNOW_LEVEL=.65;
export const WINTER_SNOW_KEY='north-drive.map.winter-snow';
export function readWinterSnow(storage){try{return storage?.getItem(WINTER_SNOW_KEY)==='1';}catch{return false;}}
export function writeWinterSnow(storage,on){try{storage?.setItem(WINTER_SNOW_KEY,on?'1':'0');return !!storage;}catch{return false;}}

// This presentation changes the existing weather batch's density only.
// The lighting or road selection never changes the legacy snow seed.
export function snowPointBudget(mobile,factor,active=false,reduced=false){
 const base=mobile?89:152,addition=mobile?22:36;
 const density=Math.min(1,Math.max(0,Number(factor)||0));
 return Math.floor((base+(active?addition*(reduced?.45:1):0))*density);
}
