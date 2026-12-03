// Shared, non-overlapping street geometry and pedestrian support.
const EPS=1e-7;
export const ROAD_TOP=.022,SIDEWALK_TOP=.067;
const rect=(l,t,r,b)=>({l,t,r,b});
const valid=r=>r.r-r.l>EPS&&r.b-r.t>EPS;
export const overlaps=(a,b)=>a.l<b.r-EPS&&a.r>b.l+EPS&&a.t<b.b-EPS&&a.b>b.t+EPS;
export const containsPoint=(r,x,z)=>x>=r.l&&x<=r.r&&z>=r.t&&z<=r.b;
const containsRect=(a,b)=>a.l<=b.l+EPS&&a.r>=b.r-EPS&&a.t<=b.t+EPS&&a.b>=b.b-EPS;
function subtract(a,b){
 if(!overlaps(a,b))return [a];
 const l=Math.max(a.l,b.l),r=Math.min(a.r,b.r),t=Math.max(a.t,b.t),bottom=Math.min(a.b,b.b);
 return [rect(a.l,a.t,l,a.b),rect(r,a.t,a.r,a.b),rect(l,a.t,r,t),rect(l,bottom,r,a.b)].filter(valid);
}
const clip=(pieces,obstacles)=>obstacles.reduce((rest,obstacle)=>rest.flatMap(p=>subtract(p,obstacle)),pieces);
const union=pieces=>pieces.reduce((out,p)=>out.concat(clip([p],out)),[]);
export function streetSurfaces(roads,coreL,coreR){
 const horizontal=roads.filter(r=>r.axis==='x'&&r.r-r.l>10),vertical=roads.filter(r=>r.axis==='z');
 const asphalt=union(roads.map(r=>rect(r.l,r.t,r.r,r.b))),walkDraft=[],curbDraft=[],jointDraft=[],dashes=[],crossings=[],crosswalks=[];
 const addCrossing=(a,axis)=>{
  if(!roads.some(r=>r.axis===axis&&containsRect(r,a))||crossings.some(r=>containsRect(r,a)))return;
  crossings.push(a);
  const low=axis==='x'?a.t:a.l,high=axis==='x'?a.b:a.r;
  const n=Math.floor((high-low-.6)/.70),start=(low+high-n*.70)/2;
  for(let i=0;i<n;i++){const s=start+i*.70+.14;
   crosswalks.push(axis==='x'?rect(a.l,s,a.r,s+.42):rect(s,a.t,s+.42,a.b));
  }
 };
 // Pedestrian crossings on each existing approach, not inside the junction.
 for(const h of horizontal)for(const v of vertical){
  if(v.r<=h.l||v.l>=h.r||v.b<h.t-EPS||v.t>h.b+EPS)continue;
  addCrossing(rect(v.l-2,h.t,v.l-.25,h.b),'x');
  addCrossing(rect(v.r+.25,h.t,v.r+2,h.b),'x');
  addCrossing(rect(v.l,h.t-2,v.r,h.t-.25),'z');
  addCrossing(rect(v.l,h.b+.25,v.r,h.b+2),'z');
 }
 for(const road of horizontal){
  const {t,b}=road;
  for(const [a,c,edge] of [[t-2,t,t],[b,b+2,b]]){
   walkDraft.push(rect(coreL,a,coreR,c));curbDraft.push(rect(coreL,edge-.07,coreR,edge+.07));
   for(let x=coreL+2;x<coreR-1;x+=4)jointDraft.push(rect(x-.009,a+.1,x+.009,c-.1));
  }
  for(let x=coreL+3;x<coreR-3;x+=5.8)dashes.push({axis:'x',...rect(x-1.45,(t+b)/2-.0525,x+1.45,(t+b)/2+.0525)});
 }
 for(const {l,r,t,b} of vertical){
  walkDraft.push(rect(l-1.875,t,l-.025,b),rect(r+.025,t,r+1.875,b));
  for(let z=t+3;z<b-2;z+=5.8)dashes.push({axis:'z',...rect((l+r)/2-.0525,z-1.45,(l+r)/2+.0525,z+1.45)});
 }
 const sidewalks=union(clip(walkDraft,asphalt));
 const curbs=union(clip(curbDraft,asphalt)),joints=union(clip(jointDraft,asphalt));
 const centerLines=dashes.filter(d=>roads.some(r=>r.axis===d.axis&&containsRect(r,d))&&
  !roads.some(r=>r.axis!==d.axis&&overlaps(d,r))&&!crossings.some(c=>overlaps(d,c)));
 return {asphalt,sidewalks,curbs,joints,centerLines,crosswalks,crossings};
}
