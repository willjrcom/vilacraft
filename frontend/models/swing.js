// Procedural geometry and matching physical parts for swing.
export default function draw({wood,dark,metal,part}) {
 for(const x of [-.45,.45])for(const z of [-.40,.40])part(x,0,z,.07,.96,.07,wood);part(0,.94,0,1,.06,.12,wood);for(const x of [-.245,.245]){for(const off of [-.10,.10])part(x+off,.23,0,.014,.71,.028,metal,false);part(x,.20,0,.26,.045,.32,dark)}return;
}
