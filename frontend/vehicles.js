import {ROADS} from './village-layout.js?v=__BUILD_ID__';
// Rentals are temporary, personal vehicles; only player transforms are shared.
export const VEHICLES=Object.freeze({
 bike:{name:'Bicicleta',width:.65,length:1.85,height:1.5,forward:7.5,reverse:2,accel:4.8,brake:9,turn:1.8,eye:1.68},
 car:{name:'Carro',width:1.65,length:3.5,height:1.58,forward:13,reverse:3.5,accel:5.5,brake:12,turn:1.1,eye:2.12}
});
export function roadPoint(x,z,margin=.10){return ROADS.some(r=>x>=r.l+margin&&x<=r.r-margin&&z>=r.t+margin&&z<=r.b-margin)}
export function vehicleFootprint(kind,x,z,yaw){
 const spec=VEHICLES[kind];if(!spec)return [];
 const points=[],c=Math.cos(yaw),s=Math.sin(yaw);
 for(const a of [-.5,0,.5])for(const b of [-.5,0,.5]){
  const u=a*spec.width,v=b*spec.length;points.push({x:x+u*c+v*s,z:z-u*s+v*c})
 }return points;
}
export function canDriveAt(kind,x,z,yaw,blocked=()=>false){const p=vehicleFootprint(kind,x,z,yaw);return p.length>0&&p.every(q=>roadPoint(q.x,q.z,kind==='bike'?-1.5:0)&&!blocked(q.x,q.z))}
export function vehicleStep(state,input,dt,blocked=()=>false){
 const spec=VEHICLES[state.kind];if(!spec)return state;
 dt=Math.max(0,Math.min(.05,dt));
 const throttle=Math.max(-1,Math.min(1,input.throttle||0)),steer=Math.max(-1,Math.min(1,input.steer||0));
 const target=input.brake?0:throttle*(throttle<0?spec.reverse:spec.forward);
 const rate=input.brake||Math.sign(target)!==Math.sign(state.speed)||Math.abs(target)<Math.abs(state.speed)?spec.brake:spec.accel;
 let speed=state.speed+Math.sign(target-state.speed)*Math.min(Math.abs(target-state.speed),rate*dt);
 if(Math.abs(speed)<.02)speed=0;
 // Steering is only possible when rolling; slow down for tighter turns.
 const yaw=state.yaw-steer*Math.sign(speed)*spec.turn*dt*Math.min(1,Math.abs(speed)/1.5)/(1+Math.abs(speed)*.035);
 const x=state.x-Math.sin(yaw)*speed*dt,z=state.z-Math.cos(yaw)*speed*dt;
 if(!canDriveAt(state.kind,x,z,yaw,blocked))return {...state,speed:0};
 return {...state,x,z,yaw,speed};
}
