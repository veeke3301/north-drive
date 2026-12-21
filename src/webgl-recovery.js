export function restoreGraphicsState(state,settingsReturn) {
 if(state==='settings')state=settingsReturn;
 return state==='driving'||state==='paused'?'paused':state==='garage'?'garage':'menu';
}

// Call after Three.js has attached its canvas listeners. Three restores its GL
// resources first, then the app reuses its current scene and starts one loop.
export function bindWebGLRecovery(canvas,{suspend,restore}) {
 let recovering=false,target;
 canvas.addEventListener('webglcontextlost',event=>{
   event.preventDefault();
   if(recovering)return;
   recovering=true;target=suspend();
 });
 canvas.addEventListener('webglcontextrestored',()=>{
   if(!recovering)return;
   recovering=false;restore(target);target=undefined;
 });
}
