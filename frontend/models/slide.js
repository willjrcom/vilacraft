// Procedural geometry and matching physical parts for slide.
export default function draw({g,parts,rec,color,metal,previewMat,part,buildSlideChute}) {
 {
  buildSlideChute(g,rec,previewMat,parts);part(0,.84,-.38,.88,.045,.17,color);
  for(const x of [-.40,.40])part(x,0,-.42,.08,1,.08,metal);
  for(let i=0;i<6;i++)part(0,.13+i*.14,-.43,.70,.045,.15,metal);return;
 }
}
