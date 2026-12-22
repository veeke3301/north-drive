import {CHUNK,sampleRoad,seeded} from './road.js';
import {stopSite} from './route-stops.js';
import {winterHomesteadSite} from './winter-homestead.js';
import {winterBiome} from './vegetation.js';

const TAU=Math.PI*2;
const tint=[0xa0b2aa,0xb5c6bb,0x899f96,0xabbbb5,0xc0c9bd];
const cell=8,bands=2;
const smooth=(a,b,x)=>{
 const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);
};
const cover=({meadow,grove})=>(1-smooth(.10,.57,meadow))*(1-.53*grove);

// Winter shelters also own the existing utility sections. Reserve both
// neighbouring tiles for approaches, plus the extra leading tile where
// long runs still carry overhead wires. A pond or house keeps its own view.
export function winterForestDepthAllowed(index,pond){
 return !pond&&!winterHomesteadSite(index)&&
   ![-2,-1,0,1].some(d=>stopSite(index+d,'winter'));
}

export function useWinterForestDepth(distance,biome,allowed){
 return allowed&&distance>=43&&cover(biome)>.58;
}

// Independent seed per global cell and layer; adding these deeper clusters
// cannot move a foreground tree, landmark, or road feature. No rows parallel
// to the verge: the two broad bands overlap and jitter in depth and height.
export function planWinterForestDepth({index,mobile=false,allowed,occupied=[[],[]],road=sampleRoad,biome=winterBiome}){
 if(!allowed)return [];
 const trees=[];
 for(const [sideIndex,side] of [-1,1].entries()){
   const clearance=occupied[sideIndex].slice();
   for(let layer=0;layer<bands;layer++)for(let n=0;n<CHUNK/cell;n++){
     const id=index*(CHUNK/cell)+n;
     const r=seeded(Math.imul(id,24169)+side*2117+layer*213769);
     const s=(id+.25+.5*r())*cell;
     const density=cover(biome(s,side));
     const pocket=.82+.17*Math.sin(s*.081+side*2.7+layer*1.6)**2;
     if(r()>=density*pocket*(mobile?.94:1))continue;
     const distance=(layer?51:29)+r()*(layer?29:27);
     // No more than 40 trees across two overlapping layers, more often 20–30.
     // Existing near/far trunks keep their position; leave room for their roots.
     if(clearance.some(([a,b,q])=>(s-a)**2+(distance-b)**2<(2.1+q*.5)**2))continue;
     clearance.push([s,distance,2]);
     const height=(layer?9.8:8.5)+r()**.88*(layer?9.7:8.0);
     const width=height*(.77+.42*r()),h=road(s);
     trees.push({s,distance,side,layer,h,offset:side*(h.width*.5+distance),
       height,width,yaw:TAU*r(),lean:(r()-.5)*.11,tint:tint[Math.floor(r()*tint.length)]});
   }
 }
 return trees;
}
