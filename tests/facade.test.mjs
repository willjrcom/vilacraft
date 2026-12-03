import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {WALL_STYLES,GATE_STYLES,normalizeFacade,frontage,signPlacement,gateMotion,isLegacyEntryGate} from '../frontend/facade.js';
import {createFacade} from '../frontend/facade-render.js';
import {createLots} from '../frontend/village-layout.js';
import {VillageClient} from '../frontend/multiplayer.js';
test('facade options are normalized without changing the default entrance',()=>{
 assert.equal(Object.keys(WALL_STYLES).length,9); assert.equal(Object.keys(GATE_STYLES).length,8);
 const a=normalizeFacade({wall:'unknown',gate:'__proto__',wallColor:-1,gateColor:0x123456,signText:'a\n'+ 'x'.repeat(80),signSide:'wrong'});
 assert.equal(a.wall,'classic');assert.equal(a.gate,'legacy');assert.equal(a.gateColor,0x123456);assert.equal(a.signText.length,48);assert.equal(a.signSide,'auto');
});
test('all actual lots have complete fixed frontages with a preserved entry',()=>{
 for(const lot of createLots()){
  const f=frontage(lot),rec={type:'gatehousemetal',x:f.center,z:f.z-f.out*.27};assert.equal(f.z,lot[lot.front]);assert.ok(Math.abs(f.width-4.2)<1e-8);
  assert.equal(f.spans[0][0],lot.l);assert.equal(f.spans[1][1],lot.r);
  assert.ok(isLegacyEntryGate(rec,lot));assert.ok(!isLegacyEntryGate({...rec,z:rec.z-f.out*3},lot));assert.ok(!isLegacyEntryGate({...rec,type:'gatemetal'},lot));
  const L=signPlacement(f,WALL_STYLES.classic,'left'),R=signPlacement(f,WALL_STYLES.classic,'right');assert.equal(Math.sign(R.x-L.x),f.out);assert.ok((L.z-f.z)*f.out>0);
 }
 const n3=createLots().find(l=>l.id==='N3'),f=frontage(n3,true);assert.ok(Math.abs(f.left+11.1555)<1e-8);
});
test('all gate variants make fixed geometry and clear the entry when opened',()=>{
 for(const lot of createLots().filter(l=>['N3','S3'].includes(l.id)))for(const [key,style] of Object.entries(GATE_STYLES)){
  const config=normalizeFacade({gate:key}),model=createFacade(lot,config),front=model.front;
  assert.ok(model.root.children.length>0);
  const start=gateMotion(style.kind,0,front),end=gateMotion(style.kind,1,front);
  for(const segment of start)assert.ok(segment.y===0&&segment.h>2);
  if(style.kind==='lift'||style.kind==='roll')assert.ok(end[0].y>2);
  if(style.kind==='swing')assert.ok(end.every(s=>Math.abs(s.x2-s.x)<1e-7));
  if(style.kind==='slide')assert.ok(end[0].x>front.center+front.width/2);
  for(let i=0;i<40;i++)model.update([{x:front.center,y:0,z:front.z+front.out}],.1);
  if(start.length)assert.deepEqual(model.solids.slice(-start.length).map(s=>[s.x1,s.z1,s.x2,s.z2,s.y,s.height]),end.map(s=>[s.x,s.z,s.x2,s.z2,s.y,s.h]));
  for(let i=0;i<40;i++)model.update([],.1);
  if(start.length)assert.deepEqual(model.solids.slice(-start.length).map(s=>s.y),start.map(s=>s.y));
  model.dispose();
 }
});
test('only the lot owner may save a facade, without replacing the objects snapshot',async()=>{
 const client=new VillageClient(()=>{},()=>{},()=>{},()=>{});client.player={id:'me'};client.lots.set('N4',{owner:'friend',editable:true,revision:1,objects:[{id:'keep'}]});
 let calls=0;client.request=async(path,method,data)=>{calls++;assert.equal(path,'lots/N4/facade');assert.equal(method,'PUT');assert.equal(data.revision,1);assert.equal(data.facade.gate,'lift');assert.equal(data.objects,undefined);return {revision:2,facade:data.facade}};
 await assert.rejects(client.setFacade('N4',normalizeFacade({gate:'lift'})),/proprietário/);assert.equal(calls,0);
 client.lots.get('N4').owner='me';await client.setFacade('N4',normalizeFacade({gate:'lift'}));assert.equal(client.lots.get('N4').revision,2);assert.deepEqual(client.lots.get('N4').objects,[{id:'keep'}]);
});
test('fixed legacy entry is not selectable and facade and photo controls remain accessible',()=>{
 const html=readFileSync(new URL('../frontend/index.html',import.meta.url),'utf8');
 assert.match(html,/if\(item.fixedEntry\|\|!itemNearPoint/);assert.match(html,/function pickupFurniture\(item\)\{if\(item.fixedEntry\)return/);
 assert.match(html,/id="facadePanel"/);assert.match(html,/id="facadeGateStyles"/);assert.match(html,/id="facadeSignText"/);
 assert.equal((html.match(/data-pose="[1-6]"[^>]*><canvas/g)||[]).length,6);assert.match(html,/id="selfieCapture".*id="selfiePoses"/);
});
