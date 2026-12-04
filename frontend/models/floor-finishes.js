// Procedural geometry and matching physical parts for woodfloor, deck, tilefloor, stonefloor, path.
export default function draw({T,parts,rec,h,color,type,part}) {
 {
  if(rec.finish){part(0,0,0,1,1,1,color);return}
  part(0,0,0,1,.86,1,color);parts[parts.length-1].max.y=h;
  const woodType=type==='woodfloor'||type==='deck',rows=woodType?12:5,cols=woodType?3:type==='path'?2:5;
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){let v=new T.Color(color);v.multiplyScalar(.87+((r*37+c*17)%3)*.075);part((c+.5)/cols-.5,.86,(r+.5)/rows-.5,1/cols-.004,.14,1/rows-.004,v.getHex(),false)}return;
 }
}
