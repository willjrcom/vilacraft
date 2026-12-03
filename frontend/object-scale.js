// Scale all three dimensions together, preserving the object's proportions and server limits.
export function scaleRange({w,h,d}) {
  const min=Math.max(.5,.15/w,.05/h,.15/d);
  const max=Math.min(2,12/w,5/h,12/d);
  return {min:Math.min(100,Math.ceil(min*100-1e-8)),max:Math.max(100,Math.floor(max*100+1e-8))};
}
export function scaledDimensions(base,percent) {
  const {min,max}=scaleRange(base);
  const ratio=Math.min(max,Math.max(min,Number.isFinite(+percent)?+percent:100))/100;
  return {w:Math.min(12,Math.max(.15,base.w*ratio)),h:Math.min(5,Math.max(.05,base.h*ratio)),d:Math.min(12,Math.max(.15,base.d*ratio))};
}
