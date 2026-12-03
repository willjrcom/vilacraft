const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
export function normalizeHex(value){const s=String(value).trim().replace(/^#/,'');return /^[0-9a-f]{6}$/i.test(s)?'#'+s.toLowerCase():/^[0-9a-f]{3}$/i.test(s)?'#'+[...s.toLowerCase()].map(c=>c+c).join(''):null}
export function hsvToHex(h,s,v){
 h=((h%360)+360)%360;s=clamp(s,0,100)/100;v=clamp(v,0,100)/100;
 const c=v*s,x=c*(1-Math.abs(h/60%2-1)),m=v-c;
 const rgb=[[c,x,0],[x,c,0],[0,c,x],[0,x,c],[x,0,c],[c,0,x]][Math.floor(h/60)];
 return '#'+rgb.map(n=>Math.round((n+m)*255).toString(16).padStart(2,'0')).join('');
}
export function hexToHsv(hex){
 const value=normalizeHex(hex)||'#000000',rgb=[1,3,5].map(i=>parseInt(value.slice(i,i+2),16)/255),[r,g,b]=rgb,max=Math.max(...rgb),min=Math.min(...rgb),d=max-min;
 const hue=d===0?0:max===r?60*((g-b)/d%6):max===g?60*((b-r)/d+2):60*((r-g)/d+4);
 return {h:(hue+360)%360,s:max?d/max*100:0,v:max*100};
}
const PALETTE=['#f8f5ec','#dfd8c8','#bdc5b9','#899791','#526269','#26373d','#201d20','#78543c','#b48054','#ddae7d','#f1c7a4','#f2a9a4','#b64e4e','#e38d52','#f0c75e','#a0b969','#52794d','#4a9c86','#6bc3c7','#4e83bd','#314f87','#8274b7','#ba78aa','#f55e8b'];
export function installColorPickers(root=document){
 const $=id=>root.getElementById(id),dialog=$('gameColorDialog'),palette=$('gameColorPalette'),apply=$('gameColorApply'),hex=$('gameColorHex'),sliders=[$('gameHue'),$('gameSat'),$('gameVal')],sample=$('gameColorSample');
 let active=null,draft='#000000';
 function show(value,keepSliders=false,keepHex=false){
  draft=value;if(!keepHex)hex.value=value;
  if(!keepSliders){const {h,s,v}=hexToHsv(value);[h,s,v].forEach((n,i)=>sliders[i].value=n)}
  sample.style.backgroundColor=value;sample.textContent=value.toUpperCase();sample.style.color=hexToHsv(value).v>65?'#172c32':'#fff';
  sliders[1].style.background='linear-gradient(to right,#aaa,'+hsvToHex(+sliders[0].value,100,+sliders[2].value)+')';sliders[2].style.background='linear-gradient(to right,#000,'+hsvToHex(+sliders[0].value,+sliders[1].value,100)+')';
  apply.disabled=false;hex.setAttribute('aria-invalid','false');
  for(const b of palette.children)b.setAttribute('aria-pressed',String(b.dataset.color===value));
 }
 for(const color of PALETTE){const b=root.createElement('button');b.type='button';b.dataset.color=color;b.style.backgroundColor=color;b.setAttribute('aria-label',color);b.onclick=()=>show(color);palette.append(b)}
 for(const input of root.querySelectorAll('input[data-game-color]')){
  const button=root.createElement('button'),swatch=root.createElement('span'),label=root.createElement('span');button.type='button';button.className='game-color-trigger';swatch.className='game-color-swatch';button.append(swatch,label);input.after(button);
  const sync=()=>{const color=normalizeHex(input.value)||'#000000';swatch.style.backgroundColor=color;label.textContent=color.toUpperCase();button.disabled=input.disabled;button.setAttribute('aria-label','Selecionar cor '+color)};
  sync();new MutationObserver(sync).observe(input,{attributes:true,attributeFilter:['value','disabled']});input.addEventListener('input',sync);input.addEventListener('change',sync);
  button.onclick=()=>{active=input;show(normalizeHex(input.value)||'#000000');dialog.showModal()};
 }
 for(const slider of sliders)slider.oninput=()=>show(hsvToHex(...sliders.map(s=>+s.value)),true);
 hex.oninput=()=>{const v=normalizeHex(hex.value);if(v)show(v,false,true);else{apply.disabled=true;hex.setAttribute('aria-invalid','true')}};
 $('gameColorCancel').onclick=()=>dialog.close();
 apply.onclick=()=>{if(!active||apply.disabled)return;const input=active;input.value=draft;input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));dialog.close()};
 dialog.addEventListener('close',()=>{active=null});
}
