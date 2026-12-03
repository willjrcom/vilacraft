// Closed pitched-roof solids. Both ends, both slopes and the underside are
// part of the same mesh; the footprint never extends outside the saved item.
export function roofPrism(type,w,h,d){
 const polygon=type==='gable'?[[-w/2,0],[w/2,0],[0,h]]:[[-w/2,0],[w/2,0],[w/2,h]];
 const positions=[],uvs=[];
 const at=(p,z)=>[p[0],p[1],z];
 function tri(a,b,c,ta,tb,tc){positions.push(...a,...b,...c);uvs.push(...ta,...tb,...tc)}
 const capUV=p=>[p[0]/w+.5,p[1]/h];
 for(let i=1;i<polygon.length-1;i++){
  const [a,b,c]=[polygon[0],polygon[i],polygon[i+1]];
  tri(at(a,d/2),at(b,d/2),at(c,d/2),capUV(a),capUV(b),capUV(c));
  tri(at(a,-d/2),at(c,-d/2),at(b,-d/2),capUV(a),capUV(c),capUV(b));
 }
 for(let i=0;i<polygon.length;i++){
  const a=polygon[i],b=polygon[(i+1)%polygon.length],ab=at(a,-d/2),bb=at(b,-d/2),bf=at(b,d/2),af=at(a,d/2);
  // Outward winding for a counter-clockwise cross section.
  tri(ab,bb,bf,[0,0],[1,0],[1,1]);tri(ab,bf,af,[0,0],[1,1],[0,1]);
 }
 // Collision boxes approximate the closed profile, not just the roof skin.
 // A fixed count keeps collision cost independent of the module dimensions.
 const heightAt=x=>type==='gable'?h*(1-Math.abs(2*x/w)):h*(x/w+.5);
 const strips=[],n=24;
 for(let i=0;i<n;i++){
  const x0=-w/2+w*i/n,x1=-w/2+w*(i+1)/n;
  strips.push({min:[x0,0,-d/2],max:[x1,Math.max(heightAt(x0),heightAt(x1)),d/2]});
 }
 return {positions,uvs,strips};
}
