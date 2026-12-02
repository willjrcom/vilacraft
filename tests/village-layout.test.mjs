import test from 'node:test';
import assert from 'node:assert/strict';
import {LOT_EDGES,ROWS,CONDO,ROADS,createLots} from '../frontend/village-layout.js';
test('40 unique plots preserve all original coordinates',()=>{
 const lots=createLots();assert.equal(lots.length,40);assert.equal(new Set(lots.map(l=>l.id)).size,40);
 for(const [row,t,b] of [['N',-16.7165,16.683],['S',28.683,54.683]])for(let i=1;i<=10;i++){
  const l=lots.find(l=>l.id===row+i);
  assert.deepEqual([l.l,l.r,l.t,l.b],[LOT_EDGES[i-1],LOT_EDGES[i],t,b]);
 }
 assert.equal(lots.find(l=>l.id==='N3').name,'Casa do Gazalzão');
 for(const a of lots)for(const b of lots)if(a!==b)assert.ok(a.r<=b.l||b.r<=a.l||a.b<=b.t||b.b<=a.t);
});
test('connected parallel roads are outside all buildable lots',()=>{
 assert.equal(ROWS.length,4);
 const avenues=ROADS.filter(r=>r.axis==='x'&&r.r-r.l>10),lateral=ROADS.filter(r=>r.axis==='z');
 assert.equal(avenues.length,3);assert.equal(lateral.length,4);
 for(const r of ROADS){assert.ok(r.l>=CONDO.l&&r.r<=CONDO.r&&r.t>=CONDO.t&&r.b<=CONDO.b);for(const l of createLots())assert.ok(r.r<=l.l||l.r<=r.l||r.b<=l.t||l.b<=r.t)}
 for(const r of lateral){assert.ok(avenues.some(a=>a.b===r.t&&a.l<=r.l&&a.r>=r.r));assert.ok(avenues.some(a=>a.t===r.b&&a.l<=r.l&&a.r>=r.r))}
});
