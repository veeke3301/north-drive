export const GROUPS=Object.freeze({
 steering:Object.freeze(['left','right']), pedals:Object.freeze(['handbrake','brake','throttle'])
});
export const LABELS=Object.freeze({left:'Поворот влево',right:'Поворот вправо',handbrake:'Ручник',brake:'Тормоз',throttle:'Газ'});
export const DEFAULT_LAYOUT=Object.freeze({...GROUPS,overrides:Object.freeze({})});
const keys=Object.keys(LABELS);
const groupFor=id=>GROUPS.steering.includes(id)?'steering':'pedals';
function list(raw,base){
 return Array.isArray(raw)&&raw.length===base.length&&base.every(id=>raw.includes(id))?[...raw]:[...base];
}
function value(n,lo,hi){
 return Number.isFinite(n)?Math.min(hi,Math.max(lo,Math.round(n/5)*5)):null;
}
export function normalizeLayout(raw){
 const cfg={steering:list(raw?.steering,GROUPS.steering),pedals:list(raw?.pedals,GROUPS.pedals),overrides:{}};
 for(const id of keys){
   const rec=raw?.overrides?.[id];if(!rec||typeof rec!=='object')continue;
   const size=value(rec.size,80,125),opacity=value(rec.opacity,70,100);
   if(size!==null||opacity!==null)cfg.overrides[id]={...(size!==null?{size}:{}),...(opacity!==null?{opacity}:{})};
 }
 return cfg;
}
export function placeInGroup(current,id,index){
 const cfg=normalizeLayout(current);if(!keys.includes(id))return cfg;
 const order=cfg[groupFor(id)];
 if(!Number.isInteger(index)||index<0||index>=order.length)return cfg;
 order.splice(order.indexOf(id),1);order.splice(index,0,id);return cfg;
}
export function setAppearance(current,id,key,n){
 const cfg=normalizeLayout(current);if(!keys.includes(id)||!['size','opacity'].includes(key))return cfg;
 cfg.overrides[id]={...cfg.overrides[id],[key]:n};return normalizeLayout(cfg);
}

export function bindTouchLayout({by,pedals,read,write}){
 const button=new Map(pedals.filter(b=>keys.includes(b.dataset.input)).map(b=>[b.dataset.input,b]));
 const target=by('layout-target'),slot=by('layout-slot'),size=by('layout-size'),alpha=by('layout-opacity'),status=by('layout-summary');
 const preview=by('layout-preview'),samples=new Map();
 for(const id of keys){
   const chip=document.createElement('button');chip.className='glass';chip.type='button';
   chip.textContent=({left:'‹',right:'›',handbrake:'Ручн.',brake:'Тормоз',throttle:'Газ'})[id];
   chip.setAttribute('aria-label','Настроить: '+LABELS[id]);
   chip.addEventListener('click',()=>{target.value=id;updateEditor();});
   samples.set(id,chip);
 }
 const opts=(select,items)=>{for(const [v,label] of items)select.add(new Option(label,v));};
 opts(target,keys.map(k=>[k,LABELS[k]]));target.value='throttle';
 function addScaleOptions(select,lo,hi){opts(select,[['','Общий параметр']]);for(let v=lo;v<=hi;v+=5)opts(select,[[v,v+'%']]);}
 addScaleOptions(size,80,125);addScaleOptions(alpha,70,100);
 function updateEditor(){
   const p=read(),layout=p.touchLayout,selected=target.value,order=layout[groupFor(selected)],o=layout.overrides[selected]||{};
   slot.replaceChildren();opts(slot,order.map((_,i)=>[i,`${i+1} из ${order.length}`]));slot.value=String(order.indexOf(selected));
   size.options[0].text='Общий: '+p.touchSize+'%';alpha.options[0].text='Общая: '+p.touchOpacity+'%';
   size.value=String(o.size??'');alpha.value=String(o.opacity??'');
   status.textContent='Слева направо: '+order.map(id=>LABELS[id]).join(' · ');
   const children=Array.from(preview.children);
   if(children.length!==order.length||order.some((id,i)=>samples.get(id)!==children[i]))preview.replaceChildren(...order.map(id=>samples.get(id)));
   for(const id of order){
     const chip=samples.get(id),rec=layout.overrides[id]||{};
     chip.setAttribute('aria-pressed',String(id===selected));
     chip.style.setProperty('--sample-scale',String((rec.size??p.touchSize)/100));
     chip.style.setProperty('--sample-opacity',String((rec.opacity??p.touchOpacity)/100));
   }
 }
 function apply(){
   const {touchLayout:l,touchSize}=read();
   for(const name of Object.keys(GROUPS)){
     const arr=l[name],host=button.get(arr[0]).parentElement;
     const order=[...host.children].filter(b=>arr.includes(b.dataset.input)).map(b=>b.dataset.input);
     // Keep focus, capture and layout untouched if a non-layout setting changes.
     if(order.some((id,i)=>id!==arr[i]))for(const id of arr)host.append(button.get(id));
   }
   for(const id of keys){
     const b=button.get(id),rec=l.overrides[id]||{};
     b.toggleAttribute('data-layout-size',rec.size!==undefined);
     if(rec.size!==undefined)b.style.setProperty('--individual-scale',String(rec.size/100));else b.style.removeProperty('--individual-scale');
     if(rec.opacity!==undefined)b.style.setProperty('--touch-glass-alpha',String(rec.opacity/100));else b.style.removeProperty('--touch-glass-alpha');
   }
   // The manual shift row and instruments must clear the tallest actual control.
   const hud=by('instruments');
   const max=Math.max(touchSize,...keys.map(k=>l.overrides[k]?.size??touchSize));
   hud.style.setProperty('--layout-max-scale',String(max/100));
   updateEditor();
 }
 target.addEventListener('change',updateEditor);
 slot.addEventListener('change',()=>write(placeInGroup(read().touchLayout,target.value,+slot.value)));
 for(const [select,key] of [[size,'size'],[alpha,'opacity']])select.addEventListener('change',()=>write(setAppearance(read().touchLayout,target.value,key,select.value===''?null:+select.value)));
 by('layout-reset').addEventListener('click',()=>write(DEFAULT_LAYOUT));
 return {apply};
}
