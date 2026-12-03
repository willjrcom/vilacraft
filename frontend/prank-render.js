import * as T from './vendor/three.module.js?v=__BUILD_ID__';
const up=new T.Vector3(0,0,1);
const plane=new T.PlaneGeometry(1,1),sphere=new T.SphereGeometry(1,8,6),cube=new T.BoxGeometry(1,1,1),cone=new T.ConeGeometry(1,1,7);
const textures=new Map();
function spotTexture(kind){
 if(textures.has(kind))return textures.get(kind);
 const c=document.createElement('canvas');c.width=c.height=96;const g=c.getContext('2d');
 const grad=g.createRadialGradient(48,48,3,48,48,46);grad.addColorStop(0,'rgba(255,255,255,0.95)');grad.addColorStop(.35,'rgba(255,255,255,0.82)');grad.addColorStop(.76,'rgba(255,255,255,0.22)');grad.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=grad;g.fillRect(0,0,96,96);
 if(kind==='egg'){for(let i=0;i<15;i++){let a=i*2.4,r=18+(i*13%22);g.fillStyle='rgba(255,255,255,0.85)';g.beginPath();g.ellipse(48+Math.cos(a)*r,48+Math.sin(a)*r,4+i%5,2+i%2,a,0,Math.PI*2);g.fill()}}
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;textures.set(kind,tex);return tex;
}
function mesh(g,geo,color,x,y,z,sx,sy,sz,options={}){
 const m=new T.Mesh(geo,new T.MeshBasicMaterial({color,...options}));m.position.set(x,y,z);m.scale.set(sx,sy,sz);g.add(m);return m;
}
function normalGroup(e){
 const g=new T.Group(),n=new T.Vector3(e.nx,e.ny,e.nz).normalize();g.position.set(e.x,e.y,e.z).addScaledVector(n,.012);g.quaternion.setFromUnitVectors(up,n);return g;
}
function mark(g,e){
 const egg=e.kind==='egg';
 if(e.kind==='paper'){
  for(let i=0;i<3;i++){const m=mesh(g,plane,0xf5f2e7,(i-1)*.10,(i-1)*.16,0,.65,.085,1,{side:T.DoubleSide});m.rotation.z=(i-1)*.5+.12}
 }else{
  const size=egg?.46:.29;mesh(g,plane,egg?0xffde74:e.color,0,0,0,size,size,1,{map:spotTexture(e.kind),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3});
  if(egg)mesh(g,plane,0xffac32,.015,.015,.002,.16,.16,1,{map:spotTexture('spray'),transparent:true,depthWrite:false});
 }
}
function trap(e){
 const g=new T.Group();g.position.set(e.x,e.y+.018,e.z);
 if(e.kind==='banana'){
  for(let i=0;i<3;i++){const a=i*Math.PI*2/3,m=mesh(g,cone,0xf5cf36,Math.sin(a)*.095,.055,Math.cos(a)*.095,.076,.25,.076);m.rotation.set(Math.cos(a)*1.26,0,-Math.sin(a)*1.26)}
  mesh(g,sphere,0x9b6925,0,.105,0,.045,.07,.045);
 }else if(e.kind==='cushion'){
  mesh(g,sphere,0xf28aa5,0,.07,0,.20,.065,.17);mesh(g,cube,0xe37c9a,0,.04,.18,.07,.045,.1);
 }else{
  mesh(g,cube,0x5899cf,0,.12,0,.23,.24,.23);mesh(g,cube,0xf7cd70,0,.12,0,.047,.246,.238);mesh(g,cube,0xf7cd70,0,.12,0,.238,.246,.047);mesh(g,sphere,0xf7cd70,0,.27,0,.085,.04,.06);
 }return g;
}
function projectile(e){
 const g=new T.Group(),ball=mesh(g,sphere,e.kind==='egg'?0xffeed3:e.kind==='balloon'?0x46bde8:0x7cd7ff,0,0,0,.07,.07,.07);
 const splash=new T.Group();g.add(splash);
 for(let i=0;i<9;i++){const a=i*Math.PI*2/9;mesh(splash,sphere,e.kind==='egg'?0xffd878:0x8cdefd,Math.cos(a)*.17,Math.sin(a*2)*.15,Math.sin(a)*.17,.037,.037,.037,{transparent:true,opacity:.78})}
 return {g,ball,splash};
}
function fireworks(e){
 const g=new T.Group(),particles=new T.Group();g.add(particles);
 const seed=Array.from(e.id).reduce((s,c)=>s+c.charCodeAt(0),0);
 for(let i=0;i<20;i++){const a=i*2.399,b=1-2*(i+.5)/20,r=Math.sqrt(1-b*b),p=mesh(particles,sphere,[0xff7059,0xffdc62,0x79c9ff,0xa9f591,0xe19fff][(seed+i)%5],r*Math.cos(a),b,r*Math.sin(a),.065,.065,.065,{transparent:true});p.userData.dir=p.position.clone()}
 return {g,particles};
}
export class PrankRenderer{
 constructor(scene){this.root=new T.Group();this.root.name='TemporaryPranks';scene.add(this.root);this.models=new Map();this.bursts=[]}
 remove(id){const m=this.models.get(id);if(!m)return;m.g.removeFromParent();m.g.traverse(o=>{if(o.isMesh)o.material.dispose()});this.models.delete(id)}
 clear(){for(const id of this.models.keys())this.remove(id);for(const b of this.bursts)this.removeBurst(b);this.bursts=[]}
 removeBurst(b){b.g.removeFromParent();b.g.traverse(o=>{if(o.isMesh)o.material.dispose()})}
 celebrate(x,y,z){
  if(![x,y,z].every(Number.isFinite))return;
  const b=fireworks({id:String(x)+String(z)});b.g.position.set(x,y+.25,z);b.born=performance.now();
  this.root.add(b.g);this.bursts.push(b);if(this.bursts.length>12)this.removeBurst(this.bursts.shift());
 }
 create(e){
  let model;
  if(e.kind==='fireworks')model=fireworks(e);
  else if(e.kind==='water'||e.kind==='balloon'||e.kind==='egg'){
   model=projectile(e);if(e.kind==='egg'&&e.surface){const decal=normalGroup(e);mark(decal,e);model.g.add(decal);model.decal=decal}
  }else if(['banana','cushion','surprise'].includes(e.kind))model={g:trap(e)};
  else{const g=normalGroup(e);mark(g,e);model={g}}
  this.root.add(model.g);this.models.set(e.id,model);return model;
 }
 sync(events,now,camera){
  for(let i=this.bursts.length-1;i>=0;i--){const b=this.bursts[i],t=(now-b.born)/1000;
   if(t>1.2){this.removeBurst(b);this.bursts.splice(i,1);continue}
   for(const p of b.particles.children){p.position.copy(p.userData.dir).multiplyScalar(.15+t*1.4);p.position.y+=t*.45-t*t*.9;p.material.opacity=1-t/1.2;p.scale.setScalar(.045)}
  }
  for(const id of this.models.keys())if(!events.has(id))this.remove(id);
  for(const [id,e] of events){
   // Do not keep GPU objects for distant marks; reconstruct them on approach.
   if(Math.hypot(camera.x-e.x,camera.z-e.z)>40){this.remove(id);continue}
   const elapsed=Math.max(0,(now-e.born)/1000),m=this.models.get(id)||this.create(e);
   if(m.ball){const flight=.32,t=Math.min(1,elapsed/flight);m.ball.visible=t<1;
    m.ball.position.set(T.MathUtils.lerp(e.fromX,e.x,t),T.MathUtils.lerp(e.fromY,e.y,t)+(e.kind==='water'?0:Math.sin(t*Math.PI)*.35),T.MathUtils.lerp(e.fromZ,e.z,t));
    m.splash.visible=elapsed>=flight&&elapsed<1.2;m.splash.position.set(e.x,e.y,e.z);m.splash.scale.setScalar(1+Math.max(0,elapsed-flight)*2.1);
    if(m.decal)m.decal.visible=elapsed>=flight;
   }
   if(m.particles){const t=Math.min(1,elapsed/.7);m.g.position.set(e.x,e.y+t*3.2,e.z);const expansion=Math.max(.04,Math.min(1.6,(elapsed-.65)*1.8));for(const p of m.particles.children){p.position.copy(p.userData.dir).multiplyScalar(expansion);p.position.y-=Math.max(0,elapsed-.8)*.25;p.material.opacity=Math.max(0,Math.min(1,(4-elapsed)/1.2));p.scale.setScalar(.055)}}
  }
 }
}
