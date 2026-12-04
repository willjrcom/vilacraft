import {roofWallAim} from './construction-snap.js?v=__BUILD_ID__';

export function aimWallCabinet(cabinet,origin,direction,reach,walls,{minHeight=1.15}={}){
 let nearest=null;
 for(const wall of walls){
  const hit=roofWallAim(wall,origin,direction,reach);
  if(hit&&(!nearest||hit.t<nearest.hit.t))nearest={wall,hit};
 }
 if(!nearest)return null;
 const {wall,hit}=nearest,dx=wall.c-wall.a,dz=wall.d-wall.b,length=Math.hypot(dx,dz);
 const minY=wall.bottom+minHeight,maxY=wall.y-cabinet.h-.03;
 if(length<cabinet.w||maxY<minY)return null;
 const ux=dx/length,uz=dz/length;
 const along=Math.max(cabinet.w/2,Math.min(length-cabinet.w/2,Math.round(hit.along*20)/20));
 const wx=wall.a+ux*along,wz=wall.b+uz*along;
 const side=Math.sign((origin.x-wx)*-uz+(origin.z-wz)*ux)||1;
 const nx=-uz*side,nz=ux*side;
 const offset=(wall.thickness+cabinet.d)/2+.012;
 const y=Math.max(minY,Math.min(maxY,Math.round((origin.y+direction.y*hit.t-cabinet.h/2)*20)/20));
 return {x:wx+nx*offset,z:wz+nz*offset,y,angle:Math.atan2(nx,nz),snapped:true};
}
