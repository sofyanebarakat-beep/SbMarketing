(function(){
  'use strict';
  var config=window.SB_SUPABASE,content=document.querySelector('[data-content]'),state={session:null,profile:null,program:null,version:null,designRequest:null,automation:null,members:[],visits:[],repeats:[],riskEvents:[],rewards:[],features:{loyalty:true},calendar:[],notifications:[],seo:[],social:[],walletPasses:[],analytics:[],creditBalance:null,creditRequests:[],googleReviews:[],ads:[],staff:[],staffMembership:null,chatMessages:[]},dirty=false,lastData='';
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
      if(r.error){content.classList.remove('dashboard-loading');content.removeAttribute('aria-busy');content.innerHTML='<div class="notice error">'+(adminView?'Ce lien a expiré ou a déjà été utilisé. Cliquez à nouveau sur « Ouvrir l’espace » dans l’administration.':'Ce lien a expiré ou a déjà été utilisé. Demandez un nouveau lien à Stamup : <a href="mailto:contact@sbmarketing.fr">contact@sbmarketing.fr</a>.')+'</div>';return}
    }
    await load();
    if(state.session)window.LoyaltyLive.watch(db,function(){return load(true)});
  }
  var labels={overview:'Vue d’ensemble',card:'Carte de fidélité',customers:'Clients',visits:'Visites',rewards:'Récompenses',qr:'QR code & affiches',reviews:'Avis Google',protection:'Protection anti-fraude',settings:'Paramètres',push:'Notifications push',analytics:'Analytics','seo-geo':'SEO / GEO','social-media':'Social Media','content-calendar':'Content Calendar',credits:'Credits',ads:'Publicité (Ads)',team:'Équipe',chat:'Messagerie'};
  // Lucide icons used inside the pages.
  var ICONS={image:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',trophy:'<path d="M8 4h8v5a4 4 0 0 1-8 0V4ZM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4v3h-4z"/>',repeat:'<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',bell:'<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',inbox:'<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',info:'<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',alert:'<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4M12 17h.01"/>',check:'<path d="M20 6 9 17l-5-5"/>',refresh:'<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',users:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',gift:'<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',qr:'<rect width="5" height="5" x="3" y="3" rx="1"/><rect width="5" height="5" x="16" y="3" rx="1"/><rect width="5" height="5" x="3" y="16" rx="1"/><path d="M21 16h-3a2 2 0 0 0-2 2v3M12 7v3a2 2 0 0 1-2 2H7M16 12h1M12 21v-1"/>',calendar:'<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M9 16l2 2 4-4"/>',star:'<path d="M11.5 2.3a.53.53 0 0 1 .95 0l2.31 4.68a2.12 2.12 0 0 0 1.6 1.16l5.16.76a.53.53 0 0 1 .3.9l-3.74 3.64a2.12 2.12 0 0 0-.61 1.88l.88 5.14a.53.53 0 0 1-.77.56l-4.62-2.43a2.12 2.12 0 0 0-1.97 0L6.4 21.01a.53.53 0 0 1-.77-.56l.88-5.14a2.12 2.12 0 0 0-.61-1.88L2.16 9.8a.53.53 0 0 1 .3-.91l5.16-.75a2.12 2.12 0 0 0 1.6-1.16z"/>'};
  function icon(name){return'<svg class="i" viewBox="0 0 24 24" aria-hidden="true">'+ICONS[name]+'</svg>'}
  function person(m){var n=[m.first_name,m.last_name].filter(Boolean).join(' ')||m.email||'Client';return'<span class="sbx-person"><span aria-hidden="true">'+esc(initials(n.replace(/@.*/,'')))+'</span><strong>'+esc(n)+'</strong></span>'}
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
    var uid=session.user.id;
    var staffRes=await db.from('client_staff_members').select('*').eq('staff_user_id',uid).eq('status','active').maybeSingle();
    state.staffMembership=(!staffRes.error&&staffRes.data)||null;
    var id=state.staffMembership?state.staffMembership.owner_client_id:uid;
    var all=await Promise.all([
      db.from('butcher_profiles').select('*').eq('id',id).maybeSingle(),db.from('loyalty_programs').select('*').eq('establishment_id',id).maybeSingle(),db.from('loyalty_memberships').select('*').eq('establishment_id',id).eq('is_test',false).order('enrolled_at',{ascending:false}),db.from('loyalty_visits').select('*').eq('establishment_id',id).eq('is_test',false).order('requested_at',{ascending:false}).limit(500),db.from('loyalty_audit_logs').select('id,entity_reference,created_at').eq('establishment_id',id).eq('event_type','duplicate_scan_blocked').order('created_at',{ascending:false}).limit(100),db.from('loyalty_automation_settings').select('*').eq('establishment_id',id).maybeSingle(),db.from('loyalty_audit_logs').select('id,event_type,entity_reference,metadata,created_at').eq('establishment_id',id).in('event_type',['duplicate_scan_blocked','rapid_scan_blocked','scan_limit_reached','scan_too_far','card_limit_reached']).order('created_at',{ascending:false}).limit(250),db.from('client_feature_access').select('*').eq('client_id',id).maybeSingle(),db.from('content_calendar_items').select('*,content_calendar_media(*),content_calendar_feedback(*)').eq('client_id',id).order('scheduled_at',{ascending:true}),db.from('client_notifications').select('*').eq('client_id',id).order('created_at',{ascending:false}).limit(50),db.from('seo_geo_metrics').select('*').eq('client_id',id).order('report_month',{ascending:false}),db.from('social_media_metrics').select('*').eq('client_id',id).order('report_month',{ascending:false}),db.from('loyalty_wallet_passes').select('id,membership_id,status,created_at').order('created_at',{ascending:false}),db.from('client_analytics_entries').select('*').eq('client_id',id).order('entry_date',{ascending:false}).limit(500),db.from('client_credit_balances').select('*').eq('client_id',id).maybeSingle(),db.from('client_credit_requests').select('*').eq('client_id',id).order('created_at',{ascending:false}).limit(200),db.from('client_google_reviews_metrics').select('*').eq('client_id',id).order('report_month',{ascending:false}),db.from('client_ads_entries').select('*').eq('client_id',id).order('entry_date',{ascending:false}).limit(500),db.from('client_staff_members').select('*').eq('owner_client_id',id).order('created_at',{ascending:false}),db.from('client_support_messages').select('*').eq('client_id',id).order('created_at',{ascending:true}).limit(200)
    ]);
    for(var ai=0;ai<4;ai++)if(all[ai].error)throw all[ai].error;
    state.profile=all[0].data||{business_name:session.user.user_metadata.business_name||'Votre commerce'};state.program=all[1].data||null;state.members=all[2].data||[];state.visits=all[3].data||[];state.repeats=(all[4]&&!all[4].error&&all[4].data)||[];state.automation=(all[5]&&!all[5].error&&all[5].data)||{};state.riskEvents=(all[6]&&!all[6].error&&all[6].data)||[];state.features=state.staffMembership?{loyalty:true}:((all[7]&&!all[7].error&&all[7].data)||{loyalty:true});state.calendar=(all[8]&&!all[8].error&&all[8].data)||[];state.notifications=(all[9]&&!all[9].error&&all[9].data)||[];state.seo=(all[10]&&!all[10].error&&all[10].data)||[];state.social=(all[11]&&!all[11].error&&all[11].data)||[];state.walletPasses=(all[12]&&!all[12].error&&all[12].data)||[];state.analytics=(all[13]&&!all[13].error&&all[13].data)||[];state.creditBalance=(all[14]&&!all[14].error&&all[14].data)||null;state.creditRequests=(all[15]&&!all[15].error&&all[15].data)||[];state.googleReviews=(all[16]&&!all[16].error&&all[16].data)||[];state.ads=(all[17]&&!all[17].error&&all[17].data)||[];state.staff=(all[18]&&!all[18].error&&all[18].data)||[];state.chatMessages=(all[19]&&!all[19].error&&all[19].data)||[];
    var anyFeature=false;
    document.querySelectorAll('.app-nav [data-route]').forEach(function(a){
      var ok=featureEnabled(a.dataset.route);
      a.hidden=!ok;
      if(a.hasAttribute('data-feature')&&ok)anyFeature=true;
    });
    var serviceNav=document.querySelector('[data-client-services]');if(serviceNav)serviceNav.hidden=!anyFeature;
    var waiting=state.calendar.filter(function(x){return x.status==='ready_for_review'}).length,unreadNotifs=state.notifications.filter(function(x){return!x.read_at}).length;document.querySelectorAll('[data-content-count]').forEach(function(x){var c=Math.max(waiting,unreadNotifs);x.textContent=c;x.hidden=!c});var reviewCredits=state.creditRequests.filter(function(x){return x.status==='in_review'}).length;document.querySelectorAll('[data-credits-count]').forEach(function(x){x.textContent=reviewCredits;x.hidden=!reviewCredits});var unreadChat=state.chatMessages.filter(function(x){return x.sender_role==='admin'&&!x.read_by_client}).length;document.querySelectorAll('[data-chat-count]').forEach(function(x){x.textContent=unreadChat;x.hidden=!unreadChat});checkFirstLoginPassword();
    if(state.program){var v=await db.from('loyalty_program_versions').select('*').eq('program_id',state.program.id).order('version_number',{ascending:false}).limit(1).maybeSingle();state.version=v.data||null}var design=await db.from('loyalty_card_design_requests').select('*').eq('establishment_id',id).maybeSingle();state.designRequest=design.error?null:design.data;
    if(state.members.length){var ids=state.members.map(function(x){return x.id});var rw=await db.from('loyalty_rewards').select('*').in('membership_id',ids).eq('is_test',false).order('unlocked_at',{ascending:false}).limit(500);state.rewards=rw.data||[]}
    document.querySelectorAll('[data-business]').forEach(function(e){e.textContent=state.profile.business_name});var email=session.user.email||'';document.querySelectorAll('[data-user-email]').forEach(function(e){e.textContent=email||'—'});document.querySelectorAll('[data-user-initials]').forEach(function(e){e.textContent=initials(email.split('@')[0].replace(/[._-]+/g,' '))});document.querySelectorAll('[data-initials]').forEach(function(e){e.textContent=initials(state.profile.business_name)});var locationLabel=document.querySelector('[data-location]'),statusLabel=document.querySelector('[data-program-status]'),bell=document.querySelector('[data-notifications]'),pending=state.visits.filter(function(x){return x.status==='pending'}).length+unreadNotifs;if(locationLabel)locationLabel.textContent=[state.profile.city,state.profile.postal_code].filter(Boolean).join(' · ')||'Fidélité digitale';if(statusLabel)statusLabel.textContent=state.program?({active:'Programme actif',configuring:'Configuration en cours',suspended:'Programme suspendu'}[state.program.status]||'À configurer'):'À configurer';if(bell){var count=bell.querySelector('i');count.textContent=pending>9?'9+':pending;count.hidden=!pending;bell.classList.toggle('has-alert',!!pending);document.querySelectorAll('[data-position-alert]').forEach(function(e){e.hidden=state.profile.latitude!=null&&state.profile.longitude!=null});document.querySelectorAll('[data-pending-count]').forEach(function(e){e.textContent=pending>99?'99+':pending;e.hidden=!pending});bell.title=pending?pending+' action'+(pending>1?'s':'')+' en attente':'Aucune action en attente'}
    window.LoyaltyLive.announce(scans());
    var data=JSON.stringify([state.profile,state.program,state.version,state.designRequest,state.automation,state.members,state.visits,state.riskEvents,state.rewards]),changed=data!==lastData;lastData=data;
    document.querySelectorAll('.app-nav [data-route=qr]').forEach(function(a){var locked=!state.program||state.program.status!=='active',lock=a.querySelector('[data-qr-lock]');a.classList.toggle('is-locked',locked);if(lock)lock.toggleAttribute('hidden',!locked)});
    // Posters are only redrawn when the card itself changes, not on each scan.
    var keep=route()==='settings'||route()==='push'||(route()==='qr'&&state.program&&state.program.status==='active'&&posterData===posterKey());
    if(!quiet||(changed&&!dirty&&!keep))render(quiet);
  }
  function head(k,title,sub,action){return'<header class="view-head"><div><h1>'+title+'</h1>'+(sub?'<p>'+sub+'</p>':'')+'</div>'+(action?'<div class="view-head-actions">'+action+'</div>':'')+'</header>'}
  function stat(label,value,hint,href){var tag=href?'a':'article';return'<'+tag+' class="stat-card"'+(href?' href="'+href+'"':'')+'><small>'+label+'</small><strong>'+fmt(value)+'</strong><span>'+hint+'</span></'+tag+'>'}
  function buttonBusy(button,busy,label){if(!button)return;button.disabled=busy;button.classList.toggle('is-loading',busy);if(label)button.textContent=label}
  function toast(message){window.LoyaltyLive.toast(message)}
  function scans(){
    var members={},required=(state.version||{}).points_required;state.members.forEach(function(m){members[m.id]=m});
    function name(m){return m?[m.first_name,m.last_name].filter(Boolean).join(' ')||m.email||'Un client':'Un client'}
    return state.visits.map(function(v){
      var m=members[v.membership_id],prize=state.rewards.filter(function(r){return r.membership_id===v.membership_id&&Math.abs(new Date(r.unlocked_at)-new Date(v.approved_at||v.requested_at))<5000}),won=prize.length>0;
      var party=v.status==='approved'&&m?{name:name(m),count:m.points_balance,required:required,points:v.points_awarded||1,reward:won?prize.map(function(r){return(r.reward_snapshot||{}).description||'sa récompense'}).join(' + '):null,color:(state.program||{}).primary_color}:null;
      return{id:v.id,at:v.requested_at,celebrate:party,text:name(m)+' vient de scanner : '+(v.status==='pending'?'visite à valider':won?'récompense débloquée !':'visite comptée'+(m&&required?' ('+m.points_balance+'/'+required+')':''))};
    }).concat(state.repeats.map(function(x){return{id:x.id,at:x.created_at,text:name(members[x.entity_reference])+' a scanné à nouveau : visite du jour déjà comptée'}}))
      .sort(function(a,b){return new Date(b.at)-new Date(a.at)});
  }
  function enhanceMotion(quiet){var reduced=quiet||window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;content.classList.remove('dashboard-loading','is-switching');content.removeAttribute('aria-busy');content.querySelectorAll('[data-count]').forEach(function(node){var target=Number(node.dataset.count)||0;if(reduced){node.textContent=fmt(target);return}var start=performance.now();function tick(now){var progress=Math.min((now-start)/720,1),eased=1-Math.pow(1-progress,3);node.textContent=fmt(Math.round(target*eased));if(progress<1)requestAnimationFrame(tick)}requestAnimationFrame(tick)});var command=content.querySelector('.loyalty-command');if(command&&!command.querySelector('.program-ring')){var progress=(state.program?35:10)+(state.version?25:0)+(state.designRequest?20:0)+(state.program&&state.program.status==='active'?20:0),ring=document.createElement('div');ring.className='program-ring';ring.setAttribute('aria-label','Configuration du programme à '+progress+' %');ring.innerHTML='<div style="--program-progress:'+progress+'"><span>'+progress+'%</span></div><small>Programme configuré</small>';var old=command.querySelector(':scope > strong');if(old)old.replaceWith(ring);else command.appendChild(ring)}if(!quiet)requestAnimationFrame(function(){content.classList.add('is-ready')})}
  function overview(){var approved=state.visits.filter(function(x){return x.status==='approved'}).length,pending=state.visits.filter(function(x){return x.status==='pending'}).length,available=state.rewards.filter(function(x){return x.status==='available'}).length;content.innerHTML=head('TABLEAU DE BORD','Bonjour, '+esc(state.profile.business_name),"Voici l'activité de votre programme de fidélité digitale.",'<button class="lp-primary" data-go-card>Configurer ma carte</button>')+'<section class="stats-grid">'+stat('Clients inscrits',state.members.length,'Total du programme')+stat('Visites validées',approved,'Toutes périodes')+stat('Actions en attente',pending,'À traiter')+stat('Récompenses disponibles',available,'Chez vos clients')+'</section><section class="panel"><div class="panel-head"><div><h2>Activité récente</h2><p>Les dernières visites enregistrées.</p></div></div>'+visitsTable(state.visits.slice(0,8))+'</section>';var b=content.querySelector('[data-go-card]');if(b)b.onclick=function(){location.hash='card'}}
  // "Ma carte digitale": the offer on the left, the real card on the right. Stamup prepares and publishes it.
  // Reward ideas: [visits, type, value, text shown on the card].
  var OFFERS=[[10,'free_product',0,'1 café offert'],[8,'percentage_discount',20,'−20 % sur votre achat'],[10,'free_product',0,'1 pâtisserie offerte'],[10,'fixed_discount',5,'5 € offerts'],[6,'free_product',0,'1 smoothie offert'],[12,'custom',0,'1 cadeau surprise']];
  function offerText(points,type,value){
    var amount=new Intl.NumberFormat('fr-FR').format(Number(value)||0);
    return{fixed_discount:amount+' € offerts',percentage_discount:'−'+amount+' % sur votre achat',free_product:'1 produit offert',custom:'Un avantage VIP'}[type];
  }
  function cardStatus(live,waiting){
    var r=state.designRequest,s=(state.program||{}).status;
    if(live)return['active','En ligne','Votre carte est en ligne','Chaque modification enregistrée s’applique tout de suite sur la carte de vos clients.'];
    if(waiting&&r.status==='in_progress')return['in_progress','En préparation','Nous mettons votre carte en ligne','Vous pouvez continuer à la modifier : vos changements sont enregistrés immédiatement.'];
    if(waiting)return['submitted','Demande envoyée','Votre demande est bien reçue','Stamup vérifie votre carte puis la met en ligne. Vous pouvez encore la modifier.'];
    if(s==='suspended')return['suspended','Suspendue','Votre carte est suspendue','Vérifiez votre offre, puis demandez sa remise en ligne.'];
    return null;
  }
  // Card templates: [id, name, colour, design]. Stamup can add more from the super admin.
  var TEMPLATES=[['signature','Signature SB','',{}],['clair','Clair','#FBF7EE',{accent_color:'#111827'}],['vif','Couleur vive','#1D4ED8',{background:'gradient',gradient_to:'#0F172A',accent_color:'#F1CA4B'}],['minimal','Minimal','#FFFFFF',{accent_color:'#111827',corner:'soft',empty_style:'solid',stamp_shape:'rounded'}],['nuit','Nuit dorée','#0B0B0B',{accent_color:'#D4AF37',font:'elegant',background:'lines'}],['nature','Nature','#0F3D2E',{accent_color:'#A3E635',font:'rounded',background:'dots'}],['douceur','Douceur','#FCE7F3',{accent_color:'#DB2777',font:'rounded',stamp_shape:'rounded',empty_style:'soft'}]];
  var TPL_KEYS=['font','corner','background','gradient_to','accent_color','text_color','stamp_shape','empty_style'],shopTemplates=null;
  function tplDesignOf(d){var o={};TPL_KEYS.forEach(function(k){if(d[k]!=null)o[k]=d[k]});return o}
  var SWATCHES=['#0F3D2E','#7A3E1D','#B91C1C','#EA580C','#CA8A04','#15803D','#0F766E','#1D4ED8','#7C3AED','#DB2777'];
  var STAMP_ICONS=[['star', 'Étoile', 'general fidelite'], ['check', 'Coche', 'general valide'], ['heart', 'Cœur', 'general amour'], ['smile', 'Sourire', 'general'], ['coffee', 'Café', 'cafe bar coffee shop salon de the boisson'], ['utensils', 'Couverts', 'restaurant traiteur cantine brasserie'], ['scissors', 'Ciseaux', 'coiffeur coiffure salon couture retouche'], ['bag', 'Sac', 'boutique commerce magasin shopping epicerie'], ['flower', 'Fleur', 'fleuriste fleurs jardin'], ['paw', 'Patte', 'animalerie toilettage veterinaire chien chat'], ['meat', 'Viande', 'boucherie boucher viande steak charcuterie halal'], ['drumstick', 'Volaille', 'volailler poulet rotisserie boucherie'], ['knife', 'Couteau', 'boucherie boucher charcuterie traiteur'], ['fish', 'Poisson', 'poissonnerie poisson fruits de mer sushi'], ['bread', 'Pain', 'boulangerie boulanger pain baguette'], ['croissant', 'Croissant', 'boulangerie viennoiserie patisserie petit dejeuner'], ['cake', 'Gâteau', 'patisserie gateau anniversaire boulangerie'], ['cupcake', 'Cupcake', 'patisserie cupcake dessert gouter'], ['donut', 'Donut', 'patisserie beignet donut gourmandise'], ['cookie', 'Cookie', 'biscuit cookie patisserie gouter'], ['icecream', 'Glace', 'glacier glace sorbet dessert'], ['pizza', 'Pizza', 'pizzeria pizza italien restaurant'], ['burger', 'Burger', 'burger fast food snack restaurant'], ['sandwich', 'Sandwich', 'sandwicherie snack kebab tacos traiteur'], ['chef', 'Toque', 'restaurant chef traiteur cuisine'], ['cheese', 'Fromage', 'fromagerie fromage cremerie epicerie fine'], ['apple', 'Pomme', 'primeur fruits legumes epicerie bio'], ['carrot', 'Carotte', 'primeur legumes maraicher bio marche'], ['leaf', 'Feuille', 'bio vegan nature epicerie herboriste'], ['wine', 'Vin', 'caviste cave vin bar a vin restaurant'], ['beer', 'Bière', 'bar pub biere brasserie'], ['cocktail', 'Cocktail', 'bar cocktail lounge soiree'], ['tea', 'Thé', 'salon de the the infusion epicerie'], ['basket', 'Panier', 'epicerie superette primeur marche courses'], ['comb', 'Peigne', 'coiffeur coiffure barbier salon'], ['razor', 'Rasoir', 'barbier barber rasage homme'], ['mustache', 'Moustache', 'barbier barber homme'], ['lipstick', 'Rouge à lèvres', 'maquillage maquilleuse beaute institut cosmetique'], ['nail', 'Vernis', 'onglerie ongles manucure beaute institut'], ['brush', 'Pinceau', 'maquillage beaute artiste peinture'], ['eye', 'Cils', 'extension de cils sourcils regard beaute institut'], ['mirror', 'Miroir', 'beaute coiffure esthetique salon'], ['perfume', 'Parfum', 'parfumerie parfum cosmetique beaute'], ['lotus', 'Lotus', 'spa massage bien etre yoga zen institut'], ['drop', 'Goutte', 'massage huile spa soin hammam'], ['sparkles', 'Éclat', 'beaute nettoyage pressing soin magie'], ['tooth', 'Dent', 'dentiste dentaire orthodontiste sante'], ['glasses', 'Lunettes', 'opticien lunettes vue optique'], ['pill', 'Pilule', 'pharmacie parapharmacie sante'], ['dumbbell', 'Haltère', 'salle de sport fitness musculation coach'], ['yoga', 'Yoga', 'yoga pilates bien etre danse studio'], ['bike', 'Vélo', 'velo cycle reparation sport'], ['car', 'Voiture', 'garage auto lavage auto carrosserie taxi'], ['wrench', 'Outil', 'garage reparation bricolage plombier atelier'], ['key', 'Clé', 'cordonnerie serrurier double de cles immobilier'], ['shirt', 'Vêtement', 'pret a porter vetements mode boutique friperie'], ['shoe', 'Chaussure', 'chaussures cordonnerie sneakers boutique'], ['gem', 'Bijou', 'bijouterie bijoux joaillerie horlogerie'], ['washer', 'Laverie', 'laverie pressing blanchisserie nettoyage'], ['book', 'Livre', 'librairie livre papeterie bibliotheque presse'], ['music', 'Musique', 'musique disquaire instrument cours concert'], ['camera', 'Photo', 'photographe photo studio impression'], ['phone', 'Téléphone', 'telephonie reparation smartphone informatique'], ['gamepad', 'Manette', 'jeux video console loisirs salle de jeux'], ['bone', 'Os', 'animalerie chien toilettage veterinaire'], ['plant', 'Plante', 'jardinerie plantes fleuriste deco'], ['home', 'Maison', 'immobilier decoration maison bricolage'], ['baby', 'Bébé', 'creche puericulture enfants jouets'], ['palette', 'Palette', 'art atelier peinture galerie tatouage'], ['ticket', 'Ticket', 'cinema spectacle evenement loisirs'], ['truck', 'Livraison', 'livraison demenagement transport'], ['bolt', 'Éclair', 'energie electricien rapide'], ['sun', 'Soleil', 'bronzage solarium ete plage']];
  // Stamp icon: 5 suggestions (the current icon, then icons matching the shop's name), and a search over all of them.
  function norm(v){return String(v||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase()}
  function stampSuggest(current){
    var words=norm(state.profile&&state.profile.business_name).split(/[^a-z]+/).filter(function(w){return w.length>3}),out=[current];
    STAMP_ICONS.forEach(function(x){if(words.some(function(w){return norm(x[2]).split(' ').some(function(k){return k.length>3&&(k.indexOf(w)===0||w.indexOf(k)===0)})})&&out.indexOf(x[0])<0)out.push(x[0])});
    ['star','heart','check','smile','bag','coffee'].forEach(function(k){if(out.indexOf(k)<0)out.push(k)});
    return out.slice(0,5);
  }
  function stampPick(current){
    var top=stampSuggest(current);
    return'<div class="cx-stamp-pick" data-stamp-pick><div class="cx-icon-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input type="search" data-icon-q placeholder="Rechercher : boucherie, coiffure, pizza, ongles…" aria-label="Rechercher une icône" autocomplete="off"></div>'+
      '<div class="cx-icons" role="radiogroup" aria-label="Icône du tampon">'+STAMP_ICONS.map(function(x){return'<label title="'+esc(x[1])+'" data-k="'+esc(norm(x[1]+' '+x[2]+' '+x[0]))+'"'+(top.indexOf(x[0])<0?' hidden':'')+'><input type="radio" name="stamp_icon" value="'+x[0]+'"'+(x[0]===current?' checked':'')+'><span><svg viewBox="0 0 24 24" aria-hidden="true">'+window.LoyaltyCard.ICONS[x[0]]+'</svg><i class="sbx-sr">'+esc(x[1])+'</i></span><b>'+esc(x[1])+'</b></label>'}).join('')+
      '<button type="button" class="cx-icon-more" data-icon-more>+ '+(STAMP_ICONS.length-5)+' icônes</button></div><p class="cx-icon-empty" data-icon-empty hidden>Aucune icône trouvée. Essayez « restaurant », « beauté » ou « boutique ».</p></div>';
  }
  function bindStampPick(f){
    var box=f.querySelector('[data-stamp-pick]');if(!box)return;var q=box.querySelector('[data-icon-q]'),more=box.querySelector('[data-icon-more]'),all=false;
    function show(){
      var v=norm(q.value).trim(),cur=(f.querySelector('[name=stamp_icon]:checked')||{}).value,top=stampSuggest(cur||'star'),n=0;
      box.querySelectorAll('label[data-k]').forEach(function(l){var val=l.querySelector('input').value,ok=v?v.split(/\s+/).every(function(w){return l.dataset.k.indexOf(w)>=0}):(all||top.indexOf(val)>=0);l.hidden=!ok;if(ok)n++});
      more.hidden=!!v;more.textContent=all?'Moins d’icônes':'+ '+(STAMP_ICONS.length-5)+' icônes';box.querySelector('[data-icon-empty]').hidden=n>0;
    }
    q.addEventListener('input',show);q.addEventListener('keydown',function(ev){if(ev.key==='Enter')ev.preventDefault()});
    more.onclick=function(){all=!all;show()};
    box.addEventListener('change',function(ev){if(ev.target.name==='stamp_icon'&&q.value){q.value='';show()}});
  }
  var REWARD_ICONS=[['gift','Cadeau'],['star','Étoile'],['heart','Cœur'],['coffee','Café'],['trophy','Trophée'],['crown','Couronne']];
  function tierRow(t){t=t||{};return'<div class="cx-tier"><label>À <input type="number" min="1" max="19" inputmode="numeric" data-tier-at value="'+esc(t.at||'')+'" aria-label="Nombre de visites"> visites</label><input data-tier-desc maxlength="120" placeholder="Ex. 1 café offert" value="'+esc(t.description||'')+'" aria-label="Petite récompense"><button type="button" class="cx-tier-del" data-tier-del aria-label="Retirer cette récompense">×</button></div>'}
  function tiersOf(f){return[].slice.call(f.querySelectorAll('.cx-tier')).map(function(r){return{at:Number(r.querySelector('[data-tier-at]').value),description:r.querySelector('[data-tier-desc]').value.trim()}}).filter(function(x){return x.at&&x.description})}
  function card(){
    var p=state.program||{},v=state.version||{},r=state.designRequest,live=p.status==='active',waiting=!!r&&r.status!=='ready',status=cardStatus(live,waiting),d=window.LoyaltyCard.clean(p.card_design);
    var points=v.points_required||10,type=v.reward_type||'fixed_discount',value=v.id?v.reward_value:5,color=p.primary_color||'',logo=state.profile.logo_url||'';
    var action=live?'Enregistrer les modifications':waiting?'Enregistrer':p.status==='suspended'?'Enregistrer et demander la remise en ligne':'Enregistrer et activer la carte';
    function step(n,title,sub){return'<div class="cx-step"><span>'+n+'</span><div><h3>'+title+'</h3><p>'+sub+'</p></div></div>'}
    function icons(name,list,current){return'<div class="cx-icons" role="radiogroup" aria-label="'+(name==='stamp_icon'?'Icône du tampon':'Icône de la récompense')+'">'+list.map(function(x){return'<label title="'+x[1]+'"><input type="radio" name="'+name+'" value="'+x[0]+'"'+(x[0]===current?' checked':'')+'><span><svg viewBox="0 0 24 24" aria-hidden="true">'+window.LoyaltyCard.ICONS[x[0]]+'</svg><i class="sbx-sr">'+x[1]+'</i></span></label>'}).join('')+'</div>'}
    var tplId=d.template||(p.primary_color||Object.keys(tplDesignOf(d)).length?'':'signature'),tpl=tplDesignOf(d);
    function tplTile(t){var html=window.LoyaltyCard.html({business_name:state.profile.business_name,name:p.name||'Ma carte',reward_description:v.reward_description||'Votre récompense',points_required:8,primary_color:t[2],logo:state.profile.logo_url,design:Object.assign({stamp_icon:d.stamp_icon},t[3])},3,true);return'<button type="button" class="cx-tpl" data-tpl="'+esc(t[0])+'" aria-pressed="false"><span class="cx-tpl-card" aria-hidden="true">'+html+'</span><b>'+esc(t[1])+'</b>'+(t[4]?'<small>'+esc(t[4])+'</small>':'')+'</button>'}
    var form='<form class="panel offer-form cx-form" data-offer-form novalidate>'+
      '<section class="cx-section">'+step(1,'Tampons','Combien de tampons avant la récompense ?')+
        '<div class="cx-stamps"><button type="button" class="cx-round" data-stamp="-1" aria-label="Un tampon de moins">−</button><output data-stamp-count>'+points+'</output><button type="button" class="cx-round" data-stamp="1" aria-label="Un tampon de plus">+</button><input type="range" name="points_required" min="3" max="20" step="1" value="'+points+'" aria-label="Nombre de tampons"></div>'+
        '<div class="cx-presets">'+[5,8,10,12,15].map(function(x){return'<button type="button" data-points="'+x+'">'+x+'</button>'}).join('')+'</div></section>'+
      '<section class="cx-section">'+step(2,'Récompense','Ce que vos clients gagnent : café offert, −20 %, pâtisserie… tout est possible.')+
        '<div class="offer-ideas cx-ideas" role="group" aria-label="Idées de récompenses">'+OFFERS.map(function(o,i){return'<button type="button" data-offer="'+i+'"><strong>'+o[3]+'</strong><small>après '+o[0]+' visites</small></button>'}).join('')+'<button type="button" class="cx-own" data-own><strong>✍️ Ma propre offre</strong><small>Écrivez ce que vous voulez</small></button></div>'+
        '<div class="form-grid"><label class="lp-field"><span>Type de récompense</span><select name="reward_type">'+[['free_product','Produit offert'],['percentage_discount','Réduction en pourcentage'],['fixed_discount','Réduction en euros'],['custom','Sur mesure']].map(function(o){return'<option value="'+o[0]+'"'+(o[0]===type?' selected':'')+'>'+o[1]+'</option>'}).join('')+'</select></label>'+
        '<label class="lp-field" data-value-field><span data-value-label>Montant</span><input name="reward_value" type="number" min="0" step="0.01" inputmode="decimal" value="'+esc(value)+'"></label>'+
        '<label class="lp-field wide"><span>Texte de la récompense</span><input name="reward_description" required minlength="2" maxlength="300" placeholder="Ex. 1 menu du midi offert, 1 brushing offert, −15 % sur la carte…" value="'+esc(v.reward_description||offerText(points,type,value))+'"></label></div>'+
        '<div class="cx-tiers"><p class="cx-sub"><b>Petites récompenses en chemin</b> <em>optionnel</em><br>Ex. un café offert à 5 visites, puis la grande récompense à la fin de la carte. 3 au maximum.</p><div data-tiers>'+(v.extra_rewards||[]).map(tierRow).join('')+'</div><button type="button" class="small-btn" data-tier-add>+ Ajouter une petite récompense</button></div></section>'+
      '<section class="cx-section">'+step(3,'Logo du commerce','Ajoutez votre logo sur le modèle officiel Stamup.')+
        '<div class="cx-logo"><div class="cx-logo-box" data-logo-box>'+(logo?'<img src="'+esc(logo)+'" alt="Votre logo">':icon('image'))+'</div><div><b>Logo</b><p>PNG, JPG ou WebP · 3 Mo maximum · fond transparent conseillé</p><div class="cx-logo-actions"><label class="lp-secondary cx-upload">'+(logo?'Changer le logo':'Ajouter votre logo')+'<input type="file" accept="image/png,image/jpeg,image/webp" data-logo-file hidden></label><button type="button" class="small-btn" data-logo-remove'+(logo?'':' hidden')+'>Retirer</button></div></div></div>'+
        '<input type="hidden" name="primary_color" value="#F1CA4B"></section>'+
      '<section class="cx-section">'+step(4,'Nom et conditions','Ce qui s’affiche en haut et en bas de la carte.')+
        '<div class="form-grid"><label class="lp-field wide"><span>Nom de la carte</span><input name="program_name" required minlength="2" maxlength="120" value="'+esc(p.name||'Ma carte de fidélité')+'"></label>'+
        '<label class="lp-field wide"><span>Conditions</span><textarea name="terms" rows="2" maxlength="500">'+esc(v.id?v.terms||'':'Valable sur le prochain achat. Non cumulable.')+'</textarea></label></div></section>'+
      '<section class="cx-section">'+step(5,'Parrainage','Vos clients font venir leurs amis.')+
        '<label class="cx-switch"><input type="checkbox" name="referral_enabled"'+(p.referral_enabled===false?'':' checked')+'><span aria-hidden="true"></span><b>Activer le parrainage</b></label><p class="cx-sub">Chaque client reçoit un lien à partager. Quand un ami s’inscrit et fait sa <b>première vraie visite</b>, les deux gagnent 1 tampon.</p></section>'+
      '<div class="cx-save"><p>'+(live?icon('check')+'Les changements s’appliquent tout de suite chez vos clients.':'Votre carte est enregistrée à chaque clic sur le bouton.')+'</p><button class="lp-primary green offer-submit" type="submit">'+action+'</button></div><p class="lp-message" role="alert" data-form-message></p></form>';
    content.innerHTML=head('','Carte de fidélité','Personnalisez votre carte quand vous voulez, même depuis votre téléphone.')+
      (status?'<section class="panel card-request"><div><span class="badge '+status[0]+'">'+status[1]+'</span><h2>'+status[2]+'</h2><p>'+status[3]+'</p></div>'+(live?'<a class="lp-primary" href="#qr">Voir mon QR code</a>':'')+'</section>':'')+
      '<div class="cx-features">'+[['star','Tampons','Choisissez le nombre de visites'],['image','Votre marque','Logo et couleurs du commerce'],['gift','Récompense','Celle que vous voulez'],['refresh','À tout moment','Modifié en un instant']].map(function(x){return'<div>'+icon(x[0])+'<span><b>'+x[1]+'</b><small>'+x[2]+'</small></span></div>'}).join('')+'</div>'+
      '<div class="offer-layout">'+form+'<aside class="phone-preview" aria-label="Aperçu de votre carte sur le téléphone d’un client"><div class="phone"><div class="phone-screen"><div class="phone-bar"><span>9:41</span><svg viewBox="0 0 26 13" aria-hidden="true"><rect x="1" y="1" width="21" height="11" rx="3"/><path d="M24.5 5v3"/><rect x="3.5" y="3.5" width="13" height="6" rx="1" fill="#fff" stroke="none"/></svg></div><div class="phone-url">stamup.sbmarketing.fr</div><div data-preview></div></div></div><p class="cx-preview-note">Aperçu en direct · '+(live?'vos clients verront ces changements dès l’enregistrement':'la carte de vos clients après sa mise en ligne')+'</p></aside></div>';
    var f=content.querySelector('[data-offer-form]'),preview=content.querySelector('[data-preview]'),msg=f.querySelector('[data-form-message]');
    f.dataset.logo=logo;
    function draw(){
      var o=Object.fromEntries(new FormData(f)),n=Number(o.points_required);
      f.querySelector('[data-stamp-count]').textContent=n;
      f.querySelectorAll('[data-points]').forEach(function(b){b.classList.toggle('selected',Number(b.dataset.points)===n)});
      preview.innerHTML=window.LoyaltyCard.html({business_name:state.profile.business_name,name:o.program_name,reward_description:o.reward_description,terms:o.terms,points_required:n,primary_color:'#F1CA4B',logo:f.dataset.logo,placeholder:true,extra_rewards:tiersOf(f)},Math.min(3,n-1),true)+'<div class="phone-visits"><b>Dernières visites</b>'+['Aujourd’hui','Mardi','Samedi'].slice(0,Math.min(3,n-1)).map(function(x){return'<span>'+x+'<em>+1 visite</em></span>'}).join('')+'</div>';
      var money=o.reward_type==='fixed_discount',percent=o.reward_type==='percentage_discount';
      f.querySelector('[data-value-field]').hidden=!money&&!percent;f.querySelector('[data-value-label]').textContent=percent?'Réduction (%)':'Montant (€)';
      f.querySelectorAll('[data-offer]').forEach(function(b){var x=OFFERS[b.dataset.offer],same=n===x[0]&&o.reward_type===x[1]&&(!(money||percent)||Number(o.reward_value)===x[2]);same=same&&o.reward_description===x[3];b.classList.toggle('selected',same);b.setAttribute('aria-pressed',same)});
    }
    draw();
    // The reward text follows the offer until the shop writes its own.
    function auto(){return offerText(f.elements.points_required.value,f.elements.reward_type.value,f.elements.reward_value.value)}
    var text=f.elements.reward_description,last=auto();
    function sync(){if(text.value===last||!text.value.trim())text.value=auto();last=auto()}
    function setPoints(n){f.elements.points_required.value=Math.max(3,Math.min(20,n));sync();dirty=true;draw()}
    f.addEventListener('input',function(ev){if(ev.target===f.elements.reward_type&&/discount$/.test(ev.target.value)&&!Number(f.elements.reward_value.value))f.elements.reward_value.value=ev.target.value==='fixed_discount'?5:10;if(ev.target!==text)sync();draw()});
    f.addEventListener('change',draw);
    f.querySelectorAll('[data-stamp]').forEach(function(b){b.onclick=function(){setPoints(Number(f.elements.points_required.value)+Number(b.dataset.stamp))}});
    f.querySelectorAll('[data-points]').forEach(function(b){b.onclick=function(){setPoints(Number(b.dataset.points))}});
    f.querySelectorAll('[data-offer]').forEach(function(b){b.onclick=function(){var x=OFFERS[b.dataset.offer];f.elements.points_required.value=x[0];f.elements.reward_type.value=x[1];f.elements.reward_value.value=x[2];text.value=x[3];last=auto();dirty=true;draw()}});
    f.querySelector('[data-own]').onclick=function(){f.elements.reward_type.value='custom';text.value='';last=auto();dirty=true;draw();text.focus()};
    var tierBox=f.querySelector('[data-tiers]'),tierAdd=f.querySelector('[data-tier-add]');
    function tierState(){var rows=tierBox.querySelectorAll('.cx-tier');tierAdd.hidden=rows.length>=3;rows.forEach(function(r){r.querySelector('[data-tier-at]').max=Number(f.elements.points_required.value)-1})}
    tierAdd.onclick=function(){var used=tiersOf(f).map(function(x){return x.at}),n=Number(f.elements.points_required.value),at=Math.max(1,Math.floor(n/2));while(used.indexOf(at)>-1&&at>1)at--;tierBox.insertAdjacentHTML('beforeend',tierRow({at:at}));tierState();tierBox.lastElementChild.querySelector('[data-tier-desc]').focus();dirty=true;draw()};
    tierBox.addEventListener('click',function(ev){var del=ev.target.closest('[data-tier-del]');if(!del)return;del.closest('.cx-tier').remove();tierState();dirty=true;draw()});
    f.addEventListener('input',tierState);tierState();
    var box=f.querySelector('[data-logo-box]'),remove=f.querySelector('[data-logo-remove]'),upload=f.querySelector('.cx-upload');
    function showLogo(url){f.dataset.logo=url;box.innerHTML=url?'<img src="'+esc(url)+'" alt="Votre logo">':icon('image');remove.hidden=!url;upload.firstChild.textContent=url?'Changer le logo':'Ajouter votre logo';draw()}
    remove.onclick=function(){dirty=true;showLogo('')};
    f.querySelector('[data-logo-file]').onchange=async function(){
      var file=this.files[0];this.value='';if(!file)return;msg.textContent='';
      if(!/^image\/(png|jpeg|webp)$/.test(file.type)){msg.textContent='Choisissez une image PNG, JPG ou WebP.';return}
      if(file.size>3*1024*1024){msg.textContent='Ce fichier dépasse 3 Mo. Choisissez une image plus légère.';return}
      box.classList.add('is-loading');
      try{
        var path=state.session.user.id+'/loyalty/logo-'+Date.now()+'.'+({'image/png':'png','image/jpeg':'jpg','image/webp':'webp'}[file.type]);
        var up=await db.storage.from('butcher-media').upload(path,file,{contentType:file.type,cacheControl:'31536000',upsert:false});if(up.error)throw up.error;
        dirty=true;showLogo(db.storage.from('butcher-media').getPublicUrl(path).data.publicUrl);toast('Logo ajouté. Enregistrez pour l’appliquer à la carte.');
      }catch(x){msg.textContent='Le logo n’a pas pu être envoyé. Réessayez. ('+x.message+')'}
      box.classList.remove('is-loading');
    };
    f.tplDesign=function(){return{template:'stamup'}};
    f.onsubmit=function(ev){ev.preventDefault();sendOffer(f,live,action)};
  }
  async function sendOffer(f,live,action){
    var b=f.querySelector('[type=submit]'),o=Object.fromEntries(new FormData(f)),valued=/discount$/.test(o.reward_type),msg=f.querySelector('[data-form-message]');
    msg.textContent='';
    if(String(o.program_name||'').trim().length<2){msg.textContent='Donnez un nom à votre carte.';f.elements.program_name.focus();return}
    var bad=tiersOf(f).filter(function(x){return x.at<1||x.at>=Number(o.points_required)||x.description.length<2});
    if(bad.length){msg.textContent='Chaque petite récompense doit arriver avant la '+o.points_required+'e visite, avec un texte d’au moins 2 caractères.';return}
    if(String(o.reward_description||'').trim().length<2){msg.textContent='Écrivez la récompense affichée sur la carte.';f.elements.reward_description.focus();return}
    buttonBusy(b,true,'Enregistrement…');
    try{
      var r=await db.rpc('merchant_save_loyalty_card',{p_name:o.program_name,p_points_required:Number(o.points_required),p_reward_type:o.reward_type,p_reward_value:valued?Number(o.reward_value||0):0,p_reward_description:o.reward_description,p_terms:o.terms,p_primary_color:'#F1CA4B',p_logo_url:f.dataset.logo||null,p_design:{template:'stamup'},p_extra_rewards:tiersOf(f),p_referral_enabled:!!f.elements.referral_enabled.checked});if(r.error)throw r.error;
      // A card not yet online still needs Stamup to put it live.
      if(!live&&!(state.designRequest&&state.designRequest.status!=='ready'&&(state.program||{}).status!=='suspended')){
        var saved=await db.from('loyalty_card_design_requests').upsert({establishment_id:state.session.user.id},{onConflict:'establishment_id'}).select().single();if(saved.error)throw saved.error;
        db.functions.invoke('loyalty-card-request',{body:{}}).catch(function(){}); // the request is already saved
      }
      dirty=false;await load();toast(live?'Carte mise à jour : vos clients voient déjà les changements':'Carte enregistrée');window.scrollTo({top:0,behavior:'smooth'});
    }catch(x){msg.textContent='Votre carte n’a pas pu être enregistrée. Réessayez. ('+x.message+')';buttonBusy(b,false,action)}
  }
  function customers(){var n=state.members.length;content.innerHTML=head('','Clients',n?fmt(n)+' client'+(n>1?'s':'')+' inscrit'+(n>1?'s':'')+' à votre programme':'Les membres de votre programme et leur solde de fidélité.')+'<section class="panel">'+(n?'<div class="table-wrap"><table class="data-table"><thead><tr><th>Client</th><th>Contact</th><th class="num">Visites</th><th>Inscription</th><th>Statut</th></tr></thead><tbody>'+state.members.map(function(x){return'<tr><td>'+person({first_name:x.first_name,last_name:x.last_name})+'</td><td>'+(x.email||x.phone?(x.email?esc(x.email):'')+(x.phone?'<small>'+esc(x.phone)+'</small>':''):'—')+'</td><td class="num"><strong>'+fmt(x.points_balance)+'</strong></td><td>'+date(x.enrolled_at)+'</td><td>'+badge(x.status)+'</td></tr>'}).join('')+'</tbody></table></div>':'<div class="empty-state">Aucun client inscrit pour le moment.</div>')+'</section>'}
  function visitsTable(rows,link){return rows.length?'<div class="table-wrap"><table class="data-table"><thead><tr><th>Date</th><th>Client</th><th>Validation</th><th>Statut</th><th><span class="sbx-sr">Actions</span></th></tr></thead><tbody>'+rows.map(function(x){var m=state.members.find(function(y){return y.id===x.membership_id})||{};return'<tr'+(link?' class="is-link" data-href="'+link+'" tabindex="0"':'')+'><td>'+date(x.requested_at)+'</td><td>'+person(m)+'</td><td>'+esc(x.validation_method==='automatic'?'Automatique':'En caisse')+'</td><td>'+badge(x.status)+'</td><td>'+(x.status==='pending'?'<div class="sbx-actions"><button class="small-btn" data-review="reject" data-id="'+esc(x.id)+'">Refuser</button><button class="small-btn" data-review="approve" data-id="'+esc(x.id)+'">Valider</button></div>':'')+'</td></tr>'}).join('')+'</tbody></table></div>':'<div class="empty-state">Aucune visite enregistrée.</div>'}
  function visits(){var pending=state.visits.filter(function(x){return x.status==='pending'}).length;content.innerHTML=head('','Visites',pending?fmt(pending)+' visite'+(pending>1?'s':'')+' en attente de validation':'Les passages de vos clients et leur validation.')+'<section class="panel">'+visitsTable(state.visits)+'</section>'}
  function rewards(){content.innerHTML=head('','Récompenses','Les récompenses débloquées par vos clients. Marquez-les comme utilisées quand vous les remettez.')+'<section class="panel">'+(state.rewards.length?'<div class="table-wrap"><table class="data-table"><thead><tr><th>Date</th><th>Client</th><th>Récompense</th><th>Statut</th><th><span class="sbx-sr">Actions</span></th></tr></thead><tbody>'+state.rewards.map(function(x){var m=state.members.find(function(y){return y.id===x.membership_id})||{},snap=x.reward_snapshot||{};return'<tr><td>'+date(x.unlocked_at)+'</td><td>'+person(m)+'</td><td>'+esc(snap.description||snap.reward_description||'Récompense fidélité')+'</td><td>'+badge(x.status)+'</td><td>'+(x.status==='available'?'<div class="sbx-actions"><button class="small-btn" data-redeem data-id="'+esc(x.id)+'">Marquer comme utilisée</button></div>':'')+'</td></tr>'}).join('')+'</tbody></table></div>':'<div class="empty-state">Aucune récompense débloquée.</div>')+'</section>'}
  // Posters with the QR code, available once Stamup has published the card.
  var poster={model:'color',size:'a4',title:'Votre fidélité récompensée'},posterData='';
  function posterKey(){return JSON.stringify([state.profile.business_name,state.profile.logo_url,state.program,state.version])}
  function lockedPosters(){
    var r=state.designRequest,sent=!!r&&r.status!=='ready',making=sent&&r.status==='in_progress',paused=(state.program||{}).status==='suspended';
    content.innerHTML=head('','QR code & affiches','Vos affiches prêtes à imprimer, aux couleurs de votre commerce.')+'<section class="panel locked-page"><h2>'+(paused?'Votre carte est suspendue':'Disponible dès que votre carte est prête')+'</h2><p>'+(paused?'Vos affiches seront à nouveau disponibles quand la carte sera remise en ligne.':'Notre équipe termine d’abord votre carte. Vos affiches s’ouvrent ensuite ici automatiquement.')+'</p><ol><li class="'+(sent?'done':'')+'"><i>'+(sent?'✓':'1')+'</i>Vous envoyez votre offre</li><li><i>2</i>'+(making?'Notre équipe prépare votre carte en ce moment':'Notre équipe prépare votre carte')+'</li><li><i>3</i>Vous téléchargez vos affiches avec QR code</li></ol>'+(sent?'':'<a class="lp-primary" href="#card">Aller à ma carte</a>')+'</section>';
  }
  function qr(){
    posterData=posterKey();
    if(!state.program||state.program.status!=='active'){lockedPosters();return}
    var P=window.LoyaltyPoster,v=state.version||{},url=state.program.link_slug?location.origin+'/carte/'+state.program.link_slug:location.origin+'/loyalty/card/?token='+encodeURIComponent(state.program.public_token),shortUrl=url.replace(/^https?:\/\/(www\.)?/,'');
    function choice(name,o,extra){return'<label><input type="radio" name="'+name+'" value="'+o[0]+'"'+(poster[name]===o[0]?' checked':'')+'><span class="poster-option">'+(extra||'')+'<strong>'+o[1]+'</strong><small>'+o[2]+'</small></span></label>'}
    content.innerHTML=head('','QR code & affiches','Choisissez un modèle et un format, puis imprimez. Le QR code est déjà dessus.')+'<section class="panel qr-link"><span class="qr-link-icon">'+icon('qr')+'</span><div><small>Lien de votre carte</small><strong>'+esc(shortUrl)+'</strong><p>C’est l’adresse de votre QR code. Partagez-la aussi sur Instagram, WhatsApp ou votre site.</p></div><div class="qr-link-actions"><button class="small-btn" type="button" data-copy-top>Copier</button><a class="small-btn" href="'+esc(url)+'" target="_blank" rel="noopener">Ouvrir</a></div></section><div class="poster-layout"><form class="panel" data-poster><fieldset><legend>Modèle</legend><div class="poster-models">'+P.MODELS.map(function(m){return choice('model',m,'<canvas data-thumb="'+m[0]+'"></canvas>')}).join('')+'</div></fieldset><fieldset><legend>Format</legend><div class="poster-sizes">'+P.SIZES.map(function(x){return choice('size',[x[0],x[1],x[2]+' · '+P.dims(x)])}).join('')+'</div><p class="poster-size-hint">Touchez un format pour voir sa taille exacte et un exemple d’utilisation.</p></fieldset><label class="lp-field"><span>Titre de l’affiche</span><input name="title" maxlength="60" value="'+esc(poster.title)+'"></label><div class="poster-titles" aria-label="Titres prêts à l’emploi">'+P.TITLES.map(function(x){return'<button type="button" class="push-idea" data-title-preset="'+esc(x[1])+'">'+esc(x[0])+'</button>'}).join('')+'</div><div class="poster-actions"><button class="lp-primary green" type="submit">Télécharger le PDF</button><button class="lp-secondary" type="button" data-print>PDF pour imprimeur (CMYK)</button><p class="poster-print-note">Pour une imprimerie ou des stickers : couleurs CMJN, 3 mm de fonds perdus, traits de coupe. Le rond 8 cm inclut la ligne de découpe « CutContour ».</p><button class="small-btn" type="button" data-all>Télécharger tous les formats (1 PDF)</button><div class="poster-kit"><strong>Kit de démarrage</strong><p>Tout pour lancer votre carte, en un PDF pour l’imprimeur : affiche A4 vitrine, A5 comptoir, chevalets de table, 2 ronds pour la porte, 100 cartes et 100 petits stickers pour les sacs.</p><button class="lp-secondary" type="button" data-kit>Télécharger le kit (CMYK)</button></div><button class="small-btn" type="button" data-copy>Copier le lien de la carte</button></div><p class="lp-message" role="alert" data-form-message></p></form><div class="poster-view"><canvas data-poster-view role="img" aria-label="Aperçu de l’affiche"></canvas></div></div>';
    var f=content.querySelector('[data-poster]'),view=content.querySelector('[data-poster-view]'),message=f.querySelector('[data-form-message]'),ready=null;
    function draw(thumbs){
      if(!ready||!view.isConnected)return;ready.title=poster.title.trim();
      var s=P.SIZES.find(function(x){return x[0]===poster.size});P.draw(view,ready,poster.model,poster.size,1100/Math.max(s[3],s[4]));
      if(thumbs)f.querySelectorAll('[data-thumb]').forEach(function(c){P.draw(c,ready,c.dataset.thumb,'a4',1.6)});
    }
    P.prepare({business:state.profile.business_name,name:state.program.name,reward:v.reward_description,required:v.points_required,color:state.program.primary_color,accent:(window.LoyaltyCard.clean(state.program.card_design)||{}).accent_color,logo:state.profile.logo_url,url:url}).then(function(d){ready=d;draw(true)}).catch(function(x){message.textContent='L’aperçu n’a pas pu être créé. Rechargez la page. ('+x.message+')'});
    f.oninput=function(ev){poster[ev.target.name]=ev.target.value;draw(ev.target.name==='title')};
    f.addEventListener('click',function(ev){if(ev.target.name==='size'&&ev.target.type==='radio'&&ready)P.explain(ev.target.value,Object.assign({},ready,{title:poster.title.trim()}),poster.model)});
    f.querySelectorAll('[data-title-preset]').forEach(function(b){b.onclick=function(){f.elements.title.value=poster.title=b.dataset.titlePreset;draw(true)}});
    f.querySelector('[data-kit]').onclick=async function(){
      if(!ready)return;var b=this,label=b.textContent;b.disabled=true;b.textContent='Préparation du kit…';message.textContent='';await new Promise(function(ok){setTimeout(ok,50)});
      try{await P.printPdf(ready,poster.model,P.KIT.ids,'kit-fidelite-'+(state.program.link_slug||'carte')+'-cmyk.pdf',P.KIT.qty);toast('Kit téléchargé')}catch(x){message.textContent='Le kit n’a pas pu être créé. Réessayez. ('+x.message+')'}
      b.disabled=false;b.textContent=label;
    };
    async function download(b,ids,name){
      if(!ready)return;var label=b.textContent;b.disabled=true;b.textContent='Création du PDF…';message.textContent='';await new Promise(function(ok){setTimeout(ok,50)});
      try{await P.pdf(ready,poster.model,ids,name+'.pdf');toast('PDF téléchargé')}catch(x){message.textContent='Le PDF n’a pas pu être créé. Réessayez. ('+x.message+')'}
      b.disabled=false;b.textContent=label;
    }
    f.onsubmit=function(ev){ev.preventDefault();download(f.querySelector('[type=submit]'),[poster.size],'affiche-fidelite-'+poster.model+'-'+poster.size)};
    f.querySelector('[data-all]').onclick=function(){download(this,P.SIZES.map(function(x){return x[0]}),'affiches-fidelite-'+poster.model)};
    f.querySelector('[data-copy]').onclick=function(){var b=this;navigator.clipboard.writeText(url).then(function(){b.textContent='Lien copié ✓'},function(){message.textContent='Copie impossible. Lien : '+url})};
    content.querySelector('[data-copy-top]').onclick=function(){var b=this;navigator.clipboard.writeText(url).then(function(){b.textContent='Copié ✓';toast('Lien copié')},function(){toast('Lien : '+url)})};
    f.querySelector('[data-print]').onclick=async function(){
      if(!ready)return;var b=this,label=b.textContent;b.disabled=true;b.textContent='Préparation (CMYK)…';message.textContent='';await new Promise(function(ok){setTimeout(ok,50)});
      try{await P.printPdf(ready,poster.model,[poster.size],'imprimeur-fidelite-'+poster.model+'-'+poster.size+'-cmyk.pdf');toast('PDF imprimeur téléchargé')}catch(x){message.textContent='Le PDF imprimeur n’a pas pu être créé. Réessayez. ('+x.message+')'}
      b.disabled=false;b.textContent=label;
    };
  }
  function featurePayload(extra){
    var p=state.program||{},a=state.automation||{},base={p_max_scans_per_day:Number(p.max_scans_per_day||3),p_rapid_scan_window_seconds:Number(p.rapid_scan_window_seconds||90),p_location_required:!!p.location_required,p_geofence_radius:Number(p.geofence_radius||100),p_google_review_enabled:!!a.google_review_enabled,p_google_review_url:state.profile.google_review_url||'',p_review_after_visits:Number(a.review_after_visits||3)};
    return Object.assign(base,extra||{});
  }
  function riskName(type){return{duplicate_scan_blocked:'Scan en double bloqué',rapid_scan_blocked:'Scan trop rapide',scan_limit_reached:'Limite quotidienne atteinte',scan_too_far:'Visite hors du commerce',card_limit_reached:'Créations de cartes inhabituelles'}[type]||type}
  // Push notifications page lives in push.js.
  function pushView(){window.LoyaltyPush.render({box:content,db:db,state:state,esc:esc,icon:icon,head:head,toast:toast,date:date,setDirty:function(v){dirty=v}})}
  function protection(){
    var p=state.program||{},events=state.riskEvents,counts={};events.forEach(function(x){counts[x.event_type]=(counts[x.event_type]||0)+1});
    var rows=events.length?'<div class="table-wrap"><table class="data-table"><thead><tr><th>Date</th><th>Alerte</th><th>Client</th><th>Détail</th></tr></thead><tbody>'+events.map(function(x){var m=state.members.find(function(y){return y.id===x.entity_reference})||{},meta=x.metadata||{},detail=x.event_type==='scan_too_far'&&meta.distance_m?Math.round(meta.distance_m)+' m du commerce':x.event_type==='rapid_scan_blocked'&&meta.seconds_after_visit!=null?meta.seconds_after_visit+' s après le premier scan':x.event_type==='scan_limit_reached'?'Maximum '+(meta.limit||p.max_scans_per_day||3)+' scans':'Tentative automatiquement bloquée';return'<tr><td>'+date(x.created_at)+'</td><td><span class="risk-pill '+esc(x.event_type)+'">'+esc(riskName(x.event_type))+'</span></td><td>'+esc([m.first_name,m.last_name].filter(Boolean).join(' ')||m.email||'Appareil inconnu')+'</td><td>'+esc(detail)+'</td></tr>'}).join('')+'</tbody></table></div>':'<div class="empty-state">Aucune activité suspecte détectée.</div>';
    content.innerHTML=head('','Protection anti-fraude','Les tentatives anormales sont bloquées et regroupées ici.')+'<section class="fraud-summary"><article><span>24 h</span><strong>'+fmt(events.filter(function(x){return Date.now()-new Date(x.created_at)<86400000}).length)+'</strong><small>Alertes récentes</small></article><article><span>Doublons</span><strong>'+fmt(counts.duplicate_scan_blocked||0)+'</strong><small>Scans refusés</small></article><article><span>Distance</span><strong>'+fmt(counts.scan_too_far||0)+'</strong><small>Hors zone</small></article></section><section class="panel"><div class="panel-head"><div><h2>Règles de protection</h2><p>Les doublons restent toujours bloqués. Ajustez les seuils d’alerte et la vérification sur place.</p></div><span class="security-status"><i></i>Active</span></div>'+(state.program?'<form data-protection-form><div class="form-grid"><label class="lp-field"><span>Scans maximum par jour</span><input name="max_scans" type="number" min="1" max="20" value="'+esc(p.max_scans_per_day||3)+'"></label><label class="lp-field"><span>Alerte de scan rapide</span><select name="rapid_window">'+[[30,'Moins de 30 secondes'],[60,'Moins de 1 minute'],[90,'Moins de 1 min 30'],[180,'Moins de 3 minutes'],[300,'Moins de 5 minutes']].map(function(o){return'<option value="'+o[0]+'"'+(Number(p.rapid_scan_window_seconds||90)===o[0]?' selected':'')+'>'+o[1]+'</option>'}).join('')+'</select></label><label class="lp-field"><span>Rayon autorisé (mètres)</span><input name="radius" type="number" min="25" max="1000" value="'+esc(p.geofence_radius||100)+'"></label><label class="switch-field"><input name="location_required" type="checkbox"'+(p.location_required?' checked':'')+(state.profile.latitude==null?' disabled':'')+'><span></span><b>Vérifier la position du client</b><small>'+(state.profile.latitude==null?'Enregistrez d’abord la position du commerce dans Paramètres.':'Bloque les visites effectuées hors du rayon autorisé.')+'</small></label></div><div class="form-actions"><button class="lp-primary" type="submit">Enregistrer la protection</button></div><p class="lp-message" data-form-message></p></form>':'<div class="notice">Activez d’abord votre carte de fidélité.</div>')+'</section><section class="panel"><div class="panel-head"><div><h2>Journal des alertes</h2><p>Les événements les plus récents, sans conserver la position exacte du client.</p></div></div>'+rows+'</section>';
    var f=content.querySelector('[data-protection-form]');if(!f)return;f.onsubmit=async function(ev){ev.preventDefault();var d=new FormData(f),b=f.querySelector('button'),m=f.querySelector('[data-form-message]');buttonBusy(b,true,'Enregistrement…');var r=await db.rpc('save_my_loyalty_features',featurePayload({p_max_scans_per_day:Number(d.get('max_scans')),p_rapid_scan_window_seconds:Number(d.get('rapid_window')),p_location_required:d.has('location_required'),p_geofence_radius:Number(d.get('radius'))}));if(r.error){m.textContent='Erreur : '+r.error.message;buttonBusy(b,false,'Enregistrer la protection');return}await load();toast('Protection anti-fraude mise à jour')};
  }
  function reviews(){
    var a=state.automation||{},threshold=Number(a.review_after_visits||2),visits={};
    state.visits.filter(function(x){return x.status==='approved'}).forEach(function(x){visits[x.membership_id]=(visits[x.membership_id]||0)+1});
    var eligible=state.members.filter(function(x){return(visits[x.id]||0)>=threshold}).length;
    var url=state.profile.google_review_url||'',configured=!!url;
    var latest=state.googleReviews[0]||null,prev=state.googleReviews[1]||null;
    var rating=latest?Number(latest.rating).toFixed(1).replace('.',','):'—';
    var totalRev=latest?Number(latest.total_reviews)||0:0;
    var newMonth=latest?Number(latest.new_reviews_month)||0:0;
    var prevNew=prev?Number(prev.new_reviews_month)||0:0;
    var growthPct=prevNew?Math.round((newMonth-prevNew)/prevNew*100):(newMonth?100:0);
    var respRate=latest?Number(latest.response_rate)||0:0;
    var shop=state.profile.business_name||'notre établissement';

    var templates=[
      ['Avis 5★ · Enthousiaste','Merci infiniment pour votre retour 5 étoiles ! Toute l’équipe de '+shop+' est ravie de vous avoir accueilli. Au plaisir de vous revoir très bientôt !'],
      ['Avis 5★ · Client fidèle','Un grand merci pour votre fidélité et votre message qui nous fait très plaisir ! À très vite chez '+shop+'.'],
      ['Avis 5★ · Sans commentaire','Merci beaucoup pour vos 5 étoiles ! Votre satisfaction est notre plus belle récompense. À très bientôt chez '+shop+' !'],
      ['Avis 4★ · Constructif','Merci d’avoir pris le temps de partager votre avis. Nous sommes ravis que votre expérience chez '+shop+' vous ait plu et restons à votre écoute pour mériter la 5e étoile lors de votre prochaine visite !'],
      ['Avis 1–2★ · Apaisement','Bonjour, nous sommes sincèrement désolés que votre passage chez '+shop+' n’ait pas été à la hauteur de vos attentes. N’hésitez pas à nous contacter directement afin que nous puissions échanger et améliorer cela.']
    ];

    content.innerHTML=head('','Avis Google & Réputation','Suivez votre note Google, collectez plus d’avis via QR code & fidélité, et répondez en 10 secondes.')+
      '<section class="stats-grid">'+
        '<article class="stat-card"><small>Note Google</small><strong>'+rating+' ★</strong><span>'+(latest&&latest.notes?esc(latest.notes):'Réputation locale')+'</span></article>'+
        stat('Total avis Google',totalRev,latest?'Rapport '+esc(latest.report_month.slice(0,7)):'En attente de données')+
        '<article class="stat-card"><small>Croissance mensuelle</small><strong>+'+fmt(newMonth)+'</strong><span>'+(prev?(growthPct>=0?'+':'')+growthPct+' % vs mois préc.':'Nouveaux avis ce mois')+'</span></article>'+
        '<article class="stat-card"><small>Taux de réponse</small><strong>'+respRate+' %</strong><span>'+fmt(eligible)+' client'+(eligible>1?'s':'')+' fidèles éligibles</span></article>'+
      '</section>'+
      '<div class="ws-two" style="margin-top:16px">'+
        '<section class="panel"><div class="panel-head"><div><h2>QR code &amp; lien Avis Google</h2><p>Placez ce QR code au comptoir ou partagez le lien après un achat.</p></div><span class="badge '+(configured?'active':'configuring')+'">'+(configured?'Prêt':'Lien requis')+'</span></div>'+
          (configured?'<div class="ws-qr-row"><div class="ws-qr-box" data-review-qr></div><div class="ws-qr-actions"><p class="ws-muted" style="margin:0 0 10px;word-break:break-all;font-size:12px">'+esc(url)+'</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="lp-primary" type="button" data-copy-review-url>Copier le lien</button><button class="lp-secondary" type="button" data-dl-review-qr>Télécharger QR (PNG)</button><a class="small-btn" href="'+esc(url)+'" target="_blank" rel="noopener">Tester le lien</a></div></div></div>':'<div class="empty-state">Ajoutez votre lien d’avis Google ci-dessous pour générer instantanément votre QR code.</div>')+
          '<hr style="border:0;border-top:1px solid #EAE6DC;margin:18px 0">'+
          '<form data-review-form><label class="switch-field review-switch"><input name="enabled" type="checkbox"'+(a.google_review_enabled?' checked':'')+'><span></span><b>Invitation automatique sur la carte fidélité</b><small>Affiche le bouton « Laisser un avis Google » dès qu’un client débloque une récompense ou atteint le nombre de visites choisi.</small></label><div class="form-grid"><label class="lp-field wide"><span>Lien d’avis Google (Google Business Profile)</span><input name="url" type="url" inputmode="url" placeholder="https://g.page/r/…/review" value="'+esc(url)+'"></label><label class="lp-field"><span>Déclencher aussi après</span><select name="threshold">'+[1,2,3,4,5,7,10].map(function(x){return'<option value="'+x+'"'+(threshold===x?' selected':'')+'>'+x+' visite'+(x>1?'s':'')+'</option>'}).join('')+'</select></label></div><div class="ws-reply-box" style="margin:12px 0;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap"><div><strong style="color:#171717;font-size:13px">Pas le temps ? C’est OK !</strong><p>Demandez à l’équipe Stamup de retrouver et configurer votre lien d’avis Google pour vous.</p></div><button class="lp-secondary" type="button" data-ask-stamup-review>Demander à Stamup de le faire</button></div><p class="lp-message" data-ask-review-msg role="status"></p><div class="form-actions"><button class="lp-primary" type="submit">Enregistrer</button></div><p class="lp-message" data-form-message></p></form>'+
        '</section>'+
        '<section class="panel"><div class="panel-head"><div><h2>Modèles de réponse (10 secondes)</h2><p>Cliquez sur « Copier » puis collez directement dans votre fiche Google.</p></div></div>'+
          templates.map(function(t,i){return'<article class="ws-task-card"><div class="ws-task-top"><strong>'+esc(t[0])+'</strong><button type="button" class="small-btn" data-copy-tpl="'+i+'">Copier</button></div><p class="ws-task-desc">'+esc(t[1])+'</p></article>'}).join('')+
        '</section>'+
      '</div>';

    var qrBox=content.querySelector('[data-review-qr]');
    if(qrBox&&configured&&window.QRCode){
      qrBox.innerHTML='';
      new window.QRCode(qrBox,{text:url,width:148,height:148,colorDark:'#171717',colorLight:'#FFFFFF',correctLevel:window.QRCode.CorrectLevel.M});
    }
    var copyUrl=content.querySelector('[data-copy-review-url]');
    if(copyUrl)copyUrl.onclick=function(){navigator.clipboard&&navigator.clipboard.writeText(url);toast('Lien avis Google copié ✓')};
    var dlQr=content.querySelector('[data-dl-review-qr]');
    if(dlQr)dlQr.onclick=function(){
      var c=qrBox&&qrBox.querySelector('canvas'),img=qrBox&&qrBox.querySelector('img');
      var src=c?c.toDataURL('image/png'):(img?img.src:'');
      if(!src)return;
      var link=document.createElement('a');link.href=src;link.download='qr-avis-google.png';link.click();
    };
    content.querySelectorAll('[data-copy-tpl]').forEach(function(b){
      b.onclick=function(){
        var text=templates[Number(b.dataset.copyTpl)][1];
        if(navigator.clipboard)navigator.clipboard.writeText(text);
        b.textContent='Copié ✓';toast('Réponse copiée');
        setTimeout(function(){b.textContent='Copier'},1500);
      };
    });
    var askBtn=content.querySelector('[data-ask-stamup-review]'),askMsg=content.querySelector('[data-ask-review-msg]');
    if(askBtn){
      askBtn.onclick=async function(){
        askBtn.disabled=true;askBtn.textContent='Envoi…';askMsg.textContent='';
        var r=await db.rpc('client_request_google_review_setup');
        if(r.error){
          askBtn.disabled=false;askBtn.textContent='Demander à Stamup de le faire';
          askMsg.style.color='#c53939';askMsg.textContent='Erreur : '+r.error.message;
          return;
        }
        askBtn.textContent='Demande envoyée ✓';
        askMsg.style.color='#15803D';
        askMsg.textContent=r.data&&r.data.already_requested?'Votre demande est déjà en cours de traitement par l’équipe Stamup ✓':'Demande envoyée à Stamup ✓ Nous allons configurer votre lien d’avis Google pour vous.';
        toast('Demande envoyée à Stamup ✓');
      };
    }
    var f=content.querySelector('[data-review-form]');f.onsubmit=async function(ev){ev.preventDefault();var d=new FormData(f),b=f.querySelector('button'),m=f.querySelector('[data-form-message]');buttonBusy(b,true,'Enregistrement…');var r=await db.rpc('save_my_loyalty_features',featurePayload({p_google_review_enabled:d.has('enabled'),p_google_review_url:d.get('url'),p_review_after_visits:Number(d.get('threshold'))}));if(r.error){m.textContent=r.error.message==='invalid_google_review_url'?'Utilisez le lien Google fourni dans votre fiche d’établissement.':'Erreur : '+r.error.message;buttonBusy(b,false,'Enregistrer');return}await load();toast('Paramètres Avis Google enregistrés')};
  }
  // The shop's position, used to count only the visits made on site. Required: without it the QR code works from anywhere.
  function hasPosition(){return state.profile.latitude!=null&&state.profile.longitude!=null}
  function positionPanel(){
    var p=state.profile,known=hasPosition(),prog=state.program||{},verify=!!prog.location_required;
    if(known)return'<section class="panel position-panel is-done"><div class="panel-head"><div><h2>Position du commerce</h2><p>Position enregistrée. '+(verify?'Seules les visites faites dans votre commerce sont comptées.':'La vérification sur place est désactivée : activez-la dans Protection anti-fraude.')+' <a target="_blank" rel="noopener" href="https://www.google.com/maps?q='+esc(p.latitude+','+p.longitude)+'">Voir sur la carte</a></p></div><span class="badge active">Enregistrée</span></div><div class="position-actions"><button class="small-btn" type="button" data-save-position>Mettre à jour la position</button><small>À refaire depuis le commerce si vous déménagez.</small></div><p class="lp-message" role="status" data-position-message></p></section>';
    return'<section class="panel position-panel is-required"><div class="panel-head"><div><h2>Enregistrez la position de votre commerce</h2><p>Action obligatoire pour protéger votre programme de fidélité.</p></div><span class="badge rejected">Obligatoire</span></div>'+
      '<div class="position-why"><p><strong>Pourquoi c’est obligatoire ?</strong> Sans la position, votre QR code fonctionne de n’importe où. Une simple photo de votre affiche, partagée entre amis ou sur les réseaux, suffit pour cumuler des visites sans venir, et vous offrez des récompenses à des personnes qui ne sont pas vos clients.</p><ul><li>Seules les visites faites <strong>dans votre commerce</strong> sont comptées.</li><li>Les scans à distance sont bloqués et signalés dans Protection anti-fraude.</li><li>Vos récompenses vont à vos vrais clients fidèles.</li></ul><p><strong>Comment faire ?</strong> Depuis votre <strong>téléphone</strong>, à l’intérieur du commerce, touchez le bouton ci-dessous et autorisez la localisation. Cela prend 10 secondes. Sur ordinateur, la position est souvent trop imprécise.</p></div>'+
      (state.program?'<label class="switch-field"><input type="checkbox" data-position-verify checked><span></span><b>Compter uniquement les visites faites sur place</b><small>Recommandé. Le client confirme sa position quand il scanne votre QR code.</small></label>':'')+
      '<div class="position-actions"><button class="lp-primary" type="button" data-save-position>Enregistrer la position maintenant</button></div><p class="lp-message" role="status" data-position-message></p></section>';
  }
  function bindPosition(){
    var b=content.querySelector('[data-save-position]'),m=content.querySelector('[data-position-message]'),verify=content.querySelector('[data-position-verify]');if(!b)return;
    b.onclick=function(){
      function stop(text){m.style.color='';m.textContent=text;b.disabled=false}
      if(!navigator.geolocation)return stop('Cet appareil ne donne pas sa position. Utilisez votre téléphone.');
      b.disabled=true;m.style.color='';m.textContent='Recherche de la position…';
      navigator.geolocation.getCurrentPosition(async function(x){
        var c=x.coords;if(c.accuracy>100)return stop('Position trop imprécise ('+Math.round(c.accuracy)+' m). Utilisez un téléphone, dans le commerce, avec la position exacte activée.');
        var r=await db.from('butcher_profiles').update({latitude:Number(c.latitude.toFixed(6)),longitude:Number(c.longitude.toFixed(6))}).eq('id',state.session.user.id);
        if(r.error)return stop('Erreur : '+r.error.message);
        state.profile.latitude=c.latitude;state.profile.longitude=c.longitude;
        if(verify&&verify.checked&&state.program&&!state.program.location_required){var f=await db.rpc('save_my_loyalty_features',featurePayload({p_location_required:true}));if(f.error){await load();return stop('Position enregistrée, mais la vérification n’a pas pu être activée : '+f.error.message)}}
        await load();toast('Position du commerce enregistrée');
      },function(x){stop(x.code===1?'Autorisez la position pour ce site, puis réessayez.':'Position introuvable. Activez la localisation, puis réessayez.')},{enableHighAccuracy:true,timeout:15000,maximumAge:0});
    };
  }
  function appInfoPanel(){
    var m=window.StamupMobile,ver=(m&&m.version)||window.__STAMUP_BUNDLE_VERSION__||'Web';
    return'<section class="panel"><div class="panel-head"><div><h2>Application Stamup</h2><p>'+(m?'Alertes natives sur votre téléphone (visites à valider & récompenses débloquées) et mises à jour automatiques.':'Espace web Stamup Business.')+'</p></div><span class="badge active">v'+esc(ver)+'</span></div>'+(m?'<div class="form-actions" style="margin-top:0"><button class="lp-primary" type="button" data-native-push-test>Tester l’alerte téléphone</button></div><p class="lp-message" data-native-push-msg></p>':'')+'</section>';
  }
  function bindAppInfo(){
    var b=content.querySelector('[data-native-push-test]'),msg=content.querySelector('[data-native-push-msg]');
    if(!b||!window.StamupMobile)return;
    b.onclick=async function(){
      buttonBusy(b,true,'Envoi…');msg.textContent='';
      await window.StamupMobile.registerPush();
      var res=await window.StamupMobile.sendTestAlert();
      buttonBusy(b,false,'Tester l’alerte téléphone');
      msg.style.color=res&&res.ok?'#15803D':'';
      msg.textContent=res&&res.ok?'Alerte envoyée sur votre téléphone ✓':'Activez les notifications dans les réglages du téléphone (et configurez Firebase FCM).';
    };
  }
  function settings(){content.innerHTML=head('','Paramètres','Informations utilisées pour personnaliser votre espace et votre carte.')+positionPanel()+'<section class="panel"><div class="panel-head"><div><h2>Informations du commerce</h2></div></div><form data-profile-form><div class="form-grid"><label class="lp-field"><span>Nom du commerce</span><input name="business_name" value="'+esc(state.profile.business_name||'')+'" required></label><label class="lp-field"><span>Téléphone</span><input name="phone" value="'+esc(state.profile.phone||'')+'"></label><label class="lp-field"><span>Ville</span><input name="city" value="'+esc(state.profile.city||'')+'"></label><label class="lp-field"><span>Code postal</span><input name="postal_code" value="'+esc(state.profile.postal_code||'')+'"></label></div><div class="form-actions"><button class="lp-primary" type="submit">Enregistrer</button></div><p class="lp-message" data-form-message></p></form></section>'+appInfoPanel();bindPosition();bindAppInfo();content.querySelector('[data-profile-form]').onsubmit=async function(e){e.preventDefault();var f=e.currentTarget,d=new FormData(f),r=await db.from('butcher_profiles').update({business_name:d.get('business_name'),phone:d.get('phone')||null,city:d.get('city')||null,postal_code:d.get('postal_code')||null}).eq('id',state.session.user.id);var m=f.querySelector('[data-form-message]');m.textContent=r.error?'Erreur : '+r.error.message:'Informations enregistrées ✓';m.style.color=r.error?'':'#287c48';if(!r.error)load()}}
  // Visits waiting for the shop, and rewards handed over at the till.
  content.addEventListener('click',function(ev){var row=ev.target.closest('tr[data-href]');if(row&&!ev.target.closest('button,a'))location.hash=row.dataset.href});
  content.addEventListener('keydown',function(ev){var row=ev.target.closest&&ev.target.closest('tr[data-href]');if(row&&ev.target===row&&(ev.key==='Enter'||ev.key===' ')){ev.preventDefault();location.hash=row.dataset.href}});
  content.addEventListener('click',async function(ev){
    var b=ev.target.closest('[data-review],[data-redeem]');if(!b)return;
    var approve=b.dataset.review==='approve',review=!!b.dataset.review,row=b.closest('tr');
    row.querySelectorAll('button').forEach(function(x){x.disabled=true});
    var r=review?await db.rpc('merchant_review_visit',{p_visit_id:b.dataset.id,p_approve:approve,p_reason:null}):await db.rpc('merchant_redeem_reward',{p_reward_id:b.dataset.id});
    if(r.error){toast('Action impossible : '+r.error.message);row.querySelectorAll('button').forEach(function(x){x.disabled=false});return}
    toast(!review?'Récompense marquée comme utilisée':!approve?'Visite refusée':r.data&&r.data.reward_unlocked?'Visite validée, récompense débloquée':'Visite validée');
    load().catch(function(x){toast('Actualisation impossible : '+x.message)});
  });
  function featureEnabled(routeName){
    if(state.staffMembership){
      var staffAllowed=state.staffMembership.role==='manager'?['overview','customers','visits','rewards','qr','push']:['visits','rewards'];
      return staffAllowed.indexOf(routeName)>=0;
    }
    var loyaltyRoutes=['overview','card','customers','visits','rewards','qr','protection','push'];
    if(loyaltyRoutes.indexOf(routeName)>=0)return state.features.loyalty!==false;
    var key={analytics:'analytics','seo-geo':'seo_geo','social-media':'social_media','content-calendar':'content_calendar',credits:'credits',reviews:'google_reviews',ads:'ads',team:'team',chat:'support_chat'}[routeName];
    return !key||state.features[key]===true;
  }
  function defaultRoute(){
    if(state.staffMembership)return state.staffMembership.role==='manager'?'overview':'visits';
    if(state.features.loyalty!==false)return 'overview';
    if(state.features.analytics)return 'analytics';
    if(state.features.seo_geo)return 'seo-geo';
    if(state.features.social_media)return 'social-media';
    if(state.features.content_calendar)return 'content-calendar';
    if(state.features.credits)return 'credits';
    if(state.features.google_reviews)return 'reviews';
    if(state.features.ads)return 'ads';
    if(state.features.team)return 'team';
    if(state.features.support_chat)return 'chat';
    return 'settings';
  }
  var anTab='visitors',anPeriod='year',anCursor=new Date(),anSelected=-1;
  function analytics(){
    var now=new Date(),entries=state.analytics||[];
    var TABS=[['visitors','Visiteurs site','visiteur'],['page_views','Pages vues','page vue'],['contacts','Contacts & Appels','contact'],['source_google','Trafic Google','visite Google']];
    var tab=TABS.find(function(x){return x[0]===anTab})||TABS[0];
    function isoDay(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
    function startOfWeek(d){var x=new Date(d.getFullYear(),d.getMonth(),d.getDate());var day=(x.getDay()+6)%7;x.setDate(x.getDate()-day);return x}

    // Build buckets for Week (7 days), Month (28-31 days), or Year (12 months) + matching previous period for growth %.
    var buckets=[],periodLabel='',rangeStart,rangeEnd,prevStart,prevEnd;
    var monthsShort=['Janv.','Févr.','Mars','Avr.','Mai','Juin','Juil.','Août','Sept.','Oct.','Nov.','Déc.'];
    var monthsFull=['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
    var daysShort=['Lun','Mar','Mer','Jeu','Ven','Sam','Dim'];
    if(anPeriod==='week'){
      rangeStart=startOfWeek(anCursor);rangeEnd=new Date(rangeStart);rangeEnd.setDate(rangeStart.getDate()+7);
      prevStart=new Date(rangeStart);prevStart.setDate(rangeStart.getDate()-7);prevEnd=new Date(rangeStart);
      periodLabel='Semaine du '+new Intl.DateTimeFormat('fr-FR',{day:'numeric',month:'short'}).format(rangeStart);
      for(var w=0;w<7;w++){
        var wd=new Date(rangeStart);wd.setDate(rangeStart.getDate()+w);
        var wdEnd=new Date(wd);wdEnd.setDate(wd.getDate()+1);
        buckets.push({short:daysShort[w]+' '+wd.getDate(),full:new Intl.DateTimeFormat('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(wd),start:wd,end:wdEnd,isNow:isoDay(wd)===isoDay(now),isFuture:wd>now});
      }
    }else if(anPeriod==='month'){
      var y=anCursor.getFullYear(),m=anCursor.getMonth(),dim=new Date(y,m+1,0).getDate();
      rangeStart=new Date(y,m,1);rangeEnd=new Date(y,m+1,1);
      prevStart=new Date(y,m-1,1);prevEnd=new Date(y,m,1);
      periodLabel=monthsFull[m]+' '+y;
      for(var d=1;d<=dim;d++){
        var md=new Date(y,m,d),mdEnd=new Date(y,m,d+1);
        buckets.push({short:(d===1||d===dim||d%5===0)?String(d):'',full:new Intl.DateTimeFormat('fr-FR',{day:'numeric',month:'long',year:'numeric'}).format(md),start:md,end:mdEnd,isNow:isoDay(md)===isoDay(now),isFuture:md>now});
      }
    }else{
      var yr=anCursor.getFullYear();
      rangeStart=new Date(yr,0,1);rangeEnd=new Date(yr+1,0,1);
      prevStart=new Date(yr-1,0,1);prevEnd=new Date(yr,0,1);
      periodLabel=String(yr);
      for(var mo=0;mo<12;mo++){
        var ms=new Date(yr,mo,1),me=new Date(yr,mo+1,1);
        buckets.push({short:monthsShort[mo],full:monthsFull[mo]+' '+yr,start:ms,end:me,isNow:yr===now.getFullYear()&&mo===now.getMonth(),isFuture:yr>now.getFullYear()||(yr===now.getFullYear()&&mo>now.getMonth())});
      }
    }

    function summarize(a,b){
      var sA=isoDay(a),sB=isoDay(b);
      var es=entries.filter(function(x){return x.entry_date>=sA&&x.entry_date<sB});
      var sum=function(k){return es.reduce(function(acc,x){return acc+(Number(x[k])||0)},0)};
      var visitors=sum('visitors'),page_views=sum('page_views'),calls=sum('calls'),directions=sum('directions'),leads=sum('leads');
      var source_google=sum('source_google'),source_social=sum('source_social'),source_direct=sum('source_direct');
      var contacts=calls+directions+leads;
      var pagesPerVisit=visitors?(page_views/visitors).toFixed(1).replace('.',','):'0';
      var convRate=visitors?((contacts/visitors)*100).toFixed(1).replace('.',',')+' %':'0 %';
      var notes=es.filter(function(x){return x.notes}).map(function(x){return{date:x.entry_date,text:x.notes}});
      return{visitors:visitors,page_views:page_views,calls:calls,directions:directions,leads:leads,contacts:contacts,source_google:source_google,source_social:source_social,source_direct:source_direct,pagesPerVisit:pagesPerVisit,convRate:convRate,notes:notes};
    }

    buckets.forEach(function(b){b.stats=summarize(b.start,b.end);b.value=b.stats[anTab]||0});
    var curTot=summarize(rangeStart,rangeEnd),prevTot=summarize(prevStart,prevEnd);
    var totalVal=curTot[anTab]||0,prevVal=prevTot[anTab]||0;
    var growth=prevVal?Math.round((totalVal-prevVal)/prevVal*100):(totalVal?100:0);
    var max=Math.max.apply(null,buckets.map(function(x){return x.value}).concat([0]));
    var step=max<=4?1:max<=10?2:max<=20?5:max<=50?10:max<=200?50:Math.ceil(max/400)*100;
    var top=Math.max(step*4,Math.ceil(max/step)*step);
    var grid=[4,3,2,1,0].map(function(i){return'<span><em>'+fmt(Math.round(top/4*i))+'</em></span>'}).join('');
    if(anSelected>=buckets.length)anSelected=-1;

    var bars=buckets.map(function(b,idx){
      var v=b.value,unit=tab[2]+(v>1?'s':''),label=fmt(v)+' '+unit;
      return'<button type="button" data-an-bar="'+idx+'" class="ov-bar'+(v?'':' is-zero')+(b.isFuture?' is-future':'')+(b.isNow?' is-now':'')+(anSelected===idx?' is-selected':'')+(anPeriod==='month'?' is-dense':'')+'" aria-label="'+esc(b.full)+' : '+label+'"><i style="height:'+(v?Math.max(3,v/top*100):0)+'%"></i><span class="ov-tip"><small>'+esc(b.full)+'</small><b>'+label+'</b></span><em>'+esc(b.short)+'</em></button>';
    }).join('');

    var totalSources=curTot.source_google+curTot.source_social+curTot.source_direct;
    var googleShare=totalSources?Math.round(curTot.source_google/totalSources*100):0;

    var detailBucket=anSelected>=0?buckets[anSelected]:null;
    var detailStats=detailBucket?detailBucket.stats:curTot;
    var detailTitle=detailBucket?'Détails site web · '+detailBucket.full:'Détails site web · '+periodLabel;
    var detailHtml='<section class="panel ws-detail-panel"><div class="panel-head"><div><h2>'+esc(detailTitle)+'</h2><p>'+(detailBucket?'Cliquez sur une autre barre du graphique pour comparer.':'Cliquez sur n’importe quelle barre du graphique ci-dessus pour afficher le détail du site web.')+'</p></div>'+(detailBucket?'<button type="button" class="small-btn" data-an-clear>Voir toute la période</button>':'')+'</div>'+
      '<div class="ws-detail-grid">'+
        '<div class="ws-detail-box"><small>Visiteurs du site</small><strong>'+fmt(detailStats.visitors)+'</strong></div>'+
        '<div class="ws-detail-box"><small>Pages vues</small><strong>'+fmt(detailStats.page_views)+'</strong></div>'+
        '<div class="ws-detail-box"><small>Pages / visiteur</small><strong>'+esc(detailStats.pagesPerVisit)+'</strong></div>'+
        '<div class="ws-detail-box"><small>Taux de conversion</small><strong>'+esc(detailStats.convRate)+'</strong></div>'+
        '<div class="ws-detail-box"><small>Formulaires / Leads</small><strong>'+fmt(detailStats.leads)+'</strong></div>'+
        '<div class="ws-detail-box"><small>Appels depuis le site</small><strong>'+fmt(detailStats.calls)+'</strong></div>'+
        '<div class="ws-detail-box"><small>Clics itinéraire</small><strong>'+fmt(detailStats.directions)+'</strong></div>'+
        '<div class="ws-detail-box"><small>Total contacts</small><strong>'+fmt(detailStats.contacts)+'</strong></div>'+
      '</div>'+
      '<div class="ws-meta-row"><span>Origine Google : <strong>'+fmt(detailStats.source_google)+'</strong></span><span>Réseaux sociaux : <strong>'+fmt(detailStats.source_social)+'</strong></span><span>Accès direct : <strong>'+fmt(detailStats.source_direct)+'</strong></span></div>'+
      (detailStats.notes.length?'<ul class="ws-list">'+detailStats.notes.map(function(x){return'<li><span>'+esc(x.text)+'</span><small class="ws-muted">'+esc(x.date)+'</small></li>'}).join('')+'</ul>':'')+
      '</section>';

    content.innerHTML=head('','Analytics · Site web','Suivez les visiteurs, pages vues, origines du trafic et demandes générées par votre site web.','<button class="lp-secondary" type="button" data-export>Exporter CSV</button>')+
      '<section class="panel ov-chart-panel">'+
        '<div class="panel-head ov-chart-head">'+
          '<div class="ov-tabs" role="tablist" aria-label="Métrique site web">'+TABS.map(function(x){return'<button type="button" role="tab" aria-selected="'+(x[0]===anTab)+'" data-an-tab="'+x[0]+'">'+x[1]+'</button>'}).join('')+'</div>'+
          '<div class="ws-an-controls">'+
            '<div class="ov-tabs" role="tablist" aria-label="Période">'+[['week','Semaine'],['month','Mois'],['year','Année']].map(function(p){return'<button type="button" role="tab" aria-selected="'+(p[0]===anPeriod)+'" data-an-period="'+p[0]+'">'+p[1]+'</button>'}).join('')+'</div>'+
            '<div class="ov-year"><button type="button" data-an-step="-1" aria-label="Période précédente">‹</button><b>'+esc(periodLabel)+'</b><button type="button" data-an-step="1" aria-label="Période suivante">›</button></div>'+
          '</div>'+
        '</div>'+
        '<p class="ov-total"><strong>'+fmt(totalVal)+'</strong> '+tab[2]+(totalVal>1?'s':'')+' · '+esc(periodLabel)+' <span class="ws-growth '+(growth>=0?'up':'down')+'">'+(growth>=0?'+':'')+growth+' %</span></p>'+
        '<div class="ov-chart" role="region" aria-label="Graphique Analytics site web"><div class="ov-grid" aria-hidden="true">'+grid+'</div><div class="ov-bars">'+bars+'</div></div>'+
      '</section>'+
      detailHtml+
      '<section class="stats-grid" style="margin-top:16px">'+
        stat('Visiteurs site',curTot.visitors,periodLabel)+
        stat('Pages vues',curTot.page_views,curTot.pagesPerVisit+' pages / visiteur')+
        stat('Contacts générés',curTot.contacts,curTot.leads+' leads · '+curTot.calls+' appels')+
        '<article class="stat-card"><small>Taux de conversion</small><strong>'+esc(curTot.convRate)+'</strong><span>Contacts / visiteurs</span></article>'+
        '<article class="stat-card"><small>Part Google</small><strong>'+googleShare+' %</strong><span>'+fmt(curTot.source_google)+' visites Google</span></article>'+
      '</section>';

    content.querySelectorAll('[data-an-tab]').forEach(function(b){b.onclick=function(){anTab=b.dataset.anTab;analytics()}});
    content.querySelectorAll('[data-an-period]').forEach(function(b){b.onclick=function(){anPeriod=b.dataset.anPeriod;anSelected=-1;analytics()}});
    content.querySelectorAll('[data-an-step]').forEach(function(b){b.onclick=function(){
      var dir=Number(b.dataset.anStep);anSelected=-1;
      if(anPeriod==='week')anCursor=new Date(anCursor.getFullYear(),anCursor.getMonth(),anCursor.getDate()+dir*7);
      else if(anPeriod==='month')anCursor=new Date(anCursor.getFullYear(),anCursor.getMonth()+dir,1);
      else anCursor=new Date(anCursor.getFullYear()+dir,anCursor.getMonth(),1);
      analytics();
    }});
    content.querySelectorAll('[data-an-bar]').forEach(function(b){b.onclick=function(){var idx=Number(b.dataset.anBar);anSelected=(anSelected===idx?-1:idx);analytics()}});
    var clearBtn=content.querySelector('[data-an-clear]');if(clearBtn)clearBtn.onclick=function(){anSelected=-1;analytics()};
    content.querySelector('[data-export]').onclick=function(){
      var rows=['periode,visiteurs_site,pages_vues,formulaires_leads,appels,itineraires,source_google,source_social,source_direct'].concat(buckets.map(function(b){var s=b.stats;return'"'+b.full+'",'+s.visitors+','+s.page_views+','+s.leads+','+s.calls+','+s.directions+','+s.source_google+','+s.source_social+','+s.source_direct}));
      var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([rows.join('\n')],{type:'text/csv'}));a.download='analytics-site-web-'+anPeriod+'.csv';a.click();URL.revokeObjectURL(a.href);
    };
  }
  var CREDIT_CATS=[['website_update','Modification site web'],['content_change','Texte / Photo / Tarif'],['new_section','Nouvelle section / Promo'],['seo_update','SEO / Google Business'],['bug_fix','Correction / Technique'],['other','Autre demande / Détail']];
  var CREDIT_STATUSES={pending:'En attente',in_progress:'En cours',in_review:'Prêt à vérifier',completed:'Terminée',cancelled:'Annulée'};
  var CREDIT_IDEAS=[
    ['Modifier un texte / tarif','content_change','Mettre à jour nos tarifs et textes sur la page d’accueil','Merci de mettre à jour les informations suivantes : '],
    ['Changer une photo / bannière','content_change','Remplacer la photo principale du site','Je souhaite changer l’image de la section suivante : '],
    ['Ajouter une promotion','new_section','Ajouter une offre promotionnelle sur le site','Merci d’afficher cette promotion sur le site : '],
    ['Horaires / coordonnées','website_update','Mettre à jour nos horaires d’ouverture','Voici nos nouveaux horaires / coordonnées : '],
    ['Question / détail','other','Demande d’information sur le site','Bonjour, j’aurais besoin d’un détail concernant : ']
  ];
  function creditsView(){
    var bal=state.creditBalance||{credits_total:0,credits_used:0,plan_label:'Pack Crédits'};
    var total=Number(bal.credits_total)||0,used=Number(bal.credits_used)||0,remaining=Math.max(0,total-used);
    var reqs=state.creditRequests||[];
    var activeCount=reqs.filter(function(r){return['pending','in_progress','in_review'].indexOf(r.status)>=0}).length;
    var doneCount=reqs.filter(function(r){return r.status==='completed'}).length;
    var catName=function(c){var f=CREDIT_CATS.find(function(x){return x[0]===c});return f?f[1]:c};

    var listHtml=reqs.length?reqs.map(function(r){
      return'<article class="ws-task-card" data-req-id="'+esc(r.id)+'">'+
        '<div class="ws-task-top"><div><strong>'+esc(r.title)+'</strong><small>'+esc(catName(r.category))+(r.priority==='urgent'?' · <b style="color:#b91c1c">Urgent</b>':'')+' · '+date(r.created_at)+'</small></div>'+
        '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><span class="ws-credit-pill">'+fmt(r.credits_cost||1)+' crédit'+((r.credits_cost||1)>1?'s':'')+'</span><span class="badge '+esc(r.status)+'">'+esc(CREDIT_STATUSES[r.status]||r.status)+'</span></div></div>'+
        (r.page_url?'<p class="ws-muted" style="margin:6px 0 0;font-size:12px">Page : <a href="'+esc(r.page_url)+'" target="_blank" rel="noopener">'+esc(r.page_url)+'</a></p>':'')+
        '<p class="ws-task-desc">'+esc(r.description).replace(/\n/g,'<br>')+'</p>'+
        (r.admin_reply?'<div class="ws-reply-box"><strong>Réponse de votre équipe :</strong><p>'+esc(r.admin_reply).replace(/\n/g,'<br>')+'</p></div>':'')+
        (r.client_feedback?'<p class="ws-muted" style="margin:8px 0 0;font-size:13px"><strong>Votre retour :</strong> '+esc(r.client_feedback)+'</p>':'')+
        (r.status!=='cancelled'?'<form class="ws-inline-reply" data-client-reply="'+esc(r.id)+'"><input name="feedback" maxlength="1000" placeholder="Ajouter une précision ou confirmer la modification…" value="'+esc(r.client_feedback||'')+'"><button class="small-btn" type="submit">Envoyer</button></form>':'')+
      '</article>';
    }).join(''):'<div class="empty-state">Aucune demande pour le moment. Utilisez le formulaire à gauche pour demander une modification sur votre site web.</div>';

    content.innerHTML=head('','Credits & Demandes','Demandez une modification sur votre site web, un ajout de contenu ou un détail technique et suivez l’avancement en direct.')+
      '<section class="stats-grid">'+
        stat('Crédits disponibles',remaining,esc(bal.plan_label||'Pack Crédits'))+
        stat('Crédits utilisés',used,'Sur '+fmt(total)+' crédit'+(total>1?'s':''))+
        stat('Demandes en cours',activeCount,'En attente ou en traitement')+
        stat('Demandes terminées',doneCount,'Mises en ligne')+
      '</section>'+
      '<div class="ws-two" style="margin-top:16px">'+
        '<section class="panel"><div class="panel-head"><div><h2>Nouvelle demande</h2><p>Décrivez ce que vous souhaitez modifier sur votre site web.</p></div></div>'+
          '<div class="ws-chips" style="margin-bottom:12px">'+CREDIT_IDEAS.map(function(x,i){return'<button type="button" class="small-btn" data-credit-idea="'+i+'">'+esc(x[0])+'</button>'}).join('')+'</div>'+
          '<form data-credit-form><div class="form-grid">'+
            '<label class="lp-field wide"><span>Titre de la demande *</span><input name="title" required minlength="2" maxlength="180" placeholder="Ex. Mettre à jour les horaires d’été sur la page contact"></label>'+
            '<label class="lp-field"><span>Catégorie</span><select name="category">'+CREDIT_CATS.map(function(c){return'<option value="'+c[0]+'">'+esc(c[1])+'</option>'}).join('')+'</select></label>'+
            '<label class="lp-field"><span>Priorité</span><select name="priority"><option value="normal">Normale</option><option value="urgent">Urgente</option></select></label>'+
            '<label class="lp-field wide"><span>Lien de la page concernée (optionnel)</span><input type="url" name="page_url" placeholder="https://votresite.fr/tarifs"></label>'+
            '<label class="lp-field wide"><span>Détails de votre demande *</span><textarea name="description" rows="4" required minlength="3" maxlength="4000" placeholder="Expliquez clairement les textes, photos ou changements souhaités…"></textarea></label>'+
          '</div><div class="form-actions"><button class="lp-primary" type="submit">Envoyer ma demande</button></div><p class="lp-message" data-credit-msg role="status"></p></form>'+
        '</section>'+
        '<section class="panel"><div class="panel-head"><div><h2>Suivi de vos demandes</h2><p>Échangez directement avec votre équipe Stamup.</p></div></div>'+listHtml+'</section>'+
      '</div>';

    var form=content.querySelector('[data-credit-form]'),msg=content.querySelector('[data-credit-msg]');
    content.querySelectorAll('[data-credit-idea]').forEach(function(b){
      b.onclick=function(){
        var idea=CREDIT_IDEAS[Number(b.dataset.creditIdea)];
        form.elements.category.value=idea[1];
        form.elements.title.value=idea[2];
        form.elements.description.value=idea[3];
        form.elements.description.focus();
      };
    });
    form.onsubmit=async function(ev){
      ev.preventDefault();
      var btn=form.querySelector('[type=submit]'),fd=new FormData(form);
      btn.disabled=true;btn.textContent='Envoi…';msg.textContent='';
      var r=await db.from('client_credit_requests').insert({
        client_id:state.session.user.id,
        created_by:state.session.user.id,
        title:String(fd.get('title')||'').trim(),
        category:String(fd.get('category')||'website_update'),
        priority:String(fd.get('priority')||'normal'),
        page_url:String(fd.get('page_url')||'').trim()||null,
        description:String(fd.get('description')||'').trim(),
        status:'pending',
        credits_cost:1,
        credits_charged:false
      });
      btn.disabled=false;btn.textContent='Envoyer ma demande';
      if(r.error){msg.style.color='#c53939';msg.textContent='Erreur : '+r.error.message;return}
      form.reset();msg.style.color='#15803D';msg.textContent='Demande envoyée ✓ Notre équipe va la traiter rapidement.';
      toast('Demande envoyée');
      await load();
    };
    content.querySelectorAll('[data-client-reply]').forEach(function(rf){
      rf.onsubmit=async function(ev){
        ev.preventDefault();
        var btn=rf.querySelector('button'),val=rf.elements.feedback.value.trim();
        if(!val)return;
        btn.disabled=true;btn.textContent='…';
        var r=await db.rpc('client_reply_credit_request',{p_request_id:rf.dataset.clientReply,p_feedback:val});
        btn.disabled=false;btn.textContent='Envoyer';
        if(r.error){toast('Erreur : '+r.error.message);return}
        toast('Précision envoyée ✓');
        await load();
      };
    });
  }
  var adsTab='spend',adsPeriod='year',adsPlatform='',adsCursor=new Date(),adsSelected=-1;
  function adsView(){
    var now=new Date(),allEntries=state.ads||[];
    var entries=adsPlatform?allEntries.filter(function(x){return x.platform===adsPlatform}):allEntries;
    var TABS=[['spend','Budget (€)','€ dépensés'],['clicks','Clics','clic'],['leads','Leads','lead'],['cpl','Coût / Lead (€)','€ / lead']];
    var tab=TABS.find(function(x){return x[0]===adsTab})||TABS[0];
    function isoDay(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
    function startOfWeek(d){var x=new Date(d.getFullYear(),d.getMonth(),d.getDate());var day=(x.getDay()+6)%7;x.setDate(x.getDate()-day);return x}
    function eur(n){return new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2}).format(Number(n)||0)+' €'}

    var buckets=[],periodLabel='',rangeStart,rangeEnd,prevStart,prevEnd;
    var monthsShort=['Janv.','Févr.','Mars','Avr.','Mai','Juin','Juil.','Août','Sept.','Oct.','Nov.','Déc.'];
    var monthsFull=['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
    var daysShort=['Lun','Mar','Mer','Jeu','Ven','Sam','Dim'];
    if(adsPeriod==='week'){
      rangeStart=startOfWeek(adsCursor);rangeEnd=new Date(rangeStart);rangeEnd.setDate(rangeStart.getDate()+7);
      prevStart=new Date(rangeStart);prevStart.setDate(rangeStart.getDate()-7);prevEnd=new Date(rangeStart);
      periodLabel='Semaine du '+new Intl.DateTimeFormat('fr-FR',{day:'numeric',month:'short'}).format(rangeStart);
      for(var w=0;w<7;w++){var wd=new Date(rangeStart);wd.setDate(rangeStart.getDate()+w);var wdEnd=new Date(wd);wdEnd.setDate(wd.getDate()+1);buckets.push({short:daysShort[w]+' '+wd.getDate(),full:new Intl.DateTimeFormat('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(wd),start:wd,end:wdEnd,isNow:isoDay(wd)===isoDay(now),isFuture:wd>now})}
    }else if(adsPeriod==='month'){
      var y=adsCursor.getFullYear(),m=adsCursor.getMonth(),dim=new Date(y,m+1,0).getDate();
      rangeStart=new Date(y,m,1);rangeEnd=new Date(y,m+1,1);prevStart=new Date(y,m-1,1);prevEnd=new Date(y,m,1);
      periodLabel=monthsFull[m]+' '+y;
      for(var d=1;d<=dim;d++){var md=new Date(y,m,d),mdEnd=new Date(y,m,d+1);buckets.push({short:(d===1||d===dim||d%5===0)?String(d):'',full:new Intl.DateTimeFormat('fr-FR',{day:'numeric',month:'long',year:'numeric'}).format(md),start:md,end:mdEnd,isNow:isoDay(md)===isoDay(now),isFuture:md>now})}
    }else{
      var yr=adsCursor.getFullYear();
      rangeStart=new Date(yr,0,1);rangeEnd=new Date(yr+1,0,1);prevStart=new Date(yr-1,0,1);prevEnd=new Date(yr,0,1);
      periodLabel=String(yr);
      for(var mo=0;mo<12;mo++){var ms=new Date(yr,mo,1),me=new Date(yr,mo+1,1);buckets.push({short:monthsShort[mo],full:monthsFull[mo]+' '+yr,start:ms,end:me,isNow:yr===now.getFullYear()&&mo===now.getMonth(),isFuture:yr>now.getFullYear()||(yr===now.getFullYear()&&mo>now.getMonth())})}
    }

    function summarize(a,b){
      var sA=isoDay(a),sB=isoDay(b),es=entries.filter(function(x){return x.entry_date>=sA&&x.entry_date<sB});
      var sum=function(k){return es.reduce(function(acc,x){return acc+(Number(x[k])||0)},0)};
      var spend=Math.round(sum('spend_eur')*100)/100,clicks=sum('clicks'),impressions=sum('impressions'),leads=sum('leads');
      var cpl=leads?Math.round((spend/leads)*100)/100:0;
      var ctr=impressions?((clicks/impressions)*100).toFixed(2).replace('.',',')+' %':'0 %';
      var notes=es.filter(function(x){return x.notes}).map(function(x){return{date:x.entry_date,text:(x.platform==='meta_ads'?'Meta Ads':'Google Ads')+' · '+x.notes}});
      return{spend:spend,clicks:clicks,impressions:impressions,leads:leads,cpl:cpl,ctr:ctr,notes:notes};
    }

    buckets.forEach(function(b){b.stats=summarize(b.start,b.end);b.value=b.stats[adsTab]||0});
    var curTot=summarize(rangeStart,rangeEnd),prevTot=summarize(prevStart,prevEnd);
    var totalVal=curTot[adsTab]||0,prevVal=prevTot[adsTab]||0;
    var growth=prevVal?Math.round((totalVal-prevVal)/prevVal*100):(totalVal?100:0);
    var max=Math.max.apply(null,buckets.map(function(x){return x.value}).concat([0]));
    var step=max<=4?1:max<=10?2:max<=20?5:max<=50?10:max<=200?50:Math.ceil(max/400)*100;
    var top=Math.max(step*4,Math.ceil(max/step)*step);
    var grid=[4,3,2,1,0].map(function(i){return'<span><em>'+fmt(Math.round(top/4*i))+'</em></span>'}).join('');
    if(adsSelected>=buckets.length)adsSelected=-1;

    var bars=buckets.map(function(b,idx){
      var v=b.value,label=(adsTab==='spend'||adsTab==='cpl')?eur(v):fmt(v)+' '+tab[2]+(v>1?'s':'');
      return'<button type="button" data-ads-bar="'+idx+'" class="ov-bar'+(v?'':' is-zero')+(b.isFuture?' is-future':'')+(b.isNow?' is-now':'')+(adsSelected===idx?' is-selected':'')+(adsPeriod==='month'?' is-dense':'')+'" aria-label="'+esc(b.full)+' : '+label+'"><i style="height:'+(v?Math.max(3,v/top*100):0)+'%"></i><span class="ov-tip"><small>'+esc(b.full)+'</small><b>'+label+'</b></span><em>'+esc(b.short)+'</em></button>';
    }).join('');

    // Group active campaigns over the selected period
    var sA=isoDay(rangeStart),sB=isoDay(rangeEnd),campMap={};
    entries.filter(function(x){return x.entry_date>=sA&&x.entry_date<sB}).forEach(function(x){
      var k=x.platform+'|'+x.campaign_name;
      if(!campMap[k])campMap[k]={platform:x.platform,name:x.campaign_name,status:x.campaign_status,spend:0,clicks:0,impressions:0,leads:0};
      campMap[k].spend+=Number(x.spend_eur)||0;campMap[k].clicks+=Number(x.clicks)||0;campMap[k].impressions+=Number(x.impressions)||0;campMap[k].leads+=Number(x.leads)||0;
      campMap[k].status=x.campaign_status;
    });
    var campaigns=Object.keys(campMap).map(function(k){return campMap[k]});
    var campRows=campaigns.length?'<div class="table-wrap"><table class="data-table"><thead><tr><th>Campagne</th><th>Plateforme</th><th>Statut</th><th>Budget</th><th>Clics</th><th>Leads</th><th>Coût / Lead</th></tr></thead><tbody>'+campaigns.map(function(c){
      var cpl=c.leads?eur(c.spend/c.leads):'—';
      return'<tr><td><strong>'+esc(c.name)+'</strong></td><td><span class="badge '+(c.platform==='meta_ads'?'in_review':'active')+'">'+(c.platform==='meta_ads'?'Meta Ads':'Google Ads')+'</span></td><td><span class="badge '+esc(c.status)+'">'+esc(({active:'Active',paused:'En pause',completed:'Terminée'}[c.status]||c.status))+'</span></td><td>'+eur(c.spend)+'</td><td>'+fmt(c.clicks)+'</td><td>'+fmt(c.leads)+'</td><td><strong>'+cpl+'</strong></td></tr>';
    }).join('')+'</tbody></table></div>':'<div class="empty-state">Aucune campagne enregistrée sur cette période.</div>';

    var detailBucket=adsSelected>=0?buckets[adsSelected]:null,ds=detailBucket?detailBucket.stats:curTot;
    var detailHtml='<section class="panel ws-detail-panel"><div class="panel-head"><div><h2>'+esc(detailBucket?'Détails publicité · '+detailBucket.full:'Détails publicité · '+periodLabel)+'</h2><p>'+(detailBucket?'Cliquez sur une autre barre pour comparer.':'Cliquez sur une barre du graphique pour voir le détail.')+'</p></div>'+(detailBucket?'<button type="button" class="small-btn" data-ads-clear>Voir toute la période</button>':'')+'</div>'+
      '<div class="ws-detail-grid">'+
        '<div class="ws-detail-box"><small>Budget dépensé</small><strong>'+eur(ds.spend)+'</strong></div>'+
        '<div class="ws-detail-box"><small>Clics</small><strong>'+fmt(ds.clicks)+'</strong></div>'+
        '<div class="ws-detail-box"><small>Leads générés</small><strong>'+fmt(ds.leads)+'</strong></div>'+
        '<div class="ws-detail-box"><small>Coût par lead (CPL)</small><strong>'+(ds.leads?eur(ds.cpl):'—')+'</strong></div>'+
        '<div class="ws-detail-box"><small>Impressions</small><strong>'+fmt(ds.impressions)+'</strong></div>'+
        '<div class="ws-detail-box"><small>Taux de clic (CTR)</small><strong>'+esc(ds.ctr)+'</strong></div>'+
      '</div>'+
      (ds.notes.length?'<ul class="ws-list">'+ds.notes.slice(0,6).map(function(x){return'<li><span>'+esc(x.text)+'</span><small class="ws-muted">'+esc(x.date)+'</small></li>'}).join('')+'</ul>':'')+
      '</section>';

    var totalText=(adsTab==='spend'||adsTab==='cpl')?eur(totalVal):fmt(totalVal)+' '+tab[2]+(totalVal>1?'s':'');
    content.innerHTML=head('','Publicité · Google Ads & Meta Ads','Suivez votre budget, vos clics, vos leads et votre coût par lead par semaine, mois ou année.','<button class="lp-secondary" type="button" data-ads-export>Exporter CSV</button>')+
      '<section class="panel ov-chart-panel">'+
        '<div class="panel-head ov-chart-head">'+
          '<div class="ov-tabs" role="tablist" aria-label="Métrique publicité">'+TABS.map(function(x){return'<button type="button" role="tab" aria-selected="'+(x[0]===adsTab)+'" data-ads-tab="'+x[0]+'">'+x[1]+'</button>'}).join('')+'</div>'+
          '<div class="ws-an-controls">'+
            '<select class="ws-range" data-ads-plat aria-label="Plateforme"><option value=""'+(adsPlatform===''?' selected':'')+'>Google + Meta</option><option value="google_ads"'+(adsPlatform==='google_ads'?' selected':'')+'>Google Ads</option><option value="meta_ads"'+(adsPlatform==='meta_ads'?' selected':'')+'>Meta Ads</option></select>'+
            '<div class="ov-tabs" role="tablist" aria-label="Période">'+[['week','Semaine'],['month','Mois'],['year','Année']].map(function(p){return'<button type="button" role="tab" aria-selected="'+(p[0]===adsPeriod)+'" data-ads-period="'+p[0]+'">'+p[1]+'</button>'}).join('')+'</div>'+
            '<div class="ov-year"><button type="button" data-ads-step="-1" aria-label="Période précédente">‹</button><b>'+esc(periodLabel)+'</b><button type="button" data-ads-step="1" aria-label="Période suivante">›</button></div>'+
          '</div>'+
        '</div>'+
        '<p class="ov-total"><strong>'+totalText+'</strong> · '+esc(periodLabel)+' <span class="ws-growth '+(growth>=0?'up':'down')+'">'+(growth>=0?'+':'')+growth+' %</span></p>'+
        '<div class="ov-chart" role="region" aria-label="Graphique Publicité"><div class="ov-grid" aria-hidden="true">'+grid+'</div><div class="ov-bars">'+bars+'</div></div>'+
      '</section>'+
      detailHtml+
      '<section class="panel" style="margin-top:16px"><div class="panel-head"><div><h2>Campagnes sur la période</h2><p>Performances par campagne Google Ads &amp; Meta Ads.</p></div></div>'+campRows+'</section>';

    content.querySelectorAll('[data-ads-tab]').forEach(function(b){b.onclick=function(){adsTab=b.dataset.adsTab;adsView()}});
    content.querySelectorAll('[data-ads-period]').forEach(function(b){b.onclick=function(){adsPeriod=b.dataset.adsPeriod;adsSelected=-1;adsView()}});
    content.querySelector('[data-ads-plat]').onchange=function(){adsPlatform=this.value;adsSelected=-1;adsView()};
    content.querySelectorAll('[data-ads-step]').forEach(function(b){b.onclick=function(){
      var dir=Number(b.dataset.adsStep);adsSelected=-1;
      if(adsPeriod==='week')adsCursor=new Date(adsCursor.getFullYear(),adsCursor.getMonth(),adsCursor.getDate()+dir*7);
      else if(adsPeriod==='month')adsCursor=new Date(adsCursor.getFullYear(),adsCursor.getMonth()+dir,1);
      else adsCursor=new Date(adsCursor.getFullYear()+dir,adsCursor.getMonth(),1);
      adsView();
    }});
    content.querySelectorAll('[data-ads-bar]').forEach(function(b){b.onclick=function(){var idx=Number(b.dataset.adsBar);adsSelected=(adsSelected===idx?-1:idx);adsView()}});
    var clearBtn=content.querySelector('[data-ads-clear]');if(clearBtn)clearBtn.onclick=function(){adsSelected=-1;adsView()};
    content.querySelector('[data-ads-export]').onclick=function(){
      var rows=['periode,budget_eur,clics,impressions,leads,cpl_eur'].concat(buckets.map(function(b){var s=b.stats;return'"'+b.full+'",'+s.spend+','+s.clicks+','+s.impressions+','+s.leads+','+s.cpl}));
      var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([rows.join('\n')],{type:'text/csv'}));a.download='publicite-ads-'+adsPeriod+'.csv';a.click();URL.revokeObjectURL(a.href);
    };
  }
  function teamView(){
    var staff=state.staff||[];
    var rows=staff.length?'<div class="table-wrap"><table class="data-table"><thead><tr><th>Employé</th><th>Rôle</th><th>Statut</th><th>Actions</th></tr></thead><tbody>'+staff.map(function(m){
      return'<tr><td><strong>'+esc(m.full_name)+'</strong><br><small class="ws-muted">'+esc(m.email)+'</small></td>'+
        '<td><select class="ws-range" data-staff-role="'+esc(m.id)+'" aria-label="Rôle"><option value="cashier"'+(m.role==='cashier'?' selected':'')+'>Caissier (Visites &amp; Récompenses)</option><option value="manager"'+(m.role==='manager'?' selected':'')+'>Manager (Fidélité complète)</option></select></td>'+
        '<td><span class="badge '+(m.status==='active'?'active':'suspended')+'">'+(m.status==='active'?'Actif':'Suspendu')+'</span></td>'+
        '<td style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="small-btn" data-staff-toggle="'+esc(m.id)+'" data-next="'+(m.status==='active'?'suspended':'active')+'">'+(m.status==='active'?'Suspendre':'Réactiver')+'</button><button type="button" class="small-btn danger" data-staff-del="'+esc(m.id)+'">Retirer</button></td></tr>';
    }).join('')+'</tbody></table></div>':'<div class="empty-state">Aucun employé invité pour le moment.</div>';

    content.innerHTML=head('','Gestion d’équipe (Staff)','Invitez vos employés avec un accès limité : un caissier peut uniquement valider les scans et récompenses, sans voir Analytics, Ads, Credits ou Paramètres.')+
      '<section class="stats-grid">'+
        stat('Membres actifs',staff.filter(function(x){return x.status==='active'}).length,'Accès ouverts')+
        '<article class="stat-card"><small>Rôle Caissier</small><strong>Visites &amp; Récompenses</strong><span>Zéro accès Analytics, Ads, Credits</span></article>'+
        '<article class="stat-card"><small>Rôle Manager</small><strong>Fidélité complète</strong><span>Sans Paramètres ni Facturation</span></article>'+
      '</section>'+
      '<div class="ws-two" style="margin-top:16px">'+
        '<section class="panel"><div class="panel-head"><div><h2>Inviter un employé</h2><p>Un accès sécurisé est créé immédiatement pour votre employé.</p></div></div>'+
          '<form data-staff-form><div class="form-grid">'+
            '<label class="lp-field wide"><span>Nom complet *</span><input name="full_name" required minlength="2" maxlength="120" placeholder="Ex. Nadia Benali"></label>'+
            '<label class="lp-field wide"><span>Adresse e-mail *</span><input type="email" name="email" required placeholder="nadia@commerce.fr"></label>'+
            '<label class="lp-field"><span>Rôle *</span><select name="role"><option value="cashier">Caissier (Visites &amp; Récompenses uniquement)</option><option value="manager">Manager (Fidélité complète)</option></select></label>'+
            '<label class="lp-field"><span>Mot de passe temporaire (optionnel)</span><input name="password" minlength="8" placeholder="Généré automatiquement si vide"></label>'+
          '</div><div class="form-actions"><button class="lp-primary" type="submit">Créer l’accès employé</button></div><p class="lp-message" data-staff-msg role="status"></p></form>'+
          '<div data-staff-creds></div>'+
        '</section>'+
        '<section class="panel"><div class="panel-head"><div><h2>Votre équipe ('+staff.length+')</h2><p>Modifiez un rôle ou suspendez un accès en un clic.</p></div></div>'+rows+'</section>'+
      '</div>';

    var form=content.querySelector('[data-staff-form]'),msg=content.querySelector('[data-staff-msg]'),creds=content.querySelector('[data-staff-creds]');
    form.onsubmit=async function(ev){
      ev.preventDefault();
      var fd=new FormData(form),btn=form.querySelector('[type=submit]');
      btn.disabled=true;btn.textContent='Création…';msg.textContent='';creds.innerHTML='';
      var r=await db.functions.invoke('client-team',{body:{action:'invite',full_name:String(fd.get('full_name')||'').trim(),email:String(fd.get('email')||'').trim(),role:String(fd.get('role')||'cashier'),password:String(fd.get('password')||'').trim()}});
      btn.disabled=false;btn.textContent='Créer l’accès employé';
      if(r.error||(r.data&&r.data.error)){
        msg.style.color='#c53939';msg.textContent='Erreur : '+((r.data&&r.data.error)||(r.error&&r.error.message)||'Invitation impossible');
        return;
      }
      var d=r.data||{};
      msg.style.color='#15803D';msg.textContent='Accès employé créé ✓';
      if(d.temporary_password){
        creds.innerHTML='<div class="ws-reply-box" style="margin-top:12px"><strong>Identifiants à transmettre à l’employé (changement requis à la 1re connexion) :</strong><p>Lien : <a href="'+esc(d.login_url)+'" target="_blank" rel="noopener">'+esc(d.login_url)+'</a><br>E-mail : <strong>'+esc(d.staff.email)+'</strong><br>Mot de passe temporaire : <code>'+esc(d.temporary_password)+'</code></p></div>';
      }
      form.reset();toast('Employé ajouté ✓');
      await load();
    };
    content.querySelectorAll('[data-staff-role]').forEach(function(sel){
      sel.onchange=async function(){
        var m=staff.find(function(x){return x.id===sel.dataset.staffRole});
        var r=await db.functions.invoke('client-team',{body:{action:'update',id:sel.dataset.staffRole,role:sel.value,status:(m&&m.status)||'active'}});
        if(r.error||(r.data&&r.data.error)){toast('Erreur mise à jour');return}
        toast('Rôle mis à jour ✓');await load();
      };
    });
    content.querySelectorAll('[data-staff-toggle]').forEach(function(b){
      b.onclick=async function(){
        var m=staff.find(function(x){return x.id===b.dataset.staffToggle});
        var r=await db.functions.invoke('client-team',{body:{action:'update',id:b.dataset.staffToggle,role:(m&&m.role)||'cashier',status:b.dataset.next}});
        if(r.error||(r.data&&r.data.error)){toast('Erreur mise à jour');return}
        toast(b.dataset.next==='active'?'Accès réactivé ✓':'Accès suspendu ✓');await load();
      };
    });
    content.querySelectorAll('[data-staff-del]').forEach(function(b){
      b.onclick=async function(){
        if(!confirm('Retirer définitivement cet employé de votre équipe ?'))return;
        var r=await db.functions.invoke('client-team',{body:{action:'remove',id:b.dataset.staffDel}});
        if(r.error||(r.data&&r.data.error)){toast('Erreur suppression');return}
        toast('Employé retiré ✓');await load();
      };
    });
  }
  function chatView(){
    var msgs=state.chatMessages||[];
    var unread=msgs.filter(function(x){return x.sender_role==='admin'&&!x.read_by_client});
    if(unread.length){
      db.rpc('mark_support_messages_read').then(function(){
        unread.forEach(function(x){x.read_by_client=true});
        document.querySelectorAll('[data-chat-count]').forEach(function(x){x.hidden=true});
      });
    }
    var quick=['Bonjour, j’ai une question sur mon site web.','Pouvons-nous faire un point sur nos résultats ce mois-ci ?','J’ai besoin d’aide technique sur mon espace Stamup.'];
    var listHtml=msgs.length?msgs.map(function(m){
      var me=m.sender_role==='client';
      return'<div class="ws-msg '+(me?'is-me':'is-them')+'"><div class="ws-msg-meta"><strong>'+esc(me?'Vous':(m.sender_name||'Équipe Stamup'))+'</strong><span>'+date(m.created_at)+'</span></div><div>'+esc(m.body).replace(/\n/g,'<br>')+'</div></div>';
    }).join(''):'<div class="empty-state">Démarrez votre conversation directe avec l’équipe Stamup. Tous vos échanges restent centralisés ici.</div>';

    content.innerHTML=head('','Messagerie Directe','Échangez directement avec votre équipe Stamup au même endroit, sans disperser vos messages sur WhatsApp ou par e-mail.')+
      '<section class="panel ws-chat-box">'+
        '<div class="ws-chat-list" data-chat-list>'+listHtml+'</div>'+
        '<div class="ws-chips" style="margin-bottom:10px">'+quick.map(function(q,i){return'<button type="button" class="small-btn" data-chat-quick="'+i+'">'+esc(q)+'</button>'}).join('')+'</div>'+
        '<form class="ws-chat-form" data-chat-form><textarea name="body" rows="2" required maxlength="4000" placeholder="Écrivez votre message à l’équipe Stamup… (Entrée pour envoyer)"></textarea><button class="lp-primary" type="submit">Envoyer</button></form>'+
        '<p class="lp-message" data-chat-msg role="status"></p>'+
      '</section>';

    var boxList=content.querySelector('[data-chat-list]');
    if(boxList)boxList.scrollTop=boxList.scrollHeight;
    var form=content.querySelector('[data-chat-form]'),ta=form.elements.body,msg=content.querySelector('[data-chat-msg]');
    content.querySelectorAll('[data-chat-quick]').forEach(function(b){b.onclick=function(){ta.value=quick[Number(b.dataset.chatQuick)];ta.focus()}});
    ta.addEventListener('keydown',function(ev){if(ev.key==='Enter'&&!ev.shiftKey){ev.preventDefault();form.requestSubmit()}});
    form.onsubmit=async function(ev){
      ev.preventDefault();
      var text=ta.value.trim();if(!text)return;
      var btn=form.querySelector('[type=submit]');btn.disabled=true;btn.textContent='…';msg.textContent='';
      var r=await db.rpc('send_support_message',{p_body:text});
      btn.disabled=false;btn.textContent='Envoyer';
      if(r.error){msg.style.color='#c53939';msg.textContent='Erreur : '+r.error.message;return}
      ta.value='';
      await load();
    };
  }
  function kwList(value){
    var list=Array.isArray(value)?value:[];
    if(!list.length)return'<p class="ws-muted">Aucun mot-clé suivi pour le moment.</p>';
    return'<ul class="ws-list">'+list.map(function(x){
      var cur=x.current_rank!=null?x.current_rank:x.position,prev=x.previous_rank,cn=Number(cur),pn=Number(prev),delta='';
      if(!isNaN(cn)&&!isNaN(pn)&&prev!==''&&cur!==''){var diff=pn-cn;if(diff>0)delta='<em class="ws-rank-up">↑ +'+diff+'</em>';else if(diff<0)delta='<em class="ws-rank-down">↓ '+diff+'</em>'}
      return'<li><span>'+esc(x.keyword||x.name||'Mot-clé')+'</span><b>#'+esc(cur||'—')+(prev&&prev!=='—'?' <small class="ws-muted">(av. #'+esc(prev)+')</small>':'')+delta+'</b></li>';
    }).join('')+'</ul>';
  }
  function seoGeo(){var x=state.seo[0];content.innerHTML=head('','SEO / GEO','Votre visibilité locale, Google Business Profile et optimisation IA / GEO.')+(x?'<section class="stats-grid">'+stat('Impressions',x.impressions,'Dernier rapport')+stat('Clics',x.clicks,'Depuis la recherche')+stat('SEO local',x.local_seo_status||'—','État actuel')+stat('Google Business',x.google_business_status||'—','Fiche établissement')+'</section><section class="ws-two"><article class="panel"><div class="panel-head"><div><h2>Visibilité</h2><p>'+esc(x.report_month)+'</p></div></div><p>'+esc(x.visibility_summary||'Rapport en préparation.')+'</p><h3>Mots-clés cibles (rang actuel vs précédent)</h3>'+kwList(x.keywords)+'</article><article class="panel"><div class="panel-head"><div><h2>Tâches IA / GEO &amp; recommandations</h2></div></div>'+taskList(x.tasks)+(x.recommendations?'<h3>Actions recommandées</h3><p>'+esc(x.recommendations)+'</p>':'')+'<h3>Rapport mensuel</h3><p>'+esc(x.monthly_report||'Le prochain rapport mensuel apparaîtra ici.')+'</p></article></section>':'<div class="panel empty-state">Votre premier rapport SEO / GEO est en préparation.</div>')}
  function taskList(value){var list=Array.isArray(value)?value:[];return list.length?'<ul class="ws-tasks">'+list.map(function(x){return'<li><span class="badge '+esc(x.status||'todo')+'">'+esc(({todo:'À faire',in_progress:'En cours',completed:'Terminée'}[x.status]||x.status||'À faire'))+'</span><p>'+esc(x.title||x.name||'Action')+'</p></li>'}).join('')+'</ul>':'<p class="ws-muted">Aucune action en attente.</p>'}
  function socialMedia(){
    var x=state.social[0],upcoming=state.calendar.filter(function(i){return ['approved','scheduled'].indexOf(i.status)>-1});
    var recentHtml=x&&Array.isArray(x.recent_content)&&x.recent_content.length?'<ul class="ws-list">'+x.recent_content.map(function(c){return'<li><span><strong>'+esc(c.title||c.name||'Publication')+'</strong><br><small class="ws-muted">'+esc(c.platform||'')+'</small></span><b>'+esc(c.metric||c.engagement||'—')+'</b></li>'}).join('')+'</ul>':'<p class="ws-muted">Aucun contenu récent enregistré.</p>';
    content.innerHTML=head('','Social Media','Suivez la performance de vos réseaux sociaux et vos prochaines publications.')+(x?'<section class="stats-grid">'+stat('Abonnés',x.followers,'Tous réseaux')+stat('Portée',x.reach,'Comptes touchés')+stat('Impressions',x.impressions,'Affichages')+stat('Engagement',x.engagement+' %','Interactions')+stat('Posts publiés',x.posts_published,'Ce mois')+stat('À venir',upcoming.length,'Contenus programmés')+'</section><section class="ws-two"><article class="panel"><div class="panel-head"><div><h2>Canaux connectés</h2></div></div><div class="ws-chips">'+(x.connected_channels||[]).map(function(c){return'<span>'+esc(c)+'</span>'}).join('')+'</div><h3>Contenus récents</h3>'+recentHtml+'</article><article class="panel"><div class="panel-head"><div><h2>Résumé mensuel</h2><p>'+esc(x.report_month)+'</p></div></div><p>'+esc(x.summary||'Rapport en préparation.')+'</p>'+(upcoming.length?'<h3>Prochaines publications</h3><ul class="ws-list">'+upcoming.slice(0,5).map(function(u){return'<li><span>'+esc(u.title)+'</span><small class="ws-muted">'+date(u.scheduled_at)+'</small></li>'}).join('')+'</ul>':'')+'</article></section>':'<div class="panel empty-state">Votre premier rapport Social Media est en préparation.</div>');
  }
  var calendarMode='month',calendarDate=new Date();
  function contentCalendar(){var platform=sessionStorage.getItem('sb-cal-platform')||'',status=sessionStorage.getItem('sb-cal-status')||'',items=state.calendar.filter(function(x){return(!platform||x.platform===platform)&&(!status||x.status===status)}),month=calendarDate.getMonth(),year=calendarDate.getFullYear(),monthItems=items.filter(function(x){var d=new Date(x.scheduled_at||x.approval_deadline||x.created_at);return d.getMonth()===month&&d.getFullYear()===year});
    var controls='<div class="ws-cal-controls"><button class="small-btn" data-prev aria-label="Mois précédent">‹</button><button class="small-btn" data-today>Aujourd’hui</button><button class="small-btn" data-next aria-label="Mois suivant">›</button><strong>'+new Intl.DateTimeFormat('fr-FR',{month:'long',year:'numeric'}).format(calendarDate)+'</strong><select data-platform><option value="">Toutes les plateformes</option>'+['instagram','facebook','linkedin','tiktok','google_business','other'].map(function(x){return'<option value="'+x+'"'+(platform===x?' selected':'')+'>'+platformName(x)+'</option>'}).join('')+'</select><select data-status><option value="">Tous les statuts</option>'+['ready_for_review','changes_requested','approved','rejected','scheduled','published'].map(function(x){return'<option value="'+x+'"'+(status===x?' selected':'')+'>'+statusName(x)+'</option>'}).join('')+'</select><button class="small-btn" data-mode="month" aria-pressed="'+(calendarMode==='month')+'">Calendrier</button><button class="small-btn" data-mode="list" aria-pressed="'+(calendarMode==='list')+'">Liste</button></div>';
    content.innerHTML=head('','Content Calendar','Consultez, validez ou commentez vos prochains contenus.')+controls+(calendarMode==='month'?calendarGrid(monthItems,year,month):calendarList(items))+'<div data-calendar-detail></div>';bindCalendarControls();content.querySelectorAll('[data-content-id]').forEach(function(b){b.onclick=function(){showContent(this.dataset.contentId)}});
    var deep=new URLSearchParams((location.hash.split('?')[1]||'')).get('item');if(deep)showContent(deep);
  }
  function platformName(x){return({instagram:'Instagram',facebook:'Facebook',linkedin:'LinkedIn',tiktok:'TikTok',google_business:'Google Business Profile',other:'Autre'}[x]||x)}function statusName(x){return({draft:'Brouillon',ready_for_review:'Prêt pour validation',changes_requested:'Modifications demandées',approved:'Approuvé',rejected:'Refusé',scheduled:'Programmé',published:'Publié'}[x]||x)}
  function calendarList(items){return'<section class="panel ws-calendar-list">'+(items.length?items.map(function(x){return'<button type="button" data-content-id="'+esc(x.id)+'"><time>'+date(x.scheduled_at||x.approval_deadline)+'</time><span><b>'+esc(x.title)+'</b><small>'+platformName(x.platform)+' · '+esc(x.content_type)+' · v'+(x.version_number||1)+'</small></span><em class="badge '+esc(x.status)+'">'+statusName(x.status)+'</em></button>'}).join(''):'<div class="empty-state">Aucun contenu pour ces filtres.</div>')+'</section>'}
  function calendarGrid(items,year,month){var first=new Date(year,month,1),offset=(first.getDay()+6)%7,days=new Date(year,month+1,0).getDate(),cells='';for(var i=0;i<offset;i++)cells+='<div class="is-empty"></div>';for(var day=1;day<=days;day++){var list=items.filter(function(x){return new Date(x.scheduled_at||x.approval_deadline||x.created_at).getDate()===day});cells+='<div><b>'+day+'</b>'+list.map(function(x){return'<button type="button" data-content-id="'+esc(x.id)+'" class="is-'+esc(x.status)+'">'+esc(x.title)+'</button>'}).join('')+'</div>'}return'<section class="panel ws-calendar"><header>'+['Lun','Mar','Mer','Jeu','Ven','Sam','Dim'].map(function(x){return'<span>'+x+'</span>'}).join('')+'</header><div>'+cells+'</div></section>'}
  function bindCalendarControls(){content.querySelector('[data-prev]').onclick=function(){calendarDate=new Date(calendarDate.getFullYear(),calendarDate.getMonth()-1,1);contentCalendar()};content.querySelector('[data-next]').onclick=function(){calendarDate=new Date(calendarDate.getFullYear(),calendarDate.getMonth()+1,1);contentCalendar()};content.querySelector('[data-today]').onclick=function(){calendarDate=new Date();contentCalendar()};content.querySelector('[data-platform]').onchange=function(){sessionStorage.setItem('sb-cal-platform',this.value);contentCalendar()};content.querySelector('[data-status]').onchange=function(){sessionStorage.setItem('sb-cal-status',this.value);contentCalendar()};content.querySelectorAll('[data-mode]').forEach(function(b){b.onclick=function(){calendarMode=this.dataset.mode;contentCalendar()}})}
  async function showContent(id){
    var x=state.calendar.find(function(i){return i.id===id}),slot=content.querySelector('[data-calendar-detail]');if(!x||!slot)return;
    // Mark unread notifications for this content item as read.
    var unread=(state.notifications||[]).filter(function(n){return n.content_id===id&&!n.read_at});
    if(unread.length){db.from('client_notifications').update({read_at:new Date().toISOString()}).in('id',unread.map(function(n){return n.id})).then(function(){unread.forEach(function(n){n.read_at=new Date().toISOString()})})}
    var meta='<div class="ws-meta-row"><span>v'+(x.version_number||1)+'</span><span>'+statusName(x.status)+'</span>'+(x.scheduled_at?'<span>Prévu : '+date(x.scheduled_at)+'</span>':'')+(x.approval_deadline?'<span>Échéance : '+date(x.approval_deadline)+'</span>':'')+'</div>';
    var notesHtml=x.client_notes?'<p class="ws-muted" style="margin:10px 0"><strong>Note :</strong> '+esc(x.client_notes)+'</p>':'';
    var feedback=Array.isArray(x.content_calendar_feedback)?x.content_calendar_feedback:[];
    var histHtml=feedback.length?'<h3 style="margin-top:18px;font-size:14px">Historique des validations</h3><ul class="ws-list">'+feedback.map(function(f){return'<li><span><strong class="badge '+esc(f.decision)+'">'+statusName(f.decision)+'</strong> (v'+f.version_number+') '+esc(f.comment||'')+'</span><small>'+date(f.created_at)+'</small></li>'}).join('')+'</ul>':'';
    var actions=x.status==='ready_for_review'?'<form data-decision><textarea name="comment" rows="3" placeholder="Commentaire (obligatoire pour demander une modification ou refuser)"></textarea><div><button class="lp-primary" name="decision" value="approved">Approuver</button><button class="lp-secondary" name="decision" value="changes_requested">Demander des modifications</button><button class="small-btn danger" name="decision" value="rejected">Refuser</button></div><p class="lp-message" role="alert"></p></form>':'';
    slot.innerHTML='<div class="ws-modal-backdrop" data-close></div><article class="ws-modal" role="dialog" aria-modal="true"><button class="ws-close" data-close aria-label="Fermer">×</button><small>'+platformName(x.platform)+' · '+esc(x.content_type)+'</small><h2>'+esc(x.title)+'</h2>'+meta+'<p class="ws-caption">'+esc(x.caption).replace(/\n/g,'<br>')+'</p>'+notesHtml+'<div class="ws-media-grid" data-media-preview></div>'+actions+histHtml+'</article>';
    slot.querySelectorAll('[data-close]').forEach(function(b){b.onclick=function(){slot.innerHTML='';if(location.hash.indexOf('?item=')>0)history.replaceState(null,'','#content-calendar')}});
    var mediaBox=slot.querySelector('[data-media-preview]'),files=Array.isArray(x.content_calendar_media)?x.content_calendar_media:[];
    if(files.length){
      Promise.all(files.map(function(m){return db.storage.from('loyalty-content-media').createSignedUrl(m.storage_path,3600).then(function(r){return{m:m,url:r.data&&r.data.signedUrl}})})).then(function(list){
        if(!mediaBox.isConnected)return;
        mediaBox.innerHTML=list.map(function(item){
          if(!item.url)return'<div class="ws-media-chip"><span>'+esc(item.m.file_name)+'</span></div>';
          return item.m.mime_type.indexOf('video/')===0?'<video controls preload="metadata" src="'+esc(item.url)+'"></video>':'<a href="'+esc(item.url)+'" target="_blank" rel="noopener"><img src="'+esc(item.url)+'" alt="'+esc(item.m.file_name)+'" loading="lazy"></a>';
        }).join('');
      });
    }
    var f=slot.querySelector('[data-decision]');
    if(f)f.onsubmit=async function(ev){
      ev.preventDefault();var decision=ev.submitter.value,comment=f.elements.comment.value.trim(),m=f.querySelector('.lp-message');m.textContent='';
      if(decision!=='approved'&&!comment){m.textContent='Ajoutez un commentaire pour expliquer votre demande.';return}
      var confirmText=decision==='approved'?'Confirmer l’approbation de ce contenu ?':decision==='changes_requested'?'Envoyer cette demande de modifications ?':'Confirmer le refus de ce contenu ?';
      if(!confirm(confirmText))return;
      f.querySelectorAll('button').forEach(function(b){b.disabled=true});
      var r=await db.rpc('respond_to_content_calendar',{p_content_id:id,p_decision:decision,p_comment:comment||null});
      if(r.error){m.textContent='Erreur : '+r.error.message;f.querySelectorAll('button').forEach(function(b){b.disabled=false});return}
      db.functions.invoke('workspace-notifications',{body:{action:'decision_made',content_id:id,comment:comment}}).catch(function(){});
      slot.innerHTML='';await load();toast('Votre décision a été envoyée ✓');
    };
  }
  var BIZ_PRESETS=[
    ['Café / Coffee shop','cafe coffee shop salon de the espresso','coffee',8,'free_product',0,'1 café offert'],
    ['Restaurant / Brasserie','restaurant brasserie bistro diner','utensils',10,'fixed_discount',10,'10 € offerts'],
    ['Boulangerie / Bakery','boulangerie bakery pain baguette','bread',10,'free_product',0,'1 baguette ou viennoiserie offerte'],
    ['Pâtisserie / Pastry shop','patisserie pastry cake gateau dessert','cake',8,'free_product',0,'1 pâtisserie offerte'],
    ['Pizzeria','pizzeria pizza italien italian','pizza',10,'free_product',0,'1 pizza offerte'],
    ['Burger / Fast-food','burger fast food street food','burger',8,'free_product',0,'1 menu ou burger offert'],
    ['Snack / Sandwich / Tacos / Kebab','snack sandwich tacos kebab traiteur','sandwich',10,'free_product',0,'1 formule offerte'],
    ['Boucherie / Butcher shop','boucherie butcher viande meat halal charcuterie','meat',10,'fixed_discount',5,'5 € offerts'],
    ['Traiteur / Catering','traiteur catering chef plats cuisines','chef',10,'fixed_discount',10,'10 € offerts'],
    ['Glacier / Ice cream shop','glacier ice cream glace sorbet','icecream',8,'free_product',0,'1 glace offerte'],
    ['Salon de thé / Tea room','salon de the tea room bubble tea','tea',8,'free_product',0,'1 boisson offerte'],
    ['Bar / Lounge / Pub','bar lounge pub cocktail biere','cocktail',8,'free_product',0,'1 boisson offerte'],
    ['Caviste / Wine shop','caviste wine shop vin spiritueux','wine',10,'percentage_discount',15,'−15 % sur votre achat'],
    ['Coiffeur / Hair salon','coiffeur coiffure hair salon','scissors',6,'percentage_discount',20,'−20 % sur votre coupe'],
    ['Barbier / Barber shop','barbier barber shop rasage','razor',6,'percentage_discount',20,'−20 % sur votre prestation'],
    ['Institut de beauté / Beauty salon','institut beaute beauty salon esthetique','sparkles',6,'percentage_discount',15,'−15 % sur un soin'],
    ['Onglerie / Nail salon','onglerie nail salon manucure','nail',6,'percentage_discount',20,'−20 % sur votre pose'],
    ['Spa / Massage / Bien-être','spa massage bien etre wellness hammam','lotus',6,'percentage_discount',15,'−15 % sur votre soin'],
    ['Fleuriste / Florist','fleuriste florist fleurs bouquet','flower',8,'fixed_discount',5,'5 € offerts'],
    ['Boutique mode / Clothing store','boutique mode vetements clothing fashion','shirt',8,'percentage_discount',15,'−15 % sur votre achat'],
    ['Épicerie / Grocery store','epicerie grocery store superette bio','basket',10,'fixed_discount',5,'5 € offerts'],
    ['Primeur / Greengrocer','primeur greengrocer fruits legumes','apple',10,'fixed_discount',5,'5 € offerts'],
    ['Fromagerie / Cheese shop','fromagerie cheese shop cremerie','cheese',10,'fixed_discount',5,'5 € offerts'],
    ['Poissonnerie / Fishmonger','poissonnerie fishmonger poisson sushi','fish',10,'fixed_discount',5,'5 € offerts'],
    ['Pharmacie / Parapharmacie','pharmacie parapharmacie pharmacy sante','pill',10,'fixed_discount',5,'5 € offerts'],
    ['Opticien / Optician','opticien optician lunettes','glasses',5,'percentage_discount',15,'−15 % sur votre achat'],
    ['Salle de sport / Gym & Fitness','salle de sport gym fitness coach yoga','dumbbell',10,'custom',0,'1 séance offerte'],
    ['Pressing / Laverie / Dry cleaning','pressing laverie dry cleaning blanchisserie','washer',10,'free_product',0,'1 prestation offerte'],
    ['Garage / Lavage auto / Car wash','garage lavage auto car wash mecanique','car',6,'free_product',0,'1 lavage offert'],
    ['Animalerie / Toilettage / Pet grooming','animalerie toilettage pet grooming chien chat','paw',8,'percentage_discount',15,'−15 % sur votre visite'],
    ['Librairie / Bookstore','librairie bookstore papeterie livre','book',10,'fixed_discount',5,'5 € offerts'],
    ['Bijouterie / Jewelry','bijouterie jewelry montre','gem',6,'percentage_discount',15,'−15 % sur votre achat'],
    ['Photographe / Photo studio','photographe photo studio','camera',5,'percentage_discount',15,'−15 % sur une séance'],
    ['Réparation téléphone / Phone repair','reparation telephone phone repair informatique','phone',5,'percentage_discount',15,'−15 % sur une réparation']
  ];
  function matchBizPreset(text){
    var q=norm(text||'').trim();
    if(!q)return null;
    return BIZ_PRESETS.find(function(p){return norm(p[0]).indexOf(q)>=0||q.indexOf(norm(p[0].split('/')[0].trim()))>=0||norm(p[1]).split(' ').some(function(w){return w.length>2&&q.indexOf(w)>=0})})||null;
  }
  function checkFirstLoginPassword(){
    if(adminView||document.getElementById('ws-pw-modal'))return;
    var u=state.session&&state.session.user;if(!u||!u.user_metadata||!u.user_metadata.must_change_password)return;
    var needsBiz=!u.user_metadata.business_type&&!state.program;
    var wrap=document.createElement('div');wrap.id='ws-pw-modal';
    var bizBlock=needsBiz?'<div class="lp-field" style="margin-bottom:14px"><span>Votre activité (recherchez ou écrivez librement) *</span><input name="business_type" required maxlength="100" autocomplete="off" placeholder="Ex. Café, Boulangerie, Coiffeur, Bakery, Barber…"><div class="ws-biz-chips" data-biz-chips></div><small class="ws-muted" data-biz-preview style="margin-top:4px;display:block">Votre carte fidélité sera pré-configurée automatiquement selon votre activité.</small></div>':'';
    wrap.innerHTML='<div class="ws-modal-backdrop"></div><article class="ws-modal" role="dialog" aria-modal="true" style="max-width:500px"><h2>Bienvenue sur Stamup</h2><p class="ws-muted">'+(needsBiz?'Sélectionnez votre activité puis créez votre mot de passe une seule fois : votre session restera enregistrée automatiquement.':'Définissez votre mot de passe une seule fois : votre session restera enregistrée automatiquement sur cet appareil.')+'</p><form data-pw-form>'+bizBlock+'<label class="lp-field"><span>Mot de passe (8 caractères minimum)</span><input type="password" name="pw1" required minlength="8" autocomplete="new-password"></label><label class="lp-field"><span>Confirmer le mot de passe</span><input type="password" name="pw2" required minlength="8" autocomplete="new-password"></label><button class="lp-primary" type="submit">Enregistrer et continuer</button><p class="lp-message" role="alert"></p></form></article>';
    document.body.appendChild(wrap);
    var f=wrap.querySelector('[data-pw-form]'),m=f.querySelector('.lp-message');
    if(needsBiz){
      var bizIn=f.elements.business_type,chipsBox=wrap.querySelector('[data-biz-chips]'),prevBox=wrap.querySelector('[data-biz-preview]');
      function renderBizChips(){
        var q=norm(bizIn.value).trim();
        var list=BIZ_PRESETS.filter(function(p){return!q||norm(p[0]).indexOf(q)>=0||norm(p[1]).indexOf(q)>=0}).slice(0,12);
        chipsBox.innerHTML=list.length?list.map(function(p){
          var active=norm(bizIn.value).trim()===norm(p[0]);
          return'<button type="button" class="ws-biz-chip'+(active?' is-active':'')+'" data-pick-biz="'+esc(p[0])+'">'+esc(p[0])+'</button>';
        }).join(''):'<small class="ws-muted">Activité personnalisée : « '+esc(bizIn.value.trim())+' » sera enregistrée.</small>';
        chipsBox.querySelectorAll('[data-pick-biz]').forEach(function(b){
          b.onclick=function(){bizIn.value=b.dataset.pickBiz;renderBizChips()};
        });
        var matched=matchBizPreset(bizIn.value);
        prevBox.textContent=matched?'Carte pré-configurée : '+matched[3]+' visites · '+matched[6]:(bizIn.value.trim()?'Carte pré-configurée : 10 visites · 5 € offerts (modifiable à tout moment)':'Votre carte fidélité sera pré-configurée automatiquement selon votre activité.');
      }
      bizIn.addEventListener('input',renderBizChips);
      renderBizChips();
    }
    f.onsubmit=async function(ev){
      ev.preventDefault();m.textContent='';var pw1=f.elements.pw1.value,pw2=f.elements.pw2.value;
      var bizType=needsBiz?String(f.elements.business_type.value||'').trim():(u.user_metadata.business_type||'');
      if(needsBiz&&bizType.length<2){m.textContent='Indiquez votre activité.';f.elements.business_type.focus();return}
      if(pw1.length<8){m.textContent='Utilisez au moins 8 caractères.';return}
      if(pw1!==pw2){m.textContent='Les deux mots de passe ne correspondent pas.';return}
      var btn=f.querySelector('[type=submit]');btn.disabled=true;btn.textContent='Configuration…';
      var r=await db.auth.updateUser({password:pw1,data:{must_change_password:false,business_type:bizType||undefined}});
      if(r.error){m.textContent='Erreur : '+r.error.message;btn.disabled=false;btn.textContent='Enregistrer et continuer';return}
      if(needsBiz&&!state.program){
        var preset=matchBizPreset(bizType);
        var shopTitle=(state.profile&&state.profile.business_name)?'Carte '+state.profile.business_name:'Ma carte fidélité';
        await db.rpc('merchant_save_loyalty_card',{
          p_name:shopTitle.slice(0,80),
          p_points_required:preset?preset[3]:10,
          p_reward_type:preset?preset[4]:'fixed_discount',
          p_reward_value:preset?preset[5]:5,
          p_reward_description:preset?preset[6]:'5 € offerts',
          p_terms:'',
          p_primary_color:'#F1CA4B',
          p_logo_url:null,
          p_design:{template:'stamup',stamp_icon:preset?preset[2]:'star'},
          p_extra_rewards:[],
          p_referral_enabled:false
        }).catch(function(){});
      }
      wrap.remove();toast(needsBiz?'Espace et carte fidélité prêts ✓':'Mot de passe enregistré ✓');
      await load();
    };
  }
  function route(){var raw=(location.hash||'#overview').slice(1).split('?')[0];return labels[raw]&&featureEnabled(raw)?raw:defaultRoute()}
  var chartTab='signups',chartYear=new Date().getFullYear();
  // Monthly counts for the chart: sign-ups, approved stamps or used rewards.
  function monthly(kind,year){
    var rows=kind==='signups'?state.members.map(function(x){return x.enrolled_at}):kind==='stamps'?state.visits.filter(function(x){return x.status==='approved'}).map(function(x){return x.approved_at||x.requested_at}):state.rewards.filter(function(x){return x.status==='redeemed'}).map(function(x){return x.redeemed_at||x.unlocked_at});
    var out=Array(12).fill(0);rows.forEach(function(t){var d=new Date(t);if(t&&d.getFullYear()===year)out[d.getMonth()]++});return out;
  }
  function chartHtml(){
    var tabs=[['signups','Inscriptions','inscription'],['stamps','Tampons','tampon'],['redemptions','Récompenses','récompense utilisée']],t=tabs.find(function(x){return x[0]===chartTab}),data=monthly(chartTab,chartYear),total=data.reduce(function(a,b){return a+b},0),max=Math.max.apply(null,data),step=max<=4?1:max<=10?2:max<=20?5:max<=50?10:Math.ceil(max/50)*10,top=Math.max(step*4,Math.ceil(max/step)*step),now=new Date();
    var months=['Janv.','Févr.','Mars','Avr.','Mai','Juin','Juil.','Août','Sept.','Oct.','Nov.','Déc.'],full=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
    var grid=[4,3,2,1,0].map(function(i){return'<span><em>'+fmt(top/4*i)+'</em></span>'}).join('');
    var bars=data.map(function(n,i){var label=fmt(n)+' '+(t[0]==='redemptions'?(n>1?'récompenses utilisées':'récompense utilisée'):t[2]+(n>1?'s':''));var future=chartYear===now.getFullYear()&&i>now.getMonth();return'<button type="button" class="ov-bar'+(n?'':' is-zero')+(future?' is-future':'')+(chartYear===now.getFullYear()&&i===now.getMonth()?' is-now':'')+'" aria-label="'+full[i]+' '+chartYear+' : '+label+'"><i style="height:'+(n?Math.max(2,n/top*100):0)+'%"></i><span class="ov-tip"><small>'+full[i].charAt(0).toUpperCase()+full[i].slice(1)+' '+chartYear+'</small><b>'+label+'</b></span><em>'+months[i]+'</em></button>'}).join('');
    return'<div class="panel-head ov-chart-head"><div class="ov-tabs" role="tablist" aria-label="Activité par mois">'+tabs.map(function(x){return'<button type="button" role="tab" aria-selected="'+(x[0]===chartTab)+'" data-chart-tab="'+x[0]+'">'+x[1]+'</button>'}).join('')+'</div><div class="ov-year"><button type="button" data-year="-1" aria-label="Année précédente">‹</button><b>'+chartYear+'</b><button type="button" data-year="1" aria-label="Année suivante"'+(chartYear>=now.getFullYear()?' disabled':'')+'>›</button></div></div>'+
      '<p class="ov-total"><strong>'+fmt(total)+'</strong> '+(t[0]==='signups'?'inscription'+(total>1?'s':''):t[0]==='stamps'?'tampon'+(total>1?'s':'')+' validé'+(total>1?'s':''):'récompense'+(total>1?'s':'')+' utilisée'+(total>1?'s':''))+' en '+chartYear+'</p>'+
      '<div class="ov-chart" role="img" aria-label="Graphique mensuel des '+t[1].toLowerCase()+' en '+chartYear+'"><div class="ov-grid" aria-hidden="true">'+grid+'</div><div class="ov-bars">'+bars+'</div></div>';
  }
  function bindChart(){
    var box=content.querySelector('[data-chart]');if(!box)return;box.innerHTML=chartHtml();
    box.querySelectorAll('[data-chart-tab]').forEach(function(b){b.onclick=function(){chartTab=b.dataset.chartTab;bindChart();var f=content.querySelector('[data-chart-tab="'+chartTab+'"]');if(f)f.focus()}});
    box.querySelectorAll('[data-year]').forEach(function(b){b.onclick=function(){chartYear+=Number(b.dataset.year);bindChart()}});
  }
  // Customers ranked by approved visits: top 10 %, middle 60 %, bottom 30 %.
  function segments(approved){
    var count={};approved.forEach(function(x){count[x.membership_id]=(count[x.membership_id]||0)+1});
    var ranked=state.members.map(function(m){return count[m.id]||0}).sort(function(a,b){return b-a}),n=ranked.length,top=n?Math.max(1,Math.round(n*.1)):0,bottom=n>2?Math.round(n*.3):0,mid=n-top-bottom;
    function avg(list){return list.length?(list.reduce(function(a,b){return a+b},0)/list.length):0}
    return[[top,avg(ranked.slice(0,top))],[mid,avg(ranked.slice(top,top+mid))],[bottom,avg(ranked.slice(top+mid))]];
  }
  function adminOverview(){
    var approved=state.visits.filter(function(x){return x.status==='approved'}),pending=state.visits.filter(function(x){return x.status==='pending'}).length,available=state.rewards.filter(function(x){return x.status==='available'}).length,redeemed=state.rewards.filter(function(x){return x.status==='redeemed'}).length,month=new Date().toISOString().slice(0,7),newMembers=state.members.filter(function(x){return String(x.enrolled_at||'').slice(0,7)===month}).length,p=state.program||{},live=p.status==='active',v=state.version||{};
    var perMember={};approved.forEach(function(x){perMember[x.membership_id]=(perMember[x.membership_id]||0)+1});var loyal=Object.keys(perMember).filter(function(k){return perMember[k]>=2}).length;
    // Setup checklist: what is still missing for a complete programme.
    var steps=[[!!state.version,'Choisir votre offre','#card'],[!!state.profile.logo_url,'Ajouter votre logo','#card'],[!!state.designRequest||live,'Demander la mise en ligne','#card'],[live,'Carte mise en ligne par Stamup',''],[hasPosition(),'Enregistrer la position du commerce','#settings',true]],done=steps.filter(function(x){return x[0]}).length,pct=Math.round(done/steps.length*100);
    var banners=(!hasPosition()?'<div class="sbx-banner critical">'+icon('alert')+'<div><strong>Action obligatoire : enregistrez la position de votre commerce</strong><p>Sans elle, votre QR code peut être scanné à distance pour cumuler des visites sans venir.</p></div><a class="lp-primary" href="#settings">Enregistrer</a></div>':'')+(!live?'<div class="sbx-banner info">'+icon('info')+'<div><strong>'+(p.status==='suspended'?'Votre carte est suspendue':state.designRequest?'Votre carte est en préparation':'Votre carte n’est pas encore en ligne')+'</strong><p>'+(state.designRequest&&p.status!=='suspended'?'Stamup met votre carte en ligne. Vous pouvez la modifier à tout moment.':'Créez votre carte : tampons, récompense, logo et couleurs.')+'</p></div><a class="lp-secondary" href="#card">Voir ma carte</a></div>':'')+(pending?'<div class="sbx-banner warning">'+icon('alert')+'<div><strong>'+fmt(pending)+' visite'+(pending>1?'s':'')+' en attente de validation</strong><p>Validez-les pour créditer les clients concernés.</p></div><a class="lp-secondary" href="#visits">Valider</a></div>':'');
    var seg=segments(approved),segInfo=[['trophy','Top 10 %','Vos meilleurs clients','#customers','top'],['users','Milieu 60 %','Clients réguliers','#customers','mid'],['repeat','Bas 30 %','À relancer avec une offre','#push','low']];
    content.innerHTML='<header class="admin-overview-head"><div><h1>Vue d’ensemble</h1><p>'+esc(state.profile.business_name||'Votre commerce')+' · mis à jour à '+new Intl.DateTimeFormat('fr-FR',{timeStyle:'short'}).format(new Date())+'</p></div><div class="view-head-actions"><button class="lp-secondary" type="button" data-refresh>'+icon('refresh')+'Actualiser</button><a class="lp-primary" href="#card">Modifier ma carte</a></div></header>'+banners+
      '<section class="stats-grid admin-kpi-grid" aria-label="Indicateurs clés">'+stat('Clients',state.members.length,fmt(newMembers)+' nouveau'+(newMembers>1?'x':'')+' ce mois','#customers')+stat('Tampons validés',approved.length,pending?fmt(pending)+' en attente':'Toutes périodes','#visits')+stat('Récompenses utilisées',redeemed,fmt(available)+' à remettre','#rewards')+'<a class="stat-card" href="#customers"><small>Taux de retour</small><strong>'+(state.members.length?Math.round(loyal/state.members.length*100)+' %':'—')+'</strong><span>Clients venus 2 fois ou plus</span></a></section>'+
      '<section class="panel ov-chart-panel" data-chart></section>'+
      '<section class="ov-segments-wrap"><div class="ov-section-title"><h2>Statistiques clients</h2><p>Vos clients classés selon leurs tampons validés.</p></div><div class="ov-segments">'+segInfo.map(function(x,i){return'<a class="panel ov-segment is-'+x[4]+'" href="'+x[3]+'"><span class="ov-seg-icon">'+icon(x[0])+'</span><div><small>'+x[1]+'</small><strong>'+fmt(seg[i][0])+' client'+(seg[i][0]>1?'s':'')+'</strong><span>'+x[2]+(seg[i][0]?' · '+new Intl.NumberFormat('fr-FR',{maximumFractionDigits:1}).format(seg[i][1])+' tampon'+(seg[i][1]>=2?'s':'')+' en moyenne':'')+'</span></div></a>'}).join('')+'</div></section>'+
      '<section class="overview-lower"><section class="panel"><div class="panel-head"><div><h2>Activité récente</h2><p>Les derniers passages de vos clients.</p></div><a href="#visits" class="small-btn">Tout voir</a></div>'+visitsTable(state.visits.slice(0,6),'#visits')+'</section>'+
      '<div class="overview-side"><section class="panel ov-card-summary"><div class="panel-head"><div><h2>Votre carte</h2></div>'+badge(p.status||'configuring')+'</div><div class="ov-mini-card">'+window.LoyaltyCard.html({business_name:state.profile.business_name,name:p.name||'Ma carte de fidélité',reward_description:v.reward_description||'Votre récompense',terms:'',points_required:v.points_required||10,primary_color:p.primary_color,logo:state.profile.logo_url,placeholder:true,design:p.card_design,extra_rewards:v.extra_rewards},Math.min(3,(v.points_required||10)-1),true)+'</div><a class="health-row" href="#card"><span>Tampons</span><b>'+(v.points_required?v.points_required+' visites':'—')+'</b></a><a class="health-row" href="#card"><span>Récompense</span><b>'+esc(v.reward_description||'—')+'</b></a><a class="lp-secondary ov-edit" href="#card">Modifier tampons, récompense ou logo</a></section>'+
      (done<steps.length?'<section class="panel"><div class="panel-head" style="margin-bottom:0"><div><h2>Configuration</h2><p>'+done+' étape'+(done>1?'s':'')+' sur '+steps.length+' terminée'+(done>1?'s':'')+'</p></div></div><div class="sbx-progress" role="progressbar" aria-valuenow="'+pct+'" aria-valuemin="0" aria-valuemax="100" aria-label="Configuration du programme"><i style="width:'+pct+'%"></i></div><ul class="sbx-steps">'+steps.map(function(x){return'<li class="'+(x[0]?'done':'')+'"><i>'+(x[0]?icon('check'):'')+'</i>'+(x[0]||!x[2]?'<span>'+x[1]+'</span>':'<a href="'+x[2]+'">'+x[1]+'</a>')+(x[3]&&!x[0]?'<em class="sbx-required">Obligatoire</em>':'')+'</li>'}).join('')+'</ul></section>':'')+'</div></section>';
    bindChart();
    content.querySelector('[data-refresh]').onclick=function(){var b=this;b.disabled=true;load().then(function(){toast('Données actualisées')}).catch(function(x){toast('Actualisation impossible : '+x.message);b.disabled=false})};
  }
  function dashboardExtras(routeName){
    content.querySelectorAll('.empty-state').forEach(function(empty){if(empty.querySelector('.empty-icon'))return;var art=document.createElement('span');art.className='empty-icon';art.innerHTML=icon('inbox');empty.prepend(art)});
    if(routeName!=='overview')return;var grid=content.querySelector('.admin-kpi-grid');if(!grid)return;var cards=[].slice.call(grid.children),key='sb-loyalty-card-order',saved=[];try{saved=JSON.parse(localStorage.getItem(key)||'[]')}catch(x){}if(saved.length)cards.sort(function(a,b){return saved.indexOf(a.querySelector('small').textContent)-saved.indexOf(b.querySelector('small').textContent)}).forEach(function(card){grid.appendChild(card)});var moving=null;grid.querySelectorAll('.stat-card').forEach(function(card){card.draggable=true;card.title='Glissez pour réorganiser';card.addEventListener('dragstart',function(){moving=card;card.classList.add('is-dragging')});card.addEventListener('dragover',function(ev){ev.preventDefault();if(!moving||moving===card)return;var box=card.getBoundingClientRect(),after=ev.clientX>box.left+box.width/2;grid.insertBefore(moving,after?card.nextSibling:card)});card.addEventListener('dragend',function(){card.classList.remove('is-dragging');moving=null;try{localStorage.setItem(key,JSON.stringify([].slice.call(grid.children).map(function(x){return x.querySelector('small').textContent})))}catch(x){}toast('Ordre du dashboard enregistré')})})
  }
  function render(quiet){var r=route();dirty=false;content.classList.remove('is-ready');if(!quiet)content.classList.add('is-switching');document.querySelector('[data-page-title]').textContent=labels[r];document.title=labels[r]+' · Stamup';document.querySelectorAll('[data-route]').forEach(function(a){a.classList.toggle('active',a.dataset.route===r)});({overview:adminOverview,card:card,customers:customers,visits:visits,rewards:rewards,qr:qr,reviews:reviews,protection:protection,settings:settings,push:pushView,analytics:analytics,'seo-geo':seoGeo,'social-media':socialMedia,'content-calendar':contentCalendar,credits:creditsView,ads:adsView,team:teamView,chat:chatView}[r])();dashboardExtras(r);var search=document.querySelector('[data-dashboard-search]');if(search){if(quiet)search.dispatchEvent(new Event('input'));else search.value=''}if(!quiet){document.body.classList.remove('menu-open');document.querySelectorAll('.sbx-menu[open]').forEach(function(d){d.open=false})}enhanceMotion(quiet)}
  content.addEventListener('input',function(ev){if(!ev.target.closest('[data-poster]'))dirty=true});window.LoyaltyLive.soundButton(document.querySelector('[data-sound]'));document.querySelectorAll('[data-nav-toggle]').forEach(function(button){button.onclick=function(){var group=button.closest('.nav-group'),open=!group.classList.contains('is-open');group.classList.toggle('is-open',open);button.setAttribute('aria-expanded',String(open))}});
  window.addEventListener('hashchange',function(){if(/^#access=/.test(location.hash))location.reload();else render()});document.querySelectorAll('[data-menu]').forEach(function(button){button.onclick=function(){document.body.classList.toggle('menu-open')}});var collapse=document.querySelector('[data-sidebar-collapse]');function setCollapsed(value){document.body.classList.toggle('sidebar-collapsed',value);collapse.setAttribute('aria-expanded',String(!value));collapse.setAttribute('aria-label',value?'Déployer le menu':'Réduire le menu');collapse.textContent=value?'›':'‹';try{localStorage.setItem('sb-loyalty-sidebar',value?'collapsed':'open')}catch(x){}}if(collapse){try{setCollapsed(localStorage.getItem('sb-loyalty-sidebar')==='collapsed')}catch(x){}collapse.onclick=function(){setCollapsed(!document.body.classList.contains('sidebar-collapsed'))}}var quickPanel=document.querySelector('[data-quick-panel]');function quick(open){document.body.classList.toggle('quick-panel-open',open);quickPanel.setAttribute('aria-hidden',String(!open))}document.querySelectorAll('[data-quick-open]').forEach(function(b){b.onclick=function(){quick(true)}});document.querySelectorAll('[data-quick-close]').forEach(function(b){b.onclick=function(){quick(false)}});quickPanel.querySelectorAll('a[href^="#"]').forEach(function(a){a.onclick=function(){quick(false)}});document.addEventListener('keydown',function(ev){if(ev.key==='Escape'){quick(false);document.querySelectorAll('.sbx-menu[open]').forEach(function(d){d.open=false})}if(ev.key==='/'&&!/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)&&!document.activeElement.isContentEditable){var sb=document.querySelector('[data-dashboard-search]');if(sb&&sb.offsetParent){ev.preventDefault();sb.focus()}}});document.addEventListener('click',function(ev){document.querySelectorAll('.sbx-menu[open]').forEach(function(d){if(!d.contains(ev.target)||ev.target.closest('a'))d.open=false})});var dashboardSearch=document.querySelector('[data-dashboard-search]');if(dashboardSearch)dashboardSearch.addEventListener('input',function(){var term=this.value.trim().toLowerCase();content.querySelectorAll('tbody tr').forEach(function(row){row.hidden=!!term&&!row.textContent.toLowerCase().includes(term)})});var notifications=document.querySelector('[data-notifications]');if(notifications)notifications.onclick=function(){var unread=state.notifications.find(function(n){return!n.read_at&&n.route});location.hash=unread?unread.route.replace(/^#/,''):'visits'};async function logout(){await db.auth.signOut(adminView?{scope:'local'}:undefined);try{sessionStorage.removeItem(viewKey)}catch(x){}location.replace(adminView?'/loyalty/admin/':'/loyalty/')}document.querySelector('[data-logout]').onclick=logout;var accountLogout=document.querySelector('[data-account-logout]');if(accountLogout)accountLogout.onclick=logout;start().catch(function(e){content.innerHTML='<div class="notice error">Impossible de charger votre espace : '+esc(e.message)+'</div>'});
}());
