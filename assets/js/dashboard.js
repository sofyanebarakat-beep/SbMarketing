(function(){
  'use strict';
  var routes={
    '':'Tableau de bord','carte-fidelite':'Carte de fidélité','clients':'Mes clients','parrainage':'Parrainage','catalogue':'Catalogue','promotions':'Promotions','etablissement':'Mon établissement','avis-google':'Avis Google','site-internet':'Mon site internet','statistiques':'Statistiques','marketing':'Marketing','abonnement':'Abonnement et facturation','parametres':'Paramètres','support':'Support'
  };
  var base=location.pathname.match(/^(.*?\/dashboard)(?:\/|$)/),dashboardBase=(base?base[1]:'/dashboard')+'/';
  function currentRoute(){return location.pathname.slice(dashboardBase.length).replace(/^\/+|\/+$/g,'')}
  function render(){var route=currentRoute();if(!Object.prototype.hasOwnProperty.call(routes,route))route='';var overview=document.querySelector('[data-overview]'),loyalty=document.querySelector('[data-loyalty]'),placeholder=document.querySelector('[data-placeholder]');overview.hidden=route!=='';loyalty.hidden=route!=='carte-fidelite';placeholder.hidden=route===''||route==='carte-fidelite';document.querySelector('[data-page-title]').textContent=routes[route];document.querySelector('[data-placeholder-title]').textContent=routes[route];document.querySelectorAll('[data-route]').forEach(function(link){link.classList.toggle('active',link.dataset.route===route)});document.body.classList.remove('menu-open')}
  document.querySelectorAll('[data-route]').forEach(function(link){link.addEventListener('click',function(event){event.preventDefault();var route=link.dataset.route;history.pushState({},'',dashboardBase+route);render()})});
  document.querySelector('[data-route-link]').addEventListener('click',function(event){event.preventDefault();history.pushState({},'',dashboardBase);render()});
  document.querySelector('[data-collapse]').addEventListener('click',function(){var collapsed=document.body.classList.toggle('sidebar-collapsed');this.textContent=collapsed?'›':'‹';this.setAttribute('aria-label',collapsed?'Déployer le menu':'Réduire le menu');localStorage.setItem('butcher-dashboard-sidebar',collapsed?'collapsed':'expanded')});
  if(localStorage.getItem('butcher-dashboard-sidebar')==='collapsed'&&innerWidth>760){document.body.classList.add('sidebar-collapsed');document.querySelector('[data-collapse]').textContent='›'}
  document.querySelector('[data-menu]').addEventListener('click',function(){document.body.classList.add('menu-open')});document.querySelector('[data-backdrop]').addEventListener('click',function(){document.body.classList.remove('menu-open')});
  document.querySelector('[data-profile]').addEventListener('click',function(event){event.stopPropagation();document.querySelector('[data-profile-dropdown]').classList.toggle('open')});document.addEventListener('click',function(){document.querySelector('[data-profile-dropdown]').classList.remove('open')});
  document.querySelector('[data-notifications]').addEventListener('click',function(){this.querySelector('i').textContent='0';this.setAttribute('aria-label','Aucune nouvelle notification')});window.addEventListener('popstate',render);render();
})();
