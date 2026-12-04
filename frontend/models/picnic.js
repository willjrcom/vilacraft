// Procedural geometry and matching physical parts for picnic.
export default function draw({wood,part}) {
 for(const x of [-.40,.40]){part(x,0,0,.09,.91,.55,wood);for(const z of [-.39,.39])part(x,0,z,.09,.55,.09,wood)}part(0,.90,0,1,.10,.50);for(const z of [-.39,.39])part(0,.51,z,1,.10,.22);return;
}
