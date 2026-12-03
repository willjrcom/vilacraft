import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../frontend/index.html',import.meta.url),'utf8');

test('main menu is vertical and contains only play and exit',()=>{
 const actions=html.match(/<div class="start-actions" id="startChoices" hidden>(.*?)<\/div>/s)[1];
 assert.deepEqual([...actions.matchAll(/<button id="([^"]+)"/g)].map(m=>m[1]),['startWalk','startLogout']);
 assert.match(html,/#startChoices\{grid-template-columns:1fr/);
});
test('profile has a read-only overview and an initially hidden editor',()=>{
 const profile=html.match(/<section id="profilePanel"[\s\S]+?<\/section>/)[0];
 const overview=profile.split('<div id="profileEditor" hidden>')[0];
 assert.match(overview,/id="editProfile"/);
 for(const id of ['profileViewName','profileViewUsername','profileViewColor','profileViewPlot'])assert.ok(overview.includes('id="'+id+'"'));
 assert.doesNotMatch(overview,/<input\b/);
 assert.match(profile,/<div id="profileEditor" hidden>/);
 assert.match(profile,/id="cancelProfile"/);assert.match(profile,/id="saveColor"/);
});
test('boot success is published only after the initial 3D frame',()=>{
 assert.ok(html.lastIndexOf('window.vilaBooted=true')>html.lastIndexOf('frame();'));
 assert.match(html,/reg\.addEventListener\('updatefound',watch\)/);
 assert.match(html,/if\(!manual&&!byId\('accountForm'\)\.hidden/);
});
