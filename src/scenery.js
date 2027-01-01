/* One indexed mesh per room. Positions, surface normals and local skylight
 * visibility are sampled offline, never recalculated during an orbit. */
import {file} from './transport.js';

export async function unpack(data){
  const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'));
  const raw=new Uint8Array(await new Response(stream).arrayBuffer());
  if(raw.length<20)throw Error('Missing pit header');
  const header=new DataView(raw.buffer);
  const nv=header.getUint32(4,true),ni=header.getUint32(8,true);
  const length=header.getUint32(12,true),groups=header.getUint32(16,true);
  if(header.getUint32(0,true)!==0x34544950||ni%3||!nv||!groups||
    nv*20+ni*4+length+groups*32!==raw.length-20)throw Error('Invalid pit geometry');
  let cursor=20,offset=0;
  const regions=new Float32Array(groups*8);
  for(let j=0;j<groups*8;j+=8){
    for(let i=j;i<j+6;i++,cursor+=4){
      const f=header.getFloat32(cursor,true);
      if(!Number.isFinite(f))throw Error('Invalid region');
      regions[i]=f;
    }
    const first=header.getUint32(cursor,true),size=header.getUint32(cursor+4,true);
    if(first!==offset||!size||size%3)throw Error('Bad cluster range');
    regions[j+6]=first;regions[j+7]=size;
    offset+=size;cursor+=8;
  }
  if(offset!==ni)throw Error('Incomplete region index');
  // Cooperatively unshuffle the packed attributes on slower phones. One
  // column is independent of the next. No large main-thread decode task
  // should delay a gesture on a model that is already interactive.
  let slice=performance.now();
  async function reverse(n,stride){
    const bytes=new Uint8Array(n*stride);
    for(let k=0;k<stride;k++){
      let delta=0;
      for(let i=k;i<bytes.length;i+=stride)bytes[i]=(delta+=raw[cursor++]);
      if(performance.now()-slice>3.25){
        if(globalThis.scheduler?.yield)await globalThis.scheduler.yield();
        else await new Promise(resolve=>setTimeout(resolve,0));
        slice=performance.now();
      }
    }
    return bytes;
  }
  const surface=await reverse(nv,20),index=await reverse(ni,4);
  return {surface,index,count:ni,regions,lighting:raw.subarray(cursor)};
}
export async function loadSpace(name){
  const data=await unpack(await file('assets/models/'+name+'.bin','low'));
  // A missing bitmap decoder must not discard the 3D parts themselves.
  if(data.lighting.length&&typeof createImageBitmap==='function'){
    const baked=new Blob([data.lighting],{type:'image/jpeg'});
    data.light=await createImageBitmap(baked).catch(()=>null);
  }
  return data;
}
// Signed support of each cluster against the shifted screen planes.
// The quantised boxes include all vertices and a conservative edge guard,
// so an object never crosses a drawn pixel while its cluster is hidden.
export function selectRegions({axes,eye,zoom,shift,explode},data,counts,offsets){
  const x=eye[0]*(explode?.805:1),y=eye[1]*(explode?.805:1),z=explode?6.683+.764*eye[2]:eye[2];
  const x0=1.014+shift[0],x1=1.014-shift[0],y0=1.014+shift[1],y1=1.014-shift[1];
  let written=0;
  const total=data.length;
  for(let j=0;j<total;j+=8){
    const u=data[j]-x,v=data[j+1]-y,w=data[j+2]-z;
    const X=data[j+3],Y=data[j+4],Z=data[j+5];
    const f=u*axes[6]+v*axes[7]+w*axes[8];
    const depth=Math.abs(axes[6])*X+Math.abs(axes[7])*Y+Math.abs(axes[8])*Z;
    if(f+depth<(explode?.15:.19))continue;
    const h=(u*axes[0]+v*axes[1]+w*axes[2])*zoom[0];
    const dx=(Math.abs(axes[0])*X+Math.abs(axes[1])*Y+Math.abs(axes[2])*Z)*zoom[0];
    if(h+f*x0+dx+Math.abs(x0)*depth<0||-h+f*x1+dx+Math.abs(x1)*depth<0)continue;
    const k=(u*axes[3]+v*axes[4]+w*axes[5])*zoom[1];
    const dy=(Math.abs(axes[3])*X+Math.abs(axes[4])*Y+Math.abs(axes[5])*Z)*zoom[1];
    if(k+f*y0+dy+Math.abs(y0)*depth<0||-k+f*y1+dy+Math.abs(y1)*depth<0)continue;
    const bytes=data[j+6]*4;
    if(written&&offsets[written-1]+4*counts[written-1]===bytes){
      counts[written-1]+=data[j+7];
    }else{
      offsets[written]=bytes;counts[written]=data[j+7];written++;
    }
  }
  return written;
}
export function uploadSpace(gl,{surface,index,regions,light}){
  const vao=gl.createVertexArray();
  gl.bindVertexArray(vao);
  function bind(kind,bytes){
    const buffer=gl.createBuffer();
    gl.bindBuffer(kind,buffer);gl.bufferData(kind,bytes,gl.STATIC_DRAW);
  }
  bind(gl.ARRAY_BUFFER,surface);
  bind(gl.ELEMENT_ARRAY_BUFFER,index);
  const layout=[[3,gl.SHORT,false,0],[4,gl.BYTE,true,8],
    [4,gl.UNSIGNED_BYTE,false,12],[2,gl.UNSIGNED_BYTE,false,6],[2,gl.UNSIGNED_SHORT,true,16]];
  layout.forEach(([n,type,norm,offset],i)=>{
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i,n,type,norm,20,offset);
  });
  gl.bindVertexArray(null);
  const map=gl.createTexture();
  gl.activeTexture(gl.TEXTURE7);
  gl.bindTexture(gl.TEXTURE_2D,map);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  if(light){
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,light);
    light.close?.();
  }else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,255]));
  const ranges=regions.length/8;
  const counts=new Int32Array(ranges),offsets=new Int32Array(ranges);
  const batch=gl.getExtension('WEBGL_multi_draw');
  const baked=!!light;
  return (uniforms,state)=>{
    const n=selectRegions(state,regions,counts,offsets);
    if(!n)return;
    gl.uniform1i(uniforms.paintMap,7);
    gl.uniform1f(uniforms.hasLight,baked?1:0);
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D,map);
    gl.bindVertexArray(vao);
    if(batch&&n>1){
      batch.multiDrawElementsWEBGL(gl.TRIANGLES,counts,0,gl.UNSIGNED_INT,offsets,0,n);
    }else for(let i=0;i<n;i++)gl.drawElements(gl.TRIANGLES,counts[i],gl.UNSIGNED_INT,offsets[i]);
    gl.bindVertexArray(null);
  };
}
