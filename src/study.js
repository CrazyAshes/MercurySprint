// Palette studies share the garage context, geometry and color definitions.
// Without acceleration the old image, text and button stay together until decode.
import {colors} from './garage.js';
import {studioViews} from './poses.js';
import {frameQueue} from './stills.js';

const texts={
  '2025':['Green & gold','We entered the Junior division at NSL China 2025.',
    'Rear three-quarter view of the RC concept in green with gold accents.'],
  '2026':['Blue & white','We moved up to the Senior division at NSL China 2026.',
    'Side view of the RC concept in blue and white.'],
  next:['Silver & orange-red','Silver traces the shell. Orange-red runs from the front lip to the wing.',
    'Front three-quarter view of the RC concept in silver and orange-red.']
};
const clamp=(x,lo=0,hi=1)=>Math.min(hi,Math.max(x,lo));
const mix=(x,y,t)=>x+(y-x)*t;
export function colorStudy(redraw,roving){
  const $=sel=>document.querySelector(sel);
  const buttons=[...document.querySelectorAll('.paints button')];
  const swatch=$('.swatch'),caption=$('#study-state'),tip=$('#paint-help');
  const queue=frameQueue();
  let key='2025',wanted=key,still=null,frame='',failed=false,live=false,seen=false;
  let angle=studioViews[key][0],elevation=studioViews[key][1],livery=colors[key];
  let turn=0,pitch=0,transition=null,parallax=0,target=0;
  function commit(k){
    key=k;
    for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.year===k));
    $('.studio').dataset.year=k;
    $('#paint-name').textContent=texts[k][0];
    $('#paint-story').textContent=texts[k][1];
  }
  function status(str){
    caption.hidden=!str;caption.textContent=str;
  }
  function preview(k){
    if(frame===k){
      queue.clear();commit(k);status('');return;
    }
    const button=buttons.find(b=>b.dataset.year===k);
    queue.show('assets/studio/study-'+k+'.webp',button,
      ()=>status('Loading '+texts[k][0].toLowerCase()+'…'),img=>{
        if(live)return;
        img.alt=texts[k][2];img.className='still';
        if(still)still.replaceWith(img);else swatch.prepend(img);
        frame=k;still=img;commit(k);status('');
      },()=>{
        failed=true;
        if(!live)status('Image unavailable. Select again to retry.');
      });
  }
  function activate(k,animate){
    queue.clear();status('');
    const [a,e]=studioViews[k];
    const start=angle+turn;
    const delta=(((a-start)%360+540)%360)-180;
    transition=animate?{from:start,delta,el:elevation+pitch,paint:livery,start:performance.now()}:null;
    turn=pitch=0;
    if(!animate){angle=a;elevation=e;livery=colors[k]}
    if(k!==key)commit(k);
    redraw();
  }
  for(const b of buttons)b.addEventListener('click',()=>{
    wanted=b.dataset.year;failed=false;
    if(live)activate(wanted,true);
    else preview(wanted);
  });
  roving($('.paints'),buttons,true);
  function measure(available,reduced){
    const r=swatch.getBoundingClientRect();
    seen=r.top<innerHeight+12&&r.bottom>-12;
    if(!seen)return false;
    const next=reduced?0:9*clamp((innerHeight*.5-r.top-r.height*.5)/(r.height*.5+innerHeight*.5),-1,1);
    if(live!==available){
      live=available;
      tip.hidden=!live;
      if(live){
        activate(wanted,false);
        if(still)still.hidden=true;
        parallax=next;
      }else{
        failed=false;
        if(still)still.hidden=false;
      }
    }
    if(!live&&!failed&&!queue.pending&&frame!==wanted)preview(wanted);
    if(live&&(target!==next||transition))redraw();
    target=next;
    return true;
  }
  function camera(now,dt,reduced){
    const [a,e]=studioViews[key];
    if(transition){
      const t=transition;
      const u=reduced?1:clamp((now-t.start)/715);
      const k=u*u*(3-2*u);
      if(!t.manual){
        angle=t.from+t.delta*k;
        elevation=mix(t.el,e,k)+Math.sin(Math.PI*k)*2.65;
      }
      livery=colors[key].map((vec,j)=>vec.map((v,i)=>mix(t.paint[j][i],v,k)));
      if(u===1){transition=null;if(!t.manual){angle=a;elevation=e}livery=colors[key]}
    }
    if(reduced||Math.abs(target-parallax)<.015)parallax=target;
    else parallax+=(target-parallax)*(1-Math.exp(-dt/78));
    const small=swatch.clientWidth<580;
    return {pose:{angle:angle+turn+parallax,elevation:clamp(elevation+pitch,1.6,54),
      center:small?.449:.485,height:.69,fill:small?.88:.768,distance:6.13,studio:true,livery},
      moving:!!transition||parallax!==target};
  }
  function orbit(dx,dy){
    if(transition)transition.manual=true;
    turn=(turn+dx)%360;
    pitch=clamp(elevation+pitch+dy,1.6,54)-elevation;
  }
  return {swatch,measure,camera,orbit,wait:queue.wait,reset:()=>activate(key,false),get seen(){return seen}};
}
