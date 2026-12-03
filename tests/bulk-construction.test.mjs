import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {sameBulkLayer,connectedBuildRecords} from '../frontend/construction-snap.js';
const html=readFileSync(new URL('../frontend/index.html',import.meta.url),'utf8');
const floor=(id,x,z,y=2.63)=>({id,type:'woodfloor',x,z,y,w:1,h:.2,d:1,angle:0,color:1});
const wall=(id,x,z,y=2.83,angle=0)=>({id,type:'wall',x,z,y,w:1,h:2.65,d:.18,angle,color:1});
const ids=records=>records.map(r=>r.id).sort();
test('whole-wall selection follows the straight run and never jumps corners, levels or gaps',()=>{
 const seed=wall('a',.5,0),records=[seed,wall('b',1.5,0),{...wall('c',2.5,0),type:'brickwall'},wall('gap',4.5,0),wall('corner',3,.5,2.83,Math.PI/2),wall('other-level',1.5,0,0)];
 assert.deepEqual(ids(connectedBuildRecords(seed,records)),['a','b','c']);
 assert.equal(sameBulkLayer(seed,floor('a',.5,0)),false);
});
test('floor area selects edge-connected pieces only, including mixed materials at the same top',()=>{
 const a=floor('a',.5,.5),b={...floor('b',1.5,.5),type:'tilefloor',y:2.73,h:.1},c=floor('c',1.5,1.5),diagonal=floor('diagonal',2.5,2.5),lower=floor('lower',2.5,1.5,0),gap=floor('gap',1.5,4.5);
 assert.deepEqual(ids(connectedBuildRecords(a,[a,b,c,diagonal,lower,gap])),['a','b','c']);
});
test('any newly placed catalog item remains in sequence, but existing moves do not duplicate',()=>{
 const code=html.slice(html.indexOf('function confirmBuild(){'),html.indexOf("$('buildBtn').onclick"));
 for(const type of ['sofa','doorwood','windowinsert','fencemetal','floor','chicken','buildstairs','pool','sign']){
  const add=[],messages=[];let next=1,cleared=0,updates=0;
  const draft={id:'first',type,x:0,z:0,y:0,color:42,w:1,h:1,d:1,angle:0};
  const c={buildDraft:{...draft},buildEditSource:null,mode:'walk',config:{open:false},buildValid:true,gameOnline:()=>true,$:()=>({open:false}),updateBuildAim:()=>updates++,copyData:d=>({...d}),isLevelFloor:t=>t==='floor',floorReplacementPlan:()=>[],recordChange:()=>{},applyFloorReplacement:()=>{},addBuildItem:d=>add.push(d),lotAt:()=>({id:'a'}),movableItems:[],village:null,catalog:{[type]:{animal:type==='chicken'}},MAX_OBJECTS:300,MAX_ANIMALS:20,genId:()=>String(next++),setBuildCancel:()=>{},finishChange:m=>messages.push(m),clearBuildSelection:()=>{cleared++;c.buildDraft=null},document:{activeElement:null},removeBuildItem:()=>{}};
  vm.createContext(c);vm.runInContext(code,c);
  c.confirmBuild();c.confirmBuild();
  assert.equal(add.length,2,type);assert.equal(add[0].id,'first');assert.equal(add[1].id,'1');assert.equal(c.buildDraft.id,'2');assert.equal(c.buildDraft.color,42);assert.equal(cleared,0);assert.ok(updates>=4);
  c.buildEditSource={id:'existing'};c.confirmBuild();assert.equal(cleared,1);assert.equal(c.buildDraft,null);
 }
});
test('batch editor checks permissions for every selected piece and commits a single history change',()=>{
 const code=html.slice(html.indexOf("$('bulkApply').onclick="),html.indexOf('let detailPreviewRecord'));
 const values={bulkColorEnabled:{checked:true},bulkFinishEnabled:{checked:false},bulkFinishField:{hidden:false},bulkColor:{value:'#22bb77'},bulkFinish:{value:'wood'},bulkApply:{},bulkError:{}};
 const items=[wall('a',.5,0),wall('b',1.5,0)],added=[],removed=[];let changes=0,saves=0,cleared=0,wb=0,eligible=true;
 const c={$:id=>values[id],bulkSelection:{boxes:new Map(items.map(i=>[i.id,true]))},bulkItems:()=>items,bulkEligible:()=>eligible,village:{player:true,refreshNeeded:false},sharedPending:0,sharedBusy:false,serializeBuild:i=>({...i,finish:'brick'}),canFinish:()=>true,normalizeFinish:v=>v,recordChange:()=>changes++,windowSyncBatch:0,removeBuildItem:i=>removed.push(i.id),addBuildItem:r=>added.push(r),syncWindowWalls:()=>wb++,clearBulkSelection:()=>cleared++,finishChange:()=>saves++};
 vm.createContext(c);vm.runInContext(code,c);eligible=false;values.bulkApply.onclick();assert.equal(changes,0);assert.match(values.bulkError.textContent,/Não foi possível/);
 eligible=true;values.bulkApply.onclick();assert.equal(changes,1);assert.equal(saves,1);assert.equal(cleared,1);assert.equal(wb,1);assert.deepEqual(removed,['a','b']);assert.equal(added.length,2);
 for(const [i,r] of added.entries()){assert.equal(r.id,items[i].id);assert.equal(r.x,items[i].x);assert.equal(r.y,items[i].y);assert.equal(r.angle,items[i].angle);assert.equal(r.color,0x22bb77);assert.equal(r.finish,'brick')}
});
