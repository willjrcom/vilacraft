import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const html=readFileSync(new URL('../frontend/index.html',import.meta.url),'utf8');
const menu=html.slice(html.indexOf('<section id="startMenu"'),html.indexOf('<dialog id="registerDialog"'));
test('start menu uses existing branded art beside the login in landscape and stacks in portrait',()=>{
 assert.match(menu,/<aside class="start-visual"[\s\S]*?<img src="\.\/assets\/vilacraft-share-v2\.jpg"/);
 assert.ok(existsSync(new URL('../frontend/assets/vilacraft-share-v2.jpg',import.meta.url)));
 assert.ok(menu.indexOf('class="start-visual"')<menu.indexOf('class="start-access"'));
 assert.match(html,/\.start-card\{display:grid;grid-template-columns:minmax\(0,1\.12fr\) minmax\(0,1fr\)/);
 assert.match(html,/@media\(orientation:portrait\) and \(max-width:720px\)\{[\s\S]*?\.start-card\{[^}]*grid-template-columns:minmax\(0,1fr\)/);
 assert.match(html,/@media\(orientation:landscape\) and \(max-height:480px\)\{[\s\S]*?\.start-card\{height:100%/);
 assert.doesNotMatch(html,/login-landscape|loginPortrait|screen\.orientation\.lock\('portrait'\)/);
});
test('login and play actions are outside the scrolling form and install actions do not occupy their column',()=>{
 assert.match(menu,/<\/aside>\s*<div class="start-access">/);
 for(const id of ['installApp','appUpdate','appRetry','appBuildVersion'])assert.ok(menu.indexOf('id="'+id+'"')<menu.indexOf('</aside>'));
 assert.match(menu,/<\/form>[\s\S]*?<\/div>\s*<div class="start-login-actions" id="startLoginActions"><button type="submit" id="accountLogin" form="accountForm">Entrar/);
 assert.match(menu,/<div class="start-actions" id="startChoices" hidden><button id="startWalk" disabled>Jogar/);
 assert.match(html,/\.start-access-scroll\{[^}]*min-height:0;overflow-y:auto/);
 assert.match(html,/\.start-actions\{display:grid;gap:8px;flex:none/);
 assert.match(html,/\.start-access:has\(#accountForm\[hidden\]\) #startLoginActions\{display:none\}/);
});
