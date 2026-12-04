// Shared, bounded vocabulary. Older records missing a finish retain the original look.
export const FINISHES=Object.freeze({
 '':{label:'Original',roughness:.84,metalness:0},
 matte:{label:'MDF fosco',roughness:.92,metalness:0},
 satin:{label:'MDF acetinado',roughness:.38,metalness:0},
 oak:{label:'Madeira · Carvalho',roughness:.65,metalness:0,pattern:'wood',color:0xc3a176},
 walnut:{label:'Madeira · Nogueira',roughness:.67,metalness:0,pattern:'wood',color:0x846049},
 linen:{label:'Tecido · Linho',roughness:1,metalness:0,pattern:'fabric',color:0xd2c3ab},
 ceramic:{label:'Azulejo cerâmico',roughness:.34,metalness:0,pattern:'ceramic',color:0xf3eee3},
 marble:{label:'Mármore',roughness:.28,metalness:0,pattern:'marble',color:0xe9e5df},
 concrete:{label:'Cimento queimado',roughness:.85,metalness:0,pattern:'concrete',color:0xaca9a2},
 steel:{label:'Metal escovado',roughness:.33,metalness:.65,pattern:'metal',color:0xa8b2b7}
});
export const validFinish=value=>typeof value==='string'&&Object.hasOwn(FINISHES,value);
export const normalizeFinish=value=>validFinish(value)?value:'';
export const canFinish=type=>!['grassfloor','pool','poolsmall','spa','shower','glasswall','glassroof','glassrail','doorglass','doorfrench','sliding','gatemetal','gatedouble','window','widewindow'].includes(type);
