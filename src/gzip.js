// Bounded fallback for the project's single-member gzip meshes. Runs only
// on browsers without native gzip streams. No WebAssembly or remote decoder.
const crcTable=new Uint32Array(256);
for(let i=0;i<256;i++){
  let x=i;
  for(let k=0;k<8;k++)x=(x>>>1)^((x&1)?0xedb88320:0);
  crcTable[i]=x;
}
function bad(){throw Error('Invalid compressed 3D file')}
function codebook(lengths){
  const depth=Math.max(...lengths);
  if(!depth)return null;
  if(depth>15)bad();
  const count=new Uint16Array(16),first=new Uint16Array(16);
  const table=new Int32Array(1<<depth);
  for(const len of lengths)if(len)count[len]++;
  for(let n=1;n<=depth;n++){
    const code=(first[n-1]+count[n-1])*2;
    if(code+count[n]>1<<n)bad();
    first[n]=code;
  }
  for(let symbol=0;symbol<lengths.length;symbol++){
    const length=lengths[symbol];
    if(!length)continue;
    let x=first[length]++,rev=0;
    for(let i=0;i<length;i++){rev=rev*2+(x&1);x>>>=1}
    for(let j=rev;j<table.length;j+=1<<length)table[j]=(symbol<<4)|length;
  }
  return table;
}
const fixed=codebook(Array.from({length:288},(_,i)=>i<144?8:i<256?9:i<280?7:8));
const distance=codebook(new Uint8Array(32).fill(5));
const order=[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15];
const lengths=[3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258];
export async function localGunzip(buffer,limit,signal){
  const src=new Uint8Array(buffer),footer=src.length-8,view=new DataView(buffer);
  if(footer<12||src[0]!==31||src[1]!==139||src[2]!==8||src[3]!==0)bad();
  const size=view.getUint32(footer+4,true);
  if(!size||size>limit)bad();
  const out=new Uint8Array(size);
  let cursor=80,end=0,next=0,clock=performance.now();
  function peek(){const i=cursor>>>3;return (src[i]|(src[i+1]<<8)|(src[i+2]<<16))>>>(cursor&7)}
  function take(n){
    const result=peek()&((1<<n)-1);
    cursor+=n;
    if(cursor>footer*8)bad();
    return result;
  }
  function symbol(book){
    if(!book)bad();
    const entry=book[peek()&(book.length-1)];
    cursor+=entry&15;
    if(!entry||cursor>footer*8)bad();
    return entry>>>4;
  }
  function trees(){
    const l=257+take(5),d=1+take(5),c=4+take(4);
    if(l>286)bad();
    const runs=new Uint8Array(19),sizes=[];
    for(let i=0;i<c;i++)runs[order[i]]=take(3);
    const repeats=codebook(runs);
    while(sizes.length<l+d){
      const x=symbol(repeats);
      if(x<16){sizes.push(x);continue}
      if(x===16&&!sizes.length)bad();
      let n=x===16?3+take(2):x===17?3+take(3):11+take(7);
      const last=x===16?sizes[sizes.length-1]:0;
      while(n--)sizes.push(last);
    }
    if(sizes.length!==l+d||!sizes[256])bad();
    return [codebook(sizes.slice(0,l)),codebook(sizes.slice(l))];
  }
  async function pause(){
    if(signal?.aborted)throw new DOMException('Stopped','AbortError');
    if(performance.now()-clock<6)return;
    await new Promise(ok=>setTimeout(ok,0));
    clock=performance.now();
  }
  let last;
  do{
    last=take(1);
    const type=take(2);
    if(type===3)bad();
    if(type===0){
      cursor=(cursor+7)&~7;
      const n=take(16);
      if((n^take(16))!==65535||end+n>size||cursor+n*8>footer*8)bad();
      out.set(src.subarray(cursor>>>3,(cursor>>>3)+n),end);
      cursor+=n*8;end+=n;
      await pause();continue;
    }
    const [lit,dist]=type===1?[fixed,distance]:trees();
    for(;;){
      if(end>=next){await pause();next=end+65536}
      const x=symbol(lit);
      if(x===256)break;
      if(end>=size||x>285)bad();
      if(x<256){out[end++]=x;continue}
      const i=x-257;
      let n=lengths[i]+(i===28||i<8?0:take((i>>2)-1));
      const j=symbol(dist),extra=(j>>1)-1;
      if(j>29)bad();
      const offset=j<4?j+1:1+((2+(j&1))<<extra)+take(extra);
      if(offset>end||end+n>size)bad();
      while(n--){out[end]=out[end-offset];end++}
    }
  }while(!last);
  if(end!==size||Math.ceil(cursor/8)!==footer)bad();
  let crc=-1;
  for(let i=0;i<size;i++){
    if(!(i&262143))await pause();
    crc=crcTable[(crc^out[i])&255]^(crc>>>8);
  }
  if((~crc>>>0)!==view.getUint32(footer,true))bad();
  return out.buffer;
}
