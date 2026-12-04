// Procedural geometry and matching physical parts for sign, signlarge.
export default function draw({color,type,wood,part}) {
 {
  for(const x of type==='sign'?[0]:[-.34,.34])part(x,0,0,type==='sign'?.10:.065,.63,.64,wood);
  part(0,.60,0,1,.36,.60,color);
  for(const y of [.60,.94])part(0,y,0,1,.02,.65,wood,false);
  return;
 }
}
