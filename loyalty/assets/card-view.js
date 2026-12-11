// Official shared Stamup digital loyalty card template ("Butterfly Bloom").
// Used by the public customer card, the shop dashboard preview and the super admin preview.
// One shared visual system for every business: #F1CA4B yellow card, #171717 deep black ink,
// butterfly stamps, progress bar and "Powered by stamup." branding.
window.LoyaltyCard=(function(){
  'use strict';
  function e(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  // Black or white text, whichever reads better on a given hex background.
  function ink(hex){
    if(!/^#[0-9a-f]{6}$/i.test(hex||''))return '#171717';
    var l=[1,3,5].map(function(i){var c=parseInt(hex.substr(i,2),16)/255;return c<=.03928?c/12.92:Math.pow((c+.055)/1.055,2.4)});
    return .2126*l[0]+.7152*l[1]+.0722*l[2]>.179?'#171717':'#ffffff';
  }
  function svg(p){return '<svg viewBox="0 0 24 24">'+p+'</svg>'}
  // Exact 4-petal Butterfly Bloom geometry from stamup-brand assets.
  var BUTTERFLY_PATH='M76 57C25 57 8 25 25 10C46 -8 76 20 76 57ZM84 57C135 57 152 25 135 10C114 -8 84 20 84 57ZM76 64C25 58 16 92 37 105C59 118 76 86 76 64ZM84 64C135 58 144 92 123 105C101 118 84 86 84 64Z';
  function butterfly(cls){return '<svg class="lc-bf'+(cls?' '+cls:'')+'" viewBox="0 0 160 120" aria-hidden="true"><path d="'+BUTTERFLY_PATH+'"/></svg>'}
  var GIFT='<path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-2 0-5-.6-5-2.6C7 2 11 2.5 12 7Zm0 0c2 0 5-.6 5-2.6C17 2 13 2.5 12 7Z"/>';
  // Retained for backward compatibility with existing admin/poster references.
  var ICONS={
    butterfly:BUTTERFLY_PATH,
    gift:GIFT,
    star:'<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9Z"/>',
    check:'<path d="m6 12.5 4 4 8-9"/>',
    heart:'<path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10Z"/>',
    coffee:'<path d="M5 8h12v6a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5V8ZM17 10h1.5a2.5 2.5 0 0 1 0 5H17M8 3v2M11 3v2M14 3v2"/>',
    trophy:'<path d="M8 4h8v5a4 4 0 0 1-8 0V4ZM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4v3h-4z"/>',
    crown:'<path d="m3 8 4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8Z"/>'
  };
  var DESIGN={stamp_icon:['butterfly'],reward_icon:['gift','star','heart','coffee','trophy','crown']};
  function clean(d){
    d=d&&typeof d==='object'?d:{};var o={};
    if(DESIGN.reward_icon.indexOf(d.reward_icon)>=0)o.reward_icon=d.reward_icon;
    if(typeof d.tagline==='string'&&d.tagline.trim())o.tagline=d.tagline.trim().slice(0,80);
    return o;
  }
  // Official Stamup brand palette.
  var BRAND={paper:'#F1CA4B',ink:'#171717',accent:'#C79D18',inactive:'#E0B83C',soft:'#FFF8DF',warm:'#F8F7F2'};
  var S='.public-loyalty.lc';
  var CSS=S+'{position:relative;display:flex;flex-direction:column;min-height:0;padding:24px;border-radius:28px;background:#F1CA4B!important;color:#171717!important;font-family:Inter,system-ui,-apple-system,sans-serif;overflow:hidden;box-shadow:0 20px 44px -22px rgba(23,23,23,.28)}'
    +S+'::before,'+S+'::after{display:none!important}'
    +S+' header{display:flex;gap:12px;align-items:center;justify-content:space-between;min-height:0;margin:0 0 18px}'
    +S+' .lc-biz{display:flex;gap:10px;align-items:center;min-width:0}'
    +S+' .lc-biz small{color:#171717;font-family:"Plus Jakarta Sans",Inter,sans-serif;font-size:15px;font-weight:800;line-height:1.2;letter-spacing:-.02em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
    +S+' .lc-mark{display:grid;flex:none;place-items:center;width:36px;height:36px;border-radius:10px;background:rgba(23,23,23,.08);color:#171717}'
    +S+' .lc-mark .lc-bf{width:24px;height:18px;fill:#171717}'
    +S+' .lc-wordmark{display:inline-flex;align-items:center;gap:5px;flex:none;color:#171717;font-family:"Plus Jakarta Sans",Inter,sans-serif;font-size:15px;font-weight:800;letter-spacing:-.03em;opacity:.92}'
    +S+' .lc-wordmark .lc-bf{width:20px;height:15px;fill:#171717}'
    +S+' .public-logo{display:block;max-width:96px;max-height:38px;padding:4px 6px;border-radius:10px;background:#FFFFFF;object-fit:contain;box-shadow:0 2px 8px rgba(23,23,23,.08)}'
    +S+' .logo-placeholder{display:grid;flex:none;place-items:center;width:46px;height:36px;border:1.5px dashed rgba(23,23,23,.4);border-radius:10px;color:#171717;font-size:9px;font-weight:700;line-height:1.1;text-align:center}'
    +S+' .lc-label{margin:0 0 18px;color:#171717!important;font-family:"Plus Jakarta Sans",Inter,sans-serif;font-size:22px;font-weight:800;line-height:1.2;letter-spacing:-.03em;overflow-wrap:anywhere}'
    +S+' .card-tagline{margin:-12px 0 16px;color:rgba(23,23,23,.76);font-size:13px;line-height:1.4}'
    +S+' .stamp-row{display:grid;grid-template-columns:repeat(var(--stamps,5),minmax(0,1fr));gap:12px;max-width:none;margin:0 0 20px}'
    +S+' .stamp-row i{display:grid;place-items:center;aspect-ratio:1;width:auto;height:auto;border:0;border-radius:50%;background:#E0B83C;color:#171717;font-style:normal;font-family:"Plus Jakarta Sans",Inter,sans-serif;font-size:14px;font-weight:700;box-shadow:none;transition:transform .25s ease}'
    +S+' .stamp-row i .lc-bf{width:58%;height:auto;fill:#F1CA4B;display:block}'
    +S+' .stamp-row i.filled{border:0;background:#171717;color:#F1CA4B;box-shadow:0 6px 14px -8px rgba(23,23,23,.55)}'
    +S+' .stamp-row i.lc-tier:not(.filled){box-shadow:inset 0 0 0 2px #171717}'
    +S+' .stamp-row i.fresh{animation:lcStamp .65s cubic-bezier(.3,1.6,.5,1) both;animation-delay:calc(.25s + var(--i,0) * 55ms)}'
    +'@keyframes lcStamp{0%{transform:scale(.25) rotate(-20deg);opacity:0}60%{transform:scale(1.14) rotate(5deg);opacity:1}100%{transform:none}}'
    +'@media (prefers-reduced-motion:reduce){'+S+' .stamp-row i.fresh{animation:none}}'
    +S+' .lc-prog{margin:0}'
    +S+' .lc-prog-head{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin:0 0 8px;font-size:14px;font-weight:700;color:#171717;font-variant-numeric:tabular-nums}'
    +S+' .lc-prog-bar{height:8px;border-radius:999px;background:#E0B83C;overflow:hidden}'
    +S+' .lc-prog-bar span{display:block;height:100%;border-radius:999px;background:#171717;transition:width .6s cubic-bezier(.2,.8,.2,1)}'
    +S+' .lc-steps{display:flex;flex-wrap:wrap;gap:6px;margin:14px 0 0;padding:0}'
    +S+' .lc-steps span{display:inline-flex;gap:5px;align-items:center;padding:4px 10px;border-radius:999px;background:rgba(23,23,23,.09);color:#171717;font-size:11.5px;font-weight:600;line-height:1.2}'
    +S+' .lc-steps span.is-done{background:#171717;color:#F1CA4B}'
    +S+' .lc-steps svg{width:13px;height:13px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}'
    +S+' .lc-steps b{font-weight:800}'
    +S+' .lc-terms{margin:14px 0 0;padding:0;color:rgba(23,23,23,.72);font-size:11.5px;line-height:1.45}'
    +S+' .lc-powered{margin:16px 0 0;padding-top:12px;border-top:1px solid rgba(23,23,23,.12);color:rgba(23,23,23,.78);font-size:12px;font-weight:600;text-align:center;letter-spacing:-.01em}'
    +S+' .lc-powered strong{font-family:"Plus Jakarta Sans",Inter,sans-serif;font-weight:800;color:#171717}'
    +'.lc-wrap{display:grid;gap:10px}'
    +'.lc-banner{display:flex;gap:12px;align-items:center;margin:0;padding:14px 18px;border-radius:18px;background:#171717;color:#FFFFFF;font-family:"Plus Jakarta Sans",Inter,sans-serif;font-size:14.5px;font-weight:700;line-height:1.35;box-shadow:0 12px 26px -18px rgba(23,23,23,.45)}'
    +'.lc-banner svg{flex:none;width:24px;height:24px;fill:none;stroke:#F1CA4B;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}'
    +'.lc-banner .lc-bf{width:26px;height:20px;fill:#F1CA4B;stroke:none}'
    +'.lc-banner.is-done{background:#15803D;color:#FFFFFF}'
    +'.lc-banner.is-done svg{stroke:#FFFFFF}.lc-banner.is-done .lc-bf{fill:#FFFFFF}'
    +S+'.is-preview{padding:18px;border-radius:20px}'+S+'.is-preview .lc-label{font-size:17px;margin-bottom:14px}'+S+'.is-preview .stamp-row{gap:8px;margin-bottom:14px}'+S+'.is-preview .stamp-row i{font-size:12px}'+S+'.is-preview .lc-prog-head{font-size:12.5px}'
    +'.lc-wrap.is-preview .lc-banner{padding:11px 14px;border-radius:14px;font-size:12.5px}.lc-wrap.is-preview .lc-banner svg{width:20px;height:20px}'
    +'@media (max-width:420px){'+S+':not(.is-preview){padding:18px;border-radius:22px}'+S+':not(.is-preview) .lc-label{font-size:19px}'+S+':not(.is-preview) .stamp-row{gap:8px}}';

  function injectCss(){if(typeof document==='undefined'||document.getElementById('loyalty-card-design-css'))return;var s=document.createElement('style');s.id='loyalty-card-design-css';s.textContent=CSS;document.head.appendChild(s)}

  // card: business_name, name, reward_description, terms, points_required, logo, placeholder, design, lang, extra_rewards [{at, description}]
  // opts.fresh: how many of the last filled stamps were just earned (animated).
  function html(card,points,preview,opts){
    injectCss();
    var fresh=Math.max(0,Number(opts&&opts.fresh)||0),d=clean(card.design),en=card.lang==='en';
    var required=Number(card.points_required)||10,have=Math.max(0,Math.min(Number(points)||0,required));
    var pct=required>0?Math.round((have/required)*100):0;
    var tag=preview?'h2':'h1';
    var hasLogo=/^(https:|blob:)/.test(card.logo||'');
    var logo=hasLogo?'<img class="public-logo" src="'+e(card.logo)+'" alt="">':card.placeholder?'<span class="logo-placeholder">'+(en?'Your logo':'Votre logo')+'</span>':'<span class="lc-mark" aria-hidden="true">'+butterfly()+'</span>';
    var tiers={};(Array.isArray(card.extra_rewards)?card.extra_rewards:[]).forEach(function(x){var a=Number(x&&x.at);if(a>=1&&a<required&&x.description)tiers[a]=String(x.description)});
    var next=Object.keys(tiers).map(Number).sort(function(a,b){return a-b}).filter(function(a){return a>have})[0]||required;
    var left=next-have,reward=next<required?tiers[next]:card.reward_description||'';
    var banner=left<=0?(en?'Reward unlocked: ':'Récompense débloquée : ')+reward:(en?left+' more stamp'+(left>1?'s':'')+' until: ':'Encore '+left+' tampon'+(left>1?'s':'')+' avant : ')+reward;
    var steps=Object.keys(tiers).length?'<p class="lc-steps">'+Object.keys(tiers).map(Number).sort(function(a,b){return a-b}).concat([required]).map(function(a){return'<span class="'+(a<=have?'is-done':'')+'">'+svg(GIFT)+'<b>'+a+'</b> '+e(a<required?tiers[a]:card.reward_description||'')+'</span>'}).join('')+'</p>':'';
    var cols=required<=6?required:required===8||required===16?4:required===12||required===18?6:5;
    var stamps=Array.from({length:required},function(_,i){
      var filled=i<have,isFresh=filled&&i>=have-fresh,isTier=!!tiers[i+1];
      return '<i class="'+(filled?'filled':'')+(isFresh?' fresh':'')+(isTier?' lc-tier':'')+'" style="--i:'+i+'">'+(filled?butterfly():(i+1))+'</i>';
    }).join('');
    var progressLabel=have+' / '+required+' '+(en?'stamps collected':'tampons collectés');
    var poweredLabel=(en?'Powered by ':'Propulsé par ')+'<strong>stamup.</strong>';
    return '<div class="lc-wrap'+(preview?' is-preview':'')+'"><section class="public-loyalty lc'+(preview?' is-preview':'')+'">'
      +'<header><div class="lc-biz">'+logo+'<small>'+e(card.business_name)+'</small></div><span class="lc-wordmark" aria-hidden="true">'+butterfly()+'stamup.</span></header>'
      +'<'+tag+' class="lc-label">'+e(card.name||(en?'Your loyalty is blooming.':'Votre fidélité s’épanouit.'))+'</'+tag+'>'
      +(d.tagline?'<p class="card-tagline">'+e(d.tagline)+'</p>':'')
      +'<div class="stamp-row" style="--stamps:'+cols+'" aria-hidden="true">'+stamps+'</div>'
      +'<div class="lc-prog"><div class="lc-prog-head" aria-label="'+e(progressLabel)+'"><span>'+e(progressLabel)+'</span></div><div class="lc-prog-bar" aria-hidden="true"><span style="width:'+pct+'%"></span></div></div>'
      +steps
      +(card.terms?'<p class="lc-terms card-terms">'+e(card.terms)+'</p>':'')
      +'<p class="lc-powered">'+poweredLabel+'</p></section>'
      +'<p class="lc-banner'+(left<=0?' is-done':'')+'">'+butterfly()+'<span>'+e(banner)+'</span></p></div>';
  }
  return{html:html,ink:ink,clean:clean,ICONS:ICONS,DESIGN:DESIGN,BRAND:BRAND,BUTTERFLY_PATH:BUTTERFLY_PATH};
})();
