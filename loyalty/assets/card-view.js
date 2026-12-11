// The loyalty card as customers see it. Shared by the public card, the shop dashboard and the admin preview.
// Default look: the SB Marketing template (navy card, yellow stamps). Shops change stamps, reward, logo and colours.
window.LoyaltyCard=(function(){
  'use strict';
  function e(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  // Black or white text, whichever reads better on the shop's colour.
  function ink(hex){
    var l=[1,3,5].map(function(i){var c=parseInt(hex.substr(i,2),16)/255;return c<=.03928?c/12.92:Math.pow((c+.055)/1.055,2.4)});
    return .2126*l[0]+.7152*l[1]+.0722*l[2]>.179?'#07110d':'#ffffff';
  }
  function svg(p){return '<svg viewBox="0 0 24 24">'+p+'</svg>'}
  var ICONS={
    check:'<path d="m6 12.5 4 4 8-9"/>',
    gift:'<path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-2 0-5-.6-5-2.6C7 2 11 2.5 12 7Zm0 0c2 0 5-.6 5-2.6C17 2 13 2.5 12 7Z"/>',
    star:'<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9Z"/>',
    heart:'<path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10Z"/>',
    coffee:'<path d="M5 8h12v6a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5V8ZM17 10h1.5a2.5 2.5 0 0 1 0 5H17M8 3v2M11 3v2M14 3v2"/>',
    scissors:'<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.1 8.1 20 20M8.1 15.9 20 4"/>',
    utensils:'<path d="M5 3v8a2 2 0 0 0 2 2v8M9 3v8a2 2 0 0 1-2 2M7 3v6M17 21V3c-2 1.5-3 4-3 7v3h3"/>',
    paw:'<circle cx="7" cy="10" r="1.8"/><circle cx="10.5" cy="6" r="1.8"/><circle cx="14.5" cy="6" r="1.8"/><circle cx="18" cy="10" r="1.8"/><path d="M12.5 11c-3 0-5.5 4-5.5 6.2C7 19 8.5 20 10 19.6c1-.3 1.6-.6 2.5-.6s1.5.3 2.5.6c1.5.4 3-.6 3-2.4C18 15 15.5 11 12.5 11Z"/>',
    flower:'<circle cx="12" cy="12" r="2.5"/><path d="M12 9.5C10 6 10.5 3 12 3s2 3 0 6.5ZM12 14.5c2 3.5 1.5 6.5 0 6.5s-2-3 0-6.5ZM9.5 12C6 14 3 13.5 3 12s3-2 6.5 0ZM14.5 12c3.5-2 6.5-1.5 6.5 0s-3 2-6.5 0Z"/>',
    smile:'<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01"/>',
    bag:'<path d="M5 8h14l-1 12H6L5 8ZM9 8V6a3 3 0 0 1 6 0v2"/>',
    trophy:'<path d="M8 4h8v5a4 4 0 0 1-8 0V4ZM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4v3h-4z"/>',
    crown:'<path d="m3 8 4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8Z"/>'
  };
  // Allowed design values (the database keeps the same list).
  var DESIGN={background:['solid','gradient','dots','lines'],stamp_icon:['check','star','heart','coffee','scissors','utensils','paw','flower','smile','bag'],reward_icon:['gift','star','heart','coffee','trophy','crown'],stamp_shape:['circle','rounded','square'],empty_style:['dashed','solid','soft'],font:['modern','classic','elegant','rounded'],corner:['round','soft','sharp'],header_align:['left','center'],logo_size:['s','m','l']};
  function hex(v){return /^#[0-9a-f]{6}$/i.test(v||'')?v:''}
  function clean(d){
    d=d&&typeof d==='object'?d:{};var o={};
    Object.keys(DESIGN).forEach(function(k){if(DESIGN[k].indexOf(d[k])>=0)o[k]=d[k]});
    ['text_color','accent_color','gradient_to'].forEach(function(k){if(hex(d[k]))o[k]=d[k]});
    ['show_business_name','logo_plate'].forEach(function(k){if(typeof d[k]==='boolean')o[k]=d[k]});
    if(typeof d.tagline==='string'&&d.tagline.trim())o.tagline=d.tagline.trim().slice(0,80);
    return o;
  }
  // SB Marketing brand template: navy card, yellow stamps and a yellow progress banner.
  var BRAND={paper:'#111827',accent:'#F1CA4B'};
  function lum(h){return[1,3,5].map(function(i){var c=parseInt(h.substr(i,2),16)/255;return c<=.03928?c/12.92:Math.pow((c+.055)/1.055,2.4)}).reduce(function(a,c,i){return a+c*[.2126,.7152,.0722][i]},0)}
  function contrast(a,b){var x=lum(a),y=lum(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
  var S='.public-loyalty.lc';
  var CSS=S+'{position:relative;display:flex;flex-direction:column;min-height:0;padding:20px;border-radius:22px;color:var(--card-ink);overflow:hidden;box-shadow:0 18px 40px -20px rgba(11,18,32,.6)}'
    +S+' header{display:flex;gap:10px;align-items:center;min-height:0;margin:0 0 16px}'
    +S+' header small{font-size:14px;font-weight:700;line-height:1.25;opacity:1}'
    +S+' .lc-mark{display:grid;flex:none;place-items:center;width:36px;height:36px;border-radius:50%;background:var(--card-accent);color:var(--card-accent-ink)}'
    +S+' .lc-mark svg{width:19px;height:19px}'
    +S+' .public-logo{display:block;max-width:96px;max-height:40px;padding:4px;border-radius:8px;background:#fff;object-fit:contain}'
    +S+' .logo-placeholder{display:grid;flex:none;place-items:center;width:46px;height:36px;border:1.5px dashed currentColor;border-radius:8px;font-size:9px;font-weight:600;line-height:1.1;text-align:center;opacity:.8}'
    +S+' .lc-label{margin:0;color:var(--card-accent);font-size:15px;font-weight:700;line-height:1.3;letter-spacing:0;overflow-wrap:anywhere}'
    +S+' .lc-count{display:flex;gap:8px;align-items:baseline;margin:6px 0 18px;line-height:1}'
    +S+' .lc-count b{font-size:46px;font-weight:800;letter-spacing:-.03em;font-variant-numeric:tabular-nums}'
    +S+' .lc-count em{font-size:17px;font-style:normal;font-weight:500;opacity:.7}'
    +S+' svg{flex:none;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}'
    +S+' .stamp-row{display:grid;grid-template-columns:repeat(var(--stamps,5),minmax(0,1fr));gap:10px;max-width:none}'
    +S+' .stamp-row i{display:grid;place-items:center;aspect-ratio:1;border:1.5px dashed color-mix(in srgb,var(--card-ink) 32%,transparent);border-radius:50%;background:transparent;color:color-mix(in srgb,var(--card-ink) 38%,transparent);box-shadow:none}'
    +S+' .stamp-row i svg{width:50%;height:50%;stroke:currentColor;stroke-width:1.8}'
    +S+' .stamp-row i.filled{border:1.5px solid var(--card-accent);background:var(--card-accent);color:var(--card-accent-ink);box-shadow:0 6px 14px -6px rgba(0,0,0,.5)}'
    +S+' .stamp-row i.filled svg{stroke:var(--card-accent-ink);stroke-width:2}'
    +S+' .lc-terms{margin:16px 0 0;padding:0;font-size:11px;line-height:1.4;opacity:.65}'
    +S+' .card-tagline{margin:-10px 0 16px;font-size:13px;line-height:1.35;opacity:.8}'
    +S+' .stamp-row i.lc-tier:not(.filled){border:1.5px solid var(--card-accent);color:var(--card-accent)}'
    +S+' .lc-steps{display:flex;flex-wrap:wrap;gap:6px;margin:14px 0 0;padding:0}'
    +S+' .lc-steps span{display:inline-flex;gap:5px;align-items:center;padding:4px 9px;border-radius:999px;background:color-mix(in srgb,var(--card-ink) 10%,transparent);font-size:11.5px;font-weight:600;line-height:1.2}'
    +S+' .lc-steps span.is-done{background:var(--card-accent);color:var(--card-accent-ink)}'
    +S+' .lc-steps svg{width:13px;height:13px}'+S+' .lc-steps b{font-weight:800}'
    +S+' .stamp-row i.fresh{animation:lcStamp .7s cubic-bezier(.3,1.6,.5,1) both;animation-delay:calc(.3s + var(--i,0) * 50ms)}'
    +'@keyframes lcStamp{0%{transform:scale(.2) rotate(-25deg);opacity:0}60%{transform:scale(1.18) rotate(6deg);opacity:1}100%{transform:none}}'
    +'@media (prefers-reduced-motion:reduce){'+S+' .stamp-row i.fresh{animation:none}}'
    +'.lc-wrap{display:grid;gap:10px}'
    +'.lc-banner{display:flex;gap:12px;align-items:center;margin:0;padding:14px 16px;border-radius:18px;background:var(--card-accent);color:var(--card-accent-ink);font-size:15px;font-weight:700;line-height:1.3;box-shadow:0 10px 24px -16px rgba(11,18,32,.5)}'
    +'.lc-banner svg{flex:none;width:30px;height:30px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}'
    +'.lc-banner.is-done{background:#16a34a;color:#fff}'
    +S+'.is-preview{padding:16px;border-radius:18px}'+S+'.is-preview .lc-count b{font-size:36px}'+S+'.is-preview .stamp-row{gap:7px}'+S+'.is-preview .lc-label{font-size:13px}'
    +'.lc-wrap.is-preview .lc-banner{padding:11px 13px;border-radius:14px;font-size:12.5px}.lc-wrap.is-preview .lc-banner svg{width:24px;height:24px}'
    +S+'.shape-rounded .stamp-row i{border-radius:28%}'+S+'.shape-square .stamp-row i{border-radius:10%}'
    +S+'.empty-solid .stamp-row i:not(.filled){border-style:solid}'+S+'.empty-soft .stamp-row i:not(.filled){border-color:transparent;background:color-mix(in srgb,var(--card-ink) 10%,transparent)}'
    +S+'.font-classic .lc-count b,'+S+'.font-classic .lc-label{font-family:Georgia,"Times New Roman",serif}'
    +S+'.font-elegant .lc-count b,'+S+'.font-elegant .lc-label{font-family:Didot,"Bodoni 72","Playfair Display",Georgia,serif;font-weight:600}'
    +S+'.font-rounded{font-family:ui-rounded,"SF Pro Rounded",Nunito,"Arial Rounded MT Bold",system-ui,sans-serif}'
    +S+'.corner-soft{border-radius:12px}'+S+'.corner-sharp{border-radius:4px}'
    +S+'.align-center header{flex-direction:column;justify-content:center}'+S+'.align-center .lc-label,'+S+'.align-center .card-tagline,'+S+'.align-center .lc-terms{text-align:center}'+S+'.align-center .lc-count{justify-content:center}'
    +S+'.logo-s .public-logo{max-height:30px;max-width:76px}'+S+'.logo-l .public-logo{max-height:64px;max-width:150px}'
    +S+'.no-plate .public-logo{padding:0;background:transparent}'+S+'.no-name header small{display:none}'
    +'@media (max-width:420px){'+S+':not(.is-preview) .lc-count b{font-size:40px}'+S+':not(.is-preview) .stamp-row{gap:8px}}';
  function injectCss(){if(typeof document==='undefined'||document.getElementById('loyalty-card-design-css'))return;var s=document.createElement('style');s.id='loyalty-card-design-css';s.textContent=CSS;document.head.appendChild(s)}
  function background(color,d,text,custom){
    if(d.background==='gradient')return'background:linear-gradient(135deg,'+color+','+(d.gradient_to||(text==='#ffffff'?'#000000':'#ffffff'))+')';
    if(d.background==='dots')return'background:radial-gradient(color-mix(in srgb,'+text+' 16%,transparent) 1.2px,transparent 1.6px) 0 0/14px 14px,'+color;
    if(d.background==='lines')return'background:repeating-linear-gradient(135deg,color-mix(in srgb,'+text+' 9%,transparent) 0 2px,transparent 2px 13px),'+color;
    return custom?'background:'+color:'background:radial-gradient(circle at 100% 0,rgba(241,202,75,.16),transparent 48%),'+color;
  }
  var STORE='<path d="M4 10v10h16V10M3 6l2-3h14l2 3v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0V6ZM10 20v-5h4v5"/>';
  // card: business_name, name, reward_description, terms, points_required, primary_color, logo, placeholder, design, lang, extra_rewards [{at, description}]
  // opts.fresh: how many of the last filled stamps were just earned (they get a small animation).
  function html(card,points,preview,opts){
    injectCss();
    var fresh=Math.max(0,Number(opts&&opts.fresh)||0),d=clean(card.design),en=card.lang==='en';
    var custom=hex(card.primary_color),color=custom||BRAND.paper,text=d.text_color||ink(color),required=Number(card.points_required)||10,have=Math.max(0,Math.min(Number(points)||0,required));
    var accent=d.accent_color||BRAND.accent;if(contrast(accent,color)<1.8)accent=text;
    var stampIcon=svg(ICONS[d.stamp_icon||'star']),rewardIcon=svg(ICONS[d.reward_icon||'gift']),tag=preview?'h2':'h1';
    var cls=['public-loyalty','lc'];if(preview)cls.push('is-preview');
    if(d.stamp_shape&&d.stamp_shape!=='circle')cls.push('shape-'+d.stamp_shape);if(d.empty_style&&d.empty_style!=='dashed')cls.push('empty-'+d.empty_style);
    if(d.font&&d.font!=='modern')cls.push('font-'+d.font);if(d.corner&&d.corner!=='round')cls.push('corner-'+d.corner);
    if(d.header_align==='center')cls.push('align-center');if(d.logo_size&&d.logo_size!=='m')cls.push('logo-'+d.logo_size);
    if(d.logo_plate===false)cls.push('no-plate');if(d.show_business_name===false)cls.push('no-name');
    var vars='--card-ink:'+text+';--card-paper:'+color+';--card-accent:'+accent+';--card-accent-ink:'+ink(accent);
    var logo=/^(https:|blob:)/.test(card.logo||'')?'<img class="public-logo" src="'+e(card.logo)+'" alt="">':card.placeholder?'<span class="logo-placeholder">'+(en?'Your logo':'Votre logo')+'</span>':'<span class="lc-mark" aria-hidden="true">'+svg(STORE)+'</span>';
    var tiers={};(Array.isArray(card.extra_rewards)?card.extra_rewards:[]).forEach(function(x){var a=Number(x&&x.at);if(a>=1&&a<required&&x.description)tiers[a]=String(x.description)});
    var next=Object.keys(tiers).map(Number).sort(function(a,b){return a-b}).filter(function(a){return a>have})[0]||required;
    var left=next-have,reward=next<required?tiers[next]:card.reward_description||'';
    var banner=left<=0?(en?'Reward unlocked: ':'Récompense débloquée : ')+reward:(en?left+' more visit'+(left>1?'s':'')+' until: ':'Encore '+left+' visite'+(left>1?'s':'')+' avant : ')+reward;
    var steps=Object.keys(tiers).length?'<p class="lc-steps">'+Object.keys(tiers).map(Number).sort(function(a,b){return a-b}).concat([required]).map(function(a){return'<span class="'+(a<=have?'is-done':'')+'">'+svg(ICONS.gift)+'<b>'+a+'</b> '+e(a<required?tiers[a]:card.reward_description||'')+'</span>'}).join('')+'</p>':'';
    return '<div class="lc-wrap'+(preview?' is-preview':'')+'" style="'+vars+'"><section class="'+cls.join(' ')+'" style="'+vars+';color:'+text+';'+background(color,d,text,!!custom)+'">'
      +'<header>'+logo+'<small>'+e(card.business_name)+'</small></header>'
      +'<'+tag+' class="lc-label">'+e(card.name||(en?'Your loyalty card':'Votre carte de fidélité'))+'</'+tag+'>'
      +(d.tagline?'<p class="card-tagline">'+e(d.tagline)+'</p>':'')
      +'<p class="lc-count" aria-label="'+have+' / '+required+' '+(en?'visits':'visites')+'"><b>'+have+'/'+required+'</b><em>'+(en?'visits':'visites')+'</em></p>'
      +'<div class="stamp-row" style="--stamps:'+(required<=6?required:required===8||required===16?4:required===12||required===18?6:5)+'" aria-hidden="true">'+Array.from({length:required},function(_,i){return '<i class="'+(i<have?'filled'+(i>=have-fresh?' fresh':''):'')+(tiers[i+1]?' lc-tier':'')+'" style="--i:'+i+'">'+((i===required-1||tiers[i+1])&&i>=have?rewardIcon:stampIcon)+'</i>'}).join('')+'</div>'
      +steps+(card.terms?'<p class="lc-terms card-terms">'+e(card.terms)+'</p>':'')+'</section>'
      +'<p class="lc-banner'+(left<=0?' is-done':'')+'">'+rewardIcon+'<span>'+e(banner)+'</span></p></div>';
  }
  return{html:html,ink:ink,clean:clean,ICONS:ICONS,DESIGN:DESIGN,BRAND:BRAND};
})();
