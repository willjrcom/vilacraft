import test from 'node:test';
import assert from 'node:assert/strict';
import {CONDO,ROADS,LOT_EDGES} from '../frontend/village-layout.js';
import {streetSurfaces,containsPoint,overlaps,ROAD_TOP,SIDEWALK_TOP} from '../frontend/road-surfaces.js';
import {roadPoint,canDriveAt} from '../frontend/vehicles.js';
const streets=streetSurfaces(ROADS,LOT_EDGES[0],CONDO.r-12);
const middle=r=>[(r.l+r.r)/2,(r.t+r.b)/2];
test('asphalt and elevated pavements are disjoint even at all six interior junctions',()=>{
 assert.ok(streets.asphalt.length>ROADS.length);
 for(const [i,a] of streets.asphalt.entries()){
  assert.ok(a.r>a.l&&a.b>a.t);
  for(const b of streets.asphalt.slice(i+1))assert.equal(overlaps(a,b),false,'asphalt must never stack');
  for(const b of [...streets.sidewalks,...streets.curbs,...streets.joints])assert.equal(overlaps(a,b),false,'no sidewalk overlays asphalt');
 }
 for(const [i,a] of streets.sidewalks.entries())for(const b of streets.sidewalks.slice(i+1))assert.equal(overlaps(a,b),false);
 const avenues=ROADS.filter(r=>r.axis==='x'&&r.r-r.l>10),vertical=ROADS.filter(r=>r.axis==='z'&&r.t===CONDO.t);
 for(const h of avenues)for(const v of vertical){
  const x=(v.l+v.r)/2,z=(h.t+h.b)/2;
  assert.ok(streets.asphalt.some(a=>containsPoint(a,x,z)));
  assert.ok(!streets.sidewalks.some(a=>containsPoint(a,x,z)));
  assert.ok(canDriveAt('car',x,z,0));
  assert.ok(canDriveAt('car',x,z,Math.PI/2));
  // All 4 approaches receive zebra stripes.
  for(const [cx,cz] of [[v.l-1,z],[v.r+1,z],[x,h.t-1],[x,h.b+1]])assert.ok(streets.crossings.some(a=>containsPoint(a,cx,cz)));
 }
 assert.ok(ROAD_TOP<SIDEWALK_TOP);
});
test('crosswalks are painted on the road with gaps; center lines never overwrite them',()=>{
 assert.ok(streets.crosswalks.length>200);
 for(const [i,a] of streets.crosswalks.entries()){
  assert.ok(roadPoint(...middle(a),0));
  assert.ok(Math.min(a.r-a.l,a.b-a.t)<.5);
  for(const b of streets.crosswalks.slice(i+1))assert.equal(overlaps(a,b),false);
  for(const b of streets.sidewalks)assert.equal(overlaps(a,b),false);
  for(const b of streets.centerLines)assert.equal(overlaps(a,b),false);
 }
 for(const mark of streets.centerLines)for(const road of ROADS.filter(r=>r.axis!==mark.axis))assert.equal(overlaps(mark,road),false);
});
