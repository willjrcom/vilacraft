import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseStructuralSnap,modularWidth,modularPosition,splitStructuralBlock,modularTypes,BUILD_UNIT} from '../frontend/construction-snap.js';
const wall={type:'wall',x:0,z:0,y:0,w:3,d:.18,h:2.65,angle:0,color:0xabcdef};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
test('each endpoint offers straight, left and right without manually rotating',()=>{
 for(const sign of [-1,1]){
  const straight=chooseStructuralSnap({...wall,x:sign*3.1,z:.05},[wall],()=>true);
  near(straight.x,sign*3);near(straight.z,0);near(Math.sin(straight.angle),0);
  for(const side of [-1,1]){
   const corner=chooseStructuralSnap({...wall,x:sign*1.45,z:side*1.65},[wall],()=>true);
   near(corner.x,sign*1.5);near(corner.z,side*1.5);near(Math.abs(Math.sin(corner.angle)),1);
  }
 }
});
test('snap joins different structural catalog pieces in either orientation',()=>{
 for(const [type,w,d] of [['doorwood',1.2,.18],['window',2,.18],['fencewood',3,.16],['gatewood',1.25,.18]]){
  const draft={...wall,type,w,d,x:1.5+w/2+.08,z:.06};
  const p=chooseStructuralSnap(draft,[wall],()=>true,{autoFit:modularTypes.has(type)});
  near(p.x,1.5+w/2);near(p.z,0);near(p.w,w);assert.equal(p.type,type);
  const rotated={...wall,angle:Math.PI/2};
  const q=chooseStructuralSnap({...draft,x:-.04,z:-1.5-w/2-.1},[rotated],()=>true);
  near(q.x,0);near(q.z,-1.5-w/2);near(Math.abs(Math.sin(q.angle)),1);
 }
});
test('manual rotation is respected, invalid and distant candidates are rejected',()=>{
 const d={...wall,x:1.42,z:1.59};
 assert.equal(chooseStructuralSnap(d,[wall],()=>true,{autoRotate:false,radius:.3}),null);
 assert.equal(chooseStructuralSnap(d,[wall],()=>false),null);
 assert.equal(chooseStructuralSnap({...d,x:100},[wall],()=>true),null);
});
test('gap fitting makes a logical extension and does not resize fixed openings',()=>{
 for(const gap of [.25,.75,1.4,2.75]){
  const far={...wall,x:3+gap};
  const aimed={...wall,x:1.5+gap/2,z:.03};
  const p=chooseStructuralSnap(aimed,[wall,far],()=>true,{autoFit:true});
  near(p.w,gap);near(p.x,1.5+gap/2);near(p.z,0);
 }
 const door={...wall,type:'door',w:1.2,x:1.5+.75/2,z:0};
 near(chooseStructuralSnap(door,[wall,{...wall,x:3.75}],()=>true).w,1.2);
});
test('grid is anchored on wall ends, and length changes in metres',()=>{
 assert.equal(BUILD_UNIT,1);assert.equal(modularWidth(.01),1);assert.equal(modularWidth(1.38),1);assert.equal(modularWidth(20),12);
 for(const angle of [0,Math.PI/2,Math.PI,3*Math.PI/2]){
  const p=modularPosition({...wall,w:1,x:1.14,z:.63,angle});
  const along=p.x*Math.cos(angle)-p.z*Math.sin(angle)-p.w/2;near(along/BUILD_UNIT,Math.round(along/BUILD_UNIT));
 }
});
test('removing a cell preserves rotation, finish and original exterior endpoints',()=>{
 for(const angle of [0,Math.PI/2,Math.PI,3*Math.PI/2]){
  const rec={...wall,x:12,z:4,angle,finish:'wood'};
  const u={x:Math.cos(angle),z:-Math.sin(angle)};
  const pieces=splitStructuralBlock(rec,{x:rec.x+.1*u.x,z:rec.z+.1*u.z});
  assert.equal(pieces.length,2);near(pieces[0].w+pieces[1].w,2);
  for(const p of pieces){assert.equal(p.finish,'wood');assert.equal(p.angle,angle);assert.equal(p.color,rec.color)}
  near(pieces[0].x-u.x*pieces[0].w/2,rec.x-u.x*rec.w/2);near(pieces[0].z-u.z*pieces[0].w/2,rec.z-u.z*rec.w/2);
  near(pieces[1].x+u.x*pieces[1].w/2,rec.x+u.x*rec.w/2);near(pieces[1].z+u.z*pieces[1].w/2,rec.z+u.z*rec.w/2);
 }
 const legacy={...wall,w:2.4};const p=splitStructuralBlock(legacy,{x:1.19,z:0});near(p[0].w+p.slice(1).reduce((sum,r)=>sum+r.w,0),2);
 assert.equal(splitStructuralBlock({...wall,type:'door'},wall),null);
 assert.equal(splitStructuralBlock({...wall,w:1},wall),null);
});

test('canonical one-metre wall corners do not drift across a closed square',async()=>{
 const {structuralOverlap,gridOrigin}=await import('../frontend/construction-snap.js');
 const origin=gridOrigin({l:-12.06,r:12.06,t:-16.7165,b:16.683});
 const start=modularPosition({...wall,w:1,x:origin.x+.51,z:origin.z+.02},origin);
 const blocks=[start];
 const valid=p=>blocks.every(b=>!structuralOverlap(p,b));
 const targets=[{x:start.x+.5,z:start.z+.5},{x:start.x,z:start.z+1},{x:start.x-.5,z:start.z+.5}];
 for(const t of targets){
  const next=chooseStructuralSnap({...start,...t},blocks,valid,{radius:.25});
  assert.ok(next);blocks.push(next);
 }
 for(const b of blocks){
  const u={x:Math.cos(b.angle),z:-Math.sin(b.angle)};
  for(const sign of [-1,1]){const x=b.x+sign*u.x*b.w/2-origin.x,z=b.z+sign*u.z*b.w/2-origin.z;near(x,Math.round(x));near(z,Math.round(z))}
 }
});
test('fence and fixed perimeter share a residual gap with real wall face',async()=>{
 const {solidWallRecord,structuralOverlap}=await import('../frontend/construction-snap.js');
 const fence={...wall,type:'fenceranch',x:0,z:0,w:1,d:.16,h:1.2};
 const boundary=solidWallRecord({x1:1.09,x2:1.09,z1:-6,z2:6,y:0,height:1.7,thickness:.18,radius:.28,public:true});
 const result=chooseStructuralSnap({...fence,x:.77,z:.02},[fence,boundary],r=>![fence,boundary].some(n=>structuralOverlap(r,n,.004)),{autoFit:true,radius:.8});
 assert.ok(result);near(result.w,.5);near(result.x,.75);near(result.x+result.w/2,1);
});
test('rectangular modules align on both axes and cover legacy pool edges',async()=>{
 const {clipGridRect,trimFloorAtObstacle,footprintBounds}=await import('../frontend/construction-snap.js');
 const d={type:'deck',w:1,d:1,h:.2,y:-.156,x:1.11,z:2.91,angle:0};
 for(const angle of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
  const p=modularPosition({...d,angle},{x:.4,z:.2}),b=footprintBounds(p);
  near(b.l-.4,Math.round(b.l-.4));near(b.t-.2,Math.round(b.t-.2));
 }
 const p=clipGridRect({...d,x:.5,z:.5},{l:0,r:10,t:0,b:10});
 near(footprintBounds(p).l,.091);near(footprintBounds(p).t,.091);
 const f=trimFloorAtObstacle({...d,x:1,z:0},{l:1.2,r:3,t:-1,b:1},{x:1,z:0});
 near(f.w,.7);near(footprintBounds(f).r,1.2);
});
test('replacement cuts exact floor footprint and preserves the old finish',async()=>{
 const {subtractFloor,splitFloorBlock,structuralOverlap}=await import('../frontend/construction-snap.js');
 const old={type:'deck',id:'old',x:0,z:0,y:-.156,w:3,d:3,h:.2,angle:Math.PI/2,color:0xabcdef,finish:'oak'};
 const cut={...old,w:1,d:1,type:'tilefloor',angle:0};
 const rest=subtractFloor(old,cut);assert.equal(rest.length,4);
 near(rest.reduce((sum,r)=>sum+r.w*r.d,0),8);
 assert.ok(rest.every(r=>!structuralOverlap(r,cut)&&r.finish==='oak'&&r.angle===old.angle));
 for(let i=0;i<rest.length;i++)for(let j=i+1;j<rest.length;j++)assert.equal(structuralOverlap(rest[i],rest[j]),false);
 near(splitFloorBlock(old,{x:0,z:0}).reduce((n,p)=>n+p.w*p.d,0),8);
 assert.deepEqual(subtractFloor(old,{...old,w:3,d:3}),[]);
});
