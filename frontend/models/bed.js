// Procedural geometry and matching physical parts for bed, single.
export default function draw({type,wood,white,part,legs}) {
 legs(.37,.39,.24,.12);part(0,.23,0,1,.26,1,wood);part(0,.49,0,.97,.20,.96,white);part(0,.69,.12,.97,.05,.72);part(0,.28,-.47,1,.72,.06,wood);for(const x of type==='bed'?[-.23,.23]:[0])part(x,.69,-.31,type==='bed'?.41:.73,.08,.25,white);return;
}
