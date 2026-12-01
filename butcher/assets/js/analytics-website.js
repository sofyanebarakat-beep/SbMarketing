/* "Site internet" monthly report — shared by the super admin form and the client dashboard.
   Stored in butcher_analytics_monthly (section = 'website'):
     metrics: visits, page_views, source_*, device_*, google_clicks, google_impressions, google_ctr, average_position
     top_keywords: [{keyword, clicks, impressions, position}]   top_pages: [{name, clicks, impressions}]
     recommendations: "Ce qu'il faut améliorer" (one point per line), summary: optional short summary */
(function(){
  'use strict';
  var SOURCES=[['source_direct','Direct','Adresse tapée, lien enregistré, applications','511'],['source_google','Google','','329'],['source_bing','Bing','','9'],['source_other_search','Autres moteurs de recherche','','5'],['source_facebook','Facebook','','8'],['source_apple_maps','Apple Plans','','2']];
  var DEVICES=[['device_mobile','Mobile','652'],['device_desktop','Ordinateur','205'],['device_tablet','Tablette','6']];
  var GSC=[['google_clicks','Clics depuis Google','113'],['google_impressions','Affichages dans Google','3470'],['google_ctr','Taux de clic (%)','3.3'],['average_position','Position moyenne','7.9']];
  var MONTHS_FMT={month:'long',year:'numeric'};

  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function n(v){return v==null||v===''||isNaN(v)?null:Number(v)}
  function m(row,k){return row&&row.metrics?n(row.metrics[k]):null}
  function fmt(v,d){return v==null?'—':Number(v).toLocaleString('fr-FR',{maximumFractionDigits:d==null?0:d})}
  function monthName(iso){return iso?new Date(iso.slice(0,7)+'-01T12:00:00').toLocaleDateString('fr-FR',MONTHS_FMT):''}
  function ctr(row){var c=m(row,'google_ctr');if(c!=null)return c;var cl=m(row,'google_clicks'),im=m(row,'google_impressions');return cl!=null&&im?cl/im*100:null}
  function mobileShare(row){var a=m(row,'device_mobile'),t=DEVICES.reduce(function(s,d){return s+(m(row,d[0])||0)},0);return a!=null&&t?a/t*100:null}
  // Evolution badge. lowerBetter: for Google position, a smaller number is better.
  function delta(cur,prev,lowerBetter,points){
    if(cur==null||prev==null)return'<span class="wr-delta is-na">—</span>';
    var diff=cur-prev,good=lowerBetter?diff<0:diff>0;
    if(Math.abs(diff)<1e-9)return'<span class="wr-delta is-flat">= stable</span>';
    var txt=points?(diff>0?'+':'−')+fmt(Math.abs(diff),1)+(points==='pt'?' pt':''):(prev===0?(diff>0?'+':'−')+fmt(Math.abs(diff)):(diff>0?'+':'−')+fmt(Math.abs(diff/prev*100),1)+' %');
    return'<span class="wr-delta '+(good?'is-up':'is-down')+'">'+(diff>0?'▲ ':'▼ ')+txt+'</span>';
  }

  /* ---------- Client view ---------- */
  function clientView(cur,prev){
    var pm=prev?monthName(prev.month):'',cm=monthName(cur.month);
    var kpis=[['Visites',m(cur,'visits'),m(prev,'visits')],['Pages vues',m(cur,'page_views'),m(prev,'page_views')],['Clics depuis Google',m(cur,'google_clicks'),m(prev,'google_clicks')],['Affichages dans Google',m(cur,'google_impressions'),m(prev,'google_impressions')]];
    var html='<p class="wr-compare-note">'+(prev?'Comparaison : <b>'+esc(cm)+'</b> par rapport à <b>'+esc(pm)+'</b>':'Premier mois suivi : la comparaison apparaîtra le mois prochain.')+'</p>';
    html+='<div class="wr-kpis">'+kpis.map(function(k){return'<article><small>'+k[0]+'</small><strong>'+fmt(k[1])+'</strong>'+(prev?delta(k[1],k[2])+'<em>'+fmt(k[2])+' en '+esc(pm)+'</em>':'')+'</article>'}).join('')+'</div>';
    if(cur.summary)html+='<section class="wr-panel wr-summary"><p>'+esc(cur.summary)+'</p></section>';
    // 1. comparison table
    if(prev){
      var rows=[['Visites','visits'],['Pages vues','page_views'],['Visiteurs venus de Google','source_google'],['Visiteurs en direct','source_direct'],['Visites sur mobile','device_mobile'],['Clics depuis Google','google_clicks'],['Affichages dans Google','google_impressions']];
      html+='<section class="wr-panel"><h2>Ce mois-ci vs le mois dernier</h2><div class="wr-table-wrap"><table class="wr-table"><thead><tr><th>Indicateur</th><th>'+esc(pm)+'</th><th>'+esc(cm)+'</th><th>Évolution</th></tr></thead><tbody>'+
        rows.filter(function(r){return m(cur,r[1])!=null||m(prev,r[1])!=null}).map(function(r){return'<tr><td>'+r[0]+'</td><td>'+fmt(m(prev,r[1]))+'</td><td><b>'+fmt(m(cur,r[1]))+'</b></td><td>'+delta(m(cur,r[1]),m(prev,r[1]))+'</td></tr>'}).join('')+
        '<tr><td>Taux de clic Google</td><td>'+fmt(ctr(prev),1)+' %</td><td><b>'+fmt(ctr(cur),1)+' %</b></td><td>'+delta(ctr(cur),ctr(prev),false,'pt')+'</td></tr>'+
        '<tr><td>Position moyenne Google <small>(plus bas = mieux)</small></td><td>'+fmt(m(prev,'average_position'),1)+'</td><td><b>'+fmt(m(cur,'average_position'),1)+'</b></td><td>'+delta(m(cur,'average_position'),m(prev,'average_position'),true,'abs')+'</td></tr>'+
        '</tbody></table></div></section>';
    }
    // 2. sources & 3. devices
    var srcTotal=SOURCES.reduce(function(s,x){return s+(m(cur,x[0])||0)},0),devTotal=DEVICES.reduce(function(s,x){return s+(m(cur,x[0])||0)},0),share=mobileShare(cur);
    html+='<div class="wr-columns">';
    html+='<section class="wr-panel"><h2>D’où viennent vos visiteurs</h2>'+(srcTotal?'<ul class="wr-bars">'+SOURCES.filter(function(x){return m(cur,x[0])!=null}).sort(function(a,b){return m(cur,b[0])-m(cur,a[0])}).map(function(x){var v=m(cur,x[0]);return'<li><div><span>'+x[1]+(x[2]?' <small>'+x[2]+'</small>':'')+'</span><b>'+fmt(v)+'</b></div><i><s style="width:'+(v/srcTotal*100)+'%"></s></i><em>'+fmt(v/srcTotal*100,0)+' %'+(prev?' · '+delta(v,m(prev,x[0])):'')+'</em></li>'}).join('')+'</ul>':'<p class="wr-muted">Non renseigné.</p>')+'</section>';
    html+='<section class="wr-panel"><h2>Appareils utilisés</h2>'+(devTotal?(share!=null?'<p class="wr-big">≈ '+fmt(share)+' % <span>de vos visiteurs sont sur téléphone</span></p>':'')+'<ul class="wr-bars">'+DEVICES.filter(function(x){return m(cur,x[0])!=null}).map(function(x){var v=m(cur,x[0]);return'<li><div><span>'+x[1]+'</span><b>'+fmt(v)+'</b></div><i><s style="width:'+(v/devTotal*100)+'%"></s></i><em>'+fmt(v/devTotal*100,0)+' %'+(prev?' · '+delta(v,m(prev,x[0])):'')+'</em></li>'}).join('')+'</ul>':'<p class="wr-muted">Non renseigné.</p>')+'</section>';
    html+='</div>';
    // 4. Google
    html+='<section class="wr-panel"><h2>Google (résultats de recherche)</h2><div class="wr-gsc">'+
      [['Clics',fmt(m(cur,'google_clicks')),delta(m(cur,'google_clicks'),m(prev,'google_clicks'))],['Affichages',fmt(m(cur,'google_impressions')),delta(m(cur,'google_impressions'),m(prev,'google_impressions'))],['Taux de clic',fmt(ctr(cur),1)+' %',delta(ctr(cur),ctr(prev),false,'pt')],['Position moyenne',fmt(m(cur,'average_position'),1),delta(m(cur,'average_position'),m(prev,'average_position'),true,'abs')]]
      .map(function(x){return'<div><small>'+x[0]+'</small><b>'+x[1]+'</b>'+(prev?x[2]:'')+'</div>'}).join('')+'</div>';
    var kw=cur.top_keywords||[];
    html+='<h3>Principales recherches</h3>'+(kw.length?'<div class="wr-table-wrap"><table class="wr-table"><thead><tr><th>Recherche</th><th>Clics</th><th>Affichages</th><th>Position</th></tr></thead><tbody>'+kw.map(function(k){return'<tr><td>'+esc(k.keyword)+'</td><td>'+fmt(n(k.clicks))+'</td><td>'+fmt(n(k.impressions))+'</td><td>'+fmt(n(k.position),1)+'</td></tr>'}).join('')+'</tbody></table></div>':'<p class="wr-muted">Non renseigné.</p>');
    var pg=cur.top_pages||[];
    html+='<h3>Pages qui reçoivent le plus de clics Google</h3>'+(pg.length?'<div class="wr-table-wrap"><table class="wr-table"><thead><tr><th>Page</th><th>Clics</th><th>Affichages</th></tr></thead><tbody>'+pg.map(function(p){return'<tr><td>'+esc(p.name||p.page)+'</td><td>'+fmt(n(p.clicks!=null?p.clicks:p.views))+'</td><td>'+fmt(n(p.impressions))+'</td></tr>'}).join('')+'</tbody></table></div>':'<p class="wr-muted">Non renseigné.</p>')+'</section>';
    // 5. improvements
    var tips=String(cur.recommendations||'').split('\n').map(function(s){return s.replace(/^[-•*\d.)\s]+/,'').trim()}).filter(Boolean);
    html+='<section class="wr-panel wr-improve"><h2>Ce qu’il faut améliorer</h2>'+(tips.length?'<ol>'+tips.map(function(t){return'<li>'+esc(t)+'</li>'}).join('')+'</ol>':'<p class="wr-muted">Aucune recommandation ce mois-ci.</p>')+'</section>';
    return html;
  }

  /* ---------- Admin form ---------- */
  function field(name,label,row,prev,placeholder,step){
    var v=m(row,name),p=m(prev,name);
    return'<label class="wr-field">'+label+'<input type="number" min="0" step="'+(step||'1')+'" name="'+name+'" value="'+(v==null?'':v)+'" placeholder="ex. '+placeholder+'" inputmode="decimal"><small data-prev="'+name+'">'+(p!=null?'Mois précédent : '+fmt(p,2):'Mois précédent : —')+'</small></label>';
  }
  function rowsEditor(kind,list){
    var cols=kind==='kw'?[['keyword','Recherche','text','boucherie halal le mans'],['clicks','Clics','number','15'],['impressions','Affichages','number','1621'],['position','Position','number','6.2']]:[['name','Page','text','Accueil'],['clicks','Clics','number','81'],['impressions','Affichages','number','737']];
    list=list&&list.length?list:[{}];
    return'<div class="wr-rows" data-rows="'+kind+'"><div class="wr-rows-head">'+cols.map(function(c){return'<span>'+c[1]+'</span>'}).join('')+'<span></span></div>'+list.map(function(r){return rowHtml(cols,r)}).join('')+'</div><div class="wr-rows-actions"><button type="button" class="wr-add" data-add-row="'+kind+'">＋ Ajouter une ligne</button><small>Astuce : copiez des lignes depuis Google Search Console et collez-les dans la première case.</small></div>';
  }
  function rowHtml(cols,r){return'<div class="wr-row">'+cols.map(function(c){var v=r[c[0]]!=null?r[c[0]]:(c[0]==='clicks'&&r.views!=null?r.views:'');return'<input type="'+c[2]+'"'+(c[2]==='number'?' step="any" min="0"':'')+' data-col="'+c[0]+'" value="'+esc(v)+'" placeholder="'+esc(c[3])+'" aria-label="'+c[1]+'">'}).join('')+'<button type="button" class="wr-del" data-del-row aria-label="Supprimer la ligne">×</button></div>'}
  function adminForm(row,prev,monthIso){
    row=row||{};var pm=prev?monthName(prev.month):'';
    return'<form class="wr-form" data-wr-form novalidate>'+
      '<p class="wr-compare-note">'+(prev?'Les valeurs de <b>'+esc(pm)+'</b> sont affichées sous chaque champ pour comparer.':'Aucune donnée le mois précédent : la comparaison apparaîtra le mois prochain.')+' Laissez vide ce que vous n’avez pas.</p>'+
      '<fieldset><legend><i>1</i>Fréquentation du site</legend><div class="wr-grid">'+field('visits','Visites',row,prev,'865')+field('page_views','Pages vues',row,prev,'1160')+'</div></fieldset>'+
      '<fieldset><legend><i>2</i>D’où viennent les visiteurs</legend><div class="wr-grid wr-grid-3">'+SOURCES.map(function(s){return field(s[0],s[1]+(s[2]?' <small class="wr-hint">'+s[2]+'</small>':''),row,prev,s[3])}).join('')+'</div><p class="wr-check" data-src-check></p></fieldset>'+
      '<fieldset><legend><i>3</i>Appareils</legend><div class="wr-grid wr-grid-3">'+DEVICES.map(function(d){return field(d[0],d[1],row,prev,d[2])}).join('')+'</div><p class="wr-check" data-dev-check></p></fieldset>'+
      '<fieldset><legend><i>4</i>Google Search Console</legend><div class="wr-grid">'+GSC.map(function(g){return field(g[0],g[1],row,prev,g[2],g[0]==='google_clicks'||g[0]==='google_impressions'?'1':'0.1')}).join('')+'</div><p class="wr-check">Le taux de clic est calculé automatiquement si vous le laissez vide.</p></fieldset>'+
      '<fieldset><legend><i>5</i>Principales recherches</legend>'+rowsEditor('kw',row.top_keywords)+'</fieldset>'+
      '<fieldset><legend><i>6</i>Pages avec le plus de clics Google</legend>'+rowsEditor('pg',row.top_pages)+'</fieldset>'+
      '<fieldset><legend><i>7</i>Ce qu’il faut améliorer</legend><label class="wr-field">Une recommandation par ligne<textarea name="recommendations" rows="5" placeholder="Ajouter des photos de vos produits sur la page « Boucherie halal Le Mans »&#10;Demander des avis Google à vos clients fidèles&#10;Publier un article de blog par mois">'+esc(row.recommendations||'')+'</textarea></label><label class="wr-field">Résumé du mois <small class="wr-hint">facultatif, affiché en haut du rapport et dans l’e-mail</small><textarea name="summary" rows="2" placeholder="Bon mois : plus de visites venant de Google.">'+esc(row.summary||'')+'</textarea></label></fieldset>'+
      '<div class="wr-save"><span data-wr-status></span><button class="wr-btn-ghost" type="submit" data-save-only>Enregistrer</button><button class="ad-btn" type="submit" data-save-send>Enregistrer et envoyer par e-mail ✉</button></div></form>';
  }
  function readRows(form,kind){
    return[].slice.call(form.querySelectorAll('[data-rows="'+kind+'"] .wr-row')).map(function(r){var o={},has=false;[].slice.call(r.querySelectorAll('[data-col]')).forEach(function(i){var v=i.value.trim();if(v==='')return;has=true;o[i.dataset.col]=i.type==='number'?Number(v.replace(',','.')):v});return has&&(o.keyword||o.name)?o:null}).filter(Boolean);
  }
  function collect(form){
    var metrics={};[].slice.call(form.querySelectorAll('input[type=number][name]')).forEach(function(i){var v=i.value.trim().replace(',','.');if(v!==''&&!isNaN(v))metrics[i.name]=Number(v)});
    if(metrics.google_ctr==null&&metrics.google_clicks!=null&&metrics.google_impressions)metrics.google_ctr=Math.round(metrics.google_clicks/metrics.google_impressions*1000)/10;
    return{metrics:metrics,top_keywords:readRows(form,'kw'),top_pages:readRows(form,'pg'),recommendations:form.elements.recommendations.value.trim()||null,summary:form.elements.summary.value.trim()||null};
  }
  function updateChecks(form){
    var val=function(k){var i=form.elements[k];return i&&i.value!==''?Number(i.value.replace(',','.')):null};
    var visits=val('visits'),src=SOURCES.reduce(function(s,x){return s+(val(x[0])||0)},0),dev=DEVICES.reduce(function(s,x){return s+(val(x[0])||0)},0),mob=val('device_mobile');
    var sc=form.querySelector('[data-src-check]'),dc=form.querySelector('[data-dev-check]');
    sc.textContent=src?'Total des sources : '+fmt(src)+(visits?' sur '+fmt(visits)+' visites':''):'';
    dc.textContent=dev?'Total : '+fmt(dev)+(mob!=null?' · ≈ '+fmt(mob/dev*100)+' % sur téléphone':''):'';
  }
  // Wire interactions (add/remove rows, paste from Search Console, live totals). Returns nothing; call once per render.
  function bind(form){
    updateChecks(form);
    form.addEventListener('input',function(){updateChecks(form);var s=form.querySelector('[data-wr-status]');if(s)s.textContent='Modifications non enregistrées'});
    form.addEventListener('click',function(e){
      var add=e.target.closest('[data-add-row]'),del=e.target.closest('[data-del-row]');
      if(add){var box=form.querySelector('[data-rows="'+add.dataset.addRow+'"]'),tpl=box.querySelector('.wr-row').cloneNode(true);[].slice.call(tpl.querySelectorAll('input')).forEach(function(i){i.value=''});box.appendChild(tpl);tpl.querySelector('input').focus()}
      if(del){var box2=del.closest('[data-rows]'),r=del.closest('.wr-row');if(box2.querySelectorAll('.wr-row').length>1)r.remove();else[].slice.call(r.querySelectorAll('input')).forEach(function(i){i.value=''})}
    });
    form.addEventListener('paste',function(e){
      var input=e.target;if(!input.matches('.wr-row input'))return;var text=(e.clipboardData||window.clipboardData).getData('text');if(!/[\t\n]/.test(text))return;
      e.preventDefault();var box=input.closest('[data-rows]'),lines=text.trim().split(/\r?\n/).map(function(l){return l.split('\t')}).filter(function(c){return c[0]&&!/^(top|requêtes|search|page)/i.test(c[0].trim())});
      var start=input.closest('.wr-row');lines.forEach(function(cells,i){var row=start;if(i>0){row=start.cloneNode(true);[].slice.call(row.querySelectorAll('input')).forEach(function(x){x.value=''});box.appendChild(row)}var inputs=row.querySelectorAll('input');cells.forEach(function(c,j){if(inputs[j])inputs[j].value=inputs[j].type==='number'?c.replace(/[\s%]/g,'').replace(',','.'):c.trim()})});
      updateChecks(form);
    });
  }

  window.WebsiteReport={clientView:clientView,adminForm:adminForm,collect:collect,bind:bind,monthName:monthName};
})();
