// Recognize a deliberate double tap without treating a joystick drag as a tap.
export function createJoystickTaps({interval=340,duration=220,slop=13,distance=38}={}){
 let current=null,previous=null;
 return {
  start(id,x,y,time){current={id,x,y,time,moved:false}},
  move(id,x,y){if(current?.id===id&&Math.hypot(x-current.x,y-current.y)>slop){current.moved=true;previous=null}},
  end(id,x,y,time,cancelled=false){
   if(current?.id!==id)return false;
   const tap=current;current=null;
   if(cancelled||tap.moved||time-tap.time>duration||Math.hypot(x-tap.x,y-tap.y)>slop){previous=null;return false}
   const doubled=!!previous&&time-previous.time<=interval&&Math.hypot(x-previous.x,y-previous.y)<=distance;
   previous=doubled?null:{x,y,time};return doubled;
  },
  reset(){current=previous=null}
 };
}
