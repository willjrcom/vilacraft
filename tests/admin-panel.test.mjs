import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const source=read('frontend/admin.js');
const index=read('frontend/index.html');

class Node {
 constructor(tag='div'){this.tag=tag;this.children=[];this.hidden=false;this.disabled=false;this.open=false;this.value='';this.textContent='';this.attrs={};this.elements={username:{value:'admin'},password:{value:''}}}
 append(...children){this.children.push(...children)}
 prepend(...children){this.children.unshift(...children)}
 replaceChildren(...children){this.children=children}
 setAttribute(key,value){this.attrs[key]=value}
 addEventListener(){}
 showModal(){this.open=true}
 close(){this.open=false}
}
const p={id:'player',name:'Teste',username:'teste',condo:'original',originalVilla:true,houseAccess:false,houseEdit:false,lot:'N4',revision:2,objectCount:8,hasConstruction:true,archived:false,protected:false};
const owner={...p,id:'owner',name:'Dono',username:'dono',houseAccess:true,houseEdit:true,lot:'N3',protected:true};
const outsider={...p,id:'other',name:'Outra vila',username:'outra',condo:'other',originalVilla:false,lot:'',hasConstruction:false};
const lots=[{id:'N3',condo:'original',available:false,owner:'owner',ownerName:'Dono'},{id:'N4',condo:'original',available:false,owner:'player',ownerName:'Teste'},{id:'N2',condo:'original',available:true,owner:'',ownerName:''}];
test('admin dashboard isolates login, protects principal and submits confirmed actions',async()=>{
 const calls=[], nodes=new Map();const $=id=>{if(!nodes.has(id))nodes.set(id,new Node());return nodes.get(id)};
 $('filter').value='all';$('loginPanel').hidden=false;
 let authorized=false, players=[owner,{...p},outsider],mapState;
 const context=vm.createContext({
  document:{getElementById:$,createElement:tag=>new Node(tag),createTextNode:s=>s},
  uiIcon:name=>({icon:name}),createLots:()=>lots.map(l=>({...l,name:l.id})),drawPlotMap:(svg,states,selected,onSelect,original)=>mapState={states,selected,onSelect,original},
  Option:class{constructor(text,value){Object.assign(this,{text,value})}},
  fetch:async(url,options)=>{
   const path=url.replace('/api/admin/','');const data=options.body?JSON.parse(options.body):undefined;
   calls.push({path,data,method:options.method,credentials:options.credentials});
   let status=200,body={ok:true};
   if(path==='session'&&!authorized){status=401;body={error:'Login'}}
   else if(path==='login'){authorized=true}
   else if(path==='world')body={players,lots};
   else if(path.endsWith('/house-access')){players[1].houseAccess=data.allow;if(!data.allow)players[1].houseEdit=false;}
   else if(path.endsWith('/house-edit'))players[1].houseEdit=data.allow;
   else if(path.endsWith('/move'))Object.assign(players[1],{lot:data.lot,revision:3});
   else if(path.endsWith('/delete'))Object.assign(players[1],{hasConstruction:false,objectCount:0,revision:4});
   else if(path==='logout')authorized=false;
   return {ok:status===200,status,json:async()=>body};
  }
 });
 await vm.runInContext('(async()=>{'+source.replace(/^import .*;\s*$/gm,'')+'})()',context);
 assert.equal($('dashboard').hidden,true);
 $('loginForm').elements.password.value='secret';
 await $('loginForm').onsubmit({preventDefault(){},currentTarget:$('loginForm')});
 assert.equal($('dashboard').hidden,false);
 assert.equal($('countPlayers').textContent,3);
 assert.equal($('countAccess').textContent,1);
 const [ownerRow,guestRow,outsideRow]=$('players').children;
 const access=row=>row.children[1];
 const edit=row=>row.children[2];
 const actions=row=>row.children[2].children;
 assert.equal($('viewTitle').textContent,'Acesso dos jogadores');
 assert.equal(access(ownerRow).tag,'div');
 assert.equal(access(outsideRow).tag,'div');
 assert.equal(edit(ownerRow).tag,'div');
 assert.equal(edit(outsideRow).tag,'div');
 assert.equal(edit(guestRow).disabled,true);
 edit(guestRow).onclick();assert.equal($('actionDialog').open,false);
 assert.equal(access(guestRow).attrs.role,'switch');
 assert.equal(access(guestRow).attrs['aria-checked'],'false');
 assert.equal(access(guestRow).title,'Liberar acesso à casa principal');
 assert.equal(access(guestRow).children[0].children[1].textContent,'Liberar acesso');
 $('filter').value='denied';$('filter').onchange();
 assert.equal($('players').children.length,1);
 $('filter').value='all';$('filter').onchange();
 access($('players').children[1]).onclick();
 assert.equal($('actionDialog').open,true);
 assert.equal($('dialogTitle').textContent,'Liberar acesso');
 assert.equal(calls.some(c=>c.path.endsWith('house-access')),false);
 await $('dialogAccept').onclick();
 assert.equal($('countAccess').textContent,2);
 assert.equal(calls.find(c=>c.path.endsWith('house-access')).data.allow,true);
 assert.equal(access($('players').children[1]).attrs['aria-checked'],'true');
 assert.equal(access($('players').children[1]).children[0].children[0].textContent,'Acesso liberado');
 assert.match($('status').textContent,/liberado/);
 const editable=()=>edit($('players').children[1]);
 assert.equal(editable().disabled,false);
 assert.equal(editable().attrs['aria-checked'],'false');
 editable().onclick();
 assert.equal($('dialogTitle').textContent,'Liberar edição');
 assert.equal(calls.some(c=>c.path.endsWith('house-edit')),false);
 await $('dialogAccept').onclick();
 assert.equal(calls.find(c=>c.path.endsWith('house-edit')).data.allow,true);
 assert.equal(editable().attrs['aria-checked'],'true');
 $('filter').value='editors';$('filter').onchange();
 assert.equal($('players').children.length,2);
 $('filter').value='all';$('filter').onchange();
 editable().onclick();await $('dialogAccept').onclick();
 assert.equal(editable().attrs['aria-checked'],'false');
 assert.equal(access($('players').children[1]).attrs['aria-checked'],'true');
 assert.equal(calls.filter(c=>c.path.endsWith('house-edit')).at(-1).data.allow,false);
 editable().onclick();await $('dialogAccept').onclick();
 assert.equal(editable().attrs['aria-checked'],'true');
 access($('players').children[1]).onclick();
 assert.equal($('dialogTitle').textContent,'Bloquear acesso');
 $('dialogClose').onclick();
 assert.equal($('actionDialog').open,false);
 assert.equal(calls.filter(c=>c.path.endsWith('house-access')).length,1);
 access($('players').children[1]).onclick();
 await $('dialogAccept').onclick();
 assert.equal($('countAccess').textContent,1);
 assert.equal(edit($('players').children[1]).attrs['aria-checked'],'false');
 assert.equal(edit($('players').children[1]).disabled,true);
 assert.equal(calls.filter(c=>c.path.endsWith('house-access')).at(-1).data.allow,false);
 assert.match($('status').textContent,/bloqueado/);
 $('filter').value='denied';$('filter').onchange();
 $('landTab').onclick();
 assert.equal($('accessTab').attrs['aria-pressed'],'false');
 assert.equal($('landTab').attrs['aria-pressed'],'true');
 assert.equal($('houseSummary').hidden,true);
 assert.equal($('filter').value,'all');
 assert.equal($('viewTitle').textContent,'Terrenos dos jogadores');
 assert.equal($('players').children.length,3);
 assert.equal(actions($('players').children[0]).some(n=>n.tag==='button'),false);
 const updated=$('players').children[1];
 assert.equal(updated.children.some(n=>n.attrs?.role==='switch'),false);
 actions(updated).find(n=>n.title==='Trocar terreno').onclick();
 assert.equal(mapState.states.get('N3').owner,'owner');
 assert.equal(mapState.states.get('N2').owner,'');
 mapState.onSelect('N2');
 assert.equal($('lotSelect').value,'N2');
 await $('dialogAccept').onclick();
 assert.deepEqual(calls.find(c=>c.path.endsWith('/move')).data,{from:'N4',lot:'N2',revision:2});
 actions($('players').children[1]).find(n=>n.title==='Excluir construção').onclick();
 assert.equal(calls.some(c=>c.path.endsWith('/delete')),false);
 await $('dialogAccept').onclick();
 assert.deepEqual(calls.find(c=>c.path.endsWith('/delete')).data,{from:'N2',revision:3,confirm:true});
 $('accessTab').onclick();
 assert.equal($('filter').value,'denied');
 assert.equal($('players').children.length,1);
 assert.equal(access($('players').children[0]).attrs['aria-checked'],'false');
 assert.ok(calls.every(c=>c.credentials==='same-origin'));
 await $('logout').onclick();
 assert.equal($('dashboard').hidden,true);
 assert.equal($('players').children.length,0);
});
test('admin reuses game visual controls and permissions are checked in game',()=>{
 assert.match(source,/from '\.\/ui-icons\.js/);
 assert.match(source,/from '\.\/plot-map\.js/);
 assert.match(index,/world\.player\.houseAccess\)loadHousePortraits\(\);else hideHousePortraits\(\)/);
 assert.match(index,/world\.player\.houseAccess===false/);
 assert.match(index,/returnCarried\(false\)/);
 assert.match(index,/\(!sharedAccessRefresh&&!recoverPlacement&&\(heldItem\|\|heldPet\|\|buildDraft\)\)/);
 const admin=read('backend/admin.go');
 assert.match(admin,/adminOnly\(a\.adminHouseAccess\)/);
 assert.match(admin,/adminOnly\(a\.adminHouseEdit\)/);
 assert.match(index,/const editRevoked=.*!l\.editable/);
 assert.match(admin,/adminOnly\(a\.adminMove\)/);
 assert.match(admin,/adminOnly\(a\.adminDeleteConstruction\)/);
 assert.match(admin,/ADMIN_PASSWORD/);
 assert.match(admin,/admin_construction_backups/);
 assert.doesNotMatch(source,/password:\s*['"]admin['"]/);
});

test('admin uses dedicated compact access and construction views on phones',()=>{
 const html=read('frontend/admin.html');
 assert.match(html,/id="accessTab"[^>]*aria-pressed="true">Casa principal/);
 assert.match(html,/id="landTab"[^>]*aria-pressed="false">Terrenos e construções/);
 assert.match(html,/\.player-access\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}/);
 assert.match(html,/\.access-toggle\[aria-checked=true\] \.switch-thumb/);
 assert.match(html,/\.player-land\{grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\)\}/);
 assert.match(source,/if\(view==='access'\)row\.append\(accessControl\(p\),accessControl\(p,true\)\);\s*else row\.append\(\.\.\.landControls\(p\)\)/);
});

test('revoking just editing returns carried items in the main house without ejecting the visitor',()=>{
 const start=index.indexOf('function applySharedWorld(world){');
 const body=index.slice(start,index.indexOf(' flushLocalStore();',start));
 let restored=false,cleared=false,stopped=false,hidden=false;
 const c=vm.createContext({
  mode:'walk',heldItem:{custom:true,lastPosition:{x:0,z:0}},heldPet:null,buildDraft:{x:0,z:0},buildEditSource:null,
  lotAt:x=>({id:x===0?'N3':'N4'}),cam:{position:{x:0,z:0}},sharedPending:0,sharedRefresh:false,
  config:{open:false},ride:true,propertyEditItem:null,restrictedPosition:()=>false,
  hideHousePortraits:()=>{hidden=true},stopRide:()=>{stopped=true},$:()=>({open:false})
 });
 c.returnCarried=save=>{assert.equal(save,false);restored=true;c.heldItem=null;};
 c.clearBuildSelection=()=>{cleared=true;c.buildDraft=null};
 vm.runInContext(body+' return true;}',c);
 const world={player:{originalVilla:true,houseAccess:true},lots:[{id:'N3',editable:false,visitable:true}]};
 assert.equal(c.applySharedWorld(world),true);
 assert.ok(restored&&cleared);assert.equal(stopped,false);assert.equal(hidden,false);
 // A separate construction in the player's own lot is not discarded.
 restored=false;cleared=false;c.heldItem={custom:true,lastPosition:{x:1,z:1}};c.buildDraft=null;
 assert.equal(c.applySharedWorld(world),false);assert.equal(restored,false);assert.equal(c.sharedRefresh,true);
});
