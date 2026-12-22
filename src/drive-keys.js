// e.code identifies the physical key and stays stable when the player
// switches between Russian and Latin keyboard layouts.
export const DEFAULT_DRIVE_KEYS=Object.freeze({
 throttle:'KeyW',brake:'KeyS',left:'KeyA',right:'KeyD',handbrake:'Space',
});
export const DRIVE_ACTION_NAMES=Object.freeze({
 throttle:'Газ',brake:'Тормоз / задний ход',left:'Поворот влево',right:'Поворот вправо',handbrake:'Ручник',
});
const fixed=Object.freeze({ArrowUp:'throttle',ArrowDown:'brake',ArrowLeft:'left',ArrowRight:'right'});
const shortcuts=new Set(['KeyC','KeyE','KeyH','KeyL','KeyM','KeyR','Escape','ShiftLeft','ShiftRight','ControlLeft','ControlRight']);
const permitted=code=>typeof code==='string'&&/^(?:Key[A-Z]|Digit[0-9]|Space)$/.test(code)&&!shortcuts.has(code);
const actions=Object.keys(DEFAULT_DRIVE_KEYS);

export function normalizeDriveKeys(raw){
 const keys={...DEFAULT_DRIVE_KEYS};
 if(raw&&typeof raw==='object'&&!Array.isArray(raw)){
   for(const action of actions)if(Object.hasOwn(raw,action)&&permitted(raw[action]))keys[action]=raw[action];
 }
 return new Set(Object.values(keys)).size===actions.length?keys:{...DEFAULT_DRIVE_KEYS};
}
export function drivingKeyMap(keys){
 const mapping=Object.assign(Object.create(null),fixed);
 for(const [action,code] of Object.entries(normalizeDriveKeys(keys)))mapping[code]=action;
 return mapping;
}
export function keyTitle(code){return code==='Space'?'Пробел':code?.replace(/^(?:Key|Digit)/,'')??'—';}

export function assignDrivingKey(keys,action,event){
 if(!Object.hasOwn(DEFAULT_DRIVE_KEYS,action))return {error:'Действие недоступно.'};
 if(event.isComposing||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey||event.getModifierState?.('AltGraph'))
   return {error:'Нажмите одну клавишу без Ctrl, Alt, Shift или ⌘.'};
 const code=event.code;
 if(shortcuts.has(code)||Object.hasOwn(fixed,code))
   return {error:'Эта клавиша уже используется игрой и не переназначается.'};
 if(!permitted(code))return {error:'Выберите буквенную клавишу, цифру или пробел.'};
 const next=normalizeDriveKeys(keys);
 const existing=actions.find(name=>name!==action&&next[name]===code);
 if(existing)return {error:'Эта клавиша уже назначена: '+DRIVE_ACTION_NAMES[existing]+'.'};
 next[action]=code;
 return {keys:next};
}
