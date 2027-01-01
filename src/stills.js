import {readyURL} from './media.js';
import {decoded} from './transport.js';
/* A request is provisional until its image is decoded. Commit one coherent
 * frame, caption and pressed state. Ignore stale completions, including errors.
 * Cache decoded elements while switching, without relying on HTTP cache headers. */
export function frameQueue(){
  const frames=new Map();
  let generation=0,pending='',busy=null;
  function clear(){
    generation++;
    pending='';
    busy?.removeAttribute('aria-busy');
    busy=null;
  }
  function obtain(url){
    if(!frames.has(url)){
      const image=new Image();
      image.fetchPriority='high';
      image.decoding='async';
      const decoding=decoded(image,readyURL(url)).then(()=>{
        if(!image.naturalWidth)throw Error('No image');
        return image;
      }).catch(e=>{frames.delete(url);throw e});
      frames.set(url,decoding);
    }
    return frames.get(url);
  }
  async function show(url,button,begin,commit,fail){
    if(pending===url)return;
    clear();pending=url;
    const n=generation;
    busy=button;busy?.setAttribute('aria-busy','true');
    begin();
    let image;
    try{image=await obtain(url)}
    catch{
      if(n===generation){clear();fail()}
      return;
    }
    if(n!==generation)return;
    clear();commit(image);
  }
  function track(img){
    if(!img.getAttribute('src'))return;
    const url=img.getAttribute('src');
    const decoding=img.decode().then(()=>img).catch(e=>{frames.delete(url);throw e});
    decoding.catch(()=>{});frames.set(url,decoding);
  }
  return {track,show,clear,wait:()=>frames.get(pending)?.catch(()=>{}),get pending(){return pending}};
}
