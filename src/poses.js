// One path for mouse, touch, keyboard, scroll and the matching stills.
const clamp=(t,a=0,b=1)=>Math.min(b,Math.max(a,t));
function ease(t,a,b){
  t=clamp((t-a)/(b-a));
  return t*t*(3-2*t);
}
export function assembly(t,turn=0,tilt=0){
  const lift=ease(t,.042,.444), close=ease(t,.768,.997);
  const angle=50+24*ease(t,0,.5)-11*ease(t,.77,1)+turn;
  const e=clamp(12-5*lift+27*ease(t,.766,.995)+tilt,2.6,45);
  // Additional separation when looking down the long axis. Fit the *actual*
  // lifted silhouette until every painted panel has dissolved. Only then push in.
  const rad=Math.PI/180;
  const foreshortening=Math.abs(Math.cos(rad*angle));
  const rise=lift*(1.238+(1.72+1.93*foreshortening)*Math.tan(e*rad));
  const dissolve=ease(t,.658,.766);
  return {angle,elevation:e,distance:6.18+.87*lift-.49*close+.65*Math.max(0,rise-1.68)*(1-close),
    workshop:true, bare:dissolve===1, rise,spread:rise,zoomDeck:close,
    strength:1-dissolve,fasteners:ease(t,.001,.042)};
}

// Let the camera breathe in profile. The full body stays clear of control and text bands.
export function lens(angle,pitch,portrait,fill,bare=false){
  if(bare)return fill;
  const side=Math.sin(angle*Math.PI/180)**2;
  const close=Math.min(1,Math.max(0,(pitch-9)/19));
  const margin=portrait?.033:.083;
  return fill*(1-margin*ease(side,.52,1))*(1-close*.045);
}
export const garageViews={hero:[44,5.6],front:[0,5],side:[90,4.35],rear:[180,5.2],
  tail:[139,6.6],low:[29,1.8],high:[56,45],chassis:[62,27],lamp:[33,18],aero:[146,14.5]};
// Centre of attention in the model's Z-up coordinates, followed by the
// minimum field of view in scene units. Do not crop whole-car presets.
export const details={
  lamp:[[-1.51,-.319,.535,2.87,1.54],[-1.71,-.515,.497,1.562,1.404]],
  aero:[[1.77,-.238,.827,3.093,1.753],[1.973,-.304,.842,2.26,1.755]]
};
export const studioViews={'2025':[133,6.2],'2026':[80,5.7],next:[39,4.8]};

// Inspector coordinates are in the same Z-up visual model as the tools.
// x, y, z, clear width & height, azimuth, elevation, optical stand-off.
// Define a real orbit around the selected part, independent of the shell lift.
export const partViews=[
  [-1.017,-.444,.365,1.085,.71,136,22,2.34],
  [.362,-.491,.31,1.36,.775,67,22,2.43],
  [-.535,-1.393,.084,3.72,1.56,69,48,4.31]
];
// In portrait, run the pair of drivers up the diagonal into the chassis.
// Keep the near lip of the tray and the tips of both handles in frame.
export const tallTools=[-.66,-1.407,.055,2.32,2.9,33,57,5.2];
export function workCamera(t,turn,tilt,visit,focus) {
  const frame=assembly(t+(1-t)*ease(visit,0,.54),turn,tilt);
  if(visit<=0)return frame;
  const aim=ease(visit,.24,.895);
  const arc=((focus[5]-(63+turn))%360+540)%360-180;
  frame.angle+=arc*aim;
  frame.elevation+=(focus[6]-frame.elevation)*aim;
  frame.detail=focus;
  frame.push=ease(visit,.414,1);
  return frame;
}

// Compose the context before zooming into each part. The same window
// positions a decoded WebP and its matching live view on the table.
export function workWindow(fit,t,visit){
  const stacked=fit.offset===0, close=ease(t,.77,1);
  const margin=(stacked?.029:.062)+(stacked?.024:.074)*close;
  const wide=1-ease(visit,.4,1);
  return {...fit, fill:fit.fill*(1-margin*wide),
    height:fit.height*(1-(stacked?.022:.058)*wide),
    center:fit.center-.013*close*wide};
}
