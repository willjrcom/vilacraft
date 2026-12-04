// Procedural geometry and matching physical parts for grassfloor.
export default function draw({T,g,parts,ghost,w,h,d,color,part,skin,skinBase,material}) {
 {
  if(ghost){part(0,0,0,1,1,1,color);return}
  const geo=new T.BoxGeometry(w,skin,d),uv=geo.attributes.uv,period=2.6;
  for(let k=8;k<12;k++)uv.setXY(k,(uv.getX(k)-.5)*w/period, (uv.getY(k)-.5)*d/period);
  uv.needsUpdate=true;
  const side=material(0x61894c,null),top=material(0x61894c,'grass'),m=new T.Mesh(geo,[side,side,top,side,side,side]);
  m.position.y=skinBase+skin/2;m.receiveShadow=true;m.castShadow=false;g.add(m);g.userData.grassGeometry=geo;
  parts.push({min:new T.Vector3(-w/2,skinBase,-d/2),max:new T.Vector3(w/2,h,d/2)});return;
 }
}
