import {frameInfo} from './frame-info.js';
import {file,forget,releaseBytes,guard,problem,decoded,bounded} from './transport.js';

// Keep compressed, same-origin media URLs for the life of this document.
// Unused alternate views can release their decoded pixel buffers immediately.
const prepared=new Map();
const mime={jpg:'image/jpeg',svg:'image/svg+xml',webp:'image/webp',mp4:'video/mp4'};
const still=name=>'assets/studio/'+name+'.webp';
export const readyURL=url=>prepared.get(url)?.src||url;
export function dropMedia(url){
  const hit=prepared.get(url);
  if(hit)URL.revokeObjectURL(hit.src);
  prepared.delete(url);forget(url);
}
async function content(url,signal,progress,validate){
  const hit=prepared.get(url);
  if(hit){progress?.(hit.size,hit.size);return hit.src}
  const data=await file(url,{signal,progress});
  const src=URL.createObjectURL(new Blob([data],{type:mime[url.split('.').pop()]}));
  try{
    await validate(src);
    guard(signal);
    prepared.set(url,{src,size:data.byteLength});
    releaseBytes(url);
    return src;
  }catch(e){
    URL.revokeObjectURL(src);
    if(!signal?.aborted)forget(url);
    throw e;
  }
}
export async function warmImage(url,img,signal,progress){
  let applied=false;
  try{
    const src=await content(url,signal,progress,async ref=>{
      const target=img||new Image();
      await decoded(target,ref,signal);
      if(!img)target.removeAttribute('src');
      else applied=true;
    });
    guard(signal);
    if(img){
      if(!applied&&(img.src!==src||!img.complete||!img.naturalWidth))
        await decoded(img,src,signal);
      img.classList.remove('unavailable');
      img.parentElement?.removeAttribute('data-no-photo');
    }
    return src;
  }catch(e){
    guard(signal);
    if(img){
      img.classList.add('unavailable');
      img.removeAttribute('src');
      img.parentElement?.setAttribute('data-no-photo','');
    }
    if(e.asset)throw e;
    throw problem('image','Image could not be decoded',url);
  }
}
async function firstFrame(video,src,signal){
  const check=()=>{
    if(signal.aborted||video.error)throw problem('film');
    return video.readyState>=2&&video.videoWidth>0&&video.videoHeight>0&&Number.isFinite(video.duration);
  };
  let ready,error;
  try{
    await bounded(new Promise((ok,fail)=>{
      error=()=>fail(problem('film'));
      ready=()=>{try{if(check())ok()}catch(e){fail(e)}};
      video.addEventListener('loadeddata',ready);
      video.addEventListener('canplay',ready);
      video.addEventListener('error',error);
      video.pause();video.muted=true;video.preload='auto';
      video.src=src;video.load();ready();
    }),16000,signal,'film');
    // loadeddata means a decoded frame, not merely headers or duration.
    if(!check())throw problem('film');
  }catch(e){
    if(video.getAttribute('src')===src){video.removeAttribute('src');video.load()}
    throw e;
  }finally{
    video.removeEventListener('loadeddata',ready);
    video.removeEventListener('canplay',ready);
    video.removeEventListener('error',error);
  }
}
export function mediaFiles(full){
  const tasks=[];
  function picture(url,group,img){
    tasks.push({url,group,kind:'image',load:(signal,progress)=>warmImage(url,img,signal,progress)});
  }
  const narrow=matchMedia('(max-aspect-ratio: 11/10)').matches?'-narrow':'';
  const initial=['hero'+narrow,'lift-1'+narrow,'study-2025'];
  initial.forEach(name=>picture(still(name),'Still views'));
  for(const img of document.querySelectorAll('img[data-file]')){
    const group=img.closest('.screen')?'Film poster':img.closest('.tile')?'Gallery':'Engineering story';
    picture(img.dataset.file,group,img);
  }
  if(full){
    const video=document.getElementById('film-player');
    const url=document.getElementById('film-direct').getAttribute('href');
    tasks.push({url,kind:'film',group:'Concept film',async load(signal,progress){
      try{
        const src=await content(url,signal,progress,ref=>firstFrame(video,ref,signal));
        if(video.src!==src||video.readyState<2)await firstFrame(video,src,signal);
      }catch(e){
        guard(signal);
        if(e.asset)throw e;
        dropMedia(url);throw problem('film','Cannot decode the film',url);
      }
    }});
    for(const name of Object.keys(frameInfo))if(!initial.includes(name))picture(still(name),'Still views');
  }
  return tasks;
}
