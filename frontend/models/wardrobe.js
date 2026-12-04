// Procedural geometry and matching physical parts for wardrobe, night.
export default function draw({type,dark,part}) {
 if(type==='wallcabinet'){
  part(0,0,0,1,1,.92);
  for(const x of [-.25,.25])part(x,.035,.472,.48,.93,.055);
  for(const x of [-.075,.075])part(x,.17,.51,.024,.23,.045,dark,false);
  return;
 }
 part(0,0,0,1,1,1);for(const x of [-.04,.04])part(x,.41,.51,.035,.12,.025,dark,false);return;
}
