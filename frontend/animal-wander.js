// Autonomous, short-horizon exploration. Each decision is drawn at runtime;
// the caller supplies the same walkability rules used for actual movement.
export function animalPause(random=Math.random,{aquatic=false,bird=false}={}){
 const r=random();if(aquatic)return {state:'idle',seconds:.15+random()*1.2};
 if(r<.20&&!bird)return {state:'rest',seconds:4+random()*9};
 if(r<.56)return {state:'sniff',seconds:1+random()*2.5};
 return {state:'idle',seconds:.5+random()*2.1};
}
export function chooseAnimalGoal(position,valid,{random=Math.random,min=.6,max=4.5,attempts=10,spacing=.4,stop=()=>false}={}){
 for(let k=0;k<attempts;k++){
  if(stop())return null;
  const angle=random()*Math.PI*2,length=min+random()*(max-min);
  const x=position.x+Math.sin(angle)*length,z=position.z+Math.cos(angle)*length;
  if(!valid(x,z))continue;
  // Reject a goal across walls, forbidden water, or a change of support, even
  // if the destination itself is valid. Bound the number of collision queries.
  const n=Math.max(1,Math.ceil(length/spacing));let clear=true;
  for(let j=1;j<n;j++){if(stop())return null;const t=j/n;if(!valid(position.x+(x-position.x)*t,position.z+(z-position.z)*t)){clear=false;break}}
  if(clear)return {x,z};
 }
 return null;
}
export function animalPace(type,size){
 return ({cat:.82,blackcat:.82,dog:1.05,blackdog:1.05,rabbit:.93,chicken:.48,rooster:.56,chick:.37,duck:.42,turtle:.18,pig:.60,sheep:.61,goat:.69,capybara:.55,horse:.95,cow:.53,lion:.87,giraffe:.67,elephant:.44,mammoth:.42,whale:.72,fish:.62,shark:.95})[type]??(size>1?.48:.7);
}
