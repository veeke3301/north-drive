export const DRY_FOG_KEYS=Object.freeze({winter:'winter-fog',summer:'summer-fog'});
export function dryFogAvailable(route){return route==='winter'||route==='summer';}
export function dryFogLightingKey(route,enabled){return enabled&&dryFogAvailable(route)?DRY_FOG_KEYS[route]:route;}

const winter=Object.freeze({
 top:0x8496a7,horizon:0xb4c2cc,glow:0xc2c5bd,cloud:0xb2c1ca,earth:0x7f919e,
 hemiSky:0xbac7d3,hemiGround:0x788a97,key:0xe9dfcb,fill:0xc0cbd8,
 fogCold:0xaebec9,fogWarm:0xbcc7cc,desktopFog:.0212,mobileFog:.0223,
 ambient:1.35,energy:1.12,fillEnergy:.34,clouds:.83,sunDisc:.13,
});
const summer=Object.freeze({
 top:0x8499a4,horizon:0xafbdbb,glow:0xc3c5b7,cloud:0xb9c7c7,earth:0x6a7664,
 hemiSky:0xc0ced2,hemiGround:0x84937c,key:0xe5e2c9,fill:0xc7d2d2,
 fogCold:0xa7bab6,fogWarm:0xb9c4bf,desktopFog:.0210,mobileFog:.0222,
 ambient:1.32,energy:1.21,fillEnergy:.35,clouds:.84,sunDisc:.14,
});

// Keep the route sun vector and use its native FogExp2 pass. Low has the
// same optical profile; no weather emitters, transparent quads, or depth pass.
export function makeDryFogClimate(base,season){
 return Object.freeze({...base,...(season==='summer'?summer:winter),dryFog:true});
}
