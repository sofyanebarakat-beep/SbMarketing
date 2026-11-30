/* Catalogue digital — page-turning reader (double page on desktop, single page on mobile). */
(function(){
  'use strict';
  var ICON={prev:'‹',next:'›',zin:'<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M11 8v6M8 11h6"/></svg>',zout:'<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M8 11h6"/></svg>',full:'<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',print:'<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/></svg>',pdf:'PDF',share:'<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg>',close:'×'};
  function el(tag,cls,html){var e=document.createElement(tag);if(cls)e.className=cls;if(html!=null)e.innerHTML=html;return e}
  function toUrl(c){return new Promise(function(ok){c.toBlob(function(b){ok(URL.createObjectURL(b))},'image/jpeg',.9)})}

  async function mount(root,opts){
    var urls=await Promise.all(opts.pages.map(toUrl)),n=urls.length,reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    root.innerHTML='';root.classList.add('cr');root.tabIndex=0;
    var top=el('div','cr-top'),title=el('div','cr-title','<b></b><small></small>'),tools=el('div','cr-tools');
    title.querySelector('b').textContent=opts.title||'Catalogue';title.querySelector('small').textContent=opts.subtitle||'';
    function tool(name,label,fn,extra){var b=el('button','cr-tool'+(extra?' '+extra:''),ICON[name]);b.type='button';b.title=label;b.setAttribute('aria-label',label);b.addEventListener('click',fn);tools.appendChild(b);return b}
    var stage=el('div','cr-stage'),book=el('div','cr-book'),L=el('div','cr-page cr-left'),R=el('div','cr-page cr-right'),spine=el('i','cr-spine');
    book.append(L,R,spine);
    var prev=el('button','cr-nav cr-prev',ICON.prev),next=el('button','cr-nav cr-next',ICON.next);prev.type=next.type='button';prev.setAttribute('aria-label','Page précédente');next.setAttribute('aria-label','Page suivante');
    var viewport=el('div','cr-viewport');viewport.appendChild(book);stage.append(prev,viewport,next);
    var bottom=el('div','cr-bottom'),counter=el('span','cr-counter'),range=el('input','cr-range');range.type='range';range.min=0;range.setAttribute('aria-label','Aller à la page');
    bottom.append(range,counter);top.append(title,tools);root.append(top,stage,bottom);

    var single=false,idx=0,zoom=1,panX=0,panY=0,busy=false;
    function isSingle(){return root.clientWidth<760||root.clientWidth<root.clientHeight*.95}
    function spreadOf(page){return page===0?0:Math.floor((page+1)/2)}
    function spreadPages(s){return s===0?[null,0]:[2*s-1,2*s<n?2*s:null]}
    var spreads=Math.floor(n/2)+1;
    function maxIndex(){return single?n-1:spreads-1}
    function img(i){return i==null?'':'<img src="'+urls[i]+'" alt="Page '+(i+1)+'" draggable="false">'}
    function layout(){var aw=viewport.clientWidth,ah=viewport.clientHeight,ratio=210/297,ph=Math.min(ah,(single?aw:aw/2)/ratio),pw=ph*ratio;
      root.style.setProperty('--pw',pw+'px');root.style.setProperty('--ph',ph+'px')}
    function apply(){
      var pages=single?[null,idx]:spreadPages(idx);
      L.innerHTML=img(pages[0]);R.innerHTML=img(pages[1]);
      book.classList.toggle('is-single',single);book.classList.toggle('only-right',!single&&pages[0]==null);book.classList.toggle('only-left',!single&&pages[1]==null);
      prev.disabled=idx===0;next.disabled=idx>=maxIndex();
      range.max=maxIndex();range.value=idx;
      counter.textContent=single?(idx+1)+' / '+n:(pages.filter(function(p){return p!=null}).map(function(p){return p+1}).join('–'))+' / '+n;
      setZoom(1);
    }
    function setMode(){var s=isSingle();if(s!==single){var page=single?idx:(spreadPages(idx)[0]!=null?spreadPages(idx)[0]:spreadPages(idx)[1]);single=s;idx=single?page:spreadOf(page)}layout();apply()}

    function go(target){
      target=Math.max(0,Math.min(maxIndex(),target));if(target===idx||busy)return;
      var dir=target>idx?1:-1;
      if(reduced||Math.abs(target-idx)>1){idx=target;apply();return}
      busy=true;
      var leaf=el('div','cr-leaf'+(dir>0?' to-left':' to-right')+(single?' is-single':'')),front=el('div','cr-face cr-front'),back=el('div','cr-face cr-back');leaf.append(front,back);
      if(single){
        front.innerHTML=img(idx);R.innerHTML=img(target);
        if(dir<0){front.innerHTML=img(target);R.innerHTML=img(idx);leaf.classList.add('from-left')}
      }else{
        var cur=spreadPages(idx),nxt=spreadPages(target);
        if(dir>0){front.innerHTML=img(cur[1]);back.innerHTML=img(nxt[0]);R.innerHTML=img(nxt[1]);book.classList.toggle('only-left',nxt[1]==null)}
        else{front.innerHTML=img(cur[0]);back.innerHTML=img(nxt[1]);L.innerHTML=img(nxt[0]);book.classList.toggle('only-right',nxt[0]==null)}
      }
      book.appendChild(leaf);
      requestAnimationFrame(function(){requestAnimationFrame(function(){leaf.classList.add('turn')})});
      setTimeout(function(){leaf.remove();idx=target;apply();busy=false},single?520:780);
    }
    prev.addEventListener('click',function(){go(idx-1)});next.addEventListener('click',function(){go(idx+1)});
    range.addEventListener('input',function(){idx=Number(range.value);apply()});
    root.addEventListener('keydown',function(e){if(e.key==='ArrowRight'){e.preventDefault();go(idx+1)}else if(e.key==='ArrowLeft'){e.preventDefault();go(idx-1)}else if(e.key==='Escape'&&opts.onClose&&!document.fullscreenElement)opts.onClose()});

    /* zoom + pan + swipe + pinch */
    function setZoom(z){zoom=Math.max(1,Math.min(3,z));if(zoom===1){panX=panY=0}clampPan();book.style.transform=zoom===1?'':'translate('+panX+'px,'+panY+'px) scale('+zoom+')';root.classList.toggle('is-zoomed',zoom>1)}
    function clampPan(){var mx=(book.offsetWidth*(zoom-1))/2,my=(book.offsetHeight*(zoom-1))/2;panX=Math.max(-mx,Math.min(mx,panX));panY=Math.max(-my,Math.min(my,panY))}
    var pts={},start=null,pinch=null;
    viewport.addEventListener('pointerdown',function(e){pts[e.pointerId]={x:e.clientX,y:e.clientY};viewport.setPointerCapture(e.pointerId);
      var ids=Object.keys(pts);if(ids.length===2){var a=pts[ids[0]],b=pts[ids[1]];pinch={d:Math.hypot(a.x-b.x,a.y-b.y),z:zoom};start=null}else start={x:e.clientX,y:e.clientY,px:panX,py:panY,t:Date.now()}});
    viewport.addEventListener('pointermove',function(e){if(!pts[e.pointerId])return;pts[e.pointerId]={x:e.clientX,y:e.clientY};var ids=Object.keys(pts);
      if(pinch&&ids.length===2){var a=pts[ids[0]],b=pts[ids[1]];setZoom(pinch.z*Math.hypot(a.x-b.x,a.y-b.y)/pinch.d);return}
      if(start&&zoom>1){panX=start.px+(e.clientX-start.x);panY=start.py+(e.clientY-start.y);clampPan();book.style.transform='translate('+panX+'px,'+panY+'px) scale('+zoom+')'}});
    function end(e){if(start&&zoom===1&&!pinch){var dx=e.clientX-start.x,dy=e.clientY-start.y;if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)&&Date.now()-start.t<800)go(idx+(dx<0?1:-1))}
      delete pts[e.pointerId];if(Object.keys(pts).length<2)pinch=null;start=null}
    viewport.addEventListener('pointerup',end);viewport.addEventListener('pointercancel',end);
    viewport.addEventListener('dblclick',function(){setZoom(zoom>1?1:2)});
    viewport.addEventListener('wheel',function(e){if(!e.ctrlKey&&zoom===1)return;e.preventDefault();setZoom(zoom*(e.deltaY<0?1.12:.89))},{passive:false});

    tool('zout','Dézoomer',function(){setZoom(zoom/1.4)});tool('zin','Zoomer',function(){setZoom(zoom*1.4)});
    tool('full','Plein écran',function(){if(document.fullscreenElement){document.exitFullscreen()}else if(root.requestFullscreen){root.requestFullscreen().catch(function(){root.classList.toggle('is-full')})}else root.classList.toggle('is-full')});
    if(opts.onPrint)tool('print','Imprimer',opts.onPrint);
    if(opts.onPdf)tool('pdf','Télécharger le PDF',opts.onPdf,'cr-tool--text');
    if(opts.onShare)tool('share','Partager',opts.onShare);
    if(opts.onClose)tool('close','Fermer',opts.onClose,'cr-tool--close');

    var ro=new ResizeObserver(function(){setMode()});ro.observe(root);document.addEventListener('fullscreenchange',setMode);
    setMode();root.focus({preventScroll:true});
    return{destroy:function(){ro.disconnect();document.removeEventListener('fullscreenchange',setMode);urls.forEach(URL.revokeObjectURL);root.innerHTML=''},go:go};
  }
  window.CatalogueReader={mount:mount};
})();
