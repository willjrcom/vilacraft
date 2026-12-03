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

test('placement has a permanent close icon at the right of back, independent of repeat placement',()=>{
 const b={dataset:{},title:'',attributes:{},replacements:0,replaceChildren(icon){this.icon=icon;this.replacements++},setAttribute(k,v){this.attributes[k]=v}};
 const c={$:()=>b,uiIcon:n=>n};vm.createContext(c);
 vm.runInContext(source('setBuildCancel','function clearBuildSelection'),c);
 c.setBuildCancel();assert.equal(b.icon,'close');assert.equal(b.attributes['aria-label'],'Fechar');
 c.setBuildCancel(true);assert.equal(b.icon,'close');assert.equal(b.attributes['aria-label'],'Fechar');
 c.setBuildCancel();assert.equal(b.replacements,1);
 const header=html.match(/<header class="build-object-heading">([\s\S]*?)<\/header>/)[1];
 assert.match(header,/<div class="placement-nav"><button id="buildBack"[^]*?<button id="buildCancel"[^>]*aria-label="Fechar"/);
 assert.match(html,/\$\('buildCancel'\)\.onclick=\(\)=>\{clearBuildSelection\(\)/);
 assert.match(html,/\$\('buildBack'\)\.onclick=\(\)=>\{const section=catalogSection;clearBuildSelection\(\);setBuilder\(true\)/);
 assert.doesNotMatch(html,/setBuildCancel\(true\)/);
});
test('editing frees the upper right navigation area and lets the placement panel grow without internal scrolling',()=>{
 assert.match(html,/body\.playing:has\(#placementHud:not\(\[hidden\]\),#builder:not\(\[hidden\]\),#bulkHud:not\(\[hidden\]\)\) :is\(#buildBtn,#villageBtn,#selfieBtn,#worldMapBtn\)/);
 assert.match(html,/body\.playing\.placing-held :is\(#buildBtn,#villageBtn,#selfieBtn,#worldMapBtn\)\{display:none!important\}/);
 assert.match(html,/#placementHud:not\(\[hidden\]\)\{[^}]*bottom:var\(--action-bottom\)[^}]*max-height:none[^}]*overflow:visible/);
 assert.doesNotMatch(html,/placement-scroll/);
 assert.match(html,/body\.playing:has\(#builder:not\(\[hidden\]\)\) #builder\{top:var\(--safe-ui-top\)!important/);
 assert.match(html,/#jump\{right:var\(--action-right\);bottom:calc\(var\(--move-bottom\) \+ var\(--run-size\) \+ var\(--move-gap\)\)/);
 assert.match(html,/#run\{right:var\(--action-right\);bottom:var\(--move-bottom\)/);
});
test('short landscape uses one row for placement tools and confirm, and two columns for width/depth without clipping',()=>{
 const compact=html.slice(html.indexOf('@media(max-height:450px) and (orientation:landscape){',html.indexOf('/* Editing owns')),html.indexOf('</style>'));
 assert.match(compact,/#placementHud:not\(\[hidden\]\)[^}]*display:grid;grid-template-columns:minmax\(0,1fr\) auto/);
 assert.match(compact,/\.placement-dimensions:has\(#modularDepthRow:not\(\[hidden\]\)\)\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(compact,/#placementHud #buildTools\{grid-column:1;[^}]*flex-wrap:nowrap/);
 assert.match(compact,/#placementHud \.placement-actions\{grid-column:2/);
 assert.match(compact,/#placementHud #buildScale\{grid-column:2;grid-row:1/);
 assert.match(compact,/#placementHud #buildStatus\{position:absolute;right:calc\(100% \+ 6px\)/);
});
