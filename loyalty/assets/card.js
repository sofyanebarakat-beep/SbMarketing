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
    consent:'I accept the <a href="/en/politique-de-confidentialite/#carte-fidelite" target="_blank" rel="noopener">privacy policy</a> and the management of my loyalty card.',
    submit:'Create my card for free',have:'I already have a card',find:'Find my card',findText:'Enter the email you signed up with. Today’s visit is added too.',finding:'Searching…',unknown:'No card was found with this email. Check it, or create your card.',back:'Create a new card',creating:'Creating…',retry:'Try again',hello:'Hello',welcome:'Welcome',
    approved:'Your visit has been counted. Thank you!',pending:'Your visit is recorded. It will be counted once the shop confirms it.',
    location_required:'Last step: confirm that you are at the shop to add today’s visit.',too_far:'You seem to be too far from the shop. Scan again when you are there.',location_imprecise:'Your position is not precise enough. Turn on precise location, move closer to the entrance, then try again.',confirm:'Confirm I am at the shop',locating:'Checking…',privacy:'Your position is only used for this check. It is not saved.',denied:'Location is blocked for this site. Allow it in your browser settings, then try again.',noposition:'Your position could not be found. Turn on location on your phone, then try again.',card_limit:'Too many cards were created from this phone today. Use “I already have a card”, or ask the shop.',scan_limit:'You have reached today’s scan limit. Your visit is already counted: see you next time!',already_today:'Today’s visit is already on your card. See you soon!',membership_inactive:'Your card is not active. Please ask the shop.',view:'Here is your loyalty card.',
    unlocked:'Well done, you have unlocked your reward!',available:'Reward available: show this screen at the till.',reviewTitle:'Enjoyed your visit?',reviewText:'Your feedback helps this business and other customers.',reviewButton:'Leave a Google review',
    visits:function(n){return n===1?'visit':'visits'},left:function(n){return '<strong>'+n+'</strong> more '+(n===1?'visit':'visits')+' until your next reward.'},
    keep:'Your card is saved on this phone. Next time, just scan the shop’s QR code: no need to sign up again.',
    incomplete:'This card link is incomplete.',unavailable:'This loyalty card is not available.',offline:'Your card could not be loaded. Check your connection, then scan the QR code again.',
    invalid_email:'Please check your email address.',first_name_required:'Please enter your first name.',failed:'Your card could not be created. Please try again.'
  }:{
    page:'Ma carte de fidélité digitale',kicker:'CARTE DIGITALE',card:'Ma fidélité',reward:'Vos visites vous récompensent.',terms:'Présentez votre carte lors de votre prochaine visite.',
    create:'Créer ma carte',free:'Inscription gratuite, sans application à télécharger.',first:'Prénom *',last:'Nom',email:'E-mail *',phone:'Téléphone',
    consent:'J’accepte la <a href="/politique-de-confidentialite/#carte-fidelite" target="_blank" rel="noopener">politique de confidentialité</a> et la gestion de ma carte de fidélité.',
    submit:'Créer ma carte gratuitement',have:'J’ai déjà une carte',find:'Retrouver ma carte',findText:'Saisissez l’e-mail de votre inscription. Votre visite du jour est ajoutée en même temps.',finding:'Recherche…',unknown:'Aucune carte trouvée avec cet e-mail. Vérifiez-le ou créez votre carte.',back:'Créer une nouvelle carte',creating:'Création…',retry:'Réessayer',hello:'Bonjour',welcome:'Bienvenue',
    approved:'Votre visite est comptée. Merci !',pending:'Votre visite est enregistrée. Elle sera comptée après validation par le commerce.',
    location_required:'Dernière étape : confirmez que vous êtes au commerce pour ajouter votre visite du jour.',too_far:'Vous semblez trop loin du commerce. Scannez à nouveau une fois sur place.',location_imprecise:'Votre position n’est pas assez précise. Activez la position exacte, rapprochez-vous de l’entrée, puis réessayez.',confirm:'Confirmer que je suis sur place',locating:'Vérification…',privacy:'Votre position sert uniquement à cette vérification. Elle n’est pas enregistrée.',denied:'La position est bloquée pour ce site. Autorisez-la dans les réglages du navigateur, puis réessayez.',noposition:'Votre position est introuvable. Activez la localisation du téléphone, puis réessayez.',card_limit:'Trop de cartes ont été créées avec ce téléphone aujourd’hui. Utilisez « J’ai déjà une carte » ou demandez au commerce.',scan_limit:'Vous avez atteint le nombre de scans du jour. Votre visite est déjà comptée : à bientôt !',already_today:'Votre visite du jour est déjà sur votre carte. À bientôt !',membership_inactive:'Votre carte n’est pas active. Demandez au commerce.',view:'Voici votre carte de fidélité.',
    unlocked:'Bravo, votre récompense est débloquée !',available:'Récompense disponible : présentez cet écran en caisse.',reviewTitle:'Votre visite vous a plu ?',reviewText:'Votre avis aide ce commerce et les prochains clients.',reviewButton:'Donner mon avis sur Google',
    visits:function(n){return n>1?'visites':'visite'},left:function(n){return 'Encore <strong>'+n+'</strong> '+(n>1?'visites':'visite')+' avant votre prochaine récompense.'},
    keep:'Votre carte est enregistrée sur ce téléphone. La prochaine fois, scannez simplement le QR code : aucune nouvelle inscription.',
    incomplete:'Lien de carte incomplet.',unavailable:'Cette carte de fidélité n’est pas disponible.',offline:'Votre carte n’a pas pu être chargée. Vérifiez votre connexion, puis scannez à nouveau le QR code.',
    invalid_email:'Vérifiez votre adresse e-mail.',first_name_required:'Indiquez votre prénom.',failed:'Votre carte n’a pas pu être créée. Réessayez.'
  };
  document.documentElement.lang=english?'en':'fr';document.title=t.page;

  function e(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function one(d){return Array.isArray(d)?d[0]:d}
  // The card is remembered on the phone, with a one-year cookie as a backup.
  function getMember(){
    try{var v=localStorage.getItem(key);if(v)return v}catch(x){}
    var c=document.cookie.split('; ').find(function(x){return x.indexOf(key+'=')===0});return c?c.slice(key.length+1):null;
  }
  function setMember(v){
    try{v?localStorage.setItem(key,v):localStorage.removeItem(key)}catch(x){}
    if(/^[\w-]+$/.test(token))document.cookie=key+'='+(v||'')+';path=/loyalty/card;max-age='+(v?31536000:0)+';SameSite=Lax'+(location.protocol==='https:'?';Secure':'');
  }
  function error(message){root.innerHTML='<div class="notice error">'+message+'</div>'}

  function shell(p,points,right){
    return '<div class="public-grid">'+window.LoyaltyCard.html({business_name:p.business_name||t.kicker,name:p.name||t.card,reward_description:p.reward_description||t.reward,terms:p.terms||t.terms,points_required:p.points_required,primary_color:p.primary_color,logo:p.card_logo_url},points)+right+'</div>';
  }

  // Some shops only count visits made on site.
  var NEAR=['location_required','too_far','location_imprecise'];
  function locate(){
    return new Promise(function(ok,no){
      if(!navigator.geolocation)return no({code:2});
      navigator.geolocation.getCurrentPosition(function(x){ok({p_latitude:x.coords.latitude,p_longitude:x.coords.longitude,p_accuracy:x.coords.accuracy})},no,{enableHighAccuracy:true,timeout:15000,maximumAge:0});
    });
  }
  // Already allowed on an earlier visit: no question is asked again.
  async function knownPosition(p){
    if(!p.location_required)return{};
    try{if((await navigator.permissions.query({name:'geolocation'})).state==='granted')return await locate()}catch(x){}
    return{};
  }
  function bindConfirm(p,isNew){
    var b=root.querySelector('[data-confirm]'),msg=root.querySelector('[data-confirm-message]');if(!b)return;
    b.onclick=async function(){
      b.disabled=true;b.textContent=t.locating;msg.textContent='';
      try{
        var position=await locate(),r=await db.rpc('public_loyalty_scan',Object.assign({p_public_token:token,p_member_token:getMember()},position));
        if(r.error||!r.data)throw r.error||{};
        showMember(p,one(r.data),isNew);
      }catch(x){msg.textContent=x.code===1?t.denied:x.code===2||x.code===3?t.noposition:t.offline;b.disabled=false;b.textContent=t.confirm}
    };
  }

  function showMember(p,m,isNew){
    var points=Number(m.points_balance)||0,required=Number(m.points_required||p.points_required)||10,visit=m.visit||{},near=NEAR.indexOf(visit.result)>-1;
    var message=visit.reward_unlocked?t.unlocked:t[visit.result]||t.view;
    root.innerHTML=shell(p,points,'<section class="public-form"><h2>'+(isNew?t.welcome:t.hello)+' '+e(m.first_name||'')+'</h2><p role="status">'+message+'</p>'+(near?'<button class="lp-primary green" type="button" data-confirm>'+t.confirm+'</button><p class="lp-message" role="alert" data-confirm-message></p><p><small>'+t.privacy+'</small></p>':'')+(Number(m.available_rewards)>0?'<p class="notice"><strong>'+t.available+'</strong></p>':'')+'<div class="member-balance"><div><strong>'+points+'</strong><span> '+t.visits(points)+'</span></div></div><p>'+t.left(Math.max(0,required-points))+'</p>'+(m.google_review_url?'<aside class="public-review"><div aria-hidden="true">★★★★★</div><h3>'+t.reviewTitle+'</h3><p>'+t.reviewText+'</p><a class="lp-primary" href="'+e(m.google_review_url)+'" target="_blank" rel="noopener">'+t.reviewButton+'</a></aside>':'')+'<p class="notice">'+t.keep+'</p></section>');
    bindConfirm(p,isNew);
    if(!near)history.replaceState(null,'',location.pathname+'?token='+encodeURIComponent(token)+'&view=1');
  }

  function showForm(p){
    root.innerHTML=shell(p,0,'<section class="public-form"><h2>'+t.create+'</h2><p>'+t.free+'</p><form data-enroll><label class="lp-field"><span>'+t.first+'</span><input name="first_name" autocomplete="given-name" required></label><label class="lp-field"><span>'+t.last+'</span><input name="last_name" autocomplete="family-name"></label><label class="lp-field"><span>'+t.email+'</span><input name="email" type="email" autocomplete="email" required></label><label class="lp-field"><span>'+t.phone+'</span><input name="phone" type="tel" autocomplete="tel"></label><label style="font-size:.78rem"><input type="checkbox" name="consent" required> '+t.consent+'</label><button class="lp-primary green">'+t.submit+'</button><p class="lp-message" data-message role="alert"></p></form><button class="lp-link-button" type="button" data-have>'+t.have+'</button></section>');
    var f=root.querySelector('[data-enroll]');
    root.querySelector('[data-have]').onclick=function(){showFind(p)};
    f.onsubmit=async function(ev){
      ev.preventDefault();var b=f.querySelector('button'),v=Object.fromEntries(new FormData(f));b.disabled=true;b.textContent=t.creating;
      var r=await db.rpc('public_enroll_loyalty',Object.assign({p_device:[screen.width,screen.height,window.devicePixelRatio,navigator.language].join('x'),p_public_token:token,p_first_name:v.first_name,p_email:v.email,p_last_name:v.last_name||null,p_phone:v.phone||null,p_email_marketing:false,p_sms_marketing:false,p_policy_version:'2026-12-07'},await knownPosition(p)));
      if(!r.error&&r.data&&r.data.error)r.error={message:r.data.error};
      if(r.error){f.querySelector('[data-message]').textContent=r.error.message==='programme_unavailable'?t.unavailable:t[r.error.message]||t.failed;b.disabled=false;b.textContent=t.retry;return}
      // Enrolment already counts today's visit.
      var m=one(r.data);setMember(m.member_token);showMember(p,m,m.is_new);
    };
  }

  // For a customer whose phone no longer remembers the card.
  function showFind(p){
    root.innerHTML=shell(p,0,'<section class="public-form"><h2>'+t.find+'</h2><p>'+t.findText+'</p><form data-find><label class="lp-field"><span>'+t.email+'</span><input name="email" type="email" autocomplete="email" required></label><button class="lp-primary green">'+t.find+'</button><p class="lp-message" data-message role="alert"></p></form><button class="lp-link-button" type="button" data-back>'+t.back+'</button></section>');
    var f=root.querySelector('[data-find]'),b=f.querySelector('button'),msg=f.querySelector('[data-message]');
    root.querySelector('[data-back]').onclick=function(){showForm(p)};f.elements.email.focus();
    f.onsubmit=async function(ev){
      ev.preventDefault();b.disabled=true;b.textContent=t.finding;msg.textContent='';
      var r=await db.rpc('public_loyalty_return',Object.assign({p_public_token:token,p_email:f.elements.email.value},await knownPosition(p))),m=one(r.data);
      if(r.error||!m){msg.textContent=!r.error?t.unknown:r.error.message==='programme_unavailable'?t.unavailable:t.offline;b.disabled=false;b.textContent=t.find;return}
      setMember(m.member_token);showMember(p,m,false);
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
    var c=await db.rpc(count?'public_loyalty_scan':'public_loyalty_card',Object.assign({p_public_token:token,p_member_token:member},count?await knownPosition(p):{}));
    if(c.error){error(t.offline);return}
    if(c.data){setMember(member);showMember(p,one(c.data),false);return}
    setMember(null); // the card no longer exists
  }
  if(p.status!=='active'){error(t.unavailable);return}
  showForm(p);
})();
