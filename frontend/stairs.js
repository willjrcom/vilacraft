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
 const p=stairGeometry(rec)[end],v=rotate(p.x,p.z,rec.angle),dir=rotate(p.dx,p.dz,rec.angle);
 return {x:rec.x+v.x,z:rec.z+v.z,y:rec.y+(end==='upper'?rec.h:0),dx:dir.x,dz:dir.z};
}
// Prefer a directly aimed slab edge, automatic orientation, and a supported
// lower landing. This also permits joining stairs to an intermediate terrace.
export const STAIR_RUN_METRES=5;
export function stairSnapCandidates(d,surfaces,origin,dir,reach,baseAt,{autoRotate=true,resize=true}={}){
 const result=[],angles=autoRotate?[0,Math.PI/2,Math.PI,3*Math.PI/2]:[d.angle],width=stairGeometry(d).width;
 for(const s of surfaces){
  if(s.top<.36)continue;
  for(const [fixed,edge,sign,lo,hi] of [['x',s.l,-1,s.t,s.b],['x',s.r,1,s.t,s.b],['z',s.t,-1,s.l,s.r],['z',s.b,1,s.l,s.r]]){
   if(hi-lo<width-.025)continue;const across=fixed==='x'?'z':'x';
   // Closest point on the finite edge to the crosshair's ray.
   let t=Math.abs(dir[fixed])>.001?(edge-origin[fixed])/dir[fixed]:Infinity;
   const topT=Math.abs(dir.y)>.001?(s.top-origin.y)/dir.y:Infinity;
   // The actual crosshair hit on the top wins over a distant projected
   // edge; this works from above as well as from the bottom of the stairs.
   if(topT>=.1&&topT<=reach&&Math.abs(origin[fixed]+dir[fixed]*topT-edge)<1.05&&origin[across]+dir[across]*topT>=lo-.45&&origin[across]+dir[across]*topT<=hi+.45)t=topT;
   if(t<.1||t>reach)continue;
   const raw=origin[across]+dir[across]*t,py=origin.y+dir.y*t,lateral=Math.abs(origin[fixed]+dir[fixed]*t-edge);
   if(raw<lo-.45||raw>hi+.45||Math.abs(py-s.top)>1.2)continue;
   const along=Math.max(lo+width/2,Math.min(hi-width/2,lo+width/2+Math.round(raw-lo-width/2)));
   for(const angle of angles){
    const p=stairPort({...d,x:0,z:0,y:0,angle},'upper');
    if(p[fixed==='x'?'dx':'dz']*sign>-.99)continue;
    const cand={...d,angle,x:(fixed==='x'?edge:along)-p.x,z:(fixed==='z'?edge:along)-p.z};
    const bottom=stairPort(cand,'lower'),base=baseAt(bottom.x+bottom.dx*.12,bottom.z+bottom.dz*.12,s.top-.36);
    const rise=s.top-base;
    if(!Number.isFinite(base)||rise<.38||rise>5)continue;
    if(resize){cand.y=base;cand.h=rise}else{if(Math.abs(rise-d.h)>.23)continue;cand.y=base}
    result.push({candidate:cand,score:t*.12+Math.abs(py-s.top)*1.3+Math.abs(raw-along)*.65+lateral*2});
   }
  }
 }
 return result.sort((a,b)=>a.score-b.score).map(r=>r.candidate);
}
