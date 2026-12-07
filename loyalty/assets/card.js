// Public loyalty card, opened by the shop's QR code (/loyalty/card/?token=…).
// Scanning the code counts one visit a day. The address then becomes "&view=1", so reloading
// the page or opening it from a bookmark shows the card without adding a visit.
(async function(){
  'use strict';
  var cfg=window.SB_SUPABASE,db=window.supabase.createClient(cfg.url,cfg.key),root=document.querySelector('[data-public]');
  var params=new URLSearchParams(location.search),token=params.get('token'),viewOnly=params.get('view')==='1',key='sb_loyalty_member_'+token;
  var locales=(navigator.languages||[navigator.language||'fr']).map(function(l){return String(l).slice(0,2).toLowerCase()});
  var english=(locales.find(function(l){return l==='fr'||l==='en'})||'en')==='en';
  var t=english?{
    page:'My digital loyalty card',kicker:'DIGITAL CARD',card:'My loyalty card',reward:'Your visits earn rewards.',terms:'Show your card on your next visit.',
    create:'Create my card',free:'Free to join, with no app to download.',first:'First name *',last:'Last name',email:'Email *',phone:'Phone',
    consent:'I accept the <a href="/en/politique-de-confidentialite/" target="_blank" rel="noopener">privacy policy</a> and the management of my loyalty card.',
    submit:'Create my card for free',creating:'Creating…',retry:'Try again',hello:'Hello',welcome:'Welcome',
    approved:'Your visit has been counted. Thank you!',pending:'Your visit is recorded. It will be counted once the shop confirms it.',
    already_today:'Today’s visit is already on your card. See you soon!',membership_inactive:'Your card is not active. Please ask the shop.',view:'Here is your loyalty card.',
    unlocked:'Well done, you have unlocked your reward!',available:'Reward available: show this screen at the till.',
    visits:function(n){return n===1?'visit':'visits'},left:function(n){return '<strong>'+n+'</strong> more '+(n===1?'visit':'visits')+' until your next reward.'},
    keep:'Bookmark this page to find your card again. Scan the shop’s QR code on each visit.',
    incomplete:'This card link is incomplete.',unavailable:'This loyalty card is not available.',offline:'Your card could not be loaded. Check your connection, then scan the QR code again.',
    invalid_email:'Please check your email address.',first_name_required:'Please enter your first name.',failed:'Your card could not be created. Please try again.'
  }:{
    page:'Ma carte de fidélité digitale',kicker:'CARTE DIGITALE',card:'Ma fidélité',reward:'Vos visites vous récompensent.',terms:'Présentez votre carte lors de votre prochaine visite.',
    create:'Créer ma carte',free:'Inscription gratuite, sans application à télécharger.',first:'Prénom *',last:'Nom',email:'E-mail *',phone:'Téléphone',
    consent:'J’accepte la <a href="/politique-de-confidentialite/" target="_blank" rel="noopener">politique de confidentialité</a> et la gestion de ma carte de fidélité.',
    submit:'Créer ma carte gratuitement',creating:'Création…',retry:'Réessayer',hello:'Bonjour',welcome:'Bienvenue',
    approved:'Votre visite est comptée. Merci !',pending:'Votre visite est enregistrée. Elle sera comptée après validation par le commerce.',
    already_today:'Votre visite du jour est déjà sur votre carte. À bientôt !',membership_inactive:'Votre carte n’est pas active. Demandez au commerce.',view:'Voici votre carte de fidélité.',
    unlocked:'Bravo, votre récompense est débloquée !',available:'Récompense disponible : présentez cet écran en caisse.',
    visits:function(n){return n>1?'visites':'visite'},left:function(n){return 'Encore <strong>'+n+'</strong> '+(n>1?'visites':'visite')+' avant votre prochaine récompense.'},
    keep:'Ajoutez cette page à vos favoris pour retrouver votre carte. À chaque passage, scannez le QR code du commerce.',
    incomplete:'Lien de carte incomplet.',unavailable:'Cette carte de fidélité n’est pas disponible.',offline:'Votre carte n’a pas pu être chargée. Vérifiez votre connexion, puis scannez à nouveau le QR code.',
    invalid_email:'Vérifiez votre adresse e-mail.',first_name_required:'Indiquez votre prénom.',failed:'Votre carte n’a pas pu être créée. Réessayez.'
  };
  document.documentElement.lang=english?'en':'fr';document.title=t.page;

  function e(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function one(d){return Array.isArray(d)?d[0]:d}
  function getMember(){try{return localStorage.getItem(key)}catch(x){return null}}
  function setMember(v){try{v?localStorage.setItem(key,v):localStorage.removeItem(key)}catch(x){}}
  function error(message){root.innerHTML='<div class="notice error">'+message+'</div>'}

  function shell(p,points,right){
    var required=Number(p.points_required)||10;
    return '<div class="public-grid"><section class="public-loyalty"><small>'+e(p.business_name||t.kicker)+'</small><h1>'+e(p.name||t.card)+'</h1><p>'+e(p.reward_description||t.reward)+'</p><div class="stamp-row" aria-hidden="true">'+Array.from({length:required},function(_,i){return '<i class="'+(i<points?'filled':'')+'"></i>'}).join('')+'</div><p>'+e(p.terms||t.terms)+'</p></section>'+right+'</div>';
  }

  function showMember(p,m,isNew){
    var points=Number(m.points_balance)||0,required=Number(m.points_required||p.points_required)||10,visit=m.visit||{};
    var message=visit.reward_unlocked?t.unlocked:t[visit.result]||t.view;
    root.innerHTML=shell(p,points,'<section class="public-form"><h2>'+(isNew?t.welcome:t.hello)+' '+e(m.first_name||'')+'</h2><p role="status">'+message+'</p>'+(Number(m.available_rewards)>0?'<p class="notice"><strong>'+t.available+'</strong></p>':'')+'<div class="member-balance"><div><strong>'+points+'</strong><span> '+t.visits(points)+'</span></div></div><p>'+t.left(Math.max(0,required-points))+'</p><p class="notice">'+t.keep+'</p></section>');
    history.replaceState(null,'',location.pathname+'?token='+encodeURIComponent(token)+'&view=1');
  }

  function showForm(p){
    root.innerHTML=shell(p,0,'<section class="public-form"><h2>'+t.create+'</h2><p>'+t.free+'</p><form data-enroll><label class="lp-field"><span>'+t.first+'</span><input name="first_name" autocomplete="given-name" required></label><label class="lp-field"><span>'+t.last+'</span><input name="last_name" autocomplete="family-name"></label><label class="lp-field"><span>'+t.email+'</span><input name="email" type="email" autocomplete="email" required></label><label class="lp-field"><span>'+t.phone+'</span><input name="phone" type="tel" autocomplete="tel"></label><label style="font-size:.78rem"><input type="checkbox" name="consent" required> '+t.consent+'</label><button class="lp-primary green">'+t.submit+'</button><p class="lp-message" data-message role="alert"></p></form></section>');
    var f=root.querySelector('[data-enroll]');
    f.onsubmit=async function(ev){
      ev.preventDefault();var b=f.querySelector('button'),v=Object.fromEntries(new FormData(f));b.disabled=true;b.textContent=t.creating;
      var r=await db.rpc('public_enroll_loyalty',{p_public_token:token,p_first_name:v.first_name,p_email:v.email,p_last_name:v.last_name||null,p_phone:v.phone||null,p_email_marketing:false,p_sms_marketing:false,p_policy_version:'2026-12-06'});
      if(r.error){f.querySelector('[data-message]').textContent=r.error.message==='programme_unavailable'?t.unavailable:t[r.error.message]||t.failed;b.disabled=false;b.textContent=t.retry;return}
      // Enrolment already counts today's visit.
      var m=one(r.data);setMember(m.member_token);showMember(p,m,m.is_new);
    };
  }

  if(!token){error(t.incomplete);return}
  var r=await db.rpc('get_public_loyalty_program',{p_public_token:token});
  if(r.error){error(t.offline);return}
  var p=one(r.data);if(!p){error(t.unavailable);return}
  var member=getMember();
  if(member){
    // A paused programme still shows the card but counts nothing.
    var count=!viewOnly&&p.status==='active';
    var c=await db.rpc(count?'public_loyalty_scan':'public_loyalty_card',{p_public_token:token,p_member_token:member});
    if(c.error){error(t.offline);return}
    if(c.data){showMember(p,one(c.data),false);return}
    setMember(null); // the card no longer exists
  }
  if(p.status!=='active'){error(t.unavailable);return}
  showForm(p);
})();
