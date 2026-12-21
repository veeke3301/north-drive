/**
 * Nominal road-going trim dimensions, in metres. Body width excludes mirrors.
 * frontOverhang, mirror width or track marked assumed are modeled estimates
 * unless the selected primary reference supplies them.
 */
const spec=(id,length,width,height,wheelbase,frontTrack,rearTrack,frontOverhang,mirrorWidth,tyres,source,exact={})=>{
 return Object.freeze({id,length,width,height,wheelbase,frontTrack,rearTrack,frontOverhang,
   rearOverhang:length-wheelbase-frontOverhang,mirrorWidth,tyres:Object.freeze(tyres.map(Object.freeze)),
   source,exact:Object.freeze(exact),frontZ:-wheelbase/2-frontOverhang,rearZ:length-wheelbase/2-frontOverhang});
};
export const EXTERIOR_SPECS=Object.freeze({
 e34:spec('e34',4.720,1.751,1.392,2.761,1.474,1.496,.855,1.947,
   [[235,45,17],[255,40,17]],'BMW M5 Sedan · 1992 · 3.8', {track:true}),
 priora:spec('priora',4.350,1.680,1.420,2.492,1.410,1.380,.865,1.946,
   [[185,65,14],[185,65,14]],'АВТОВАЗ ВАЗ-2170 · седан', {track:true}),
 f90:spec('f90',4.965,1.903,1.473,2.982,1.626,1.595,.871,2.126,
   [[275,40,19],[285,40,19]],'BMW M5 · 08/2017 · M xDrive', {track:true,frontOverhang:true,mirrorWidth:true}),
 jzx100:spec('jzx100',4.760,1.755,1.400,2.730,1.485,1.490,.865,1.945,
   [[205,55,16],[225,50,16]],'Toyota Mark II Tourer V · GF-JZX100', {track:true}),
 w212:spec('w212',4.892,1.873,1.466,2.874,1.624,1.596,.870,2.071,
   [[255,35,19],[285,30,19]],'Mercedes-Benz E 63 AMG S 4MATIC · 2015', {track:false,mirrorWidth:true}),
});
export function exteriorSpec(id){return Object.hasOwn(EXTERIOR_SPECS,id)?EXTERIOR_SPECS[id]:EXTERIOR_SPECS.e34;}
export function tyreRadius([mm,aspect,inch]){return (inch*.0254+2*mm/1000*aspect/100)/2;}
