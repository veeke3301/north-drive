import {DataTexture,DoubleSide,LinearFilter,LinearMipmapLinearFilter,MeshStandardMaterial,RGBAFormat,SRGBColorSpace,UnsignedByteType} from 'three';
import {seeded} from './road.js';

export const BIRCH_ATLAS_WIDTH=256,BIRCH_ATLAS_HEIGHT=128;
export const BIRCH_BARK_UV=Object.freeze([.5,.75]);
const TILE=64;
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));

export function birchFanUV(tile,u,v){
 return [(tile*TILE+.5+u*(TILE-1))/BIRCH_ATLAS_WIDTH,(.5+v*(TILE-1))/BIRCH_ATLAS_HEIGHT];
}

export function paintBirchAtlas(){
 const out=new Uint8Array(BIRCH_ATLAS_WIDTH*BIRCH_ATLAS_HEIGHT*4);
 // The bark shares the same draw with the cutout leaves, using opaque white
 // well outside the leaf row so mip bleed doesn't cut holes in the trunk.
 out.fill(255,BIRCH_ATLAS_WIDTH*TILE*4);
 const ribs=[[16,23],[44,23],[13,38],[39,37],[28,50],[47,43],[28,36]];
 for(let tile=0;tile<4;tile++){
   const random=seeded(27501+tile*515);
   const jitter=()=>random()+random()+random()-1.5;
   for(let j=0;j<171;j++){
     const [wx,wy]=ribs[j%ribs.length];
     const x=wx+jitter()*12+(tile%2?2:-2),y=wy+jitter()*13;
     const a=(x-31)*.045+(random()-.5)*1.75,cs=Math.cos(a),sn=Math.sin(a);
     const len=2.5+random()*3.12,wide=1.39+random()*2.30;
     const tint=Math.round(215+random()*39),r=Math.ceil(len+wide*.75);
     for(let iy=Math.max(2,Math.floor(y-r));iy<=Math.min(TILE-3,Math.ceil(y+r));iy++){
       for(let ix=Math.max(2,Math.floor(x-r));ix<=Math.min(TILE-3,Math.ceil(x+r));ix++){
         const dx=ix+.5-x,dy=iy+.5-y;
         const xx=(cs*dx-sn*dy)/wide,yy=(sn*dx+cs*dy)/len;
         // A pointed tip and a softly jagged margin, rather than disks.
         const contour=1-.32*Math.abs(yy)+.073*Math.cos(21*yy+tile);
         const d=xx*xx+yy*yy,alpha=Math.round(clamp((contour-d)*3.8,0,1)*255);
         if(!alpha)continue;
         const o=(iy*BIRCH_ATLAS_WIDTH+tile*TILE+ix)*4;
         if(alpha>=out[o+3]){
           const vein=.10*Math.max(0,1-Math.abs(xx)*4);
           const leaf=clamp(Math.round(tint*(.94+.10*(xx+.8)*.5+vein)),0,255);
           out[o]=leaf;out[o+1]=Math.min(255,leaf+4);out[o+2]=Math.max(0,leaf-8);out[o+3]=alpha;
         }
       }
     }
   }
 }
 return out;
}

let summerBirch;
export function getSummerBirchMaterial(){
 if(summerBirch)return summerBirch;
 const map=new DataTexture(paintBirchAtlas(),BIRCH_ATLAS_WIDTH,BIRCH_ATLAS_HEIGHT,RGBAFormat,UnsignedByteType);
 map.colorSpace=SRGBColorSpace;map.generateMipmaps=true;
 map.minFilter=LinearMipmapLinearFilter;map.magFilter=LinearFilter;map.needsUpdate=true;
 summerBirch=new MeshStandardMaterial({
   name:'summer:birch-cutout',color:0xffffff,map,alphaTest:.30,transparent:false,
   vertexColors:true,roughness:.94,side:DoubleSide,
 });
 return summerBirch;
}
