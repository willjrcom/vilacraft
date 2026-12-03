// Keep non-essential simulation tasks from interrupting player input and rendering.
// A faulty subsystem is retried with a bounded backoff, not on every single frame.
export function createFrameGuard({now=()=>performance.now(),onError=(phase,error)=>console.error('VilaCraft · '+phase,error),onRecovery=()=>{}}={}){
 const failures=new Map();
 return {
  run(phase,task,...args){
   const previous=failures.get(phase),time=now();
   if(previous&&time<previous.retryAt)return false;
   try{
    task(...args);
    if(previous){failures.delete(phase);onRecovery(phase)}
    return true;
   }catch(error){
    const attempts=(previous?.attempts||0)+1;
    failures.set(phase,{attempts,retryAt:time+Math.min(8000,250*2**Math.min(attempts-1,5))});
    // Log on the first failure and when the message changes, without flooding
    // the console or allocating thousands of exceptions on mobile.
    const info=failures.get(phase);info.message=String(error);
    if(!previous||previous.message!==info.message)onError(phase,error);
    return false;
   }
  },
  reset(){failures.clear()}
 };
}
