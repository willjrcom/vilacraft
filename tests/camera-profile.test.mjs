import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../frontend/index.html',import.meta.url),'utf8');
test('photo mode supports dragging and profile separates character editing',()=>{
 assert.match(html,/selfieHud'\)\.addEventListener\('pointermove'/);
 assert.doesNotMatch(html,/data-photo-angle=/);
 assert.match(html,/id="profileCharacterCanvas"/);
 assert.match(html,/id="profileWardrobe"[^>]*aria-label="Editar personagem"/);
});
test('perspective is selectable and the walk view renders a third-person camera',()=>{
 assert.match(html,/id="cameraPerspective"/);
 assert.match(html,/value="first"/);assert.match(html,/value="third"/);
 assert.match(html,/cameraPerspective==='third'\)renderThirdPerson\(dt\)/);
});
test('group photo sends a bounded pose and facade preview supports direct drag',()=>{
 const server=readFileSync(new URL('../backend/realtime.go',import.meta.url),'utf8');
 assert.match(html,/#villaPreview\{touch-action:none!important/);
 assert.match(html,/photo:selfie\?selfiePose:0/);
 assert.match(server,/s\.Photo < 0 \|\| s\.Photo > 6/);
 assert.match(server,/"photo": s\.Photo/);
});
