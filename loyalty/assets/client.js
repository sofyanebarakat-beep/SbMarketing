(function(){
  'use strict';
  var config=window.SB_SUPABASE,content=document.querySelector('[data-content]'),state={session:null,profile:null,program:null,version:null,designRequest:null,members:[],visits:[],repeats:[],rewards:[]},dirty=false,lastData='';
  if(!config||!window.supabase)return;
  // One-time access link (#access=…). Opened from the admin (&admin=1), the shop's session stays in this tab
  // so the admin is not signed out in the others.
  var access=new URLSearchParams(location.hash.slice(1)),accessToken=access.get('access'),viewKey='sb_loyalty_admin_view',adminView=false;
  try{if(accessToken){if(access.get('admin')==='1')sessionStorage.setItem(viewKey,'1');else sessionStorage.removeItem(viewKey)}adminView=sessionStorage.getItem(viewKey)==='1'}catch(x){}
  if(accessToken)history.replaceState(null,'',location.pathname);
  var db=window.supabase.createClient(config.url,config.key,{auth:adminView?{persistSession:true,detectSessionInUrl:false,storage:window.sessionStorage,storageKey:'sb-loyalty-admin-view'}:{persistSession:true,detectSessionInUrl:true}});
  async function start(){
    if(accessToken){
      var r=await db.auth.verifyOtp({token_hash:accessToken,type:'magiclink'});
      if(r.error){content.classList.remove('dashboard-loading');content.removeAttribute('aria-busy');content.innerHTML='<div class="notice error">'+(adminView?'Ce lien a expiré ou a déjà été utilisé. Cliquez à nouveau sur « Ouvrir l’espace » dans l’administration.':'Ce lien a expiré ou a déjà été utilisé. Demandez un nouveau lien à SB Marketing : <a href="mailto:contact@sbmarketing.fr">contact@sbmarketing.fr</a>.')+'</div>';return}
    }
    await load();
    if(state.session)window.LoyaltyLive.watch(db,function(){return load(true)});
  }
  var labels={overview:'Vue d’ensemble',card:'Ma carte digitale',customers:'Clients inscrits',visits:'Visites',rewards:'Récompenses',qr:'QR code & affiches',settings:'Paramètres'};
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function fmt(n){return new Intl.NumberFormat('fr-FR').format(Number(n)||0)}
  function date(v){return v?new Intl.DateTimeFormat('fr-FR',{dateStyle:'medium',timeStyle:'short'}).format(new Date(v)):'—'}
  function initials(v){return String(v||'SB').split(/\s+/).filter(Boolean).slice(0,2).map(function(x){return x[0].toUpperCase()}).join('')}
  function badge(v){return'<span class="badge '+esc(v)+'">'+esc(({active:'Actif',configuring:'Configuration',suspended:'Suspendu',approved:'Validée',pending:'En attente',rejected:'Refusée',available:'Disponible',redeemed:'Utilisée'}[v]||v||'—'))+'</span>'}
  async function q(p){var r=await p;if(r.error)throw r.error;return r.data||[]}
  // quiet: refresh in the background, without animation and without touching a form being filled in.
  async function load(quiet){
    quiet=quiet===true;
    var session=(await db.auth.getSession()).data.session;if(!session){location.replace('/loyalty/');return}state.session=session;
    var id=session.user.id,all=await Promise.all([
      db.from('butcher_profiles').select('*').eq('id',id).maybeSingle(),db.from('loyalty_programs').select('*').eq('establishment_id',id).maybeSingle(),db.from('loyalty_memberships').select('*').eq('establishment_id',id).eq('is_test',false).order('enrolled_at',{ascending:false}),db.from('loyalty_visits').select('*').eq('establishment_id',id).eq('is_test',false).order('requested_at',{ascending:false}).limit(500),db.from('loyalty_audit_logs').select('id,entity_reference,created_at').eq('establishment_id',id).eq('event_type','duplicate_scan_blocked').order('created_at',{ascending:false}).limit(100)
    ]);
    all.forEach(function(r){if(r.error)throw r.error});
    state.profile=all[0].data||{business_name:session.user.user_metadata.business_name||'Votre commerce'};state.program=all[1].data||null;state.members=all[2].data||[];state.visits=all[3].data||[];state.repeats=all[4].data||[];
    if(state.program){var v=await db.from('loyalty_program_versions').select('*').eq('program_id',state.program.id).order('version_number',{ascending:false}).limit(1).maybeSingle();state.version=v.data||null}var design=await db.from('loyalty_card_design_requests').select('*').eq('establishment_id',id).maybeSingle();state.designRequest=design.error?null:design.data;
    if(state.members.length){var ids=state.members.map(function(x){return x.id});var rw=await db.from('loyalty_rewards').select('*').in('membership_id',ids).eq('is_test',false).order('unlocked_at',{ascending:false}).limit(500);state.rewards=rw.data||[]}
    document.querySelectorAll('[data-business]').forEach(function(e){e.textContent=state.profile.business_name});document.querySelectorAll('[data-initials]').forEach(function(e){e.textContent=initials(state.profile.business_name)});var locationLabel=document.querySelector('[data-location]'),statusLabel=document.querySelector('[data-program-status]'),bell=document.querySelector('[data-notifications]'),pending=state.visits.filter(function(x){return x.status==='pending'}).length;if(locationLabel)locationLabel.textContent=[state.profile.city,state.profile.postal_code].filter(Boolean).join(' · ')||'Fidélité digitale';if(statusLabel)statusLabel.textContent=state.program?({active:'Programme actif',configuring:'Configuration en cours',suspended:'Programme suspendu'}[state.program.status]||'À configurer'):'À configurer';if(bell){var count=bell.querySelector('i');count.textContent=pending>9?'9+':pending;count.hidden=!pending;bell.classList.toggle('has-alert',!!pending);bell.title=pending?pending+' action'+(pending>1?'s':'')+' en attente':'Aucune action en attente'}
    window.LoyaltyLive.announce(scans());
    var data=JSON.stringify([state.profile,state.program,state.version,state.designRequest,state.members,state.visits,state.rewards]),changed=data!==lastData;lastData=data;
    document.querySelectorAll('.app-nav [data-route=qr]').forEach(function(a){var locked=!state.program||state.program.status!=='active';a.classList.toggle('is-locked',locked);a.innerHTML='QR code & affiches'+(locked?'<svg viewBox="0 0 24 24" role="img" aria-label="Pas encore disponible"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>':'')});
    // Posters are only redrawn when the card itself changes, not on each scan.
    var keep=route()==='settings'||(route()==='qr'&&state.program&&state.program.status==='active'&&posterData===posterKey());
    if(!quiet||(changed&&!dirty&&!keep))render(quiet);
  }
  function head(k,title,sub,action){return'<header class="view-head"><div><small>'+k+'</small><h1>'+title+'</h1><p>'+sub+'</p></div>'+(action||'')+'</header>'}
  function stat(label,value,hint){return'<article class="stat-card"><small>'+label+'</small><strong data-count="'+(Number(value)||0)+'">0</strong><span>'+hint+'</span></article>'}
  function buttonBusy(button,busy,label){if(!button)return;button.disabled=busy;button.classList.toggle('is-loading',busy);if(label)button.textContent=label}
  function toast(message){window.LoyaltyLive.toast(message)}
  function scans(){
    var members={},required=(state.version||{}).points_required;state.members.forEach(function(m){members[m.id]=m});
    function name(m){return m?[m.first_name,m.last_name].filter(Boolean).join(' ')||m.email||'Un client':'Un client'}
    return state.visits.map(function(v){
      var m=members[v.membership_id],won=state.rewards.some(function(r){return r.membership_id===v.membership_id&&Math.abs(new Date(r.unlocked_at)-new Date(v.requested_at))<5000});
      return{id:v.id,at:v.requested_at,text:name(m)+' vient de scanner : '+(v.status==='pending'?'visite à valider':won?'récompense débloquée !':'visite comptée'+(m&&required?' ('+m.points_balance+'/'+required+')':''))};
    }).concat(state.repeats.map(function(x){return{id:x.id,at:x.created_at,text:name(members[x.entity_reference])+' a scanné à nouveau : visite du jour déjà comptée'}}))
      .sort(function(a,b){return new Date(b.at)-new Date(a.at)});
  }
  function enhanceMotion(quiet){var reduced=quiet||window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;content.classList.remove('dashboard-loading','is-switching');content.removeAttribute('aria-busy');content.querySelectorAll('[data-count]').forEach(function(node){var target=Number(node.dataset.count)||0;if(reduced){node.textContent=fmt(target);return}var start=performance.now();function tick(now){var progress=Math.min((now-start)/720,1),eased=1-Math.pow(1-progress,3);node.textContent=fmt(Math.round(target*eased));if(progress<1)requestAnimationFrame(tick)}requestAnimationFrame(tick)});var command=content.querySelector('.loyalty-command');if(command&&!command.querySelector('.program-ring')){var progress=(state.program?35:10)+(state.version?25:0)+(state.designRequest?20:0)+(state.program&&state.program.status==='active'?20:0),ring=document.createElement('div');ring.className='program-ring';ring.setAttribute('aria-label','Configuration du programme à '+progress+' %');ring.innerHTML='<div style="--program-progress:'+progress+'"><span>'+progress+'%</span></div><small>Programme configuré</small>';var old=command.querySelector(':scope > strong');if(old)old.replaceWith(ring);else command.appendChild(ring)}if(!quiet)requestAnimationFrame(function(){content.classList.add('is-ready')})}
  function overview(){var approved=state.visits.filter(function(x){return x.status==='approved'}).length,pending=state.visits.filter(function(x){return x.status==='pending'}).length,available=state.rewards.filter(function(x){return x.status==='available'}).length;content.innerHTML=head('TABLEAU DE BORD','Bonjour, '+esc(state.profile.business_name),"Voici l'activité de votre programme de fidélité digitale.",'<button class="lp-primary" data-go-card>Configurer ma carte</button>')+'<section class="stats-grid">'+stat('Clients inscrits',state.members.length,'Total du programme')+stat('Visites validées',approved,'Toutes périodes')+stat('Actions en attente',pending,'À traiter')+stat('Récompenses disponibles',available,'Chez vos clients')+'</section><section class="panel"><div class="panel-head"><div><h2>Activité récente</h2><p>Les dernières visites enregistrées.</p></div></div>'+visitsTable(state.visits.slice(0,8))+'</section>';var b=content.querySelector('[data-go-card]');if(b)b.onclick=function(){location.hash='card'}}
  // "Ma carte digitale": the offer on the left, the real card on the right. SB Marketing prepares and publishes it.
  var OFFERS=[[10,'fixed_discount',5,'5 € offerts'],[8,'free_product',0,'1 produit offert'],[5,'percentage_discount',10,'−10 %'],[12,'custom',0,'Avantage VIP']];
  function offerText(points,type,value){
    var amount=new Intl.NumberFormat('fr-FR').format(Number(value)||0);
    return points+' visites = '+{fixed_discount:amount+' € offerts',percentage_discount:amount+' % de réduction',free_product:'1 produit offert',custom:'un avantage VIP'}[type];
  }
  function cardStatus(live,waiting){
    var r=state.designRequest,s=(state.program||{}).status;
    if(live)return['active','En ligne','Votre carte est en ligne',waiting?'Votre demande de modification est bien reçue. Votre carte actuelle reste utilisable.':'Vos clients scannent votre QR code pour créer leur carte et ajouter une visite par jour.'];
    if(waiting&&r.status==='in_progress')return['in_progress','En préparation','Nous préparons votre carte','SB Marketing ajoute votre logo, puis met la carte en ligne. Vous n’avez rien d’autre à faire.'];
    if(waiting)return['submitted','Demande envoyée','Votre demande est bien reçue','SB Marketing ajoute votre logo, puis met la carte en ligne. Vous pouvez encore changer votre offre.'];
    if(s==='suspended')return['suspended','Suspendue','Votre carte est suspendue','Vérifiez votre offre, puis demandez sa remise en ligne.'];
    return null;
  }
  function card(){
    var p=state.program||{},v=state.version||{},r=state.designRequest,live=p.status==='active',waiting=!!r&&r.status!=='ready',locked=!live&&waiting&&r.status==='in_progress',status=cardStatus(live,waiting);
    var points=v.points_required||10,type=v.reward_type||'fixed_discount',value=v.id?v.reward_value:5;
    var action=live?'Demander cette modification':waiting?'Mettre à jour ma demande':p.status==='suspended'?'Demander la remise en ligne':'Activer la carte';
    var form='<form class="panel offer-form" data-offer-form><h2>'+(live?'Changer votre offre':'Votre offre fidélité')+'</h2><p>'+(live?'SB Marketing vérifie votre demande avant de modifier la carte.':'Choisissez une idée, ajustez-la si besoin, puis activez votre carte.')+'</p>'+
      '<div class="offer-ideas" role="group" aria-label="Idées d’offres">'+OFFERS.map(function(o,i){return'<button type="button" data-offer="'+i+'"><strong>'+o[3]+'</strong><small>après '+o[0]+' visites</small></button>'}).join('')+'</div>'+
      '<fieldset class="visit-choice"><legend>Visites avant la récompense</legend>'+[5,8,10,12,15].map(function(x){return'<label><input type="radio" name="points_required" value="'+x+'"'+(Number(points)===x?' checked':'')+'><span>'+x+'</span></label>'}).join('')+'</fieldset>'+
      '<div class="form-grid"><label class="lp-field"><span>Type de récompense</span><select name="reward_type">'+[['fixed_discount','Réduction en euros'],['percentage_discount','Réduction en pourcentage'],['free_product','Produit offert'],['custom','Sur mesure']].map(function(o){return'<option value="'+o[0]+'"'+(o[0]===type?' selected':'')+'>'+o[1]+'</option>'}).join('')+'</select></label>'+
      '<label class="lp-field" data-value-field><span data-value-label>Montant</span><input name="reward_value" type="number" min="0" step="0.01" inputmode="decimal" value="'+esc(value)+'"></label>'+
      '<label class="lp-field wide"><span>Texte affiché sur la carte</span><input name="reward_description" required minlength="2" maxlength="300" value="'+esc(v.reward_description||offerText(points,type,value))+'"></label>'+
      '<label class="lp-field wide"><span>Nom de la carte</span><input name="program_name" required minlength="2" maxlength="120" value="'+esc(p.name||'Ma carte de fidélité')+'"></label>'+
      '<label class="lp-field wide"><span>Conditions</span><textarea name="terms" rows="2" maxlength="500">'+esc(v.id?v.terms:'Valable sur le prochain achat. Non cumulable.')+'</textarea></label></div>'+
      '<button class="lp-primary green offer-submit" type="submit">'+action+'</button><p class="lp-message" role="alert" data-form-message></p></form>';
    content.innerHTML=head('CARTE DIGITALE','Ma carte digitale','Choisissez votre offre et voyez tout de suite la carte de vos clients.')+
      (status?'<section class="panel card-request"><div><span class="badge '+status[0]+'">'+status[1]+'</span><h2>'+status[2]+'</h2><p>'+status[3]+'</p></div>'+(live?'<a class="lp-primary" href="#qr">Voir mon QR code</a>':'')+'</section>':'')+
      '<div class="offer-layout'+(locked?' is-locked':'')+'">'+(locked?'':form)+'<aside class="phone-preview" aria-label="Aperçu de votre carte sur le téléphone d’un client"><div class="phone"><div class="phone-screen"><div class="phone-bar"><span>9:41</span><svg viewBox="0 0 26 13" aria-hidden="true"><rect x="1" y="1" width="21" height="11" rx="3"/><path d="M24.5 5v3"/><rect x="3.5" y="3.5" width="13" height="6" rx="1" fill="#fff" stroke="none"/></svg></div><div class="phone-url">sbmarketing.fr</div><div data-preview></div></div>'+(live||p.primary_color?'':'<span class="color-tag"><i></i>Votre couleur</span>')+'</div>'+(live?'':'<div class="team-details"><h3>Notre équipe personnalise tout pour vous</h3><ul><li>Votre logo en haut de la carte</li><li>La couleur de votre marque</li><li>Votre nom, votre offre et vos conditions</li><li>Vos affiches avec QR code, prêtes à imprimer</li></ul><p>Envoyez votre logo et vos couleurs à <a href="mailto:contact@sbmarketing.fr">contact@sbmarketing.fr</a>.</p></div>')+'</aside></div>';
    var f=content.querySelector('[data-offer-form]'),preview=content.querySelector('[data-preview]');
    function draw(){
      var o=f?Object.fromEntries(new FormData(f)):{points_required:points,program_name:p.name,reward_description:v.reward_description,terms:v.terms};
      preview.innerHTML=window.LoyaltyCard.html({business_name:state.profile.business_name,name:o.program_name,reward_description:o.reward_description,terms:o.terms,points_required:o.points_required,primary_color:p.primary_color,logo:state.profile.logo_url,placeholder:!live},3,true)+'<div class="phone-member"><b>3</b><strong>Bonjour Léa</strong><span>Encore '+(o.points_required-3)+' visites avant votre récompense</span></div>';
      if(!f)return;
      var money=o.reward_type==='fixed_discount',percent=o.reward_type==='percentage_discount';
      f.querySelector('[data-value-field]').hidden=!money&&!percent;f.querySelector('[data-value-label]').textContent=percent?'Réduction (%)':'Montant (€)';
      f.querySelectorAll('[data-offer]').forEach(function(b){var x=OFFERS[b.dataset.offer],same=Number(o.points_required)===x[0]&&o.reward_type===x[1]&&(!(money||percent)||Number(o.reward_value)===x[2]);b.classList.toggle('selected',same);b.setAttribute('aria-pressed',same)});
    }
    draw();if(!f)return;
    // The card text follows the offer until the shop writes its own.
    function auto(){return offerText(f.elements.points_required.value,f.elements.reward_type.value,f.elements.reward_value.value)}
    var text=f.elements.reward_description,last=auto();
    function sync(){if(text.value===last||!text.value.trim())text.value=auto();last=auto()}
    f.addEventListener('input',function(ev){if(ev.target===f.elements.reward_type&&/discount$/.test(ev.target.value)&&!Number(f.elements.reward_value.value))f.elements.reward_value.value=ev.target.value==='fixed_discount'?5:10;if(ev.target!==text)sync();draw()});
    f.querySelectorAll('[data-offer]').forEach(function(b){b.onclick=function(){var x=OFFERS[b.dataset.offer];f.elements.points_required.value=x[0];f.elements.reward_type.value=x[1];f.elements.reward_value.value=x[2];text.value=last=auto();dirty=true;draw()}});
    f.onsubmit=function(ev){ev.preventDefault();sendOffer(f,live,action)};
  }
  async function sendOffer(f,live,action){
    var b=f.querySelector('[type=submit]'),o=Object.fromEntries(new FormData(f)),request={establishment_id:state.session.user.id},valued=/discount$/.test(o.reward_type);
    buttonBusy(b,true,'Envoi…');f.querySelector('[data-form-message]').textContent='';
    try{
      // A card already online is only changed by SB Marketing: the new offer is sent as a message.
      if(live)request.notes=('Nouvelle offre demandée :\n'+o.reward_description+'\n'+o.points_required+' visites avant la récompense\nNom de la carte : '+o.program_name+'\nConditions : '+(o.terms||'aucune')).slice(0,1200);
      else{var r=await db.rpc('save_my_loyalty_program_draft',{p_name:o.program_name,p_points_required:Number(o.points_required),p_reward_type:o.reward_type,p_reward_value:valued?Number(o.reward_value||0):0,p_reward_description:o.reward_description,p_terms:o.terms});if(r.error)throw r.error}
      var saved=await db.from('loyalty_card_design_requests').upsert(request,{onConflict:'establishment_id'}).select().single();if(saved.error)throw saved.error;
      db.functions.invoke('loyalty-card-request',{body:{}}).catch(function(){}); // the request is already saved
      await load();toast('Demande envoyée à SB Marketing');window.scrollTo({top:0,behavior:'smooth'});
    }catch(x){f.querySelector('[data-form-message]').textContent='Votre demande n’a pas pu être envoyée. Réessayez. ('+x.message+')';buttonBusy(b,false,action)}
  }
  function customers(){content.innerHTML=head('CLIENTS','Clients inscrits','Consultez les membres et leur solde de fidélité.')+'<section class="panel">'+(state.members.length?'<div class="table-wrap"><table class="data-table"><thead><tr><th>Client</th><th>Contact</th><th>Points</th><th>Inscription</th><th>Statut</th></tr></thead><tbody>'+state.members.map(function(x){return'<tr><td><strong>'+esc([x.first_name,x.last_name].filter(Boolean).join(' ')||'Client')+'</strong></td><td>'+esc(x.email||x.phone||'—')+'</td><td><strong>'+fmt(x.points_balance)+'</strong></td><td>'+date(x.enrolled_at)+'</td><td>'+badge(x.status)+'</td></tr>'}).join('')+'</tbody></table></div>':'<div class="empty-state">Aucun client inscrit pour le moment.</div>')+'</section>'}
  function visitsTable(rows){return rows.length?'<div class="table-wrap"><table class="data-table"><thead><tr><th>Date</th><th>Client</th><th>Validation</th><th>Statut</th><th>Action</th></tr></thead><tbody>'+rows.map(function(x){var m=state.members.find(function(y){return y.id===x.membership_id})||{};return'<tr><td>'+date(x.requested_at)+'</td><td>'+esc([m.first_name,m.last_name].filter(Boolean).join(' ')||m.email||'Client')+'</td><td>'+esc(x.validation_method==='automatic'?'Automatique':'En caisse')+'</td><td>'+badge(x.status)+'</td><td>'+(x.status==='pending'?'<button class="small-btn" data-review="approve" data-id="'+esc(x.id)+'">Valider</button> <button class="small-btn" data-review="reject" data-id="'+esc(x.id)+'">Refuser</button>':'')+'</td></tr>'}).join('')+'</tbody></table></div>':'<div class="empty-state">Aucune visite enregistrée.</div>'}
  function visits(){content.innerHTML=head('ACTIVITÉ','Visites','Suivez les passages et les validations de vos clients.')+'<section class="panel">'+visitsTable(state.visits)+'</section>'}
  function rewards(){content.innerHTML=head('FIDÉLITÉ','Récompenses','Visualisez les récompenses débloquées et utilisées.')+'<section class="panel">'+(state.rewards.length?'<div class="table-wrap"><table class="data-table"><thead><tr><th>Date</th><th>Client</th><th>Récompense</th><th>Statut</th><th>Action</th></tr></thead><tbody>'+state.rewards.map(function(x){var m=state.members.find(function(y){return y.id===x.membership_id})||{},snap=x.reward_snapshot||{};return'<tr><td>'+date(x.unlocked_at)+'</td><td>'+esc([m.first_name,m.last_name].filter(Boolean).join(' ')||m.email||'Client')+'</td><td>'+esc(snap.description||snap.reward_description||'Récompense fidélité')+'</td><td>'+badge(x.status)+'</td><td>'+(x.status==='available'?'<button class="small-btn" data-redeem data-id="'+esc(x.id)+'">Marquer comme utilisée</button>':'')+'</td></tr>'}).join('')+'</tbody></table></div>':'<div class="empty-state">Aucune récompense débloquée.</div>')+'</section>'}
  // Posters with the QR code, available once SB Marketing has published the card.
  var poster={model:'color',size:'a4',title:'Votre fidélité récompensée'},posterData='';
  function posterKey(){return JSON.stringify([state.profile.business_name,state.profile.logo_url,state.program,state.version])}
  function lockedPosters(){
    var r=state.designRequest,sent=!!r&&r.status!=='ready',making=sent&&r.status==='in_progress',paused=(state.program||{}).status==='suspended';
    content.innerHTML=head('ACQUISITION','QR code & affiches','Vos affiches prêtes à imprimer, aux couleurs de votre commerce.')+'<section class="panel locked-page"><h2>'+(paused?'Votre carte est suspendue':'Disponible dès que votre carte est prête')+'</h2><p>'+(paused?'Vos affiches seront à nouveau disponibles quand la carte sera remise en ligne.':'Notre équipe termine d’abord votre carte. Vos affiches s’ouvrent ensuite ici automatiquement.')+'</p><ol><li class="'+(sent?'done':'')+'"><i>'+(sent?'✓':'1')+'</i>Vous envoyez votre offre</li><li><i>2</i>'+(making?'Notre équipe prépare votre carte en ce moment':'Notre équipe prépare votre carte')+'</li><li><i>3</i>Vous téléchargez vos affiches avec QR code</li></ol>'+(sent?'':'<a class="lp-primary" href="#card">Aller à ma carte</a>')+'</section>';
  }
  function qr(){
    posterData=posterKey();
    if(!state.program||state.program.status!=='active'){lockedPosters();return}
    var P=window.LoyaltyPoster,v=state.version||{},url=location.origin+'/loyalty/card/?token='+encodeURIComponent(state.program.public_token);
    function choice(name,o,extra){return'<label><input type="radio" name="'+name+'" value="'+o[0]+'"'+(poster[name]===o[0]?' checked':'')+'><span class="poster-option">'+(extra||'')+'<strong>'+o[1]+'</strong><small>'+o[2]+'</small></span></label>'}
    content.innerHTML=head('ACQUISITION','QR code & affiches','Choisissez un modèle et un format, puis imprimez. Le QR code est déjà dessus.')+'<div class="poster-layout"><form class="panel" data-poster><fieldset><legend>Modèle</legend><div class="poster-models">'+P.MODELS.map(function(m){return choice('model',m,'<canvas data-thumb="'+m[0]+'"></canvas>')}).join('')+'</div></fieldset><fieldset><legend>Format</legend><div class="poster-sizes">'+P.SIZES.map(function(x){return choice('size',x)}).join('')+'</div></fieldset><label class="lp-field"><span>Titre de l’affiche</span><input name="title" maxlength="60" value="'+esc(poster.title)+'"></label><div class="poster-actions"><button class="lp-primary green" type="submit">Télécharger le PDF</button><button class="small-btn" type="button" data-all>Télécharger tous les formats (1 PDF)</button><button class="small-btn" type="button" data-copy>Copier le lien de la carte</button></div><p class="lp-message" role="alert" data-form-message></p></form><div class="poster-view"><canvas data-poster-view role="img" aria-label="Aperçu de l’affiche"></canvas></div></div>';
    var f=content.querySelector('[data-poster]'),view=content.querySelector('[data-poster-view]'),message=f.querySelector('[data-form-message]'),ready=null;
    function draw(thumbs){
      if(!ready||!view.isConnected)return;ready.title=poster.title.trim();
      var s=P.SIZES.find(function(x){return x[0]===poster.size});P.draw(view,ready,poster.model,poster.size,1100/Math.max(s[3],s[4]));
      if(thumbs)f.querySelectorAll('[data-thumb]').forEach(function(c){P.draw(c,ready,c.dataset.thumb,'a4',1.6)});
    }
    P.prepare({business:state.profile.business_name,name:state.program.name,reward:v.reward_description,required:v.points_required,color:state.program.primary_color,logo:state.profile.logo_url,url:url}).then(function(d){ready=d;draw(true)}).catch(function(x){message.textContent='L’aperçu n’a pas pu être créé. Rechargez la page. ('+x.message+')'});
    f.oninput=function(ev){poster[ev.target.name]=ev.target.value;draw(ev.target.name==='title')};
    async function download(b,ids,name){
      if(!ready)return;var label=b.textContent;b.disabled=true;b.textContent='Création du PDF…';message.textContent='';await new Promise(function(ok){setTimeout(ok,50)});
      try{await P.pdf(ready,poster.model,ids,name+'.pdf');toast('PDF téléchargé')}catch(x){message.textContent='Le PDF n’a pas pu être créé. Réessayez. ('+x.message+')'}
      b.disabled=false;b.textContent=label;
    }
    f.onsubmit=function(ev){ev.preventDefault();download(f.querySelector('[type=submit]'),[poster.size],'affiche-fidelite-'+poster.model+'-'+poster.size)};
    f.querySelector('[data-all]').onclick=function(){download(this,P.SIZES.map(function(x){return x[0]}),'affiches-fidelite-'+poster.model)};
    f.querySelector('[data-copy]').onclick=function(){var b=this;navigator.clipboard.writeText(url).then(function(){b.textContent='Lien copié ✓'},function(){message.textContent='Copie impossible. Lien : '+url})};
  }
  // The shop's position, used to count only the visits made on site.
  function positionPanel(){
    var p=state.profile,known=p.latitude!=null&&p.longitude!=null;
    return'<section class="panel"><div class="panel-head"><div><h2>Position du commerce</h2><p>'+(known?'Position enregistrée. <a target="_blank" rel="noopener" href="https://www.google.com/maps?q='+esc(p.latitude+','+p.longitude)+'">Voir sur la carte</a>':'Elle permet de compter uniquement les visites faites sur place.')+' Faites-le depuis un téléphone, à l’intérieur du commerce.</p></div><button class="small-btn" type="button" data-save-position>'+(known?'Mettre à jour la position':'Enregistrer la position actuelle')+'</button></div><p class="lp-message" role="status" data-position-message></p></section>';
  }
  function bindPosition(){
    var b=content.querySelector('[data-save-position]'),m=content.querySelector('[data-position-message]');
    b.onclick=function(){
      function stop(text){m.style.color='';m.textContent=text;b.disabled=false}
      if(!navigator.geolocation)return stop('Cet appareil ne donne pas sa position.');
      b.disabled=true;m.style.color='';m.textContent='Recherche de la position…';
      navigator.geolocation.getCurrentPosition(async function(x){
        var c=x.coords;if(c.accuracy>100)return stop('Position trop imprécise ('+Math.round(c.accuracy)+' m). Utilisez un téléphone, sur place, avec la position exacte activée.');
        var r=await db.from('butcher_profiles').update({latitude:Number(c.latitude.toFixed(6)),longitude:Number(c.longitude.toFixed(6))}).eq('id',state.session.user.id);
        if(r.error)return stop('Erreur : '+r.error.message);
        await load();toast('Position du commerce enregistrée');
      },function(x){stop(x.code===1?'Autorisez la position pour ce site, puis réessayez.':'Position introuvable. Activez la localisation, puis réessayez.')},{enableHighAccuracy:true,timeout:15000,maximumAge:0});
    };
  }
  function settings(){content.innerHTML=head('COMPTE','Paramètres','Informations utilisées pour personnaliser votre espace et votre carte.')+'<section class="panel"><form data-profile-form><div class="form-grid"><label class="lp-field"><span>Nom du commerce</span><input name="business_name" value="'+esc(state.profile.business_name||'')+'" required></label><label class="lp-field"><span>Téléphone</span><input name="phone" value="'+esc(state.profile.phone||'')+'"></label><label class="lp-field"><span>Ville</span><input name="city" value="'+esc(state.profile.city||'')+'"></label><label class="lp-field"><span>Code postal</span><input name="postal_code" value="'+esc(state.profile.postal_code||'')+'"></label></div><div class="form-actions"><button class="lp-primary" type="submit">Enregistrer</button></div><p class="lp-message" data-form-message></p></form></section>'+positionPanel();bindPosition();content.querySelector('form').onsubmit=async function(e){e.preventDefault();var f=e.currentTarget,d=new FormData(f),r=await db.from('butcher_profiles').update({business_name:d.get('business_name'),phone:d.get('phone')||null,city:d.get('city')||null,postal_code:d.get('postal_code')||null}).eq('id',state.session.user.id);var m=f.querySelector('[data-form-message]');m.textContent=r.error?'Erreur : '+r.error.message:'Informations enregistrées ✓';m.style.color=r.error?'':'#287c48';if(!r.error)load()}}
  // Visits waiting for the shop, and rewards handed over at the till.
  content.addEventListener('click',async function(ev){
    var b=ev.target.closest('[data-review],[data-redeem]');if(!b)return;
    var approve=b.dataset.review==='approve',review=!!b.dataset.review,row=b.closest('tr');
    row.querySelectorAll('button').forEach(function(x){x.disabled=true});
    var r=review?await db.rpc('merchant_review_visit',{p_visit_id:b.dataset.id,p_approve:approve,p_reason:null}):await db.rpc('merchant_redeem_reward',{p_reward_id:b.dataset.id});
    if(r.error){toast('Action impossible : '+r.error.message);row.querySelectorAll('button').forEach(function(x){x.disabled=false});return}
    toast(!review?'Récompense marquée comme utilisée':!approve?'Visite refusée':r.data&&r.data.reward_unlocked?'Visite validée, récompense débloquée':'Visite validée');
    load().catch(function(x){toast('Actualisation impossible : '+x.message)});
  });
  function route(){return labels[(location.hash||'#overview').slice(1)]?(location.hash||'#overview').slice(1):'overview'}
  function adminOverview(){var approved=state.visits.filter(function(x){return x.status==='approved'}).length,pending=state.visits.filter(function(x){return x.status==='pending'}).length,available=state.rewards.filter(function(x){return x.status==='available'}).length,redeemed=state.rewards.filter(function(x){return x.status==='redeemed'}).length,today=new Date().toISOString().slice(0,10),todayVisits=state.visits.filter(function(x){return String(x.requested_at||'').slice(0,10)===today}).length,month=new Date().toISOString().slice(0,7),newMembers=state.members.filter(function(x){return String(x.enrolled_at||'').slice(0,7)===month}).length,health=state.program&&state.program.status==='active'?'Opérationnelle':'À configurer';content.innerHTML='<header class="admin-overview-head"><div><h1>Overview</h1><p>Mis à jour '+new Intl.DateTimeFormat('fr-FR',{dateStyle:'medium',timeStyle:'short'}).format(new Date())+'</p></div><button class="lp-primary" data-refresh>Actualiser</button></header><section class="loyalty-command"><div><small>CENTRE DE COMMANDE FIDÉLITÉ</small><h2>Tout ce qui fait grandir votre communauté</h2><p>Suivez vos clients, leurs visites et les récompenses depuis un seul espace.</p></div><strong>'+esc(new Intl.DateTimeFormat('fr-FR',{dateStyle:'full'}).format(new Date()))+'</strong></section><section class="stats-grid admin-kpi-grid">'+stat('Clients actifs',state.members.length,'Membres du programme')+stat('Nouveaux ce mois',newMembers,'Inscriptions récentes')+stat('Visites validées',approved,'Toutes périodes')+stat('Visites aujourd’hui',todayVisits,'Activité du jour')+stat('En attente',pending,'Validations à traiter')+stat('Récompenses disponibles',available,'Chez vos clients')+stat('Récompenses utilisées',redeemed,'Avantages consommés')+stat('Carte digitale',state.program&&state.program.status==='active'?1:0,health)+'</section><section class="overview-lower"><section class="panel"><div class="panel-head"><div><h2>Activité récente</h2><p>Les derniers passages de vos clients.</p></div><a href="#visits" class="small-btn">Voir tout</a></div>'+visitsTable(state.visits.slice(0,6))+'</section><section class="panel loyalty-health"><div class="panel-head"><div><h2>Santé du programme</h2><p>État de votre carte digitale.</p></div></div><div class="health-row"><i></i><div><strong>'+esc((state.program||{}).name||'Carte à configurer')+'</strong><span>'+esc(health)+'</span></div><b>'+fmt(state.members.length)+'</b></div><div class="health-row"><i></i><div><strong>Engagement clients</strong><span>Visites enregistrées</span></div><b>'+fmt(state.visits.length)+'</b></div><a class="lp-primary" href="#card">Gérer ma carte</a></section></section>';content.querySelector('[data-refresh]').onclick=load}
  function render(quiet){var r=route();dirty=false;content.classList.remove('is-ready');if(!quiet)content.classList.add('is-switching');document.querySelector('[data-page-title]').textContent=labels[r];document.querySelectorAll('[data-route]').forEach(function(a){a.classList.toggle('active',a.dataset.route===r)});({overview:adminOverview,card:card,customers:customers,visits:visits,rewards:rewards,qr:qr,settings:settings}[r])();var search=document.querySelector('[data-dashboard-search]');if(search){if(quiet)search.dispatchEvent(new Event('input'));else search.value=''}if(!quiet)document.body.classList.remove('menu-open');enhanceMotion(quiet)}
  content.addEventListener('input',function(ev){if(!ev.target.closest('[data-poster]'))dirty=true});window.LoyaltyLive.soundButton(document.querySelector('[data-sound]'));document.querySelectorAll('[data-nav-toggle]').forEach(function(button){button.onclick=function(){var group=button.closest('.nav-group'),open=!group.classList.contains('is-open');group.classList.toggle('is-open',open);button.setAttribute('aria-expanded',String(open))}});
  window.addEventListener('hashchange',function(){if(/^#access=/.test(location.hash))location.reload();else render()});document.querySelectorAll('[data-menu]').forEach(function(button){button.onclick=function(){document.body.classList.toggle('menu-open')}});var dashboardSearch=document.querySelector('[data-dashboard-search]');if(dashboardSearch)dashboardSearch.addEventListener('input',function(){var term=this.value.trim().toLowerCase();content.querySelectorAll('tbody tr').forEach(function(row){row.hidden=!!term&&!row.textContent.toLowerCase().includes(term)})});var notifications=document.querySelector('[data-notifications]');if(notifications)notifications.onclick=function(){location.hash='visits'};async function logout(){await db.auth.signOut(adminView?{scope:'local'}:undefined);try{sessionStorage.removeItem(viewKey)}catch(x){}location.replace(adminView?'/loyalty/admin/':'/loyalty/')}document.querySelector('[data-logout]').onclick=logout;var accountLogout=document.querySelector('[data-account-logout]');if(accountLogout)accountLogout.onclick=logout;start().catch(function(e){content.innerHTML='<div class="notice error">Impossible de charger votre espace : '+esc(e.message)+'</div>'});
}());
