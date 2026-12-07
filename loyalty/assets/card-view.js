// The loyalty card as customers see it. Shared by the public card, the shop dashboard and the admin preview.
window.LoyaltyCard=(function(){
  'use strict';
  function e(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  // Black or white text, whichever reads better on the shop's colour.
  function ink(hex){
    var l=[1,3,5].map(function(i){var c=parseInt(hex.substr(i,2),16)/255;return c<=.03928?c/12.92:Math.pow((c+.055)/1.055,2.4)});
    return .2126*l[0]+.7152*l[1]+.0722*l[2]>.179?'#07110d':'#ffffff';
  }
  // card: business_name, name, reward_description, terms, points_required, primary_color, logo
  function html(card,points,preview){
    var color=/^#[0-9a-f]{6}$/i.test(card.primary_color||'')?card.primary_color:'',required=Number(card.points_required)||10,tag=preview?'h2':'h1';
    var logo=/^(https:|blob:)/.test(card.logo||'')?'<img class="public-logo" src="'+e(card.logo)+'" alt="">':'';
    return '<section class="public-loyalty'+(preview?' is-preview':'')+'"'+(color?' style="background:'+color+';color:'+ink(color)+'"':'')+'>'+logo+'<small>'+e(card.business_name)+'</small><'+tag+'>'+e(card.name)+'</'+tag+'><p>'+e(card.reward_description)+'</p><div class="stamp-row" aria-hidden="true">'+Array.from({length:required},function(_,i){return '<i class="'+(i<points?'filled':'')+'"></i>'}).join('')+'</div><p>'+e(card.terms)+'</p></section>';
  }
  return{html:html};
})();
