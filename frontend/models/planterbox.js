// Procedural geometry and matching physical parts for planterbox.
export default function draw({wood,part}) {
 part(0,0,0,1,.42,1);for(const x of [-.32,0,.32]){part(x,.42,0,.10,.22,.14,wood);part(x,.56,0,.34,.38,.81,0x5f904d)}return;
}
