import * as T from './vendor/three.module.js?v=__BUILD_ID__';
import {WALL_STYLES,GATE_STYLES,SIGN_STYLES,frontage,signPlacement,gateMotion} from './facade.js?v=__BUILD_ID__';
const cube=new T.BoxGeometry(1,1,1),opaque=new T.MeshStandardMaterial({roughness:.8}),glass=new T.MeshStandardMaterial({roughness:.25,transparent:true,opacity:.45,depthWrite:false});
const dummy=new T.Object3D(),shade=(c,f)=>new T.Color(c).multiplyScalar(f);
function batch(group,parts,mat=opaque){
 if(!parts.length)return;
 const mesh=new T.InstancedMesh(cube,mat,parts.length);
 parts.forEach(([x,y,z,w,h,d,c],i)=>{dummy.position.set(x,y+h/2,z);dummy.scale.set(w,h,d);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);mesh.setColorAt(i,new T.Color(c))});
 mesh.castShadow=mat===opaque;mesh.receiveShadow=true;group.add(mesh);
}
export function createFacade(lot,config,special=false){
 const root=new T.Group(),front=frontage(lot,special),style=WALL_STYLES[config.wall],gate=GATE_STYLES[config.gate],h=special&&config.wall==='classic'?1.2:style.height,z=front.z,c=config.wallColor,parts=[],panes=[],solids=[];
 const put=(x,y,w,height,d=.17,color=c,depth=z)=>parts.push([x,y,depth,w,height,d,color]);
 const seg=(a,b,y,height,t=.18)=>({x1:a,z1:z,x2:b,z2:z,y,height,thickness:t,radius:t/2+.19,public:true});
 for(const [a,b] of front.spans){
  const w=b-a;if(w<.04)continue;const mid=(a+b)/2;
  solids.push(seg(a,b,0,h));
  if(['classic','modern','stone','brick','hedge'].includes(config.wall)){
   put(mid,0,w,h,.17,c);
   if(config.wall!=='hedge')put(mid,h,w,.07,.24,shade(c,1.14));
   if(config.wall==='modern')for(let i=0;i<=Math.ceil(w/2.7);i++)put(a+i*w/Math.ceil(w/2.7),0,.14,h+.08,.25,shade(c,.61));
   if(['stone','brick'].includes(config.wall)){
    const row=config.wall==='brick'?.18:.38,step=config.wall==='brick'?.42:.76;
    for(let y=row;y<h-.06;y+=row){put(mid,y,w,.018,.19,shade(c,.69));for(let x=a+step+(Math.round(y/row)%2)*step/2;x<b-.05;x+=step)put(x,y-row,.022,row,.19,shade(c,.77))}
   }
   if(config.wall==='hedge')for(let x=a+.25;x<b;x+=.45)put(x,.16,.48,h-.16,.38,shade(c,.87+.19*(Math.sin(x*8)+1)/2));
  }else{
   const base=config.wall==='metal'||config.wall==='glass'?.42:.12;
   put(mid,0,w,base,.20,shade(c,.86));
   if(config.wall==='wood'){for(let y=base+.08;y<h-.07;y+=.22)put(mid,y,w,.15,.13,c)}
   if(config.wall==='picket'||config.wall==='metal'){
    const pitch=config.wall==='picket'?.23:.18,n=Math.max(1,Math.ceil(w/pitch));
    for(let i=0;i<n;i++)put(a+(i+.5)*w/n,base,.075,h-base-.055,.08,c);
    for(const y of [base+.12,h-.20])put(mid,y,w,.065,.11,c);
   }
   const n=Math.ceil(w/1.6);
   for(let i=0;i<=n;i++)put(a+i*w/n,0,.12,h+.025,.22,shade(c,.73));
   if(config.wall==='glass')for(let i=0;i<n;i++)panes.push([a+(i+.5)*w/n,base,z,w/n-.1,h-base,.065,c]);
  }
 }
 const active=!['legacy','open'].includes(gate.kind),gh=2.1,gw=front.width-.16;
 if(!special||config.wall!=='classic'||active)for(const x of [front.left,front.right]){
  const ph=active?gh+.1:h+.07;put(x,0,.22,ph,.27,shade(c,.84));solids.push(seg(x-.11,x+.11,0,ph,.27));
 }
 batch(root,parts);batch(root,panes,glass);
 const panels=[],moving=[];
 if(active){
  const count=gate.kind==='swing'?2:1,w=gw/count;
  for(let i=0;i<count;i++){
   const pivot=new T.Group(),parts=[],gc=config.gateColor,topMount=['lift','roll'].includes(gate.kind);
   const p=(x,y,width,height,d=.10,color=gc)=>parts.push([x,y-(topMount?gh:0),0,width,height,d,color]);
   const barred=config.gate==='metal',wood=config.gate==='wood';
   if(barred){for(let j=0;j<Math.ceil(w/.15);j++)p(-w/2+(j+.5)*w/Math.ceil(w/.15),.09,.055,gh-.18);for(const y of [.07,gh-.13])p(0,y,w,.095,.12)}
   else if(wood){for(let y=.08;y<gh-.1;y+=.19)p(0,y,w-.07,.15,.11)}
   else {p(0,0,w,gh,.10);for(let y=.18;y<gh;y+=config.gate==='rolling'?.12:.34)p(0,y,w,.025,.13,shade(gc,.75))}
   for(const x of [-w/2+.035,w/2-.035])p(x,0,.07,gh,.14,shade(gc,.76));
   batch(pivot,parts);root.add(pivot);panels.push(pivot);
   const collision={public:true,thickness:.12,radius:.25};solids.push(collision);moving.push(collision);
  }
 }
 let signTexture,signMaterial,signGeometry;
 if(config.signText){
  const s=signPlacement(front,style,config.signSide),ss=SIGN_STYLES[config.signStyle],canvas=document.createElement('canvas');canvas.width=768;canvas.height=168;
  const ctx=canvas.getContext('2d');ctx.fillStyle=ss.background;ctx.fillRect(0,0,768,168);ctx.strokeStyle=ss.text;ctx.lineWidth=4;ctx.strokeRect(12,12,744,144);ctx.fillStyle=ss.text;ctx.textAlign='center';ctx.textBaseline='middle';
  let size=66;do{ctx.font='600 '+size+'px system-ui'}while(ctx.measureText(config.signText).width>692&&--size>16);ctx.fillText(config.signText,384,84,692);
  signTexture=new T.CanvasTexture(canvas);signTexture.colorSpace=T.SRGBColorSpace;
  signMaterial=new T.MeshStandardMaterial({map:signTexture,roughness:.85});signGeometry=new T.PlaneGeometry(s.w,.52);
  batch(root,[[s.x,s.y-.265,s.z-front.out*.035,s.w+.045,.53,.10,new T.Color(ss.background)]]);const mesh=new T.Mesh(signGeometry,signMaterial);mesh.position.set(s.x,s.y,s.z+front.out*.025);mesh.rotation.y=front.out===1?0:Math.PI;root.add(mesh);
 }
 let progress=0;
 function pose(){
  const values=gateMotion(gate.kind,progress,front,gh);
  values.forEach((v,i)=>{
   const p=panels[i];
   if(gate.kind==='lift'||gate.kind==='roll'){p.position.set(front.center,gh,z-front.out*.10);p.rotation.x=gate.kind==='lift'?front.out*progress*Math.PI/2:0;p.scale.y=gate.kind==='roll'?Math.max(.01,1-progress):1}
   else {p.position.set((v.x+v.x2)/2,0,(v.z+v.z2)/2);p.rotation.y=-Math.atan2(v.z2-v.z,v.x2-v.x)}
   Object.assign(moving[i],{x1:v.x,z1:v.z,x2:v.x2,z2:v.z2,y:v.y,height:v.h});
  });
 }
 pose();
 return {root,solids,front,update(agents,dt){
  if(!active)return;
  const near=agents.some(p=>p.y<2&&p.y>-.5&&Math.abs(p.x-front.center)<front.width/2+1&&Math.abs(p.z-z)<(progress>.1?3.3:2.8));
  // An approaching player may walk through the animated leaf, never the fixed posts.
  for(const leaf of moving)leaf.passable=near;
  const target=near?1:0;if(progress===target)return;
  progress+=(target-progress)*Math.min(1,dt*4.7);if(Math.abs(progress-target)<.012)progress=target;pose();
 },dispose(){root.removeFromParent();root.traverse(m=>{if(m.isInstancedMesh)m.dispose()});signTexture?.dispose();signMaterial?.dispose();signGeometry?.dispose()}};
}
