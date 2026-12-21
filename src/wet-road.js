import {roadForSeason,sampleSummerRoad} from './season.js';

// Game handling preset for regular rainfall, with no puddle/aquaplaning model.
// Re-use the exact same road geometry, surface IDs and dry grass verge.
export const SUMMER_WET_ASPHALT_GRIP=.68;

export function sampleSummerWetRoad(s){
 const local=sampleSummerRoad(s);
 local.grip=SUMMER_WET_ASPHALT_GRIP;
 return local;
}
export function roadForWetMode(season,rain=false){
 return season==='summer' && rain===true ? sampleSummerWetRoad : roadForSeason(season);
}
