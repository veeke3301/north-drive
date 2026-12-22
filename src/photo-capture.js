const slug=value=>String(value??'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'scene';
export function photoFilename(vehicle,camera,now=new Date()){
 const stamp=now.toISOString().replaceAll(':','-').replace('.','-');
 return 'north-drive-'+slug(vehicle)+'-'+slug(camera)+'-'+stamp+'.png';
}

export function captureScenePng(canvas,redraw){
 return new Promise((resolve,reject)=>{
   if(!canvas?.width||!canvas.height||typeof canvas.toBlob!=='function'||!redraw()){
     reject(new Error('Scene capture unavailable'));return;
   }
   // The WebGL drawing buffer isn't preserved after compositing. Request a
   // copy synchronously in the same task as the exact scene re-render.
   canvas.toBlob(blob=>{
     if(blob?.type==='image/png'&&blob.size>0)resolve(blob);
     else reject(new Error('PNG encoding failed'));
   },'image/png');
 });
}

export function bindPhotoCapture({canvas,button,status,preview,canCapture,redraw,filename}){
 let job=0,objectUrl=null;
 function hidePreview(){
   preview.hidden=true;
   preview.removeAttribute('href');
 }
 function releaseImage(){
   if(objectUrl)URL.revokeObjectURL(objectUrl);
   objectUrl=null;
 }
 function reset(){
   job++;button.disabled=false;status.textContent='';hidePreview();
 }
 async function take(){
   if(button.disabled||!canCapture())return;
   const id=++job,name=filename();
   button.disabled=true;hidePreview();
   status.textContent='Готовим кадр…';
   try{
     const png=await captureScenePng(canvas,redraw);
     if(job!==id||!canCapture())return;
     const next=URL.createObjectURL(png);
     releaseImage();objectUrl=next;
     preview.href=objectUrl;preview.hidden=false;
     status.textContent='PNG готов. Не скачался? Откройте кадр и сохраните его.';
     // Keep a separate, user-tappable preview available when the browser
     // blocks downloads started after the asynchronous canvas encode.
     const download=button.ownerDocument.createElement('a');
     download.download=name;download.href=objectUrl;
     // A browser that ignores download must never navigate away mid-trip.
     download.target='_blank';download.rel='noopener';
     download.hidden=true;button.ownerDocument.body.append(download);
     try{download.click();}finally{download.remove();}
   }catch{
     if(job===id&&canCapture()&&preview.hidden)status.textContent='Не удалось сохранить кадр. Попробуйте ещё раз или сделайте обычный скриншот.';
   }finally{
     if(job===id)button.disabled=false;
   }
 }
 button.addEventListener('click',take);
 // Keep one URL alive through pause/resume so an in-flight download can
 // finish. A later successful shot replaces it; unloading frees it.
 button.ownerDocument.defaultView?.addEventListener('pagehide',()=>{reset();releaseImage();});
 return {reset};
}
