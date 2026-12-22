export const DRIVE_HEADLIGHTS=Object.freeze({
 auto:Object.freeze({label:'Авто',short:'АВТ'}),
 off:Object.freeze({label:'Выкл.',short:'ВЫКЛ'}),
 low:Object.freeze({label:'Ближний свет',short:'БЛИЖ'}),
 high:Object.freeze({label:'Дальний свет',short:'ДАЛЬ'}),
});
const order=Object.keys(DRIVE_HEADLIGHTS);
const normalize=mode=>Object.hasOwn(DRIVE_HEADLIGHTS,mode)?mode:'auto';

export function nextDriveHeadlights(mode){return order[(order.indexOf(normalize(mode))+1)%order.length];}
export function driveHeadlightStrength(mode,automatic){
 const selected=normalize(mode);
 return selected==='off'?0:(selected==='low'||selected==='high')?1:Number.isFinite(automatic)?Math.max(0,Math.min(1,automatic)):0;
}
