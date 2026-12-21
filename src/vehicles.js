/**
 * Simulator setup values, rounded and tuned for play, not a factory spec sheet.
 * Trim names select representative drivetrains; some generations offered others.
 */
export const DEFAULT_VEHICLE_ID = 'e34';

const vehicle = ({gears,...profile}) => Object.freeze({...profile,gears:Object.freeze(gears)});

export const VEHICLES = Object.freeze([
  vehicle({
    id:'e34', name:'BMW M5 E34', variant:'3.8 · рядная шестёрка', drive:'RWD',
    mass:1730, powerHp:340, torqueNm:340, topSpeedKph:250,
    gears:[3.51,2.08,1.35,1,0.81], reverseRatio:3.23, finalDrive:3.62,
    frontDrive:0, wheelRadius:.322, frontAxle:1.35, rearAxle:1.41, cgHeight:.53,
    yawInertia:2610, steerScale:1, rollingResistance:125, aero:.8, efficiency:.87,
    idleRpm:850, redline:7400, shiftUpRpm:6550, shiftDownRpm:1980, shiftDelay:.19,
    forwardLimit:70, reverseLimit:14, engine:'i6'
  }),
  vehicle({
    id:'priora', name:'LADA Priora', variant:'1.6 16V · атмосферный', drive:'FWD',
    mass:1110, powerHp:98, torqueNm:145, topSpeedKph:185,
    gears:[3.64,1.95,1.36,.94,.78], reverseRatio:3.5, finalDrive:3.71,
    frontDrive:1, wheelRadius:.292, frontAxle:1.04, rearAxle:1.45, cgHeight:.49,
    yawInertia:1470, steerScale:1.10, rollingResistance:106, aero:.67, efficiency:.84,
    idleRpm:810, redline:6600, shiftUpRpm:5850, shiftDownRpm:1740, shiftDelay:.24,
    forwardLimit:51.4, reverseLimit:11, engine:'i4'
  }),
  vehicle({
    id:'f90', name:'BMW M5 F90', variant:'M xDrive · V8 битурбо', drive:'AWD',
    mass:1900, powerHp:600, torqueNm:750, topSpeedKph:250,
    gears:[5,3.2,2.14,1.72,1.31,1,.82,.64], reverseRatio:3.48, finalDrive:3.15,
    frontDrive:.37, wheelRadius:.340, frontAxle:1.43, rearAxle:1.55, cgHeight:.51,
    yawInertia:3160, steerScale:.88, rollingResistance:139, aero:.84, efficiency:.86,
    idleRpm:770, redline:7200, shiftUpRpm:6550, shiftDownRpm:2070, shiftDelay:.10,
    forwardLimit:69.45, reverseLimit:13.5, engine:'v8-turbo'
  }),
  vehicle({
    id:'jzx100', name:'Toyota Mark II JZX100 Tourer V', variant:'2.5 · рядная шестёрка турбо', drive:'RWD',
    mass:1490, powerHp:280, torqueNm:365, topSpeedKph:180,
    gears:[3.25,1.96,1.31,1,.75], reverseRatio:3.10, finalDrive:3.73,
    frontDrive:0, wheelRadius:.316, frontAxle:1.30, rearAxle:1.43, cgHeight:.50,
    yawInertia:2220, steerScale:1.05, rollingResistance:119, aero:.74, efficiency:.87,
    idleRpm:800, redline:7300, shiftUpRpm:6650, shiftDownRpm:2010, shiftDelay:.21,
    forwardLimit:50, reverseLimit:12, engine:'i6-turbo'
  }),
  vehicle({
    id:'w212', name:'Mercedes-Benz E63 AMG W212', variant:'S 4MATIC · V8 битурбо', drive:'AWD',
    mass:1940, powerHp:585, torqueNm:800, topSpeedKph:250,
    gears:[4.38,2.86,1.92,1.37,1,.82,.73], reverseRatio:3.42, finalDrive:2.65,
    frontDrive:.33, wheelRadius:.334, frontAxle:1.35, rearAxle:1.52, cgHeight:.52,
    yawInertia:3330, steerScale:.91, rollingResistance:144, aero:.87, efficiency:.85,
    idleRpm:780, redline:6750, shiftUpRpm:6100, shiftDownRpm:1940, shiftDelay:.133,
    forwardLimit:69.45, reverseLimit:12.5, engine:'v8-turbo'
  })
]);

export const VEHICLE_BY_ID = Object.freeze(Object.fromEntries(VEHICLES.map(v=>[v.id,v])));

export function getVehicle(id) {
  return typeof id==='string' && Object.hasOwn(VEHICLE_BY_ID,id)
    ? VEHICLE_BY_ID[id] : VEHICLE_BY_ID[DEFAULT_VEHICLE_ID];
}
