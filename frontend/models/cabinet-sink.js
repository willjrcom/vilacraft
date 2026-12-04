// Procedural geometry and matching physical parts for countermodule, kitchensink, kitchensinkdouble, bathvanity, bathpedestal.
export default function draw({w,h,d,color,type,white,dark,metal,part,catalog}) {
 {
  const [w,h,d]=catalog[type].dims; // nominal geometry; part() scales to the actual saved dimensions
  const kitchen=type==='countermodule'||type==='kitchensink'||type==='kitchensinkdouble',pedestal=type==='bathpedestal',hasBasin=type!=='countermodule';
  // Equal top height and depth for all kitchen modules, irrespective of tap height.
  const top=kitchen?.90:.84,rim=.04,topColor=kitchen?dark:white,basinColor=kitchen?0xb8c7ca:white;
  const box=(x,y,z,a,b,c,col=color,physical=true)=>{if(a>1e-6&&b>1e-6&&c>1e-6)part(x/w,y/h,z/d,a/w,b/h,c/d,col,physical)};
  if(pedestal){box(0,0,0,w*.34,.10,d*.52,white);box(0,.10,0,w*.27,top-.28,d*.36,white);box(0,top-.18,0,w*.92,.04,d*.92,white)}
  else{
   box(0,0,0,w-.12,.09,d-.12,dark);box(0,.09,-.015,w-.025,top-.29,d-.045);
   const doors=Math.max(1,Math.round(w/.5));for(let k=0;k<doors;k++){const x=-w/2+(k+.5)*w/doors;box(x,.11,d/2-.028,w/doors-.025,top-.24,.035);box(x,.64,d/2-.005,Math.min(.14,w/doors-.04),.022,.025,metal,false)}
  }
  if(!pedestal){
   for(const x of [-w/2+.024,w/2-.024])box(x,top-.20,0,.024,.16,d-.04);
   for(const z of [-d/2+.025,d/2-.025])box(0,top-.20,z,w-.072,.16,.035);
  }
  if(!hasBasin){box(0,top-.16,0,w-.045,.12,d-.045);box(0,top-rim,0,w,rim,d,topColor);return}
  const count=type==='kitchensinkdouble'?2:1,wellW=kitchen?.43:Math.min(.43,w-.12),wellD=d*.68,wellZ=.015;
  const anchors=count===2?[-.25,.25]:[kitchen?-.48:0];
  let start=-w/2;
  // A continuous countertop surrounds real openings; the basins are below
  // its top, rather than grey rectangles placed on top of a solid board.
  box(0,top-rim,-d/2+(d/2+wellZ-wellD/2)/2,w,rim,d/2+wellZ-wellD/2,topColor);
  box(0,top-rim,(wellZ+wellD/2+d/2)/2,w,rim,d/2-wellZ-wellD/2,topColor);
  for(const x of anchors){
   const left=x-wellW/2,right=x+wellW/2,side=.018,depth=.14;
   box((start+left)/2,top-rim,wellZ,left-start,rim,wellD,topColor);
   box(x,top-depth,wellZ,wellW,.025,wellD,basinColor);
   for(const sign of [-1,1]){
    box(x+sign*(wellW/2-side/2),top-depth+.025,wellZ,side,depth-.025,wellD,basinColor);
    box(x,top-depth+.025,wellZ+sign*(wellD/2-side/2),wellW-2*side,depth-.025,side,basinColor);
   }
   box(x,top-depth+.026,wellZ,.055,.006,.055,dark,false);start=right;
  }
  box((start+w/2)/2,top-rim,wellZ,w/2-start,rim,wellD,topColor);
  const tapX=anchors.reduce((a,b)=>a+b,0)/count,tapZ=-d*.40,tapH=Math.max(.10,h-top-.025);
  box(tapX,top,tapZ,.055,.022,.055,metal,false);box(tapX,top+.022,tapZ,.028,tapH-.022,.028,metal,false);
  box(tapX,top+tapH-.028,tapZ+.07,.028,.028,.16,metal,false);
  box(tapX,top+tapH-.065,tapZ+.135,.028,.065,.028,metal,false);
  return;
 }
}
