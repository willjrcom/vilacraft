// Procedural geometry and matching physical parts for grill.
export default function draw({dark,part}) {
 part(0,0,0,.86,.43,1);part(0,.43,0,1,.10,1,dark);for(const x of [-.45,.45])part(x,.53,0,.10,.31,1);part(0,.53,-.45,.80,.31,.10);part(0,.84,0,1,.07,1);part(0,.91,0,.44,.09,.53);return;
}
