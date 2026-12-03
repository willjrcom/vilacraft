export const OUTFITS=Object.freeze({
 shirt:{label:'Camisa',items:[['tee','Camiseta'],['hoodie','Moletom'],['jacket','Jaqueta']],color:'color'},
 pants:{label:'Calça',items:[['jeans','Jeans'],['shorts','Bermuda'],['jogger','Moletom']],color:'pantsColor'},
 hair:{label:'Cabelo',items:[['short','Curto'],['long','Comprido'],['curly','Cacheado'],['bald','Sem cabelo']],color:'hairColor'},
 hat:{label:'Boné',items:[['none','Sem boné'],['cap','Boné'],['beanie','Gorro']],color:'hatColor'},
 glasses:{label:'Óculos',items:[['none','Sem óculos'],['round','Redondo'],['square','Quadrado'],['sunglasses','Escuro']]}
});
export const DEFAULT_OUTFIT=Object.freeze({shirt:'tee',pants:'jeans',hair:'short',hat:'none',glasses:'none',pantsColor:0x243646,hairColor:0x40312a,hatColor:0x40588c});
export const DEFAULT_SHIRT=0x496b96;
export function normalizeOutfit(input={}){
 const o={...DEFAULT_OUTFIT};for(const [key,category] of Object.entries(OUTFITS))if(category.items.some(([id])=>id===input?.[key]))o[key]=input[key];
 for(const key of ['pantsColor','hairColor','hatColor'])if(Number.isInteger(input?.[key])&&input[key]>=0&&input[key]<=0xffffff)o[key]=input[key];
 return o;
}
