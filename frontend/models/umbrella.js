// Procedural geometry and matching physical parts for umbrella.
export default function draw({color,metal,part}) {
 part(0,0,0,.25,.06,.25,metal);part(0,.06,0,.025,.85,.025,metal);part(0,.83,0,1,.06,.78,color,false);part(0,.89,0,.73,.06,.68,color,false);part(0,.95,0,.40,.05,.40,color,false);return;
}
