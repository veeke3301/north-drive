// Route geometry/roadside placements already depend only on map and tile
// index. The link carries the preset, not origin offsets, GPS or a new seed.
import {dryFogAvailable} from './dry-fog.js';
export const SHARE_ROUTES=Object.freeze({
 winter:'Северный лес','winter-dusk':'Северный лес · сумерки','winter-snow':'Северный лес · снегопад',
 summer:'Русская глубинка','summer-rain':'Русская глубинка · дождь',
});
const marker='nd-route=1';
const keys=Object.keys(SHARE_ROUTES);
const expression=new RegExp('^#'+marker+'&map=('+keys.join('|')+')&fog=([01])$');

export function parseRouteLink(hash){
 if(typeof hash!=='string'||hash.length>64)return null;
 const match=expression.exec(hash);
 if(!match||match[0]!==hash)return null;
 const route=match[1],fog=match[2]==='1';
 if(fog&&!dryFogAvailable(route))return null;
 return {route,fog};
}

export function routeLink(current,{route,fog=false}={}){
 if(typeof route!=='string'||!Object.hasOwn(SHARE_ROUTES,route)||typeof fog!=='boolean'||(fog&&!dryFogAvailable(route)))return null;
 let url;try{url=new URL(current);}catch{return null;}
 if(!['http:','https:'].includes(url.protocol)||url.username||url.password)return null;
 url.search='';
 url.pathname=url.pathname.replace(/\/index\.html$/i,'/');
 if(!url.pathname.endsWith('/'))url.pathname+='/';
 url.hash=marker+'&map='+route+'&fog='+(fog?'1':'0');
 return url.href;
}

export function routeLinkLabel(payload){
 return SHARE_ROUTES[payload.route]+(payload.fog?' · туман':'');
}
