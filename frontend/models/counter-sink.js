// Procedural geometry and matching physical parts for counter, sink.
export default function draw({type,white,dark,metal,part}) {
 part(0,0,0,.96,.91,.96);part(0,.91,0,1,.09,1,type==='sink'?white:dark);if(type==='sink'){part(0,.96,0,.65,.035,.56,0x9caeb3,false);part(0,1,-.30,.035,.17,.04,metal,false)}return;
}
