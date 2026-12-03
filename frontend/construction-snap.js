// Suggest exact edge/corner alignment without changing rotation or bypassing validation.
const extent=d=>{const c=Math.abs(Math.cos(d.angle)),s=Math.abs(Math.sin(d.angle));return {x:(d.w*c+d.d*s)/2,z:(d.w*s+d.d*c)/2}};
export function snapCandidates(d,neighbors,radius=.65){
 const a=extent(d),out=[],seen=new Set();
 for(const n of neighbors){
  const b=extent(n);
  if(Math.abs(n.x-d.x)>a.x+b.x+radius||Math.abs(n.z-d.z)>a.z+b.z+radius)continue;
  const x=[n.x-b.x-a.x,n.x+b.x+a.x],z=[n.z-b.z-a.z,n.z+b.z+a.z];
  const alignX=[n.x,n.x-b.x+a.x,n.x+b.x-a.x,d.x],alignZ=[n.z,n.z-b.z+a.z,n.z+b.z-a.z,d.z];
  const add=(x,z)=>{
   const dist=Math.hypot(x-d.x,z-d.z);if(dist>radius||dist<1e-6||Math.abs(x-n.x)>a.x+b.x+1e-6||Math.abs(z-n.z)>a.z+b.z+1e-6)return;
   const key=x.toFixed(5)+','+z.toFixed(5);if(seen.has(key))return;seen.add(key);
   out.push({x,z,dist,aligned:Math.abs(x-d.x)>1e-6&&Math.abs(z-d.z)>1e-6});
  };
  for(const xx of x)for(const zz of alignZ)add(xx,zz);
  for(const zz of z)for(const xx of alignX)add(xx,zz);
 }
 // Prefer full alignment over tiny edge-only corrections when both are close.
 return out.sort((a,b)=>(a.dist-(a.aligned?.24:0))-(b.dist-(b.aligned?.24:0))).slice(0,8);
}
export function chooseSnap(d,neighbors,isValid,radius=.65){
 for(const {x,z} of snapCandidates(d,neighbors,radius)){
  const candidate={...d,x,z};if(isValid(candidate))return candidate;
 }
 return null;
}

// Structural pieces attach at their ends, keeping parallel wall faces aligned.
// An end-to-end candidate takes precedence over overlapping side faces.
export function chooseWallSnap(d,neighbors,isValid,radius=1.2){
 const a=extent(d),candidates=[];
 for(const n of neighbors){
  const b=extent(n),parallel=Math.abs(Math.sin(d.angle-n.angle))<.01;
  const longX=a.x>=a.z;
  if(parallel){
   for(const sign of [-1,1]){
    const x=longX?n.x+sign*(a.x+b.x):n.x;
    const z=longX?n.z:n.z+sign*(a.z+b.z);
    const dist=Math.hypot(x-d.x,z-d.z);
    if(dist<=radius)candidates.push({x,z,dist});
   }
  }else{
   // Perpendicular pieces meet at an outside corner without overlapping.
   for(const sx of [-1,1])for(const sz of [-1,1]){
    const x=n.x+sx*(a.x+b.x),z=n.z+sz*(a.z+b.z),dist=Math.hypot(x-d.x,z-d.z);
    if(dist<=radius)candidates.push({x,z,dist});
   }
  }
 }
 candidates.sort((a,b)=>a.dist-b.dist);
 for(const {x,z} of candidates){const candidate={...d,x,z};if(isValid(candidate))return candidate}
 return null;
}

// The grid is logical: a whole run is still rendered as one object.
export const BUILD_UNIT=.25;
const EPS=1e-6;
export function modularWidth(width){return Math.max(BUILD_UNIT,Math.min(12,Math.round(width/BUILD_UNIT)*BUILD_UNIT))}
export const FENCE_UNIT=1;
export const fenceTypes=new Set(['fence','fencewood','fencewhite','fencemetal','fenceranch']);
export const modularTypes=new Set(['wall','shortwall','brickwall','lowwall','glasswall','partition']);
export const openingTypes=new Set(['door','doorwood','doorwhite','doordark','doorglass','doordouble','doorfrench','doorbarn','sliding','window','widewindow','gatewood','gatemetal','doorsaloon','gatedouble','gatehousemetal','gatehousewood']);
export const linearTypes=new Set([...modularTypes,...fenceTypes,...openingTypes,'column']);
export const roofTypes=new Set(['cover','gable','shedroof','roofmetal','glassroof','roofpergola']);
const axis=a=>({x:Math.cos(a),z:-Math.sin(a)});
const dot=(a,b)=>a.x*b.x+a.z*b.z;
const add=(p,u,t)=>({x:p.x+u.x*t,z:p.z+u.z*t});
const quarter=a=>Math.round(a/(Math.PI/2))*Math.PI/2;
const angleDistance=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
function facing(a,reference){return angleDistance(a,reference)<=angleDistance(a+Math.PI,reference)?a:a+Math.PI}
export function modularPosition(d){
 const u=axis(d.angle),v=axis(d.angle-Math.PI/2);
 const along=Math.round((dot(d,u)-d.w/2)/BUILD_UNIT)*BUILD_UNIT+d.w/2;
 const across=Math.round(dot(d,v)/BUILD_UNIT)*BUILD_UNIT;
 return {...d,x:u.x*along+v.x*across,z:u.z*along+v.z*across};
}

// Evaluate all three outgoing directions at each endpoint. The turn is an
// output of the candidate, not a prerequisite for connecting it.
export function chooseStructuralSnap(d,neighbors,isValid,{radius=1.2,autoRotate=true,autoFit=false}={}){
 const candidates=[],seen=new Set();
 const push=(p,angle,w=d.w,fit=false)=>{
  const candidate={...d,...p,w,angle};
  const dist=Math.hypot(p.x-d.x,p.z-d.z);
  if(dist>radius)return;
  const key=[p.x,p.z,w,Math.sin(angle),Math.cos(angle)].map(v=>v.toFixed(5)).join(',');
  if(seen.has(key))return;seen.add(key);
  candidates.push({candidate,score:dist+(angleDistance(angle,d.angle)>.01?.035:0)-(fit?.20:0),fit});
 };
 for(const n of neighbors){
  const a=quarter(n.angle),u=axis(a),v=axis(a-Math.PI/2);
  if(Math.hypot(n.x-d.x,n.z-d.z)>radius+n.w/2+Math.max(d.w,autoFit?12:0)/2+d.d)continue;
  const parallel=autoRotate?facing(a,d.angle):d.angle,perpendicular=autoRotate?facing(a+Math.PI/2,d.angle):d.angle;
  for(const sign of [-1,1]){
   const end=add(n,u,sign*n.w/2);
   if(Math.abs(Math.sin(parallel-a))<.01)push(add(end,u,sign*d.w/2),parallel);
   if(Math.abs(Math.cos(perpendicular-a))<.01){
    // Align the outside faces at a corner; the two pieces share an edge
    // instead of overlapping or only touching at a mathematical point.
    for(const side of [-1,1]){
     const corner=add(end,u,-sign*d.d/2);
     push(add(corner,v,side*(n.d+d.w)/2),perpendicular);
    }
   }
   if(autoFit&&Math.abs(Math.sin(parallel-a))<.01){
    for(const other of neighbors){
     if(other===n||Math.abs(Math.sin(other.angle-a))>.01)continue;
     const delta={x:other.x-end.x,z:other.z-end.z};
     if(Math.abs(dot(delta,v))>.025)continue;
     const gap=sign*dot(delta,u)-other.w/2;
     if(gap<BUILD_UNIT-EPS||gap>12+EPS)continue;
     // Wall runs may fit shorter gaps or extend by a block. A doorway or
     // window can only adjust slightly to fill its intended opening.
     if(autoFit==='opening'?Math.abs(gap-d.w)>.15+EPS:gap>d.w+BUILD_UNIT+EPS)continue;
     const center=add(end,u,sign*gap/2);
     if(Math.abs(dot({x:d.x-center.x,z:d.z-center.z},u))>gap/2+BUILD_UNIT)continue;
     push(center,parallel,gap,true); // exact legacy gaps are retained
    }
   }
  }
 }
 candidates.sort((a,b)=>a.score-b.score||Number(b.fit)-Number(a.fit));
 for(const {candidate} of candidates)if(isValid(candidate))return candidate;
 return null;
}

// Remove a logical wall cell (25 cm) or legacy fence module (1 m) from its endpoint;
// don't move the remaining walls, even if they predate the modular grid.
export function splitStructuralBlock(rec,point){
 const unit=fenceTypes.has(rec.type)?FENCE_UNIT:BUILD_UNIT;
 if(!(modularTypes.has(rec.type)||fenceTypes.has(rec.type))||rec.w<unit+.15)return null;
 const u=axis(rec.angle),start=add(rec,u,-rec.w/2);
 const local=Math.max(0,Math.min(rec.w-EPS,dot({x:point.x-start.x,z:point.z-start.z},u)));
 let lo=Math.floor(local/unit)*unit,hi=Math.min(rec.w,lo+unit);
 if(lo<.15){lo=0;hi=unit}
 if(rec.w-hi<.15){hi=rec.w;lo=hi-unit}
 if(lo>EPS&&lo<.15)return null;
 const result=[];
 for(const [a,b] of [[0,lo],[hi,rec.w]])if(b-a>=.15)result.push({...rec,...add(start,u,(a+b)/2),w:b-a});
 return result.length?result:null;
}

// Exact architectural footprint tests. A shared edge is contact, not overlap.
// Unlike the walking clearance, this ignores the swing of an animated door.
export function structuralOverlap(a,b,tolerance=.015){
 const p=extent(a),q=extent(b);
 return Math.abs(a.x-b.x)<p.x+q.x-tolerance&&Math.abs(a.z-b.z)<p.z+q.z-tolerance&&a.y<b.y+b.h-tolerance&&a.y+a.h>b.y+tolerance;
}
export function roofEdgeContact(a,b,tolerance=.025){
 if(Math.abs(a.y-b.y)>.05)return false;
 const p=extent(a),q=extent(b),dx=Math.abs(a.x-b.x),dz=Math.abs(a.z-b.z);
 const overlapX=Math.min(a.x+p.x,b.x+q.x)-Math.max(a.x-p.x,b.x-q.x);
 const overlapZ=Math.min(a.z+p.z,b.z+q.z)-Math.max(a.z-p.z,b.z-q.z);
 return Math.abs(dx-p.x-q.x)<=tolerance&&overlapZ>=Math.min(.20,p.z*.8,q.z*.8)-EPS||
        Math.abs(dz-p.z-q.z)<=tolerance&&overlapX>=Math.min(.20,p.x*.8,q.x*.8)-EPS;
}
function rayBoxTime(origin,dir,n,reach){
 const e=extent(n);let lo=.12,hi=reach;
 for(const [k,min,max] of [['x',n.x-e.x,n.x+e.x],['y',n.y,n.y+n.h],['z',n.z-e.z,n.z+e.z]]){
  if(Math.abs(dir[k])<EPS){if(origin[k]<min||origin[k]>max)return null;continue}
  const a=(min-origin[k])/dir[k],b=(max-origin[k])/dir[k];lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));if(lo>hi)return null;
 }return lo;
}
// Aim at the common underside plane (including empty areas), or at the side
// of a roof. Each candidate is flush with a real existing edge at that height.
export function roofEdgeCandidates(d,neighbors,origin,dir,reach,{autoRotate=true}={}){
 const out=[],seen=new Set();
 for(const n of neighbors){
  const b=extent(n),intersection=Math.abs(dir.y)>EPS?(n.y-origin.y)/dir.y:Infinity;
  const boxTime=rayBoxTime(origin,dir,n,reach);
  const t=intersection>=.12&&intersection<=reach?intersection:boxTime;
  if(t===null||!Number.isFinite(t))continue;
  const aim={x:origin.x+t*dir.x,z:origin.z+t*dir.z};
  const angles=autoRotate?[n.angle,d.angle]:[d.angle];
  for(const angle of angles){
   const a=extent({...d,angle}),radius=Math.max(1.2,Math.min(3.5,Math.max(a.x,a.z)+.8));
   if(Math.abs(aim.x-n.x)>b.x+2*a.x+radius||Math.abs(aim.z-n.z)>b.z+2*a.z+radius)continue;
   for(const [k,j] of [['x','z'],['z','x']]){
    // Preserve full alignment when dimensions match; when sizes differ,
    // align centers or either endpoint of the shared edge.
    const offsets=[n[j],n[j]-b[j]+a[j],n[j]+b[j]-a[j]];
    for(const sign of [-1,1])for(const along of offsets){
     const c={...d,angle,y:n.y,[k]:n[k]+sign*(b[k]+a[k]),[j]:along};
     if(!roofEdgeContact(c,n))continue;
     const dx=Math.abs(aim.x-c.x),dz=Math.abs(aim.z-c.z);
     const edgeDistance=Math.hypot(Math.max(0,dx-a.x),Math.max(0,dz-a.z));
     if(edgeDistance>radius)continue;
     const score=edgeDistance*2+Math.hypot(dx,dz)*.60+t*.025+(angleDistance(angle,n.angle)>.01?.12:0);
     const key=[c.x,c.y,c.z,c.angle].map(x=>x.toFixed(5)).join(',');
     if(seen.has(key))continue;seen.add(key);out.push({candidate:c,score});
    }
   }
  }
 }
 return out.sort((a,b)=>a.score-b.score);
}
export function chooseRoofEdgeSnap(d,neighbors,origin,dir,reach,isValid,options){
 for(const {candidate} of roofEdgeCandidates(d,neighbors,origin,dir,reach,options))if(isValid(candidate))return candidate;
 return null;
}
