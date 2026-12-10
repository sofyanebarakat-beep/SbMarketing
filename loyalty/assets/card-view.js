// The loyalty card as customers see it. Shared by the public card, the shop dashboard and the admin preview.
window.LoyaltyCard=(function(){
  'use strict';
  function e(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  // Black or white text, whichever reads better on the shop's colour.
  function ink(hex){
    var l=[1,3,5].map(function(i){var c=parseInt(hex.substr(i,2),16)/255;return c<=.03928?c/12.92:Math.pow((c+.055)/1.055,2.4)});
    return .2126*l[0]+.7152*l[1]+.0722*l[2]>.179?'#07110d':'#ffffff';
  }
  var GIFT='<svg viewBox="0 0 24 24"><path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-2 0-5-.6-5-2.6C7 2 11 2.5 12 7Zm0 0c2 0 5-.6 5-2.6C17 2 13 2.5 12 7Z"/></svg>',CHECK='<svg viewBox="0 0 24 24"><path d="m6 12.5 4 4 8-9"/></svg>';
  // card: business_name, name, reward_description, terms, points_required, primary_color, logo, placeholder
  // opts.fresh: how many of the last filled stamps were just earned (they get a small animation).
  function html(card,points,preview,opts){
    var fresh=Math.max(0,Number(opts&&opts.fresh)||0);
    var color=/^#[0-9a-f]{6}$/i.test(card.primary_color||'')?card.primary_color:'',text=color?ink(color):'#07110d',required=Number(card.points_required)||10,tag=preview?'h2':'h1';
    var logo=/^(https:|blob:)/.test(card.logo||'')?'<img class="public-logo" src="'+e(card.logo)+'" alt="">':card.placeholder?'<span class="logo-placeholder">Votre logo</span>':'';
    return '<section class="public-loyalty'+(preview?' is-preview':'')+'" style="--card-ink:'+text+';--card-paper:'+(color||'#a9fb68')+(color?';background:'+color:'')+'"><header>'+logo+'<small>'+e(card.business_name)+'</small></header><'+tag+'>'+e(card.name)+'</'+tag+'><p class="card-reward">'+GIFT+'<span>'+e(card.reward_description)+'</span></p><div class="stamp-row" style="--stamps:'+(required===8?4:required===12?6:5)+'" aria-hidden="true">'+Array.from({length:required},function(_,i){return '<i class="'+(i<points?'filled'+(i>=points-fresh?' fresh':''):'')+'" style="--i:'+i+'">'+(i<points?CHECK:i===required-1?GIFT:'')+'</i>'}).join('')+'</div><p class="card-terms">'+e(card.terms)+'</p></section>';
  }
  return{html:html,ink:ink};
})();
