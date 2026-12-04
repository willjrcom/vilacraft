export default function draw({type,color,dark,part}) {
 const warm=0xffe4ab,white=0xfff2d6;
 switch(type){
  case 'ceilinglamp':
   part(0,.72,0,1,.28,1,color);
   part(0,0,0,.86,.72,.86,white);
   break;
  case 'pendantlamp':
   part(0,.92,0,.32,.08,.32,dark);
   part(0,.30,0,.055,.62,.055,dark);
   part(0,.13,0,.76,.18,.76,color);
   part(0,.04,0,1,.1,1,color);
   part(0,0,0,.82,.045,.82,warm);
   break;
  case 'ceilingspot':
   part(0,.76,0,.91,.24,.91,dark);
   part(0,.12,0,.64,.64,.64,color);
   part(0,0,0,.52,.12,.52,white);
   break;
  case 'walllamp':
   part(0,.21,-.43,.75,.54,.14,dark);
   part(0,.13,-.16,.20,.17,.47,color);
   part(0,.29,.14,.85,.55,.72,color);
   part(0,.22,.14,.69,.08,.57,warm);
   break;
  case 'floorlamp':
   part(0,0,0,.85,.055,.85,dark);
   part(0,.055,0,.095,.71,.095,color);
   part(0,.75,0,.9,.25,.9,color);
   part(0,.725,0,.73,.04,.73,warm);
   break;
 }
}
