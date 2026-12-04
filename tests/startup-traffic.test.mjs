import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('../frontend/index.html',import.meta.url),'utf8');
const source=html.slice(html.indexOf(' // Resource Timing reports'),html.indexOf(' const showError=message=>'));

test('loading counter reports network transfer, not decompressed or cached bytes, and freezes when entering',()=>{
 const nodes={startDataBytes:{},startFileProgress:{},startMenu:{hidden:false}};
 const navigation=[{transferSize:1000,decodedBodySize:50000}];
 const resource=[{transferSize:999000,decodedBodySize:7000000},{transferSize:0,decodedBodySize:2000000}];
 let tick,mutate,stopped=false;
 const ctx=vm.createContext({
  byId:id=>nodes[id],window:{},performance:{getEntriesByType:t=>t==='navigation'?navigation:resource,setResourceTimingBufferSize(){}},
  setInterval:f=>{tick=f;return 1},clearInterval:()=>{stopped=true},MutationObserver:class{constructor(f){mutate=f}observe(){}}
 });
 vm.runInContext(source,ctx);
 assert.equal(nodes.startDataBytes.textContent,'≈ 1,00 MB');
 ctx.window.vilaAssetProgress('model',750000,900000);
 assert.match(nodes.startFileProgress.textContent,/750 KB lidos/);
 assert.equal(nodes.startDataBytes.textContent,'≈ 1,00 MB');
 resource.push({transferSize:300000,decodedBodySize:1500000});
 ctx.window.vilaAssetProgress('model',null);
 assert.equal(nodes.startDataBytes.textContent,'≈ 1,30 MB');
 assert.equal(nodes.startFileProgress.hidden,true);
 nodes.startMenu.hidden=true;mutate();
 assert.equal(stopped,true);
 resource.push({transferSize:8000000});tick();
 assert.equal(nodes.startDataBytes.textContent,'≈ 1,30 MB');
});

test('startup counter and independent per-lot alert appear in the game UI',()=>{
 assert.match(html,/id="startDataBytes"/);
 assert.match(html,/id="startFileProgress"/);
 assert.match(html,/id="lotCapacityNotice" role="status" hidden/);
 assert.match(html,/if\(atLimit\)showCapacityNotice\(/);
});
