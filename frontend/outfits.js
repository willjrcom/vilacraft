export const OUTFITS=Object.freeze({
 shirt:{label:'Camisa',items:[['tee','Camiseta'],['hoodie','Moletom'],['jacket','Jaqueta'],['tank','Regata'],['blouse','Blusa casual'],['formal','Camisa social'],['punk','Jaqueta punk'],['work','Camisa de trabalho']],color:'color'},
 pants:{label:'Calça',items:[['jeans','Jeans'],['shorts','Bermuda'],['jogger','Moletom'],['formal','Calça social'],['punk','Calça punk'],['work','Calça de trabalho']],color:'pantsColor'},
 shoes:{label:'Calçados',items:[['casual','Tênis'],['formal','Sapato social'],['boots','Botas'],['summer','Calçado de verão'],['flipflops','Chinelo'],['sandals','Sandália']],color:'shoesColor'},
 hair:{label:'Cabelo',items:[['short','Curto'],['long','Comprido'],['curly','Cacheado'],['ponytail','Rabo de cavalo'],['styled','Penteado'],['punk','Despojado'],['bald','Sem cabelo']],color:'hairColor'},
 hat:{label:'Boné',items:[['none','Sem boné'],['cap','Boné'],['beanie','Gorro']],color:'hatColor'},
 glasses:{label:'Óculos',items:[['none','Sem óculos'],['round','Redondo'],['square','Quadrado'],['sunglasses','Escuro'],['aviator','Aviador'],['clear','Armação clara']],color:'glassesColor'},
 earrings:{label:'Brincos',items:[['none','Sem brincos'],['stud','Ponto de luz'],['hoop','Argola'],['drop','Pendente']],color:'earringsColor'}
});
export const DEFAULT_OUTFIT=Object.freeze({shirt:'tee',pants:'jeans',shoes:'casual',hair:'short',hat:'none',glasses:'none',earrings:'none',shoesColor:0x343e47,glassesColor:0x273137,earringsColor:0xd2aa59,pantsColor:0x243646,hairColor:0x40312a,hatColor:0x40588c});
export const DEFAULT_SHIRT=0x496b96;
export function normalizeOutfit(input={}){
 const o={...DEFAULT_OUTFIT};if(input?.sex==='male'||input?.sex==='female')o.sex=input.sex;for(const [key,category] of Object.entries(OUTFITS))if(category.items.some(([id])=>id===input?.[key]))o[key]=input[key];
 for(const key of ['pantsColor','hairColor','hatColor','shoesColor','glassesColor','earringsColor'])if(Number.isInteger(input?.[key])&&input[key]>=0&&input[key]<=0xffffff)o[key]=input[key];
 return o;
}

// Presets deliberately reuse the supported meshes; changing a preset's color
// keeps the same server-compatible outfit representation.
export function wardrobePresets(category){
 const colors={
  shirt:[['azul',0x487cb1],['vermelho',0xb84a49],['laranja',0xd88942]],
  hair:[['castanho',0x503829],['preto',0x201b19],['loiro',0xc7a76b],['ruivo',0xa65732],['grisalho',0xb1a9a1]],
  shoes:[['preto',0x252a30],['branco',0xd8d9d3],['azul',0x487cb1],['rosa',0xc3758a],['marrom',0x815744]],
  glasses:[['preto',0x273137],['azul',0x477aa6],['vermelho',0xb84a49],['dourado',0xc5a459],['rosa',0xc3758a]],
  earrings:[['dourado',0xd2aa59],['prata',0xc6d0d2],['rosa',0xcd88a0]],
  shorts:[['azul',0x3c668b],['preto',0x222a31],['areia',0xb6a383],['verde',0x617b52],['vermelho',0xa74b48],['cinza',0x777e82],['branco',0xd8d8cf],['marrom',0x7a5745],['roxo',0x775c88],['laranja',0xcb8045]],
  pants:[['azul',0x304f70],['preto',0x262b31]]
 };
 if(category==='shirt')return OUTFITS.shirt.items.flatMap(([id,label])=>colors.shirt.map(([name,color])=>({id,label:`${label} · ${name}`,color})));
 if(category==='pants')return OUTFITS.pants.items.flatMap(([id,label])=>(id==='shorts'?colors.shorts:colors.pants).map(([name,color])=>({id,label:`${label} · ${name}`,color})));
 if(category==='hair'){
  const choices=OUTFITS.hair.items.flatMap(([id,label])=>id==='bald'?[{id,label}]:colors.hair.map(([name,color])=>({id,label:`${label} · ${name}`,color})));
  return choices;
 }
 if(['shoes','glasses','earrings'].includes(category))return OUTFITS[category].items.flatMap(([id,label])=>id==='none'?[{id,label}]:colors[category].map(([name,color])=>({id,label:`${label} · ${name}`,color})));
 return (OUTFITS[category]?.items||[]).map(([id,label])=>({id,label}));
}
