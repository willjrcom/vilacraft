// Dimensions are metres. All styles share walkable risers and a continuous
// upper/lower connector; the L model additionally has a square landing.
export function stairGeometry(rec){
 const {w,h,d,type}=rec,turn=type==='stairsl',width=turn?Math.min(1,w/2,d/2):w;
 const steps=[],rails=[];
 const flight=(x,z,dx,dz,run,rise,base)=>{
  const n=Math.max(1,Math.ceil(rise/.19));
  for(let i=0;i<n;i++){const at=(i+.5)/n*run;steps.push({x:x+dx*at,z:z+dz*at,w:dx?run/n:width,d:dz?run/n:width,top:base+rise*(i+1)/n})}
  for(const side of [-1,1]){
   const sx=dz*side*(width/2-.045),sz=-dx*side*(width/2-.045);
   rails.push({ax:x+sx,az:z+sz,ay:base, bx:x+dx*run+sx,bz:z+dz*run+sz,by:base+rise});
  }
 };
 if(!turn)flight(0,-d/2,0,1,d,h,0);
 else{
  const x=-w/2+width/2,z=d/2-width/2,rise=h/2;
  flight(x,-d/2,0,1,d-width,rise,0);
  steps.push({x,z,w:width,d:width,top:rise});
  flight(-w/2+width,z,1,0,w-width,h-rise,rise);
  // The outside corner wraps smoothly around the landing.
  const left=-w/2+.045,back=d/2-.045,inner=-w/2+width-.045,near=d/2-width+.045;
  rails.push({ax:left,az:d/2-width,ay:rise,bx:left,bz:back,by:rise},{ax:left,az:back,ay:rise,bx:-w/2+width,bz:back,by:rise},{ax:inner,az:d/2-width,ay:rise,bx:-w/2+width,bz:near,by:rise});
 }
 const lower=turn?{x:-w/2+width/2,z:-d/2,dx:0,dz:-1}:{x:0,z:-d/2,dx:0,dz:-1};
 const upper=turn?{x:w/2,z:d/2-width/2,dx:1,dz:0}:{x:0,z:d/2,dx:0,dz:1};
 return {steps,rails,width,lower,upper};
}
const rotate=(x,z,a)=>({x:x*Math.cos(a)+z*Math.sin(a),z:-x*Math.sin(a)+z*Math.cos(a)});
export function stairPort(rec,end){
 const {w,d,type}=rec,turn=type==='stairsl',width=turn?Math.min(1,w/2,d/2):w;
 const p=end==='upper'?(turn?{x:w/2,z:d/2-width/2,dx:1,dz:0}:{x:0,z:d/2,dx:0,dz:1}):(turn?{x:-w/2+width/2,z:-d/2,dx:0,dz:-1}:{x:0,z:-d/2,dx:0,dz:-1}),v=rotate(p.x,p.z,rec.angle),dir=rotate(p.dx,p.dz,rec.angle);
 return {x:rec.x+v.x,z:rec.z+v.z,y:rec.y+(end==='upper'?rec.h:0),dx:dir.x,dz:dir.z};
}
export function stairFootCell(point,origin){
 return {x:origin.x+Math.floor(point.x-origin.x)+.5,z:origin.z+Math.floor(point.z-origin.z)+.5};
}
export function stairFootCenter(rec){
 const port=stairPort(rec,'lower');
 return {x:port.x-port.dx*.5,z:port.z-port.dz*.5};
}
export function stairAtFootCell(rec,cell,y){
 const foot=stairFootCenter(rec);
 return {...rec,x:rec.x+cell.x-foot.x,z:rec.z+cell.z-foot.z,y,snapped:true};
}
// Prefer a directly aimed slab edge, automatic orientation, and a supported
// lower landing. This also permits joining stairs to an intermediate terrace.
export const STAIR_RUN_METRES=5;
export function stairSnapCandidates(d,surfaces,origin,dir,reach,baseAt,{autoRotate=true,resize=true,wallHits=[]}={}){
 const result=[],angles=autoRotate?[0,Math.PI/2,Math.PI,3*Math.PI/2]:[d.angle],width=stairGeometry(d).width;
 const radius=reach+Math.hypot(d.w,d.d)+2;surfaces=surfaces.filter(s=>origin.x>=s.l-radius&&origin.x<=s.r+radius&&origin.z>=s.t-radius&&origin.z<=s.b+radius);
 const at=(x,z)=>surfaces.filter(s=>x>s.l-.002&&x<s.r+.002&&z>s.t-.002&&z<s.b+.002);
 const rayAt=y=>{const t=Math.abs(dir.y)>.001?(y-origin.y)/dir.y:Infinity;return t>=.1&&t<=reach?{x:origin.x+dir.x*t,z:origin.z+dir.z*t,t}:null};
 const baseCache=new Map(),readBase=(p,limit)=>{
  const x=p.x+p.dx*.07,z=p.z+p.dz*.07,key=[x,z,limit].map(v=>v.toFixed(3)).join(',');
  if(!baseCache.has(key))baseCache.set(key,baseAt(x,z,limit));
  return baseCache.get(key);
 };
 const height=(cand,base,top)=>{const rise=top-base;if(!Number.isFinite(base)||rise<.38||rise>5||!resize&&Math.abs(rise-d.h)>.025)return false;cand.y=base;if(resize)cand.h=rise;return true};
 // A wall hit can select an upper or lower port even if the ray is not
 // aimed upward. Floor contact always gets priority over wall-only snapping.
 const wallScore=cand=>Math.min(Infinity,...wallHits.map(p=>{
  const dx=p.x-cand.x,dz=p.z-cand.z,c=Math.cos(cand.angle),s=Math.sin(cand.angle);
  return Math.hypot(Math.max(0,Math.abs(dx*c-dz*s)-cand.w/2),Math.max(0,Math.abs(dx*s+dz*c)-cand.d/2))+.18;
 }));
 for(const s of surfaces){
  for(const [fixed,edge,sign,lo,hi] of [['x',s.l,-1,s.t,s.b],['x',s.r,1,s.t,s.b],['z',s.t,-1,s.l,s.r],['z',s.b,1,s.l,s.r]]){
   if(hi-lo<width-.005)continue;const across=fixed==='x'?'z':'x';
   const tEdge=Math.abs(dir[fixed])>.001?(edge-origin[fixed])/dir[fixed]:Infinity,topRay=rayAt(s.top);
   let direct=null;
   if(tEdge>=.1&&tEdge<=reach){
    const raw=origin[across]+dir[across]*tEdge,py=origin.y+dir.y*tEdge;
    if(raw>=lo-.50&&raw<=hi+.50&&Math.abs(py-s.top)<.85)direct={raw,score:tEdge*.06+Math.abs(py-s.top)*1.5};
   }
   if(topRay&&Math.abs(topRay[fixed]-edge)<=1.05&&topRay[across]>=lo-.50&&topRay[across]<=hi+.50){
    const score=topRay.t*.06+Math.abs(topRay[fixed]-edge)*1.4;
    if(!direct||score<direct.score)direct={raw:topRay[across],score};
   }
   // Search actual metre cells from the slab's edge. The nearest cell is
   // selected by the aimed port or the projected bottom of the flight.
   const positions=[];for(let x=lo+width/2;x<=hi-width/2+.004;x+=1)positions.push(x);
   if(hi-width/2-positions.at(-1)>.004)positions.push(hi-width/2);
   for(const along of positions){
    const px=fixed==='x'?edge:along,pz=fixed==='z'?edge:along;
    const dx=fixed==='x'?sign:0,dz=fixed==='z'?sign:0;
    // A covering above a slab is the real walking surface; don't snap
    // to the hidden underside or to an internal seam between floor cells.
    const inside=at(px-dx*.05,pz-dz*.05),top=Math.max(s.top,...inside.filter(q=>q.top<=s.top+.30).map(q=>q.top));
    if(top>s.top+.008)continue;
    const outside=at(px+dx*.055,pz+dz*.055);
    if(outside.some(q=>Math.abs(q.top-top)<.035))continue;
    for(const angle of angles)for(const end of ['upper','lower']){
     if(end==='upper'&&top<.36)continue;
     const p=stairPort({...d,x:0,z:0,y:0,angle},end);if(p.dx*dx+p.dz*dz>-.99)continue;
     const cand={...d,angle,x:px-p.x,z:pz-p.z};
     if(Math.hypot(cand.x-origin.x,cand.z-origin.z)>radius)continue;
     let base,upper,score=direct?direct.score+Math.abs(direct.raw-along)*.9:Infinity;
     if(end==='upper'){
      const lower=stairPort(cand,'lower');
      const wall=wallScore(cand);
      // Reject flights far from the aim before querying scene support.
      const groundRay=rayAt(Math.max(0,top-d.h));
      if(score>2.4&&wall>2&&(!groundRay||Math.hypot(groundRay.x-lower.x,groundRay.z-lower.z)>2.6)&&!(dir.y<-.005&&Math.hypot(lower.x-origin.x,lower.z-origin.z)<2.5))continue;
      base=readBase(lower,top-.36);upper=top;
      const aim=rayAt(base);if(aim){const dist=Math.hypot(aim.x-lower.x,aim.z-lower.z);if(dist<1.35)score=Math.min(score,.22+aim.t*.06+dist*.8)}
     }else{
      base=top;const up=stairPort(cand,'upper'),land=at(up.x+up.dx*.055,up.z+up.dz*.055).filter(q=>q.top-base>=.38&&q.top-base<=5);
      const heights=land.map(q=>q.top).sort((a,b)=>Math.abs(a-base-d.h)-Math.abs(b-base-d.h));
      if(!land.length&&(!resize||!direct||base>.36&&origin.y<base+.15))continue;
      upper=heights[0]??base+d.h;
      // If the other landing exists, the whole width must meet its edge.
      if(land.length){
       const matching=land.some(q=>Math.abs(q.top-upper)<.01&&(Math.abs(up.dx)>.9?Math.abs((up.dx>0?q.l:q.r)-up.x)<.015&&up.z-width/2>=q.t-.015&&up.z+width/2<=q.b+.015:Math.abs((up.dz>0?q.t:q.b)-up.z)<.015&&up.x-width/2>=q.l-.015&&up.x+width/2<=q.r+.015));
       if(!matching)continue;
      }
      score+=land.length?.05:.40;
     }
     score=Math.min(score,wallScore(cand)+.40);
     if(score>2.4||!height(cand,base,upper))continue;
     // Prefer the current orientation when two edges score equally.
     score+=Math.abs(Math.atan2(Math.sin(angle-d.angle),Math.cos(angle-d.angle)))*.045;
     result.push({candidate:cand,score});
    }
   }
  }
 }
 const seen=new Set();return result.sort((a,b)=>a.score-b.score).map(r=>r.candidate).filter(c=>{const key=[c.x,c.y,c.z,c.h,Math.sin(c.angle),Math.cos(c.angle)].map(v=>v.toFixed(4)).join(',');if(seen.has(key))return false;seen.add(key);return true});
}
// Match a stair's edge to the physical wall face, not its centreline or
// collision clearance. A 1m stair keeps its 1m footprint. When a slab is
// already present, use its actual top (including its thin floor covering).
const horizontalExtent=(d,angle=d.angle)=>({x:(Math.abs(Math.cos(angle))*d.w+Math.abs(Math.sin(angle))*d.d)/2,z:(Math.abs(Math.sin(angle))*d.w+Math.abs(Math.cos(angle))*d.d)/2});
const containing=(surfaces,x,z)=>surfaces.filter(s=>x>=s.l-.004&&x<=s.r+.004&&z>=s.t-.004&&z<=s.b+.004);
function landingAt(p,surfaces,reference,width=1){
 const x=p.x+p.dx*.055,z=p.z+p.dz*.055;
 const heights=containing(surfaces,x,z).filter(s=>Math.abs(s.top-reference)<=.38).map(s=>s.top).sort((a,b)=>b-a);
 return heights.find(h=>[-width/2+.12,0,width/2-.12].every(span=>containing(surfaces,x-p.dz*span,z+p.dx*span).some(s=>Math.abs(s.top-h)<.045)))??null;
}
function wallFrame(w){
 const dx=w.c-w.a,dz=w.d-w.b,len=Math.hypot(dx,dz);if(len<.25)return null;
 return {len,ux:dx/len,uz:dz/len,nx:-dz/len,nz:dx/len};
}
export function stairWallCandidates(d,w,hit,origin,baseAt,{autoRotate=true,surfaces=[]}={}){
 const f=wallFrame(w);if(!f)return [];
 const {len,ux,uz,nx,nz}=f,side=Math.sign((origin.x-w.a)*nx+(origin.z-w.b)*nz)||1;
 const radius=len+Math.hypot(d.w,d.d)+2;surfaces=surfaces.filter(s=>w.a>=s.l-radius&&w.a<=s.r+radius&&w.b>=s.t-radius&&w.b<=s.b+radius&&Math.abs(s.top-w.y)<=.38);
 const angles=autoRotate?[0,Math.PI/2,Math.PI,Math.PI*1.5]:[d.angle],out=[];
 for(const angle of angles){
  const e=horizontalExtent(d,angle),alongHalf=Math.abs(ux)*e.x+Math.abs(uz)*e.z,acrossHalf=Math.abs(nx)*e.x+Math.abs(nz)*e.z;
  for(const sign of [side,-side]){
   const raw=Math.round(hit.along-alongHalf)+alongHalf,clamp=a=>len>=alongHalf*2?Math.max(alongHalf,Math.min(len-alongHalf,a)):Math.max(0,Math.min(len,a));
   const positions=[clamp(raw)],port=stairPort({...d,x:0,z:0,angle},'upper');
   // When aiming at a wall below a real landing, use that landing's actual
   // centre rather than a nearby but incompatible metre-grid centre.
   if(port.dx*nx*sign+port.dz*nz*sign<-.9)for(const slab of surfaces){
    if(Math.abs(slab.top-w.y)>.38)continue;
    const along=((slab.l+slab.r)/2-w.a-port.x)*ux+((slab.t+slab.b)/2-w.b-port.z)*uz;
    if(Math.abs(along-hit.along)<=1.05&&Math.abs(clamp(along)-along)<.005&&!positions.some(a=>Math.abs(a-along)<.005))positions.push(along);
   }
   for(const along of positions){
    const x=w.a+along*ux+nx*sign*(acrossHalf+(w.thickness??.18)/2),z=w.b+along*uz+nz*sign*(acrossHalf+(w.thickness??.18)/2);
    const cand={...d,angle,x,z},bottom=stairPort(cand,'lower'),top=stairPort(cand,'upper');
    const roof=landingAt(top,surfaces,w.y,stairGeometry(d).width),height=roof??w.y,base=baseAt(bottom.x+bottom.dx*.07,bottom.z+bottom.dz*.07,height-.36),rise=height-base;
    if(Number.isFinite(base)&&rise>=.38&&rise<=5){
     const lowerIntoWall=bottom.dx*nx*sign+bottom.dz*nz*sign<-.9;
     if(lowerIntoWall&&base<w.y-.04)continue;
     out.push({candidate:{...cand,y:base,h:rise},score:Math.abs(Math.atan2(Math.sin(angle-d.angle),Math.cos(angle-d.angle)))+.1*Number(sign!==side)+Math.abs(along-hit.along)*.06-(roof!==null?.35:0)});
    }
   }
  }
 }
 return out.sort((a,b)=>a.score-b.score).map(o=>o.candidate);
}
// A slab snap uses a metre grid. A neighbouring wall can occupy half of the
// grid border. Slide the flight sideways by that half-thickness, preserving
// the upper/lower port's edge and height; sample the usable landing width.
export function stairSideSnapCandidates(candidates,walls,surfaces,baseAt,{requireLanding=true,fitWidth=false}={}){
 const out=[],seen=new Set();
 for(const d of candidates){
  const e=horizontalExtent(d),upper=stairPort(d,'upper');
  for(const w of walls){
   const f=wallFrame(w);if(!f)continue;
   const {len,ux,uz,nx,nz}=f,along=(d.x-w.a)*ux+(d.z-w.b)*uz,alongHalf=Math.abs(ux)*e.x+Math.abs(uz)*e.z;
   if(along+alongHalf<.04||along-alongHalf>len-.04||d.y+d.h<w.bottom-.02||d.y>w.y+.02)continue;
   // A lateral adjustment may not pull the upper connector off its edge.
   if(requireLanding&&Math.abs(upper.dx*nx+upper.dz*nz)>.01)continue;
   const across=(d.x-w.a)*nx+(d.z-w.b)*nz,half=Math.abs(nx)*e.x+Math.abs(nz)*e.z,desired=(half+(w.thickness??.18)/2)*(Math.sign(across)||1),shift=desired-across;
   if(Math.abs(shift)>.24)continue;
   const overlap=Math.abs(desired)-Math.abs(across);
   if(fitWidth&&(d.type==='stairsl'||Math.abs(upper.dx*nx+upper.dz*nz)>.01||overlap<=.004||d.w-overlap<.80))continue;
   const displacement=fitWidth?shift/2:shift;
   const next={...d,w:fitWidth?d.w-overlap:d.w,x:d.x+nx*displacement,z:d.z+nz*displacement};
   const port=stairPort(next,'upper'),lower=stairPort(next,'lower'),width=stairGeometry(next).width;
   // A 9cm wall overlap at the slab border is not a 1m gap. Preserve the
   // central, walkable landing strip; never shift onto unsupported space.
   const supports=(p,height)=>[-width/2+.12,0,width/2-.12].every(span=>containing(surfaces,p.x+p.dx*.055-p.dz*span,p.z+p.dz*.055+p.dx*span).some(s=>Math.abs(s.top-height)<.045));
   if(requireLanding&&!supports(port,port.y))continue;
   if(!requireLanding&&lower.dx*nx*Math.sign(across)+lower.dz*nz*Math.sign(across)<-.9&&d.y<w.y-.04)continue;
   const base=baseAt(lower.x+lower.dx*.07,lower.z+lower.dz*.07,port.y-.36);if(!Number.isFinite(base)||Math.abs(base-d.y)>.08)continue;
   next.y=base;next.h=port.y-base;const key=[next.x,next.z,next.y,next.h,next.angle,next.w].map(v=>v.toFixed(4)).join(',');
   if(seen.has(key))continue;seen.add(key);out.push(next);
  }
 }
 return out;
}
