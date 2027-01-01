import {createGarage} from './src/garage.js';
import {frameQueue} from './src/stills.js';
import {frameInfo} from './src/frame-info.js';
import {cancelDownloads} from './src/transport.js';
import {assembly,workCamera,workWindow,partViews,tallTools,lens,garageViews,details} from './src/poses.js';
import {colorStudy} from './src/study.js';
import {setupFilm} from './src/film.js';

const $=s=>document.querySelector(s), all=s=>Array.from(document.querySelectorAll(s));
const root=document.documentElement, stage=$('#stage'), garage=$('#garage'), canvas=$('#car');
const motion=$('#motion'), menu=$('#menu'), views=$('#views'), angles=$('#angles');
const version=$('#version'), retry=$('#try-live'), mast=$('#mast');
let poster=$('#poster');
const reduce=matchMedia('(prefers-reduced-motion: reduce)'), small=matchMedia('(max-width: 920px)');
const clamp=(x,min=0,max=1)=>Math.min(max,Math.max(min,x));
const mix=(x,y,k)=>x+(y-x)*k;
const smooth=x=>x*x*(3-2*x);
const shortest=(a,b)=>((b-a)%360+540)%360-180;
root.classList.remove('static');
const film=setupFilm();

// Only move the scrollable menu. Do not let the fixed header move the page.
function revealItem(container,item,focus=false){
  if(!item)return;
  if(focus)item.focus({preventScroll:true});
  const r=item.getBoundingClientRect(),c=container.getBoundingClientRect();
  if(r.top<c.top+3)container.scrollTop-=c.top+3-r.top;
  else if(r.bottom>c.bottom-3)container.scrollTop+=r.bottom-c.bottom+3;
}
const navigation=$('#navigation');
navigation.addEventListener('focusin',e=>{
  if(mast.classList.contains('open'))revealItem(navigation,e.target);
});
function drawer(show,focus=false){
  mast.classList.toggle('open',show);
  menu.setAttribute('aria-expanded',String(show));
  if(show) {
    chooser(false);
    navigation.scrollTop=0;
    if(focus)revealItem(navigation,navigation.querySelector('a'),true);
  } else if (focus) menu.focus({preventScroll:true});
}
function chooser(show,focus=false){
  angles.hidden=!show;
  views.setAttribute('aria-expanded',String(show));
  if(show) {
    drawer(false);
    revealItem(angles,angles.querySelector('[aria-pressed=true]')||angles.firstElementChild,focus);
  }else if(focus)views.focus({preventScroll:true});
}
menu.addEventListener('click',e=>drawer(!mast.classList.contains('open'),e.detail===0));
views.addEventListener('click',e=>chooser(angles.hidden,e.detail===0));
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||$('#lightbox').open)return;
  if(mast.classList.contains('open'))drawer(false,true);
  if(!angles.hidden)chooser(false,true);
});
for(const event of ['pointerdown','focusin'])document.addEventListener(event,e=>{
  if(!e.target.closest('#mast'))drawer(false);
  if(!e.target.closest('.view-tools'))chooser(false);
});
small.addEventListener('change',()=>drawer(false));
for (const a of all('a[href^="#"]'))a.addEventListener('click',()=>{
  drawer(false);chooser(false);
  if(a.hash==='#garage')openShot('hero',false);
});
function roving(group,buttons,select){
  group.addEventListener('keydown',e=>{
    const i=buttons.indexOf(e.target);
    if(i<0)return;
    const step=group===angles&&getComputedStyle(group).display==='grid'?2:1;
    const j={ArrowRight:i+1,ArrowDown:i+step,ArrowLeft:i-1,ArrowUp:i-step,Home:0,End:buttons.length-1}[e.key];
    if(j===undefined)return;
    e.preventDefault();
    const next=buttons[(j+buttons.length)%buttons.length];
    if(group===angles)revealItem(angles,next,true);
    else next.focus();
    if(select)next.click();
  });
}
roving(angles,all('[data-shot]'),false);

// Presets and direct manipulation all share one camera. No scroll interception.
const shots=garageViews;
const captions={
  hero:'A silver and orange-red RC touring concept on white dish wheels in a pit garage.',
  front:'Front view of the concept car and its low front lip.',
  side:'Side profile of the touring shell and white wheels.',
  rear:'Rear view of the concept with its wide, braced wing.',
  tail:'Rear three-quarter view of the touring shell and wing.',
  low:'The concept car from wheel height.',
  high:'High front three-quarter view of the concept shell, fender vents and removable clips.',
  lamp:'Close-up of the front lights, vented fender and body clips.',
  aero:'Close-up of the rear wing, its two supports and the light strip.',
  chassis:'The concept with the shell removed to reveal its suspension and drivetrain.'
};
const opener={kicker:$('#chapter').textContent,head:'',line:$('#line').textContent};
const titles=[opener,
  {kicker:'Design  /  The shell',head:'Low and wide.',line:'A low nose, a thin shell and a wide rear wing shape our concept for NEXT.'},
  {kicker:'Engineering  /  On track',head:'Race setup.',line:'For the 15-metre straight, we recorded the front and rear shock settings.'}
];
let renderer=null, active='hero', bare=false, turn=0, lift=0, tween=null, pointer=null;
let closeUp=null, push=0;
let expose=0, queuedCut=false, inputX=0,inputY=0,velocityX=0,velocityY=0,inputClock=0;
let eased=0, progress=0, atRest=true, lastTime=0, tick=0, dirty=true, act=0;
let lastScheduled=false, lastRendered=0, slow=0, userLive=false, mode='idle';
let disabledHere=false;
try {disabledHere=localStorage.getItem('mercury-motion-off')==='true'}catch{}
let reduced=reduce.matches||disabledHere;
const lab=$('#workbench'), bench=$('#bench'), slider=$('#lift'), steps=all('[data-step]');
const inspect=$('#inspect'),parts=all('[data-part]'), magnify=$('#magnify');
const benchHelp=$('#bench-help'),assemblyHelp=benchHelp.textContent;
const stages=$('#stage-panel'), closeups=$('#parts-panel'), labControls=steps.concat(parts);
const notes=[
  ['Body on','On this concept, four clips hold the shell in place. The rear wing lifts with it.','The touring concept with the shell clipped in place.'],
  ['Lifted','The body lifts off four posts, exposing the shocks, steering links and drive shaft.','The concept shell suspended above the chassis and four dish wheels.'],
  ['Chassis','On this concept, the battery runs along one side. The motor and speed controller sit opposite it.','Top view of the concept chassis with its battery, motor, springs and dampers.'],
  ['Front shocks','A pin through the lower eye connects the damper to the suspension arm.','Front spring around the damper with its lower mount and steering link.'],
  ['Electric motor','Copper windings sit behind the vented end cap. The shaft runs through the central bearing.','Motor end cap, bearing, copper windings and electrical leads beside the rear wheel.'],
  ['Precision tools','Body clips, wheel nuts and washers sit in separate pockets beside the two drivers.','A tray of body clips, hex nuts and washers beside two drivers on a marked work mat.']
];
let inLab=false,labTop=0,labTravel=0,labTarget=.5,labT=.5,labTurn=0,labTilt=0;
let fixedLab=null,labSeen=false,labGoal=false,selectedStep=-1,labFit,reading=null;
let benchChoice=false;
let part=-1,visit=0,optics=null,inspectionAt=0,leavingPart=false,focusAt=0;
let focusLens=partViews[0].slice();
// These are inspection arcs, not turntables. Keep the lens out of the tyre,
// the motor can and the space below the worktop.
const partArcs=[[119,173,17,53],[37,107,12,53],[43,104,29,78]];
let prevWidth=0,prevHeight=0;
const labDesc=$('#lab-desc'),labMode=$('#lab-mode'),labRetry=$('#lab-retry');
let labStill=$('#lab-img'),decodedStep=-1,decodedKey='',lastLab=-1,tallLab=false;
const partReference=i=>tallLab&&i===2?tallTools:partViews[i];
const arcLimits=i=>tallLab&&i===2?[15,70,34,78]:partArcs[i];
let hasPage=false,detailPending=false,detailFailed=false,loadId=0,thrifty=false,probeRequested=false;
let status='Loading 3D',currentStill='hero',stillPortrait=matchMedia('(max-aspect-ratio: 11/10)').matches;
const labFrames=frameQueue(), garageFrames=frameQueue();
const study=colorStudy(change,roving);
let inStudio=false;
labFrames.track(labStill);
const labReady=()=>!!renderer?.detailed;
const canDraw=()=>!!renderer&&(inStudio||!(inLab||bare)||labReady());
const markers=all('#team,#engineering,#workbench,#testing,#seasons,.studio,.results,.entries details,#gallery,.tiles,#film,footer');

function commitLab(index){
  selectedStep=index;
  labControls.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
  $('#lab-title span').textContent=index>=3?notes[index][0]+'.':'Under the shell.';
  labDesc.textContent=notes[index][1];
}
function labStatus(){
  if(labReady()&&selectedStep>=3)return 'Drag or use arrow keys';
  if(labReady())return reduced||!labTravel||selectedStep===2?'Drag to orbit':selectedStep===1?'Scroll to inspect':'Scroll to lift';
  if(detailFailed||mode==='still'&&status==='3D unavailable')return '3D unavailable';
  if(mode==='still'&&navigator.connection?.saveData)return 'Data saver · Stills';
  return detailPending||mode==='loading'?'Still view · Loading 3D':'Still views';
}
function previewLab(index){
  lastLab=index;
  const key='lift-'+index+(tallLab?'-narrow':'');
  const label=index?notes[index][0]:'Body';
  if(decodedKey===key){
    labFrames.clear();commitLab(index);
    delete labMode.dataset.loading;labMode.textContent=labStatus();return;
  }
  labFrames.show('assets/studio/'+key+'.webp',labControls[index],()=>{
    labMode.dataset.loading='';labMode.textContent='Loading '+label.toLowerCase()+' view…';
    if(decodedStep<0){
      labControls.forEach(b=>b.setAttribute('aria-pressed','false'));
      labDesc.textContent='Explore how the touring shell fits over the suspension and drivetrain.';
    }else commitLab(decodedStep);
  },img=>{
    if(labReady())return;
    img.id='lab-img';img.alt=notes[index][2];img.className='js';img.hidden=false;
    img.style.cssText=labStill.style.cssText;
    labStill.replaceWith(img);labStill=img;
    decodedStep=index;decodedKey=key;commitLab(index);fitBench();
    delete labMode.dataset.loading;labMode.textContent=labStatus();
  },()=>{
    delete labMode.dataset.loading;labMode.textContent=label+' image failed. Select again.';
    if(decodedStep<0)labDesc.textContent='Choose another stage or retry this view.';
    if(decodedStep>=0&&decodedStep<3)labTarget=labT=decodedStep*.5;
    // Keep the picker usable even when the very first detail image failed.
    // Do not claim a choice until a decoded image or the live scene replaces it.
    if(decodedStep>=0)commitLab(decodedStep);
  });
}
function updateLab(t){
  const index=part>=0?part+3:t<.22?0:t<.736?1:2, value=Math.round(t*100);
  if(!labReady()){
    if(labSeen&&lastLab!==index)previewLab(index);
    return;
  }
  if(selectedStep!==index){
    commitLab(index);labMode.textContent=labStatus();
  }
  if(part>=0)return;
  if(slider.valueAsNumber!==value)slider.value=String(value);
  const info=notes[index][0]+' · '+value+'%';
  if(slider.getAttribute('aria-valuetext')!==info){
    slider.style.setProperty('--lift',value+'%');
    slider.setAttribute('aria-valuetext',info);
  }
}
function setBenchMode(live){
  slider.hidden=!live;
  $('.part-zoom').hidden=!live;
  if(reduced||!live)settleOptics();
  $('.lab-still').setAttribute('aria-hidden',String(live));
  benchHelp.hidden=!live;
  if(live){
    labFrames.clear();delete labMode.dataset.loading;
    selectedStep=-1;lastLab=-1;
  }else if(!labFrames.pending){
    lastLab=-1;labMode.textContent=labStatus();
  }
  updateLab(labT);
}
function showStep(t,immediate=false){
  benchChoice=true;
  // Manual inspection and the scroll track meet at the same frame. Travelling
  // within the pinned region only changes the camera, never the visible text.
  if(labTravel>0&&!reduced&&renderer){
    scrollTo(0,scrollY+lab.getBoundingClientRect().top+t*labTravel);
  }
  fixedLab=window.scrollY;
  labTarget=t;
  labGoal=true;
  if(!labReady()||immediate||reduced){
    if(!labReady()){
      lastLab=-1;
      if(renderer)requireDeck();
    }
    labT=t;updateLab(t);
  }
  change();
}
// Looking closely never writes to the scroll track, the shell slider or the
// assembly's orbit. Escape takes the reader back to that exact working pose.
function settleOptics(){
  if(optics){visit=optics.end;focusLens=optics.to;optics=null}
}
function focusFrame(now){
  if(!optics)return false;
  const a=optics;
  const p=clamp((now-a.start)/a.duration);
  if(p===1||reduced){settleOptics();dirty=true;return false}
  const u=smooth(p);
  visit=mix(a.begin,a.end,u);
  focusLens=a.from.map((x,i)=>mix(x,a.to[i],u));
  if(a.shift){
    // Pull back before crossing the shaft from one component to the other.
    const arc=1+Math.sin(Math.PI*u)**2*.75;
    for(const k of [3,4])focusLens[k]*=arc;
  }
  return true;
}
function zoomLabel(value){
  const {min,max}=magnify;
  magnify.value=value;
  magnify.style.setProperty('--read',100*(value-min)/(max-min)+'%');
  magnify.setAttribute('aria-valuetext',value+'%');
  $('#zoom-out').setAttribute('aria-disabled',String(value<=+min));
  $('#zoom-in').setAttribute('aria-disabled',String(value>=+max));
}
function setPart(next,instant=false,scrolling=false){
  finishInput();
  const open=next>=0,changed=part!==next;
  if(open&&part<0){
    // Pause a scroll-in-progress at its displayed fraction. Preserve a
    // deliberately requested detent even if its easing has not finished.
    if(!labGoal)labTarget=labT;
    fixedLab=scrollY;
  }else if(!open&&!instant&&!scrolling&&labTravel>0&&labReady()&&!reduced){
    // A keyboard focus change may have moved the document under a pinned
    // workbench. Restore its scroll coordinate before releasing the track.
    scrollTo(0,scrollY+lab.getBoundingClientRect().top+labTarget*labTravel);
    fixedLab=scrollY;
  }
  const target=open?partReference(next).slice():focusLens.slice();
  if(open&&!visit)focusLens=target.slice();
  const shift=open&&visit>.94&&changed;
  const start=performance.now(), duration=shift?790:changed?1090:460;
  optics={start,duration,shift,from:focusLens.slice(),to:target,begin:visit,end:Number(open)};
  if(instant||reduced||!labReady())settleOptics();
  part=next;
  const returning=closeups.contains(document.activeElement);
  stages.hidden=open;closeups.hidden=!open;
  inspect.setAttribute('aria-expanded',String(open));
  benchHelp.textContent=open
    ?'Drag or use the arrow keys to look around the part. Adjust the zoom with the slider. Home resets the view. Press Escape to return to the assembly.'
    :assemblyHelp;
  inspect.querySelector('span').textContent=open?'Full view':'Inspect parts';
  if(!open&&returning)inspect.focus({preventScroll:true});
  zoomLabel(100);
  inspectionAt=scrollY;leavingPart=false;
  benchChoice=true;
  lastLab=-1;
  updateLab(labT);change();
}
function zoomPart(value){
  if(part<0||!labReady())return;
  const v=clamp(value,+magnify.min,+magnify.max);
  const aim=optics?optics.to:focusLens;
  const source=partReference(part);
  for(const k of [3,4])aim[k]=source[k]*100/v;
  // Stay on the shaft as the cable leaves the frame, or follow the
  // drivers down to the parts tray. Both movements are reversible.
  aim[0]=source[0]+[0,.125,-.784][part]*(v-100)/70;
  zoomLabel(v);change();
}
bench.addEventListener('focusin',()=>{
  focusAt=performance.now();leavingPart=false;
  if(part>=0)inspectionAt=scrollY;
});
function leaveWithScroll(){
  if(part>=0&&!leavingPart){inspectionAt=scrollY;leavingPart=true}
}
addEventListener('wheel',e=>{if(!e.ctrlKey&&e.deltaY)leaveWithScroll()},{passive:true});
addEventListener('touchmove',e=>{
  if(e.touches.length===1&&e.target!==magnify)leaveWithScroll();
},{passive:true});
addEventListener('pointerdown',e=>{
  if(e.clientX>=document.documentElement.clientWidth)leaveWithScroll();
  else leavingPart=false;
},{passive:true});
addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.target===magnify)return;
  if(['PageUp','PageDown','Home','End','ArrowDown','ArrowUp'].includes(e.key)||
     e.key===' '&&!e.target.closest('button'))leaveWithScroll();
});
inspect.addEventListener('click',()=>setPart(part>=0?-1:0));
parts.forEach((b,i)=>b.addEventListener('click',()=>setPart(i)));
roving(closeups.querySelector('.lift-views'),parts,true);
magnify.addEventListener('input',()=>zoomPart(magnify.valueAsNumber));
$('#zoom-in').addEventListener('click',()=>zoomPart(magnify.valueAsNumber+10));
$('#zoom-out').addEventListener('click',()=>zoomPart(magnify.valueAsNumber-10));
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&part>=0&&labSeen&&bench.contains(e.target)){
    e.preventDefault();setPart(-1);inspect.focus({preventScroll:true});
  }
});
steps.forEach((b,i)=>b.addEventListener('click',()=>showStep(i*.5)));
roving($('.lift-views'),steps,true);
slider.addEventListener('input',()=>showStep(slider.valueAsNumber/100,true));
function fitBench(){
  const copy=$('.bench-copy'), h=bench.clientHeight, w=bench.clientWidth;
  const stack=copy.offsetLeft<w*.37;
  bench.classList.toggle('stacked',stack);
  if(stack)bench.style.setProperty('--copy-top',copy.offsetTop+'px');
  // Reserve the measured text column or, on small screens, the whole caption area.
  const lower=copy.offsetTop-Math.max(13,h*.027), upper=mast.offsetHeight+Math.max(12,h*.018);
  if(stack){
    const height=clamp((lower-upper)/h,.208,.55);
    labFit={fill:.90,height,center:Math.max((lower+upper)*.5/h,upper/h+height*.5),offset:0};
  } else {
    const region=copy.offsetLeft/w;
    labFit={fill:region-.071,height:Math.min(.747,1-(upper+h*.09)/h),
      center:.50+mast.offsetHeight/(2*h),offset:region*.5-.50};
  }
  const tall=stack&&h>1.395*w;
  if(tall!==tallLab){
    const previous=partReference(2);
    tallLab=tall;lastLab=-1;
    if(part===2){
      // A phone rotation keeps the selected tray and user adjustment.
      const old=optics?optics.to:focusLens;
      const next=partReference(2).slice(),[left,right,low,high]=arcLimits(2);
      next[5]=clamp(next[5]+old[5]-previous[5],left,right);
      next[6]=clamp(next[6]+old[6]-previous[6],low,high);
      if(optics)optics.to=next;else focusLens=next;
      zoomPart(magnify.valueAsNumber);
    }
  }
  const item=decodedStep<0?1:decodedStep;
  const [span,relative]=frameInfo[decodedKey||'lift-1'];
  const box=workWindow(labFit,item<3?item*.5:1,item<3?0:1);
  const width=Math.min(w*box.fill/span,h*box.height/relative);
  labStill.style.width=width+'px';
  labStill.style.top=100*box.center+'%';
  labStill.style.left=(.5+labFit.offset)*100+'%';
}
function placeCanvas(toLab,toStudio=false){
  if(inLab===toLab&&inStudio===toStudio)return;
  // Stop an impulse at the edge of its scene. A returning pointer cannot
  // turn the model in the other two stages.
  finishInput();
  inLab=toLab;inStudio=toStudio;
  surface();
  if(pointer){pointer=null;canvas.classList.remove('grab')}
  if(toStudio){
    study.swatch.prepend(canvas);
    canvas.setAttribute('aria-label','Interactive RC concept in the selected season’s colours');
    canvas.setAttribute('aria-describedby','study-help');
  }else if(toLab){
    bench.prepend(canvas);
    canvas.setAttribute('aria-label','Interactive concept assembly');
    canvas.setAttribute('aria-describedby','bench-help');
  }else{
    stage.prepend(canvas);
    canvas.setAttribute('aria-label','Interactive RC concept car');
    canvas.setAttribute('aria-describedby','model-help');
  }
  dirty=true;atRest=true;lastRendered=0;
}
function measureLab(){
  labTop=lab.getBoundingClientRect().top;
  labSeen=labTop<innerHeight+8&&labTop+lab.offsetHeight>-8;
  const pastBench=study.measure(!!renderer,reduced);
  if(visible)placeCanvas(false);
  else if(labSeen)placeCanvas(true);
  else if(pastBench)placeCanvas(false,true);
  if(inStudio&&pastBench&&dirty)requestPaint();
  if(!labSeen){
    if(part>=0)setPart(-1,true);
    if(optics)settleOptics();
    benchChoice=false;return;
  }
  if(part>=0){
    // A browser may scroll to centre a newly focused button or slider.
    // That moves the document, not the scroll-directed camera.
    const shift=Math.abs(scrollY-inspectionAt);
    const browsing=leavingPart||performance.now()-focusAt>190||shift>innerHeight*.52;
    if(labTravel>0&&labReady()&&browsing&&shift>12){
      setPart(-1,false,true);fixedLab=null;labGoal=false;
    }else{
      fixedLab=scrollY;
      if(!browsing)inspectionAt=scrollY;
    }
  }
  if(fixedLab!==null&&prevWidth===innerWidth&&prevHeight===innerHeight&&Math.abs(scrollY-fixedLab)>2){
    fixedLab=null;labGoal=false;
  }
  if(labTravel>0&&fixedLab===null){
    labTarget=clamp(-labTop/labTravel);
  }
  if(!labReady()){
    if(fixedLab===null)labT=labTarget;
    updateLab(labT);
  }
  if(renderer&&(dirty||labTarget!==labT))requestPaint();
}
// Store a measured reading position, independent of old viewport pixels and URL hash.
// A sticky camera keeps normalized travel. Chapters keep their edge at the header.
function readingAnchor(){
  if(!W)return null;
  const y=scrollY;
  if(travel>0&&y<=travel+.5)return {pin:garage,t:clamp(y/travel)};
  if(labTop<=1&&-labTop<=labTravel+1)return {pin:lab,t:labTravel?clamp(-labTop/labTravel):0};
  const head=mast.offsetHeight, limit=head+Math.min(45,H*.08);
  let el=markers[0];
  for(const m of markers)if(m.getBoundingClientRect().top<=limit)el=m;
  // Past the pinned range the end of the bench, not its old top, is
  // the stable reference when the scrollable lift sequence changes length.
  if(el===lab&&-labTop>labTravel+1)el=$('#testing');
  const box=el.getBoundingClientRect();
  if(el.id==='team'&&box.top>limit&&y<=1)return {pin:garage,t:0};
  const scaled=box.top<-H*.25;
  return {el,delta:box.top-head,ratio:scaled?(head-box.top)/box.height:null,head};
}
function restoreReading(anchor){
  if(!anchor)return;
  const {pin,t,el,delta,ratio}=anchor;
  if(pin){
    const range=pin===garage?travel:labTravel;
    scrollTo(0,Math.max(0,scrollY+pin.getBoundingClientRect().top+t*range));
    return;
  }
  const r=el.getBoundingClientRect();
  const target=ratio==null?mast.offsetHeight+delta:mast.offsetHeight-r.height*ratio;
  scrollTo(0,Math.max(0,scrollY+r.top-target));
}

function motionState(){
  const marker=readingAnchor();
  const running=!reduced&&mode==='live';
  const wasRunning=root.classList.contains('running');
  // A working shell can outlive a failed chassis download. Release only
  // the workbench track while it has no deck, so refocusing Retry cannot
  // use a browser-generated scroll offset as a new lift percentage.
  const track=running&&!detailFailed;
  const wasTrack=root.classList.contains('bench-track');
  // The browser can scroll a control into view before keyboard activation.
  // While a still is onscreen its pixel offset is not a disassembly value.
  // Transfer the chosen phase to the live track, unless the reader has left.
  const panel=labSeen?(part>=0?parts:steps)[0].getBoundingClientRect():null;
  const choiceVisible=benchChoice&&panel&&panel.bottom>mast.offsetHeight&&panel.top<innerHeight;
  const pinned=labTop<.08*H && labTop>=-labTravel-.01*H;
  const inspecting=!wasTrack && (choiceVisible || (labTop<.08*H && labTop>=-.38*innerHeight));
  const here=labSeen&&(pinned||inspecting);
  if(reduced&&!root.classList.contains('reduced')){
    for(const el of all('.lockup,#line,.act,#chapter'))el.getAnimations?.().forEach(a=>a.cancel());
  }
  root.classList.toggle('reduced',reduced);
  root.classList.toggle('running',running);
  root.classList.toggle('bench-track',track);
  if(here&&wasTrack!==track){
    if(track){fixedLab=null;labGoal=false}
    else {labTarget=labT;fixedLab=scrollY}
  } else if(!running&&!labSeen&&fixedLab===null)labTarget=labT=.5;
  motion.setAttribute('aria-pressed',String(!reduced));
  $('#motion-state').textContent=reduced?'Motion off':'Motion on';
  // A video and editorial motion still exist in the 2D layout.
  motion.disabled=reduce.matches;
  motion.title=reduce.matches?'Reduced motion is enabled on this device.':reduced?'Turn on motion and muted film autoplay':'Turn off motion and film autoplay';
  $('#motion-note').textContent=motion.title;
  film.motion(!reduced);
  finishInput(); finishShot();
  setBenchMode(labReady());
  const returningToGarage=running&&!wasRunning&&visible&&document.activeElement===views&&
    views.getBoundingClientRect().bottom>mast.offsetHeight&&stage.clientHeight<=innerHeight+1;
  const keep=here&&track&&!wasTrack?{pin:lab,t:labT}:
    returningToGarage?{pin:garage,t:0}:marker;
  layout(wasRunning!==running||wasTrack!==track?keep:null);
}
motion.addEventListener('click',()=>{
  if(reduce.matches)return;
  disabledHere=!disabledHere;
  reduced=disabledHere;
  try{localStorage.setItem('mercury-motion-off',String(disabledHere))}catch{}
  motionState();
});
reduce.addEventListener('change',e=>{reduced=e.matches||disabledHere;motionState()});

let W,H,travel,fit,visible=true,portrait=false,visibleSection='';
const chapters=all('main>section'), anchors=all('#navigation a');
function layout(marker=null){
  const resized=prevWidth>0&&(prevWidth!==innerWidth||prevHeight!==innerHeight);
  const anchor=marker?.pin||marker?.el?marker:(resized?reading:null);
  prevWidth=innerWidth;prevHeight=innerHeight;
  W=stage.clientWidth;H=stage.clientHeight;travel=garage.offsetHeight-H;
  portrait=matchMedia('(max-aspect-ratio: 11/10)').matches;
  const frameH=$('.posters').clientHeight;
  const reflow=frameH<H-1;
  const cap=(mast.offsetHeight+Math.min(47,frameH*.046))/frameH;
  const foot=reflow?.964:1-($('.rail').offsetHeight+Math.min(30,H*.029))/H;
  const height=clamp(foot-cap,.21,portrait?.383:.467);
  const center=reflow?(cap+foot)*.5:clamp(portrait?.406:.452,cap+height*.50,foot-height*.50);
  fit={center, height, frameH, fill:W<661?.86:portrait?.794:.675};
  sizePoster();fitBench();
  labTravel=lab.offsetHeight-bench.offsetHeight;
  // Layout can enable or release the scroll track without a new stage.
  if(labReady()&&selectedStep!==-1&&labMode.textContent!==labStatus())labMode.textContent=labStatus();
  if(anchor){restoreReading(anchor);if(fixedLab!==null)fixedLab=scrollY;if(part>=0)inspectionAt=scrollY}
  if(!renderer&&portrait!==stillPortrait&&active&&visible)posterFor(active);
  measure();
  eased=progress;
  if(!labGoal)labT=labTarget;
  dirty=true;requestPaint();
}
function measure(){
  const y=-garage.getBoundingClientRect().top;
  progress=travel>0?clamp(y/travel):0;
  visible=y<travel+H+10 && y>-H;
  mast.classList.toggle('solid',y>travel+H*.095);
  const key=chapters.filter(s=>s.getBoundingClientRect().top<Math.min(H*.32,210)).at(-1)?.id;
  if(visibleSection!==key){
    visibleSection=key;
    for(const a of anchors){
      if(a.hash==='#'+key)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');
    }
  }
  measureLab();
  ensureScene();
  if(prevWidth===innerWidth&&prevHeight===innerHeight)reading=readingAnchor();
  if(!visible){eased=progress;finishShot();return}
  if(dirty||progress!==eased)requestPaint();
}
function path(t){
  const start=portrait?[42,12.6,5.61]:[...shots.hero,5.93];
  const side=[89,portrait?6.3:2.51,6.75];
  const end=[151,portrait?9.5:4.23,5.53];
  const a=t<.48?start:side,b=t<.48?side:end;
  const span=t<.48?.48:.52, u=t<.48?t/span:(t-.48)/span;
  // Share the actual angular velocity on both sides of the profile.
  const middle=2/(.48/(side[0]-start[0])+.52/(end[0]-side[0]));
  const enter=t<.48?(side[0]-start[0])*.74:middle*span;
  const leave=t<.48?middle*span:(end[0]-side[0])*.68;
  return {angle:mix(a[0],b[0],smooth(u))+u*(1-u)*(enter*(1-u)-leave*u),elevation:mix(a[1],b[1],smooth(u)),
    distance:mix(a[2],b[2],smooth(u))};
}
function story(t){
  const i=t<.27?0:t<.70?1:2;
  if(act!==i){
    act=i;
    const c=titles[i];
    $('.act').textContent=c.head;$('#chapter').textContent=c.kicker;$('#line').textContent=c.line;
    stage.classList.toggle('later',i!==0);
    $('.scroll span').textContent=i===2?'Meet the team':'Scroll to orbit';
    // Keep both pieces readable when the reader stops on a chapter break.
    if(!reduced&&mode==='live'&&visible&&Element.prototype.animate){
      for(const [el,delta,delay] of [[$('#chapter'),4,0],[$('.act'),10,8],[$('#line'),6,42]]){
        el.getAnimations().forEach(a=>a.cancel());
        el.animate([{opacity:.58,transform:'translateY('+delta+'px)'},{opacity:1,transform:'none'}],
          {duration:400,delay,easing:'cubic-bezier(.18,.78,.24,1)',fill:'backwards'});
      }
    }
  }
  $('.track').style.setProperty('--progress',t);
}
function requestPaint(){
  if(!tick&&!document.hidden) tick=requestAnimationFrame(paint);
}
function change(){dirty=true;requestPaint()}
function paint(now){
  tick=0;
  if(!canDraw()||!(inStudio?study.seen:inLab?labSeen:visible))return;
  const dt=clamp(now-lastTime,1,48);lastTime=now;
  const settling=sampleInput(now);
  let following,pose;
  if(inStudio){
    const current=study.camera(now,dt,reduced);
    pose=current.pose;following=current.moving;
  }else if(inLab){
    following=Math.abs(labT-labTarget)>.00045;
    if(!following||reduced){labT=labTarget;labGoal=false;following=false}
    else labT+=(labTarget-labT)*(1-Math.exp(-dt/(labGoal?103:59)));
    updateLab(labT);
    following=focusFrame(now)||following;
    pose={...workWindow(labFit,labT,visit),...workCamera(labT,labTurn,labTilt,visit,focusLens),calm:reduced};
  }else{
    following=Math.abs(progress-eased)>.00022;
    if(!following||reduced)eased=progress;
    else eased+=(progress-eased)*(1-Math.exp(-dt/77));
    const pathPos=path(eased);
    if(tween){
      const u=clamp((now-tween.start)/tween.duration);
      if(!tween.manual){
        // Leave the detail cut before the long arc. Land softly on the
        // new angle a little before the end of the optical push.
        const head=tween.from ? .19 : 0,tail=tween.to ? .19 : 0;
        const aim=smooth(clamp((u-head)/(1-head-tail)));
        turn=mix(tween.a0,tween.a1,aim);
        lift=mix(tween.b0,tween.b1,aim);
      }
      expose=mix(tween.c0,tween.c1,smooth(u));
      if(tween.from||tween.to){
        // Pull back before crossing the car, then ease in on the new detail.
        if(tween.from===tween.to){
          push=mix(tween.push,1,smooth(u));
        }else if(tween.from&&(!tween.to||u<.48)){
          closeUp=tween.from;
          push=tween.push*(1-smooth(clamp(u/(tween.to ? .48 : .64))));
        }else{
          closeUp=tween.to;
          const delay=tween.from ? .48 : .21;
          push=smooth(clamp((u-delay)/(1-delay)));
        }
      }
      if(u===1)finishShot();
    }
    story(eased);
    pose={...fit,angle:pathPos.angle+turn,elevation:clamp(pathPos.elevation+lift,1.1,72),
      bare:expose===1,expose,deckFill:fit.fill,distance:pathPos.distance};
    if(closeUp){
      const [a,b]=shots[closeUp];
      // A small drag inspects the part. A longer orbit or scroll brings the
      // whole silhouette back before the subject turns behind the body.
      const off=Math.hypot(shortest(a,pose.angle)/46,(pose.elevation-b)/29);
      pose.closeUp=details[closeUp][Number(portrait)];
      pose.push=push*(1-smooth(clamp((off-.21)/.79)));
      if(!tween&&off>=1){
        closeUp=null;push=0;
        if(active)selected(null);
      }
    }
    shadeDetail(pose.push||0);
    pose.fasteners=smooth(clamp(expose/.37));
    pose.fill=lens(pose.angle,pose.elevation,portrait,pose.fill,pose.bare);
    if(!portrait&&!pose.bare)pose.fill*=1-.053*Math.sin(eased*Math.PI)**2;
  }
  const moving=Boolean(tween||following||settling||pointer?.dragging);
  if(!moving&&!dirty&&atRest)return;
  let refining=false;
  try {
    pose.moving=moving;
    const info=renderer.render(pose);
    if(!info)return;
    refining=info.refining;
    if(!canvas.classList.contains('live')){
      if(!renderer.healthy())throw Error('Cannot present the garage');
      canvas.classList.add('live');$('.posters').setAttribute('aria-hidden','true');
      $('#drag-hint').hidden=false;version.hidden=true;
    }
  }catch{fallback('Still views',true);return}
  if(moving&&!atRest&&lastRendered){
    const delay=now-lastRendered;
    // A gap between two input events is not time spent rendering.
    if(delay>115&&lastScheduled)slow++;else slow=Math.max(0,slow-.6);
    if(slow>9&&!userLive){fallback('Still views',true);return}
  }
  // Use a larger backdrop only if the actual room is unavailable.
  // Direct visits to the workbench and the color stage use only the small probe.
  if(!probeRequested&&!thrifty&&!economy&&!inStudio&&!inLab&&visible&&W>660&&!bare&&!moving){
    probeRequested=true;
    const scene=renderer;
    scene.sharpen().then(()=>{if(renderer===scene)change()}).catch(()=>{});
  }
  lastRendered=now;atRest=!moving;dirty=refining;
  lastScheduled=!!(tween||following||settling||refining);
  if(lastScheduled)requestPaint();
}

// The stronger type scrim follows the optical push, also when the pointer
// takes over halfway through a shot. No DOM writes on a regular orbit.
const shade=$('.shade');
let shadeLevel=0;
function shadeDetail(value){
  if(value===shadeLevel)return;
  shadeLevel=value;
  shade.style.setProperty('--close',String(value));
}
function selected(name){
  active=name;
  if(!renderer||!canvas.classList.contains('live'))shadeDetail(details[name]?1:0);
  for(const b of all('[data-shot]'))b.setAttribute('aria-pressed',String(name===b.dataset.shot));
  const description=name?captions[name]:bare?'Free orbit around the chassis.':'Free orbit around the concept car.';
  const announcement=$('#camera-status');
  if(announcement.textContent!==description)announcement.textContent=description;
}
// Match the normalized silhouette of the offline frames to the live camera's
// safe area. The short portrait layout cannot simply scale by window width.
function sizePoster(){
  if(!fit)return;
  const key=currentStill;
  const [span,relative]=frameInfo[key+(portrait?'-narrow':'')];
  const [a,b]=key==='hero'&&portrait?[42,12.6]:shots[key];
  const target=lens(a,b,portrait,fit.fill,key==='chassis');
  const width=details[key]?Math.min(W/span,fit.frameH/relative)
    :Math.min(W*target/span,fit.frameH*fit.height/relative);
  poster.style.top=fit.center*100+'%';
  poster.style.width=width+'px';
  poster.classList.toggle('feather',width<W*.966);
}
function posterFor(name){
  const narrow=portrait;
  if(name===currentStill&&narrow===stillPortrait&&poster.naturalWidth){
    garageFrames.clear();selected(name);sizePoster();
    delete version.dataset.loading;version.textContent=status;
    return;
  }
  const b=angles.querySelector('[data-shot="'+name+'"]');
  const url='assets/studio/'+name+(narrow?'-narrow':'')+'.webp';
  garageFrames.show(url,b,()=>{
    all('[data-shot]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.shot===currentStill)));
    version.dataset.loading='';version.textContent='Loading view…';
  },img=>{
    if(renderer&&(name!=='chassis'||labReady()))return;
    img.alt=captions[name];img.id='poster';
    $('.posters').replaceChildren(img);poster=img;
    currentStill=name;stillPortrait=narrow;
    selected(name);sizePoster();
    delete version.dataset.loading;version.textContent=status;
  },()=>{
    delete version.dataset.loading;
    version.textContent='Retry in Views';
    version.dataset.loading='';
    if(!renderer||detailFailed){
      if(currentStill!==name)openShot(currentStill,false);
      version.textContent='Retry in Views';version.dataset.loading='';
    }
  });
}
function finishShot(){
  if(!tween)return;
  if(!tween.manual){turn=tween.a1;lift=tween.b1}
  expose=tween.c1;closeUp=tween.to;push=Number(!!closeUp);
  tween=null;
}
function pendingCut(on){
  queuedCut=on;
  if(!canvas.classList.contains('live'))return;
  version.hidden=!on;
  $('#drag-hint').hidden=on;
  if(on)setVersion('Loading chassis…');
}
function openShot(name,animate=true){
  finishInput();
  // Keep the interactive shell visible while the separate drivetrain streams.
  // Enter the dissolve from the current orbit only when the second mesh is ready.
  if(animate&&renderer&&name==='chassis'&&!labReady()&&!detailFailed&&
       canvas.classList.contains('live')&&!bare){
    requireDeck();pendingCut(true);return;
  }
  if(queuedCut)pendingCut(false);
  active=name;
  if(renderer&&(name!=='chassis'||labReady()))selected(name);
  bare=name==='chassis';
  if(renderer&&detailFailed)retry.hidden=!bare;
  const route=path(eased);
  const [a,b]=name==='hero'?[route.angle,route.elevation]:shots[name];
  const targetTurn=turn+shortest(route.angle+turn,a),targetLift=b-route.elevation;
  const cut=Number(bare),to=details[name]?name:null;
  if(renderer&&animate&&!reduced&&(!bare||labReady())&&canvas.classList.contains('live')){
    const sweep=Math.max(Math.abs(targetTurn-turn),1.45*Math.abs(targetLift-lift));
    const minDuration=closeUp&&to?1190:to||closeUp?838:Math.abs(cut-expose)>.1?742:325;
    const duration=to||closeUp?Math.max(minDuration,733+sweep*3.14):clamp(305+sweep*3.7,minDuration,922);
    tween={a0:turn,a1:targetTurn,b0:lift,b1:targetLift,c0:expose,c1:cut,from:closeUp,to,push,start:performance.now(),duration};
  }else{tween=null;turn=targetTurn;lift=targetLift;expose=cut;closeUp=to;push=Number(!!to)}
  if(!renderer||bare&&!labReady()){
    if(renderer)requireDeck();
    posterFor(name);
  }else{
    garageFrames.clear();delete version.dataset.loading;
  }
  surface();
  change();
}
all('[data-shot]').forEach(b=>b.addEventListener('click',()=>{
  chooser(false,true);openShot(b.dataset.shot);
}));
// Integrate the remaining displacement, not velocity. Sparse touch events
// get in-between frames, and the last few pixels never turn into free spin.
function applyInput(dx,dy){
  if(inStudio){study.orbit(dx,dy);return}
  if(inLab){
    if(part>=0){
      const [left,right,low,high]=arcLimits(part);
      const aim=optics?optics.to:focusLens;
      aim[5]=clamp(aim[5]+dx*.68,left,right);
      aim[6]=clamp(aim[6]+dy*.83,low,high);
      return;
    }
    labTurn=(labTurn+dx)%360;
    const angle=assembly(labT).elevation;
    labTilt=clamp(angle+labTilt+dy,2.6,45)-angle;
    return;
  }
  turn=(turn+dx)%360;
  const e=path(eased).elevation;
  lift=clamp(e+lift+dy,1.1,72)-e;
}
// Resample the *measured* pointer path in display time. Keeping one recent
// interval gives a 120 Hz screen intermediate positions even if the device
// sends only 30 samples per second. There is no extrapolation or free spin.
let pathBuffer=null;
function trackPointer(dx,dy,time){
  const now=performance.now();
  if(!Number.isFinite(time)||Math.abs(time-now)>250)time=now;
  if(!pathBuffer){
    pathBuffer={points:[{t:time-16,x:0,y:0}],x:0,y:0,oldX:0,oldY:0,
      time:time-9,period:16,delay:13,goal:19,count:0};
  }
  const b=pathBuffer, last=b.points.at(-1),gap=time-last.t;
  const next={t:time,x:last.x+dx,y:last.y+dy};
  if(gap>1){
    if(gap>70){
      // A pause is not an unusually long distance to interpolate.
      b.points=[{t:time-b.period,x:last.x,y:last.y}];
      b.time=time-9;
    }else if(b.count){
      b.period+= (gap-b.period)*(b.count<4?.635:.16);
      // Hysteresis prevents toggling as samples straddle a refresh boundary.
      if(b.period>27)b.goal=38;
      else if(b.period<12)b.goal=13;
      else if(b.period>14&&b.period<23)b.goal=21;
    }
    b.count++;
    b.points.push(next);
    if(b.points.length>42)b.points.shift();
  }else{
    last.x=next.x;last.y=next.y;
  }
  inputX=next.x-b.x;inputY=next.y-b.y;
}
function followPointer(now){
  const b=pathBuffer,list=b.points;
  const dt=clamp(now-b.time,1,62);
  b.time=now;
  b.delay+=clamp(b.goal-b.delay,-dt*.085,dt*(b.count<6?.21:.104));
  const t=now-b.delay;
  while(list.length>1&&t>=list[1].t)list.shift();
  const a=list[0],to=list[1]||a,tail=list.at(-1);
  const u=a===to?1:clamp((t-a.t)/(to.t-a.t));
  const goalX=mix(a.x,to.x,u),goalY=mix(a.y,to.y,u);
  // Exact integral of a first-order response to a linear segment.
  // The weights are positive, sum to one and preserve constant velocity.
  // Longer filtering at pen/mouse rates damps sub-frame timestamp
  // quantization. A sparse touch sequence already has a longer history.
  const tau=22-.26*b.delay, decay=Math.exp(-dt/tau), k=tau*(1-decay)/dt;
  const x=b.x*decay+b.oldX*(k-decay)+goalX*(1-k);
  const y=b.y*decay+b.oldY*(k-decay)+goalY*(1-k);
  applyInput(x-b.x,y-b.y);
  inputX=tail.x-x;inputY=tail.y-y;
  b.x=x;b.y=y;b.oldX=goalX;b.oldY=goalY;
  if(list.length===1&&Math.abs(inputX)+Math.abs(inputY)<.007){
    finishInput();dirty=true;return false;
  }
  return true;
}
function finishInput(){
  pathBuffer=null;
  if(inputX||inputY)applyInput(inputX,inputY);
  inputX=inputY=velocityX=velocityY=inputClock=0;
}
function sampleInput(now){
  if(pathBuffer&&!reduced)return followPointer(now);
  if(!inputX&&!inputY){pathBuffer=null;return false}
  const dt=clamp(now-inputClock,3,46);
  inputClock=now;
  if(reduced||Math.abs(inputX)+Math.abs(inputY)<.013){
    finishInput();dirty=true;return false;
  }
  // Analytic critically damped response. Preserve speed between samples
  // and integrate in milliseconds, independent of the display refresh rate.
  const rate=1/(pointer?18:16),decay=Math.exp(-dt*rate);
  const sx=(rate*inputX-velocityX)*dt,sy=(rate*inputY-velocityY)*dt;
  const x=(inputX+sx)*decay,y=(inputY+sy)*decay;
  velocityX=(velocityX+rate*sx)*decay;velocityY=(velocityY+rate*sy)*decay;
  applyInput(inputX-x,inputY-y);
  inputX=x;inputY=y;
  return true;
}
function orbit(dx,dy,stamp){
  if(!inStudio&&!inLab){
    if(queuedCut)pendingCut(false);
    // Grabbing a moving camera stops its angular travel, but preserves the
    // transition between body and chassis (including the lighting pass).
    if(tween)tween.manual=true;
    if(active)selected(null);
  }
  if(stamp!=null&&!reduced){
    trackPointer(dx,dy,stamp);
    change();return;
  }
  if(pathBuffer)finishInput();
  if(!inputX&&!inputY)inputClock=performance.now()-7;
  inputX+=dx;inputY+=dy;
  // A reversal or a tiny final correction has no inertial tail.
  velocityX=clamp(velocityX,Math.min(0,inputX/18),Math.max(0,inputX/18));
  velocityY=clamp(velocityY,Math.min(0,inputY/18),Math.max(0,inputY/18));
  if(reduced)finishInput();
  change();
}
canvas.addEventListener('keydown',e=>{
  if(e.altKey||e.metaKey||e.ctrlKey)return;
  const step=e.shiftKey?35:12;
  const directions={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,4],ArrowDown:[0,-4]};
  if(directions[e.key]){e.preventDefault();orbit(...directions[e.key])}
  else if(e.key==='Home'){e.preventDefault();finishInput();if(inStudio)study.reset();else if(inLab&&part>=0)setPart(part);else if(inLab){labTurn=labTilt=0;change()}else openShot('hero')}
});
canvas.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0||!canDraw())return;
  chooser(false);drawer(false);
  finishInput();
  pointer={id:e.pointerId,x:e.clientX,y:e.clientY,dragging:false};
  if(canvas.hasPointerCapture(e.pointerId)===false&&e.isTrusted)canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove',e=>{
  if(e.pointerId!==pointer?.id)return;
  const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
  if(!pointer.dragging){
    if(Math.abs(dx)+Math.abs(dy)<4)return;
    if(e.pointerType==='touch'&&Math.abs(dy)>Math.abs(dx))return;
    pointer.dragging=true;canvas.classList.add('grab');
  }
  pointer.x=e.clientX;pointer.y=e.clientY;
  orbit(dx*242/canvas.clientWidth,dy*54/canvas.clientHeight,e.timeStamp);
});
function release(e){
  if(pointer&&(e.pointerId==null||e.pointerId===pointer.id)){
    pointer=null;canvas.classList.remove('grab');change();
  }
}
for(const e of ['lostpointercapture','pointerup','pointercancel'])canvas.addEventListener(e,release);
addEventListener('blur',release);
// Hash history is recorded before a slow download can extend a pinned section.
// Restore by section, not by the obsolete pixel position saved by the browser.
function restoreChapter(){
  const target=document.getElementById(location.hash.slice(1));
  if(!target||!target.matches('#garage,#workbench,#testing,#team,#engineering,#gallery,#seasons,#film'))return;
  requestAnimationFrame(()=>{
    if(location.hash!=='#'+target.id)return;
    if(target===garage)scrollTo(0,0);
    else target.scrollIntoView({block:'start',behavior:'instant'});
    layout();
  });
}
addEventListener('hashchange',restoreChapter);
addEventListener('scroll',measure,{passive:true});
addEventListener('resize',layout);
addEventListener('pageshow',layout);
if(window.ResizeObserver){
  const sizes=new ResizeObserver(layout);
  sizes.observe(stage);sizes.observe($('.rail'));sizes.observe($('.bench-copy'));
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden){lastRendered=0;change()}});
const economy=navigator.connection?.saveData || navigator.deviceMemory<=2 ||
  (navigator.hardwareConcurrency>0&&navigator.hardwareConcurrency<=2) ||
  /^(?:slow-)?2g$/.test(navigator.connection?.effectiveType||'');
function setVersion(label){
  status=label;
  if(!garageFrames.pending){
    delete version.dataset.loading;version.textContent=label;
  }
}
function surface(){
  const ready=canDraw();
  canvas.hidden=!ready;
  canvas.tabIndex=ready?0:-1;
  $('#model-help').hidden=!ready;
  $('#study-help').hidden=!renderer;
  if(!ready){
    canvas.classList.remove('live','grab');
    $('.posters').removeAttribute('aria-hidden');
    $('#drag-hint').hidden=true;version.hidden=false;
  }
}
function ensureScene(){
  if(!hasPage||document.hidden)return;
  if(!(visible||labSeen||study.seen))return;
  if(mode==='still'&&visible&&!garageFrames.pending&&active&&(currentStill!==active||portrait!==stillPortrait))posterFor(active);
  if(mode==='idle'){
    if(economy&&!userLive)fallback('Still views',true);
    else start();
  }else if(renderer&&!labReady()&&(labSeen||bare))requireDeck();
}
function fallback(label,offer=false){
  loadId++;
  cancelDownloads();
  if(queuedCut){queuedCut=false;openShot('chassis',false)}
  finishInput();renderer=null;mode='still';pointer=null;detailPending=false;detailFailed=false;
  surface();
  retry.textContent='Try 3D';retry.hidden=!offer;labRetry.hidden=!offer;
  retry.removeAttribute('aria-label');
  setVersion(label);
  if(visible)posterFor(active||'hero');
  motionState();story(0);updateLab(labT);
}
async function requireDeck(force=false){
  if(!renderer||renderer.detailed||detailPending||detailFailed&&!force)return;
  const scene=renderer;
  detailPending=true;detailFailed=false;labRetry.hidden=true;retry.hidden=true;
  setVersion('Loading 3D');
  if(!labFrames.pending)labMode.textContent=labStatus();
  try{
    if(labSeen)scene.prepareBench();
    await scene.loadDetail(labSeen||bare?'auto':'low');
    if(scene!==renderer)return;
    detailPending=false;
    garageFrames.clear();
    if(!reduced&&!root.classList.contains('bench-track'))motionState();
    else setBenchMode(true);
    if(queuedCut)openShot('chassis');
    else if(bare)selected('chassis');
    surface();change();
  }catch{
    if(scene!==renderer)return;
    detailPending=false;detailFailed=true;labRetry.hidden=false;
    if(queuedCut)openShot('chassis',false);
    if(bare)retry.hidden=false;
    if(!labFrames.pending)labMode.textContent=labStatus();
    if(bare)setVersion('Still view');
    if(root.classList.contains('bench-track'))motionState();
  }
}
async function start(){
  const token=++loadId, began=performance.now();
  mode='loading';retry.hidden=true;labRetry.hidden=true;
  surface();setVersion('Loading 3D');
  if(!labFrames.pending)labMode.textContent=labStatus();
  const longLoad=setTimeout(()=>{
    if(mode==='loading'&&token===loadId){
      retry.hidden=false;retry.textContent='Stills';
      retry.setAttribute('aria-label','Stop loading 3D and use still views');
    }
  },8000);
  let progress=-1;
  try {
    const scene=await createGarage(canvas,()=>{
      if(token===loadId)fallback('Still views',true);
    },{progressive:true,initialSpace:labSeen?'service':visible?'paddock':null,
      isCurrent:()=>token===loadId,onSurface:change,onProgress:p=>{
      const step=Math.floor(p*10);
      if(step<=progress||token!==loadId||performance.now()-began<1100)return;
      progress=step;setVersion('3D · '+(step*10)+'%');
    }});
    if(token!==loadId)return;
    renderer=scene;mode='live';slow=0;lastRendered=0;probeRequested=false;
    thrifty=performance.now()-began>4300||navigator.connection?.effectiveType==='3g';
    retry.hidden=true;
    if(!bare||labReady()){
      garageFrames.clear();selected(active||'hero');
    }
    motionState();surface();change();
    if(!labReady()&&(labSeen||bare))requireDeck();
  }catch(e){
    if(token===loadId)fallback('3D unavailable',e.message!=='No WebGL 2');
  }finally{
    clearTimeout(longLoad);
    retry.removeAttribute('aria-label');
  }
}
function retryHere(event){
  const onBench=event.currentTarget===labRetry;
  if(onBench)benchChoice=true;
  const target=onBench?(part>=0?parts[part]:steps[clamp(selectedStep,0,2)]):views;
  target.focus({preventScroll:true});
  if(mode==='loading'){fallback('Still views',true);return}
  userLive=true;
  if(renderer)requireDeck(true);else start();
}
retry.addEventListener('click',retryHere);
labRetry.addEventListener('click',retryHere);
selected(active);motionState();
// Wait for native hash navigation and history restoration before testing
// visibility. A deep link to Gallery must not pay for 3D it hasn't visited.
function initialized(){
  requestAnimationFrame(()=>{
    hasPage=true;layout();ensureScene();
    if(location.hash)restoreChapter();
  });
}
if(document.readyState==='complete')initialized();
else addEventListener('pageshow',initialized,{once:true});
document.addEventListener('visibilitychange',ensureScene);

// Editorial archive viewer
const tiles=all('.tile'), filters=all('.filters button'), viewer=$('#lightbox');
let images=tiles,current=null,openedFrom=null;
function filterBy(name){
  filters.forEach(f=>f.setAttribute('aria-pressed',String(f.dataset.filter===name)));
  tiles.forEach(a=>a.hidden=name!=='All'&&name!==a.dataset.kind);
  images=tiles.filter(a=>!a.hidden);
  $('#count').textContent=images.length+(images.length===1?' image':' images')+' in '+name;
  measure();
}
filters.forEach(b=>b.addEventListener('click',()=>filterBy(b.dataset.filter)));
roving($('.filters'),filters,true);
$('#see-sheets').addEventListener('click',()=>filterBy('Engineering'));
let swap=0;
const imageStatus=$('#image-status');
async function view(i){
  const seq=++swap;
  const a=images[(i+images.length)%images.length];current=a;
  const img=a.querySelector('img');
  const large=$('#large');
  large.hidden=true;
  imageStatus.hidden=false;imageStatus.textContent='Loading image…';
  $('#counter').textContent=(images.indexOf(a)+1)+' / '+images.length;
  $('.image-view').classList.toggle('sheet',a.dataset.kind==='Engineering');
  $('#caption').textContent=a.querySelector('span').firstChild.nodeValue+' — '+a.querySelector('small').textContent;
  $('.direction').hidden=images.length<2;
  if(!img.src||img.classList.contains('unavailable'))loadImage(img,true);
  try{
    await img.decode();
    if(seq!==swap)return;
    large.alt=img.alt;
    if(large.src!==img.src)large.src=img.src;
    await large.decode();
    if(seq!==swap)return;
    large.hidden=false;imageStatus.hidden=true;
  }catch{
    if(seq===swap)imageStatus.textContent='Image unavailable. Reopen to retry.';
  }
}
function advance(delta){view(images.indexOf(current)+delta)}
tiles.forEach(a=>a.addEventListener('click',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||!viewer.showModal)return;
  e.preventDefault();openedFrom=a;view(images.indexOf(a));viewer.showModal();
  viewer.scrollTop=0;
  $('#close').focus({preventScroll:true});
}));
$('#close').addEventListener('click',()=>viewer.close());
$('#prev').addEventListener('click',()=>advance(-1));
$('#next').addEventListener('click',()=>advance(1));
viewer.addEventListener('keydown',e=>{
  if(e.altKey||e.metaKey||e.ctrlKey)return;
  if(e.key==='Tab'){
    // A native modal prevents tabbing into the background, but the browser
    // toolbar can still be next. Cycle only through controls in this viewer.
    const buttons=[...viewer.querySelectorAll('button:enabled')].filter(b=>b.getClientRects().length);
    const index=buttons.indexOf(document.activeElement);
    if(!buttons.length)return;
    e.preventDefault();
    const next=index<0?(e.shiftKey?buttons.length-1:0):(index+(e.shiftKey?-1:1)+buttons.length)%buttons.length;
    const target=buttons[next];
    target.focus({preventScroll:true});
    const bounds=viewer.getBoundingClientRect(),r=target.getBoundingClientRect();
    if(r.top<bounds.top+9)viewer.scrollTop+=r.top-bounds.top-9;
    else if(r.bottom>bounds.bottom-9)viewer.scrollTop+=r.bottom-bounds.bottom+9;
    return;
  }
  if(images.length>1&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){
    e.preventDefault();advance(e.key==='ArrowLeft'?-1:1);
  }
});
viewer.addEventListener('click',e=>{if(e.target===viewer)viewer.close()});
viewer.addEventListener('close',()=>{
  if(viewer.open)return;
  ++swap;
  const source=openedFrom;
  openedFrom=null;
  if(!source?.isConnected||source.hidden)return;
  source.focus({preventScroll:true});
  const r=source.getBoundingClientRect();
  if(r.top<mast.offsetHeight+9||r.top>innerHeight-45)
    source.scrollIntoView({block:'start',behavior:'instant'});
});


// Constrain the browser's large native lazy-image look-ahead on slow connections.
// The HTML also includes ordinary links and noscript images.
function loadImage(img,priority=false){
  img.fetchPriority=priority?'high':'low';
  img.classList.remove('unavailable');
  img.addEventListener('error',()=>img.classList.add('unavailable'),{once:true});
  img.src=img.dataset.file;
}
const pictures=all('img[data-file]');
if('IntersectionObserver' in window){
  const loader=new IntersectionObserver(entries=>{
    for(const e of entries)if(e.isIntersecting){
      loader.unobserve(e.target);
      if(!e.target.src)loadImage(e.target);
    }
  },{rootMargin:'240px 0px'});
  for(const img of pictures)loader.observe(img);
}else pictures.forEach(img=>loadImage(img));
