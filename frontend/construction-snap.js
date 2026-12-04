export const stairTypes=new Set(['buildstairs','stairsconcrete','stairsmetal','stairsglass','stairsl']);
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

// All structural runs use one-metre grid cells; existing records retain their dimensions.
export const BUILD_UNIT=1;
export const MIN_LEGACY_GAP=.15;
export const WALL_HEIGHT=2.65, WALL_THICKNESS=.18;
export const FLOOR_CLEARANCE=.035;
export const FLOOR_SURFACE_THICKNESS=.025;
const EPS=1e-6;
export function modularWidth(width){return Math.max(BUILD_UNIT,Math.min(12,Math.round(width/BUILD_UNIT)*BUILD_UNIT))}
export const FENCE_UNIT=1;
export const fenceTypes=new Set(['fence','fencewood','fencewhite','fencemetal','fenceranch','glassrail','metalrail']);
export const modularTypes=new Set(['wall','shortwall','brickwall','lowwall','glasswall','partition']);
export const openingTypes=new Set(['door','doorwood','doorwhite','doordark','doorglass','doordouble','doorfrench','doorbarn','sliding','window','widewindow','gatewood','gatemetal','doorsaloon','gatedouble','gatehousemetal','gatehousewood']);
export const linearTypes=new Set([...modularTypes,...fenceTypes,...openingTypes,'column']);
export const roofTypes=new Set(['cover','gable','shedroof','roofmetal','glassroof','roofpergola']);
export const floorTypes=new Set(['floor','woodfloor','tilefloor','stonefloor','grassfloor','deck','path']);
export const rectangularTypes=new Set([...roofTypes,...floorTypes,'raisedfloor']);
export const gridTypes=new Set([...linearTypes,...rectangularTypes,...stairTypes]);
export const gridOrigin=lot=>({x:(lot.l+lot.r)/2,z:(lot.t+lot.b)/2});
const axis=a=>({x:Math.cos(a),z:-Math.sin(a)});
const dot=(a,b)=>a.x*b.x+a.z*b.z;
const add=(p,u,t)=>({x:p.x+u.x*t,z:p.z+u.z*t});
const quarter=a=>Math.round(a/(Math.PI/2))*Math.PI/2;
const angleDistance=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
function facing(a,reference){return angleDistance(a,reference)<=angleDistance(a+Math.PI,reference)?a:a+Math.PI}
export function modularPosition(d,origin={x:0,z:0}){
 const u=axis(d.angle),v=axis(d.angle-Math.PI/2),local={x:d.x-origin.x,z:d.z-origin.z};
 const along=Math.round((dot(local,u)-d.w/2)/BUILD_UNIT)*BUILD_UNIT+d.w/2;
 const offset=rectangularTypes.has(d.type)||stairTypes.has(d.type)||d.type==='column'?d.d/2:0;
 const across=Math.round((dot(local,v)-offset)/BUILD_UNIT)*BUILD_UNIT+offset;
 return {...d,x:origin.x+u.x*along+v.x*across,z:origin.z+u.z*along+v.z*across};
}

// Free-standing objects reserve complete metre cells, independent of their
// visual size. Rotation swaps the reserved axes without shrinking the object.
export function furnitureGridPosition(d,origin={x:0,z:0}){
 if(['table','chair','planter'].includes(d.type)){
  const snap=(value,start)=>start+Math.round((value-start)*20)/20;
  return {...d,x:snap(d.x,origin.x),z:snap(d.z,origin.z)};
 }
 const e=extent(d),snap=(v,o,span)=>o+Math.round((v-o-span/2)/BUILD_UNIT)*BUILD_UNIT+span/2;
 const cells=v=>Math.max(1,Math.ceil((v-.000001)/BUILD_UNIT))*BUILD_UNIT;
 return {...d,x:snap(d.x,origin.x,cells(e.x*2)),z:snap(d.z,origin.z,cells(e.z*2))};
}

// A thin finish and the slab beneath it are one usable architectural level.
export const SLAB_LAYER_TOLERANCE=.085;
export function slabContains(s,x,z,margin=.006){
 if(x<s.l-margin||x>s.r+margin||z<s.t-margin||z>s.b+margin)return false;
 if(!s.points)return true;
 let inside=false;
 for(let i=0,j=s.points.length-1;i<s.points.length;j=i++){
  const a=s.points[j],b=s.points[i],dx=b[0]-a[0],dz=b[1]-a[1],u=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
  if(Math.hypot(x-a[0]-dx*u,z-a[1]-dz*u)<=margin)return true;
  if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])inside=!inside;
 }
 return inside;
}
export function slabFootprintSupport(d,surfaces){
 const b=footprintBounds(d),nx=Math.max(1,Math.ceil((b.r-b.l)/.20)),nz=Math.max(1,Math.ceil((b.b-b.t)/.20));
 const layer=surfaces.filter(s=>Math.abs(s.top-d.y)<=SLAB_LAYER_TOLERANCE&&s.r>=b.l-.006&&s.l<=b.r+.006&&s.b>=b.t-.006&&s.t<=b.b+.006);
 let top=Infinity;
 for(let i=0;i<=nx;i++)for(let j=0;j<=nz;j++){
  const x=b.l+(b.r-b.l)*i/nx,z=b.t+(b.b-b.t)*j/nz;
  const matches=layer.filter(s=>slabContains(s,x,z));
  if(!matches.length)return null;
  // Sit on the lowest exposed part of the connected level; a thin finish
  // can meet the base of a wall without leaving it floating on bare slab.
  top=Math.min(top,Math.max(...matches.map(s=>s.top)));
 }
 return top;
}

// Fixed architectural walls expose their true geometry rather than the
// inflated walking clearance radius. Their inside faces are valid anchors.
export function solidWallRecord(s){
 const dx=s.x2-s.x1,dz=s.z2-s.z1,w=Math.hypot(dx,dz);
 if(w<.28||Math.min(Math.abs(dx),Math.abs(dz))>.005)return null;
 return {type:'wall',boundary:true,x:(s.x1+s.x2)/2,z:(s.z1+s.z2)/2,y:s.y,w,d:s.thickness??.20,h:s.height||2.65,angle:quarter(-Math.atan2(dz,dx))};
}
// Evaluate all three outgoing directions at each endpoint. The turn is an
// output of the candidate, not a prerequisite for connecting it.
export function chooseStructuralSnap(d,neighbors,isValid,{radius=1.2,autoRotate=true,autoFit=false}={}){
 const candidates=[],seen=new Set();
 const push=(p,angle,w=d.w,fit=false,y=d.y)=>{
  const candidate={...d,...p,w,angle,y},dist=Math.hypot(p.x-d.x,p.z-d.z);
  if(dist>radius)return;
  const key=[p.x,p.z,w,y,Math.sin(angle),Math.cos(angle)].map(v=>v.toFixed(5)).join(',');
  if(seen.has(key))return;seen.add(key);
  candidates.push({candidate,score:dist+(angleDistance(angle,d.angle)>.01?.035:0)-(fit?.24:0),fit});
 };
 for(const n of neighbors){
  const a=quarter(n.angle),u=axis(a),v=axis(a-Math.PI/2);
  if(Math.hypot(n.x-d.x,n.z-d.z)>radius+n.w/2+d.w+1)continue;
  const parallel=autoRotate?facing(a,d.angle):d.angle,perpendicular=autoRotate?facing(a+Math.PI/2,d.angle):d.angle;
  for(const sign of [-1,1]){
   const end=add(n,u,sign*n.w/2);
   if(Math.abs(Math.sin(parallel-a))<.01)push(add(end,u,sign*d.w/2),parallel,d.w,false,n.boundary?d.y:n.y??d.y);
   if(Math.abs(Math.cos(perpendicular-a))<.01&&!n.boundary){
    // Shared centreline endpoints keep every corner on the same 1m grid.
    for(const side of [-1,1])push(add(end,v,side*d.w/2),perpendicular,d.w,false,n.y??d.y);
   }
   if(autoFit&&Math.abs(Math.sin(parallel-a))<.01&&!n.boundary){
    for(const other of neighbors){
     if(other===n)continue;
     const delta={x:other.x-end.x,z:other.z-end.z};
     const same=Math.abs(Math.sin(other.angle-a))<.01;
     if(same?Math.abs(dot(delta,v))>.025:Math.abs(dot(delta,v))>other.w/2+.025)continue;
     // An end can terminate against another end or the exact near face of
     // a perpendicular wall, including the fixed perimeter of a lot.
     const tangent=dot(delta,v);
     const centerContact=!same&&!other.boundary&&(Math.abs(Math.abs(tangent)-other.w/2)<.005||!openingTypes.has(other.type)&&Math.abs((tangent+other.w/2)-Math.round(tangent+other.w/2))<.005);
     const gap=sign*dot(delta,u)-(same?other.w/2:centerContact?0:other.d/2);
     if(gap<MIN_LEGACY_GAP-EPS||gap>Math.min(12,d.w)+EPS)continue;
     if(autoFit==='opening'&&Math.abs(gap-d.w)>.005)continue;
     const center=add(end,u,sign*gap/2);
     if(Math.abs(dot({x:d.x-center.x,z:d.z-center.z},u))>gap/2+.5)continue;
     push(center,parallel,gap,true,n.y??d.y);
    }
   }
  }
  if(Math.abs(Math.cos(perpendicular-a))<.01){
   // Join a perpendicular run at a wall's inside face. Use one-metre
   // offsets from the wall end, plus its true end on older structures.
   const local=dot({x:d.x-n.x,z:d.z-n.z},u);
   const desired=Math.max(-n.w/2,Math.min(n.w/2,local));
   const grid=Math.max(-n.w/2,Math.min(n.w/2,-n.w/2+Math.round((desired+n.w/2)/BUILD_UNIT)*BUILD_UNIT));
   for(const along of [grid,-n.w/2,n.w/2]){
    if(!n.boundary&&openingTypes.has(n.type)&&Math.abs(Math.abs(along)-n.w/2)>.01)continue;
    for(const side of [-1,1]){
     push(add(add(n,u,along),v,side*(d.w/2+(n.boundary?n.d/2:0))),perpendicular,d.w,false,n.boundary?d.y:n.y??d.y);
    }
   }
  }
 }
 candidates.sort((a,b)=>a.score-b.score||Number(b.fit)-Number(a.fit));
 for(const {candidate} of candidates)if(isValid(candidate))return candidate;
 return null;
}

// Remove one metre from a run (or the final smaller legacy residual);
// don't move the remaining walls, even if they predate the modular grid.
export function splitStructuralBlock(rec,point){
 const unit=fenceTypes.has(rec.type)?FENCE_UNIT:BUILD_UNIT;
 if(!(modularTypes.has(rec.type)||fenceTypes.has(rec.type))||rec.w<unit+.15)return null;
 const u=axis(rec.angle),start=add(rec,u,-rec.w/2);
 const local=Math.max(0,Math.min(rec.w-EPS,dot({x:point.x-start.x,z:point.z-start.z},u)));
 let lo=Math.floor(local/unit)*unit,hi=Math.min(rec.w,lo+unit);
 if(lo<.15){lo=0;hi=unit}
 if(rec.w-hi<.15){hi=rec.w;if(hi-lo<.15)lo=Math.max(0,hi-unit)}
 if(lo>EPS&&lo<.15)return null;
 const result=[];
 for(const [a,b] of [[0,lo],[hi,rec.w]])if(b-a>=.15)result.push({...rec,...add(start,u,(a+b)/2),w:b-a});
 return result.length?result:null;
}

// Exact architectural footprint tests. A shared edge is contact, not overlap.
// Unlike the walking clearance, this ignores the swing of an animated door.
export function structuralOverlap(a,b,tolerance=.015){
 const p=extent(a),q=extent(b);
 const overlap=Math.abs(a.x-b.x)<p.x+q.x-tolerance&&Math.abs(a.z-b.z)<p.z+q.z-tolerance&&a.y<b.y+b.h-tolerance&&a.y+a.h>b.y+tolerance;
 if(!overlap)return false;
 if(!a.boundary&&!b.boundary&&linearTypes.has(a.type)&&linearTypes.has(b.type)&&a.type!=='column'&&b.type!=='column'&&Math.abs(Math.cos(a.angle-b.angle))<.01){
  const joint=(first,second)=>{
   const u=axis(second.angle),v=axis(second.angle-Math.PI/2);
   for(const side of [-1,1]){
    const p=add(first,axis(first.angle),side*first.w/2),delta={x:p.x-second.x,z:p.z-second.z},along=dot(delta,u);
    if(Math.abs(dot(delta,v))>.005||Math.abs(along)>second.w/2+.005)continue;
    if(Math.abs(Math.abs(along)-second.w/2)<.005||!openingTypes.has(second.type)&&Math.abs((along+second.w/2)-Math.round(along+second.w/2))<.005)return true;
   }return false;
  };
  if(joint(a,b)||joint(b,a))return false;
 }
 return true;
}
export function footprintBounds(rec){
 const e=extent(rec);return {l:rec.x-e.x,r:rec.x+e.x,t:rec.z-e.z,b:rec.z+e.z};
}
// Replace only the covered area of an existing floor; retain its remaining
// rectangular pieces, rotation, colour and finish. Never silently lose a sliver.
export function clipGridRect(rec,lot,inset=.091){
 const a=footprintBounds(rec),l=Math.max(a.l,lot.l+inset),r=Math.min(a.r,lot.r-inset),t=Math.max(a.t,lot.t+inset),b=Math.min(a.b,lot.b-inset);
 if(r-l<MIN_LEGACY_GAP-EPS||b-t<MIN_LEGACY_GAP-EPS)return rec;
 const swapped=Math.abs(Math.sin(rec.angle))>.5;
 return {...rec,x:(l+r)/2,z:(t+b)/2,w:swapped?b-t:r-l,d:swapped?r-l:b-t};
}
// If the selected cell touches a pool rim, preserve the strip on the
// side where the crosshair actually points. Do not cover water or the rim.
export function trimFloorAtObstacle(rec,obstacle,aim){
 const a=footprintBounds(rec),o=obstacle;
 if(a.r<=o.l+EPS||a.l>=o.r-EPS||a.b<=o.t+EPS||a.t>=o.b-EPS)return rec;
 if(aim.x>o.l&&aim.x<o.r&&aim.z>o.t&&aim.z<o.b)return rec;
 const choices=[];
 if(aim.x<=o.l)choices.push({...a,r:Math.min(a.r,o.l)});
 if(aim.x>=o.r)choices.push({...a,l:Math.max(a.l,o.r)});
 if(aim.z<=o.t)choices.push({...a,b:Math.min(a.b,o.t)});
 if(aim.z>=o.b)choices.push({...a,t:Math.max(a.t,o.b)});
 const area=b=>(b.r-b.l)*(b.b-b.t);
 choices.sort((a,b)=>area(b)-area(a));
 const b=choices.find(b=>b.r-b.l>=MIN_LEGACY_GAP&&b.b-b.t>=MIN_LEGACY_GAP);if(!b)return rec;
 const swapped=Math.abs(Math.sin(rec.angle))>.5;
 return {...rec,x:(b.l+b.r)/2,z:(b.t+b.b)/2,w:swapped?b.b-b.t:b.r-b.l,d:swapped?b.r-b.l:b.b-b.t};
}
export function subtractFloor(old,cover){
 const a=footprintBounds(old),b=footprintBounds(cover),l=Math.max(a.l,b.l),r=Math.min(a.r,b.r),t=Math.max(a.t,b.t),end=Math.min(a.b,b.b);
 if(r-l<EPS||end-t<EPS)return [old];
 const rects=[[a.l,l,a.t,a.b],[r,a.r,a.t,a.b],[l,r,a.t,t],[l,r,end,a.b]],swapped=Math.abs(Math.sin(old.angle))>.5,out=[];
 for(const [x1,x2,z1,z2] of rects){const x=x2-x1,z=z2-z1;if(x<EPS||z<EPS)continue;if(x<MIN_LEGACY_GAP-EPS||z<MIN_LEGACY_GAP-EPS)return null;
  out.push({...old,x:(x1+x2)/2,z:(z1+z2)/2,w:swapped?z:x,d:swapped?x:z});
 }
 return out;
}
export function splitFloorBlock(rec,point){
 if(!rectangularTypes.has(rec.type)||rec.w<=1+EPS&&rec.d<=1+EPS)return null;
 if(roofTypes.has(rec.type)&&['gable','shedroof'].includes(rec.type))return null;
 const a=footprintBounds(rec),x=Math.max(a.l,Math.min(a.r-EPS,point.x)),z=Math.max(a.t,Math.min(a.b-EPS,point.z));
 const l=a.l+Math.floor(x-a.l),t=a.t+Math.floor(z-a.t),w=Math.min(1,a.r-l),d=Math.min(1,a.b-t);
 return subtractFloor(rec,{x:l+w/2,z:t+d/2,w,d,angle:0});
}
export function roofEdgeContact(a,b,tolerance=.025){
 if(Math.abs(a.y-b.y)>.05)return false;
 const p=extent(a),q=extent(b),dx=Math.abs(a.x-b.x),dz=Math.abs(a.z-b.z);
 const overlapX=Math.min(a.x+p.x,b.x+q.x)-Math.max(a.x-p.x,b.x-q.x);
 const overlapZ=Math.min(a.z+p.z,b.z+q.z)-Math.max(a.z-p.z,b.z-q.z);
 return Math.abs(dx-p.x-q.x)<=tolerance&&overlapZ>=Math.min(.20,p.z*.8,q.z*.8)-EPS||
        Math.abs(dz-p.z-q.z)<=tolerance&&overlapX>=Math.min(.20,p.x*.8,q.x*.8)-EPS;
}
export function roofRayTime(origin,dir,n,reach){
 const e=extent(n);let lo=.12,hi=reach;
 for(const [k,min,max] of [['x',n.x-e.x,n.x+e.x],['y',n.y,n.y+n.h],['z',n.z-e.z,n.z+e.z]]){
  if(Math.abs(dir[k])<EPS){if(origin[k]<min||origin[k]>max)return null;continue}
  const a=(min-origin[k])/dir[k],b=(max-origin[k])/dir[k];lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));if(lo>hi)return null;
 }return lo;
}
// Aim at the common underside plane (including empty areas), or at the side
// of a roof. Each candidate is flush with a real existing edge at that height.
export function resizeRoofFromNearEdge(roof,w,d,origin,direction){
 const u=axis(roof.angle),v=axis(roof.angle-Math.PI/2),relative={x:origin.x-roof.x,z:origin.z-roof.z};
 const near=axis=>Math.sign(dot(relative,axis))||-Math.sign(dot(direction,axis))||-1;
 const center=add(add(roof,u,-near(u)*(w-roof.w)/2),v,-near(v)*(d-roof.d)/2);
 return {x:center.x,z:center.z,y:roof.y,w,d,angle:roof.angle,snapped:true};
}
export function roofEdgeCandidates(d,neighbors,origin,dir,reach,{autoRotate=true}={}){
 const out=[],seen=new Set();
 for(const n of neighbors){
  const b=extent(n),intersection=Math.abs(dir.y)>EPS?(n.y-origin.y)/dir.y:Infinity;
  const boxTime=roofRayTime(origin,dir,n,reach);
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
    const from=n[j]-b[j]+a[j],to=n[j]+b[j]-a[j];
    const aligned=from+Math.round((aim[j]-from)/BUILD_UNIT)*BUILD_UNIT;
    const offsets=[Math.max(Math.min(from,to),Math.min(Math.max(from,to),aligned)),from,to];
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

// Ray intersection with the actual finite wall prism, including its top.
export function roofWallAim(w,origin,dir,reach){
 const dx=w.c-w.a,dz=w.d-w.b,len=Math.hypot(dx,dz);if(len<EPS)return null;
 const ux=dx/len,uz=dz/len,x=origin.x-w.a,z=origin.z-w.b,half=(w.thickness??.18)/2;
 let lo=.12,hi=reach;
 for(const [p,v,min,max] of [[x*ux+z*uz,dir.x*ux+dir.z*uz,0,len],[-x*uz+z*ux,-dir.x*uz+dir.z*ux,-half,half],[origin.y,dir.y,w.bottom??w.y-2.65,w.y]]){
  if(Math.abs(v)<EPS){if(p<min||p>max)return null;continue}
  const a=(min-p)/v,b=(max-p)/v;lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));if(lo>hi)return null;
 }
 return {t:lo,along:Math.max(0,Math.min(len,(x+lo*dir.x)*ux+(z+lo*dir.z)*uz))};
}

function fitSlabLinearEnds(piece,neighbors){
 const rail=type=>type==='glassrail'||type==='metalrail';
 const u=axis(piece.angle),v=axis(piece.angle-Math.PI/2);
 let lo=-piece.w/2,hi=piece.w/2;
 for(const n of neighbors){
  if(!modularTypes.has(n.type)&&!fenceTypes.has(n.type)&&!(rail(piece.type)&&openingTypes.has(n.type)))continue;
  if(!rail(piece.type)&&!rail(n.type)&&!(modularTypes.has(piece.type)&&modularTypes.has(n.type)))continue;
  if(Math.abs(Math.cos(n.angle-piece.angle))>.01||Math.min(piece.y+piece.h,n.y+n.h)-Math.max(piece.y,n.y)<.015)continue;
  const delta={x:n.x-piece.x,z:n.z-piece.z},along=dot(delta,u),across=dot(delta,v);
  if(Math.abs(across)>=n.w/2+piece.d/2-.004)continue;
  const tolerance=n.d/2+.004;
  if(Math.abs(along-piece.w/2)<=tolerance)hi=Math.min(hi,along-n.d/2);
  if(Math.abs(along+piece.w/2)<=tolerance)lo=Math.max(lo,along+n.d/2);
 }
 if(hi-lo<.15||hi-lo>=piece.w-.0001)return piece;
 return {...piece,...add(piece,u,(lo+hi)/2),w:hi-lo};
}

// A wall/fence must rest on the slab, not have its centreline balanced
// on the edge. Preserve the metre grid along the edge, inset the thickness
// perpendicular to it, and allow neighbouring coplanar tiles to support it.
export function slabLinearCandidates(d,surfaces,origin,dir,reach,{autoRotate=true,gridOrigin:gridAnchor=null,lotForPoint=null,stairParts=[],neighbors=[]}={}){
 if(dir.y>=-.005)return [];
 let hit=null;
 for(const s of surfaces){
  const t=(s.top-origin.y)/dir.y;
  if(t<.08||t>reach)continue;
  const x=origin.x+dir.x*t,z=origin.z+dir.z*t;
  const distance=Math.hypot(Math.max(s.l-x,0,x-s.r),Math.max(s.t-z,0,z-s.b));
  if(distance>.62)continue;
  const score=t+distance*1.8;
  if(!hit||score<hit.score)hit={x,z,t,y:s.top,score};
 }
 if(!hit)return [];
 const lot=lotForPoint?.(hit.x,hit.z);
 const layer=surfaces.filter(s=>Math.abs(s.top-hit.y)<=SLAB_LAYER_TOLERANCE&&(!lot||s.r>=lot.l-.006&&s.l<=lot.r+.006&&s.b>=lot.t-.006&&s.t<=lot.b+.006));
 // A finish on a slab is not another snap grid. Anchor to the structure
 // underneath it, retaining floor-only areas where no slab exists.
 const structure=layer.filter(s=>!s.covering);
 const anchors=layer.filter(s=>!s.covering||![[s.l,s.t],[s.r,s.t],[s.l,s.b],[s.r,s.b],[(s.l+s.r)/2,(s.t+s.b)/2]].every(([x,z])=>structure.some(b=>slabContains(b,x,z,.06))));
 const inside=(x,z)=>anchors.some(s=>slabContains(s,x,z));
 const out=[],seen=new Set();
 const add=(c,logical=c,bonus=0)=>{
  const dist=Math.hypot(logical.x-hit.x,logical.z-hit.z);
  if(dist>Math.max(.9,d.w/2+.32))return;
  c=fitSlabLinearEnds(c,neighbors);
  const k=[c.x,c.z,c.angle,c.w].map(v=>v.toFixed(5)).join(',');
  if(seen.has(k))return;
  const top=slabFootprintSupport(c,layer);
  if(top===null)return;
  seen.add(k);out.push({c:{...c,y:top},score:dist-bonus+(angleDistance(c.angle,d.angle)>.01?.06:0)});
 };
 // Partitions inside the floor use a single lot grid, not a grid
 // re-anchored to each individual slab or decorative tile.
 const grid=gridAnchor||(lot?gridOrigin(lot):{x:Math.min(...anchors.map(s=>s.l)),z:Math.min(...anchors.map(s=>s.t))});
 add(modularPosition({...d,x:hit.x,z:hit.z,y:hit.y},grid));
 for(const alongX of [true,false]){
  const angle=facing(alongX?0:Math.PI/2,d.angle);
  if(!autoRotate&&Math.abs(Math.sin(angle-d.angle))>.01)continue;
  const along=alongX?hit.x:hit.z,across=alongX?hit.z:hit.x;
  // Merge collinear touching edges before snapping, so consecutive
  // one-metre tiles share the same phase (including older offset slabs).
  const runs=new Map();
  for(const s of anchors)for(const sign of [-1,1]){
   const edge=alongX?(sign<0?s.t:s.b):(sign<0?s.l:s.r);
   if(Math.abs(across-edge)>.65)continue;
   const lo=alongX?s.l:s.t,hi=alongX?s.r:s.b;
   const key=sign+':'+edge.toFixed(5);
   if(!runs.has(key))runs.set(key,{edge,sign,spans:[]});
   runs.get(key).spans.push([lo,hi]);
  }
  for(const {edge,sign,spans} of runs.values()){
   const merged=[];
   for(const [lo,hi] of spans.sort((a,b)=>a[0]-b[0])){
    const last=merged.at(-1);
    if(last&&lo<=last[1]+.006)last[1]=Math.max(last[1],hi);
    else merged.push([lo,hi]);
   }
   for(const [lo,hi] of merged){
    if(along<lo-.65||along>hi+.65||hi-lo<d.w-.006)continue;
    const steps=Math.max(0,Math.floor((hi-lo-d.w+.006)/BUILD_UNIT));
    const a=lo+d.w/2+Math.max(0,Math.min(steps,Math.round((along-lo-d.w/2)/BUILD_UNIT)))*BUILD_UNIT;
    // A shared tile seam is a partition grid line, not a slab perimeter.
    if(alongX?inside(a,edge+sign*.04):inside(edge+sign*.04,a))continue;
    // One geometry-derived clearance per edge run: if a staircase rail
    // protrudes onto this slab, hug its inside face. Never score a series
    // of centimetre offsets against the cursor or move to dodge furniture.
    let clearance=0;
    for(const b of stairParts){
     if(b.top<=hit.y-SLAB_LAYER_TOLERANCE+.015||b.bottom>=hit.y+d.h-.015)continue;
     const min=alongX?b.t:b.l,max=alongX?b.b:b.r;
     const start=alongX?b.l:b.t,end=alongX?b.r:b.b;
     if(start>=hi-.004||end<=lo+.004||min>edge+.006||max<edge-.006)continue;
     const protrusion=sign<0?max-edge:edge-min;
     if(protrusion>0&&protrusion<=.36)clearance=Math.max(clearance,protrusion);
    }
    const centre=edge-sign*(d.d/2+clearance),p=alongX?{x:a,z:centre}:{x:centre,z:a};
    const logical=alongX?{x:a,z:edge}:{x:edge,z:a};
    add({...d,...p,y:hit.y,angle:autoRotate?angle:d.angle},logical,.45);
   }
  }
 }
 return out.sort((a,b)=>a.score-b.score).map(v=>v.c);
}

// Connected wall runs stop at corners; floors spread only across common
// edges, never a diagonal, different height, or a different plot.
export function bulkCategory(type){return floorTypes.has(type)?'floor':modularTypes.has(type)?'wall':null}
export function sameBulkLayer(a,b){
 const kind=bulkCategory(a.type);
 return !!kind&&kind===bulkCategory(b.type)&&Math.abs((kind==='floor'?a.y+a.h:a.y)-(kind==='floor'?b.y+b.h:b.y))<.09;
}
export function connectedBuildRecords(seed,records){
 const kind=bulkCategory(seed.type),available=records.filter(r=>sameBulkLayer(seed,r)),result=[seed],seen=new Set([seed.id]),eps=.035;
 for(let i=0;i<result.length;i++){
  const a=result[i],p=footprintBounds(a);
  for(const b of available){
   if(seen.has(b.id))continue;
   const q=footprintBounds(b),x=Math.min(p.r,q.r)-Math.max(p.l,q.l),z=Math.min(p.b,q.b)-Math.max(p.t,q.t);
   const touch=(x>=-eps&&x<=eps&&z>eps)||(z>=-eps&&z<=eps&&x>eps);
   if(!touch)continue;
   if(kind==='wall'){
    if(Math.abs(Math.sin(a.angle-b.angle))>.01)continue;
    const u=axis(a.angle-Math.PI/2);
    if(Math.abs((a.x-b.x)*u.x+(a.z-b.z)*u.z)>eps)continue;
   }
   seen.add(b.id);result.push(b);
  }
 }
 return result;
}

// Continuous wall bearing can span any number of touching modules.
export const stackableWallTypes=new Set(['wall','shortwall','brickwall','glasswall']);
export function wallTopSupports(d,walls){
 if(!stackableWallTypes.has(d.type))return false;
 const u=axis(d.angle),v=axis(d.angle-Math.PI/2),spans=[];
 for(const w of walls){
  if(!stackableWallTypes.has(w.type)||Math.abs(w.y+w.h-d.y)>.012||Math.abs(Math.sin(w.angle-d.angle))>.01)continue;
  const delta={x:w.x-d.x,z:w.z-d.z};
  if(Math.abs(dot(delta,v))+d.d/2>w.d/2+.006)continue;
  const center=dot(delta,u);spans.push([center-w.w/2,center+w.w/2]);
 }
 let covered=-d.w/2;
 for(const [lo,hi] of spans.sort((a,b)=>a[0]-b[0])){
  if(lo>covered+.006)break;
  covered=Math.max(covered,hi);
  if(covered>=d.w/2-.006)return true;
 }
 return false;
}

// The saved footprint remains on the modular grid. Only the effective edge
// changes when a wall continues through the level of the horizontal panel.
export function wallPanelEdges(rec,walls,adjacent=[]){
 const bounds=footprintBounds(rec),b={...bounds},roof=roofTypes.has(rec.type);
 let y=rec.y,closest=.18;
 for(const wall of walls){
  if(!stackableWallTypes.has(wall.type))continue;
  const alongX=Math.abs(Math.cos(wall.angle))>.99,alongZ=Math.abs(Math.sin(wall.angle))>.99;
  if(!alongX&&!alongZ)continue;
  const cross=alongX?'z':'x',along=alongX?'x':'z',lo=alongX?'t':'l',hi=alongX?'b':'r';
  const [a0,a1]=alongX?[bounds.l,bounds.r]:[bounds.t,bounds.b];
  if(Math.min(a1,wall[along]+wall.w/2)-Math.max(a0,wall[along]-wall.w/2)<.015)continue;
  const edge=wall[cross],half=wall.d/2,side=rec[cross]>=edge?1:-1,key=side>0?lo:hi;
  if(Math.abs(bounds[key]-edge)>half+.065)continue;
  const top=wall.y+wall.h;
  if(roof&&Math.abs(top-rec.y)<closest){closest=Math.abs(top-rec.y);y=top}
  if(roof&&Math.abs(top-rec.y)<.18){
   const outer=edge-side*half;
   if(side>0)b[key]=Math.min(b[key],outer);else b[key]=Math.max(b[key],outer);
  }
 }
 // A roof lip can cover a wall, but it stops where the next roof begins.
 if(roof)for(const next of adjacent){
  if(next===rec||rec.id&&next.id===rec.id||Math.abs(next.y-y)>.07)continue;
  const n=footprintBounds(next);
  if(Math.min(bounds.b,n.b)-Math.max(bounds.t,n.t)>.015){
   if(n.r<=bounds.l+.004)b.l=Math.max(b.l,Math.min(bounds.l,n.r));
   if(n.l>=bounds.r-.004)b.r=Math.min(b.r,Math.max(bounds.r,n.l));
  }
  if(Math.min(bounds.r,n.r)-Math.max(bounds.l,n.l)>.015){
   if(n.b<=bounds.t+.004)b.t=Math.max(b.t,Math.min(bounds.t,n.b));
   if(n.t>=bounds.b-.004)b.b=Math.min(b.b,Math.max(bounds.b,n.t));
  }
 }
 // Clipping has precedence over the exposed roof lip, independent of load order.
 for(const wall of walls){
  if(!stackableWallTypes.has(wall.type)||wall.y>y+rec.h-.005||wall.y+wall.h<(roof?y:y+rec.h)-.012)continue;
  if(roof&&wall.y+wall.h<=y+.016)continue;
  const alongX=Math.abs(Math.cos(wall.angle))>.99,alongZ=Math.abs(Math.sin(wall.angle))>.99;
  if(!alongX&&!alongZ)continue;
  const cross=alongX?'z':'x',along=alongX?'x':'z',lo=alongX?'t':'l',hi=alongX?'b':'r';
  const [a0,a1]=alongX?[bounds.l,bounds.r]:[bounds.t,bounds.b];
  if(Math.min(a1,wall[along]+wall.w/2)-Math.max(a0,wall[along]-wall.w/2)<.015)continue;
  const edge=wall[cross],half=wall.d/2,side=rec[cross]>=edge?1:-1,key=side>0?lo:hi;
  if(Math.abs(bounds[key]-edge)>half+.065)continue;
  const inside=edge+side*half;
  if(side>0)b[key]=Math.max(b[key],inside);else b[key]=Math.min(b[key],inside);
 }
 if(b.r-b.l<.10||b.b-b.t<.10)return rec;
 if(y===rec.y&&Object.keys(b).every(key=>Math.abs(b[key]-bounds[key])<.00001))return rec;
 const swap=Math.abs(Math.sin(rec.angle))>.5,x=b.r-b.l,z=b.b-b.t;
 return {...rec,x:(b.l+b.r)/2,y,z:(b.t+b.b)/2,w:swap?z:x,d:swap?x:z};
}

function wallContinuesPast(wall,point,side,neighbors){
 const u=axis(wall.angle),v=axis(wall.angle-Math.PI/2);
 return neighbors.some(other=>{
  if(other===wall||!stackableWallTypes.has(other.type)||Math.abs(Math.sin(other.angle-wall.angle))>.01||Math.min(wall.y+wall.h,other.y+other.h)-Math.max(wall.y,other.y)<.015)return false;
  const delta={x:other.x-point.x,z:other.z-point.z},along=side*dot(delta,u);
  return Math.abs(dot(delta,v))<.012&&along-other.w/2<.012&&along+other.w/2>.035;
 });
}

// At a T joint, shorten only the terminating wall. Two terminating ends
// still use the ordinary closed exterior corner.
export function trimPartitionEnds(wall,neighbors){
 if(!stackableWallTypes.has(wall.type))return wall;
 const u=axis(wall.angle),v=axis(wall.angle-Math.PI/2),limits=[-wall.w/2,wall.w/2];
 for(const host of neighbors){
  if(host===wall||!stackableWallTypes.has(host.type)||Math.abs(Math.cos(host.angle-wall.angle))>.01)continue;
  if(host.y>wall.y+.016||host.y+host.h<wall.y+wall.h-.016)continue;
  const delta={x:host.x-wall.x,z:host.z-wall.z},at=dot(delta,u),along=dot(delta,v);
  if(Math.abs(along)>host.w/2+.012)continue;
  const joint=add(wall,u,at),hostAxis=axis(host.angle);
  const hostEnd=dot({x:joint.x-host.x,z:joint.z-host.z},hostAxis);
  if(Math.abs(hostEnd)>host.w/2-.012&&!wallContinuesPast(host,joint,Math.sign(hostEnd),neighbors))continue;
  for(const side of [-1,1]){
   const end=side*wall.w/2,face=at-side*host.d/2;
   if(Math.abs(end-at)>host.d/2+.035||(end-face)*side<=.0001)continue;
   if(wallContinuesPast(wall,joint,side,neighbors))continue;
   if(side<0)limits[0]=Math.max(limits[0],face);else limits[1]=Math.min(limits[1],face);
  }
 }
 const w=limits[1]-limits[0];
 return w<.10||Math.abs(w-wall.w)<.0001?wall:{...wall,...add(wall,u,(limits[0]+limits[1])/2),w};
}

export function wallCornerFills(wall,neighbors){
 if(!stackableWallTypes.has(wall.type))return [];
 const out=[],u=axis(wall.angle),normal=axis(wall.angle-Math.PI/2);
 for(const other of neighbors){
  if(String(wall.id)>=String(other.id)||!stackableWallTypes.has(other.type)||Math.abs(Math.cos(other.angle-wall.angle))>.01)continue;
  const b=Math.max(wall.y,other.y)-wall.y,t=Math.min(wall.y+wall.h,other.y+other.h)-wall.y;
  if(t-b<.015)continue;
  const v=axis(other.angle);
  for(const a of [-1,1])for(const sign of [-1,1]){
   const end=add(wall,u,a*wall.w/2),joint=add(other,v,sign*other.w/2);
   if(Math.hypot(end.x-joint.x,end.z-joint.z)>.006)continue;
   if(wallContinuesPast(wall,end,a,neighbors)||wallContinuesPast(other,joint,sign,neighbors))continue;
   const x=a*(wall.w/2+other.d/4),z=sign*dot(v,normal)*wall.d/4;
   out.push({x,z,w:other.d/2,d:wall.d/2,b,t});
  }
 }
 return out;
}
