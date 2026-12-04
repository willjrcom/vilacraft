// Procedural geometry and matching physical parts for windowinsert, widewindowinsert.
export default function draw({ghost,w,h,color,part}) {
 {
  if(ghost){part(0,0,0,1,1,1.10,color);return}
  const fw=Math.min(.045/w,.12),fh=Math.min(.045/h,.12);
  for(const sign of [-1,1])part(sign*(.5-fw/2),0,0,fw,1,1,color);
  for(const y of [0,1-fh])part(0,y,0,1-2*fw,fh,1,color);
  part(0,fh,0,1-2*fw,1-2*fh,.20,color,true,true);
  part(0,fh,0,fw,1-2*fh,.76,color);return;
 }
}
