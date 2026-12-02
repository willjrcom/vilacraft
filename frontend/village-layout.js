// Stable coordinates: N/S are the original 20 plots. A/B extend the village
// without moving any saved object, house or player position.
export const LOT_EDGES = [-52.06,-32.06,-12.06,12.06,32.06,52.06,72.06,92.06,112.06,132.06,152.06];
const left=LOT_EDGES[0],right=LOT_EDGES.at(-1);
export const ROWS=[
 {id:'A',name:'Alameda Norte',t:-54.7165,b:-28.7165,front:'b'},
 {id:'N',name:'Norte',t:-16.7165,b:16.683,front:'b'},
 {id:'S',name:'Sul',t:28.683,b:54.683,front:'t'},
 {id:'B',name:'Alameda Sul',t:66.683,b:92.683,front:'t'}
];
export const CONDO={l:left-12,r:right+12,t:ROWS[0].t,b:ROWS[3].b,streetT:18.683,streetB:26.683,southT:28.683};
export const ROADS=[
 ...[[-26.7165,-18.7165],[18.683,26.683],[56.683,64.683]].map(([t,b])=>({l:left-10,r:right+10,t,b,axis:'x'})),
 ...[left-10,right+2].flatMap(l=>[[-18.7165,18.683],[26.683,56.683]].map(([t,b])=>({l,r:l+8,t,b,axis:'z'}))),
 {l:right+10,r:CONDO.r,t:18.683,b:26.683,axis:'x'}
];
export function createLots(){return ROWS.flatMap(row=>LOT_EDGES.slice(0,-1).map((l,i)=>({id:row.id+(i+1),name:row.id==='N'&&i===2?'Casa do Gazalzão':row.name+' · terreno '+(i+1),l,r:LOT_EDGES[i+1],t:row.t,b:row.b,front:row.front})))}
