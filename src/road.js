const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const sm = (x) => {const t = clamp(x, 0, 1); return t * t * (3 - 2*t);};
const center = s => 30*Math.sin(s/103) + 10*Math.sin(s/49) - 0.1*s;
const elevation = s => 4.1*Math.sin(s/94) + 1.1*Math.sin(s/33);
export const CHUNK=80;
export function sampleRoad(s) {
  const x = center(s), y = elevation(s);
  const a = (center(s+0.5)-center(s-0.5));
  const b = center(s+0.5) + center(s-0.5) - 2*x;
  const climate = (Math.sin(s/130-1.6)+0.4*Math.sin(s/47-1.5));
  const icy = sm((climate-0.59)/0.42), snow = (1-icy)*sm((-climate + 0.25)/0.85);
  return {x,y,z:-s,slope:a,heading:-Math.atan(a),curve:b/(1+a*a)**1.5,
    grade:(elevation(s+0.5)-elevation(s-0.5))/Math.hypot(1,a),
    width:7.6+0.68*Math.sin(s/52)+0.44*Math.cos(s/119),
    grip:0.79-0.51*icy-0.34*snow, ice:icy, snow, surface:icy>0.42?'ice':snow>0.55?'snow':'asphalt'};
}
export function worldPoint(s, offset=0, height=0, sample=sampleRoad(s)) {
  return [sample.x + Math.cos(sample.heading)*offset, sample.y+height,
    -s-Math.sin(sample.heading)*offset];
}
export function terrainElevation(s, offset) {
  const t=sm((Math.abs(offset)-5.8)/6.5);
  return t*(0.6+0.55*Math.cos(s*.11 + offset*.39)+0.85*Math.sin(s*.037+offset*.088));
}
export function seeded(seed) {
 let x=(seed|0) ^ 0x9E3779B9;
 return ()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296;};
}
