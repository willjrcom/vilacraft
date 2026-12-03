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
   near(corner.x,sign*1.41);near(corner.z,side*1.59);near(Math.abs(Math.sin(corner.angle)),1);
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
 for(const gap of [.25,.75,1.4,3.25]){
  const far={...wall,x:3+gap};
  const aimed={...wall,x:1.5+gap/2,z:.03};
  const p=chooseStructuralSnap(aimed,[wall,far],()=>true,{autoFit:true});
  near(p.w,gap);near(p.x,1.5+gap/2);near(p.z,0);
 }
 const door={...wall,type:'door',w:1.2,x:1.5+.75/2,z:0};
 near(chooseStructuralSnap(door,[wall,{...wall,x:3.75}],()=>true).w,1.2);
});
test('grid is anchored on wall ends, and length changes in quarter metres',()=>{
 assert.equal(BUILD_UNIT,.25);assert.equal(modularWidth(.01),.25);assert.equal(modularWidth(1.38),1.5);assert.equal(modularWidth(20),12);
 for(const angle of [0,Math.PI/2,Math.PI,3*Math.PI/2]){
  const p=modularPosition({...wall,w:.25,x:1.14,z:.63,angle});
  const along=p.x*Math.cos(angle)-p.z*Math.sin(angle)-p.w/2;near(along/BUILD_UNIT,Math.round(along/BUILD_UNIT));
 }
});
test('removing a cell preserves rotation, finish and original exterior endpoints',()=>{
 for(const angle of [0,Math.PI/2,Math.PI,3*Math.PI/2]){
  const rec={...wall,x:12,z:4,angle,finish:'wood'};
  const u={x:Math.cos(angle),z:-Math.sin(angle)};
  const pieces=splitStructuralBlock(rec,{x:rec.x+.1*u.x,z:rec.z+.1*u.z});
  assert.equal(pieces.length,2);near(pieces[0].w+pieces[1].w,2.75);
  for(const p of pieces){assert.equal(p.finish,'wood');assert.equal(p.angle,angle);assert.equal(p.color,rec.color)}
  near(pieces[0].x-u.x*pieces[0].w/2,rec.x-u.x*rec.w/2);near(pieces[0].z-u.z*pieces[0].w/2,rec.z-u.z*rec.w/2);
  near(pieces[1].x+u.x*pieces[1].w/2,rec.x+u.x*rec.w/2);near(pieces[1].z+u.z*pieces[1].w/2,rec.z+u.z*rec.w/2);
 }
 const legacy={...wall,w:2.4};const p=splitStructuralBlock(legacy,{x:1.19,z:0});near(p[0].w,2.15);
 assert.equal(splitStructuralBlock({...wall,type:'door'},wall),null);
 assert.equal(splitStructuralBlock({...wall,w:.25},wall),null);
});
