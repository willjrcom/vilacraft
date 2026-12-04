// Procedural geometry and matching physical parts for buildstairs, stairsconcrete, stairsmetal, stairsglass, stairsl.
export default function draw({T,g,parts,rec,ghost,w,h,d,color,type,dark,previewMat,part,unitCube,buildMaterial,stairGeometry}) {
 {
  const design=stairGeometry(rec),open=type==='stairsmetal'||type==='stairsglass',railColor=open?dark:type==='stairsconcrete'?0x586264:0x704c32;
  const metres=(x,y,z,a,b,c,col,physical=true,glass=false)=>part(x/w,y/h,z/d,a/w,b/h,c/d,col,physical,glass);
  for(const step of design.steps){
   const thickness=open?Math.min(.13,step.top):step.top;
   metres(step.x,step.top-thickness,step.z,step.w,thickness,step.d,color);
   if(open)metres(step.x,0,step.z,Math.min(step.w,.13),step.top,Math.min(step.d,.13),railColor);
  }
  for(const rail of design.rails){
   const dx=rail.bx-rail.ax,dz=rail.bz-rail.az,dy=rail.by-rail.ay,len=Math.hypot(dx,dy,dz),span=Math.hypot(dx,dz),n=Math.max(1,Math.ceil(span/.42));
   // Railing posts and, on the glass style, transparent infill panels.
   for(let i=0;i<=n;i++){const t=Math.max(.03/span,Math.min(1-.03/span,i/n));metres(rail.ax+dx*t,rail.ay+dy*t,rail.az+dz*t,.06,.86,.06,railColor)}
   if(type==='stairsglass')for(let j=0;j<n;j++){const t=(j+.5)/n;metres(rail.ax+dx*t,rail.ay+dy*t+.12,rail.az+dz*t,Math.abs(dx)/n+.035,.64,Math.abs(dz)/n+.035,color,true,true)}
   if(type!=='stairsglass')for(let j=0;j<n;j++){
    const t=(j+.5)/n,x=rail.ax+dx*t,z=rail.az+dz*t,y=rail.ay+dy*t+.42,ww=Math.abs(dx)/n+.035,dd=Math.abs(dz)/n+.035;
    parts.push({min:new T.Vector3(x-ww/2,y,z-dd/2),max:new T.Vector3(x+ww/2,y+.45,z+dd/2)});
   }
   const bar=new T.Mesh(unitCube,previewMat||buildMaterial(railColor));bar.position.set((rail.ax+rail.bx)/2,(rail.ay+rail.by)/2+.86,(rail.az+rail.bz)/2);bar.scale.set(.075,len,.075);bar.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(dx,dy,dz).normalize());bar.castShadow=!ghost;g.add(bar);
  }
  return;
 }
}
