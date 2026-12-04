export default function draw({type,color,part}){
 if(type==='glassrail'){
  const metal=0x46545a;
  part(0,0,0,1,.065,1,metal);
  part(0,.065,0,.986,.935,.27,color,true,true);
  return;
 }
 for(const x of [-.477,.477])part(x,0,0,.046,1,1,color);
 for(const y of [.12,.96])part(0,y,0,.954,.04,.8,color);
 for(let i=1;i<=8;i++)part(i/9-.5,.16,0,.026,.8,.48,color);
}
