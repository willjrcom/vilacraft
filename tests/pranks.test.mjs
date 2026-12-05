import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PRANK_TOOLS, PrankStore, MAX_PRANKS, duration, validPrankEvent} from '../frontend/pranks.js';
import {PrankRenderer} from '../frontend/prank-render.js';
import * as T from '../frontend/vendor/three.module.js?v=__BUILD_ID__';
import {VillageClient} from '../frontend/multiplayer.js';

const pos={x:0,y:0,z:0},action=(kind='spray',x=1)=>({kind,x,y:0,z:0,nx:0,ny:1,nz:0,color:0xff00ff,surface:true});
const event=(kind='spray',id='1',created=1000)=>({...action(kind),id,actor:'visitor',fromX:0,fromY:1.25,fromZ:0,created,expires:created+duration(kind,true)});
test('all ten tools are reusable in the dedicated catalog',()=>{
 assert.equal(Object.keys(PRANK_TOOLS).length,10);
 assert.deepEqual(Object.keys(PRANK_TOOLS),['spray','clean','balloon','paper','banana','egg','cushion','surprise','water','fireworks']);
 const html=readFileSync(new URL('../frontend/index.html',import.meta.url),'utf8');
 assert.match(html,/data-section="pranks"/);assert.match(html,/selectPrank\(kind\)/);
 assert.match(html,/body\.prank-active #worldMapBtn/);assert.match(html,/if\(prankSelected\)\{if\(!e.repeat\)beginPrankUse/);
});
test('server snapshots, removal and expiration are independent of device clock',()=>{
 const store=new PrankStore();store.apply({type:'prank-state',events:[event('spray','a'),event('water','b')],now:1500},50);
 assert.equal(store.events.size,2);assert.equal(store.events.get('a').born,-450);
 store.prune(1550);assert.equal(store.events.has('b'),false);assert.ok(store.events.has('a'));
 store.apply({type:'prank-remove',ids:['a']});assert.equal(store.events.size,0);
 store.apply({type:'prank',event:event('egg','x'),now:1000},0);
 store.apply({type:'prank-state',events:[],now:1001},1);assert.equal(store.events.size,0);
});
test('local sponge and owner cleanup remove only nearby or own-lot effects',()=>{
 const s=new PrankStore();s.local(action('spray',1),pos,null,0);s.local(action('paper',3),pos,null,0);
 s.local(action('clean',1),pos,null,1);assert.equal(s.events.size,1);
 s.local(action('spray',8),pos,null,2);
 s.local(action('cleanlot'),pos,{l:2,r:5,t:-1,b:1},3);
 assert.deepEqual([...s.events.values()].map(e=>e.x),[8]);
});
test('traps activate only nearby and only once',()=>{
 const s=new PrankStore();s.local(action('banana',1),pos,null,0);const id=[...s.events.keys()][0],trigger={kind:'trigger',eventId:id};
 assert.equal(s.local(trigger,{x:10,y:0,z:0},null,1),null);
 assert.equal(s.local(trigger,pos,null,2).kind,'banana');assert.equal(s.local(trigger,pos,null,3),null);
});
test('unlimited uses retain only the latest live effects',()=>{
 const s=new PrankStore();for(let i=0;i<MAX_PRANKS+100;i++)s.local(action(),pos,null,i);
 assert.equal(s.serial,MAX_PRANKS+100);assert.equal(s.events.size,MAX_PRANKS);
 assert.equal(s.events.has('local-1'),false);
 assert.equal(validPrankEvent({...event(),nz:3}),false);
 assert.equal(duration('egg',false),2000);
});
test('surprise confetti, portable props and particles render and dispose',()=>{
 const scene=new T.Scene(),renderer=new PrankRenderer(scene),s=new PrankStore();
 for(const kind of ['banana','cushion','surprise','balloon','water','fireworks','paper'])s.local(action(kind),pos,null,0);
 renderer.celebrate(0,0,0);renderer.sync(s.events,500,pos);assert.equal(renderer.models.size,7);assert.equal(renderer.bursts.length,1);
 renderer.sync(s.events,1000,{x:100,z:100});assert.equal(renderer.models.size,0);
 renderer.clear();assert.equal(renderer.root.children.length,0);
});
test('realtime prank uses its own transport, never a lot save',()=>{
 const prev=globalThis.WebSocket;globalThis.WebSocket={OPEN:1};try{
  const c=new VillageClient(()=>{},()=>{},()=>{},()=>{}),sent=[];
  assert.equal(c.sendPrank(action()),false);
  c.socket={readyState:1,bufferedAmount:0,send:data=>sent.push(JSON.parse(data))};
  assert.equal(c.sendPrank(action()),true);assert.deepEqual(sent,[{type:'prank',action:action()}]);
  c.socket.bufferedAmount=9000;assert.equal(c.sendPrank(action()),false);
 }finally{globalThis.WebSocket=prev}
});

test('spray picks a wall without painting, then paints only at pointer positions on its face',()=>{
 const html=readFileSync(new URL('../frontend/index.html',import.meta.url),'utf8');
 const start=html.indexOf('let prankPointer=null'),end=html.indexOf("$('prankUse').onclick=",start);
 const buttons=new Map(),painted=[];
 const $=id=>{
  if(!buttons.has(id))buttons.set(id,{value:'#ff00ff',classList:{remove(){}},setAttribute(){},addEventListener(){}});
  return buttons.get(id);
 };
 const hit=x=>({x,y:1,z:x===3?.5:0,nx:0,ny:0,nz:1,surface:true,wall:{key:x===5?'disconnected':'selected'}});
 let now=0,captured=null;
 const context=vm.createContext({
  $,prankSelected:'spray',prankCanUse:()=>true,prankLastSend:-1000,prankPressed:false,drag:true,cameraPointer:22,
  document:{body:{classList:{toggle(){}}}},resetJoystick(){},performance:{now:()=>now},prankTarget:(kind,point)=>hit(point.x),
  inputSurface:{getBoundingClientRect:()=>({left:0,top:0,width:2,height:4}),setPointerCapture:id=>{captured=id},hasPointerCapture:id=>captured===id,releasePointerCapture:()=>{captured=null}},
  connectedSprayWalls:()=>new Set(['selected']),sendPrankAction:action=>painted.push(action)
 });
 vm.runInContext(html.slice(start,end),context);
 const pointer=x=>({clientX:x,clientY:2,pointerId:1,button:0,preventDefault(){}});
 assert.equal(context.beginWallSprayPointer(pointer(1)),false);
 $('sprayWallPick').onclick();
 assert.deepEqual(painted,[]);
 assert.equal($('sprayWallPick').textContent,'Cancelar');
 context.beginWallSprayPointer(pointer(2));
 assert.deepEqual(painted.map(p=>p.x),[2]);
 assert.equal(context.cameraPointer,null);
 now+=160;vm.runInContext('wallSprayPointer.x=3;paintSprayPointer()',context);
 assert.deepEqual(painted.map(p=>p.x),[2]);
 now+=160;vm.runInContext('wallSprayPointer.x=4;paintSprayPointer()',context);
 assert.deepEqual(painted.map(p=>p.x),[2,4]);
 now+=160;vm.runInContext('wallSprayPointer.x=5;paintSprayPointer()',context);
 assert.deepEqual(painted.map(p=>p.x),[2,4]);
 assert.ok(painted.every(mark=>!Object.hasOwn(mark,'wall')));
 $('sprayErase').onclick();
 now+=160;vm.runInContext('wallSprayPointer.x=4;paintSprayPointer()',context);
 assert.equal(painted.at(-1).kind,'sprayerase');
 $('sprayWallPick').onclick();
 assert.equal(captured,null);
 assert.equal(context.beginWallSprayPointer(pointer(2)),false);
});
test('the saved spray selection and color restore per player and room after reload',()=>{
 const html=readFileSync(new URL('../frontend/index.html',import.meta.url),'utf8'),storage=new Map();
 const start=html.indexOf('function prankPreferenceKey()'),end=html.indexOf('function clearPrankTool()',start);
 const makeContext=(room,id)=>{
  const input={value:'#ff3f74',addEventListener(){}},selected=[];
  const c=vm.createContext({
   $:()=>input,PRANK_TOOLS,village:{player:{id}},prankScopeKey:()=>room,prankSelected:null,localBedRest:null,
   localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},selectPrank:kind=>selected.push(kind)
  });
  vm.runInContext(html.slice(start,end),c);
  return {c,input,selected};
 };
 const before=makeContext('room:a','p1');before.input.value='#00aa99';before.c.storePrankTool('spray');
 const after=makeContext('room:a','p1');after.c.restorePrankTool();
 assert.deepEqual(after.selected,['spray']);assert.equal(after.input.value,'#00aa99');
 const other=makeContext('room:b','p1');other.c.restorePrankTool();assert.deepEqual(other.selected,[]);
 after.c.storePrankTool(null);
 const closed=makeContext('room:a','p1');closed.c.restorePrankTool();assert.deepEqual(closed.selected,[]);
});

test('spray eraser removes paint on the touched face and keeps nearby props and back-face paint',()=>{
 const store=new PrankStore();
 const normal={nx:0,ny:0,nz:1};
 const mark={...action('spray',1),...normal};
 store.local(mark,pos,null,0);
 store.local({...mark,nz:-1},pos,null,0);
 store.local({...mark,kind:'paper'},pos,null,0);
 store.local({...mark,kind:'sprayerase'},pos,null,1);
 assert.deepEqual([...store.events.values()].map(e=>[e.kind,e.nz]),[['spray',-1],['paper',1]]);
});
