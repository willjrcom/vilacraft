import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {VillageClient} from '../frontend/multiplayer.js';

const html=readFileSync(new URL('../frontend/index.html',import.meta.url),'utf8');
const backend=readFileSync(new URL('../backend/world.go',import.meta.url),'utf8');
const MAX_OBJECTS=Number(html.match(/MAX_OBJECTS=(\d+)/)[1]);
const backendLimit=Number(backend.match(/const maxLotObjects = (\d+)/)[1]);
const cut=(a,b)=>html.slice(html.indexOf('function '+a+'('),html.indexOf('function '+b+'('));
const objects=Array.from({length:3000},(_,i)=>({id:'module-'+i,type:'floor',x:i%20+.5,y:2.5*Math.floor(i/600),z:Math.floor(i/20)%30+.5,w:1,h:.05,d:1,angle:0,color:0xd3c9ba}));

test('client and authoritative save route default to 3000 and use the runtime configuration',()=>{
 assert.equal(MAX_OBJECTS,3000);
 assert.equal(backendLimit,MAX_OBJECTS);
 assert.match(backend,/len\(objects\) > limit/);
 assert.match(backend,/MAX_OBJECTS_PER_LOT/);
 assert.match(backend,/len\(objects\) > previousCount/);
 assert.match(backend,/readLimited\(w, r, &in, maxLotSaveBytes\)/);
 assert.match(backend,/const maxLotSaveBytes = 16 << 20/);
});

test('loading an existing local map preserves all 3000 modules',()=>{
 const c=vm.createContext({MAX_OBJECTS,MAX_ANIMALS:24,cleanBuild:o=>o,catalog:{floor:{}},genId:()=> 'map',
  cleanOriginal:()=>[],cleanFacades:()=>({}),lotById:new Map()});
 vm.runInContext(cut('sanitizeMap','initPoolMask'),c);
 assert.equal(c.sanitizeMap({objects}).objects.length,3000);
 assert.equal(c.sanitizeMap({objects:[...objects,{...objects[0],id:'over-limit'}]}).objects.length,3000);
});

test('a multiplayer lot saves and reloads all modules without truncating other lots',async()=>{
 const original={id:'N3',editable:true,revision:0,objects:[],original:[]};
 const neighbor={id:'N4',editable:true,revision:1,objects:[{id:'neighbor'}],original:[]};
 let saved=original;
 const c=new VillageClient(()=>true,()=>{},()=>{},()=>{});
 c.request=async (path,method,data)=>{
  if(method==='PUT'){assert.equal(path,'lots/N3');assert.equal(data.objects.length,MAX_OBJECTS);saved={...saved,...data,revision:saved.revision+1};return {revision:saved.revision}}
  return {player:{id:'player'},lots:[saved,neighbor]};
 };
 await c.enter();await c.save('N3',objects,[]);await c.enter();
 assert.equal(c.lots.get('N3').objects.length,3000);
 assert.equal(c.lots.get('N4').objects[0].id,'neighbor');
});

test('at the limit the placement message reports 3000 for the individual target lot',()=>{
 const own={id:'N3'},other={id:'N4'};
 const draft={type:'wall',x:0,y:0,z:0,w:1,h:2.65,d:.18,angle:0};
 const ctx={MAX_OBJECTS,MAX_ANIMALS:24,buildEditSource:null,sharedBusy:false,village:{player:{},editable:()=>true},rotatedExtent:()=>({x:1,z:.18}),
  lotAt:x=>x<100?own:other,fitsLot:()=>true,isLevelFloor:t=>t==='floor',catalog:{wall:{}},
  insertedWindowTypes:new Set(),isBuiltPool:()=>false,stairTypes:new Set(),poolBlocksHeight:()=>false,cam:{position:{x:5,z:5,y:1.52}},carryWallClear:()=>true,
  linearTypes:new Set(['wall']),validateItemDrop:()=>'',buildSurface:()=>0,structureBands:()=>[],movableItems:[]};
 const item=x=>({custom:true,group:{position:{x,z:0}}});
 ctx.movableItems=[...Array.from({length:2999},()=>item(0)),...Array.from({length:3000},()=>item(200))];
 vm.createContext(ctx);vm.runInContext(cut('isFreestandingFurniture','rectangleHitsWall')+cut('buildPlacementValidAtAngle','windowBuildMessage'),ctx);
 assert.equal(ctx.buildPlacementValidAtAngle(draft,null,null,true),'');
 ctx.movableItems.push(item(0));
 assert.match(ctx.buildPlacementValidAtAngle(draft,null,null,true),/Limite de 3000 objetos/);
 ctx.village.maxObjectsPerLot=2999;
 assert.match(ctx.buildPlacementValidAtAngle(draft,null,null,true),/Limite de 2999 objetos/);
 const moved=ctx.movableItems[0];
 assert.equal(ctx.buildPlacementValidAtAngle(draft,moved,null,true),'');
 ctx.village.maxObjectsPerLot=3001;
 assert.equal(ctx.buildPlacementValidAtAngle(draft,null,null,true),'');
});

test('the configured server limit is applied and rolled back with the world revision',async()=>{
 let limit=1200,allow=true;
 const c=new VillageClient(()=>allow,()=>{},()=>{},()=>{});
 c.request=async()=>({player:{id:'player'},lots:[],limits:{maxObjectsPerLot:limit}});
 await c.enter();assert.equal(c.maxObjectsPerLot,1200);
 limit=4500;allow=false;assert.equal(await c.enter(),null);assert.equal(c.maxObjectsPerLot,1200);
 allow=true;await c.enter();assert.equal(c.maxObjectsPerLot,4500);
});
