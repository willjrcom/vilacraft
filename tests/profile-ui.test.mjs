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
 assert.match(profile,/id="cancelProfile"/);assert.match(html,/<footer[^>]*id="profileSaveFooter"[^>]*><button id="saveColor"[^>]*form="profileForm"/);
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
test('context actions and the minimap share a right-side column in normal flow',()=>{
 const hud=html.match(/<div id="rightHud"><div id="minimap" hidden>[^]*?<\/div><div id="carryActions">[^]*?<\/div><\/div>/);
 assert.ok(hud,'map and actions must be siblings, with the map above the actions');
 assert.match(html,/#rightHud\{[^}]*position:fixed;[^}]*top:var\(--hud-top\);right:[^}]*display:flex;flex-direction:column;align-items:flex-end;gap:6px/);
 assert.match(html,/#rightHud #minimap\{position:static;flex:none/);
 assert.match(html,/#carryActions\{position:static;flex:0 1 auto;min-height:0/);
 assert.match(html,/#carryActions:not\(:has\(button:not\(\[hidden\]\)\)\)\{display:none/);
 assert.match(html,/#carryActions button\{position:static;flex:none/);
 assert.doesNotMatch(html,/#carryActions\{[^}]*position:(fixed|absolute)/);
});
test('mobile HUD reserves movement space and makes room for contextual actions',()=>{
 assert.match(html,/#rightHud:has\(#carryActions button:not\(\[hidden\]\)\)\{--hud-action-space:96px/);
 assert.match(html,/#rightHud\{--hud-bottom:calc\(max\(21px,env\(safe-area-inset-bottom\)\) \+ 125px\)\}/);
 assert.match(html,/body\.placing-held #rightHud\{--hud-bottom:max\(8px,env\(safe-area-inset-bottom\)\)\}/);
 assert.match(html,/#rightHud #minimap canvas\{height:clamp\(20px,calc\(100dvh - var\(--hud-top\) - var\(--hud-bottom\) - var\(--hud-action-space\)\),77px\)/);
});
