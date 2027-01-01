/* Two byte-for-byte, losslessly packed sections of ignition.glb. No decoder
 * download. Each section is fetched once and reused on WebGL context recovery. */
const retained=new Map();
const cache=(url,load)=>{
  if(!retained.has(url))retained.set(url,load().catch(e=>{retained.delete(url);throw e}));
  return retained.get(url);
};
export async function readPack(buffer){
  const src=new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'));
  const result=await new Response(src).arrayBuffer();
  const raw=new Uint8Array(result), header=new DataView(result);
  if(header.getUint32(0,true)!==0x3143524d||header.getUint32(8,true)!==raw.length)throw Error('Missing section');
  header.setUint32(0,0x46546c67,true);
  const n=header.getUint32(12,true),desc=JSON.parse(new TextDecoder().decode(raw.subarray(20,20+n)));
  // The driver can ask for the chassis while the shell is already live.
  // Break long byte-plane restores into small cooperative slices.
  let temp=new Uint8Array(0), slice=performance.now();
  for(const a of desc.accessors){
    const v=desc.bufferViews[a.bufferView], off=28+n+v.byteOffset, size=v.byteLength, stride=size/a.count;
    if(![2,4,12].includes(stride)||off+size>raw.length)throw Error('Bad vertex data');
    if(temp.length<size)temp=new Uint8Array(size);
    temp.set(raw.subarray(off,off+size));
    let s=0;
    for(let lane=0;lane<stride;lane++){
      let value=0;
      for(let i=off+lane;i<off+size;i+=stride)raw[i]=(value+=temp[s++]);
      if(size>16384&&performance.now()-slice>3.25){
        if(globalThis.scheduler?.yield)await globalThis.scheduler.yield();
        else await new Promise(resolve=>setTimeout(resolve,0));
        slice=performance.now();
      }
    }
  }
  return result;
}

// Only a stalled stream times out. A slow connection that is transferring data
// never loses its place to a fixed timer. An explicit stop cancels pending reads.
let pending=new Set();
export function cancelDownloads(){
  for(const job of pending)job.abort();
}
async function request(url,priority,onProgress){
  const job=new AbortController();
  pending.add(job);
  let timer;
  function watch(){
    clearTimeout(timer);
    timer=setTimeout(()=>job.abort(),45000);
  }
  try{
    watch();
    const response=await fetch(url,{signal:job.signal,priority});
    if(!response.ok)throw Error('Unavailable: '+url);
    if(!response.body)return await response.arrayBuffer();
    const size=Number(response.headers.get('content-length'));
    const parts=[],reader=response.body.getReader();
    let total=0;
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      watch();parts.push(value);total+=value.byteLength;
      if(size>0)onProgress?.(Math.min(.99,total/size));
    }
    const joined=new Uint8Array(total);
    let offset=0;
    for(const part of parts){joined.set(part,offset);offset+=part.length}
    return joined.buffer;
  }finally{clearTimeout(timer);pending.delete(job)}
}
export function file(url,priority='auto',onProgress){
  return cache(url,async()=>await request(url,priority,onProgress));
}
export function model(detail=false,onProgress,priority='auto'){
  if(!('DecompressionStream' in window))return file('assets/models/ignition.glb',priority,onProgress);
  const url='assets/models/'+(detail?'assembly':'shell')+'.bin';
  return cache(url,async()=>readPack(await request(url,priority,onProgress)));
}
export function lightProbe(large,priority='auto'){
  return textureSource(large?'pit':'pit-small',priority);
}
export async function textureSource(name,priority='auto'){
  const ext=name==='contact'?'png':'jpg';
  const url='assets/studio/'+name+'.'+ext;
  return cache(url,async()=>{
    const result=await request(url,priority);
    return new Blob([result],{type:ext==='png'?'image/png':'image/jpeg'});
  }).then(async blob=>{
    if('createImageBitmap' in window){
      try{return await createImageBitmap(blob)}catch{}
    }
    // img fallback never uses a blob: URL in the draft's restrictive CSP.
    const img=new Image();
    const data=await new Promise((resolve,reject)=>{
      const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(blob);
    });
    img.src=data;await img.decode();return img;
  }).catch(e=>{
    // A 200 response with undecodable bytes must not poison manual retries.
    retained.delete(url);
    throw e;
  });
}
