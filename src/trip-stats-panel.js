import './trip-stats.css';

const dist=new Intl.NumberFormat('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2});
const speed=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:0});
export function bindTripStatsPanel({dialog,trigger,closeButton,rows,status,menu,vehicles,stats,canOpen}){
 const doc=dialog.ownerDocument,native=typeof dialog.showModal==='function';
 function close(restoreFocus=true){
   if(!dialog.open)return;
   if(native)dialog.close();
   else{
     dialog.removeAttribute('open');dialog.removeAttribute('aria-modal');
     menu.inert=false;menu.removeAttribute('aria-hidden');
   }
   if(restoreFocus)trigger.focus({preventScroll:true});
 }
 function show(){
   if(dialog.open||!canOpen())return;
   const {cars,persistent}=stats.snapshot();
   const list=vehicles.map(({id,name})=>{
     const row=doc.createElement('tr');row.dataset.vehicle=id;
     const title=doc.createElement('th');title.scope='row';title.textContent=name;
     const meters=doc.createElement('td');meters.dataset.stat='distance';meters.textContent=dist.format(cars[id].meters/1000);
     const record=doc.createElement('td');record.dataset.stat='top-speed';record.textContent=speed.format(cars[id].topKph);
     row.append(title,meters,record);return row;
   });
   rows.replaceChildren(...list);
   status.textContent=persistent?'Пробег и лучшая скорость хранятся только в этом браузере.':
     'Сохранение недоступно. Видны данные, доступные в этой вкладке.';
   if(native)dialog.showModal();
   else{
     dialog.setAttribute('open','');dialog.setAttribute('aria-modal','true');
     menu.inert=true;menu.setAttribute('aria-hidden','true');
   }
   rows.closest('.settings-scroll').scrollTop=0;closeButton.focus({preventScroll:true});
 }
 trigger.addEventListener('click',show);
 closeButton.addEventListener('click',()=>close());
 dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
 if(!native)dialog.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();close();}});
 return {close};
}
