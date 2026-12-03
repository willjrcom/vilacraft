import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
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
 assert.match(menu,/<div class="start-actions" id="startChoices" hidden><button id="startWalk" hidden disabled>Jogar/);
 assert.match(html,/\.start-access-scroll\{[^}]*min-height:0;overflow-y:auto/);
 assert.match(html,/\.start-actions\{display:grid;gap:8px;flex:none/);
 assert.match(html,/\.start-access:has\(#accountForm\[hidden\]\) #startLoginActions\{display:none\}/);
});

test('startup loading is on the access side and Play is hidden until session, world and character are ready',()=>{
 assert.match(menu,/<div class="start-access">[\s\S]*?id="startStatusCard"[^>]*data-state="loading"[\s\S]*?class="start-spinner"[\s\S]*?class="start-progress"/);
 assert.match(html,/prefers-reduced-motion:reduce/);
 const nodes=new Map(),$=id=>{if(!nodes.has(id))nodes.set(id,{hidden:false,disabled:false,open:false,showModal(){this.open=true},close(){this.open=false},textContent:''});return nodes.get(id)};
 const context=vm.createContext({$,window:{setVilaStartState:(state,message)=>{context.state=state;context.message=message}},navigator:{onLine:true},village:{player:{id:1}},online:false,worldReady:false,avatarReady:false,localAvatarPending:null,localAvatarFailed:false,enterWhenReady:false,gameOnline:()=>context.online,preparedLocalAvatar:()=>context.avatarReady});
 vm.runInContext(html.slice(html.indexOf('function syncOnlineUI(){'),html.indexOf('async function prepareLocalAvatar(){')),context);
 const run=(state,visible)=>{vm.runInContext('syncOnlineUI()',context);assert.equal(context.state,state);assert.equal($('startWalk').hidden,!visible);assert.equal($('startWalk').disabled,!visible)};
 run('loading',false);assert.match(context.message,/Carregando sua vila/);
 context.worldReady=true;context.online=true;context.localAvatarPending={};run('loading',false);assert.match(context.message,/personagem/);
 context.avatarReady=true;run('loading',false);
 context.localAvatarPending=null;context.online=false;run('loading',false);assert.match(context.message,/Conectando/);
 context.online=true;run('ready',true);
 context.localAvatarFailed=true;run('error',false);assert.equal($('retryCharacter').hidden,false);
 context.localAvatarFailed=false;context.navigator.onLine=false;context.online=false;run('error',false);
 context.navigator.onLine=true;context.online=true;run('ready',true);
});
test('session lookup reveals login after 401 and reports actual failures instead of spinning forever',async()=>{
 for(const status of [401,503]){
  const nodes=new Map(),$=id=>{if(!nodes.has(id))nodes.set(id,{hidden:true,textContent:''});return nodes.get(id)};
  const events=[],context=vm.createContext({$,window:{setVilaStartState:(state,message)=>events.push([state,message])},village:{enter:async()=>{throw Object.assign(new Error('test'),{status})}}});
  vm.runInContext(html.slice(html.indexOf('async function initVillage(){'),html.indexOf('function playerLabel(')),context);
  await vm.runInContext('initVillage()',context);
  assert.equal(events[0][0],'loading');assert.equal(events[1][0],status===401?'login':'error');assert.equal($('accountForm').hidden,false);
 }
});
