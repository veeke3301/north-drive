const enterLabel = 'Во весь экран';
const exitLabel = 'Выйти из полного экрана';
const unavailable = 'Браузер не поддерживает полный экран для игры. На iPhone откройте в Safari: «Поделиться» → «На экран Домой».';

export function initFullscreen(doc=document, win=window) {
  const root=doc.documentElement;
  const buttons=Array.from(doc.querySelectorAll('[data-fullscreen-toggle]'));
  const status=doc.getElementById('fullscreen-status');
  const current=()=>doc.fullscreenElement||doc.webkitFullscreenElement||null;
  const show=message=>{
    if(!status)return;
    status.textContent=message;
    status.hidden=!message;
  };
  const sync=()=>{
    const active=Boolean(current());
    for(const button of buttons){
      const label=active?exitLabel:enterLabel;
      button.setAttribute('aria-pressed',String(active));
      button.setAttribute('aria-label',label);
      button.title=label;
      const text=button.querySelector('[data-fullscreen-label]');
      if(text)text.textContent=label;
    }
  };
  const changed=()=>{
    sync();
    show('');
    if(typeof win.requestAnimationFrame==='function')win.requestAnimationFrame(()=>win.dispatchEvent(new Event('resize')));
  };
  let busy=false;
  async function toggle(){
    if(busy)return;
    const active=current();
    const vendorRequest=root.webkitRequestFullscreen||root.webkitRequestFullScreen;
    const vendorExit=doc.webkitExitFullscreen||doc.webkitCancelFullScreen;
    const method=active
      ? (doc.fullscreenElement&&doc.exitFullscreen)||vendorExit||doc.exitFullscreen
      : (doc.fullscreenEnabled!==false&&root.requestFullscreen)||(doc.webkitFullscreenEnabled!==false&&vendorRequest);
    if(typeof method!=='function'){
      const installed=win.matchMedia?.('(display-mode: standalone)').matches||win.navigator?.standalone===true;
      show(active?'Выйдите из полного экрана через меню браузера.':installed?'Игра уже открыта как отдельное приложение.':unavailable);
      return;
    }
    busy=true;
    show('');
    try{await method.call(active?doc:root);}
    catch{show(active?'Браузер не смог выйти из полного экрана.':'Браузер не разрешил полный экран. Попробуйте открыть игру в отдельной вкладке.');}
    finally{busy=false;sync();}
  }
  for(const name of ['fullscreenchange','webkitfullscreenchange'])doc.addEventListener(name,changed);
  for(const button of buttons)button.addEventListener('click',toggle);
  sync();
  return {toggle};
}
