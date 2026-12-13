(function(){'use strict';var cfg=window.SB_SUPABASE,box=document.querySelector('[data-content]'),db=cfg&&window.supabase.createClient(cfg.url,cfg.key),state={profiles:[],programs:[],versions:[],members:[],visits:[],rewards:[],leads:[],designs:[],devices:[],broadcasts:[],features:[],content:[],seo:[],social:[],analytics:[],creditBalances:[],creditRequests:[],googleReviews:[],ads:[],chatMessages:[]},names={overview:'Vue d’ensemble',leads:'Demandes d’accès',designs:'Cartes à préparer',businesses:'Commerces',create:'Créer un accès',activity:'Suivi des scans',push:'Notifications push',features:'Client features',content:'Content Calendar',reports:'Analytics, SEO & Social',credits:'Credits & Demandes',chat:'Messagerie'};
function e(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}function n(v){return new Intl.NumberFormat('fr-FR').format(Number(v)||0)}function d(v){return v?new Intl.DateTimeFormat('fr-FR',{dateStyle:'medium',timeStyle:'short'}).format(new Date(v)):'—'}function head(k,t,s,a){return'<header class="view-head"><div><small>'+k+'</small><h1>'+t+'</h1><p>'+s+'</p></div>'+(a||'')+'</header>'}function stat(l,v,h){return'<article class="stat-card"><small>'+l+'</small><strong>'+n(v)+'</strong><span>'+h+'</span></article>'}function badge(v){return'<span class="badge '+e(v)+'">'+e(({active:'Active',not_activated:'À configurer',configuring:'À activer',no_offer:'À configurer',suspended:'Suspendue',approved:'Validée',pending:'En attente',rejected:'Refusée',repeat:'Déjà compté ce jour',limit:'Limite atteinte',far:'Trop loin',cards:'Trop de cartes',available:'Disponible',redeemed:'Utilisée',submitted:'Nouvelle demande',in_progress:'En préparation',ready:'Publiée',changes_requested:'Modifications demandées'}[v]||v||'—'))+'</span>'}
async function load(quiet){quiet=quiet===true;var s=(await db.auth.getSession()).data.session;if(!s)return location.replace('/loyalty/');var role=await db.rpc('is_platform_admin');if(role.error||role.data!==true){var email=s.user&&s.user.email||'compte inconnu';box.innerHTML='<section class="panel admin-access-error"><span>Accès administrateur</span><h1>'+(role.error?'Vérification impossible':'Ce compte n’est pas super administrateur')+'</h1><p>Vous êtes connecté avec <strong>'+e(email)+'</strong>.</p><p>'+(role.error?'La fonction d’autorisation de la base doit être mise à jour. Détail : '+e(role.error.message):'Utilisez le compte administrateur Stamup pour ouvrir cet espace.')+'</p><button class="lp-primary" data-switch-admin>Changer de compte</button></section>';box.querySelector('[data-switch-admin]').onclick=async function(){await db.auth.signOut();location.replace('/loyalty/')};return}var r=await Promise.all([db.from('butcher_profiles').select('*').order('created_at',{ascending:false}),db.from('loyalty_programs').select('*'),db.from('loyalty_memberships').select('*').eq('is_test',false).order('enrolled_at',{ascending:false}).limit(1000),db.from('loyalty_visits').select('*').eq('is_test',false).order('requested_at',{ascending:false}).limit(1000),db.from('loyalty_rewards').select('*').eq('is_test',false).order('unlocked_at',{ascending:false}).limit(1000),db.from('loyalty_access_leads').select('*').order('created_at',{ascending:false}).limit(1000),db.from('loyalty_card_design_requests').select('*').order('submitted_at',{ascending:false}),db.from('loyalty_program_versions').select('*').order('version_number',{ascending:false}),db.from('loyalty_audit_logs').select('id,establishment_id,entity_reference,event_type,metadata,created_at').in('event_type',['duplicate_scan_blocked','scan_limit_reached','scan_too_far','card_limit_reached']).order('created_at',{ascending:false}).limit(1000),db.from('loyalty_merchant_devices').select('id,establishment_id,platform,enabled,updated_at').eq('enabled',true),db.from('loyalty_merchant_broadcasts').select('*').order('created_at',{ascending:false}).limit(100),db.from('client_feature_access').select('*'),db.from('content_calendar_items').select('*,content_calendar_media(*),content_calendar_feedback(*)').order('scheduled_at',{ascending:true}),db.from('seo_geo_metrics').select('*'),db.from('social_media_metrics').select('*'),db.from('client_analytics_entries').select('*').order('entry_date',{ascending:false}).limit(500),db.from('client_credit_balances').select('*'),db.from('client_credit_requests').select('*').order('created_at',{ascending:false}).limit(300),db.from('client_google_reviews_metrics').select('*').order('report_month',{ascending:false}),db.from('client_ads_entries').select('*').order('entry_date',{ascending:false}).limit(500),db.from('client_support_messages').select('*').order('created_at',{ascending:true}).limit(1000)]);
// Optional tables must not block the whole Super Admin page.
state.designsError=r[6].error?r[6].error.message:'';for(var i=0;i<r.length;i++)if(r[i].error&&i!==6&&i<9)throw r[i].error;state.profiles=r[0].data||[];state.programs=r[1].data||[];state.members=r[2].data||[];state.visits=r[3].data||[];state.rewards=r[4].data||[];state.leads=r[5].data||[];state.designs=r[6].data||[];state.versions=r[7].data||[];state.repeats=r[8].data||[];state.devices=r[9]&&!r[9].error?r[9].data||[]:[];state.broadcasts=r[10]&&!r[10].error?r[10].data||[]:[];state.features=r[11]&&!r[11].error?r[11].data||[]:[];state.content=r[12]&&!r[12].error?r[12].data||[]:[];state.seo=r[13]&&!r[13].error?r[13].data||[]:[];state.social=r[14]&&!r[14].error?r[14].data||[]:[];state.analytics=r[15]&&!r[15].error?r[15].data||[]:[];state.creditBalances=r[16]&&!r[16].error?r[16].data||[]:[];state.creditRequests=r[17]&&!r[17].error?r[17].data||[]:[];state.googleReviews=r[18]&&!r[18].error?r[18].data||[]:[];state.ads=r[19]&&!r[19].error?r[19].data||[]:[];state.chatMessages=r[20]&&!r[20].error?r[20].data||[]:[];
window.LoyaltyLive.announce(scans().map(function(x){return{id:x.id,text:fullName(x.member)+' · '+((shopOf(x.shop)||{}).business_name||'Commerce')+' : '+({approved:'visite comptée',pending:'visite à valider',repeat:'visite du jour déjà comptée',limit:'limite de scans du jour atteinte',far:'scan trop loin du commerce',cards:'trop de cartes avec le même téléphone'}[x.status]||'scan')}}));
if(!watching){watching=true;window.LoyaltyLive.watch(db,function(){return load(true)})}
// In the background, only the pages without a form are redrawn.
if(!quiet)return render();
cardCount();if(/^#?(overview|designs|activity)?$/.test(location.hash)&&!(document.activeElement&&document.activeElement.matches('[data-content] select')))render(true)}
var watching=false,scanFilter={q:'',shop:'',watch:''};
function cardCount(){var w=waiting().length;document.querySelectorAll('[data-card-count],[data-card-count-top]').forEach(function(c){c.textContent=w;c.hidden=!w});var cr=(state.creditRequests||[]).filter(function(x){return x.status==='pending'}).length;document.querySelectorAll('[data-admin-credits-count]').forEach(function(c){c.textContent=cr;c.hidden=!cr});var uc=(state.chatMessages||[]).filter(function(x){return x.sender_role==='client'&&!x.read_by_admin}).length;document.querySelectorAll('[data-admin-chat-count]').forEach(function(c){c.textContent=uc;c.hidden=!uc})}
function overview(){var active=state.programs.filter(function(x){return x.status==='active'}).length,newLeads=state.leads.filter(function(x){return x.status==='new'}).length;box.innerHTML=head('SUPER ADMIN','Pilotez la fidélité digitale','Les demandes restent fermées jusqu’à ce que vous décidiez de créer leur accès.','<button class="lp-primary green" data-leads>Voir les demandes</button>')+'<section class="stats-grid">'+stat('Nouvelles demandes',newLeads,'À contacter')+stat('Commerces',state.profiles.length,'Espaces ouverts')+stat('Cartes à préparer',waiting().length,'Demandées par les commerces')+stat('Programmes actifs',active,'Cartes en circulation')+'</section>'+businessList(state.profiles.slice(0,6));box.querySelector('[data-leads]').onclick=function(){location.hash='leads'}}
function offerOf(pr){return pr&&state.versions.find(function(v){return v.program_id===pr.id})}
// Protections against abuse, saved together for each shop.
function pick(name,label,list,value){return'<label class="lp-field"><span>'+label+'</span><select name="'+name+'">'+list.map(function(o){return'<option value="'+o[0]+'"'+(o[0]===value?' selected':'')+'>'+o[1]+'</option>'}).join('')+'</select></label>'}
function protection(pr){
  var p=shopOf(pr.establishment_id)||{},known=p.latitude!=null&&p.longitude!=null,radius=[50,100,200,300,500];if(radius.indexOf(pr.geofence_radius)<0)radius.push(pr.geofence_radius);
  return'<details class="protection"><summary>Protection contre les abus<small>'+(pr.location_required?'Présence vérifiée':'Présence non vérifiée')+'</small></summary><form data-protection="'+e(pr.id)+'">'+
    pick('scans','Scans maximum par client et par jour',[1,2,3,5,10,20].map(function(x){return[x,x]}),pr.max_scans_per_day)+
    pick('cards','Nouvelles cartes maximum par téléphone et par jour',[1,2,3,5,10,20].map(function(x){return[x,x]}),pr.max_cards_per_phone)+
    '<label class="check-line"><input type="checkbox" name="near"'+(pr.location_required?' checked':'')+'><span>Compter les visites seulement près du commerce</span></label>'+
    '<div data-near-fields'+(pr.location_required?'':' hidden')+'>'+pick('radius','Distance maximum',radius.map(function(x){return[x,x+' mètres']}),pr.geofence_radius)+
    '<label class="lp-field"><span>Position du commerce</span><input name="position" autocomplete="off" placeholder="43.70090, 7.26830" value="'+(known?e(p.latitude+', '+p.longitude):'')+'"></label><p class="field-help">Dans Google Maps, faites un clic droit sur le commerce, puis cliquez sur les coordonnées pour les copier.'+(known?' <a target="_blank" rel="noopener" href="https://www.google.com/maps?q='+e(p.latitude+','+p.longitude)+'">Vérifier sur la carte</a>':'')+'</p></div>'+
    '<button class="small-btn dark" type="submit">Enregistrer</button></form></details>';
}
// Accepts "43.7, 7.26" or a full Google Maps address.
function readPosition(text){
  var m=/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/.exec(text)||/(-?\d{1,2}\.\d+)\s*[,; ]\s*(-?\d{1,3}\.\d+)/.exec(text);
  return m&&Math.abs(m[1])<=90&&Math.abs(m[2])<=180?[Number(m[1]),Number(m[2])]:null;
}
function bindProtection(){
  box.querySelectorAll('[data-protection]').forEach(function(f){
    var id=f.dataset.protection,b=f.querySelector('[type=submit]');
    f.elements.near.onchange=function(){f.querySelector('[data-near-fields]').hidden=!this.checked};
    f.onsubmit=async function(ev){
      ev.preventDefault();var near=f.elements.near.checked,text=f.elements.position.value.trim(),at=text?readPosition(text):null;
      if(near&&!at){cardMessage(id,text?'Position illisible. Collez les coordonnées, par exemple 43.70090, 7.26830.':'Ajoutez la position du commerce pour vérifier la présence.',true);f.elements.position.focus();return}
      b.disabled=true;
      var r=await db.rpc('admin_save_loyalty_protection',{p_program_id:id,p_max_scans:Number(f.elements.scans.value),p_max_cards:Number(f.elements.cards.value),p_location_required:near,p_radius:Number(f.elements.radius.value),p_latitude:at&&at[0],p_longitude:at&&at[1]});
      b.disabled=false;if(r.error){cardMessage(id,'Erreur : '+r.error.message,true);return}
      var pr=state.programs.find(function(x){return x.id===id}),p=shopOf(pr.establishment_id);Object.assign(pr,r.data);if(at){p.latitude=at[0];p.longitude=at[1]}
      f.closest('details').querySelector('summary small').textContent=near?'Présence vérifiée':'Présence non vérifiée';cardMessage(id,'Protection enregistrée ✓');
    };
  });
}
// Offer, visit counting mode and activation of one shop's card.
function cardControls(pr){
  var offer=offerOf(pr);
  if(!offer)return{info:'<p class="card-offer">Aucune offre enregistrée. Préparez la carte pour pouvoir la publier.</p>',buttons:''};
  var live=pr.status==='active',mode=live||pr.status==='suspended'?pr.validation_mode:'automatic';
  return{
    info:'<p class="card-offer"><strong>'+n(offer.points_required)+' visites</strong> · '+e(offer.reward_description)+'</p><label class="lp-field card-mode"><span>Comptage des visites (1 par jour)</span><select data-mode="'+e(pr.id)+'"><option value="automatic"'+(mode==='automatic'?' selected':'')+'>Automatique au scan</option><option value="merchant_approval"'+(mode==='merchant_approval'?' selected':'')+'>Validé par le commerce</option></select></label>'+protection(pr)+'',
    buttons:live?'<a class="small-btn" href="/loyalty/card/?token='+encodeURIComponent(pr.public_token)+'&amp;view=1" target="_blank" rel="noopener">Voir la carte</a><button class="small-btn danger" data-status="suspended" data-program="'+e(pr.id)+'">Suspendre</button>':'<button class="small-btn activate" data-status="active" data-program="'+e(pr.id)+'">'+(pr.status==='suspended'?'Réactiver la carte':'Activer la carte')+'</button>'
  };
}
async function saveCard(id,status,mode){
  var pr=state.programs.find(function(x){return x.id===id});
  var r=await db.rpc('admin_update_loyalty_settings',{p_program_id:id,p_validation_mode:mode,p_geofence_radius:pr.geofence_radius,p_location_accuracy_threshold:pr.location_accuracy_threshold,p_status:status});
  if(r.error)throw r.error;
  pr.status=r.data.status;pr.validation_mode=r.data.validation_mode;
}
function cardMessage(id,text,error){var m=box.querySelector('[data-card-message="'+id+'"]');if(m){m.textContent=text;m.style.color=error?'':'#287c48'}}
function bindCards(){
  box.querySelectorAll('[data-status]').forEach(function(b){b.onclick=async function(){
    var id=b.dataset.program,status=b.dataset.status,mode=box.querySelector('[data-mode="'+id+'"]');
    if(status==='suspended'&&!confirm('Suspendre cette carte ? Les scans ne compteront plus de visite et les nouveaux clients ne pourront plus s’inscrire.'))return;
    b.disabled=mode.disabled=true;
    try{await saveCard(id,status,mode.value);render();cardMessage(id,status==='active'?'Carte activée ✓':'Carte suspendue ✓')}
    catch(x){b.disabled=mode.disabled=false;cardMessage(id,'Erreur : '+x.message,true)}
  }});
  bindProtection();
  box.querySelectorAll('[data-mode]').forEach(function(s){s.onchange=async function(){
    var id=s.dataset.mode,pr=state.programs.find(function(x){return x.id===id});
    if(pr.status!=='active'&&pr.status!=='suspended')return; // saved with the activation
    s.disabled=true;
    try{await saveCard(id,pr.status,s.value);cardMessage(id,'Comptage enregistré ✓')}
    catch(x){s.value=pr.validation_mode;cardMessage(id,'Erreur : '+x.message,true)}
    finally{s.disabled=false}
  }});
}
function businessList(rows){return'<section class="panel"><div class="panel-head"><div><h2>Commerces</h2><p>Accès et état de chaque programme.</p></div></div><div class="admin-business-grid">'+(rows.length?rows.map(function(p){var pr=state.programs.find(function(x){return x.establishment_id===p.id}),members=state.members.filter(function(x){return x.establishment_id===p.id}).length,card=cardControls(pr);return'<article class="business-card"><header><div><h3>'+e(p.business_name)+'</h3><p>'+e([p.city,p.postal_code].filter(Boolean).join(' · ')||'Localisation à compléter')+'</p></div>'+badge(offerOf(pr)?pr.status:'no_offer')+'</header><p><strong>'+n(members)+'</strong> client'+(members>1?'s':'')+' inscrit'+(members>1?'s':'')+'</p>'+card.info+'<footer>'+card.buttons+'<a class="small-btn" href="#edit/'+e(p.id)+'">'+(offerOf(pr)?'Modifier la carte':'Préparer la carte')+'</a><a class="small-btn" href="#features/'+e(p.id)+'">Services</a><button class="small-btn dark" data-open="'+e(p.id)+'">Ouvrir l’espace</button><button class="small-btn" data-send="'+e(p.id)+'">Envoyer l’accès</button></footer>'+(pr?'<p class="lp-message" role="status" data-card-message="'+e(pr.id)+'"></p>':'')+'</article>'}).join(''):'<div class="empty-state">Aucun commerce créé.</div>')+'</div></section>'}
function businesses(){box.innerHTML=head('GESTION','Tous les commerces','Activez les cartes, choisissez le comptage des visites et gérez les accès.')+businessList(state.profiles);}
function create(){box.innerHTML=head('NOUVEAU CLIENT','Créer un espace fidélité','Le commerce reçoit un accès sécurisé et peut configurer sa carte immédiatement.')+'<section class="panel"><form data-create-form><div class="admin-create"><label class="lp-field"><span>Nom du commerce *</span><input name="business_name" required></label><label class="lp-field"><span>Nom complet *</span><input name="contact_name" required></label><label class="lp-field"><span>E-mail *</span><input type="email" name="email" required></label><label class="lp-field"><span>Téléphone</span><input name="phone"></label><label class="lp-field"><span>Ville *</span><input name="city" required></label><label class="lp-field"><span>Code postal</span><input name="postal_code"></label><label class="lp-field wide"><span>Adresse</span><input name="address"></label></div><div class="form-actions"><button class="lp-primary green" type="submit">Créer et envoyer l’accès</button></div><p class="lp-message" data-message></p></form></section>';box.querySelector('form').onsubmit=createClient}
async function invoke(body){var r=await db.functions.invoke('loyalty-admin',{body:body});if(r.error)throw new Error((r.data&&r.data.error)||r.error.message);if(r.data&&r.data.error)throw new Error(r.data.error);return r.data}
async function createClient(ev){ev.preventDefault();var f=ev.currentTarget,b=f.querySelector('button'),m=f.querySelector('[data-message]'),o=Object.fromEntries(new FormData(f));o.action='create_client';o.send_email=true;b.disabled=true;b.textContent='Création…';try{await invoke(o);m.style.color='#287c48';m.textContent='Espace créé et accès envoyé ✓';f.reset();await load()}catch(x){m.textContent='Erreur : '+x.message}finally{b.disabled=false;b.textContent='Créer et envoyer l’accès'}}
function bindActions(){bindCards();box.querySelectorAll('[data-send]').forEach(function(b){b.onclick=async function(){this.disabled=true;this.textContent='Envoi…';try{await invoke({action:'send_access',client_id:this.dataset.send});this.textContent='Accès envoyé ✓'}catch(x){this.textContent='Erreur';alert(x.message)}}});box.querySelectorAll('[data-open]').forEach(function(b){b.onclick=async function(){this.disabled=true;try{var r=await invoke({action:'open_dashboard',client_id:this.dataset.open});window.open('/loyalty/dashboard/#access='+encodeURIComponent(r.hashed_token)+'&admin=1','_blank','noopener')}catch(x){alert(x.message)}finally{this.disabled=false}}})}
// Every scan of a known customer: counted visits, plus repeat scans refused by the one-visit-a-day rule.
function scans(){
  var members={};state.members.forEach(function(m){members[m.id]=m});
  return state.visits.map(function(v){return{id:v.id,at:v.requested_at,shop:v.establishment_id,member:members[v.membership_id],status:v.status}})
    .concat(state.repeats.map(function(x){return{id:x.id,at:x.created_at,shop:x.establishment_id,member:x.event_type==='card_limit_reached'?REFUSED:members[x.entity_reference],status:EVENTS[x.event_type],distance:(x.metadata||{}).distance_m}}))
    .filter(function(x){return x.member}).sort(function(a,b){return new Date(b.at)-new Date(a.at)});
}
var EVENTS={duplicate_scan_blocked:'repeat',scan_limit_reached:'limit',scan_too_far:'far',card_limit_reached:'cards'},REFUSED={first_name:'Nouvelle carte refusée',anonymous:true};
function meters(v){return v==null?'':v<1000?Math.round(v)+' m':new Intl.NumberFormat('fr-FR',{maximumFractionDigits:1}).format(v/1000)+' km'}
function fullName(m){return[m.first_name,m.last_name].filter(Boolean).join(' ')||m.email||'Client'}
function activity(){
  var all=scans(),real=all.filter(function(x){return!x.member.anonymous}),day=new Date().toDateString(),week=Date.now()-7*864e5,recent=real.filter(function(x){return new Date(x.at)>=week}),shops=state.profiles.filter(function(p){return all.some(function(x){return x.shop===p.id})}),visits={};
  state.visits.forEach(function(v){if(v.status==='approved')visits[v.membership_id]=(visits[v.membership_id]||0)+1});
  box.innerHTML=head('ACTIVITÉ','Suivi des scans','Qui a scanné, quand et dans quel commerce. Mise à jour automatique. Cliquez sur un client pour voir tous ses scans.')+'<section class="stats-grid">'+stat('Scans aujourd’hui',real.filter(function(x){return new Date(x.at).toDateString()===day}).length,'Tous commerces')+stat('Scans sur 7 jours',recent.length,'Tous commerces')+stat('Clients sur 7 jours',new Set(recent.map(function(x){return x.member.id})).size,'Clients différents')+stat('Clients revenus',Object.keys(visits).filter(function(k){return visits[k]>1}).length,'Au moins 2 visites')+'</section><section class="panel"><div class="toolbar scan-filters"><input type="search" data-scan-search aria-label="Rechercher un client" placeholder="Nom, e-mail ou téléphone"><select data-scan-shop aria-label="Commerce"><option value="">Tous les commerces</option>'+shops.map(function(p){return'<option value="'+e(p.id)+'">'+e(p.business_name)+'</option>'}).join('')+'</select><select data-scan-watch aria-label="Résultat"><option value="">Tous les scans</option><option value="excess">Scans refusés</option><option value="blocked">Clients bloqués</option></select><span data-scan-count></span></div><div data-scan-rows></div></section>';
  var search=box.querySelector('[data-scan-search]'),shop=box.querySelector('[data-scan-shop]'),watch=box.querySelector('[data-scan-watch]'),rows=box.querySelector('[data-scan-rows]');
  search.value=scanFilter.q;shop.value=scanFilter.shop;watch.value=scanFilter.watch;
  function draw(){
    scanFilter={q:search.value,shop:shop.value,watch:watch.value};
    var q=search.value.trim().toLowerCase(),list=all.filter(function(x){var m=x.member;return(!shop.value||x.shop===shop.value)&&(!watch.value||(watch.value==='blocked'?m.status==='suspended':['repeat','limit','far','cards'].indexOf(x.status)>-1))&&(!q||[fullName(m),m.email,m.phone].join(' ').toLowerCase().includes(q))});
    box.querySelector('[data-scan-count]').textContent=n(list.length)+' scan'+(list.length>1?'s':'')+(list.length>200?' (200 affichés)':'');
    rows.innerHTML=list.length?'<div class="table-wrap"><table class="data-table"><thead><tr><th>Date</th><th>Client</th><th>Commerce</th><th>Résultat</th><th>Points actuels</th><th>Action</th></tr></thead><tbody>'+list.slice(0,200).map(function(x){var m=x.member;return'<tr><td>'+d(x.at)+'</td><td>'+(m.anonymous?'<strong>'+e(m.first_name)+'</strong><small>Même téléphone, plusieurs inscriptions</small>':'<button class="scan-client" type="button" data-client="'+e(m.email||fullName(m))+'">'+e(fullName(m))+'</button><small>'+e(m.email||m.phone||'')+'</small>')+'</td><td>'+e((shopOf(x.shop)||{}).business_name||'Commerce')+'</td><td>'+badge(x.status)+(x.distance!=null?' <small>à '+meters(x.distance)+'</small>':'')+'</td><td><strong>'+(m.anonymous?'—':n(m.points_balance))+'</strong></td><td>'+(m.anonymous?'':'<button class="small-btn'+(m.status==='suspended'?'':' danger')+'" type="button" data-block="'+e(m.id)+'">'+(m.status==='suspended'?'Débloquer':'Bloquer')+'</button>')+'</td></tr>'}).join('')+'</tbody></table></div>':'<div class="empty-state">Aucun scan à afficher.</div>';
    rows.querySelectorAll('[data-client]').forEach(function(b){b.onclick=function(){search.value=b.dataset.client;draw()}});
    rows.querySelectorAll('[data-block]').forEach(function(b){b.onclick=async function(){
      var m=state.members.find(function(x){return x.id===b.dataset.block}),block=m.status!=='suspended';
      if(block&&!confirm('Bloquer '+fullName(m)+' ? Ses scans ne compteront plus. Ses points sont conservés.'))return;
      b.disabled=true;var r=await db.rpc('admin_block_loyalty_member',{p_membership_id:m.id,p_blocked:block});
      if(r.error){b.disabled=false;window.LoyaltyLive.toast('Action impossible : '+r.error.message);return}
      m.status=r.data;draw();window.LoyaltyLive.toast(fullName(m)+(block?' est bloqué(e)':' est débloqué(e)'));
    }});
  }
  search.oninput=shop.onchange=watch.onchange=draw;draw();
}
function leads(){box.innerHTML=head('ACCÈS FERMÉ','Demandes d’accès','Contactez les prospects puis ouvrez leur tableau de bord uniquement lorsque leur configuration est prête.')+'<section class="panel">'+(state.leads.length?'<div class="table-wrap"><table class="data-table"><thead><tr><th>Date</th><th>Commerce</th><th>Contact</th><th>Localisation</th><th>Origine</th><th>Suivi</th></tr></thead><tbody>'+state.leads.map(function(x){return'<tr><td>'+d(x.created_at)+'</td><td><strong>'+e(x.business_name)+'</strong><small>'+e(x.full_name)+'</small></td><td><a href="mailto:'+e(x.email)+'">'+e(x.email)+'</a><small>'+e(x.phone)+'</small></td><td>'+e(x.location)+'</td><td>'+e(x.source||'—')+'</td><td><select class="lead-status" data-lead-status="'+e(x.id)+'"><option value="new"'+(x.status==='new'?' selected':'')+'>Nouvelle</option><option value="contacted"'+(x.status==='contacted'?' selected':'')+'>Contactée</option><option value="qualified"'+(x.status==='qualified'?' selected':'')+'>Qualifiée</option><option value="onboarding"'+(x.status==='onboarding'?' selected':'')+'>Configuration</option><option value="converted"'+(x.status==='converted'?' selected':'')+'>Accès ouvert</option><option value="closed"'+(x.status==='closed'?' selected':'')+'>Fermée</option></select></td></tr>'}).join('')+'</tbody></table></div>':'<div class="empty-state">Aucune demande d’accès pour le moment.</div>')+'</section>';box.querySelectorAll('[data-lead-status]').forEach(function(s){s.onchange=async function(){this.disabled=true;var update={status:this.value,updated_at:new Date().toISOString()};if(this.value==='contacted')update.contacted_at=new Date().toISOString();var r=await db.from('loyalty_access_leads').update(update).eq('id',this.dataset.leadStatus);this.disabled=false;if(r.error)alert(r.error.message)}})}
function waiting(){return state.designs.filter(function(x){return x.status!=='ready'})}
function shopOf(id){return state.profiles.find(function(x){return x.id===id})}
function designs(){
  var rows=waiting().concat(state.designs.filter(function(x){return x.status==='ready'}));
  box.innerHTML=head('PRODUCTION','Cartes à préparer','Les commerces demandent leur carte. Ajoutez le logo et l’offre, puis publiez-la.')+'<section class="design-admin-grid">'+(rows.length?rows.map(function(x){
    var p=shopOf(x.establishment_id)||{};
    return'<article class="panel design-admin-card"><header><div><small>'+d(x.submitted_at)+'</small><h2>'+e(p.business_name||'Commerce')+'</h2></div><div>'+badge(x.status)+'</div></header><p>'+e(x.notes||'Aucune indication complémentaire.')+'</p><footer class="toolbar"><a class="small-btn dark" style="text-decoration:none" href="#edit/'+e(x.establishment_id)+'">'+(x.status==='ready'?'Modifier la carte':'Préparer la carte')+'</a>'+(x.asset_path?'<button class="small-btn" data-design-file="'+e(x.asset_path)+'">Télécharger '+e(x.asset_name||'le fichier')+'</button>':'')+'</footer></article>'}).join(''):'<div class="panel empty-state">'+(state.designsError?'Les demandes ne sont pas disponibles : '+e(state.designsError):'Aucune demande de carte pour le moment.')+'</div>')+'</section>';
  bindFiles();
}
function bindFiles(){box.querySelectorAll('[data-design-file]').forEach(function(b){b.onclick=async function(){var r=await db.storage.from('loyalty-card-assets').createSignedUrl(b.dataset.designFile,120,{download:true});if(r.error)return alert(r.error.message);location.href=r.data.signedUrl}})}
// Any image becomes a PNG of at most 600 px, so every logo is light and displays everywhere.
async function toLogo(file){
  var src=URL.createObjectURL(file);
  try{
    var img=new Image();img.src=src;await img.decode();
    var w=img.naturalWidth||600,h=img.naturalHeight||600,k=file.type==='image/svg+xml'?600/Math.max(w,h):Math.min(1,600/Math.max(w,h)),c=document.createElement('canvas');
    c.width=Math.max(1,Math.round(w*k));c.height=Math.max(1,Math.round(h*k));c.getContext('2d').drawImage(img,0,0,c.width,c.height);
    return await new Promise(function(ok,no){c.toBlob(function(b){b?ok(b):no(new Error('image illisible'))},'image/png')});
  }catch(x){throw new Error('Cette image ne peut pas être lue. Utilisez un fichier PNG, JPG, WebP ou SVG.')}
  finally{URL.revokeObjectURL(src)}
}
// Prepare one shop's card, with a preview, then publish it.
function editor(id){
  var p=shopOf(id);
  if(!p){box.innerHTML='<div class="notice error">Commerce introuvable.</div>';return}
  var pr=state.programs.find(function(x){return x.establishment_id===id})||{},v=offerOf(pr)||{},rq=state.designs.find(function(x){return x.establishment_id===id}),live=pr.status==='active';
  var logo=p.logo_url||'',logoBlob=null,mode=live||pr.status==='suspended'?pr.validation_mode:'automatic';
  function field(label,html,wide){return'<label class="lp-field'+(wide?' wide':'')+'"><span>'+label+'</span>'+html+'</label>'}
  function options(list,value){return list.map(function(o){return'<option value="'+o[0]+'"'+(String(o[0])===String(value)?' selected':'')+'>'+o[1]+'</option>'}).join('')}
  // Detailed design, kept in loyalty_programs.card_design.
  var dz=window.LoyaltyCard.clean(pr.card_design),color=pr.primary_color||(rq&&rq.primary_color)||'#F1CA4B';
  function group(label,html,wide){return'<div class="lp-field'+(wide?' wide':'')+'"><span>'+label+'</span>'+html+'</div>'}
  function section(title,sub){return'<div class="editor-section wide"><h3>'+title+'</h3>'+(sub?'<p>'+sub+'</p>':'')+'</div>'}
  function icons(name,list,value){return'<div class="icon-picker" role="radiogroup">'+list.map(function(k){return'<label title="'+k+'"><input type="radio" name="'+name+'" value="'+k+'"'+(k===value?' checked':'')+'><span><svg viewBox="0 0 24 24">'+window.LoyaltyCard.ICONS[k]+'</svg></span></label>'}).join('')+'</div>'}
  function check(name,label,on){return'<label class="editor-check"><input type="checkbox" name="'+name+'"'+(on?' checked':'')+'><span>'+label+'</span></label>'}
  function design(o){
    var d={background:o.d_background,stamp_icon:o.d_stamp_icon,reward_icon:o.d_reward_icon,stamp_shape:o.d_stamp_shape,empty_style:o.d_empty_style,font:o.d_font,corner:o.d_corner,header_align:o.d_header_align,logo_size:o.d_logo_size,logo_plate:o.d_logo_plate==='on',show_business_name:o.d_show_business_name==='on',tagline:o.d_tagline||''};
    if(o.d_background==='gradient')d.gradient_to=o.d_gradient_to;if(o.d_text_mode==='custom')d.text_color=o.d_text_color;if(o.d_accent_mode==='custom')d.accent_color=o.d_accent_color;
    return window.LoyaltyCard.clean(d);
  }
  box.innerHTML=head('CARTE DIGITALE',e(p.business_name),live?'Cette carte est en ligne. Vos changements seront visibles dès l’enregistrement.':'Complétez la carte, vérifiez l’aperçu, puis publiez-la.','<a class="small-btn" style="text-decoration:none" href="#designs">Retour</a>')+
    (rq?'<section class="panel editor-brief"><div class="panel-head"><div><h2>Demande du commerce</h2><p>'+d(rq.submitted_at)+'</p></div>'+badge(rq.status)+'</div><p>'+e(rq.notes||'Aucune indication complémentaire.')+'</p>'+(rq.asset_path?'<div class="toolbar"><button class="small-btn" data-design-file="'+e(rq.asset_path)+'">Télécharger '+e(rq.asset_name||'le fichier')+'</button>'+(/\.(png|jpe?g|webp|svg)$/i.test(rq.asset_path)?'<button class="small-btn" data-use-file>Utiliser comme logo</button>':'')+'</div>':'')+'</section>':'')+
    '<div class="card-editor"><section class="panel"><form data-editor><div class="form-grid">'+
    section('Identité','Logo et en-tête de la carte.')+
    field('Logo','<input type="file" name="logo" accept="image/png,image/jpeg,image/webp,image/svg+xml">')+
    field('Taille du logo','<select name="d_logo_size">'+options([['s','Petit'],['m','Moyen'],['l','Grand']],dz.logo_size||'m')+'</select>')+
    field('Alignement','<select name="d_header_align">'+options([['left','À gauche'],['center','Centré']],dz.header_align||'left')+'</select>')+
    '<div class="lp-field"><span>Affichage</span>'+check('d_logo_plate','Fond blanc derrière le logo',dz.logo_plate!==false)+check('d_show_business_name','Afficher le nom du commerce',dz.show_business_name!==false)+'</div>'+
    section('Couleurs et fond')+
    field('Couleur principale','<input type="color" name="primary_color" value="'+e(color)+'">')+
    field('Style du fond','<select name="d_background">'+options([['solid','Uni'],['gradient','Dégradé'],['dots','Points'],['lines','Rayures']],dz.background||'solid')+'</select>')+
    field('Deuxième couleur (dégradé)','<input type="color" name="d_gradient_to" value="'+e(dz.gradient_to||'#ffffff')+'">')+
    group('Couleur du texte','<div class="editor-pair"><select name="d_text_mode">'+options([['auto','Automatique (lisible)'],['custom','Personnalisée']],dz.text_color?'custom':'auto')+'</select><input type="color" name="d_text_color" value="'+e(dz.text_color||'#07110d')+'"></div>')+
    group('Couleur d’accent (tampons, récompense)','<div class="editor-pair"><select name="d_accent_mode">'+options([['auto','Comme le texte'],['custom','Personnalisée']],dz.accent_color?'custom':'auto')+'</select><input type="color" name="d_accent_color" value="'+e(dz.accent_color||'#111827')+'"></div>')+
    section('Tampons')+
    group('Icône des tampons',icons('d_stamp_icon',window.LoyaltyCard.DESIGN.stamp_icon,dz.stamp_icon||'check'),true)+
    group('Icône de la récompense',icons('d_reward_icon',window.LoyaltyCard.DESIGN.reward_icon,dz.reward_icon||'gift'),true)+
    field('Forme des tampons','<select name="d_stamp_shape">'+options([['circle','Ronds'],['rounded','Carrés arrondis'],['square','Carrés']],dz.stamp_shape||'circle')+'</select>')+
    field('Cases vides','<select name="d_empty_style">'+options([['dashed','Pointillés'],['solid','Contour plein'],['soft','Fond léger']],dz.empty_style||'dashed')+'</select>')+
    section('Textes et forme')+
    field('Nom de la carte','<input name="name" required minlength="2" maxlength="120" value="'+e(pr.name||'Ma carte de fidélité')+'">')+
    field('Phrase d’accroche','<input name="d_tagline" maxlength="80" placeholder="Ex. : Merci de votre fidélité !" value="'+e(dz.tagline||'')+'">')+
    field('Police du titre','<select name="d_font">'+options([['modern','Moderne'],['classic','Classique'],['elegant','Élégante'],['rounded','Arrondie']],dz.font||'modern')+'</select>')+
    field('Coins de la carte','<select name="d_corner">'+options([['round','Très arrondis'],['soft','Légèrement arrondis'],['sharp','Droits']],dz.corner||'round')+'</select>')+
    section('Offre fidélité')+
    field('Visites avant récompense','<select name="points_required">'+options(Array.from({length:18},function(_,i){return[i+3,i+3]}),v.points_required||10)+'</select>')+
    field('Type de récompense','<select name="reward_type">'+options([['fixed_discount','Réduction en euros'],['percentage_discount','Réduction en pourcentage'],['free_product','Produit offert'],['custom','Sur mesure']],v.reward_type||'fixed_discount')+'</select>')+
    field('Valeur (€ ou %)','<input name="reward_value" type="number" min="0" step="0.01" value="'+e(v.id?v.reward_value:5)+'">')+
    field('Récompense affichée','<input name="reward_description" required minlength="2" maxlength="300" value="'+e(v.reward_description||'10 visites = 5 € offerts')+'">',true)+
    field('Conditions','<textarea name="terms" rows="3">'+e(v.id?v.terms:'Valable sur le prochain achat. Non cumulable.')+'</textarea>',true)+
    field('Comptage des visites (1 par jour)','<select name="validation_mode">'+options([['automatic','Automatique au scan'],['merchant_approval','Validé par le commerce']],mode)+'</select>',true)+
    section('Bonus et nouvelles','Réglés par Stamup pour le commerce.')+
    field('Bonus de bienvenue','<select name="welcome_bonus">'+options([[0,'Aucun'],[1,'1 tampon offert (recommandé)'],[2,'2 tampons offerts'],[3,'3 tampons offerts']],pr.welcome_bonus_points==null?1:pr.welcome_bonus_points)+'</select>')+
    field('Nouvelles sur la carte <em data-news-count>'+(pr.news_message||'').length+' / 200</em>','<textarea name="news" rows="2" maxlength="200" placeholder="Ex. : Nouveau menu cette semaine ! (vide = rien d’affiché)">'+e(pr.news_message||'')+'</textarea>',true)+
    '</div><div class="form-actions"><button class="small-btn" type="button" data-reset-design>Style par défaut</button>'+(live?'':'<button class="small-btn" type="submit" value="draft">Enregistrer le brouillon</button>')+'<button class="lp-primary green" type="submit" value="publish">'+(live?'Mettre à jour la carte':'Publier la carte')+'</button></div><p class="lp-message" role="status" data-message></p></form></section>'+
    '<aside><div data-preview></div><div class="toolbar" style="margin-top:.8rem"><button class="small-btn" type="button" data-remove-logo>Retirer le logo</button></div>'+
    '<section class="panel admin-tpl"><h3>Modèles de carte</h3><p>Enregistrez ce style : le commerce (ou tous les commerces) le retrouve dans « Modèle » sur sa page Carte.</p><button class="small-btn" type="button" data-save-tpl>Enregistrer ce style comme modèle</button><div data-tpl-list></div></section>'+
    '<section class="panel admin-tpl"><h3>Affiches et stickers</h3><p>Créez des affiches sur mesure en PDF imprimeur (CMYK, fonds perdus, traits de coupe).</p>'+(pr.id?'<a class="lp-primary" style="text-decoration:none;display:inline-flex" href="#print/'+e(id)+'">Ouvrir le studio d’impression</a>':'<p><em>Disponible après le premier enregistrement de la carte.</em></p>')+'</section></aside></div>';
  var f=box.querySelector('[data-editor]'),m=f.querySelector('[data-message]'),preview=box.querySelector('[data-preview]'),remove=box.querySelector('[data-remove-logo]'),use=box.querySelector('[data-use-file]');
  function say(text,ok){m.textContent=text;m.style.color=ok?'#287c48':''}
  function draw(){var o=Object.fromEntries(new FormData(f));o.business_name=p.business_name;o.logo=logo;o.design=design(o);preview.innerHTML=window.LoyaltyCard.html(o,3,true);remove.hidden=!logo;
    f.elements.d_gradient_to.closest('.lp-field').hidden=o.d_background!=='gradient';f.elements.d_text_color.hidden=o.d_text_mode!=='custom';f.elements.d_accent_color.hidden=o.d_accent_mode!=='custom';f.querySelector('[data-news-count]').textContent=(o.news||'').length+' / 200'}
  async function setLogo(file){logoBlob=await toLogo(file);logo=URL.createObjectURL(logoBlob);say('');draw()}
  f.oninput=draw;draw();bindFiles();
  f.elements.logo.onchange=function(){var file=this.files[0];if(file)setLogo(file).catch(function(x){f.elements.logo.value='';say(x.message)})};
  remove.onclick=function(){logo='';logoBlob=null;f.elements.logo.value='';draw()};
  box.querySelector('[data-reset-design]').onclick=function(){var def={d_logo_size:'m',d_header_align:'left',d_background:'solid',d_text_mode:'auto',d_accent_mode:'auto',d_stamp_shape:'circle',d_empty_style:'dashed',d_font:'modern',d_corner:'round',d_tagline:''};Object.keys(def).forEach(function(k){f.elements[k].value=def[k]});f.elements.d_logo_plate.checked=true;f.elements.d_show_business_name.checked=true;f.querySelector('[name=d_stamp_icon][value=check]').checked=true;f.querySelector('[name=d_reward_icon][value=gift]').checked=true;draw()};
  if(use)use.onclick=async function(){use.disabled=true;try{var r=await db.storage.from('loyalty-card-assets').download(rq.asset_path);if(r.error)throw r.error;await setLogo(r.data)}catch(x){say('Erreur : '+x.message)}finally{use.disabled=false}};
  var tplList=box.querySelector('[data-tpl-list]');
  async function listTpl(){
    var r=await db.from('loyalty_card_templates').select('*').or('establishment_id.is.null,establishment_id.eq.'+id).order('created_at');if(!tplList.isConnected)return;
    var rows=r.data||[];tplList.innerHTML=rows.length?rows.map(function(t){return'<div class="admin-tpl-row"><i style="background:'+e(t.primary_color||'#111827')+'"></i><b>'+e(t.name)+'</b><small>'+(t.establishment_id?'Ce commerce':'Tous les commerces')+'</small><button class="small-btn" type="button" data-del-tpl="'+e(t.id)+'">Supprimer</button></div>'}).join(''):'<p class="admin-tpl-empty">Aucun modèle personnalisé pour l’instant.</p>';
    tplList.querySelectorAll('[data-del-tpl]').forEach(function(b){b.onclick=async function(){if(!confirm('Supprimer ce modèle ? Les cartes qui l’utilisent gardent leur style.'))return;b.disabled=true;var x=await db.rpc('admin_delete_card_template',{p_id:b.dataset.delTpl});if(x.error){say('Erreur : '+x.error.message);b.disabled=false;return}listTpl()}});
  }
  box.querySelector('[data-save-tpl]').onclick=async function(){
    var name=prompt('Nom du modèle (ex. « Boulangerie chaleureuse »)');if(!name||name.trim().length<2)return;
    var all=confirm('Proposer ce modèle à tous les commerces ?\n\nOK : tous les commerces\nAnnuler : seulement '+p.business_name);
    var o=Object.fromEntries(new FormData(f)),r=await db.rpc('admin_save_card_template',{p_name:name.trim(),p_establishment_id:all?null:id,p_primary_color:o.primary_color,p_design:design(o)});
    if(r.error){say('Erreur : '+r.error.message);return}say('Modèle « '+name.trim()+' » enregistré ✓',true);listTpl();
  };
  listTpl();
  f.onsubmit=async function(ev){
    ev.preventDefault();var publish=!ev.submitter||ev.submitter.value==='publish',o=Object.fromEntries(new FormData(f)),buttons=f.querySelectorAll('button');
    buttons.forEach(function(b){b.disabled=true});say('Enregistrement…',true);
    try{
      if(logoBlob){
        var path=id+'/loyalty-logo-'+Date.now()+'.png',up=await db.storage.from('butcher-media').upload(path,logoBlob,{contentType:'image/png'});if(up.error)throw up.error;
        logo=db.storage.from('butcher-media').getPublicUrl(path).data.publicUrl;logoBlob=null;
      }
      var r=await db.rpc('admin_save_loyalty_card',{p_establishment_id:id,p_name:o.name,p_points_required:Number(o.points_required),p_reward_type:o.reward_type,p_reward_value:Number(o.reward_value||0),p_reward_description:o.reward_description,p_terms:o.terms,p_primary_color:o.primary_color,p_logo_url:logo||null,p_validation_mode:o.validation_mode,p_publish:publish});
      if(r.error)throw r.error;
      var x=await db.rpc('admin_save_loyalty_card_extras',{p_establishment_id:id,p_design:design(o),p_welcome_bonus:Number(o.welcome_bonus),p_news:o.news||''});if(x.error)throw x.error;
      await load();m=box.querySelector('[data-message]');if(m)say(publish?'Carte en ligne ✓ Le commerce peut utiliser son QR code.':'Brouillon enregistré ✓',true);
    }catch(x){say('Erreur : '+x.message);buttons.forEach(function(b){b.disabled=false})}
  };
}
// Print studio: posters and stickers made by Stamup for one shop, as a print-ready CMYK PDF.
var studio={model:'color',size:'a4'};
function printStudio(id){
  var p=shopOf(id),pr=state.programs.find(function(x){return x.establishment_id===id})||{},v=offerOf(pr)||{},P=window.LoyaltyPoster;
  if(!p||!pr.id||!P){box.innerHTML='<div class="notice error">Carte introuvable pour ce commerce.</div>';return}
  var dz=window.LoyaltyCard.clean(pr.card_design),url=location.origin+(pr.link_slug?'/carte/'+pr.link_slug:'/loyalty/card/?token='+encodeURIComponent(pr.public_token));
  function choice(name,o){return'<label><input type="radio" name="'+name+'" value="'+e(o[0])+'"'+(studio[name]===o[0]?' checked':'')+'><span class="poster-option"><strong>'+e(o[1])+'</strong><small>'+e(o[2])+'</small></span></label>'}
  function field(label,html){return'<label class="lp-field"><span>'+label+'</span>'+html+'</label>'}
  box.innerHTML=head('IMPRESSION',e(p.business_name),'Affiches et stickers sur mesure, en PDF prêt pour l’imprimeur : CMYK, 3 mm de fonds perdus, traits de coupe.','<a class="small-btn" style="text-decoration:none" href="#edit/'+e(id)+'">Retour à la carte</a>')+
    '<div class="poster-layout"><form class="panel" data-print-form>'+
    '<fieldset><legend>Modèle</legend><div class="poster-models">'+P.MODELS.map(function(m){return choice('model',m)}).join('')+'</div></fieldset>'+
    '<fieldset><legend>Format</legend><div class="poster-sizes">'+P.SIZES.map(function(x){return choice('size',[x[0],x[1],x[2]+' · '+P.dims(x)])}).join('')+'</div></fieldset>'+
    '<div class="form-grid">'+field('Titre','<input name="title" maxlength="60" value="Votre fidélité récompensée"><span style="display:flex;flex-wrap:wrap;gap:4px;margin-top:6px">'+P.TITLES.map(function(x){return'<button type="button" class="small-btn" data-title-preset="'+e(x[1])+'">'+e(x[0])+'</button>'}).join('')+'</span>')+field('Texte de la récompense','<input name="reward" maxlength="120" value="'+e(v.reward_description||'')+'">')+
    field('Couleur de fond','<input type="color" name="color" value="'+e(pr.primary_color||'#111827')+'">')+field('Couleur d’accent','<input type="color" name="accent" value="'+e(dz.accent_color||'#F1CA4B')+'">')+
    '<label class="editor-check"><input type="checkbox" name="logo"'+(p.logo_url?' checked':' disabled')+'><span>Afficher le logo'+(p.logo_url?'':' (aucun logo)')+'</span></label></div>'+
    '<div class="poster-actions"><button class="lp-primary green" type="button" data-cmyk>PDF imprimeur (CMYK) · ce format</button><button class="small-btn" type="button" data-cmyk-all>PDF imprimeur · tous les formats</button><button class="small-btn" type="button" data-rgb>PDF écran / imprimante de bureau</button><button class="small-btn" type="button" data-kit>Kit de démarrage (CMYK, avec quantités)</button></div>'+
    '<p class="lp-message" role="status" data-message></p></form>'+
    '<div class="poster-view"><canvas data-view role="img" aria-label="Aperçu"></canvas><p style="margin-top:.8rem;font-size:.8rem;color:#6b7280">QR code : '+e(url)+'</p></div></div>';
  var f=box.querySelector('[data-print-form]'),view=box.querySelector('[data-view]'),m=f.querySelector('[data-message]'),ready=null,timer;
  function data(){var o=Object.fromEntries(new FormData(f));return{business:p.business_name,name:pr.name,reward:o.reward||v.reward_description,required:v.points_required,color:o.color,accent:o.accent,logo:o.logo?p.logo_url:null,url:url,title:o.title}}
  async function refresh(){ready=await P.prepare(data());ready.title=f.elements.title.value.trim();var s=P.SIZES.find(function(x){return x[0]===studio.size});P.draw(view,ready,studio.model,studio.size,900/Math.max(s[3],s[4]))}
  f.oninput=function(ev){if(ev.target.name==='model'||ev.target.name==='size')studio[ev.target.name]=ev.target.value;clearTimeout(timer);timer=setTimeout(function(){refresh().catch(function(x){m.textContent='Aperçu impossible : '+x.message})},120)};
  async function make(b,fn){if(!ready)return;var label=b.textContent;b.disabled=true;b.textContent='Préparation…';m.textContent='';await new Promise(function(ok){setTimeout(ok,50)});try{await fn();m.textContent='PDF téléchargé ✓';m.style.color='#287c48'}catch(x){m.textContent='Erreur : '+x.message;m.style.color=''}b.disabled=false;b.textContent=label}
  f.addEventListener('click',function(ev){if(ev.target.name==='size'&&ev.target.type==='radio'&&ready)P.explain(ev.target.value,ready,studio.model)});
  f.querySelectorAll('[data-title-preset]').forEach(function(b){b.onclick=function(ev){ev.preventDefault();f.elements.title.value=b.dataset.titlePreset;f.oninput({target:f.elements.title})}});
  var slug=(pr.link_slug||'carte');
  f.querySelector('[data-kit]').onclick=function(){make(this,function(){return P.printPdf(ready,studio.model,P.KIT.ids,slug+'-kit-cmyk.pdf',P.KIT.qty)})};
  f.querySelector('[data-cmyk]').onclick=function(){make(this,function(){return P.printPdf(ready,studio.model,[studio.size],slug+'-'+studio.model+'-'+studio.size+'-cmyk.pdf')})};
  f.querySelector('[data-cmyk-all]').onclick=function(){make(this,function(){return P.printPdf(ready,studio.model,P.SIZES.map(function(x){return x[0]}),slug+'-'+studio.model+'-tous-formats-cmyk.pdf')})};
  f.querySelector('[data-rgb]').onclick=function(){make(this,function(){return P.pdf(ready,studio.model,[studio.size],slug+'-'+studio.model+'-'+studio.size+'.pdf')})};
  refresh().catch(function(x){m.textContent='Aperçu impossible : '+x.message});
}
// Super Admin push broadcasts to Stamup Business merchant phones.
function pushBroadcasts(){
  var activeShops={};state.devices.forEach(function(x){activeShops[x.establishment_id]=true});
  var audienceLabels={all:'Tous les commerces',inactive_14d:'Inactifs (14 jours)',missing_setup:'Configuration incomplète',single:'Un commerce'};
  var routeLabels={'#overview':'Vue d’ensemble','#push':'Notifications push','#card':'Ma carte','#qr':'QR code & affiches','#settings':'Paramètres'};
  var ideas=[
    ['Relance inactifs','Votre carte Stamup attend vos clients','Pensez à poser votre affiche QR près de la caisse pour relancer vos scans cette semaine.','#qr'],
    ['Astuce push','Faites revenir vos clients cette semaine','Envoyez une petite offre push à vos clients fidèles en 30 secondes depuis votre espace Stamup.','#push'],
    ['Nouveauté Stamup','Nouveauté disponible sur Stamup','Découvrez les dernières améliorations de votre espace commerçant Stamup Business.','#overview']
  ];
  function matching(aud,shopId){
    var list=state.devices.slice();
    if(aud==='single')list=list.filter(function(x){return x.establishment_id===shopId});
    else if(aud==='missing_setup'){var miss={};state.profiles.forEach(function(p){if(p.latitude==null||!p.logo_url)miss[p.id]=true});list=list.filter(function(x){return miss[x.establishment_id]})}
    else if(aud==='inactive_14d'){var cutoff=Date.now()-14*86400000,seen={};state.visits.forEach(function(v){if(new Date(v.requested_at).getTime()>=cutoff)seen[v.establishment_id]=true});list=list.filter(function(x){return!seen[x.establishment_id]})}
    var shops={};list.forEach(function(x){shops[x.establishment_id]=true});
    return{devices:list.length,shops:Object.keys(shops).length};
  }
  var rows=state.broadcasts.length?'<div class="table-wrap"><table class="data-table"><thead><tr><th>Date</th><th>Audience</th><th>Message</th><th>Page ouverte</th><th>Envois</th></tr></thead><tbody>'+state.broadcasts.map(function(b){
    var target=b.audience==='single'?((shopOf(b.target_establishment_id)||{}).business_name||'Commerce'):(audienceLabels[b.audience]||b.audience);
    return'<tr><td>'+d(b.created_at)+'</td><td><strong>'+e(target)+'</strong><br><small>'+n(b.targeted_shops)+' commerce'+(b.targeted_shops>1?'s':'')+'</small></td><td><strong>'+e(b.title)+'</strong><br><small>'+e(b.body)+'</small></td><td>'+e(routeLabels[b.route]||b.route)+'</td><td><span class="badge active">'+n(b.sent_count)+' envoyé'+(b.sent_count>1?'s':'')+'</span>'+(b.failed_count?' <span class="badge rejected">'+n(b.failed_count)+' échec'+(b.failed_count>1?'s':'')+'</span>':'')+'</td></tr>';
  }).join('')+'</tbody></table></div>':'<div class="empty-state">Aucune notification envoyée aux commerçants pour le moment.</div>';
  box.innerHTML=head('COMMUNICATION','Notifications push commerçants','Envoyez une alerte sur le téléphone Android ou iOS des commerçants utilisant l’application Stamup.')+
    '<section class="stats-grid">'+stat('Téléphones connectés',state.devices.length,'Android & iOS')+stat('Commerces joignables',Object.keys(activeShops).length,'Avec alertes actives')+stat('Campagnes envoyées',state.broadcasts.length,'Historique super admin')+'</section>'+
    '<section class="panel"><div class="panel-head"><div><h2>Envoyer une notification push</h2><p>Choisissez une audience, rédigez votre message et sélectionnez la page ouverte au clic.</p></div></div>'+
    '<div style="display:flex;flex-wrap:wrap;gap:.5rem;margin-bottom:1rem">'+ideas.map(function(x,i){return'<button type="button" class="small-btn" data-push-idea="'+i+'">'+e(x[0])+'</button>'}).join('')+'</div>'+
    '<form data-admin-push><div class="form-grid">'+
      '<label class="lp-field"><span>Audience</span><select name="audience"><option value="all">Tous les commerces équipés</option><option value="inactive_14d">Commerces inactifs (14 jours)</option><option value="missing_setup">Configuration incomplète (logo ou GPS)</option><option value="single">Un commerce précis</option></select></label>'+
      '<label class="lp-field" data-single-shop hidden><span>Commerce</span><select name="shop"><option value="">Choisir un commerce…</option>'+state.profiles.map(function(p){return'<option value="'+e(p.id)+'">'+e(p.business_name||'Commerce')+(activeShops[p.id]?' (app active)':'')+'</option>'}).join('')+'</select></label>'+
      '<label class="lp-field"><span>Page ouverte au clic</span><select name="route"><option value="#overview">Vue d’ensemble</option><option value="#push">Notifications push clients</option><option value="#card">Ma carte de fidélité</option><option value="#qr">QR code &amp; affiches</option><option value="#settings">Paramètres</option></select></label>'+
      '<label class="lp-field wide"><span>Titre</span><input name="title" required minlength="2" maxlength="120" placeholder="Ex. Faites revenir vos clients ce week-end"></label>'+
      '<label class="lp-field wide"><span>Message</span><textarea name="body" rows="3" required minlength="2" maxlength="300" placeholder="Ex. Envoyez une offre push en 30 secondes depuis votre espace Stamup."></textarea></label>'+
    '</div><p class="field-help" data-push-estimate></p><div class="form-actions"><button class="lp-primary green" type="submit">Envoyer la notification</button></div><p class="lp-message" data-push-msg role="status"></p></form></section>'+
    '<section class="panel"><div class="panel-head"><div><h2>Historique des envois</h2><p>Toutes les campagnes envoyées aux commerçants Stamup.</p></div></div>'+rows+'</section>';
  var f=box.querySelector('[data-admin-push]'),singleWrap=f.querySelector('[data-single-shop]'),est=f.querySelector('[data-push-estimate]'),msg=f.querySelector('[data-push-msg]');
  function updateEst(){
    var aud=f.elements.audience.value,shopId=f.elements.shop.value;
    singleWrap.hidden=aud!=='single';
    var c=matching(aud,shopId);
    est.textContent='Destinataires estimés : '+c.shops+' commerce'+(c.shops>1?'s':'')+' ('+c.devices+' téléphone'+(c.devices>1?'s':'')+' connecté'+(c.devices>1?'s':'')+').';
  }
  f.elements.audience.onchange=updateEst;f.elements.shop.onchange=updateEst;updateEst();
  box.querySelectorAll('[data-push-idea]').forEach(function(b){b.onclick=function(){var x=ideas[Number(b.dataset.pushIdea)];f.elements.title.value=x[1];f.elements.body.value=x[2];f.elements.route.value=x[3]}});
  f.onsubmit=async function(ev){
    ev.preventDefault();msg.textContent='';msg.style.color='';
    var b=f.querySelector('[type=submit]'),aud=f.elements.audience.value,shopId=f.elements.shop.value;
    if(aud==='single'&&!shopId){msg.textContent='Sélectionnez un commerce.';return}
    b.disabled=true;b.textContent='Envoi en cours…';
    try{
      var res=await db.functions.invoke('loyalty-merchant-push',{body:{action:'broadcast',audience:aud,target_establishment_id:aud==='single'?shopId:null,title:f.elements.title.value.trim(),body:f.elements.body.value.trim(),route:f.elements.route.value}});
      if(res.error)throw new Error(res.error.message||'Envoi impossible');
      var data=res.data||{};if(data.error)throw new Error(data.error);
      msg.style.color='#15803D';msg.textContent='Notification envoyée : '+n(data.sent)+' téléphone'+(data.sent>1?'s':'')+' touché'+(data.sent>1?'s':'')+' ('+n(data.targeted_shops)+' commerce'+(data.targeted_shops>1?'s':'')+').';
      f.elements.title.value='';f.elements.body.value='';
      await load();
    }catch(x){msg.textContent='Erreur : '+(x.message||'Impossible d’envoyer la notification.')}
    b.disabled=false;b.textContent='Envoyer la notification';
  };
}
function wsCtx(){return{box:box,db:db,state:state,head:head,reload:load}}
function route(){var r=(location.hash||'#overview').slice(1);return names[r]?r:'overview'}function render(quiet){quiet=quiet===true;var focus=quiet&&document.activeElement&&document.activeElement.matches('[data-scan-search]')?document.activeElement.selectionStart:null,edit=/^#edit\/([0-9a-f-]+)$/i.exec(location.hash),print=/^#print\/([0-9a-f-]+)$/i.exec(location.hash),r=edit||print?'designs':route();cardCount();document.querySelector('[data-page-title]').textContent=names[r];document.querySelectorAll('[data-route]').forEach(function(a){a.classList.toggle('active',a.dataset.route===r)});if(edit)editor(edit[1]);else if(print)printStudio(print[1]);else ({overview:overview,leads:leads,designs:designs,businesses:businesses,create:create,activity:activity,push:pushBroadcasts,features:function(){window.StamupAdminWorkspace.features(wsCtx())},content:function(){window.StamupAdminWorkspace.content(wsCtx())},reports:function(){window.StamupAdminWorkspace.reports(wsCtx())},credits:function(){window.StamupAdminWorkspace.credits(wsCtx())},chat:function(){window.StamupAdminWorkspace.chat(wsCtx())}}[r])();if(r==='overview'||r==='businesses')bindActions();if(focus!==null){var search=box.querySelector('[data-scan-search]');if(search){search.focus();search.setSelectionRange(focus,focus)}}if(!quiet)document.body.classList.remove('menu-open')}window.LoyaltyLive.soundButton(document.querySelector('[data-sound]'));window.addEventListener('hashchange',render);document.querySelector('[data-menu]').onclick=function(){document.body.classList.toggle('menu-open')};var closer=document.querySelector('[data-menu-close]');if(closer)closer.onclick=function(){document.body.classList.remove('menu-open')};document.querySelectorAll('[data-logout],[data-logout-menu]').forEach(function(b){b.onclick=async function(){await db.auth.signOut();location.replace('/loyalty/')}});load().catch(function(x){box.innerHTML='<div class="notice error">Impossible de charger la plateforme : '+e(x.message)+'</div>'})})();
