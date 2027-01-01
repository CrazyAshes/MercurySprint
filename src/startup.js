import {volumes} from './volumes.js';
import {graphics,createGarage} from './garage.js';
import {vehicleFiles,freeSources} from './vehicle-files.js';
import {assembly} from './poses.js';
import {mediaFiles} from './media.js';
import {forget,guard,problem,pause,bounded,nextFrame} from './transport.js';

const message={
  'no-gl':'WebGL 2 is unavailable. Try a browser with hardware acceleration, or explore the still views.',
  device:'The graphics limits on this device are too low for the full scene.',
  memory:'Graphics memory ran out. Close other 3D tabs and retry, or choose still views.',
  lost:'The browser reset the graphics device. Give it a moment, then retry.',
  compile:'This device could not compile the lighting shaders. Retry or use still views.',
  'shader-time':'The graphics driver took too long to start.',
  graphics:'The graphics device could not prepare the scene.',
  render:'The graphics device did not finish drawing the scene.',
  blank:'The graphics check returned an empty frame.',
  stalled:'No data arrived for 25 seconds. Check your connection and retry.',
  deadline:'Loading took too long. Retry the remaining files or open a lighter version.',
  network:'The connection was interrupted. Check the network and retry.',
  html:'The server returned a web page instead of the requested file.',
  size:'The file size did not match the expected transfer.',
  texture:'A texture could not be decoded on this device.',
  shader:'A lighting file was missing or unreadable.',
  model:'The car data could not be unpacked. Check the model files and retry.',
  scene:'The 3D environment could not be unpacked.',
  image:'An image could not be decoded. Retry or continue without it.',
  film:'The player could not decode the first frame. Retry or continue without the film.',
  layout:'The first view could not be displayed.'
};
const smallDevice=()=>navigator.deviceMemory<=2||navigator.hardwareConcurrency<=2;
const saveData=()=>navigator.connection?.saveData||/^(slow-)?2g$/.test(navigator.connection?.effectiveType||'');
const byId=id=>document.getElementById(id);


// Weight a transfer by the file size of this release (one unit per 64 KiB),
// plus one validation per file. Even files without a known size have at
// least one transfer unit. Partial downloads are credited only with a
// trustworthy Content-Length. Real byte counts include reused assets.
// Shader linking, GPU uploads, real draws and the page hand-off have their
// own checkpoints. There is deliberately no timer-driven progress.
function meter(tasks,steps,display){
  const weight=tasks.map(t=>Math.max(1,Math.ceil((volumes[t.url]||0)/65536)));
  const total=weight.reduce((n,x)=>n+x,tasks.length+steps);
  let raf=0,done=0,verified=0,bytes=0,transfers=0,checking=false;
  let recent=performance.now();
  const pending=new Set();
  const progress=tasks.map(()=>({n:0,fraction:0}));
  function paint(){
    raf=0;
    const count=done+verified+transfers;
    const percent=done===steps?100:Math.min(99,Math.floor(count*100/total));
    display(percent,tasks.length?verified+' / '+tasks.length+' files · '+(bytes/1e6).toFixed(1)+' MB':'');
    if(!checking){
      const slowest=pending.values().next().value;
      const label=tasks[slowest]?.group||'Site files';
      const phase=tasks[slowest]&&progress[slowest].fraction===1?'Checking ':'Loading ';
      const line=phase+label.toLowerCase()+'…';
      if(byId('launch-info').textContent!==line)byId('launch-info').textContent=line;
    }
  }
  function schedule(){
    recent=performance.now();
    if(!raf)raf=requestAnimationFrame(paint);
  }
  return {
    show(i){pending.add(i);schedule()},
    receive(i,n,size){
      const x=progress[i];
      bytes+=n-x.n;x.n=n;
      const f=size?Math.min(1,n/size):0;
      transfers+=(f-x.fraction)*weight[i];x.fraction=f;schedule();
    },
    ready(i){pending.delete(i);verified++;schedule()},
    stage(label){
      checking=true;
      byId('launch-info').textContent=label;
      schedule();
    },
    step(){done++;schedule()},
    finish(){cancelAnimationFrame(raf);paint()},
    stop(){cancelAnimationFrame(raf)},
    resume(){recent=performance.now()},
    idle(){return performance.now()-recent}
  };
}

// Decode at most a few files at once. A failed attempt cannot take over
// another attempt's UI, images or GPU buffers.
async function populate(tasks,values,meter,signal,width){
  let cursor=0;
  async function worker(){
    while(cursor<tasks.length){
      guard(signal);
      const i=cursor++,task=tasks[i];
      meter.show(i);
      try{
        const data=await task.load(signal,(n,total)=>{
          if(!signal.aborted)meter.receive(i,n,total);
        });
        if(task.key)values[task.key]=data;
        guard(signal);meter.ready(i);
      }catch(error){
        guard(signal);
        throw Object.assign(error,{fileTask:task});
      }
    }
  }
  await Promise.all(Array.from({length:Math.min(tasks.length,width)},worker));
}

export function startup({canvas,mount,release,rollback,onLost}){
  const root=document.documentElement,cover=byId('launch'),track=byId('launch-track');
  const title=byId('launch-title'),phase=byId('launch-phase'),info=byId('launch-info');
  const warning=byId('launch-warning'),retry=byId('launch-retry'),lite=byId('launch-lite');
  const omit=byId('launch-skip');
  const page=document.querySelectorAll('body > :is(header,main,footer,.skip)');
  let current=null,entry=null,last=null,compact=false;
  // WebGL may report a failed fence *before* it dispatches contextlost.
  // Keep the default-prevention listener alive across trial disposal.
  canvas.addEventListener('webglcontextlost',event=>event.preventDefault());
  async function deviceFor(signal,limited){
    try{return graphics(canvas,limited)}
    catch(error){
      if(error.code!=='lost')throw error;
      info.textContent='Waiting for the graphics device to reset…';
      let restored;
      const waiting=new Promise(resolve=>{restored=resolve;canvas.addEventListener('webglcontextrestored',restored)});
      try{await bounded(waiting,5000,signal,'lost')}
      finally{canvas.removeEventListener('webglcontextrestored',restored)}
      guard(signal);
      return graphics(canvas,true);
    }
  }
  const skipped=new Set();
  function display(pct,count){
    cover.style.setProperty('--fraction',pct+'%');
    byId('launch-pct').textContent=String(pct);
    track.setAttribute('aria-valuenow',String(pct));
    track.setAttribute('aria-valuetext',pct+'% ready'+(count?', '+count:''));
    byId('launch-count').textContent=count;
  }
  function open(state,tag,heading,line){
    if(!root.classList.contains('booting'))entry=document.activeElement;
    root.classList.add('booting');
    page.forEach(el=>el.inert=true);
    cover.dataset.mode=state;
    track.setAttribute('aria-hidden',String(state!=='loading'));
    phase.textContent=tag;title.textContent=heading;info.textContent=line;
    retry.hidden=state==='loading';
    warning.hidden=true;omit.hidden=true;
    lite.hidden=false;lite.textContent='Use still views';
    cover.scrollTop=0;cover.focus({preventScroll:true});
  }
  function failed(err,full){
    last={err,full};
    const task=err.fileTask,code=err.code;
    const asset=err.asset||task?.url;
    const media=task?.kind==='image'||task?.kind==='film';
    if(!media&&['memory','render','graphics','blank','lost','shader-time'].includes(code))compact=true;
    if(asset&&!task)forget(asset);
    const reason=code==='http'?err.message+' — the server could not provide this file.':
      message[code]||'The viewer could not start. Please retry or open the lighter version.';
    const heading=code==='no-gl'?'Still views available':task?'File unavailable':
      ['stalled','deadline','network'].includes(code)?'Loading paused':full?'3D unavailable':'View unavailable';
    open('error',task?.group||'Mercury Racing',heading,reason);
    // Show the deployed file name for diagnosis, never a personal file path.
    if(asset){
      warning.textContent=/^(assets|src)\//.test(asset)?asset.split('/').pop():'Local gallery image';
      warning.hidden=false;
    }
    retry.textContent=full&&!media?'Retry 3D':'Retry';
    if(media){
      omit.textContent=task.kind==='film'?'Continue without film':'Skip this image';
      omit.hidden=false;
    }
    if(!full)lite.textContent='Open available content';
  }
  function cancel(attempt){
    if(!attempt)return;
    clearInterval(attempt.timer);
    attempt.ctrl.abort();attempt.meter?.stop();
    if(attempt.mounting)rollback();
    else canvas.hidden=true;
    attempt.scene?.dispose();
    freeSources(attempt.values);
    current=null;
  }
  function fail(a,error){
    if(a!==current)return;
    cancel(a);
    failed(error,a.full);
  }
  async function run(full=true,partial=false){
    cancel(current);
    const a=current={ctrl:new AbortController(),full,values:{}};
    const signal=a.ctrl.signal;
    const limited=compact||smallDevice();
    let start=performance.now();
    last=null;
    open('loading',full?'Mercury Racing':'Still views',full?'Preparing the garage':'Preparing the site',
      full?'Checking graphics support…':'Loading images…');
    if(!full)lite.textContent='Open available content';
    if(partial)lite.hidden=true;
    display(0,'');
    a.timer=setInterval(()=>{
      if(document.hidden){start=performance.now();a.meter?.resume();return}
      if(a.meter?.idle()>45000||performance.now()-start>300000)fail(a,problem('deadline'));
    },1000);
    try{
      await pause(signal);
      const device=full?await deviceFor(signal,limited):null;
      guard(signal);
      const car=full?vehicleFiles(device.limit):[];
      const media=partial?[]:mediaFiles(full).filter(task=>!skipped.has(task.url));
      const jobs=[...car.slice(0,2),...media.slice(0,3),...car.slice(2),...media.slice(3)];
      const m=a.meter=meter(jobs,full?5:1,display);
      const queue=device?.lean||limited||navigator.connection?.effectiveType==='3g'?2:4;
      await populate(jobs,a.values,m,signal,queue);
      guard(signal);
      if(full){
        phase.textContent='Rendering in 3D';
        m.stage('Building materials and uploading models…');
        await pause(signal);
        const reset=()=>{
          if(a.released)onLost();
          else fail(a,problem('lost'));
        };
        const scene=await createGarage(canvas,reset,{device,values:a.values,signal});
        a.values={};
        if(signal.aborted){scene.dispose();return}
        a.scene=scene;
        canvas.hidden=false;
        m.step();
        const tests=[
          ['Garage',{angle:44,elevation:5.6}],
          ['Workbench',assembly(.5)],
          ['Season colours',{studio:true,color:'2025',angle:133,elevation:6.2}]
        ];
        for(const [label,pose] of tests){
          if(document.hidden)await nextFrame(signal);
          m.stage('Testing the '+label.toLowerCase()+'…');
          const duration=await scene.verify(pose,signal);
          guard(signal);
          if(duration>450)scene.conserve();
          m.step();
        }
      }
      guard(signal);
      m.stage(partial?'Opening available content…':'Checking the opening view…');
      if(document.hidden)await nextFrame(signal);
      a.mounting=true;
      await mount(a.scene||null,signal,{partial,skipped});
      guard(signal);
      await nextFrame(signal);
      if(a.scene&&!a.scene.healthy())throw problem('render');
      m.step();m.finish();
      lite.hidden=true;
      info.textContent=partial?'Available content ready':full?'Ready to race':'Still views ready';
      await nextFrame(signal);
      guard(signal);
      clearInterval(a.timer);current=null;a.released=true;
      page.forEach(el=>el.inert=false);
      root.classList.remove('booting');
      release();
      if(entry?.isConnected)entry.focus({preventScroll:true});
      entry=null;
    }catch(error){fail(a,error)}
  }
  retry.addEventListener('click',()=>{
    const full=last?.full??true;
    if(last?.err?.fileTask)skipped.delete(last.err.fileTask.url);
    run(full);
  });
  lite.addEventListener('click',()=>{
    const partial=!(current?.full??last?.full??true);
    if(last?.err?.fileTask?.kind==='image')skipped.add(last.err.fileTask.url);
    run(false,partial);
  });
  omit.addEventListener('click',()=>{
    if(!last?.err?.fileTask)return;
    skipped.add(last.err.fileTask.url);
    run(last.full);
  });
  cover.addEventListener('keydown',event=>{
    if(event.key!=='Tab')return;
    event.preventDefault();
    const choices=[retry,omit,lite].filter(b=>!b.hidden);
    if(!choices.length)return;
    const i=choices.indexOf(document.activeElement);
    choices[i<0?(event.shiftKey?choices.length-1:0):(i+(event.shiftKey?-1:1)+choices.length)%choices.length].focus();
  });
  if(saveData()){
    open('choice','Data saver','Choose your view','Explore with still images, or load the full 3D site and film.');
    retry.textContent='Load 3D';
  }else run();
  return {retry(){skipped.clear();run()},failure(error){if(current)fail(current,error);else onLost()}};
}

