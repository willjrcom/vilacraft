// Shared deterministic home/rest coordinates. All dimensions are metres.
const hash = value => [...String(value)].reduce((h,c)=>(Math.imul(h,31)+c.charCodeAt(0))>>>0,0);
const point = (bed,x,z) => ({
 x:bed.x+x*Math.cos(bed.yaw)+z*Math.sin(bed.yaw),
 z:bed.z-x*Math.sin(bed.yaw)+z*Math.cos(bed.yaw)
});
export function bedRest(bed){
 const scale=Math.min(1,(bed.depth-.20)/1.7,bed.width/.8);
 // Feet at the foot of the bed; head towards the pillow, curled on the side.
 return {...point(bed,0,bed.depth/2-.13),y:bed.y+bed.mattress+.12*scale,surfaceY:bed.y+bed.mattress,yaw:bed.yaw+Math.PI,scale,bedId:bed.id};
}
export function bedWakeCandidates(bed){
 const result=[];
 for(const dz of [0,.45,-.45,bed.depth/2])for(const side of [-1,1])
  result.push({...point(bed,side*(bed.width/2+.38),dz),limit:bed.y+.24,yaw:bed.yaw});
 result.push({...point(bed,0,bed.depth/2+.38),limit:bed.y+.24,yaw:bed.yaw});
 return result;
}
export function inside(plot,x,z,margin=.25){return x>=plot.l+margin&&x<=plot.r-margin&&z>=plot.t+margin&&z<=plot.b-margin}
export function* lotCandidates(plot){
 const mid=(plot.l+plot.r)/2,front=plot.front==='b'?plot.b-1.8:plot.t+1.8;
 yield {x:mid,z:front,yaw:plot.front==='b'?0:Math.PI};
 for(let z=plot.t+1.5;z<=plot.b-1.5;z+=2)
  for(let x=plot.l+1.5;x<=plot.r-1.5;x+=2)yield {x,z,yaw:plot.front==='b'?0:Math.PI};
}
export function* publicCandidates(id,sidewalks,plot){
 const candidates=[];
 for(const s of sidewalks){
  if(s.r-s.l>=3&&s.b-s.t>=1){
   for(let x=s.l+1.4;x<s.r-1.4;x+=2.5)candidates.push({x,z:(s.t+s.b)/2,yaw:Math.PI/2});
  }else if(s.b-s.t>=3&&s.r-s.l>=1){
   for(let z=s.t+1.4;z<s.b-1.4;z+=2.5)candidates.push({x:(s.l+s.r)/2,z,yaw:0});
  }
 }
 if(plot){
  const x=(plot.l+plot.r)/2,z=plot.front==='b'?plot.b+1:plot.t-1;
  candidates.sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z));
  yield* candidates;return;
 }
 const start=hash(id)%Math.max(1,candidates.length);
 for(let i=0;i<candidates.length;i++)yield candidates[(start+i)%candidates.length];
}
export function groundRest(p,y){
 return {x:p.x-Math.sin(p.yaw)*.75,z:p.z-Math.cos(p.yaw)*.75,y:y+.13,surfaceY:y,yaw:p.yaw,scale:1};
}
// Clear/support callbacks use the game's actual physics. A bed need not be on
// the ground floor. Never spawn inside furniture, water or a low ceiling.
export function chooseHomeRest({plot,beds=[],safe,publicPoints=[]}){
 let spawn=null,sleep=null;
 if(plot){
  for(const bed of beds){
   const resting=bedRest(bed);
   if(!sleep)sleep=resting;
   for(const wake of bedWakeCandidates(bed)){
    if(!inside(plot,wake.x,wake.z))continue;
    const y=safe(wake.x,wake.z,wake.limit);
    if(y!==null)return {sleep:resting,spawn:{x:wake.x,z:wake.z,y,yaw:wake.yaw}};
   }
  }
  for(const p of lotCandidates(plot)){
   const y=safe(p.x,p.z,.23);if(y===null)continue;
   if(!spawn)spawn={...p,y};
   if(!sleep){
    const dx=Math.sin(p.yaw)*.85,dz=Math.cos(p.yaw)*.85;
    if([-1,1].every(s=>inside(plot,p.x+s*dx,p.z+s*dz)&&Math.abs((safe(p.x+s*dx,p.z+s*dz,y+.06)??Infinity)-y)<.07))sleep=groundRest(p,y);
   }
   if(spawn&&sleep)return {sleep,spawn};
  }
 }
 if(!spawn||!sleep)for(const p of publicPoints){
  const y=safe(p.x,p.z,.23);if(y===null)continue;
  const dx=Math.sin(p.yaw)*.85,dz=Math.cos(p.yaw)*.85;
  if(!spawn)spawn={...p,y};
  if(!sleep&&[-1,1].every(s=>Math.abs((safe(p.x+s*dx,p.z+s*dz,y+.06)??Infinity)-y)<.07))sleep=groundRest(p,y);
  if(spawn&&sleep)break;
 }
 return {spawn,sleep};
}

// The server publishes the remaining lifetime rather than an absolute time,
// so a different clock on the browser cannot change the initial grace period.
export const RECONNECT_GRACE_MS=5*60*1000;
export function positionLease(pose,now,remainingMs=pose?.remainingMs){
 if(!pose||![pose.x,pose.y,pose.z,pose.yaw,now,remainingMs].every(Number.isFinite)||remainingMs<=0)return null;
 return {x:pose.x,y:pose.y,z:pose.z,yaw:pose.yaw,until:now+Math.min(remainingMs,RECONNECT_GRACE_MS)};
}
export function recentPosition(lease,now){return lease&&lease.until>now?lease:null}
export function mergePositionLease(current,incoming,now){
 const next=positionLease(incoming,now);
 return next&&(!current||next.until>current.until)?next:recentPosition(current,now);
}
// Keep the exact horizontal coordinates whenever still safe, including
// streets, stairs, upper floors and swimming. Search locally only if blocked.
export function chooseResumeSpawn(pose,safe){
 if(!pose)return null;
 const exact=safe(pose.x,pose.z,pose.y);
 if(exact!==null&&Number.isFinite(exact))return {x:pose.x,z:pose.z,y:exact,yaw:pose.yaw};
 for(let radius=.35;radius<=1.41;radius+=.35)for(let i=0;i<8;i++){
  const a=i*Math.PI/4,x=pose.x+Math.cos(a)*radius,z=pose.z+Math.sin(a)*radius,y=safe(x,z,pose.y);
  if(y!==null&&Number.isFinite(y)&&Math.abs(y-pose.y)<.45)return {x,z,y,yaw:pose.yaw};
 }
 return null;
}
export function ownOverview(plots,states,playerId,bounds){
 const owned=playerId&&plots.find(p=>states.get(p.id)?.owner===playerId);
 const area=owned||bounds;
 return {id:owned?.id??null,x:(area.l+area.r)/2,z:(area.t+area.b)/2,width:area.r-area.l,depth:area.b-area.t};
}
