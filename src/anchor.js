// Runs ahead of the module graph. Avoid restoring an old pixel offset into
// the previous (expanded) layout on deep-link reloads, especially on 4G.
(()=>{
  const id=location.hash.slice(1);
  if(!['workbench','engineering','testing','gallery','team','seasons','garage','film'].includes(id))return;
  if('scrollRestoration' in history)history.scrollRestoration='manual';
  const position=()=>{
    if(location.hash!=='#'+id)return;
    const target=document.getElementById(id);
    if(target)target.scrollIntoView({block:'start',behavior:'instant'});
  };
  position();
  if(id==='workbench'){
    const img=document.getElementById('lab-img');
    if(img){
      img.fetchPriority='high';
      img.alt='The concept shell suspended above the chassis and four dish wheels.';
      img.src='assets/studio/lift-1.webp';
      img.decode().then(()=>{img.hidden=false}).catch(()=>{});
    }
  }
})();

// If scripting is enabled but the module graph fails, noscript markup
// cannot appear. Use the same direct links and native silent player.
addEventListener('DOMContentLoaded',()=>{
  if(!document.documentElement.classList.contains('static'))return;
  const note=document.querySelector('.static-note');
  if(note)note.textContent='Still rendering. Interactive controls could not load.';
  for(const img of document.querySelectorAll('img[data-file]:not(.screen img)')){
    img.loading='lazy';
    img.src=img.dataset.file;
    img.classList.remove('js');
  }
  const lift=document.getElementById('lab-img');
  lift.loading='lazy';
  lift.alt='The concept shell suspended above the chassis and four dish wheels.';
  lift.classList.remove('js');
  lift.hidden=false;
  if(!lift.hasAttribute('src'))lift.src='assets/studio/lift-1.webp';
  const still=document.createElement('img');
  still.src='assets/studio/study-2025.webp';
  still.loading='lazy';
  still.alt='Rear three-quarter view of the RC concept in green and gold.';
  document.querySelector('.swatch').append(still);
  const links=document.createElement('div');
  links.className='season-index';
  for(const b of document.querySelectorAll('.paints button')){
    const a=document.createElement('a');
    a.href='assets/studio/study-'+b.dataset.year+'.webp';
    a.textContent=b.firstElementChild.textContent+' · '+b.querySelector('small').textContent;
    links.append(a);
  }
  document.querySelector('.paints').after(links);
  const v=document.getElementById('film-player');
  v.controls=true;
  v.loop=false;
  v.removeAttribute('tabindex');
  v.poster=document.querySelector('.screen img').dataset.file;
  v.src=document.getElementById('film-direct').href;
  v.classList.remove('js');
},{once:true});
