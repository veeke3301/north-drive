const unit=value=>Math.max(0,Math.min(1,value));

export const HANDLING_MODES=Object.freeze({
 comfort:Object.freeze({turn:7,centre:10,yaw:1,
   description:'Привычный отклик руля и стандартная помощь при заносе.'}),
 realism:Object.freeze({turn:9,centre:8,yaw:.55,
   description:'Руль откликается быстрее и медленнее возвращается. Помощь при заносе слабее.'}),
 drift:Object.freeze({turn:7,centre:10,yaw:1,poweredEntry:true,
   description:'Облегчает намеренный занос при повороте с ручником и газом. Обычная езда не меняется.'}),
});
export function handlingProfile(mode){
 return Object.hasOwn(HANDLING_MODES,mode)?HANDLING_MODES[mode]:HANDLING_MODES.comfort;
}

// This uses the existing short handbrake fade, not a drift state or a
// different road grip. Smooth pedal/steering/speed gates stop it kicking
// in while parking, on a lift, in reverse, or during a fast lane change.
export function poweredDriftEntry(profile,forwardSpeed,throttle,steer,handbrakeBlend){
 if(!profile.poweredEntry||forwardSpeed<=5||forwardSpeed>=24||handbrakeBlend<=.02)return 0;
 const pace=unit((forwardSpeed-5)/4)*unit((24-forwardSpeed)/7);
 const gas=unit((throttle-.22)/.43),turn=unit((Math.abs(steer)-.14)/.49);
 return handbrakeBlend*pace*gas*turn;
}
