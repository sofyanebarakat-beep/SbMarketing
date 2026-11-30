/* Carte de fidélité — onboarding carousel */
(function(){
  'use strict';
  var root=document.querySelector('[data-carousel]');if(!root)return;
  var slides=[].slice.call(root.querySelectorAll('[data-slide]')),
      dots=[].slice.call(root.querySelectorAll('.lp-dots button')),
      viewport=root.querySelector('[data-carousel-viewport]'),
      toggle=root.querySelector('[data-carousel-toggle]'),
      INTERVAL=5000,index=0,timer=null,remaining=INTERVAL,startedAt=0,
      hoverPause=false,touchPause=false,stopped=false,
      reduced=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  root.style.setProperty('--lp-interval',INTERVAL/1000+'s');
  if(reduced){stopped=true;root.classList.add('is-stopped');toggle.setAttribute('aria-pressed','true');toggle.setAttribute('aria-label','Lancer le diaporama')}

  function isVisible(){return root.offsetParent!==null&&!document.hidden}
  function show(next,dir){
    next=(next+slides.length)%slides.length;if(next===index)return;
    var prev=slides[index];
    prev.classList.remove('is-active');prev.setAttribute('aria-hidden','true');
    if(dir!==-1){prev.classList.add('is-leaving');setTimeout(function(){prev.classList.remove('is-leaving')},600)}
    index=next;
    var cur=slides[index];cur.classList.add('is-active');cur.removeAttribute('aria-hidden');
    dots.forEach(function(d,i){var on=i===index;d.classList.toggle('is-active',on);d.setAttribute('aria-selected',on?'true':'false');
      // restart the progress bar animation
      if(on){var bar=d.querySelector('i');bar.style.animation='none';void bar.offsetWidth;bar.style.animation=''}});
    remaining=INTERVAL;schedule();
  }
  function clear(){if(timer){clearTimeout(timer);timer=null}}
  function paused(){return stopped||hoverPause||touchPause}
  function schedule(){clear();root.classList.toggle('is-paused',hoverPause||touchPause);if(paused())return;startedAt=Date.now();timer=setTimeout(function(){if(isVisible())show(index+1,1);else{remaining=INTERVAL;schedule()}},remaining)}
  function pause(){if(timer){remaining=Math.max(400,remaining-(Date.now()-startedAt))}clear();root.classList.add('is-paused')}
  function resume(){if(!paused())schedule()}
  function userNav(fn){remaining=INTERVAL;fn()}

  root.querySelector('[data-carousel-prev]').addEventListener('click',function(){userNav(function(){show(index-1,-1)})});
  root.querySelector('[data-carousel-next]').addEventListener('click',function(){userNav(function(){show(index+1,1)})});
  dots.forEach(function(d,i){d.addEventListener('click',function(){userNav(function(){show(i,i>index?1:-1)})})});
  toggle.addEventListener('click',function(){stopped=!stopped;root.classList.toggle('is-stopped',stopped);toggle.setAttribute('aria-pressed',stopped?'true':'false');toggle.setAttribute('aria-label',stopped?'Lancer le diaporama':'Mettre en pause le diaporama');if(stopped)pause();else{remaining=INTERVAL;var bar=root.querySelector('.lp-dots .is-active i');bar.style.animation='none';void bar.offsetWidth;bar.style.animation='';schedule()}});

  // pause on hover (desktop) and while focused inside
  root.addEventListener('mouseenter',function(){hoverPause=true;pause()});
  root.addEventListener('mouseleave',function(){hoverPause=false;resume()});
  root.addEventListener('focusin',function(e){if(e.target!==root){hoverPause=true;pause()}});
  root.addEventListener('focusout',function(){if(!root.matches(':hover')){hoverPause=false;resume()}});

  // keyboard
  root.addEventListener('keydown',function(e){
    if(e.key==='ArrowRight'){e.preventDefault();userNav(function(){show(index+1,1)})}
    else if(e.key==='ArrowLeft'){e.preventDefault();userNav(function(){show(index-1,-1)})}
    else if(e.key==='Home'){e.preventDefault();userNav(function(){show(0,-1)})}
    else if(e.key==='End'){e.preventDefault();userNav(function(){show(slides.length-1,1)})}
  });

  // swipe
  var sx=0,sy=0,tracking=false;
  viewport.addEventListener('touchstart',function(e){var t=e.touches[0];sx=t.clientX;sy=t.clientY;tracking=true;touchPause=true;pause()},{passive:true});
  viewport.addEventListener('touchend',function(e){if(!tracking)return;tracking=false;var t=e.changedTouches[0],dx=t.clientX-sx,dy=t.clientY-sy;
    if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.2){remaining=INTERVAL;show(index+(dx<0?1:-1),dx<0?1:-1)}
    setTimeout(function(){touchPause=false;resume()},1200)},{passive:true});
  viewport.addEventListener('touchcancel',function(){tracking=false;touchPause=false;resume()});

  document.addEventListener('visibilitychange',function(){if(document.hidden)pause();else resume()});
  // restart from slide 1 whenever the intro is (re)displayed
  document.addEventListener('loyalty:intro',function(){if(index!==0)show(0,-1);remaining=INTERVAL;schedule()});
  schedule();
})();
