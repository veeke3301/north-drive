const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));

// The existing mild yaw correction, not a brake-based stability/ABS model.
// Keep this separate from tire forces, grip limits and the low-speed model.
export function yawStabilityCorrection(c,angle,grip,absV,moving,WB,frontBudget,rearBudget,yawInertia){
 const maxYaw=grip*9.81/absV;
 const centre=clamp(1-Math.abs(c.steer)*1.62,0,1);
 const beta=Math.atan2(c.vy,absV);
 const sliding=clamp((Math.abs(beta)-.075)/.33,0,1);
 const desiredYaw=clamp(c.v*Math.tan(angle)/WB+beta*1.15*Math.max(centre,sliding)*moving,-maxYaw,maxYaw);
 const assist=(1-c.driftBlend)*Math.max(centre,sliding);
 const budget=.37*(frontBudget+rearBudget);
 return clamp((desiredYaw-c.omega)*yawInertia*4,-budget,budget)*assist;
}
