// Procedural geometry and matching physical parts for sandbox.
export default function draw({color,wood,part}) {
 part(0,0,0,1,.08,1,wood);part(0,.08,0,.85,.54,.85,color);for(const x of [-.46,.46])part(x,.08,0,.08,.92,1,wood);for(const z of [-.46,.46])part(0,.08,z,.84,.92,.08,wood);return;
}
