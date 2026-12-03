// Bicycle-local coordinates (forward is -Z). The crank and the avatar use
// the same geometry so feet never walk while the bicycle moves.
export const BIKE_CRANK={y:.37,z:.05,radius:.125,halfWidth:.20};
export const BIKE_SEAT={y:1.00,z:.30};
export const BIKE_HANDLE={y:1.03,z:-.43,halfWidth:.27};
export const BIKE_RIDER_SCALE=.94;
export function bikePedalPhase(phase=0,travel=0){return ((phase+travel*2.8)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)}
export function bikePedalTargets(phase=0){
 return [-1,1].map((side,i)=>{const angle=phase+i*Math.PI;return {side,x:side*BIKE_CRANK.halfWidth,y:BIKE_CRANK.y+Math.cos(angle)*BIKE_CRANK.radius,z:BIKE_CRANK.z+Math.sin(angle)*BIKE_CRANK.radius,angle}});
}
