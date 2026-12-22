export const SHIFT_KEYS=Object.freeze({ShiftLeft:1,ShiftRight:1,ControlLeft:-1,ControlRight:-1});
export const SHIFT_PEDALS=Object.freeze({'shift-up':1,'shift-down':-1});

// Pointer and keyboard edges are consumed once at the fixed physics timestep.
export function makeShiftQueue(){
 const pending=[];
 return {
   push(delta){if((delta===1||delta===-1)&&pending.length<2)pending.push(delta);},
   take(locked=false){return locked?0:pending.shift()??0;},
   clear(){pending.length=0;},
 };
}

export function manualGearTarget(profile,gear,delta,wheelRpm){
 if(gear<1||(delta!==1&&delta!==-1))return gear;
 const next=gear+delta;
 if(next<1||next>profile.gears.length)return gear;
 // Auto clutch; engine damage is not modeled.
 if(delta===-1&&wheelRpm*profile.gears[next-1]*profile.finalDrive>profile.redline*1.015)return gear;
 return next;
}

export function manualDriveLimit(redline,shaftRpm){
 // Only taper torque; do not brake the car on a downhill.
 return Math.max(0,Math.min(1,(redline*1.012-shaftRpm)/(redline*.024)));
}
