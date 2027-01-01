// One silent film. Viewing the chapter controls autoplay, never the page scroll.
// Keep user intent, network state and the viewport separate so an observer
// callback cannot undo Pause or continuously retry a rejected play request.
export function setupFilm(){
  const $=s=>document.querySelector(s);
  const frame=$('.film-frame'),screen=$('.screen'),video=$('#film-player');
  const control=$('#play-film'),title=control.querySelector('span'),status=$('#film-status');
  const seek=$('#seek'),clock=$('#clock'),big=$('#big-film'),mast=$('#mast'),dialog=$('#lightbox');
  const href=$('#film-direct').href;
  const dataSaver=Boolean(navigator.connection?.saveData);
  let motionOn=true,stage='cover',seen=false,canAuto=false,held=false,request=0,pending=0;
  let bufferedFrame=false,busy=false,origin='';
  const active=()=>stage==='playing'||stage==='loading'||stage==='buffering';
  const fullscreen=()=>document.fullscreenElement===frame||!!video.webkitDisplayingFullscreen;
  const unavailable=()=>stage==='error'||stage==='blocked';
  const length=()=>Number.isFinite(video.duration)&&video.duration>0?video.duration:6.25;
  function controls(next,message=''){
    if(next===stage&&message===status.textContent&&control.dataset.ready)return;
    stage=next;
    const name={cover:'Play film',loading:'Cancel',buffering:'Pause film',playing:'Pause film',
      paused:'Play film',ended:'Replay film',error:'Try again',blocked:'Play film'}[next];
    title.textContent=name;
    control.dataset.ready='true';
    control.setAttribute('aria-label',next==='loading'?'Cancel film loading':name);
    control.setAttribute('aria-busy',String(next==='loading'));
    frame.dataset.state=screen.dataset.state=next;
    frame.classList.toggle('has-frame',bufferedFrame&&next!=='error'&&next!=='blocked');
    control.classList.toggle('pausable',active());
    status.textContent=message;
    if(big.hidden===false&&video.webkitEnterFullscreen&&!frame.requestFullscreen)big.disabled=!bufferedFrame;
  }
  function drawTime(){
    const duration=length(),t=Math.min(duration,Math.max(0,video.currentTime||0));
    if(!busy)seek.value=String(t);
    seek.style.setProperty('--read',100*t/duration+'%');
    seek.setAttribute('aria-valuetext',t.toFixed(1)+' seconds of '+duration.toFixed(2)+' seconds');
    clock.textContent='0:0'+Math.floor(t);
  }
  function stop(byHand=false,cancelLoad=false){
    if(byHand)held=true;
    ++request;
    if(!active()&&video.paused)return;
    video.pause();
    if(cancelLoad&&!bufferedFrame){
      video.removeAttribute('src');
      video.load();seek.disabled=true;
    }
    controls(bufferedFrame?'paused':'cover');
  }
  function problem(reason){
    ++request;held=true;
    video.pause();
    if(reason==='blocked'){
      controls('blocked','Autoplay blocked. Press Play film to start.');
    }else{
      bufferedFrame=false;
      seek.disabled=true;
      video.removeAttribute('src');video.load();drawTime();
      controls('error','Playback unavailable. Try again or open the MP4.');
    }
  }
  function occupancy(){
    if(document.documentElement.classList.contains('booting')||document.hidden||dialog.open||mast.classList.contains('open'))return 0;
    if(fullscreen())return 1;
    const r=screen.getBoundingClientRect(),top=mast.offsetHeight;
    const visible=Math.min(innerHeight,r.bottom)-Math.max(top,r.top);
    return visible/Math.max(1,Math.min(r.height,innerHeight-top));
  }
  async function run(how){
    if(active()||!video||document.hidden)return;
    if(how==='auto'&&(!canAuto||held||!seen||unavailable()))return;
    held=false;origin=how;
    const token=++request;
    controls('loading','Loading film…');
    try{
      video.muted=true;
      video.defaultMuted=true;
      video.playsInline=true;
      video.loop=canAuto;
      if(video.getAttribute('src')===null)video.src=href;
      else if(video.ended||video.currentTime>=length()-.001)video.currentTime=0;
      await video.play();
      if(token!==request)return;
      if(occupancy()<=0){stop();return}
      if(!video.paused){bufferedFrame=true;controls('playing')}
      else if(stage==='loading')controls(bufferedFrame?'paused':'cover');
    }catch(error){
      if(token!==request)return;
      if(error?.name==='NotAllowedError'||error?.name==='SecurityError'){
        if(how==='auto')problem('blocked');
        else{held=true;controls('blocked','Playback was blocked. Press Play film or open the MP4.')}
      }else problem('media');
    }
  }
  function update(){
    pending=0;
    const share=occupancy();
    // Hysteresis keeps one partial frame at a chapter boundary from
    // repeatedly restarting the clip. Explicit play works at any visibility.
    seen=share>=(seen ? .07 : .37);
    if(share<=0||(!seen&&origin==='auto'&&share<.07)){
      if(active())stop();
      return;
    }
    if(seen&&canAuto&&!held&&!active()&&!unavailable())run('auto');
  }
  function schedule(){
    if(!pending&&!document.hidden)pending=requestAnimationFrame(update);
  }
  function toggle(){
    if(active())stop(true,stage==='loading');
    else run('manual');
  }
  control.addEventListener('click',toggle);
  screen.addEventListener('click',toggle);
  video.addEventListener('loadedmetadata',()=>{
    if(!video.hasAttribute('src'))return;
    seek.max=String(length());seek.disabled=false;drawTime();
  });
  for(const event of ['timeupdate','seeked','durationchange'])video.addEventListener(event,drawTime);
  video.addEventListener('playing',()=>{
    if(!active()||!video.hasAttribute('src')||video.paused)return;
    if(occupancy()<=0){stop();return}
    bufferedFrame=true;controls('playing');
  });
  video.addEventListener('waiting',()=>{
    if(stage==='playing'&&!video.paused)controls('buffering','Buffering…');
  });
  video.addEventListener('pause',()=>{
    if(!video.paused||video.ended||!active()||stage==='loading')return;
    // Also respect a pause from native media keys and iOS fullscreen.
    if(occupancy()>0)held=true;
    controls(bufferedFrame?'paused':'cover');
  });
  video.addEventListener('ended',()=>{
    if(!video.ended)return;
    held=true;controls('ended','Film ended');
  });
  video.addEventListener('error',()=>{if(!document.documentElement.classList.contains('booting')&&video.hasAttribute('src')&&video.error)problem('media')});
  seek.addEventListener('pointerdown',()=>{busy=true});
  for(const e of ['pointerup','pointercancel','blur','change'])seek.addEventListener(e,()=>{busy=false;drawTime()});
  seek.addEventListener('input',()=>{
    if(!Number.isFinite(video.duration))return;
    video.currentTime=Math.min(seek.valueAsNumber,Math.max(0,length()-.001));
    if(stage==='ended')controls('paused');
    drawTime();
  });
  frame.addEventListener('keydown',event=>{
    if(event.altKey||event.metaKey||event.ctrlKey||event.repeat)return;
    if(event.code==='Space'&&event.target!==control&&event.target!==big){
      event.preventDefault();toggle();
    }
  });
  // Taking a box into the top layer removes it from the normal flow.
  // Reserve the space so the browser cannot clamp the scroll offset to
  // a shorter page. Restore the old sightline on desktop window resizes.
  let bookmark=null;
  const slot=frame.parentElement;
  function markFrame(){
    const r=frame.getBoundingClientRect();
    bookmark={offset:r.top-mast.offsetHeight};
    slot.style.setProperty('--film-slot',r.height+'px');
  }
  function restoreFrame(){
    if(!bookmark)return;
    const old=bookmark;
    bookmark=null;
    slot.style.removeProperty('--film-slot');
    function restore(){
      if(fullscreen()||bookmark)return;
      const r=frame.getBoundingClientRect();
      const top=mast.offsetHeight;
      // Preserve a partial view, including a negative top when the reader
      // was already looking at the caption. Only clamp if orientation
      // changes would push the controls completely outside the viewport.
      const offset=Math.max(50-r.height,Math.min(Math.max(0,innerHeight-top-r.height),old.offset));
      const delta=r.top-top-offset;
      if(Math.abs(delta)>1)scrollTo({top:scrollY+delta,behavior:'instant'});
      schedule();
    }
    restore();
    requestAnimationFrame(restore);
  }
  if(document.fullscreenEnabled&&frame.requestFullscreen||video.webkitEnterFullscreen){
    big.hidden=false;
    big.addEventListener('click',async()=>{
      try{
        if(document.fullscreenElement===frame)await document.exitFullscreen();
        else if(document.fullscreenEnabled&&frame.requestFullscreen){
          markFrame();
          await frame.requestFullscreen();
        } else video.webkitEnterFullscreen();
      }catch{
        if(!fullscreen())restoreFrame();
        status.textContent='Full screen unavailable. You can still watch here.';
      }
    });
    document.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&document.fullscreenElement===frame){
        document.exitFullscreen().catch(()=>{});
      }
    });
    document.addEventListener('fullscreenchange',()=>{
      const full=fullscreen();
      frame.classList.toggle('expanded',full);
      big.setAttribute('aria-label',full?'Exit full screen':'Full screen');
      if(!full)restoreFrame();
      schedule();
    });
  }
  const configObserver=new MutationObserver(schedule);
  configObserver.observe(dialog,{attributes:true,attributeFilter:['open']});
  configObserver.observe(mast,{attributes:true,attributeFilter:['class']});
  // Avoid doing layout work for the film during the WebGL sections.
  let closeBy=!window.IntersectionObserver;
  if(window.IntersectionObserver)new IntersectionObserver(entries=>{
    closeBy=entries[entries.length-1].isIntersecting;
    schedule();
  },{rootMargin:'100px 0px'}).observe(screen);
  addEventListener('scroll',()=>{if(closeBy||seen||active())schedule()},{passive:true});
  addEventListener('resize',schedule);
  addEventListener('pageshow',schedule);
  function leave(){
    cancelAnimationFrame(pending);pending=0;seen=false;
    if(active())stop();
  }
  document.addEventListener('visibilitychange',()=>document.hidden?leave():schedule());
  addEventListener('pagehide',leave);
  controls('cover');drawTime();
  return {
    motion(permitted,available=true){
      const justDisabled=motionOn&&!permitted;
      motionOn=permitted;
      canAuto=motionOn&&!dataSaver&&available;
      if(!available&&!active())controls('error','Film not loaded. Try again or open the MP4.');
      video.loop=canAuto;
      if(justDisabled&&active())stop();
      schedule();
    },
    refresh:schedule
  };
}
