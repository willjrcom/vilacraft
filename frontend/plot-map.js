import {CONDO,ROADS,createLots} from './village-layout.js?v=__BUILD_ID__';

const NS='http://www.w3.org/2000/svg';
function element(tag,attrs={},text){const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(text!==undefined)e.textContent=text;return e}
const project=(x,z,h=0)=>[105+(x-CONDO.l)*3.7+(CONDO.b-z)*.93,58+(z-CONDO.t)*1.65+(x-CONDO.l)*.08-h];
const points=(corners)=>corners.map(c=>project(...c).join(',')).join(' ');
const polygon=(parent,corners,attrs)=>parent.appendChild(element('polygon',{points:points(corners),...attrs}));
const rect=(parent,{l,r,t,b},attrs,h=0)=>polygon(parent,[[l,t,h],[r,t,h],[r,b,h],[l,b,h]],attrs);
export function drawPlotMap(svg,states,selected,onSelect,originalHouse=true){
 svg.replaceChildren();svg.setAttribute('viewBox','74 28 '+Math.ceil((CONDO.r-CONDO.l)*3.7+(CONDO.b-CONDO.t)*.93+120)+' 305');
const defs=element('defs'),pattern=element('pattern',{id:'plotGrass',width:11,height:11,patternUnits:'userSpaceOnUse'});
 pattern.append(element('rect',{width:11,height:11,fill:'#526c47'}),element('path',{d:'M2 3h2 M8 7h2 M4 10h1',stroke:'#84a375','stroke-width':1,opacity:.6}));defs.append(pattern);svg.append(defs);
 rect(svg,CONDO,{fill:'url(#plotGrass)',stroke:'#c4c7af','stroke-width':2.6});
 // Sidewalks tracing the same public avenues as the 3D scene.
 for(const rd of ROADS.filter(r=>r.axis==='x'&&r.r-r.l>10)){
  for(const [t,b] of [[rd.t-2,rd.t],[rd.b,rd.b+2]])rect(svg,{l:CONDO.l+12,r:CONDO.r-12,t,b},{fill:'#b0b6a3',stroke:'#7b887c','stroke-width':.5});
 }
 for(const rd of ROADS){
  rect(svg,rd,{fill:'#3f5058',stroke:'#9da99b','stroke-width':1.2});
  const a=rd.axis==='x'?project(rd.l,(rd.t+rd.b)/2):project((rd.l+rd.r)/2,rd.t);
  const b=rd.axis==='x'?project(rd.r,(rd.t+rd.b)/2):project((rd.l+rd.r)/2,rd.b);
  svg.append(element('line',{x1:a[0],y1:a[1],x2:b[0],y2:b[1],stroke:'#c6c2a5','stroke-dasharray':'10 9','stroke-width':1.5}));
 }
 for(const lot of createLots()){if(!originalHouse&&lot.id==='N3')lot.name='Norte · terreno 3';
  const state=states.get(lot.id),occupied=!!state?.owner,available=!!state&&!occupied,active=selected===lot.id&&available;
  const label=occupied?(state.ownerName||'Ocupado'):available?'Livre':'Indisponível';
  const g=element('g',{'data-lot':lot.id,class:'plot-cell'+(active?' selected':'')+(available?' available':' occupied'),role:'button',tabindex:available?0:-1,'aria-disabled':String(!available),'aria-pressed':String(active),'aria-label':lot.name+' — '+label});
  const box={l:lot.l+.9,r:lot.r-.9,t:lot.t+1,b:lot.b-1};
  const color=active?'#c4ff98':available?'#69d89e':'#eb9b8e',fill=active?'#579f62':available?'#487f57':'#655b60',h=active?23:available?15:8;
  rect(g,box,{fill,stroke:color,'stroke-width':1.3});
  polygon(g,[[box.l,box.b,0],[box.r,box.b,0],[box.r,box.b,h],[box.l,box.b,h]],{fill:color,'fill-opacity':.25,stroke:color,'stroke-width':1.2});
  polygon(g,[[box.r,box.t,0],[box.r,box.b,0],[box.r,box.b,h],[box.r,box.t,h]],{fill:color,'fill-opacity':.16,stroke:color,'stroke-width':1.2});
  rect(g,box,{fill:color,'fill-opacity':active?.34:.13,stroke:color,'stroke-width':active?2.8:1.6},h);
  const [cx,cy]=project((lot.l+lot.r)/2,(lot.t+lot.b)/2,h);
  if((originalHouse&&lot.id==='N3')){
   const roof=element('path',{d:'M'+(cx-19)+' '+(cy-12)+' l19 -13 19 13 v17 h-38z',fill:'#d7c7a3',stroke:'#564c43','stroke-width':1.4});g.append(roof);
   g.append(element('path',{d:'M'+(cx-21)+' '+(cy-11)+' l21 -15 21 15',fill:'none',stroke:'#9e6242','stroke-width':4}));
   g.append(element('rect',{x:cx+24,y:cy-14,width:12,height:21,rx:3,fill:'#77cdd0',stroke:'#d5e8dd'}));
  }
  const title=element('title',{},lot.name+' · '+label);g.append(title);
  const y=cy+((originalHouse&&lot.id==='N3')?19:-1);
  g.append(element('text',{x:cx,y,'text-anchor':'middle',class:'plot-number'},(originalHouse&&lot.id==='N3')?'Gazalzão':lot.id));
  g.append(element('text',{x:cx,y:y+14,'text-anchor':'middle',class:'plot-owner'},label.length>12?label.slice(0,11)+'…':label));
  if(active)g.append(element('path',{d:'M'+(cx-5)+' '+(cy-19)+' l4 4 8 -9',fill:'none',stroke:'#f0ffe8','stroke-width':2.5,'stroke-linecap':'round','stroke-linejoin':'round','pointer-events':'none'}));
  if(available){g.addEventListener('click',()=>onSelect(lot.id));g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect(lot.id)}})}
  svg.append(g);
 }
 for(const z of [CONDO.t+4,CONDO.t+18,CONDO.b-18,CONDO.b-4]){
  for(const x of [CONDO.l+1,CONDO.r-1]){
   const [a,b]=project(x,z);
   svg.append(element('ellipse',{cx:a+5,cy:b+2,rx:7,ry:3,fill:'#273b34',opacity:.55}),element('rect',{x:a-1,y:b-9,width:2,height:9,fill:'#9a7653'}),element('circle',{cx:a,cy:b-9,r:7,fill:'#4e754a',stroke:'#8daa70','stroke-width':1.2}),element('circle',{cx:a-2,cy:b-12,r:4,fill:'#88a76d'}));
  }
 }
 const [x,y]=project(CONDO.r-1,(CONDO.streetT+CONDO.streetB)/2);
 svg.append(element('rect',{x:x-31,y:y-17,width:62,height:22,rx:6,fill:'#263b3b',stroke:'#d4ba86'}),element('text',{x,y:y-3,'text-anchor':'middle',fill:'#f3e8cf','font-size':10,'font-weight':700},'PORTARIA'));
}
