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
const p={id:'player',name:'Teste',username:'teste',condo:'original',originalVilla:true,houseAccess:false,lot:'N4',revision:2,objectCount:8,hasConstruction:true,archived:false,protected:false};
const owner={...p,id:'owner',name:'Dono',username:'dono',houseAccess:true,lot:'N3',protected:true};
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
   else if(path.endsWith('/house-access'))players[1].houseAccess=data.allow;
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
 const actions=row=>row.children[3].children;
 assert.equal(actions(ownerRow).some(n=>n.tag==='button'),false);
 assert.equal(actions(outsideRow).some(n=>n.title==='Autorizar'),false);
 actions(guestRow).find(n=>n.title==='Autorizar').onclick();
 assert.equal($('actionDialog').open,true);
 assert.equal(calls.some(c=>c.path.endsWith('house-access')),false);
 await $('dialogAccept').onclick();
 assert.equal($('countAccess').textContent,2);
 assert.equal(calls.find(c=>c.path.endsWith('house-access')).data.allow,true);
 const updated=$('players').children[1];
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
 assert.match(index,/\(!sharedAccessRefresh&&\(heldItem\|\|heldPet\|\|buildDraft\)\)/);
 const admin=read('backend/admin.go');
 assert.match(admin,/adminOnly\(a\.adminHouseAccess\)/);
 assert.match(admin,/adminOnly\(a\.adminMove\)/);
 assert.match(admin,/adminOnly\(a\.adminDeleteConstruction\)/);
 assert.match(admin,/ADMIN_PASSWORD/);
 assert.match(admin,/admin_construction_backups/);
 assert.doesNotMatch(source,/password:\s*['"]admin['"]/);
});
