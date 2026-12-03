import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {dirtyGridCells,reconcileRecords} from '../frontend/navigation-grid.js';
import {hsvToHex,hexToHsv,normalizeHex} from '../frontend/color-picker.js';
const html=readFileSync(new URL('../frontend/index.html',import.meta.url),'utf8');
function fn(name){
 const start=html.indexOf('function '+name+'('),end=html.indexOf('\nfunction ',start+1);assert.ok(start>=0);
 // Functions below are adjacent in the inline module.
 return html.slice(start,end);
}
test('a distant construction invalidates zero residence cells; rotated footprint marks a small rectangle',()=>{
 const grid={x:0,z:0,step:.26,cols:100,rows:100};
 assert.deepEqual(dirtyGridCells(grid,{l:45,r:46,t:6,b:7}),[]);
 const cells=dirtyGridCells(grid,{l:5,r:6,t:8,b:9});assert.ok(cells.length>0&&cells.length<100);
 assert.ok(cells.every(i=>i>=0&&i<10000));
 assert.ok(cells.includes(Math.round(8.5/.26)*100+Math.round(5.5/.26)));
});
test('world reconciliation preserves identical objects and distinguishes the same ID on separate plots',()=>{
 const a={lot:'N1',id:'same',color:1},b={lot:'N2',id:'same',color:2},c={lot:'N3',id:'new',color:3},changed={...b,color:9};
 const diff=reconcileRecords([a,b],[{...a},changed,c],r=>r.lot+':'+r.id,(x,y)=>x.color===y.color);
 assert.deepEqual(diff.remove,[b]);assert.deepEqual(diff.add,[changed,c]);
});
test('real collision functions allow stepping onto and off low surfaces without a jump, reject high walls',()=>{
 const items=[{parts:[[-1,1,0,.16,-1,1]],buildType:'deck'}];
 const c={movableItems:items,activeItemCollision:()=>true,itemNearPoint:()=>true,itemParts:(item,fn)=>item.parts.some(p=>fn(...p)),PLAYER_BODY:1.7,STEP_HEIGHT:.255,condo:{l:-100,r:100,t:-100,b:100},playerGround:()=>0,swimmingAt:()=>null,crouched:false,LOW_BODY:1,CROUCH_BODY:1.1,bodyHeightAt:()=>1.7,stairHeadroom:()=>Infinity,structureBands:()=>[],levelAt:()=>0,stairAt:()=>false};
 vm.createContext(c);vm.runInContext(fn('furnitureBlocked')+fn('furnitureSupport')+fn('navigationStep'),c);
 c.wallBlocked=c.furnitureBlocked;c.surfaceSupport=(x,z,limit)=>c.furnitureSupport(x,z,0,limit);
 let state={x:-1.2,z:0,absoluteY:0,grounded:true,level:0};
 let on=c.navigationStep(state,-1.12,0);assert.ok(on);assert.equal(on.absolute,.16);assert.equal(on.grounded,true);
 let off=c.navigationStep({...on,absoluteY:on.absolute},1.2,0);assert.ok(off);assert.equal(off.absolute,0);assert.equal(off.grounded,true);
 items[0].parts=[[-1,1,0,.75,-1,1]];assert.equal(c.navigationStep(state,-1.12,0),null);
 items[0].parts=[[-1,1,0,2.65,-1,1]];assert.equal(c.navigationStep(state,-1.12,0),null);
});
test('custom colors round trip without a native platform dialog',()=>{
 for(const col of ['#123456','#ff0000','#00ff00','#0000ff','#f5e9d1','#ffffff','#000000','#8274b7']){
  const {h,s,v}=hexToHsv(col);assert.equal(hsvToHex(h,s,v),col);
 }
 assert.equal(normalizeHex('ABC'),'#aabbcc');assert.equal(normalizeHex('zzzzzz'),null);
 assert.doesNotMatch(html,/<input[^>]*type="color"/);
 assert.match(html,/id="gameColorDialog"/);assert.match(html,/installColorPickers\(\)/);
});
test('facade and object edits have dedicated previews and persistent save footers',()=>{
 assert.match(html,/<div id="villaWorkspace"[^>]*>[\s\S]*?<canvas id="villaPreview"[\s\S]*?id="editTerrain"[\s\S]*?class="villa-controls"/);
 assert.match(html,/<dialog id="terrainDialog"[\s\S]*?id="claimPlot"[\s\S]*?id="releasePlot"[\s\S]*?<\/dialog>/);
 assert.match(html,/<footer class="profile-footer" id="profileFooter">[^]*?id="facadeApply"[^]*?<\/footer>/);
 assert.match(html,/villaPreviewModel\.root\.removeFromParent\(\)/);
 assert.match(html,/<canvas id="objectPreview"/);assert.match(html,/<footer class="game-dialog-footer"><button id="removeBlock"[^]*?id="detailsApply"/);
 assert.match(html,/#panel,#buildBtn,#villageBtn,#selfieBtn\{top:var\(--safe-ui-top\)!important/);
 const catalog=fn('renderCatalog');assert.match(catalog,/label\.textContent=v\.name/);assert.doesNotMatch(catalog,/v\.dims/);
});
