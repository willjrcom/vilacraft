// Suggest exact edge/corner alignment without changing rotation or bypassing validation.
const extent=d=>{const c=Math.abs(Math.cos(d.angle)),s=Math.abs(Math.sin(d.angle));return {x:(d.w*c+d.d*s)/2,z:(d.w*s+d.d*c)/2}};
export function snapCandidates(d,neighbors,radius=.38){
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
 return out.sort((a,b)=>(a.dist-(a.aligned?.07:0))-(b.dist-(b.aligned?.07:0))).slice(0,8);
}
export function chooseSnap(d,neighbors,isValid,radius=.38){
 for(const {x,z} of snapCandidates(d,neighbors,radius)){
  const candidate={...d,x,z};if(isValid(candidate))return candidate;
 }
 return null;
}
