// This small classic script runs even when the module graph cannot load.
// With scripting disabled the original, readable noscript site stays in place.
(function () {
  'use strict';
  var root=document.documentElement;
  var started=false,expired=false,declined=false,issue='';
  var id=location.hash.slice(1);
  var $=function (s){return document.getElementById(s)};
  root.classList.add('booting');
  if(!window.fetch||!window.AbortController||!window.URL||!window.URL.createObjectURL||!window.TextDecoder){
    issue='This browser is missing features needed to load the full site. Try a current browser or open the basic site.';
  }
  if(id&&'scrollRestoration' in history)history.scrollRestoration='manual';
  function position(){
    if(!id||location.hash!=='#'+id)return;
    var target=$(id);
    if(target)target.scrollIntoView({block:'start'});
  }
  function expose(){
    var curtain=$('launch');
    if(curtain)curtain.setAttribute('aria-busy','false');
    root.classList.remove('booting');
  }
  function plain(){
    if(started||declined)return;
    declined=true;
    clearTimeout(alarm);
    root.classList.add('static');
    if(!getComputedStyle(root).getPropertyValue('--head'))root.classList.add('reader');
    var note=document.querySelector('.static-note');
    if(note)note.textContent='Still view. Interactive controls are unavailable.';
    var imgs=document.querySelectorAll('img[data-file]');
    for(var j=0;j<imgs.length;j++){
      var img=imgs[j];
      if(img.parentNode.classList.contains('screen'))continue;
      img.src=img.dataset.file;
      img.classList.remove('js');
    }
    var narrow=matchMedia('(max-aspect-ratio: 11/10)').matches?'-narrow':'';
    var hero=$('poster'),lift=$('lab-img');
    hero.src='assets/studio/hero'+narrow+'.webp';hero.classList.remove('js');
    lift.src='assets/studio/lift-1'+narrow+'.webp';
    lift.alt='The concept shell suspended above the chassis and four dish wheels.';
    lift.classList.remove('js');lift.hidden=false;
    var still=document.createElement('img');
    still.src='assets/studio/study-2025.webp';
    still.alt='Rear three-quarter view of the RC concept in green and gold.';
    document.querySelector('.swatch').appendChild(still);
    var links=document.createElement('div');
    links.className='season-index';
    var paints=document.querySelector('.paints');
    var buttons=paints.querySelectorAll('button');
    for(var i=0;i<buttons.length;i++){
      var b=buttons[i],a=document.createElement('a');
      a.href='assets/studio/study-'+b.dataset.year+'.webp';
      a.textContent=b.firstElementChild.textContent+' · '+b.querySelector('small').textContent;
      links.appendChild(a);
    }
    paints.parentNode.insertBefore(links,paints.nextSibling);
    var v=$('film-player');
    v.controls=true;v.loop=false;v.removeAttribute('tabindex');
    v.poster=document.querySelector('.screen img').dataset.file;
    v.src=$('film-direct').getAttribute('href');v.classList.remove('js');
    expose();position();
  }
  function problem(){
    if(started||declined||!$('launch')||!$('film-player'))return;
    expired=true;clearTimeout(alarm);
    $('launch').setAttribute('data-mode','error');
    $('launch-track').setAttribute('aria-hidden','true');
    $('launch-phase').textContent='Mercury Racing';
    $('launch-title').textContent='Viewer unavailable';
    $('launch-info').textContent=location.protocol==='file:'?
      'Open this site through a local web server. Direct file access blocks the 3D viewer.':
      issue||'The viewer could not start. Check your connection or try a current browser.';
    $('launch-retry').hidden=false;$('launch-retry').textContent='Reload';
    $('launch-lite').hidden=false;$('launch-lite').textContent='Open basic site';
    $('launch').focus({preventScroll:true});
  }
  function click(e){
    if(started||declined)return;
    if(e.target.id==='launch-retry'){location.reload();return}
    if(e.target.id==='launch-lite'&&$('film-player'))plain();
  }
  document.addEventListener('click',click);
  addEventListener('error',function(e){
    if(started||declined||!e.target||e.target.id!=='site-css'&&e.target.tagName!=='SCRIPT')return;
    issue=e.target.id==='site-css'?'The stylesheet could not load. Check the site files and retry.':
      'The viewer scripts could not load. Check your connection and the site files.';
    problem();
  },true);
  function parsed(){
    if(started||declined)return;
    if(issue||location.protocol==='file:'||expired)problem();
    else if($('launch'))$('launch').focus({preventScroll:true});
  }
  document.addEventListener('readystatechange',function(){if(document.readyState==='interactive')parsed()});
  addEventListener('DOMContentLoaded',problem,{once:true});
  var alarm=setTimeout(function(){expired=true;problem()},30000);
  window.mercuryBoot={
    get basic(){return declined||expired||!!issue||location.protocol==='file:'},
    claim:function(){
      if(!getComputedStyle(root).getPropertyValue('--head'))
        issue='The site styles did not load. Reload the page or open the basic site.';
      if(this.basic){problem();return false}
      clearTimeout(alarm);started=true;
      document.removeEventListener('click',click);
      return true;
    }
  };
})();
