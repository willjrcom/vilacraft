// The original lot widths and IDs are preserved. Two 12 m corridors are
// inserted after lots 4 and 8; the original N3 house remains at its coordinates.
export const LOT_EDGES = [-52.06,-32.06,-12.06,12.06,32.06,52.06,72.06,92.06,112.06,132.06,152.06];
export const STREET_GAP=12;
export const lotOffset=index=>(index>=4?STREET_GAP:0)+(index>=8?STREET_GAP:0);
export function legacyPositionX(x){return x+(x>=LOT_EDGES[8]?STREET_GAP*2:x>=LOT_EDGES[4]?STREET_GAP:0)}
export function migrateLegacyObjects(list){return Array.isArray(list)?list.map(o=>o&&Number.isFinite(o.x)?{...o,x:legacyPositionX(o.x)}:o):list}
export function migrateLegacySnapshot(snapshot){return snapshot&&typeof snapshot==='object'?{...snapshot,objects:migrateLegacyObjects(snapshot.objects)}:snapshot}
export function lotOffsetById(id){const n=Number(String(id).slice(1));return Number.isInteger(n)&&n>=1&&n<=10?lotOffset(n-1):0}
const left=LOT_EDGES[0],right=LOT_EDGES.at(-1)+2*STREET_GAP;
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
 ...[LOT_EDGES[4],LOT_EDGES[8]+STREET_GAP].map(x=>({l:x+2,r:x+10,t:CONDO.t,b:CONDO.b,axis:'z'})),
 {l:right+10,r:CONDO.r,t:18.683,b:26.683,axis:'x'}
];
export function createLots(){return ROWS.flatMap(row=>LOT_EDGES.slice(0,-1).map((l,i)=>({id:row.id+(i+1),name:row.id==='N'&&i===2?'Casa do Gazalzão':row.name+' · terreno '+(i+1),l:l+lotOffset(i),r:LOT_EDGES[i+1]+lotOffset(i),t:row.t,b:row.b,front:row.front})))}
