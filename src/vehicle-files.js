import {file,forget,readPack,bitmap,guard,problem} from './transport.js';
import {unpack} from './scenery.js';

// This is the single list used by the visitor, the poster renderer and the
// comparison lenses. A file finishes only after its own content is validated.
export const passes=['car.vert','car.frag','frame.vert','pit.frag','lighting.frag','paddock.vert','paddock.frag'];
export function vehicleFiles(limit){
  const tasks=[];
  function job(key,url,group,kind,decode){
    tasks.push({key,url,group,kind,async load(signal,progress){
      const data=await file(url,{signal,progress});
      try{
        const value=await decode(data,signal);
        if(signal?.aborted){
          value?.close?.();value?.light?.close?.();guard(signal);
        }
        return value;
      }catch(error){
        guard(signal);forget(url);
        throw problem(kind,'Unreadable '+kind,url);
      }
    }});
  }
  for(const name of ['shell','assembly']){
    job(name,'assets/models/'+name+'.bin',name==='shell'?'Car body':'Chassis & tools','model',readPack);
  }
  for(const name of ['paddock','service']){
    job(name,'assets/models/'+name+'.bin',name==='paddock'?'Garage':'Workbench','scene',async(data,signal)=>{
      const item=await unpack(data,signal);
      if(!item.lighting.length)throw Error('Empty lighting');
      item.light=await bitmap(new Blob([item.lighting],{type:'image/jpeg'}),limit,signal);
      return item;
    });
  }
  for(const [name,group] of [['pit-small','Environment'],['surface','Surface detail'],['contact','Contact shadows']]){
    const ext=name==='contact'?'png':'jpg';
    job(name,'assets/studio/'+name+'.'+ext,group,'texture',(data,signal)=>
      bitmap(new Blob([data],{type:ext==='png'?'image/png':'image/jpeg'}),limit,signal));
  }
  for(const name of passes){
    job(name,'src/'+name,'Lighting & materials','shader',data=>{
      const source=new TextDecoder().decode(data);
      if(name==='lighting.frag'?!source.includes('vec3 film('):
          !source.startsWith('#version 300 es')||!source.includes('void main('))throw Error('Not a shader');
      return source;
    });
  }
  return tasks;
}
export function freeSources(values){
  for(const name of ['pit-small','surface','contact'])values[name]?.close?.();
  for(const name of ['paddock','service'])values[name]?.light?.close?.();
}
export function discardPasses(){
  for(const name of passes)forget('src/'+name);
}

