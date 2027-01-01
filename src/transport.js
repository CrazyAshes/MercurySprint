// Requests are shared for this document only. Store the compressed bytes,
// not GPU objects. A corrupt response must never poison an explicit retry.
const retained=new Map(), rejected=new Set();
export function forget(url){retained.delete(url);rejected.add(url)}
export function releaseBytes(url){retained.delete(url)}
export function guard(signal){
  if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
}
export function problem(code,detail='',url=''){
  return Object.assign(new Error(detail||code),{code,asset:url});
}
export async function pause(signal){
  guard(signal);
  if(globalThis.scheduler?.yield)await globalThis.scheduler.yield();
  else await new Promise(resolve=>setTimeout(resolve,0));
  guard(signal);
}
export function bounded(promise,ms,signal,code='timed-out'){
  return new Promise((ok,fail)=>{
    let timer;
    const off=()=>{clearTimeout(timer);signal?.removeEventListener('abort',cancel)};
    const cancel=()=>{off();fail(new DOMException('Cancelled','AbortError'))};
    timer=setTimeout(()=>{off();fail(problem(code))},ms);
    signal?.addEventListener('abort',cancel,{once:true});
    if(signal?.aborted)cancel();
    promise.then(v=>{off();ok(v)},e=>{off();fail(e)});
  });
}
// A background tab can have a suspended animation clock. Wait for the
// foreground to test presentation, while permitting an explicit cancellation.
export function nextFrame(signal){
  guard(signal);
  return new Promise((resolve,reject)=>{
    let timer=0,frame=0;
    function stop(){
      clearTimeout(timer);cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange',watch);
      signal.removeEventListener('abort',cancel);
    }
    function cancel(){stop();reject(new DOMException('Cancelled','AbortError'))}
    function watch(){
      clearTimeout(timer);cancelAnimationFrame(frame);
      if(document.hidden)return;
      timer=setTimeout(()=>{stop();reject(problem('layout'))},12000);
      frame=requestAnimationFrame(()=>{stop();resolve()});
    }
    document.addEventListener('visibilitychange',watch);
    signal.addEventListener('abort',cancel,{once:true});
    watch();
  });
}
async function request(url,{signal,progress,priority='auto'}){
  const job=new AbortController();
  const cancel=()=>job.abort();
  let timer,stalled=false;
  function watch(){
    clearTimeout(timer);
    timer=setTimeout(()=>{stalled=true;job.abort()},25000);
  }
  guard(signal);
  signal?.addEventListener('abort',cancel,{once:true});
  try{
    watch();
    const response=await fetch(url,{signal:job.signal,priority,mode:'same-origin',
      cache:rejected.has(url)?'reload':'default'});
    if(!response.ok)throw problem('http','HTTP '+response.status,url);
    if(/(?:text\/html|application\/xhtml\+xml)/i.test(response.headers.get('content-type')||'')){
      job.abort();throw problem('html','HTML in place of a file',url);
    }
    const expected=response.headers.get('content-encoding')?0:Number(response.headers.get('content-length'))||0;
    const limit=url.endsWith('.bin')?32*1024*1024:12*1024*1024;
    if(expected>limit)throw problem('size','File is too large',url);
    let result;
    if(!response.body?.getReader)result=await response.arrayBuffer();
    else{
      const reader=response.body.getReader();
      let bytes=expected?new Uint8Array(expected):null;
      const chunks=[];
      let total=0;
      for(;;){
        const {done,value}=await reader.read();
        if(done)break;
        if(!value.byteLength)continue;
        watch();guard(signal);
        if(total+value.length>(expected||limit)){job.abort();throw problem('size','Inconsistent length',url)}
        if(bytes)bytes.set(value,total);else chunks.push(value);
        total+=value.length;
        progress?.(total,expected);
      }
      if(bytes&&total!==expected)throw problem('size','Incomplete transfer',url);
      if(!bytes){
        bytes=new Uint8Array(total);
        let start=0;
        for(const chunk of chunks){bytes.set(chunk,start);start+=chunk.byteLength}
      }
      result=bytes.buffer;
    }
    guard(signal);
    if(!result.byteLength||result.byteLength>limit||expected&&expected!==result.byteLength)
      throw problem('size','Unexpected file length',url);
    if(/^\s*<(?:!doctype\s+html|html[\s>])/i.test(new TextDecoder().decode(result.slice(0,128))))
      throw problem('html','HTML in place of a file',url);
    progress?.(result.byteLength,result.byteLength);
    rejected.delete(url);
    return result;
  }catch(e){
    guard(signal);
    if(stalled)throw problem('stalled','No data for 25 seconds',url);
    if(e.asset)throw e;
    throw problem('network','The transfer was interrupted',url);
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel)}
}
export async function file(url,options={}){
  guard(options.signal);
  const saved=retained.get(url);
  if(saved){
    options.progress?.(saved.byteLength,saved.byteLength);
    return saved;
  }
  try{
    const value=await request(url,options);
    guard(options.signal);
    retained.set(url,value);
    return value;
  }catch(e){
    if(!options.signal?.aborted)rejected.add(url);
    throw e;
  }
}

// A server may have already inflated a .bin via Content-Encoding: gzip.
// Otherwise prefer native streams, with a local, bounded decoder as backup.
export async function expand(buffer,magic,signal){
  guard(signal);
  if(ArrayBuffer.isView(buffer))buffer=buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength);
  if(buffer.byteLength<20)throw Error('Missing header');
  const h=new DataView(buffer),limit=32*1024*1024;
  if(h.getUint32(0,true)===magic){
    if(buffer.byteLength>limit)throw Error('Mesh too large');
    return buffer.slice(0);
  }
  const n=h.getUint32(buffer.byteLength-4,true);
  if(h.getUint16(0,true)!==0x8b1f||n<20||n>limit)throw Error('Wrong mesh format');
  if(typeof DecompressionStream==='function'&&typeof Blob.prototype.stream==='function'){
    let stream;
    try{stream=new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))}catch{}
    if(stream){
      const reader=stream.getReader();
      try{
        const result=new Uint8Array(n);
        let offset=0;
        for(;;){
          const {done,value}=await reader.read();
          guard(signal);
          if(done)break;
          if(offset+value.length>n)throw Error('Mesh size mismatch');
          result.set(value,offset);offset+=value.length;
        }
        if(offset!==n)throw Error('Truncated mesh');
        return result.buffer;
      }catch{
        reader.cancel().catch(()=>{});
        guard(signal);
        // Some browsers expose the constructor but fail on the first read.
        // The fallback independently checks the member length and checksum.
      }
    }
  }
  const {localGunzip}=await import('./gzip.js');
  return localGunzip(buffer,limit,signal);
}
export async function readPack(buffer,signal){
  const result=await expand(buffer,0x3143524d,signal);
  const raw=new Uint8Array(result),header=new DataView(result);
  if(header.getUint32(0,true)!==0x3143524d||header.getUint32(8,true)!==raw.length)throw Error('Missing section');
  header.setUint32(0,0x46546c67,true);
  const n=header.getUint32(12,true);
  if(n>result.byteLength-28)throw Error('Incomplete model');
  const desc=JSON.parse(new TextDecoder().decode(raw.subarray(20,20+n)));
  let temp=new Uint8Array(0),slice=performance.now();
  for(const a of desc.accessors){
    const v=desc.bufferViews[a.bufferView],off=28+n+v.byteOffset,size=v.byteLength,stride=size/a.count;
    if(![2,4,12].includes(stride)||!Number.isInteger(off)||off<28+n||off+size>raw.length)throw Error('Bad vertex data');
    if(temp.length<size)temp=new Uint8Array(size);
    temp.set(raw.subarray(off,off+size));
    let s=0;
    for(let lane=0;lane<stride;lane++){
      let value=0;
      for(let i=off+lane;i<off+size;i+=stride)raw[i]=(value+=temp[s++]);
      if(size>16384&&performance.now()-slice>4){
        await pause(signal);slice=performance.now();
      }
    }
  }
  return result;
}
export async function decoded(image,url,signal){
  guard(signal);
  image.decoding='async';
  image.src=url;
  if(image.decode)await bounded(image.decode(),15000,signal,'image');
  else if(!image.complete)await bounded(new Promise((ok,fail)=>{
    image.onload=ok;image.onerror=fail;
  }),15000,signal,'image');
  if(!image.naturalWidth||!image.naturalHeight)throw problem('image');
  return image;
}
export async function bitmap(blob,limit,signal){
  let source;
  if(typeof createImageBitmap==='function'){
    try{source=await bounded(createImageBitmap(blob),15000,signal,'texture')}catch{guard(signal)}
  }
  if(!source){
    const uri=URL.createObjectURL(blob);
    try{source=await decoded(new Image(),uri,signal)}finally{URL.revokeObjectURL(uri)}
  }
  const ratio=limit/Math.max(source.width,source.height);
  if(!(source.width>0&&source.height>0))throw problem('texture');
  if(ratio>=1)return source;
  // Preserve UVs on WebGL 2 devices with a 2048-pixel texture limit.
  const target=document.createElement('canvas');
  target.width=Math.max(1,Math.floor(source.width*ratio));
  target.height=Math.max(1,Math.floor(source.height*ratio));
  const ctx=target.getContext('2d');
  if(!ctx)throw problem('texture');
  ctx.drawImage(source,0,0,target.width,target.height);
  source.close?.();
  return target;
}

