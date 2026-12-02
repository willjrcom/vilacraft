// Render-only visibility; simulation and collision are independent of this setting.
export const VIEW_DISTANCE=Object.freeze({low:52,medium:82,high:125});
export function distanceToLot(x,z,lot){
 return Math.hypot(Math.max(lot.l-x,0,x-lot.r),Math.max(lot.t-z,0,z-lot.b));
}
export function lotVisible(lot,x,z,quality,wasVisible=true){
 return distanceToLot(x,z,lot)<=(VIEW_DISTANCE[quality]||VIEW_DISTANCE.medium)+(wasVisible?8:0);
}
