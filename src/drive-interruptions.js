// Inputs are latched until keyup or an interruption. OS autorepeats are not
// new physical presses, and cannot rearm a control cleared by pause/restart.
export function pressDrivingKey(held,{code,repeat}) {
  if(repeat||held.has(code))return false;
  held.add(code);
  return true;
}

export function bindDriveInterruptions(win,doc,suspend) {
  // A window can lose focus without ever becoming hidden, e.g. side-by-side
  // windows. pagehide also covers navigation into the back/forward cache.
  win.addEventListener('blur',suspend);
  win.addEventListener('pagehide',suspend);
  doc.addEventListener('visibilitychange',()=>{if(doc.hidden)suspend();});
}
