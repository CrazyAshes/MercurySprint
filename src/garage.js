/* One WebGL2 context. The garage and lift share the same buffers.
 * Resolve the small mirror, the solids, the surroundings and the remaining floor.
 * Nothing runs on a timer while the frame is at rest.
 */
import {pause,guard,problem} from './transport.js';
import {vehicleFiles,freeSources,discardPasses} from './vehicle-files.js';
import {uploadSpace} from './scenery.js';
const kind = {Alloy:1, Flare:2, 'Flare dark':2, Glazing:3, Arc:4, Brake:4,
  'Tail lens':4, Ink:5, 'Window silk':5, Slick:6, Honeycomb:7, Carbon:8, 'Door glass':9, Dish:10, Polished:11, Raw:11, Tungsten:11,
  'Anodized alu':11, 'Radio alloy':11, 'Anodized grey':11, 'Bench aluminium':11, Signal:15,
  'Cut aluminium':11,'Satin nickel':11,'Motor endbell':11,'Armature copper':11,'Anodised mandarin':11,'Black phosphate':16,
  'Diamond grip':17,'Resting LCD':18,'Transmitter glass':18,'Tray inlay':19,'Laminated birch':20,'Birch veneer':20, 'Radio composite':12, 'Wing print':13, Lettering:14};
export const colors = {
  next:[[.536,.576,.62],[1,.067,.004]],
  '2025':[[.026,.24,.125],[1,.55,.068]],
  '2026':[[.027,.151,.582],[1,1,1]]
};
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const radians=Math.PI/180;
// Keep fallback choices explicit. A two-core laptop still gets a real car.
export function graphics(canvas,conservative=false){
  const pref={alpha:false,antialias:true,depth:true,preserveDrawingBuffer:false,
    powerPreference:conservative?'low-power':'high-performance'};
  let gl=null;
  for(const settings of [pref,{alpha:false,antialias:false,depth:true}]){
    try{gl=canvas.getContext('webgl2',settings)}catch{}
    if(gl)break;
  }
  if(!gl)throw problem('no-gl');
  if(gl.isContextLost())throw problem('lost');
  const textureLimit=gl.getParameter(gl.MAX_TEXTURE_SIZE);
  const port=gl.getParameter(gl.MAX_VIEWPORT_DIMS);
  const maxSize=Math.min(textureLimit,gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),port[0],port[1]);
  if(!(maxSize>=1024)||gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS)<8)throw problem('device');
  const lean=conservative||maxSize<2688;
  return {gl,maxSize,limit:Math.min(textureLimit,lean?2048:4096),lean};
}
function inventory(gl){
  const resources=[];
  function own(kind){
    const value=gl['create'+kind]();
    if(!value)throw problem('memory');
    resources.push([kind,value]);
    return value;
  }
  function dispose(){
    if(!gl.isContextLost()){
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindVertexArray(null);
      gl.bindRenderbuffer(gl.RENDERBUFFER,null);gl.useProgram(null);
      for(const [kind,value] of resources)gl['delete'+kind](value);
    }
    resources.length=0;
  }
  return {own,dispose};
}
// Submit all shader pairs before waiting on their links. Where possible,
// let the driver compile off-thread while the loading screen stays usable.
async function programs(gl,own,files,signal){
  const lighting=files['lighting.frag'];
  const parallel=gl.getExtension('KHR_parallel_shader_compile');
  const rows=[['car.vert','car.frag'],['frame.vert','pit.frag'],['paddock.vert','paddock.frag']].map(pair=>{
    const p=own('Program');
    for(let i=0;i<2;i++){
      const shader=gl.createShader(i===0?gl.VERTEX_SHADER:gl.FRAGMENT_SHADER);
      if(!shader)throw problem('memory');
      gl.shaderSource(shader,files[pair[i]].replace('// @lighting',lighting));
      gl.compileShader(shader);gl.attachShader(p,shader);gl.deleteShader(shader);
    }
    gl.linkProgram(p);
    return {p,pair};
  });
  const begin=performance.now();
  gl.flush();
  if(parallel)while(rows.some(row=>!gl.getProgramParameter(row.p,parallel.COMPLETION_STATUS_KHR))){
    guard(signal);
    if(gl.isContextLost())throw problem('lost');
    if(performance.now()-begin>25000)throw problem('shader-time');
    await new Promise(ok=>setTimeout(ok,12));
  }
  guard(signal);
  return rows.map(({p,pair})=>{
    if(!gl.getProgramParameter(p,gl.LINK_STATUS)){
      if(gl.isContextLost())throw problem('lost');
      const shaders=gl.getAttachedShaders(p)||[];
      const failed=shaders.find(s=>!gl.getShaderParameter(s,gl.COMPILE_STATUS));
      const vertex=failed&&gl.getShaderParameter(failed,gl.SHADER_TYPE)===gl.VERTEX_SHADER;
      discardPasses();
      throw problem('compile','Graphics program could not link','src/'+pair[vertex?0:1]);
    }
    const u={};
    const count=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);
    for(let i=0;i<count;i++){
      const {name}=gl.getActiveUniform(p,i);
      u[name]=gl.getUniformLocation(p,name);
    }
    gl.useProgram(p);
    for(const [key,slot] of Object.entries({environment:0,grainTex:1,reflection:2,wearMap:4,contactMap:5})){
      if(u[key]!=null)gl.uniform1i(u[key],slot);
    }
    return {p,u};
  });
}

function texture(gl,unit,own,repeat=false){
  const t=own('Texture');
  gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,unit>=2?gl.CLAMP_TO_EDGE:gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  return t;
}
function loadLight(gl,img){
  gl.activeTexture(gl.TEXTURE0);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
  gl.generateMipmap(gl.TEXTURE_2D);
  img.close?.();
}
function workshop(gl,img,own){
  texture(gl,0,own);loadLight(gl,img);
  texture(gl,1,own,true);
  let x=117;
  const grit=new Uint8Array(512*512*4);
  for(let i=0;i<grit.length;i++){
    x^=x<<13; x^=x>>>17; x^=x<<5;
    grit[i]=x&255;
  }
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,512,512,0,gl.RGBA,gl.UNSIGNED_BYTE,grit);
  gl.generateMipmap(gl.TEXTURE_2D);
}

// A small reader specific to the static, pre-transformed asset in model/glb.py.
// Zero-copy buffer views preserve the authored normals and baked occlusion.
async function geometry(gl,buffer,detail,own,signal){
  let since=performance.now();
  const view=new DataView(buffer);
  if(view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2||
    view.getUint32(8,true)!==buffer.byteLength)throw Error('Incomplete concept file');
  const size=view.getUint32(12,true);
  const gltf=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,size)));
  if(gltf.nodes.some(n=>n.matrix||n.translation||n.rotation||n.scale||n.children))
    throw Error('Export with transforms applied');
  // Retain the original deterministic 1/16-unit fit samples without
  // allocating an array or iterating a Map at every incoming vertex.
  function envelope(){
    const offsets=new Uint16Array(10000), region=new Float32Array(40000);
    let used=0;
    return {
      put(id,x,y,z){
        if(id<0||id>=offsets.length)throw Error('Model outside the reference frame');
        let n=offsets[id];
        if(!n){
          offsets[id]=used+1;region[used]=x;region[used+1]=y;
          region[used+2]=z;region[used+3]=z;used+=4;
        }else{
          region[n+1]=Math.min(z,region[n+1]);region[n+2]=Math.max(z,region[n+2]);
        }
      },
      finish:()=>region.slice(0,used)
    };
  }
  const groups=[],extent=envelope(),deck=envelope();
  const kits={Radio:[5.61,.104],Spares:[-.574,3.23],Drivers:[-3.27,.097]};
  const bind=(target,index)=>{
    const acc=gltf.accessors[index],b=gltf.bufferViews[acc.bufferView];
    const start=28+size+(b.byteOffset||0);
    if(acc.byteOffset||b.byteStride||b.target!==target)throw Error('Unexpected buffer format');
    const source=own('Buffer');
    gl.bindBuffer(target,source);
    gl.bufferData(target,new Uint8Array(buffer,start,b.byteLength),gl.STATIC_DRAW);
    return {...acc,start};
  };
  // A mesh can contain many finishes. Keep file order, but submit the
  // shared transform, opacity and assembly state only once per mesh.
  for(const mesh of gltf.meshes){
    const batches=[];
    groups.push({name:mesh.name,kit:!!kits[mesh.name],batches});
    for(const q of mesh.primitives){
      if(performance.now()-since>5){await pause(signal);since=performance.now()}
      const vao=own('VertexArray');gl.bindVertexArray(vao);
      for(const [slot,key] of ['POSITION','NORMAL','COLOR_0','COLOR_1'].entries()){
        if(slot===3&&q.attributes[key]===undefined){gl.vertexAttrib4f(3,1,1,1,1);continue}
        const acc=bind(gl.ARRAY_BUFFER,q.attributes[key]);
        gl.enableVertexAttribArray(slot);
        gl.vertexAttribPointer(slot,slot>=2?4:3,acc.componentType,!!acc.normalized,0,0);
        if(slot===0&&!kits[mesh.name]&&mesh.name!=='Bench'){
          const p=new Float32Array(buffer,acc.start,acc.count*3);
          const chassis=mesh.name!=='Shell';
          for(let i=0;i<p.length;i+=3){
            const x=p[i],y=-p[i+2],z=p[i+1];
            const id=Math.floor((x+3)*16)*100+Math.floor((y+2)*16);
            extent.put(id,x,y,z);
            if(chassis)deck.put(id,x,y,z);
          }
        }
      }
      const idx=bind(gl.ELEMENT_ARRAY_BUFFER,q.indices);
      const material=gltf.materials[q.material];
      const m=material.pbrMetallicRoughness;
      const f=kind[material.name]||0;
      batches.push({vao,count:idx.count,mode:idx.componentType,
        finish:f, color:new Float32Array(m.baseColorFactor.slice(0,3)),
        props:new Float32Array([m.metallicFactor,m.roughnessFactor,material.emissiveFactor?2.1:.075,
          material.name==='Flare dark'?.43:1])});
    }
  }
  gl.bindVertexArray(null);
  if(!groups.some(q=>q.batches.length&&q.name===(detail?'Chassis':'Shell')))
    throw problem('model','Missing bodywork','assets/models/'+(detail?'assembly':'shell')+'.bin');
  return {groups,bounds:extent.finish(),deck:deck.finish()};
}
function rig(bounds,angle,elevation,w,h,{center=.442,fill=.78,height=.485,distance=6.56,bare=false,spread=0,offset=0}={}){
  const a=angle*radians,e=elevation*radians;
  const cs=Math.cos(a),sn=Math.sin(a),up=Math.sin(e),flat=Math.cos(e);
  const focus=(bare?.32:.546)+spread*.48;
  // Keep this camera frame orthonormal so the floor ray is the inverse projection.
  const axes=[sn,-cs,0,cs*up,sn*up,flat,cs*flat,sn*flat,-up];
  const eye=[-distance*cs*flat,-distance*sn*flat,focus+up*distance];
  // Fit both extremities of the silhouette. The floor stays at Z = 0 in every view.
  let x0=10,x1=-10,y0=10,y1=-10;
  for(let i=0;i<bounds.length;i+=4){
    const x=bounds[i],y=bounds[i+1],front=x*cs+y*sn,right=x*sn-y*cs;
    for(let j=2;j<=3;j++){
      const z=bounds[i+j]-focus+(j===3?spread:0);
      const f=1/(distance+front*flat-z*up);
      const tx=right*f,ty=(z*flat+front*up)*f;
      x0=Math.min(tx,x0);x1=Math.max(tx,x1);y0=Math.min(ty,y0);y1=Math.max(ty,y1);
    }
  }
  // Blend the two limiting fits where they cross. The soft corner only
  // backs out (by at most 1.45%), so it cannot cut into either safe area.
  const horizontal=w*fill/(x1-x0), vertical=h*height/(y1-y0);
  const fit=Math.min(horizontal,vertical),band=fit*.058;
  const focal=fit-.25*band*Math.max(0,1-Math.abs(horizontal-vertical)/band)**2;
  const zoom=[2*focal/w,2*focal/h];
  const shift=[offset*2-(x0+x1)*focal/w,1-2*center-(y0+y1)*focal/h];
  const bottom=center+focal*(y1-y0)*.5/h;
  return {axes,eye,zoom,shift,bottom,span:(x1-x0)*focal/w};
}

export async function createGarage(canvas,onLost,{device=graphics(canvas),values=null,signal}={}){
  const {gl}=device;
  const pool=inventory(gl);
  const lost=e=>{e.preventDefault();onLost()};
  canvas.addEventListener('webglcontextlost',lost);
  let disposed=false;
  function dispose(){
    if(disposed)return;
    disposed=true;
    canvas.removeEventListener('webglcontextlost',lost);
    pool.dispose();
  }
  const files=values||{};
  try{
    // The offline poster and material check pages also use this entry point.
    if(!values)for(const job of vehicleFiles(device.limit))files[job.key]=await job.load(signal);
    guard(signal);
    if(gl.isContextLost()||!canvas.isConnected)throw problem('lost');
    return await assemble(canvas,device,files,pool.own,dispose,signal);
  }catch(e){
    dispose();throw e;
  }finally{freeSources(files)}
}

async function assemble(canvas,{gl,maxSize,lean},files,own,dispose,signal){
  gl.depthFunc(gl.LESS);
  const [car,room,background]=await programs(gl,own,files,signal);
  workshop(gl,files['pit-small'],own);
  for(const [name,unit] of [['surface',4],['contact',5]]){
    texture(gl,unit,own,name==='surface');
    if(name==='surface')gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,files[name]);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  function valid(){
    if(gl.isContextLost())throw problem('lost');
    const e=gl.getError();
    if(e!==gl.NO_ERROR)throw problem(e===gl.OUT_OF_MEMORY?'memory':'graphics');
  }
  valid();
  async function build(name,detail){
    try{return await geometry(gl,files[name],detail,own,signal)}
    catch(error){
      guard(signal);
      if(gl.isContextLost())throw problem('lost');
      if(error.code==='memory')throw error;
      // Invalid mesh metadata must not leave a bad file in the retry cache.
      throw problem('model','Invalid mesh geometry','assets/models/'+name+'.bin');
    }
  }
  const main=await build('shell',false);
  const extra=await build('assembly',true);
  const groups=main.groups.concat(extra.groups),bounds=main.bounds;
  const deck=new Float32Array(main.deck.length+extra.deck.length);
  deck.set(main.deck);deck.set(extra.deck,main.deck.length);
  if(!groups.some(g=>g.name==='Bench'&&g.batches.length)||!deck.length||!bounds.length)
    throw problem('model');
  valid();
  await pause(signal);
  const areas={
    paddock:uploadSpace(gl,files.paddock,own),
    service:uploadSpace(gl,files.service,own)
  };
  valid();
  let compactBudget=lean;
  // Only the defocused reflection needs a secondary render target.
  // All props use the main framebuffer's antialiasing, including during an orbit.
  const reflector=texture(gl,2,own);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAX_LEVEL,7);
  const mirror=own('Framebuffer'),depth=own('Renderbuffer');
  const discardDepth=[gl.DEPTH_ATTACHMENT];
  let fw=0,fh=0;
  // Match the original high-quality still buffer for every camera pose.
  // Pointer, scroll and animation state never change the sampling grid.
  function resize(w,h,proof=false){
    const limit=compactBudget?1190000:2600000;
    const side=Math.min(maxSize,compactBudget?1720:2560);
    const ratio=proof?1:Math.min(Math.max(devicePixelRatio||1,1.22),compactBudget?1.42:1.9,
      Math.sqrt(limit/(w*h)),side/Math.max(w,h));
    const W=Math.max(1,Math.round(w*ratio)),H=Math.max(1,Math.round(h*ratio));
    if(canvas.width!==W||canvas.height!==H) {canvas.width=W;canvas.height=H;}
    // Keep the orbit targets stable through touch-down and release.
    // This dimension only affects the reflection beneath the tyres.
    const k=Math.min(compactBudget?.87:1.31,(compactBudget?1024:1544)/w,maxSize/Math.max(w,h),
      Math.sqrt((compactBudget?450000:1190000)/(w*h)));
    const x=Math.ceil(w*k),y=Math.ceil(h*k);
    if(fw===x&&fh===y)return;
    fw=x;fh=y;
    gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,fw,fh);
    gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,reflector);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,fw,fh,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.bindFramebuffer(gl.FRAMEBUFFER,mirror);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,reflector,0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw problem('render');
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  }
  function setup(program,state,pass){
    const {p,u}=program; gl.useProgram(p);
    gl.uniformMatrix3fv(u.axes,false,state.axes);gl.uniform3fv(u.eye,state.eye);
    gl.uniform2fv(u.zoom,state.zoom);gl.uniform2fv(u.shift,state.shift);
    if(u.pass)gl.uniform1f(u.pass,pass);
    if(u.studio)gl.uniform1f(u.studio,state.studio?1:0);
    if(u.bench)gl.uniform1f(u.bench,state.explode?1:0);
  }
  function drawFloor(state,palette){
    setup(room,state,1);
    if(room.u.hue)gl.uniform3fv(room.u.hue,palette[1]);
    if(room.u.base)gl.uniform3fv(room.u.base,palette[0]);
    gl.uniform4fv(room.u.kitPosition,[...state.placement.Radio,...state.placement.Spares]);
    gl.uniform2fv(room.u.driverPosition,state.placement.Drivers);
    gl.uniform3f(room.u.kitShadow,state.props.Radio,state.props.Spares,state.props.Drivers);
    gl.uniform2f(room.u.mirrorSize,fw,fh);
    gl.uniform1f(room.u.cover,state.cover);
    gl.uniform1f(room.u.control,state.control);
    gl.uniform1f(room.u.wallMix,state.wall);
    gl.uniform1f(room.u.geometryWall,state.scenery==='paddock'||state.scenery==='service'?1:0);
    gl.uniform2f(room.u.pixelScale,2/canvas.width,2/canvas.height);
    if(state.explode){
      gl.uniform1i(room.u.tableTop,1);
      gl.drawArrays(gl.TRIANGLE_FAN,0,38);
    }
    // The far plane passes only where neither the room nor a model
    // occupied a sample. No manual depth exports or coverage masks.
    gl.uniform1i(room.u.tableTop,0);
    gl.depthFunc(gl.EQUAL);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.depthFunc(gl.LESS);
  }
  function drawModel(state,pass,bare,palette,isolate=false,world=null){
    setup(car,state,pass);
    const u=car.u;
    gl.uniform1f(u.openShell,state.openShell);
    gl.uniform3fv(u.base,palette[0]);gl.uniform3fv(u.hue,palette[1]);
    const opacity=state.opacity;
    let blendNeeded=false;
    for(const {name,kit,batches} of groups){
      if(isolate&&name!==isolate)continue;
      if(name==='Bench'&&(!state.explode||pass<0))continue;
      if(name==='Chassis'&&!bare&&!state.explode&&state.strength===1)continue;
      if(name==='Shell'&&bare||name==='Clips'&&(bare||state.fasteners===1))continue;
      const handset=state.explode&&name==='Radio';
      const prop=kit&&!handset;
      // Visibility follows the whole solid. Only a genuinely fading mesh
      // needs a depth resolve, preventing seams and translucent far edges.
      const alpha=opacity[name]??1;
      if(alpha<=0)continue;
      if(!isolate&&alpha<1){blendNeeded=true;continue}
      const offset=prop?state.placement[name]:null;
      gl.uniform1f(u.handset,handset?1:0);
      gl.uniform2f(u.reposition,offset?.[0]||0,offset?.[1]||0);
      gl.uniform1f(u.opacity,alpha);
      gl.uniform1f(u.unclip,name==='Clips'?state.fasteners:0);
      gl.uniform1f(u.rise,name==='Shell'?state.rise:0);
      gl.uniform1f(u.kit,handset||name==='Bench'?2:kit?1:0);
      for(const batch of batches){
        gl.uniform4fv(u.coating,batch.props);
        gl.uniform3fv(u.pigment,batch.color);
        gl.uniform1i(u.finish,batch.finish);
        gl.bindVertexArray(batch.vao);
        gl.drawElements(gl.TRIANGLES,batch.count,batch.mode,0);
      }
    }
    gl.bindVertexArray(null);
    // Solid geometry writes real depth first. Do not shade the hidden
    // drawers behind the car. Transparent layers must then see the room.
    if(world){
      setup(background,state,1);
      world(background.u,state);
    }
    if(pass>0&&!isolate)drawFloor(state,palette);
    if(!blendNeeded)return;
    for(const [group,value] of Object.entries(opacity)){
      if(value<=0||value>=1)continue;
      // Resolve depth first. Silver lacquer, glass and the printed vinyl fade as
      // a single skin without their reverse faces bleeding through.
      gl.colorMask(false,false,false,false);
      drawModel(state,pass,bare,palette,group);
      gl.colorMask(true,true,true,true);
      gl.depthFunc(gl.EQUAL);gl.depthMask(false);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      drawModel(state,pass,bare,palette,group);
      gl.disable(gl.BLEND);gl.depthMask(true);gl.depthFunc(gl.LESS);
    }
  }
  function render(options){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h||gl.isContextLost())return;
    resize(w,h,options.proof);
    const split=options.workshop&&options.zoomDeck<1;
    const state=rig(split||!options.bare?bounds:deck,options.angle,options.elevation,w,h,
      split?{...options,bare:false}:options.workshop?{...options,spread:0}:options);
    // A lens shift keeps type outside the silhouette. Track the chassis once
    // the detached shell has cleared the initial framing.
    if(split&&options.zoomDeck>0){
      const closer=rig(deck,options.angle,options.elevation,w,h,{...options,spread:0,bare:true});
      for(const k of ['eye','zoom','shift'])state[k]=state[k].map((v,i)=>v+(closer[k][i]-v)*options.zoomDeck);
    }
    // Garage cutaway: don't teleport from one bounding box to another.
    // Keep the same perspective for the body, the deck and their ground rays.
    const expose=options.expose||0;
    if(expose>0&&expose<1){
      const target=rig(deck,options.angle,options.elevation,w,h,{...options,fill:options.deckFill,bare:true});
      for(const key of ['eye','zoom','shift'])
        state[key]=state[key].map((v,i)=>v+(target[key][i]-v)*expose);
    }
    // Shift the same perspective projection toward a physical point on the
    // shell. The background ray, car, contact and mirror all use this rig.
    if(options.closeUp && options.push>0){
      const [x,y,z,width,height]=options.closeUp;
      const [ex,ey,ez]=state.eye,dx=x-ex,dy=y-ey,dz=z-ez;
      const k=state.axes,depth=k[6]*dx+k[7]*dy+k[8]*dz;
      const scale=Math.min(w/width,h/height);
      const fx=2*scale/w,fy=2*scale/h,t=options.push;
      const cx=-fx*(k[0]*dx+k[1]*dy+k[2]*dz);
      const cy=1-2*options.center-fy*(k[3]*dx+k[4]*dy+k[5]*dz);
      state.zoom[0]+=(fx*depth-state.zoom[0])*t;
      state.zoom[1]+=(fy*depth-state.zoom[1])*t;
      state.shift[0]+=(cx-state.shift[0])*t;
      state.shift[1]+=(cy-state.shift[1])*t;
      // Static close-ups fit the inspection area, not the whole silhouette.
      state.span=scale*width/w;
      state.bottom=options.center+.5*scale*height/h;
    }
    if(options.detail&&options.push>0){
      const [x,y,z,width,height,,,standoff]=options.detail;
      const scale=Math.min(w*options.fill/width,h*options.height/height);
      const k=options.push, offset=options.offset||0;
      // Translate the camera itself. Fitting relative to the caption-safe
      // area keeps the part under inspection centred when the layout reflows.
      const aim=[x,y,z];
      for(let i=0;i<3;i++)state.eye[i]+=k*(aim[i]-state.axes[6+i]*standoff-state.eye[i]);
      state.zoom[0]+=k*(2*scale*standoff/w-state.zoom[0]);
      state.zoom[1]+=k*(2*scale*standoff/h-state.zoom[1]);
      state.shift[0]+=k*(offset*2-state.shift[0]);
      state.shift[1]+=k*(1-2*options.center-state.shift[1]);
      state.span=scale*width/w;
      state.bottom=options.center+.5*scale*height/h;
    }
    let palette=colors[options.color||'next'];
    if(options.livery)palette=options.livery;
    state.studio=!!options.studio;
    state.fasteners=options.fasteners||0;
    state.strength=options.strength??(1-expose);
    // Keep the body and suspension in the same eye and ground coordinates.
    state.rise=options.rise||0;
    state.explode=!!options.workshop;
    const area=state.explode?'service':'paddock';
    const world=!state.studio&&areas[area];
    state.scenery=world?area:'studio';
    state.wall=0;
    state.openShell=options.bare?1:Math.max(expose,clamp(state.rise/.58));
    // The narrow pit layout brings the tools in behind the car. This remains
    // fixed through a camera sweep, including its shadows and reflections.
    const compact=clamp((1.14-w/h)*1.96);
    const fitEdge=clamp((1.59-w/h)*5.7)*(1-compact);
    const narrowBay=w/h<=1.1;
    state.placement={Radio:narrowBay?[-1.636,6.855]:[1.654,.486+compact*.857],
      Spares:narrowBay?[1.954,3.192]:[1.17+compact*.283+fitEdge*.094,4.639-compact*.17+fitEdge*.103],Drivers:[-.906,2.065]};
    const r=options.angle*radians,sx=Math.cos(r),sy=Math.sin(r);
    // Fade the near handset out of a technical cutaway, keeping the rear
    // suspension readable in the close-up. Its pose stays fixed on the desk.
    const clearance=clamp((sx+.45)*2.55);
    state.control=clearance*clearance*(3-2*clearance);
    const behind=(x,y)=>{
      if(state.explode||state.studio)return 0;
      const amount=clamp((sx*x+sy*y+1.06)*.586);
      return amount*amount*(3-2*amount);
    };
    // Ease the distracting verticals out when they line up directly with
    // the roof. The objects, floor contact and mirror always fade together.
    const prop=(name,x,y,limit=0,range=.18)=>{
      x+=state.placement[name][0]; y+=state.placement[name][1];
      if(limit===0)return behind(x,y);
      const separation=Math.abs(sy*x-sx*y)/Math.hypot(x,y);
      const reveal=clamp((separation-limit)/range);
      return behind(x,y)*reveal*reveal*(3-2*reveal);
    };
    state.props={Radio:prop('Radio',5.61,.104,narrowBay ? .058 : .238-compact*.119,narrowBay ? .184 : .219),
      Spares:prop('Spares',-.574,3.23),Drivers:prop('Drivers',-3.27,.097,.516,.155)};
    const withdrawal=clamp((state.fasteners-.64)/.36);
    state.opacity={...state.props,Shell:state.strength,Clips:1-withdrawal*withdrawal*(3-2*withdrawal),Radio:state.explode?state.control:state.props.Radio};
    gl.enable(gl.DEPTH_TEST);
    gl.viewport(0,0,fw,fh);
    gl.clearColor(0,0,0,0);
    gl.bindFramebuffer(gl.FRAMEBUFFER,mirror);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    drawModel(state,-1,options.bare,palette);
    gl.invalidateFramebuffer(gl.FRAMEBUFFER,discardDepth);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.activeTexture(gl.TEXTURE2);gl.generateMipmap(gl.TEXTURE_2D);
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clear(gl.DEPTH_BUFFER_BIT);gl.depthFunc(gl.LESS);
    state.cover=options.bare?0:Math.max(0,1-state.rise)*(1-expose);
    drawModel(state,1,options.bare,palette,false,world);
    return state;
  }
  // Check actual draws under the cover. Read only a small strip of our
  // generated 3D canvas, never the page, photographs or the film.
  async function verify(pose,activeSignal){
    guard(activeSignal);
    const before=performance.now();
    const state=render({...pose,center:.5,fill:.77,height:.63});
    if(!state||state.scenery!==(pose.workshop?'service':pose.studio?'studio':'paddock'))throw problem('render');
    valid();
    const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
    if(w<8||h<8)throw problem('render');
    const width=Math.min(192,Math.floor(w*.67)),height=Math.min(24,Math.floor(h*.43));
    const pixels=new Uint8Array(width*height*4);
    // Queue readback before the browser clears its non-preserved back buffer.
    const capture=gl.createBuffer();
    if(!capture)throw problem('memory');
    let fence=null;
    try{
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER,capture);
      gl.bufferData(gl.PIXEL_PACK_BUFFER,pixels.length,gl.STREAM_READ);
      gl.readPixels((w-width)>>1,(h-height)>>1,width,height,gl.RGBA,gl.UNSIGNED_BYTE,0);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
      fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
      gl.flush();
      if(!fence)throw problem(gl.isContextLost()?'lost':'render');
      for(;;){
        guard(activeSignal);
        const status=gl.clientWaitSync(fence,0,0);
        if(status===gl.ALREADY_SIGNALED||status===gl.CONDITION_SATISFIED)break;
        if(status===gl.WAIT_FAILED||performance.now()-before>15000)throw problem(gl.isContextLost()?'lost':'render');
        await new Promise(resolve=>setTimeout(resolve,5));
      }
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER,capture);
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER,0,pixels);
      valid();
    }finally{
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
      if(fence)gl.deleteSync(fence);
      gl.deleteBuffer(capture);
    }
    let darkest=765,lightest=0;
    for(let i=0;i<pixels.length;i+=4){
      const brightness=pixels[i]+pixels[i+1]+pixels[i+2];
      darkest=Math.min(darkest,brightness);lightest=Math.max(lightest,brightness);
    }
    if(lightest-darkest<10||lightest<20)throw problem('blank');
    return performance.now()-before;
  }
  return {render,verify,dispose,healthy:()=>!gl.isContextLost()&&gl.getError()===gl.NO_ERROR,
    get lean(){return compactBudget},
    // Called only under the loading cover. Never resize in response to movement.
    conserve(){compactBudget=true}
  };
}
