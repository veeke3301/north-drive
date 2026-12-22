export const TRIP_STATS_KEY='north-drive.trip-stats.v1';
export const STATS_FLUSH_MS=5000;
const empty=()=>({version:1,vehicles:{}});
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const positive=value=>Number.isFinite(value)&&value>0?Math.min(value,Number.MAX_SAFE_INTEGER):0;
function read(store){
 try{
   if(!store)return null;
   const raw=store.getItem(TRIP_STATS_KEY);
   if(raw===null)return empty();
   const data=JSON.parse(raw);
   // Never replace an unrecognized or unreadable record with an empty one.
   return object(data)&&data.version===1&&object(data.vehicles)?data:null;
 }catch{return null;}
}
function totals(entry={},delta={}){
 return {
   meters:positive(positive(entry?.meters)+positive(delta?.meters)),
   topKph:Math.max(positive(entry?.topKph),positive(delta?.topKph)),
 };
}

export function createTripStats(storage,vehicleIds){
 const ids=new Set(vehicleIds),pending=new Map();
 let cache=empty(),healthy=true,lastAttempt=null;
 const getStore=()=>{try{return storage();}catch{return null;}};
 function record(vehicle,meters,kph){
   if(!ids.has(vehicle))return;
   const distance=positive(meters),speed=positive(kph);
   if(!distance&&speed<=positive(cache.vehicles[vehicle]?.topKph))return;
   let change=pending.get(vehicle);
   if(!change){change={meters:0,topKph:0};pending.set(vehicle,change);}
   change.meters=positive(change.meters+distance);
   change.topKph=Math.max(change.topKph,speed);
 }
 function flush(){
   if(!pending.size)return healthy;
   const store=getStore(),latest=read(store);
   if(!latest){healthy=false;return false;}
   // Re-read before saving to merge other local changes and keep fields
   // and vehicles that aren't understood by this build.
   const vehicles={...latest.vehicles};
   for(const [id,delta] of pending){
     const old=vehicles[id];
     vehicles[id]={...(object(old)?old:{}),...totals(old,delta)};
   }
   const next={...latest,vehicles};
   try{
     store.setItem(TRIP_STATS_KEY,JSON.stringify(next));
     cache=next;pending.clear();healthy=true;return true;
   }catch{healthy=false;return false;}
 }
 function checkpoint(now){
   if(!Number.isFinite(now))return;
   if(lastAttempt===null)lastAttempt=now;
   else if(pending.size&&now-lastAttempt>=STATS_FLUSH_MS){lastAttempt=now;flush();}
 }
 function snapshot(){
   const latest=read(getStore());
   if(latest)cache=latest;
   return {
     cars:Object.fromEntries([...ids].map(id=>[id,totals(cache.vehicles[id],pending.get(id))])),
     persistent:healthy&&latest!==null,
   };
 }
 return {record,flush,checkpoint,snapshot};
}
