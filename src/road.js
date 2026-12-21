const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const sm = (x) => {const t = clamp(x, 0, 1); return t * t * (3 - 2*t);};
const slope103=60*Math.sin(.5/103),slope49=20*Math.sin(.5/49);
const curve103=-120*Math.sin(.25/103)**2,curve49=-40*Math.sin(.25/49)**2;
const grade94=8.2*Math.sin(.5/94),grade33=2.2*Math.sin(.5/33);
export const CHUNK=80;
export function sampleRoad(s) {
  const u=s/103,v=s/49,r=s/94,t=s/33;
  const su=Math.sin(u),sv=Math.sin(v);
  const x = 30*su + 10*sv - .1*s, y = 4.1*Math.sin(r) + 1.1*Math.sin(t);
  // These are the same centered ±0.5 m differences as before, expanded
  // trigonometrically so a large global X never cancels out local curvature.
  const a = slope103*Math.cos(u) + slope49*Math.cos(v) - .1;
  const b = curve103*su + curve49*sv;
  const climate = (Math.sin(s/130-1.6)+0.4*Math.sin(s/47-1.5));
  const icy = sm((climate-0.59)/0.42), snow = (1-icy)*sm((-climate + 0.25)/0.85);
  return {x,y,z:-s,slope:a,heading:-Math.atan(a),curve:b/(1+a*a)**1.5,
    grade:(grade94*Math.cos(r)+grade33*Math.cos(t))/Math.hypot(1,a),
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
