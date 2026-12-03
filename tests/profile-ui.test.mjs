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

test('registration opens a distinct dialog with confirmation and two required choices',()=>{
 assert.match(html,/<button type="button" id="accountRegister">Criar conta/);
 const dialog=html.match(/<dialog id="registerDialog"[\s\S]+?<\/dialog>/)[0];
 assert.match(dialog,/id="registerConfirm"/);
 assert.deepEqual([...dialog.matchAll(/name="registerSex" value="([^"]+)" required/g)].map(m=>m[1]),['male','female']);
 assert.match(html,/password!==\$\('registerConfirm'\)\.value/);
 assert.match(html,/village\.login\(username,password,true,sex\)/);
 assert.match(html,/id="profileViewSex"/);
 assert.match(html,/id="profileSex"/);
});
test('context actions are anchored to the right rather than the crosshair',()=>{
 assert.match(html,/#carryActions,body\.placing-held #carryActions\{position:fixed;left:auto;right:/);
 assert.match(html,/#carryActions button\{position:static;flex:none/);
});
