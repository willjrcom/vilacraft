import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {scaleRange,scaledDimensions} from '../frontend/object-scale.js';
test('size slider grows and shrinks all dimensions proportionally',()=>{
 const base={w:.7,h:.63,d:1.75};
 assert.deepEqual(scaleRange(base),{min:50,max:200});
 assert.deepEqual(scaledDimensions(base,100),base);
 assert.deepEqual(scaledDimensions(base,50),{w:.35,h:.315,d:.875});
 assert.deepEqual(scaledDimensions(base,200),{w:1.4,h:1.26,d:3.5});
});
test('size bounds respect the validated dimensions of large and small objects',()=>{
 const large={w:10,h:4,d:11};const r=scaleRange(large);assert.equal(r.max,109);
 const scaled=scaledDimensions(large,200);assert.ok(scaled.d<=12&&scaled.h<=5);
 const small={w:.15,h:.05,d:.2};assert.equal(scaleRange(small).min,100);
 assert.deepEqual(scaledDimensions(small,50),small);
});
test('customization has one proportional slider, no dimension inputs',()=>{
 const html=readFileSync(new URL('../frontend/index.html',import.meta.url),'utf8');
 const dialog=html.match(/<dialog id="objectDetails"[\s\S]*?<\/dialog>/)[0];
 assert.equal((dialog.match(/type="range"/g)||[]).length,1);
 assert.doesNotMatch(dialog,/type="number"/);
 assert.match(html,/makePlayerAvatar\(p\)/);assert.match(html,/r\.render\(scene,photoCamera\)/);
 assert.doesNotMatch(html,/screen\.orientation\.lock\('landscape'\)/);
 assert.doesNotMatch(html,/<div id="rotateNotice"/);
});
