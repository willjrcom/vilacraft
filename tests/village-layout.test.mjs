import test from 'node:test';
import assert from 'node:assert/strict';
import {LOT_EDGES,ROWS,CONDO,ROADS,createLots,lotOffset,legacyPositionX,migrateLegacySnapshot} from '../frontend/village-layout.js';
test('40 plots preserve IDs and widths with streets after every four plots',()=>{
 const lots=createLots();assert.equal(lots.length,40);assert.equal(new Set(lots.map(l=>l.id)).size,40);
 for(const row of ROWS)for(let i=0;i<10;i++){
  const l=lots.find(l=>l.id===row.id+(i+1));
  assert.equal(l.l,LOT_EDGES[i]+lotOffset(i));assert.equal(l.r,LOT_EDGES[i+1]+lotOffset(i));
  if(i===3||i===7)assert.ok(Math.abs(lots.find(p=>p.id===row.id+(i+2)).l-l.r-12)<1e-8);
 }
 const n3=lots.find(l=>l.id==='N3');assert.equal(n3.l,-12.06);assert.equal(n3.r,12.06);
 for(const a of lots)for(const b of lots)if(a!==b)assert.ok(a.r<=b.l||b.r<=a.l||a.b<=b.t||b.b<=a.t);
});
test('roads never overlap plots and new corridors connect all avenues',()=>{
 const avenues=ROADS.filter(r=>r.axis==='x'&&r.r-r.l>10),cross=ROADS.filter(r=>r.axis==='z'&&r.t===CONDO.t);
 assert.equal(avenues.length,3);assert.equal(cross.length,2);
 for(const r of ROADS){assert.ok(r.l>=CONDO.l&&r.r<=CONDO.r&&r.t>=CONDO.t&&r.b<=CONDO.b);for(const l of createLots())assert.ok(r.r<=l.l||l.r<=r.l||r.b<=l.t||l.b<=r.t)}
 for(const r of cross)for(const a of avenues)assert.ok(r.t<a.t&&r.b>a.b&&r.l>a.l&&r.r<a.r);
});
test('saved objects move by their plot offset exactly once',()=>{
 assert.equal(legacyPositionX(0),0);assert.equal(legacyPositionX(35),47);assert.equal(legacyPositionX(120),144);
 const old={objects:[{id:'a',x:35},{id:'b',x:120}],original:[]};const updated=migrateLegacySnapshot(old);
 assert.deepEqual(updated.objects.map(x=>x.x),[47,144]);assert.deepEqual(old.objects.map(x=>x.x),[35,120]);
});
