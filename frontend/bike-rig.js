// Bicycle-local coordinates (forward is -Z). The crank and the avatar use
// the same geometry so feet never walk while the bicycle moves.
export const BIKE_CRANK={y:.37,z:.05,radius:.125,halfWidth:.20};
export const BIKE_SEAT={y:1.00,z:.30};
export const BIKE_HANDLE={y:1.03,z:-.43,halfWidth:.27};
export const BIKE_RIDER_SCALE=.94;
export function bikePedalPhase(phase=0,travel=0){return ((phase-travel*2.8)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)}
export function bikePedalTargets(phase=0){
 return [-1,1].map((side,i)=>{const angle=phase+i*Math.PI;return {side,x:side*BIKE_CRANK.halfWidth,y:BIKE_CRANK.y+Math.cos(angle)*BIKE_CRANK.radius,z:BIKE_CRANK.z+Math.sin(angle)*BIKE_CRANK.radius,angle}});
}

// Animate actual displacement rather than keys, including blocked movement,
 // strafing and running. The forward vector of the avatar is -Z.
export function walkAnimation(dx,dz,yaw,dt){
 const speed=Math.hypot(dx,dz)/Math.max(dt,.001);
 if(speed<.09)return {moving:false,running:false,clip:'Idle'};
 const forward=-dx*Math.sin(yaw)-dz*Math.cos(yaw),side=dx*Math.cos(yaw)-dz*Math.sin(yaw),running=speed>4.35;
 const clip=forward<-Math.abs(side)*.85?'Run_Back':Math.abs(side)>Math.abs(forward)*1.15?(side>0?'Run_Right':'Run_Left'):running?'Run':'Walk';
 return {moving:true,running,clip};
}
