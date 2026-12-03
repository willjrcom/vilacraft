import * as T from './vendor/three.module.js?v=__BUILD_ID__';

// Original, hand-authored polygonal silhouettes. Each articulated joint is
// one colored mesh; no textures, external assets, or per-animal skinning.
const assets=new Map();
let animalMaterial;
const WHITE=0xf4ece0,DARK=0x30282a,PINK=0xde9c98;
const color=(value,f=1)=>new T.Color(value).multiplyScalar(f);
const shade=(base,f)=>color(base,f).getHex();
const TAU=Math.PI*2;
const cats=new Set(['cat','blackcat','calico','pointcat','fatcat','lion']);
const dogs=new Set(['dog','blackdog','golden','mutt']);
const birds=new Set(['chicken','rooster','chick','duck']);
const water=new Set(['fish','shark','whale']);
export const ANIMAL_TYPES=Object.freeze(['dog','blackdog','cat','blackcat','rabbit','chicken','rooster','chick','duck','turtle','pig','sheep','goat','capybara','horse','cow','lion','giraffe','elephant','mammoth','whale','fish','shark','mutt','golden','calico','pointcat','fatcat']);

// Ring lofts along a prescribed axis, with flat polygonal facets, different
// cross sections for hips, ribcage, shoulder, skull, muzzle, and paws.
class Sculpt {
 constructor(dim){this.dim=dim;this.positions=[];this.colors=[]}
 tri(a,b,c,col,f=1){let rgb=color(col,f);for(const v of [a,b,c]){this.positions.push(v[0]*this.dim[0],v[1]*this.dim[1],v[2]*this.dim[2]);this.colors.push(rgb.r,rgb.g,rgb.b)}}
 quad(a,b,c,d,col,f=1){this.tri(a,b,c,col,f);this.tri(a,c,d,col,f)}
 loft(axis,rows,col,n=8){
  const at=(t,a,b)=>axis==='z'?[a,b,t]:axis==='y'?[a,t,-b]:[t,a,b];
  // rows: axis position, center A, center B, radii A/B. For Y, B=-Z.
  const rings=rows.map(([t,a,b,ra,rb])=>Array.from({length:n},(_,k)=>{const q=(k+.5)*TAU/n;return at(t,a+ra*Math.cos(q),b+rb*Math.sin(q))}));
  const paint=(i,k)=>typeof col==='function'?col(i,k,n):col;
  for(let i=0;i<rings.length-1;i++)for(let k=0;k<n;k++){
   const j=(k+1)%n;this.quad(rings[i][k],rings[i][j],rings[i+1][j],rings[i+1][k],paint(i,k),.94+.09*((i*7+k*3)%5)/4);
  }
  for(const i of [0,rows.length-1]){const center=at(...rows[i].slice(0,3));for(let k=0;k<n;k++){const a=rings[i][k],b=rings[i][(k+1)%n];this.tri(center,i===0?b:a,i===0?a:b,paint(Math.max(0,i-1),k))}}
  return this;
 }
 // A tapered faceted tube following a bent spine (tail, trunk, tusk, horn).
 tube(points,radii,col,n=6){
  const rings=points.map((p,i)=>{
   const tangent=new T.Vector3(...points[Math.min(i+1,points.length-1)]).sub(new T.Vector3(...points[Math.max(i-1,0)])).normalize();
   const ref=Math.abs(tangent.x)<.86?new T.Vector3(1,0,0):new T.Vector3(0,0,1),u=ref.cross(tangent).normalize(),v=tangent.clone().cross(u);
   const [rx,ry]=Array.isArray(radii[i])?radii[i]:[radii[i],radii[i]];
   return Array.from({length:n},(_,k)=>{const q=k*TAU/n;return new T.Vector3(...p).addScaledVector(u,Math.cos(q)*rx).addScaledVector(v,Math.sin(q)*ry).toArray()});
  });
  for(let i=0;i<rings.length-1;i++)for(let k=0;k<n;k++){const j=(k+1)%n;this.quad(rings[i][k],rings[i][j],rings[i+1][j],rings[i+1][k],typeof col==='function'?col(i,k,n):col)}
  for(const i of [0,rings.length-1])for(let k=0;k<n;k++){const a=rings[i][k],b=rings[i][(k+1)%n];this.tri(points[i],i===0?b:a,i===0?a:b,typeof col==='function'?col(i,k,n):col)}
  return this;
 }
 // Thick tapered triangular/polygonal flaps: ears, fins, beaks, wing tips.
 blade(points,thickness,col){
  const center=points.reduce((a,p)=>a.add(new T.Vector3(...p)),new T.Vector3()).multiplyScalar(1/points.length);
  const norm=new T.Vector3(...points[1]).sub(new T.Vector3(...points[0])).cross(new T.Vector3(...points[2]).sub(new T.Vector3(...points[0]))).normalize().multiplyScalar(thickness/2);
  const front=points.map(p=>new T.Vector3(...p).add(norm).toArray()),back=points.map(p=>new T.Vector3(...p).sub(norm).toArray());
  const c1=center.clone().addScaledVector(norm,.65).toArray(),c2=center.clone().addScaledVector(norm,-.65).toArray();
  for(let k=0;k<points.length;k++){const j=(k+1)%points.length;this.tri(c1,front[k],front[j],col,1.06);this.tri(c2,back[j],back[k],col,.94);this.quad(front[k],back[k],back[j],front[j],col,.88)}
  return this;
 }
 // Project the eye anchor onto the outside of the actual polygonal skull.
 surface(point,direction){
  const ray=new T.Ray(point.clone().addScaledVector(direction,4*Math.max(...this.dim)),direction.clone().negate());
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),hit=new T.Vector3();
  let nearest=Infinity,result=null;
  for(let i=0;i<this.positions.length;i+=9){
   a.fromArray(this.positions,i);b.fromArray(this.positions,i+3);c.fromArray(this.positions,i+6);
   if(ray.intersectTriangle(a,b,c,false,hit)){const d=ray.origin.distanceToSquared(hit);if(d<nearest){nearest=d;result=hit.clone()}}
  }
  return result||point;
 }
 geometry(){
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3));g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3));g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();return g;
 }
}
function template(type,w,h,d,coat,accent,legacy){
 const dim=[w,h,d],root=new T.Group(),rig=new T.Group();rig.name='rig';root.add(rig);
 const head=new T.Group(),tail=new T.Group();head.name='head';tail.name='tail';rig.add(head,tail);
 const geometries=[],sketch=()=>new Sculpt(dim),mount=(parent,s,name)=>{
  if(!s.positions.length)return null;
  const geometry=s.geometry();geometries.push(geometry);
  animalMaterial??=new T.MeshStandardMaterial({vertexColors:true,roughness:.95,metalness:0,flatShading:true});
  const mesh=new T.Mesh(geometry,animalMaterial);mesh.name=name;mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
 };
 const place=(parent,name,x,y,z)=>{const g=new T.Group();g.name=name;g.position.set(x*w,y*h,z*d);parent.add(g);return g};
 const cat=cats.has(type),dog=dogs.has(type),gold=type==='golden',fat=type==='fatcat',point=type==='pointcat',bird=birds.has(type),aqua=water.has(type),giant=type==='elephant'||type==='mammoth',giraffe=type==='giraffe',horse=type==='horse',cow=type==='cow',pig=type==='pig',sheep=type==='sheep',lion=type==='lion',rabbit=type==='rabbit',turtle=type==='turtle',rooster=type==='rooster',chick=type==='chick',hen=type==='chicken'||rooster,goat=type==='goat',capy=type==='capybara';
 const dark=shade(coat,.55),light=accent??shade(coat,1.18),muzzle=point?light:dog?light:pig?PINK:giant?coat:shade(coat,1.17);
 // Eye pairs are separate movable groups: blink, close, or show the existing
 // cartoon X expression. Thin prismatic eyes sit on the actual head surface.
 const eyes=(parent,skull,x,y,z,size,iris=0x5e4734,sideFacing=.35)=>{
  const ey=size*w/h*.76,depth=size*w/d*.28;
  for(const sign of [-1,1]){
   const yaw=sign*sideFacing,dir=new T.Vector3(Math.sin(yaw),0,Math.cos(yaw));
   const anchor=skull.surface(new T.Vector3(sign*x*w,y*h,z*d),dir).addScaledVector(dir,size*w*.12);
   const eye=place(parent,'eye'+sign,anchor.x/w,anchor.y/h,anchor.z/d);eye.rotation.y=yaw;
   const b=sketch();
   b.loft('z',[[-depth*.18,0,0,size,ey],[depth*.60,0,0,size*.92,ey*.88],[depth,0,0,size*.70,ey*.69]],DARK,8);
   b.loft('z',[[depth*.92,0,0,size*.70,ey*.73],[depth*1.43,0,0,size*.62,ey*.65]],iris,8);
   const pupil=cat&&!lion?.31:.47;
   b.loft('z',[[depth*1.40,0,0,size*pupil,ey*.61],[depth*1.64,0,0,size*pupil*.82,ey*.54]],0x171719,6);
   b.loft('z',[[depth*1.65,-sign*size*.22,ey*.26,size*.19,ey*.20],[depth*1.78,-sign*size*.22,ey*.26,size*.14,ey*.15]],0xffffff,5);mount(eye,b,'iris');
   const cross=place(parent,'cross'+sign,anchor.x/w,anchor.y/h,anchor.z/d);cross.rotation.y=yaw;cross.visible=false;
   const c=sketch(),sx=size*1.22,sy=ey*1.22;c.loft('z',[[0,0,0,sx,sy],[depth,0,0,sx,sy]],WHITE,6);
   for(const tilt of [-1,1])c.blade([[-sx*.69,-tilt*sy*.48,depth*1.1],[sx*.69,tilt*sy*.48,depth*1.1],[sx*.55,tilt*sy*.75,depth*1.1],[-sx*.82,-tilt*sy*.24,depth*1.1]],depth*.3,DARK);
   mount(cross,c,'cross-mark');
  }
 };
 if(aqua){
  const whale=type==='whale',shark=type==='shark',body=sketch();
  body.loft('z',[[-.36,0,.50,.09,.12],[-.25,0,.52,.26,.24],[0,0,.54,whale?.45:.40,whale?.36:.29],[.24,0,.52,whale?.40:.32,.24],[.38,0,.49,.22,.14]],(i,k,n)=>k>=n/2?WHITE:coat,10);
  if(!whale)body.blade([[0,.75,-.15],[0,.99,-.12],[0,.77,.04]],.075,dark);
  else body.blade([[0,.71,-.19],[0,.84,-.26],[0,.72,-.01]],.06,coat);
  mount(rig,body,'streamlined-body');
  head.position.set(0,.52*h,.25*d);
  const skull=sketch();skull.loft('z',[[-.04,0,0,whale?.39:.30,.22],[.13,0,-.02,whale?.27:.15,.14],[.23,0,-.06,shark?.055:.11,.055]],(i,k,n)=>k>=n/2?WHITE:coat,8);
  if(shark)skull.blade([[-.14,-.06,.13],[0,-.115,.18],[.14,-.06,.13],[0,-.095,.20]],.014,DARK);
  mount(head,skull,'face');eyes(head,skull,whale?.27:.19,.06,.06,.053,0x65503a,1.04);
  tail.position.set(0,.50*h,-.32*d);const t=sketch();t.loft('z',[[-.12,0,0,.045,.067],[.01,0,0,.12,.12]],coat,6);
  if(whale){for(const s of [-1,1])t.blade([[0,0,-.10],[s*.46,.02,-.13],[s*.36,-.02,-.02],[s*.12,0,.035]],.045,coat)}
  else {t.blade([[0,0,-.09],[0,.34,-.17],[0,.14,-.015],[0,0,.035],[0,-.29,-.16],[0,-.11,-.014]],.042,dark)}
  mount(tail,t,'tail-fin');
  for(const s of [-1,1]){const fin=place(rig,'fin'+s,s*.25,.42,.06);const b=sketch();b.blade([[0,0,0],[s*.23,-.10,-.15],[s*.14,-.035,.09]],.04,coat);mount(fin,b,'pectoral-fin')}
  return {root,geometries};
 }
 const legY=legacy?.36/h:giraffe?.37:horse?.44:cow?.39:giant?.35:bird?.22:goat?.38:capy?.24:rabbit?.28:turtle?.13:cat?.39:dog?.38:pig?.29:sheep?.36:.37;
 const cy=turtle?.30:bird?.47:capy?.48:giraffe?.50:giant?.55:horse?.62:cow?.58:rabbit?.47:cat?.53:dog?.52:.54;
 const ry=turtle?.18:bird?.27:giraffe?.14:giant?.26:horse?.20:cow?.23:fat?.25:capy?.265:goat?.20:rabbit?.21:pig?.25:sheep?.25:cat?.19:.21;
 const width=turtle?.43:giant?.43:fat?.45:bird?.38:capy?.43:goat?.34:cat?.34:dog?.37:horse?.38:.41;
 const hy=legacy?(cat?.63:.69)/h:giraffe?.89:horse?.82:giant?.73:bird?(chick?.69:.77):goat?.76:capy?.63:rabbit?.63:turtle?.35:pig?.64:sheep?.73:cat?.76:.73;
 const hz=turtle?.33:bird?.22:capy?.31:giraffe?.29:horse?.28:giant?.32:rabbit?.25:.29;
 const paint=(i,k,n)=>{
  if(type==='calico'&&((i===1&&k<3)||(i===3&&k>4)))return (i+k)%2?0x3d332d:0xc38954;
  if(cow&&((i===1&&k<3)||(i===3&&k>4)||(i===2&&k===7)))return 0x514843;
  if(giraffe&&(i+k*3)%5===0)return 0x9f6a38;
  if(sheep)return (i+k)%4===0?shade(coat,.83):coat;
  if(gold&&k>=n/2&&i>=2)return light;
  if(rooster&&i>=2&&k<4)return 0xc17a37;
  if(goat&&i===0)return shade(coat,.8);
  return coat;
 };
 const body=sketch();body.loft('z',[[-.34,0,cy,width*.58,ry*.64],[-.25,0,cy+.01,width*.94,ry*.94],[-.04,0,cy,width*(fat?1:.83),ry*(fat?1:.86)],[.17,0,cy+.015,width,ry],[.30,0,cy+.025,width*.72,ry*.79]],paint,sheep?10:8);
 if(turtle){
  body.loft('z',[[-.37,0,.34,.22,.08],[-.28,0,.42,.41,.20],[.03,0,.46,.48,.23],[.27,0,.37,.39,.17],[.35,0,.32,.19,.08]],(i,k)=>k<4?(i+k)%3===0?0x536d39:coat:0x9d9965,8);
 }
 if(giraffe||horse||bird||giant){
  const neck=sketch(),nw=giraffe?.16:horse?.25:bird?.18:.36;
  neck.tube([[0,cy+.03,.20],[0,(cy+hy)/2,.28],[0,hy-.025,hz]],[ [nw,.11],[nw*.76,.075],[nw*.66,.065]],giraffe?(i,k)=>k%3===0?0x976338:coat:coat,8);
  // A continuous mane following the neck and withers.
  if(horse)neck.blade([[0,hy+.07,hz-.06],[0,hy-.10,hz-.15],[0,cy+.15,.02],[0,cy+.08,.16]],.055,dark);
  body.positions.push(...neck.positions);body.colors.push(...neck.colors);
 }
 if(sheep){ // Faceted fleece edge, integrated into the body mesh.
  for(const side of [-1,1])for(const z of [-.24,-.08,.08,.24])body.loft('x',[[side<0?-.44:.28,cy,z,.075,.095],[side<0?-.30:.44,cy+.015,z,.13,.12]],coat,5);
 }
 if(type==='mutt'||gold)for(const side of [-1,1]){
  for(let k=0;k<3;k++){const z=.03+k*.075;body.blade([[side*.23,cy+.075,z-.065],[side*.33,cy+.02,z],[side*.23,cy-.085,z+.045]],.05,shade(coat,.94+k*.035))}
  if(gold)body.blade([[0,cy+.15,.29],[side*.17,cy-.01,.29],[0,cy-.14,.37]],.07,light);
 }
 mount(rig,body,'shaped-torso');
 head.position.set(0,hy*h,hz*d);const face=sketch(),hw=giant?.30:bird?(chick?.29:.23):turtle?.20:lion?.39:cat?.37:rabbit?.30:goat?.26:capy?.34:horse?.27:cow?.30:.31;
 const fh=bird?(chick?.19:.15):giant?.17:lion?.185:cat?.155:horse?.15:rabbit?.16:turtle?.13:capy?.19:.15;
 // Angled stop, broad cheekbones and tapered muzzle instead of a sphere.
 const skullRows=lion?[[-.12,0,.01,hw*.63,fh*.66],[-.055,0,.025,hw*.92,fh],[.035,0,.02,hw,fh*.97],[.105,0,.005,hw*.79,fh*.76],[.15,0,-.03,hw*.55,fh*.52]]:[[-.10,0,.015,hw*.65,fh*.74],[-.04,0,.025,hw,fh],[.07,0,.015,hw*.88,fh*.83],[.12,0,-.035,hw*.56,fh*.50]];
 const skullColor=type==='calico'?(i,k)=>k<2?0x4a3a32:k>3&&k<6?0xc88c52:coat:point?light:rooster?0xc77b37:coat;
 const skull=sketch();skull.loft('z',skullRows,skullColor,10);
 face.positions.push(...skull.positions);face.colors.push(...skull.colors);
 if(type==='mutt')for(const side of [-1,1])for(let k=0;k<3;k++)face.blade([[side*(hw*.70),fh*.40-k*.055,.05],[side*(hw+.055),fh*.48-k*.065,.095],[side*hw*.64,fh*.18-k*.06,.115]],.04,dark);
 if(lion){
  const mane=sketch();
  // Frame the face from behind, rather than covering the brow and eyes.
  mane.loft('z',[[-.29,0,-.09,.27,.19],[-.19,0,-.045,.44,.27],[-.085,0,-.045,.48,.30],[-.015,0,-.025,.43,.265],[.035,0,-.015,.35,.22]],(i,k)=>shade(0x8b552d,.83+.09*(k%4)),10);
  for(const sign of [-1,1]){
   for(let k=0;k<2;k++){const y=.10-k*.16,x=.36+(k===1?.05:0);mane.blade([[sign*x,y,-.12],[sign*(x+.105),y-.07,-.06],[sign*(x-.04),y-.15,.01]],.075,shade(0x956036,1-k*.08))}
   mane.blade([[sign*.16,-.13,-.11],[sign*.24,-.34,-.06],[sign*.06,-.27,.01]],.09,0x754627);
  }
  mount(head,mane,'mane');
 }
 if(bird){
  const duck=type==='duck',beak=chick?0xe8a23b:duck?0xe2ab44:0xcb8730;
  face.loft('z',[[.085,0,-.023,duck?.145:.10,.042],[.17,0,-.035,duck?.16:.058,.032],[.235,0,-.044,duck?.10:.012,.009]],beak,7);
  face.loft('z',[[.09,0,-.074,duck?.13:.083,.020],[.176,0,-.073,duck?.13:.038,.012],[.225,0,-.058,.014,.006]],shade(beak,.79),6);
  if(hen){
   const crest=rooster?.285:.21;
   face.blade([[-.035,.12,-.085],[0,crest*.87,-.07],[0,.16,-.024],[0,crest,.005],[0,.17,.038],[0,crest*.82,.085],[.035,.12,.115]],.055,0xc43832);
   for(const sign of [-1,1])face.loft('y',[[-.21,sign*.035,-.085,.025,.022],[-.14,sign*.041,-.095,.051,.045],[-.065,sign*.039,-.095,.04,.035]],0xbc3830,6);
  }
 }else if(lion){
  const cream=0xe2bf87;
  for(const sign of [-1,1]){
   face.loft('z',[[.09,sign*.115,-.073,.147,.086],[.155,sign*.115,-.081,.143,.079],[.205,sign*.087,-.08,.092,.055]],cream,8);
   for(let k=0;k<3;k++){const x=sign*(.104+k*.029),y=-.075-k*.011;face.quad([x-.009,y,.211],[x,y-.007,.211],[x+.009,y,.211],[x,y+.007,.211],0x664535)}
   face.blade([[sign*.036,-.126,.208],[sign*.16,-.125,.173],[sign*.114,-.145,.181]],.008,0x54362b);
   const ear=place(head,'ear'+sign,sign*.29,.145,-.018),b=sketch();
   b.loft('z',[[-.035,0,0,.07,.065],[.012,0,.02,.115,.11],[.06,0,.016,.085,.082]],coat,8);
   b.loft('z',[[.052,0,.018,.061,.057],[.072,0,.017,.045,.043]],0x885943,6);mount(ear,b,'rounded-ear');
  }
  face.loft('z',[[.115,0,-.13,.17,.052],[.177,0,-.137,.135,.043],[.205,0,-.132,.091,.026]],shade(cream,.89),8);
  face.blade([[-.098,-.042,.202],[.098,-.042,.202],[.06,-.091,.228],[0,-.116,.229],[-.06,-.091,.228]],.023,0x49312b);
  face.blade([[-.016,-.10,.226],[.016,-.10,.226],[.011,-.142,.211],[-.011,-.142,.211]],.008,0x5c392c);
 }else if(giant){
  for(const s of [-1,1]){
   const ear=place(head,'ear'+s,s*.24,.015,-.04),b=sketch();b.blade([[0,.12,0],[s*.20,.16,-.035],[s*.23,-.045,-.05],[s*.12,-.165,.01],[0,-.09,.025]],.062,type==='mammoth'?0x9f8068:shade(coat,1.18));mount(ear,b,'broad-ear');
   const tusk=sketch();tusk.tube([[s*.145,-.065,.09],[s*.19,-.15,.16],[s*.18,-.11,.25],[s*.13,-.06,.30]],[.048,.038,.025,.004],WHITE);face.positions.push(...tusk.positions);face.colors.push(...tusk.colors);
  }
  const trunk=place(head,'trunk',0,-.06,.12),b=sketch();b.tube([[0,0,0],[0,-.16,.035],[0,-.30,.085],[0,-.39,.13],[0,-.35,.19]],[[.11,.07],[.09,.06],[.065,.045],[.05,.035],[.036,.026]],coat,7);mount(trunk,b,'bent-trunk');
 }else{
  const long=horse||cow||goat,sz=long?.13:dog?.11:capy?.13:cat?.045:pig?.08:turtle?.06:.07;
  face.loft('z',[[.08,0,-.045,hw*.58,fh*.56],[.12+sz*.5,0,-.06,hw*(pig?.72:capy?.68:.46),fh*.43],[.12+sz,0,-.055,hw*(pig?.56:capy?.57:.39),fh*.34]],muzzle,7);
  const tip=.126+sz,nose=pig?0xb77378:cat&&!point&&!fat?0xb47e78:0x33282a;
  face.loft('z',[[tip-.01,0,-.045,hw*(pig?.40:.22),fh*.22],[tip+.012,0,-.04,hw*(pig?.36:.17),fh*.16]],nose,6);
  if(!pig){
   const jaw=shade(muzzle,.88);
   face.loft('z',[[.10,0,-fh*.43,hw*.43,fh*.31],[.12+sz*.60,0,-fh*.64,hw*.39,fh*.26],[tip-.008,0,-fh*.66,hw*.26,fh*.16]],jaw,7);
   for(const sign of [-1,1])face.blade([[sign*hw*.12,-fh*.66,tip+.003],[sign*hw*.40,-fh*.58,.12+sz*.52],[sign*hw*.31,-fh*.73,.12+sz*.55]],.008,shade(coat,.45));
  }
  if(goat){
   for(const sign of [-1,1])face.tube([[sign*.14,.105,-.035],[sign*.17,.22,-.075],[sign*.15,.29,-.15],[sign*.11,.27,-.20]],[.045,.035,.021,.004],0x9e8870,6);
   face.blade([[-.095,-.12,.15],[.095,-.12,.15],[.035,-.28,.15],[-.03,-.28,.15]],.065,shade(coat,.83));
  }
  if(pig)for(const s of [-1,1])face.loft('z',[[tip+.012,s*.045,-.04,.018,.015],[tip+.014,s*.045,-.04,.013,.012]],DARK,5);
  if(!turtle)for(const s of [-1,1]){
   const ear=place(head,'ear'+s,s*hw*.70,fh*.62,-.03),b=sketch(),pointed=cat&&!lion||horse;
   if(rabbit)b.blade([[0,-.03,0],[s*.07,.08,-.015],[s*.06,.34,-.035],[-s*.045,.39,-.005],[-s*.08,.14,.012]],.062,coat);
   else if(pointed)b.blade([[-s*.11,-.025,.04],[s*.12,-.025,.03],[s*.085,cat?.19:.115,-.025]],.075,point?light:coat);
   else if(capy)b.loft('z',[[-.04,0,0,.045,.035],[.005,0,.018,.08,.07],[.04,0,.015,.061,.055]],coat,7);
   else if(goat)b.blade([[0,0,0],[s*.20,.055,-.015],[s*.19,-.055,.028],[0,-.046,.035]],.045,shade(coat,.85));
   else if(dog)b.blade([[0,.045,-.04],[s*.14,.03,-.015],[s*.14,-.16,.055],[s*.045,-.19,.07],[-s*.035,-.065,.045]],.085,gold?0xb77938:dark);
   else b.blade([[0,0,0],[s*.18,.09,-.035],[s*.16,-.035,.035],[0,-.06,.05]],.063,coat);
   if(pointed||rabbit)b.blade([[0,.015,.083],[s*.055,.015,.079],[s*.047,rabbit?.27:.12,.027]],.012,point?shade(light,.83):PINK);
   mount(ear,b,'ear-mesh');
  }
  if(cow||giraffe)for(const s of [-1,1])face.tube([[s*.13,.10,-.04],[s*.15,.18,-.045],[s*.17,.22,-.04]],[.038,.026,.012],giraffe?dark:WHITE,5);
  if(cat&&!lion){ // Small whisker strokes in the same face mesh.
   for(const s of [-1,1])for(let k=0;k<2;k++)face.blade([[s*.11,-.065+k*.027,.15],[s*(hw+.07),-.08+k*.07,.115],[s*(hw+.07),-.074+k*.07,.115]],.006,shade(coat,.58));
  }
 }
 mount(head,face,'faceted-face');
 eyes(head,skull,hw*(lion?.49:cat?.61:.71),fh*(lion?.36:.31),lion?.10:.055,lion?.066:cat?.054:bird?.068:giant?.056:.055,point?0x8ac6dc:fat?0xc6bb72:lion?0xb88b45:cat?0x8ca567:bird?0x946b3d:0x886441,lion?.34:cat?.48:bird?1.18:giant?1.03:.92);
 const tailY=cy+.02;tail.position.set(0,tailY*h,-.30*d);
 const t=sketch();
 if(rooster){
  for(const sign of [-1,0,1])t.tube([[sign*.08,.015,0],[sign*.13,.20,-.075],[sign*.17,.33,-.15],[sign*.18,.30,-.27],[sign*.16,.16,-.34]],[.055,.068,.058,.035,.003],sign===0?0x25483e:0x3a6150,6);
 }else if(bird){
  for(const sign of [-1,0,1])t.blade([[sign*.035,-.025,.01],[sign*.16,chick?.09:.23,-.12],[sign*.12,chick?.12:.27,-.20],[sign*.03,.015,-.09]],.055,shade(coat,.86+sign*.05));
 }else if(capy)t.loft('z',[[-.035,0,0,.025,.025],[.02,0,0,.065,.065]],coat,5);
 else if(goat)t.tube([[0,0,0],[0,.09,-.055],[0,.19,-.085]],[.065,.048,.012],coat,6);
 else if(rabbit)t.loft('z',[[-.14,0,.07,.055,.065],[-.075,0,.035,.15,.10],[.02,0,0,.11,.09]],WHITE,6);
 else if(turtle)t.tube([[0,0,0],[0,-.04,-.09],[0,-.05,-.16]],[.055,.036,.005],coat,5);
 else{
  const thick=gold?.115:horse?.115:cat?.07:.055;
  t.tube([[0,0,0],[0,cat?.15:.10,-.06],[0,cat?.31:horse?-.14:.14,-.125],[0,cat?.37:horse?-.34:lion?.12:.19,-.18]],[thick,thick*.84,thick*.67,thick*(horse?.65:.28)],point?light:horse?dark:coat,6);
  if(lion)t.tube([[0,.33,-.166],[0,.37,-.18],[0,.40,-.19]],[.028,.065,.015],dark,6);
 }
 mount(tail,t,'articulated-tail');
 if(bird)for(const s of [-1,1]){
  const wing=place(rig,'wing'+s,s*.29,cy,.025),b=sketch();b.blade([[0,.14,.16],[s*.11,.075,.02],[s*.03,-.11,-.29],[-s*.045,-.15,-.07],[0,-.02,.18]],.08,shade(coat,.87));mount(wing,b,'folded-wing');
 }
 const spread=legacy&&fat?.15/w:giant?.27:cat?.23:bird?.18:.27;
 for(const side of [-1,1])for(const front of bird?[true]:[false,true]){
  if(gold&&front&&side===1)continue;
  const z=bird?0:front?.185:-.22,name='leg'+side+'_'+Number(front),leg=place(rig,name,side*spread,legY,z),knee=place(leg,'knee'+side+'_'+Number(front),0,-legY*.52,front?-.018:.035);
  const thick=giant?.145:horse||giraffe||goat?.080:turtle?.105:bird?.046:capy?.12:fat?.115:cat?.095:.105,foot=giant?coat:bird?0xd79c42:horse||cow||giraffe||goat?DARK:point?light:shade(coat,.76),fur=bird?0xd79c42:point?light:coat;
  const upper=sketch();upper.loft('y',[[-legY*.60,0,front?.018:-.035,thick*.66,thick*.39],[-legY*.30,0,0,thick*.89,thick*.58],[.095,0,0,thick*1.14,thick*.78]],fur,6);mount(leg,upper,'thigh');
  const lower=sketch();lower.loft('y',[[-legY*.48,0,-.022,thick*.89,thick*.95],[-legY*.37,0,-.01,thick*.76,thick*.51],[.025,0,0,thick*.65,thick*.42]],fur,6);
  const footBase=-legY*.48,footLength=bird?.105:thick*.95;
  if(bird){
   for(const sx of [-1,0,1])lower.tube([[0,footBase+.026,-.02],[sx*.032,footBase+.021,.06],[sx*.069,footBase+.015,.13-Math.abs(sx)*.025]],[.023,.017,.007],foot,5);
   lower.tube([[0,footBase+.03,-.01],[0,footBase+.016,-.075]],[.022,.008],foot,5);
  }else lower.loft('z',[[-.055,0,footBase+.035,thick*.72,.045],[.045,0,footBase+.035,thick*.92,.044],[footLength,0,footBase+.022,thick*.79,.026]],foot,6);
  if(fat){for(const sx of [-1,0,1])lower.loft('y',[[footBase-.012,sx*thick*.48,-.054,thick*.15,.022],[footBase, sx*thick*.48,-.054,thick*.20,.026]],0x72696b,5)}
  mount(knee,lower,'ankle-paw');
 }
 return {root,geometries};
}

// Fold the legs into a natural crouch. Compute the vertical support once
// per shared template, not by traversing meshes on every animated frame.
const restHip=front=>front?-1.20:1.24,restKnee=front=>front?-.78:.78;
function restSupport(rig){
 const legs=[];rig.traverse(o=>{const m=o.name.match(/^leg(-?1)_(0|1)$/);if(m)legs.push({o,knee:o.getObjectByName('knee'+m[1]+'_'+m[2]),side:Number(m[1]),front:m[2]==='1'})});
 const hull=new T.Box3(),bounds=new T.Box3(),offsets=[];
 for(let i=0;i<=8;i++){const b=i/8;for(const l of legs){l.o.rotation.x=restHip(l.front)*b;l.o.rotation.z=l.side*.22*b;l.knee.rotation.x=restKnee(l.front)*b}
  rig.updateMatrixWorld(true);hull.makeEmpty();rig.traverseVisible(o=>{if(o.isMesh)hull.union(bounds.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld))});offsets.push(-hull.min.y);
 }
 for(const l of legs){l.o.rotation.set(0,0,0);l.knee.rotation.set(0,0,0)}rig.updateMatrixWorld(true);
 return offsets.map(v=>v-offsets[0]);
}
export function createAnimalModel(type,{w,h,d,color:coat,accent,legacy=false,ghost=false}){
 if(!ANIMAL_TYPES.includes(type))throw new Error('Modelo animal desconhecido: '+type);
 const key=JSON.stringify([type,w,h,d,coat,accent,legacy]);let asset=assets.get(key);
 if(!asset){
  asset={...template(type,w,h,d,coat,accent,legacy),refs:0};
  asset.restOffsets=restSupport(asset.root.getObjectByName('rig'));
  if(!legacy){
   const root=asset.root,rig=root.getObjectByName('rig'),box=new T.Box3().setFromObject(root),span=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3());
   const fit=new T.Group();fit.name='size-fit';root.add(fit);fit.add(rig);
   fit.scale.setScalar(Math.min(1,w/span.x,h/span.y,d/span.z));
   fit.position.set(-center.x*fit.scale.x,-box.min.y*fit.scale.y,-center.z*fit.scale.z);
  }
  assets.set(key,asset);
 }
 asset.refs++;
 const group=asset.root.clone(true);group.userData.animalAsset=key;
 const rig=group.getObjectByName('rig'),head=group.getObjectByName('head'),tail=group.getObjectByName('tail'),legs=[],eyes=[],normalEyes=[],crossEyes=[],ears=[],fins=[],wings=[];
 group.traverse(o=>{
  const m=o.name.match(/^leg(-?1)_(0|1)$/);if(m){const side=Number(m[1]),front=m[2]==='1';legs.push({pivot:o,knee:o.getObjectByName('knee'+side+'_'+Number(front)),side,front,phase:(front?0:Math.PI)+(side===1?Math.PI:0),baseY:o.position.y,baseX:o.position.x})}
  if(/^eye-?1$/.test(o.name)){o.userData.eyeY=o.scale.y;eyes.push(o);normalEyes.push(o)}
  if(/^cross-?1$/.test(o.name))crossEyes.push(o);
  if(/^ear-?1$/.test(o.name))ears.push(o);
  if(/^fin-?1$/.test(o.name))fins.push(o);
  if(/^wing-?1$/.test(o.name))wings.push(o);
 });
 const previewMat=ghost?new T.MeshBasicMaterial({color:0x73d9a1,transparent:true,opacity:.42,depthWrite:false}):null;
 if(ghost)group.traverse(o=>{if(o.isMesh){o.material=previewMat;o.castShadow=false;o.receiveShadow=false}});
 return {group,root:group,rig,head,tail,legs,eyes,normalEyes,crossEyes,ears,fins,wings,trunk:head.getObjectByName('trunk'),kind:type,cat:cats.has(type),dog:dogs.has(type),gold:type==='golden',aqua:water.has(type),bird:birds.has(type),size:{w,h,d},restOffsets:asset.restOffsets,previewMat,progress:0,animTime:0,motionBlend:0};
}
export function releaseAnimalModel(group){
 const key=group?.userData?.animalAsset;if(!key)return;delete group.userData.animalAsset;
 const a=assets.get(key);if(a&&--a.refs===0){for(const g of a.geometries)g.dispose();assets.delete(key)}
}
export function animalAssetStats(){return {templates:assets.size,geometries:[...assets.values()].reduce((n,a)=>n+a.geometries.length,0),references:[...assets.values()].reduce((n,a)=>n+a.refs,0)}}

// Gait and small independent articulations. Motion transitions are eased, so
// the animal doesn't snap into the walk animation or abruptly stop wagging.
export function animateAnimalRig(a,dt,{moving=false,speed=.7,swimming=false,resting=false,sniffing=false,alert=false,looking=null,remote=false}={}){
 dt=Math.min(.1,Math.max(0,dt));const blend=1-Math.exp(-dt*10),ease=(x,y)=>x+(y-x)*blend;
 a.animTime+=dt;const time=a.animTime;
 const gaitSpeed=a.aqua?5:swimming?9:Math.min(30,4+speed*4);
 a.progress+=dt*(moving?gaitSpeed:1.7);const gait=a.progress;
 a.motionBlend=ease(a.motionBlend,moving||swimming?1:0);const f=a.motionBlend;
 const rest=resting&&!a.aqua&&!a.bird&&a.kind!=='turtle';
 a.restAmount=ease(a.restAmount||0,rest?1:0);
 const b=a.restAmount,h=a.size.h;
 for(const l of a.legs){
  const phase=gait+l.phase+(a.gold&&l.front?.35:0);
  const swing=Math.sin(phase)*(swimming?.73:alert&&speed>3?.72:a.kind==='horse'?.50:.44)*f;
  l.pivot.rotation.x=swing*(1-b)+restHip(l.front)*b;
  l.pivot.rotation.z=l.side*.22*b;
  l.pivot.position.y=l.baseY+Math.max(0,Math.cos(phase))*.021*h*f*(1-b);
  l.knee.rotation.x=((l.front?-1:1)*Math.max(0,Math.sin(phase))*.40*f)*(1-b)+restKnee(l.front)*b;
 }
 // Do not move the shared actor's world yaw/pitch; only visual joints.
 const hop=a.kind==='rabbit'&&moving?.045*Math.abs(Math.sin(gait)):0;
 const supportIndex=b*8,supportLow=Math.floor(supportIndex),support=a.restOffsets[supportLow]+(a.restOffsets[Math.min(8,supportLow+1)]-a.restOffsets[supportLow])*(supportIndex-supportLow);
 a.rig.position.y=support+(swimming?0:a.aqua?.018*Math.sin(time*2):h*(.006*Math.sin(time*2)+.012*f*Math.sin(gait*2)+hop))*(1-b);
 if(!remote)a.rig.rotation.z=ease(a.rig.rotation.z,(a.gold?-.065:0)+.022*Math.sin(gait)*f);
 const peck=a.bird&&sniffing?.16+.72*Math.pow(Math.max(0,Math.sin(time*5.7)),3):0;
 a.head.rotation.x=ease(a.head.rotation.x,swimming?-.17:sniffing?(a.bird?peck:.32):rest?.035:.028*Math.sin(time*2)+(a.bird?.12:.05)*Math.sin(gait)*f);
 a.head.rotation.y=ease(a.head.rotation.y,looking===null?Math.sin(time*.83)*(.13+(1-f)*.16):T.MathUtils.clamp(looking,-.9,.9));
 a.head.rotation.z=ease(a.head.rotation.z,alert?.09*Math.sin(time*1.13):.025*Math.sin(time*.8));
 a.tail.rotation.y=ease(a.tail.rotation.y,Math.sin(time*(a.dog?(alert?8:4):a.aqua?5:2.25))*(a.dog?(alert?.67:.39):a.aqua&&a.kind!=='whale'?.45:.23));
 a.tail.rotation.x=ease(a.tail.rotation.x,a.kind==='whale'?Math.sin(time*3.3)*.33:rest?-.82:Math.sin(time*2)*.07);
 for(let j=0;j<a.ears.length;j++){const e=a.ears[j],sign=j===0?-1:1;e.rotation.z=ease(e.rotation.z,sign*(.045*Math.sin(time*1.9)+.09*Math.pow(Math.max(0,Math.sin(time*.88+j)),12)));e.rotation.x=ease(e.rotation.x,a.dog?f*.12*Math.sin(gait+j):.035*Math.sin(time+j))}
 for(let j=0;j<a.fins.length;j++)a.fins[j].rotation.z=Math.sin(time*3+j*Math.PI)*.13;
 for(let j=0;j<a.wings.length;j++){const flutter=.22*Math.pow(Math.max(0,Math.sin(time*1.1)),18)*Math.sin(time*19);a.wings[j].rotation.z=(j===0?-1:1)*(Math.sin(gait)*f*.10+flutter)}
 if(a.trunk){a.trunk.rotation.x=ease(a.trunk.rotation.x,sniffing?.26:.09*Math.sin(time*1.45));a.trunk.rotation.z=ease(a.trunk.rotation.z,.12*Math.sin(time*.9))}
 const blink=1-.94*Math.pow(Math.max(0,Math.cos(time*1.57+(a.blinkOffset??=.8+Math.random()*5))),65);
 for(const e of a.eyes)e.scale.y=ease(e.scale.y,e.userData.eyeY*(rest?.12:blink));
}
export function resetAnimalJoints(a){
 a.motionBlend=a.restAmount=0;a.rig.position.y=0;a.rig.rotation.x=a.rig.rotation.z=0;a.head.rotation.set(0,0,0);a.tail.rotation.set(0,0,0);
 for(const l of a.legs){l.pivot.rotation.set(0,0,0);l.pivot.position.y=l.baseY;l.pivot.position.x=l.baseX;l.knee.rotation.set(0,0,0)}
 for(const e of [...a.ears,...a.fins,...a.wings])e.rotation.set(0,0,0);
 if(a.trunk)a.trunk.rotation.set(0,0,0);
 for(const e of a.eyes)e.scale.y=e.userData.eyeY;
}
