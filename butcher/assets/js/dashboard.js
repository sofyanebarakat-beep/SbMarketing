(function(){
  'use strict';
  var routes={
    '':'Tableau de bord','carte-fidelite':'Carte de fidélité','carte-fidelite/setup':'Carte de fidélité','carte-fidelite/clients':'Clients inscrits','carte-fidelite/actions':'Actions','carte-fidelite/passages':'Actions','carte-fidelite/recompenses':'Actions','clients':'Mes clients','parrainage':'Parrainage','catalogue':'Catalogue digital','catalogue/catalogues':'Mes catalogues','promotions':'Promotions','etablissement':'Mon établissement','avis-google':'Avis Google','site-internet':'Mon site internet','mon-site':'Mon site','integration-gratuite':'Intégration gratuite','mes-credits':'Mes crédits','analytics':'Analytics · Site internet','analytics/email':'Analytics · Email Marketing','analytics/objectifs':'Objectifs','calendrier':'Calendrier de contenu','statistiques':'Statistiques','marketing':'Marketing'
  };
  var base=location.pathname.match(/^(.*?\/dashboard)(?:\/|$)/),dashboardBase=(base?base[1]:'/dashboard')+'/';
  function currentRoute(){return location.pathname.slice(dashboardBase.length).replace(/^\/+|\/+$/g,'')}
  var HIDDEN_ROUTES=['mon-site','integration-gratuite'];
  function render(){var route=currentRoute();if(HIDDEN_ROUTES.indexOf(route.split('/')[0])>-1){history.replaceState({},'',dashboardBase);route=''}if(!Object.prototype.hasOwnProperty.call(routes,route))route='';var overview=document.querySelector('[data-overview]'),loyalty=document.querySelector('[data-loyalty]'),placeholder=document.querySelector('[data-placeholder]');var inLoyalty=route.indexOf('carte-fidelite')===0,isData=/^carte-fidelite\/(clients|actions|passages|recompenses)$/.test(route),isLoyalty=inLoyalty&&!isData,dataView=document.querySelector('[data-loyalty-data]');overview.hidden=route!=='';loyalty.hidden=!isLoyalty;if(dataView)dataView.hidden=!isData;var isCatalogue=route==='catalogue'||route==='catalogue/catalogues',catView=document.querySelector('[data-catalogue-view]');if(catView)catView.hidden=!isCatalogue;var website=document.querySelector('[data-website]'),isWebsite=route==='mon-site';if(website)website.hidden=!isWebsite;var integration=document.querySelector('[data-catalogue-integration]'),isIntegration=route==='integration-gratuite';if(integration)integration.hidden=!isIntegration;var credits=document.querySelector('[data-credits-view]'),isCredits=route==='mes-credits';if(credits)credits.hidden=!isCredits;var analytics=document.querySelector('[data-analytics-view]'),isAnalytics=route.indexOf('analytics')===0;if(analytics)analytics.hidden=!isAnalytics;var calendar=document.querySelector('[data-calendar-view]'),isCalendar=route==='calendrier';if(calendar)calendar.hidden=!isCalendar;placeholder.hidden=route===''||isWebsite||isIntegration||isCredits||isAnalytics||isCalendar||inLoyalty||isCatalogue;document.body.classList.toggle('in-loyalty',inLoyalty);document.body.classList.toggle('in-catalogue',isCatalogue);document.querySelector('[data-page-title]').textContent=routes[route];document.querySelector('[data-placeholder-title]').textContent=routes[route];document.querySelectorAll('[data-route]').forEach(function(link){link.classList.toggle('active','sub' in link.dataset?(link.dataset.route===route||(link.dataset.route==='carte-fidelite'&&route==='carte-fidelite/setup')):link.dataset.route===route.split('/')[0])});document.body.classList.remove('menu-open');document.dispatchEvent(new CustomEvent('dashboard:route',{detail:{route:route}}))}
  document.querySelectorAll('[data-route]').forEach(function(link){link.addEventListener('click',function(event){event.preventDefault();var route=link.dataset.route;history.pushState({},'',dashboardBase+route);render()})});
  document.querySelector('[data-route-link]').addEventListener('click',function(event){event.preventDefault();history.pushState({},'',dashboardBase);render()});
  document.querySelector('[data-collapse]').addEventListener('click',function(){var collapsed=document.body.classList.toggle('sidebar-collapsed');this.textContent=collapsed?'›':'‹';this.setAttribute('aria-label',collapsed?'Déployer le menu':'Réduire le menu');localStorage.setItem('butcher-dashboard-sidebar',collapsed?'collapsed':'expanded')});
  if(localStorage.getItem('butcher-dashboard-sidebar')==='collapsed'&&innerWidth>760){document.body.classList.add('sidebar-collapsed');document.querySelector('[data-collapse]').textContent='›'}
  document.querySelector('[data-menu]').addEventListener('click',function(){document.body.classList.add('menu-open')});document.querySelector('[data-backdrop]').addEventListener('click',function(){document.body.classList.remove('menu-open')});
  document.querySelector('[data-profile]').addEventListener('click',function(event){event.stopPropagation();document.querySelector('[data-profile-dropdown]').classList.toggle('open')});document.addEventListener('click',function(){document.querySelector('[data-profile-dropdown]').classList.remove('open')});
  document.querySelector('[data-notifications]').addEventListener('click',function(){this.querySelector('i').textContent='0';this.setAttribute('aria-label','Aucune nouvelle notification')});window.addEventListener('popstate',render);window.dashboardNavigate=function(route,replace){history[replace?'replaceState':'pushState']({},'',dashboardBase+route);render()};render();
})();

/* Session: show the signed-in butcher and handle log out */
(function(){
  'use strict';
  if(!window.supabase||!window.BUTCHER_SUPABASE)return;
  var client=window.supabase.createClient(window.BUTCHER_SUPABASE.url,window.BUTCHER_SUPABASE.key,{auth:{persistSession:true}});
  var signedIn=false;
  function setAll(sel,fn){document.querySelectorAll(sel).forEach(fn)}
  function initials(name){return(name||'').split(/\s+/).filter(Boolean).filter(function(w){return w.length>2}).slice(-2).map(function(w){return w[0].toUpperCase()}).join('')||'LB'}
  function number(value){return new Intl.NumberFormat('fr-FR').format(Number(value)||0)}
  function card(label,value,hint){return'<article><small>'+label+'</small><strong>'+number(value)+'</strong>'+(hint?'<span>'+hint+'</span>':'')+'</article>'}
  async function loadRealOverview(){
    var el=document.querySelector('[data-real-overview]');if(!el)return;
    try{
      var results=await Promise.all([client.rpc('get_my_loyalty_overview'),client.from('butcher_products').select('id',{count:'exact',head:true}),client.from('butcher_promotions').select('id',{count:'exact',head:true}).eq('active',true)]);
      var loyalty=results[0].error?{}:(results[0].data||{}),stats=loyalty.stats||{},products=results[1].error?null:results[1].count,promotions=results[2].error?null:results[2].count;
      el.className='stats-grid';el.innerHTML=card('Clients inscrits',stats.members)+card('Passages ce mois',stats.visits_30d)+card('Points distribués',stats.points_total)+card('Récompenses disponibles',stats.rewards_available)+(products===null?'':card('Produits au catalogue',products))+(promotions===null?'':card('Promotions actives',promotions));
      if(!el.innerHTML)el.innerHTML='<article><small>Aucune activité enregistrée pour le moment.</small></article>';
    }catch(error){el.className='panel';el.innerHTML='<p>Vos données ne peuvent pas être chargées pour le moment.</p>'}
  }
  setAll('[data-logout-label]',function(el){el.textContent='Se connecter'});
  setAll('[data-logout]',function(button){button.addEventListener('click',async function(event){
    event.stopPropagation();
    if(!signedIn){location.href='/auth/';return}
    setAll('[data-logout]',function(b){b.disabled=true});
    setAll('[data-logout-label]',function(el){el.textContent='Déconnexion…'});
    try{await client.auth.signOut()}catch(e){}
    if(!window.BUTCHER_ADMIN_AS){try{Object.keys(localStorage).forEach(function(k){if(/^sb-.*-auth-token$/.test(k))localStorage.removeItem(k)})}catch(e){}}
    location.replace(window.BUTCHER_ADMIN_AS?'/admin/#boucheries':'/auth/');
  })});
  function showLogo(url){window.BUTCHER_LOGO=url||'';setAll('[data-account-initials]',function(el){var img=el.querySelector('img');if(url){if(!img){img=document.createElement('img');img.alt='';el.appendChild(img)}img.src=url;el.classList.add('has-logo')}else{if(img)img.remove();el.classList.remove('has-logo')}})}
  function pickLogo(session){var input=document.createElement('input');input.type='file';input.accept='image/png,image/jpeg,image/webp';input.onchange=async function(){var f=input.files[0];if(!f)return;if(f.size>5*1024*1024){alert('Le logo ne doit pas dépasser 5 Mo.');return}
      setAll('[data-edit-logo]',function(b){b.disabled=true;b.textContent='Envoi du logo…'});
      try{var path=session.user.id+'/logo/'+Date.now()+'-'+f.name.replace(/[^a-z0-9._-]/gi,'-');var up=await client.storage.from('butcher-media').upload(path,f,{upsert:false,contentType:f.type});if(up.error)throw up.error;
        var url=client.storage.from('butcher-media').getPublicUrl(path).data.publicUrl,r=await client.from('butcher_profiles').update({logo_url:url}).eq('id',session.user.id);if(r.error)throw r.error;showLogo(url)}
      catch(e){alert('Impossible d’enregistrer le logo : '+(e.message||e))}
      finally{setAll('[data-edit-logo]',function(b){b.disabled=false;b.textContent='Modifier mon logo'})}};input.click()}
  client.auth.getSession().then(async function(result){
    var session=result.data.session;if(!session){location.replace('/auth/');return}
    setAll('[data-edit-logo]',function(b){b.addEventListener('click',function(e){e.stopPropagation();pickLogo(session)})});
    signedIn=true;
    setAll('[data-logout-label]',function(el){el.textContent='Se déconnecter'});
    setAll('[data-account-email]',function(el){el.textContent=session.user.email});
    var date=document.querySelector('[data-current-date]');if(date)date.textContent=new Intl.DateTimeFormat('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date());
    var profile=await client.from('butcher_profiles').select('business_name,city,postal_code,logo_url').eq('id',session.user.id).maybeSingle();
    var p=profile.data;loadRealOverview();if(!p)return;
    setAll('[data-account-name]',function(el){el.textContent=p.business_name});
    setAll('[data-account-initials]',function(el){el.textContent=initials(p.business_name)});
    showLogo(p.logo_url);
    setAll('[data-account-sub]',function(el){el.textContent=[p.city,p.postal_code].filter(Boolean).join(' · ')});
  });
})();
