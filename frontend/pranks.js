// These tools are reusable, never inventory items, and never saved into a lot.
export const PRANK_TOOLS=Object.freeze({
 spray:{name:'Spray',icon:'🎨',hint:'Mire na parede e confirme. Depois, arraste sobre ela para pintar.',range:4,repeat:true,ttl:600000},
 clean:{name:'Esponja',icon:'🧽',hint:'Mire numa marca para limpar. Segure para continuar.',range:4,repeat:true},
 balloon:{name:'Balão de água',icon:'🎈',hint:'Mire e arremesse um balão.',range:10,ttl:2000},
 paper:{name:'Papel higiênico',icon:'🧻',hint:'Mire numa árvore, parede ou móvel.',range:4,ttl:300000},
 banana:{name:'Casca de banana',icon:'🍌',hint:'Mire no chão para deixar uma casca.',range:3.5,ttl:120000,trap:true},
 egg:{name:'Ovo',icon:'🥚',hint:'Arremesse para deixar uma marca temporária.',range:10,ttl:90000},
 cushion:{name:'Almofada sonora',icon:'💨',hint:'Deixe no chão ou assento; dispara quando alguém se aproxima.',range:3.5,ttl:300000,trap:true},
 surprise:{name:'Caixa surpresa',icon:'🎁',hint:'Deixe uma caixa que se abre ao aproximar.',range:3.5,ttl:300000,trap:true},
 water:{name:'Pistola de água',icon:'💦',hint:'Segure Usar para lançar jatos de água.',range:10,repeat:true,ttl:2000},
 fireworks:{name:'Fogos de artifício',icon:'🎆',hint:'Mire no chão para lançar fogos coloridos.',range:6,ttl:4000}
});
export const MAX_PRANKS=512;
const finite=v=>typeof v==='number'&&Number.isFinite(v);
export const isTrap=kind=>!!PRANK_TOOLS[kind]?.trap;
const cleanable=kind=>['spray','egg','paper'].includes(kind)||isTrap(kind);
export function duration(kind,surface){return kind==='egg'&&!surface?2000:PRANK_TOOLS[kind]?.ttl||0}
export function validPrankEvent(e){
 return !!(e&&typeof e.id==='string'&&e.id.length>0&&e.id.length<=80&&Object.hasOwn(PRANK_TOOLS,e.kind)&&duration(e.kind,e.surface)&&
 [e.x,e.y,e.z,e.nx,e.ny,e.nz,e.fromX,e.fromY,e.fromZ,e.created,e.expires].every(finite)&&
 e.expires>e.created&&e.expires-e.created<=duration(e.kind,e.surface)+1&&Math.abs(Math.hypot(e.nx,e.ny,e.nz)-1)<.15&&
 Number.isInteger(e.color)&&e.color>=0&&e.color<=0xffffff);
}
// All visual lifetimes are converted to the local monotonic clock. This
// avoids device clock skew and replaying old projectiles on reconnect.
export class PrankStore{
 constructor(){this.events=new Map();this.serial=0}
 apply(message,now=performance.now()){
  if(message?.type==='prank-state'){
   const next=new Map();
   for(const e of (Array.isArray(message.events)?message.events:[]).slice(-MAX_PRANKS))this.insert(e,message.now,now,next);
   this.events=next;
  }else if(message?.type==='prank')this.insert(message.event,message.now,now,this.events);
  else if(message?.type==='prank-remove'&&Array.isArray(message.ids))for(const id of message.ids)this.events.delete(id);
 }
 insert(e,serverNow,now,target){
  if(!validPrankEvent(e)||!finite(serverNow)||e.expires<=serverNow)return;
  const age=Math.max(0,serverNow-e.created),remaining=Math.min(duration(e.kind,e.surface),e.expires-serverNow);
  target.set(e.id,{...e,born:now-age,deadline:now+remaining});
  while(target.size>MAX_PRANKS)target.delete(target.keys().next().value);
 }
 prune(now=performance.now()){for(const [id,e] of this.events)if(e.deadline<=now)this.events.delete(id)}
 clear(){this.events.clear()}
 local(action,position,ownLot,now=performance.now()){
  this.prune(now);
  if(action.kind==='clean'||action.kind==='cleanlot'||action.kind==='sprayerase'){
   const ids=[];
   for(const [id,e] of this.events){
    if(!cleanable(e.kind))continue;
    const dx=e.x-action.x,dy=e.y-action.y,dz=e.z-action.z;
    const distance=Math.hypot(dx,dy,dz);
    if(action.kind==='sprayerase'){
     if(e.kind==='spray'&&distance<=.35&&e.nx*action.nx+e.ny*action.ny+e.nz*action.nz>.995&&Math.abs(dx*action.nx+dy*action.ny+dz*action.nz)<.026)ids.push(id);
    }else if(action.kind==='clean'?distance<=.75:ownLot&&e.x>=ownLot.l&&e.x<=ownLot.r&&e.z>=ownLot.t&&e.z<=ownLot.b)ids.push(id);
   }
   this.apply({type:'prank-remove',ids},now);return null;
  }
  if(action.kind==='trigger'){
   const e=this.events.get(action.eventId);
   if(e&&isTrap(e.kind)&&Math.hypot(e.x-position.x,e.z-position.z)<=1.25&&Math.abs(e.y-position.y)<=1.4){this.events.delete(e.id);return {type:'prank-trigger',kind:e.kind,target:'local',x:e.x,y:e.y,z:e.z}}
   return null;
  }
  const wallClock=Date.now(),e={...action,id:'local-'+(++this.serial),actor:'local',fromX:position.x,fromY:position.y+1.25,fromZ:position.z,created:wallClock,expires:wallClock+duration(action.kind,action.surface)};
  this.apply({type:'prank',event:e,now:wallClock},now);return null;
 }
}
