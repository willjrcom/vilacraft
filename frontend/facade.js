// Facades are lot settings, not movable construction objects. Geometry is
// derived from the real plot frontage and survives moves between rows.
export const WALL_STYLES=Object.freeze({
 classic:{name:'Alvenaria clássica',description:'Muro baixo com acabamento liso',height:1.35,color:0xc2c6bb,kind:'solid'},
 modern:{name:'Muro moderno',description:'Painéis altos e pilares grafite',height:2.05,color:0xb6bab5,kind:'solid'},
 stone:{name:'Pedra natural',description:'Blocos de pedra e frisos',height:1.8,color:0x9a9d94,kind:'solid'},
 brick:{name:'Tijolo aparente',description:'Tijolos em tons quentes',height:1.65,color:0xb57555,kind:'solid'},
 metal:{name:'Grade metálica',description:'Mureta com barras verticais',height:1.8,color:0x414c51,kind:'rail'},
 wood:{name:'Cerca ripada',description:'Ripas de madeira horizontais',height:1.65,color:0x99714a,kind:'rail'},
 picket:{name:'Cerca branca',description:'Piquetes e travessas',height:1.2,color:0xe7e9dc,kind:'rail'},
 glass:{name:'Vidro moderno',description:'Vidro e mureta de concreto',height:1.7,color:0x9abfc4,kind:'glass'},
 hedge:{name:'Cerca viva',description:'Jardim com vegetação compacta',height:1.45,color:0x597b48,kind:'solid'}
});
export const GATE_STYLES=Object.freeze({
 legacy:{name:'Portão existente',description:'Mantém o portão que já foi construído',kind:'legacy',color:0x394448},
 open:{name:'Livre',description:'Entrada sem portão',kind:'open',color:0x394448},
 metal:{name:'Duas folhas metálicas',description:'Abre para dentro em duas folhas',kind:'swing',color:0x35454a},
 wood:{name:'Duas folhas de madeira',description:'Folhas com ripas de madeira',kind:'swing',color:0x906643},
 privacy:{name:'Portão fechado',description:'Painéis sólidos com frisos',kind:'swing',color:0x616b70},
 sliding:{name:'Portão de correr',description:'Desliza lateralmente sobre trilho',kind:'slide',color:0x49575b},
 lift:{name:'Basculante',description:'A folha inteira abre para cima',kind:'lift',color:0x616e73},
 rolling:{name:'Portão de enrolar',description:'Sobe verticalmente em lâminas',kind:'roll',color:0x737e82}
});
export const SIGN_STYLES=Object.freeze({dark:{name:'Grafite',background:'#263c42',text:'#f1f4e8'},wood:{name:'Madeira',background:'#815b3d',text:'#fff7e7'},white:{name:'Branco',background:'#eeeae0',text:'#263e43'}});
const color=(v,f)=>Number.isInteger(v)&&v>=0&&v<=0xffffff?v:f;
export function normalizeFacade(raw={},special=false){
 raw=raw&&typeof raw==='object'?raw:{};
 const wall=Object.hasOwn(WALL_STYLES,raw.wall)?raw.wall:'classic',gate=Object.hasOwn(GATE_STYLES,raw.gate)?raw.gate:'legacy',signStyle=Object.hasOwn(SIGN_STYLES,raw.signStyle)?raw.signStyle:'dark';
 return {wall,gate,wallColor:color(raw.wallColor,special&&wall==='classic'?0xb8c1ba:WALL_STYLES[wall].color),gateColor:color(raw.gateColor,GATE_STYLES[gate].color),signStyle,signText:Array.from(String(raw.signText||'').replace(/[\u0000-\u001f\u007f]/g,' ').trim()).slice(0,48).join(''),signSide:['left','right','auto'].includes(raw.signSide)?raw.signSide:'auto'};
}
export function frontage(lot,special=false){
 const z=lot[lot.front],out=lot.front==='b'?1:-1;
 const mid=(lot.l+lot.r)/2;
 // Original N3 keeps the original blueprint entrance; other plots use the
 // real central 4.20m opening. Street-facing signs account for row direction.
 const left=special?(42-375)*.0335:mid-2.1,right=special?(155-375)*.0335:mid+2.1;
 return {z,out,left,right,center:(left+right)/2,width:right-left,spans:[[lot.l,left],[right,lot.r]]};
}
export function isLegacyEntryGate(rec,lot,special=false){
 if(!['gatehousemetal','gatehousewood'].includes(rec.type))return false;
 const f=frontage(lot,special);
 return Math.abs(rec.x-f.center)<.42&&Math.abs(rec.z-(f.z-f.out*.27))<.42;
}
export function signPlacement(front,style,side){
 const spans=front.out===-1?[front.spans[1],front.spans[0]]:front.spans;
 let span=side==='left'?spans[0]:side==='right'?spans[1]:front.spans.reduce((a,b)=>a[1]-a[0]>=b[1]-b[0]?a:b);
 if(span[1]-span[0]<1.3)span=front.spans.reduce((a,b)=>a[1]-a[0]>=b[1]-b[0]?a:b);
 return {x:(span[0]+span[1])/2,y:Math.max(.65,style.height*.67),w:Math.min(2.6,span[1]-span[0]-.24),z:front.z+front.out*(style.kind==='solid'&&style.height===1.45?.245:.145),out:front.out};
}
export function gateMotion(kind,progress,front,h=2.1){
 const p=Math.max(0,Math.min(1,progress)),w=front.width-.16,center=front.center,z=front.z-front.out*(kind==='slide'?.20:.10),inside=-front.out;
 if(kind==='swing'){
  const a=p*Math.PI*.50,half=w/2;
  return [-1,1].map(side=>{const hinge=center+side*half,x2=hinge-side*half*Math.cos(a),z2=z+inside*half*Math.sin(a);return {x:hinge,z,x2,z2,y:0,h,angle:side*inside*a}});
 }
 if(kind==='slide'){const shift=p*(w+.24);return [{x:center-w/2+shift,z,x2:center+w/2+shift,z2:z,y:0,h,shift}]}
 if(kind==='lift'){const a=p*Math.PI*.5,bottom=h*(1-Math.cos(a));return [{x:center-w/2,z:z+inside*h*Math.sin(a)*.5,x2:center+w/2,z2:z+inside*h*Math.sin(a)*.5,y:bottom,h:Math.max(.08,h-bottom),angle:inside*a}]}
 if(kind==='roll'){return [{x:center-w/2,z,x2:center+w/2,z2:z,y:p*h,h:Math.max(.08,h*(1-p))}]}
 return [];
}
