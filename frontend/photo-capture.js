// Bound readback to a useful photo resolution rather than the device's huge
// backing buffer. This must be called in the same frame as the WebGL render.
export function photoSize(width,height,maxEdge=1600){
 const scale=Math.min(1,maxEdge/Math.max(width,height,1));
 return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))};
}
export function copyPhotoFrame(source,target,maxEdge=1600){
 const {width,height}=photoSize(source.width,source.height,maxEdge);
 target.width=width;target.height=height;
 const context=target.getContext('2d',{alpha:false});
 if(!context)throw new Error('Não foi possível preparar a foto.');
 context.drawImage(source,0,0,width,height);
}
export function photoFile(canvas,filename){
 return new Promise((resolve,reject)=>{
  canvas.toBlob(blob=>{if(!blob){reject(new Error('Não foi possível preparar a foto.'));return}
   resolve(new File([blob],filename,{type:'image/jpeg'}));
  },'image/jpeg',.9);
 });
}
export function fileSharingAvailable(navigator,file){
 if(typeof navigator.share!=='function')return false;
 try{return typeof navigator.canShare!=='function'||navigator.canShare({files:[file]})}catch{return false}
}
