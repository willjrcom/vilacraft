export const MAP_COLORS={own:'#8ce6be',built:'#e1b07a',claimed:'#778c86',free:'#547e59',player:'#85d9ff',self:'#fff'};
export function plotStatus(lot,playerId,hasBuilding=false){
 if(lot?.owner&&lot.owner===playerId)return 'own';
 if(hasBuilding)return 'built';
 return lot?.owner?'claimed':'free';
}
export function drawMinimap(c,w,h,{bounds,roads,lots,states,playerId,built,players,self,legend=true}){
 const margin=legend?31:16,k=Math.min((w-16)/(bounds.r-bounds.l),(h-margin)/(bounds.b-bounds.t)),ox=(w-(bounds.r-bounds.l)*k)/2,oz=(legend?5:8)+(h-margin-(bounds.b-bounds.t)*k)/2;
 const x=p=>(p-bounds.l)*k+ox,z=p=>(p-bounds.t)*k+oz;
 c.fillStyle='#213d39';c.fillRect(0,0,w,h);
 for(const r of roads){c.fillStyle='#73858b';c.fillRect(x(r.l),z(r.t),(r.r-r.l)*k,(r.b-r.t)*k)}
 for(const l of lots){
  const status=plotStatus(states.get(l.id),playerId,built.has(l.id)),a=x(l.l)+1,b=z(l.t)+1,ww=(l.r-l.l)*k-2,hh=(l.b-l.t)*k-2;
  c.fillStyle=MAP_COLORS[status];c.fillRect(a,b,ww,hh);
  if(status==='own'){c.strokeStyle='#ecfff4';c.lineWidth=1.6;c.strokeRect(a+.8,b+.8,ww-1.6,hh-1.6)}
  if(built.has(l.id)){const cx=a+ww/2,cy=b+hh/2,s=Math.min(ww,hh)*.28;c.fillStyle=status==='own'?'#25594d':'#765034';c.beginPath();c.moveTo(cx-s,cy);c.lineTo(cx,cy-s);c.lineTo(cx+s,cy);c.lineTo(cx+s*.7,cy);c.lineTo(cx+s*.7,cy+s);c.lineTo(cx-s*.7,cy+s);c.lineTo(cx-s*.7,cy);c.closePath();c.fill()}
 }
 for(const p of players)if(Number.isFinite(p.x)&&Number.isFinite(p.z)){c.fillStyle=MAP_COLORS.player;c.strokeStyle='#173744';c.lineWidth=1.4;c.beginPath();c.arc(x(p.x),z(p.z),4.3,0,Math.PI*2);c.fill();c.stroke()}
 c.save();c.translate(x(self.x),z(self.z));c.rotate(-self.yaw);c.fillStyle=MAP_COLORS.self;c.strokeStyle='#14262e';c.lineWidth=1.7;c.beginPath();c.moveTo(0,-8);c.lineTo(5,5);c.lineTo(0,3);c.lineTo(-5,5);c.closePath();c.fill();c.stroke();c.restore();
 if(!legend)return;
 c.fillStyle='#dcece5';c.font='16px system-ui';c.textBaseline='middle';let at=8;
 for(const [key,label] of [['own','Seu lote'],['built','Casa'],['player','Online '+players.length]]){c.fillStyle=MAP_COLORS[key];c.fillRect(at,h-15,10,10);c.fillStyle='#dcece5';c.fillText(label,at+14,h-10);at+=c.measureText(label).width+24}
}
