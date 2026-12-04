import {fenceTypes,modularTypes,openingTypes,footprintBounds} from './construction-snap.js?v=__BUILD_ID__';
// Independent window inserts. The host wall remains a single saved object;
// its visible and physical parts are rebuilt from the saved window coordinates.
export const insertedWindowTypes=new Set(['windowinsert','widewindowinsert']);
export const windowHostTypes=new Set(['wall','shortwall','brickwall']);
export const WINDOW_EDGE=.075, WINDOW_VERTICAL=.12;
const EPS=.004;
const axis=angle=>({x:Math.round(Math.cos(angle)),z:-Math.round(Math.sin(angle))});
const normal=angle=>({x:Math.round(Math.sin(angle)),z:Math.round(Math.cos(angle))});
const dot=(p,v)=>p.x*v.x+p.z*v.z;
const compatible=(a,b)=>Math.abs(Math.sin(a.angle-b.angle))<EPS&&Math.abs(dot(a,normal(a.angle))-dot(b,normal(a.angle)))<EPS&&Math.abs(a.d-b.d)<EPS;
const alongRange=(r,u)=>[dot(r,u)-r.w/2,dot(r,u)+r.w/2];
const overlaps=(a,b)=>a[0]<b[1]-EPS&&b[0]<a[1]-EPS;

// Require a continuous wall across the opening, including a small end jamb.
// Multiple adjacent one-metre wall cells can support one panoramic window.
export function windowSupports(window,walls){
 const u=axis(window.angle),range=alongRange(window,u).map((v,i)=>v+(i?WINDOW_EDGE:-WINDOW_EDGE));
 const span=walls.filter(w=>windowHostTypes.has(w.type)&&compatible(window,w)&&window.y>=w.y+WINDOW_VERTICAL-EPS&&window.y+window.h<=w.y+w.h-WINDOW_VERTICAL+EPS)
  .map(w=>({wall:w,range:alongRange(w,u)})).filter(v=>overlaps(v.range,range)).sort((a,b)=>a.range[0]-b.range[0]);
 let end=range[0];
 for(const v of span){if(v.range[0]>end+EPS)return [];end=Math.max(end,v.range[1]);if(end>=range[1]-EPS)break}
 return end>=range[1]-EPS?span.map(v=>v.wall):[];
}
export function windowsOverlap(a,b){
 if(a.id&&a.id===b.id)return false;
 return compatible(a,b)&&overlaps(alongRange(a,axis(a.angle)),alongRange(b,axis(a.angle)))&&overlaps([a.y,a.y+a.h],[b.y,b.y+b.h]);
}
export function aimWindow(window,host,point,walls,isFree=()=>true){
 const u=axis(host.angle),v=normal(host.angle),[lo,hi]=alongRange(host,u);
 const center=dot(point,u),plane=dot(host,v);
 // Align window centres with the existing one-metre module grid. A 1.8 m
 // panoramic insert straddles the joint of two 1 m modules.
 const cells=Math.max(1,Math.round(window.w)),first=lo+cells/2;
 const snapped=first+Math.round(center-first);
 const minY=host.y+WINDOW_VERTICAL,maxY=host.y+host.h-window.h-WINDOW_VERTICAL;
 if(maxY<minY-EPS)return null;
 const y=Math.min(maxY,Math.max(minY,host.y+Math.round((point.y-host.y-window.h/2)*4)/4));
 // Use the aimed cell first. Near a seam, try the next centred cell as
 // well, but never jump to a distant opening or bypass an occupied pane.
 const corrected=Math.max(lo+window.w/2+WINDOW_EDGE,Math.min(hi-window.w/2-WINDOW_EDGE,center));
 const choices=[...new Set([snapped,snapped-1,snapped+1,corrected,center])];
 let supported=null;
 for(const x of choices){
  if(Math.abs(x-center)>.56)continue;
  const draft={...window,x:x*u.x+plane*v.x,z:x*u.z+plane*v.z,y,angle:host.angle,d:host.d};
  if(!windowSupports(draft,walls).length)continue;
  supported??=draft;
  if(isFree(draft))return draft;
 }
 // Keep the actual blocked opening visible in red instead of hiding it or
 // moving the preview to another wall.
 return supported||{...window,x:snapped*u.x+plane*v.x,z:snapped*u.z+plane*v.z,y,angle:host.angle,d:host.d};
}

// Cut rectangles in wall-local coordinates. Multiple panes (or panes
// crossing a module seam) partition each wall without coplanar overlaps.
export function wallWindowCuts(wall,windows){
 if(!windowHostTypes.has(wall.type))return [];
 const u=axis(wall.angle),center=dot(wall,u);
 return windows.filter(w=>insertedWindowTypes.has(w.type)&&compatible(wall,w)).map(w=>{
  const [lo,hi]=alongRange(w,u);
  return {l:Math.max(-wall.w/2,lo-center),r:Math.min(wall.w/2,hi-center),b:Math.max(0,w.y-wall.y),t:Math.min(wall.h,w.y+w.h-wall.y)};
 }).filter(c=>c.r-c.l>EPS&&c.t-c.b>EPS).sort((a,b)=>a.l-b.l||a.b-b.b||a.r-b.r||a.t-b.t);
}
export const frameCutHostTypes=new Set([...modularTypes,...fenceTypes]);

// A framed opening owns the space it occupies. Cut the host in its own
// coordinates, including a perpendicular end that reaches into the jamb.
export function frameWallCuts(wall,frames){
 if(!frameCutHostTypes.has(wall.type))return [];
 const u=axis(wall.angle),v=normal(wall.angle),center=dot(wall,u),plane=dot(wall,v),cuts=[];
 for(const frame of frames){
  if(!openingTypes.has(frame.type))continue;
  const b=footprintBounds(frame),points=[{x:b.l,z:b.t},{x:b.r,z:b.b}];
  const across=points.map(p=>dot(p,v)),along=points.map(p=>dot(p,u)-center);
  if(Math.max(...across)<=plane-wall.d/2+1e-6||Math.min(...across)>=plane+wall.d/2-1e-6)continue;
  const cut={l:Math.max(-wall.w/2,Math.min(...along)),r:Math.min(wall.w/2,Math.max(...along)),b:Math.max(0,frame.y-wall.y),t:Math.min(wall.h,frame.y+frame.h-wall.y)};
  if(cut.r-cut.l<=1e-6||cut.t-cut.b<=1e-6)continue;
  // Integrated windows remain whole wall modules. Give their frames
  // clearance at a shared end, without replacing a whole solid wall.
  if(fenceTypes.has(wall.type)||frame.type==='window'||frame.type==='widewindow'){
   const edge=Math.abs(cut.l+wall.w/2)<1e-6||Math.abs(cut.r-wall.w/2)<1e-6;
   if(!edge||cut.r-cut.l>wall.w-.015||cut.r-cut.l>.22)continue;
  }
  cuts.push(cut);
 }
 return cuts;
}
export function wallRectangles(wall,cuts){
 const xs=[...new Set([-wall.w/2,wall.w/2,...cuts.flatMap(c=>[c.l,c.r])])].sort((a,b)=>a-b),out=[];
 for(let i=1;i<xs.length;i++){
  const l=xs[i-1],r=xs[i],x=(l+r)/2;
  if(r-l<1e-8)continue;
  // Merge vertical openings in each column, yielding four solid pieces for
  // one normal insert instead of subdividing the whole wall into nine cells.
  const bands=cuts.filter(c=>x>c.l&&x<c.r).sort((a,b)=>a.b-b.b);
  let y=0;
  for(const c of bands){if(c.b-y>1e-8)out.push({l,r,b:y,t:c.b});y=Math.max(y,c.t)}
  if(wall.h-y>1e-8)out.push({l,r,b:y,t:wall.h});
 }
 return out;
}
// Used to clip decorative brick faces against the very same wall rectangles.
export function clipRectangle(rect,region){
 const r={l:Math.max(rect.l,region.l),r:Math.min(rect.r,region.r),b:Math.max(rect.b,region.b),t:Math.min(rect.t,region.t)};
 return r.r-r.l>1e-7&&r.t-r.b>1e-7?r:null;
}
