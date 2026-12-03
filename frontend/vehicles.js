import {ROADS,CONDO} from './village-layout.js?v=__BUILD_ID__';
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
// The vehicle may travel throughout the village, including private plots
// whose access policy allows it. Collision is provided by the live scene.
export function canDriveAt(kind,x,z,yaw,blocked=()=>false){
 const p=vehicleFootprint(kind,x,z,yaw);
 return p.length>0&&p.every(q=>q.x>=CONDO.l&&q.x<=CONDO.r&&q.z>=CONDO.t&&q.z<=CONDO.b&&!blocked(q.x,q.z));
}
// Separating axes test for the car/bike rectangle and a rotated obstacle.
export function vehicleOverlaps(kind,x,z,yaw,ox,oz,w,d,angle=0){
 const spec=VEHICLES[kind];if(!spec)return false;
 const axes=a=>[[Math.cos(a),-Math.sin(a)],[Math.sin(a),Math.cos(a)]];
 const a=axes(yaw),b=axes(angle),dx=ox-x,dz=oz-z;
 for(const [u,v] of [...a,...b]){
  const r=(Math.abs(u*a[0][0]+v*a[0][1])*spec.width+Math.abs(u*a[1][0]+v*a[1][1])*spec.length)/2;
  const q=(Math.abs(u*b[0][0]+v*b[0][1])*w+Math.abs(u*b[1][0]+v*b[1][1])*d)/2;
  if(Math.abs(dx*u+dz*v)>=r+q-.012)return false;
 }
 return true;
}
export function vehicleOverlapsRect(kind,x,z,yaw,l,r,t,b){return vehicleOverlaps(kind,x,z,yaw,(l+r)/2,(t+b)/2,r-l,b-t)}
export function vehicleStep(state,input,dt,blocked=()=>false,occupancy=canDriveAt){
 const spec=VEHICLES[state.kind];if(!spec)return state;
 dt=Math.max(0,Math.min(.05,dt));
 const throttle=Math.max(-1,Math.min(1,input.throttle||0)),steer=Math.max(-1,Math.min(1,input.steer||0));
 const target=input.brake?0:throttle*(throttle<0?spec.reverse:spec.forward);
 const rate=input.brake||Math.sign(target)!==Math.sign(state.speed)||Math.abs(target)<Math.abs(state.speed)?spec.brake:spec.accel;
 let speed=state.speed+Math.sign(target-state.speed)*Math.min(Math.abs(target-state.speed),rate*dt);
 if(Math.abs(speed)<.02)return {...state,speed:0};
 const turn=-steer*Math.sign(speed)*spec.turn*dt*Math.min(1,Math.abs(speed)/1.5)/(1+Math.abs(speed)*.035);
 const steps=Math.max(1,Math.ceil((Math.abs(speed)*dt+Math.abs(turn)*spec.length/2)/.14));
 let {x,z,yaw}=state;
 for(let i=0;i<steps;i++){
  const a=yaw+turn/steps,nx=x-Math.sin(a)*speed*dt/steps,nz=z-Math.cos(a)*speed*dt/steps;
  if(!occupancy(state.kind,nx,nz,a,blocked))return {...state,x,z,yaw,speed:0};
  x=nx;z=nz;yaw=a;
 }
 return {...state,x,z,yaw,speed};
}
