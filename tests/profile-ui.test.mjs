import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../frontend/index.html',import.meta.url),'utf8');

test('main menu is vertical and contains only play and exit',()=>{
 const actions=html.match(/<div class="start-actions" id="startChoices" hidden>(.*?)<\/div>/s)[1];
 assert.deepEqual([...actions.matchAll(/<button id="([^"]+)"/g)].map(m=>m[1]),['startWalk','startLogout']);
 assert.match(html,/#startChoices\{grid-template-columns:1fr/);
});
test('profile is read-only and edit opens a separate closable modal with fixed save',()=>{
 const overview=html.match(/<section id="profilePanel"[\s\S]+?<\/section>/)[0];
 const editor=html.match(/<dialog id="profileEditor"[\s\S]+?<\/dialog>/)[0];
 assert.match(overview,/id="editProfile"/);
 for(const id of ['profileViewName','profileViewUsername','profileViewSex','profileViewPlot'])assert.ok(overview.includes('id="'+id+'"'));
 assert.doesNotMatch(overview,/<input\b/);
 assert.match(editor,/id="profileEditorClose"/);assert.doesNotMatch(editor,/Cancelar|cancelProfile/);
 assert.match(editor,/<footer[^>]*id="profileSaveFooter"[^>]*><button id="saveColor"[^>]*form="profileForm"/);
 assert.match(html,/#profileEditor\[open\]\{display:flex;flex-direction:column/);
 assert.match(html,/profileDirty=false;avatarSelection\+\+;avatarDraft=null;avatarRemoved=false/);
});
test('wardrobe categories stay in a separate horizontal row and only item cards scroll',()=>{
 assert.match(html,/#wardrobeTabs\{flex:none;flex-wrap:nowrap;overflow-x:auto/);
 assert.match(html,/#wardrobeOptions\{[^}]*grid-auto-flow:column;[^}]*overflow-x:auto;overflow-y:hidden/);
 assert.match(html,/oldScroll=resetScroll\?0:options.scrollLeft/);
 assert.match(html,/id="wardrobePrev"/);assert.match(html,/id="wardrobeNext"/);
 assert.match(html,/options.scrollLeft=oldScroll/);
});
test('pick, place and drop use one identical bottom-right action slot',()=>{
 const carry=html.match(/<div id="carryActions">.*?<div id="prankHud"/s)[0];
 assert.ok(carry.indexOf('id="deleteAction"')<carry.indexOf('id="rotateAction"'));
 assert.ok(carry.indexOf('id="rotateAction"')<carry.indexOf('id="petAction"'));
 const placement=html.match(/<div id="placementHud" hidden>[\s\S]+?<dialog id="avatarCropDialog"/)[0];
 assert.ok(placement.indexOf('id="buildRotate"')<placement.indexOf('id="buildConfirm"'));
 assert.match(placement,/<\/div>\s*<div class="placement-actions"><button id="buildConfirm"/);
 assert.match(html,/#carryActions #petAction,#placementHud #buildConfirm\{[^}]*height:var\(--action-height\)/);
 assert.match(html,/#placementHud:not\(\[hidden\]\)\{[^}]*right:var\(--action-right\);top:auto;bottom:var\(--action-bottom\)/);
 assert.match(html,/#carryActions,body.placing-held #carryActions\{[^}]*margin-top:auto/);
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
test('context actions no longer share space with the enlarged map dialog',()=>{
 assert.match(html,/<div id="rightHud"><div id="carryActions">/);
 assert.doesNotMatch(html,/<div id="minimap"/);
 assert.match(html,/<button id="worldMapBtn"/);
 assert.match(html,/<dialog id="worldMapDialog"/);
 assert.match(html,/\$\('worldMapBtn'\)\.style\.right=\(right\+45\)/);
 assert.match(html,/if\(!\$\('worldMapDialog'\)\.open\)return/);
 assert.match(html,/#carryActions\{position:static;flex:0 1 auto;min-height:0/);
 assert.match(html,/#carryActions:not\(:has\(button:not\(\[hidden\]\)\)\)\{display:none/);
 assert.doesNotMatch(html,/#carryActions\{[^}]*position:(fixed|absolute)/);
});
test('mobile HUD anchors context actions above fixed movement controls',()=>{
 assert.match(html,/#rightHud[^{}]*body\.placing-held #rightHud[^{}]*\{--hud-bottom:var\(--action-bottom\)/);
 assert.match(html,/#placementHud:not\(\[hidden\]\)\{[^}]*bottom:var\(--action-bottom\)/);
 assert.match(html,/#run\{right:var\(--action-right\);bottom:var\(--move-bottom\)/);
 assert.match(html,/#jump\{right:var\(--action-right\);bottom:calc\(var\(--move-bottom\) \+ var\(--run-size\) \+ var\(--move-gap\)\)/);
 assert.match(html,/--action-bottom:max\(40dvh,calc\(var\(--move-bottom\) \+ var\(--run-size\) \+ var\(--jump-size\)/);
 assert.match(html,/body\.compact-header :is\(#buildBtn,#villageBtn,#selfieBtn,#worldMapBtn\)/);
 assert.doesNotMatch(html,/id="crouch"/);
});

test('profile edits are centralized and saving identity never resets wardrobe colors',()=>{
 const overview=html.match(/<section id="profilePanel"[\s\S]+?<\/section>/)[0];
 const editor=html.match(/<dialog id="profileEditor"[\s\S]+?<\/dialog>/)[0];
 assert.doesNotMatch(overview,/avatarMenuToggle|avatarChoose|avatarRemove|Cor do personagem/);
 assert.doesNotMatch(editor,/playerColor|Cor do personagem/);
 assert.match(overview,/id="editProfile"/);assert.match(overview,/id="profileWardrobe"/);
 assert.match(editor,/id="profilePhotoChoose"/);assert.match(editor,/id="profilePhotoRemove"/);
 assert.match(html,/village\.profile\(\{name,\.\.\./);
 assert.match(html,/village\.outfit\(wardrobeDraft,wardrobeTop\)/);
 assert.doesNotMatch(html,/\$\('(?:avatarMenu|avatarMenuToggle|avatarChoose|avatarRemove|playerColor|profileViewColor|profileColorSwatch)'\)/);
});

test('short landscape account dialog fills the safe viewport and uses one navigation row',()=>{
 const layout=html.split('/* Account dialogs use the real viewport, not the reserved in-game HUD area. */')[1].split('</style>')[0];
 assert.match(layout,/@media \(max-height:500px\) and \(orientation:landscape\)/);
 assert.match(layout,/#villageDialog\[open\]\{[^}]*position:fixed;[^}]*inset:calc\(env\(safe-area-inset-top,0px\) \+ 4px\)[^}]*max-height:none!important;margin:0!important;[^}]*grid-template-rows:auto minmax\(0,1fr\) auto auto/);
 assert.match(layout,/#villageDialog \.profile-header\{display:contents\}/);
 assert.match(layout,/#profileTabs\{grid-column:1;grid-row:1/);
 assert.match(layout,/#villageClose\{grid-column:2;grid-row:1/);
 assert.match(layout,/#villageDialog\[open\] \.profile-scroll\{grid-row:2;grid-column:1\/-1;min-height:0;max-height:none/);
 assert.match(layout,/#profileFooter\{grid-row:4;grid-column:1\/-1/);
 assert.match(layout,/#profileFooter button\{min-height:36px/);
});
test('compact facade preserves the preview, tabs, independent scroll and full-width save footer',()=>{
 const layout=html.split('/* Account dialogs use the real viewport, not the reserved in-game HUD area. */')[1].split('</style>')[0];
 assert.match(layout,/\.villa-image\{display:grid;[^}]*grid-template-rows:minmax\(0,1fr\) auto/);
 assert.match(layout,/\.villa-preview-frame\{grid-column:1\/-1;grid-row:1/);
 assert.match(layout,/\.villa-preview-tools\{grid-column:2;grid-row:2/);
 assert.match(layout,/#myPlot\{grid-column:1;grid-row:2/);
 assert.match(layout,/#facadePanel\{display:flex;flex-direction:column;flex:1;min-height:0/);
 assert.match(layout,/\.facade-tabs\{flex:none;position:static/);
 assert.match(layout,/#facadeWall,#facadeGate,#facadeSign\{flex:1;min-height:0;overflow-y:auto/);
 assert.match(layout,/\.facade-options\{grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
 assert.match(layout,/max-width:650px\)\{\s*\.facade-options\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
});
