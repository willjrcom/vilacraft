// Procedural geometry and matching physical parts for shower.
export default function draw({color,white,metal,part}) {
 part(0,0,0,1,.04,1,white);part(-.48,.04,0,.045,.96,1,color,true,true);part(.48,.04,0,.045,.96,1,color,true,true);part(0,.04,-.48,1,.96,.045,color,true,true);part(0,.96,0,1,.04,1,metal,false);return;
}
