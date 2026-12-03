import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {uiIcon} from '../frontend/ui-icons.js';

const html=readFileSync(new URL('../frontend/index.html',import.meta.url),'utf8');
const source=(start,end)=>html.slice(html.indexOf('function '+start+'('),html.indexOf(end,html.indexOf('function '+start+'(')));
const getButton=id=>html.match(new RegExp('<button id="'+id+'"[^>]*>(.*?)<\\/button>','s'))?.[1];

test('all contextual commands are icon-only with accessible labels and the same centered action slot',()=>{
 for(const id of ['petAction','buildConfirm','buildCancel','buildRotate','buildDetails','buildSignEdit']){
  assert.equal(getButton(id),'',id+' has no visible text, label or keyboard shortcut reserving space');
  assert.match(html,new RegExp('<button id="'+id+'"[^>]*aria-label="[^"]+"'));
 }
 assert.match(html,/#carryActions #petAction,#placementHud #buildConfirm\{display:grid;place-items:center;[^}]*height:var\(--action-height\)[^}]*padding:0/);
 assert.match(html,/--action-width:min\(108px,38vw\)/);
 assert.match(html,/#placementHud \.placement-actions\{[^}]*width:calc\(var\(--action-width\) - var\(--action-padding\) - var\(--action-padding\) - 2px\);align-self:flex-end/);
 assert.match(html,/#carryTools\{[^}]*flex-wrap:wrap[^}]*overflow:visible/);
 assert.doesNotMatch(html,/id="pet(?:Target|ActionLabel)"/);
});

test('the hand and placement confirmation icons have different valid vector artwork',()=>{
 const old=globalThis.document;
 try{
  globalThis.document={createElement:()=>({})};
  const hand=uiIcon('hand'),place=uiIcon('place');
  assert.match(hand.innerHTML,/viewBox="0 0 24 24".*aria-hidden="true".*<path d="/);
  assert.match(place.innerHTML,/m7 12 4 4 7-8/);
  assert.doesNotMatch(place.innerHTML,/M12 3v12/);
  assert.match(html,/\['buildConfirm','place'\]/);
  assert.notEqual(hand.innerHTML,place.innerHTML);
  assert.notEqual(hand.innerHTML,uiIcon('furniture').innerHTML);
 }finally{if(old===undefined)delete globalThis.document;else globalThis.document=old;}
});

test('pick, carry, invalid drop and release change icons and labels without repeatedly replacing the DOM',()=>{
 const nodes=new Map();
 const $=id=>{if(!nodes.has(id))nodes.set(id,{hidden:false,open:false,dataset:{},textContent:'',title:'',attrs:{},replacements:0,replaceChildren(icon){this.icon=icon;this.replacements++},setAttribute(k,v){this.attrs[k]=v},getAttribute(k){return this.attrs[k]}});return nodes.get(id)};
 $('startMenu').hidden=true;const item={label:'Escada de madeira',custom:true,buildType:'buildstairs'};
 const c={$,petAction:$('petAction'),uiIcon:n=>n,document:{body:{classList:{toggle(){}}}},mode:'walk',prankSelected:false,heldItem:null,heldPet:null,ride:null,buildDraft:null,builderOpen:false,config:{open:false},carryTarget:()=>({item}),catalog:{buildstairs:{}},performance:{now:()=>100},carryMessageUntil:0,petName:()=>''};
 vm.createContext(c);vm.runInContext(source('updatePetAction',"petAction.addEventListener"),c);
 c.updatePetAction();assert.equal(c.petAction.icon,'hand');assert.equal(c.petAction.attrs['aria-label'],'Pegar Escada de madeira');assert.equal(c.petAction.replacements,1);
 c.updatePetAction();assert.equal(c.petAction.replacements,1);
 c.heldItem=item;c.updatePetAction();assert.equal(c.petAction.icon,'place');assert.equal(c.petAction.attrs['aria-label'],'Soltar Escada de madeira');assert.equal(c.petAction.replacements,2);
 c.carryMessageUntil=250;c.updatePetAction();assert.equal($('carryNotice').hidden,false);assert.equal($('carryNotice').textContent,'Sem espaço');assert.match(c.petAction.attrs['aria-label'],/Sem espaço/);assert.equal(c.petAction.replacements,2);
 c.heldItem=null;c.updatePetAction();assert.equal($('carryNotice').hidden,true);assert.equal(c.petAction.icon,'hand');assert.equal(c.petAction.replacements,3);
});

test('repeat placement changes cancel to a confirmation icon while retaining the same control',()=>{
 const b={dataset:{},title:'',attributes:{},replacements:0,replaceChildren(icon){this.icon=icon;this.replacements++},setAttribute(k,v){this.attributes[k]=v}};
 const c={$:()=>b,uiIcon:n=>n};vm.createContext(c);
 vm.runInContext(source('setBuildCancel','function clearBuildSelection'),c);
 c.setBuildCancel();assert.equal(b.icon,'close');assert.equal(b.attributes['aria-label'],'Cancelar');
 c.setBuildCancel(true);assert.equal(b.icon,'check');assert.equal(b.attributes['aria-label'],'Concluir');
 c.setBuildCancel(true);assert.equal(b.replacements,2);
 c.setBuildCancel();assert.equal(b.icon,'close');
});
