// Procedural geometry and matching physical parts for widewindow, window.
export default function draw({color,dark,part}) {
 part(0,0,0,1,.35,1);part(0,.82,0,1,.18,1);for(const x of [-.43,.43])part(x,.35,0,.14,.47,1);part(0,.35,0,.72,.47,.18,color,true,true);part(0,.35,0,.025,.47,.25,dark,false);return;
}
