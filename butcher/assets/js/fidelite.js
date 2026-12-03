(function(){
  'use strict';
  var token=document.body.dataset.publicToken,config=window.BUTCHER_SUPABASE;
  if(!token||!config||!window.supabase)return;
  var client=window.supabase.createClient(config.url,config.key,{auth:{persistSession:false}}),
      form=document.querySelector('[data-enrolment-form]'),status=document.querySelector('[data-form-status]'),
      registration=document.querySelector('[data-registration]'),member=document.querySelector('[data-member]'),
      memberKey='butcher-loyalty-member-'+token,draftKey='butcher-loyalty-enrolment-'+token,walletAvailability={apple:false,google:false};

  function setStatus(message,type){status.textContent=message||'';status.className='form-status '+(type||'')}
  function getMember(){try{return localStorage.getItem(memberKey)}catch(e){return null}}
  function setMember(v){try{if(v)localStorage.setItem(memberKey,v);else localStorage.removeItem(memberKey)}catch(e){}
    // cookie backup (1 year) in case localStorage is cleared
    document.cookie=memberKey+'='+(v||'')+';path=/fidelite;max-age='+(v?31536000:0)+';SameSite=Lax;Secure'}
  function cookieMember(){var m=document.cookie.match(new RegExp('(?:^|; )'+memberKey+'=([a-f0-9]{48})'));return m?m[1]:null}
  function draft(){var v=new FormData(form);return{first_name:String(v.get('first_name')||'').trim(),last_name:String(v.get('last_name')||'').trim(),email:String(v.get('email')||'').trim(),phone:String(v.get('phone')||'').trim(),email_marketing:v.get('email_marketing')==='on',sms_marketing:v.get('sms_marketing')==='on'}}
  function restore(){try{var value=JSON.parse(localStorage.getItem(draftKey)||'null');if(!value)return;Object.keys(value).forEach(function(k){if(!form.elements[k])return;if(form.elements[k].type==='checkbox')form.elements[k].checked=!!value[k];else form.elements[k].value=value[k]||''})}catch(e){}}

  function plural(n,w){return n+' '+w+(n>1?'s':'')}
  function showCard(card,opts){
    opts=opts||{};registration.hidden=true;member.hidden=false;
    var points=Number(card.points_balance||0),required=Number(card.points_required||0),rewards=Number(card.available_rewards||0),
        visit=card.visit||{},result=visit.result,icon=member.querySelector('[data-member-icon]'),
        title=member.querySelector('[data-member-title]'),msg=member.querySelector('[data-member-message]');
    document.querySelector('[data-points]').textContent=plural(points,'point');
    document.querySelector('[data-progress]').textContent=rewards>0?'Votre récompense est disponible':'Encore '+plural(Math.max(required-points,0),'visite')+' avant votre récompense';
    [].slice.call(document.querySelectorAll('[data-stamps] i')).forEach(function(stamp,i){stamp.classList.toggle('filled',i<points);stamp.classList.toggle('is-new',result==='approved'&&i===points-1)});
    var name=card.first_name?card.first_name:'';icon.className='success-icon';icon.textContent='✓';
    if(visit.reward_unlocked){icon.textContent='🎁';title.textContent='Bravo '+name+', récompense débloquée !';msg.textContent='Votre carte repart à zéro et votre récompense vous attend.'}
    else if(result==='approved'){title.textContent=opts.isNew?'Bienvenue '+name+' !':'+1 point, merci '+name+' !';msg.textContent=opts.isNew?'Votre carte est créée et votre premier point est déjà ajouté.':'Votre point du jour a bien été ajouté à votre carte.'}
    else if(result==='pending'){icon.className='success-icon is-wait';icon.textContent='⏳';title.textContent=opts.isNew?'Bienvenue '+name+' !':'Point en attente';msg.textContent='Votre point sera ajouté après validation en caisse.'}
    else if(result==='already_today'){title.textContent='Bonjour '+name+' !';msg.textContent='Vous avez déjà reçu votre point aujourd’hui. À très bientôt !'}
    else{title.textContent='Bonjour '+name+' !';msg.textContent='Voici votre carte de fidélité.'}
    icon.classList.add('is-pop');
    member.querySelector('[data-member-reward]').hidden=!(rewards>0);
    updateWallet();
  }

  function updateWallet(){var box=member.querySelector('[data-member-wallet]');if(!box)return;box.hidden=!(walletAvailability.apple||walletAvailability.google);['apple','google'].forEach(function(kind){var b=box.querySelector('[data-wallet="'+kind+'"]');if(b)b.hidden=!walletAvailability[kind]})}
  async function walletAction(kind){var box=member.querySelector('[data-member-wallet]'),out=box.querySelector('[data-wallet-status]'),button=box.querySelector('[data-wallet="'+kind+'"]'),memberToken=getMember()||cookieMember();if(!memberToken)return;button.disabled=true;out.textContent='Préparation de votre carte…';try{var r=await client.functions.invoke('butcher-wallet',{body:{action:kind,public_token:token,member_token:memberToken}});if(r.error)throw r.error;if(!r.data||!r.data.url)throw new Error('Lien indisponible');window.location.href=r.data.url}catch(e){out.textContent='Impossible de préparer la carte Wallet pour le moment.';button.disabled=false}}
  member.querySelectorAll('[data-wallet]').forEach(function(button){button.addEventListener('click',function(){walletAction(button.dataset.wallet)})});

  function sendWelcome(memberToken,email){
    var mail=member.querySelector('[data-member-mail]');
    fetch('/fidelite/welcome.php',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({member_token:memberToken})})
      .then(function(r){return r.json()}).then(function(d){if(d&&d.sent){mail.textContent='✉️ Votre carte vous a aussi été envoyée par e-mail à '+email+'.';mail.hidden=false}}).catch(function(){});
  }

  function errorText(error){var m=(error&&error.message)||'';
    if(m.indexOf('invalid_email')>-1)return'Adresse e-mail invalide. Vérifiez-la puis réessayez.';
    if(m.indexOf('first_name_required')>-1)return'Indiquez votre prénom.';
    if(m.indexOf('programme_unavailable')>-1)return'Cette carte de fidélité n’est pas disponible pour le moment.';
    return'Impossible de créer la carte pour le moment. Réessayez dans un instant.'}

  form.addEventListener('submit',async function(event){
    event.preventDefault();var button=form.querySelector('button[type="submit"],button');button.disabled=true;setStatus('Création de votre carte…');
    var d=draft();try{localStorage.setItem(draftKey,JSON.stringify(d))}catch(e){}
    try{
      var r=await client.rpc('public_enroll_loyalty',{p_public_token:token,p_first_name:d.first_name,p_email:d.email,p_last_name:d.last_name||null,p_phone:d.phone||null,p_email_marketing:d.email_marketing,p_sms_marketing:d.sms_marketing,p_policy_version:'2026-11-30'});
      if(r.error)throw r.error;
      setMember(r.data.member_token);try{localStorage.removeItem(draftKey)}catch(e){}
      setStatus('');showCard(r.data,{isNew:r.data.is_new});
      window.scrollTo({top:0,behavior:'smooth'});
    }catch(error){setStatus(errorText(error),'error')}finally{button.disabled=false}
  });

  async function start(){
    client.functions.invoke('butcher-wallet',{body:{action:'status'}}).then(function(r){if(!r.error&&r.data){walletAvailability=r.data;updateWallet()}}).catch(function(){});
    // link from the welcome e-mail: show the card on this device without adding a point
    var params=new URLSearchParams(location.search),fromMail=params.get('m');
    if(fromMail&&/^[a-f0-9]{48}$/.test(fromMail)){setMember(fromMail);history.replaceState(null,'',location.pathname);
      var v=await client.rpc('public_loyalty_card',{p_public_token:token,p_member_token:fromMail});
      if(!v.error&&v.data){showCard(v.data);return}}
    var known=getMember()||cookieMember();
    if(known){
      // returning customer scanning the QR code: add today's point automatically
      var s=await client.rpc('public_loyalty_scan',{p_public_token:token,p_member_token:known});
      if(!s.error&&s.data){setMember(known);showCard(s.data);return}
      if(!s.error&&!s.data)setMember(null);
    }
    restore();
  }
  start().catch(function(){restore()});
})();
