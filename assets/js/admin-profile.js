/* Super admin — complete butcher profile editor (local SEO): identity, contact, hours,
   social links, offer, photos, SEO title/description, FAQ. Saves to butcher_profiles. */
(function(){
  'use strict';
  function ctx(){return window.ButcherAdminContext}
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  var DAYS=['Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi','Dimanche'];
  var SOCIAL=[['google','Fiche Google (Google Business Profile)','https://g.page/…'],['instagram','Instagram','https://instagram.com/…'],['facebook','Facebook','https://facebook.com/…'],['tiktok','TikTok','https://tiktok.com/@…'],['youtube','YouTube','https://youtube.com/@…'],['whatsapp','WhatsApp (numéro)','06 12 34 56 78']];
  var PRESETS={
    specialties:['Bœuf','Veau','Agneau','Volailles','Charcuterie','Merguez maison','Viande maturée','Plats cuisinés','Barbecue','Colis de viande','Épicerie fine','Traiteur'],
    services:['Retrait en boutique','Livraison à domicile','Commande par téléphone','Click & collect','Découpe sur demande','Préparation pour événements','Carte de fidélité','Conseils de cuisson'],
    certifications:['Halal','AVS','Halal Correct','Label Rouge','Viande bovine française','Agriculture biologique','Artisan boucher'],
    payment_methods:['Espèces','Carte bancaire','Sans contact','Tickets restaurant','Chèque'],
    areas_served:[]
  };
  var LIST_LABEL={specialties:'Spécialités',services:'Services',certifications:'Labels et certifications',payment_methods:'Moyens de paiement',areas_served:'Quartiers et villes desservis'};

  /* ---------- SEO score ---------- */
  function checks(p){var s=p.social_links||{},h=(p.opening_hours||[]).filter(Boolean);return[
    ['Nom, catégorie et ville',!!(p.business_name&&p.category&&p.city)],
    ['Adresse complète + code postal',!!(p.address&&p.postal_code)],
    ['Téléphone',!!p.phone],
    ['Horaires (7 jours)',h.length>=7],
    ['Description de 300 caractères ou plus',(p.description||'').length>=300],
    ['Logo',!!p.logo_url],
    ['Photo principale',!!p.image_url],
    ['Galerie : 4 photos ou plus',(p.gallery||[]).length>=4],
    ['Fiche Google liée',!!s.google],
    ['Au moins 2 réseaux sociaux',['instagram','facebook','tiktok','youtube'].filter(function(k){return s[k]}).length>=2],
    ['Site internet',!!p.website],
    ['Spécialités (3 ou plus)',(p.specialties||[]).length>=3],
    ['Services',(p.services||[]).length>=1],
    ['Titre SEO (30–60 caractères)',(p.seo_title||'').length>=30&&(p.seo_title||'').length<=60],
    ['Méta-description (120–160 caractères)',(p.seo_description||'').length>=120&&(p.seo_description||'').length<=160],
    ['FAQ (3 questions ou plus)',(p.faq||[]).length>=3],
    ['Coordonnées GPS',p.latitude!=null&&p.longitude!=null],
    ['Fiche publiée',!!p.published]
  ]}
  function score(p){var c=checks(p),ok=c.filter(function(x){return x[1]}).length;return{ok:ok,total:c.length,pct:Math.round(ok/c.length*100),list:c}}
  window.ButcherProfileScore=score;

  /* ---------- helpers ---------- */
  function overlay(html){var o=document.createElement('div');o.className='am-overlay';o.innerHTML=html;document.body.appendChild(o);return o}
  function parseHours(list){var out={};(list||[]).forEach(function(l){var m=String(l).match(/^\s*([^:]+?)\s*:\s*(.*)$/);if(m)out[m[1].trim().toLowerCase()]=m[2].trim()});return DAYS.map(function(d){var v=out[d.toLowerCase()]||'';return{day:d,closed:/^ferm/i.test(v),slots:/^ferm/i.test(v)?'':v}})}
  function hoursValue(f){return DAYS.map(function(d,i){var closed=f.elements['closed_'+i].checked,slots=f.elements['slots_'+i].value.trim().replace(/\s*-\s*/g,' – ');return closed?d+' : Fermé':slots?d+' : '+slots:''}).filter(Boolean)}
  function splitList(v){return String(v||'').split(/[,\n]/).map(function(x){return x.trim()}).filter(Boolean).filter(function(x,i,a){return a.indexOf(x)===i})}
  function counter(input,min,max){var el=input.parentElement.querySelector('[data-count]');function upd(){var n=input.value.length;el.textContent=n+' / '+max;el.className=n>=min&&n<=max?'ok':n?'warn':''}input.addEventListener('input',upd);upd()}
  async function upload(id,file,folder){var db=ctx().db,path=id+'/'+folder+'/'+Date.now()+'-'+file.name.replace(/[^a-z0-9._-]/gi,'-');var r=await db.storage.from('butcher-media').upload(path,file,{upsert:false,contentType:file.type});if(r.error)throw r.error;return db.storage.from('butcher-media').getPublicUrl(path).data.publicUrl}
  function pick(multiple,cb){var i=document.createElement('input');i.type='file';i.accept='image/png,image/jpeg,image/webp';i.multiple=!!multiple;i.onchange=function(){cb([].slice.call(i.files))};i.click()}

  /* ---------- editor ---------- */
  function open(id){
    var p=JSON.parse(JSON.stringify(ctx().shops[id]||{}));if(!p.id)return;
    var st={logo:p.logo_url||'',cover:p.image_url||'',gallery:(p.gallery||[]).slice(),faq:(p.faq||[]).slice()};
    var s=p.social_links||{},hours=parseHours(p.opening_hours);
    var o=overlay('<form class="am-dialog pf-dialog" novalidate><header><div><small>Fiche complète · SEO local</small><h2>'+esc(p.business_name)+'</h2></div><button type="button" data-pf-close aria-label="Fermer">×</button></header>'+
      '<div class="pf-layout"><nav class="pf-nav">'+['Identité','Coordonnées','Horaires','Réseaux','Offre','Photos','SEO & FAQ'].map(function(t,i){return'<a href="#pf-s'+i+'">'+t+'</a>'}).join('')+'<div class="pf-score" data-pf-score></div></nav><div class="pf-body">'+
      '<section id="pf-s0"><h3>Identité</h3><div class="pf-row"><label>Nom de la boucherie *<input name="business_name" required value="'+esc(p.business_name)+'"></label><label>Catégorie<select name="category">'+['Boucherie halal','Boucherie traditionnelle','Charcuterie','Volailles'].map(function(c){return'<option'+(c===p.category?' selected':'')+'>'+c+'</option>'}).join('')+'</select></label><label>Nom du contact<input name="contact_name" value="'+esc(p.contact_name)+'"></label></div>'+
        '<label>Description publique <small>Présentez l’histoire, le savoir-faire, l’origine des viandes, le quartier. Visez 300 à 800 caractères.</small><textarea name="description" rows="6" maxlength="2000">'+esc(p.description)+'</textarea><span data-count></span></label>'+
        '<label class="ac-check"><input type="checkbox" name="published"'+(p.published?' checked':'')+'> Fiche publiée dans l’annuaire (visible par Google)</label>'+(p.slug?'<p class="pf-hint">Adresse de la fiche : <code>/boucheries/…/'+esc(p.slug)+'</code></p>':'')+'</section>'+
      '<section id="pf-s1"><h3>Coordonnées</h3><div class="pf-row"><label>Adresse<input name="address" value="'+esc(p.address)+'"></label><label>Code postal<input name="postal_code" value="'+esc(p.postal_code)+'" maxlength="10"></label><label>Ville<input name="city" value="'+esc(p.city)+'"></label></div>'+
        '<div class="pf-row"><label>Téléphone<input name="phone" type="tel" value="'+esc(p.phone)+'"></label><label>E-mail public<input name="email" type="email" value="'+esc(p.email)+'"></label><label>Site internet<input name="website" value="'+esc(p.website)+'" placeholder="https://…"></label></div>'+
        '<div class="pf-row"><label>Lien Google Maps<input name="google_maps_url" value="'+esc(p.google_maps_url)+'" placeholder="https://maps.app.goo.gl/…"></label><label>Lien direct « Donner un avis »<input name="google_review_url" type="url" value="'+esc(p.google_review_url)+'" placeholder="https://g.page/r/…/review"><small>Utilisé une seule fois après l’inscription, avec consentement e-mail.</small></label><label>Latitude<input name="latitude" inputmode="decimal" value="'+esc(p.latitude)+'" placeholder="43.7031"></label><label>Longitude<input name="longitude" inputmode="decimal" value="'+esc(p.longitude)+'" placeholder="7.2661"></label></div>'+
        '<p class="pf-hint">Astuce : dans Google Maps, clic droit sur la boutique → les coordonnées s’affichent en premier (cliquez pour les copier).</p></section>'+
      '<section id="pf-s2"><h3>Horaires d’ouverture</h3><p class="pf-hint">Format : <code>08:30-13:00, 15:30-19:30</code>. Ils doivent être identiques à ceux de la fiche Google.</p><div class="pf-hours">'+hours.map(function(h,i){return'<div><b>'+h.day+'</b><input name="slots_'+i+'" value="'+esc(h.slots)+'" placeholder="08:30-13:00, 15:30-19:30"'+(h.closed?' disabled':'')+'><label class="ac-check"><input type="checkbox" name="closed_'+i+'"'+(h.closed?' checked':'')+'> Fermé</label></div>'}).join('')+'</div><button type="button" class="am-link" data-copy-hours>Copier les horaires du lundi sur toute la semaine</button></section>'+
      '<section id="pf-s3"><h3>Réseaux sociaux et fiches en ligne</h3><div class="pf-grid2">'+SOCIAL.map(function(x){return'<label>'+x[1]+'<input name="social_'+x[0]+'" value="'+esc(s[x[0]])+'" placeholder="'+x[2]+'"></label>'}).join('')+'</div></section>'+
      '<section id="pf-s4"><h3>Offre</h3>'+Object.keys(LIST_LABEL).map(function(k){return'<label>'+LIST_LABEL[k]+' <small>séparés par des virgules</small><input name="list_'+k+'" value="'+esc((p[k]||[]).join(', '))+'">'+(PRESETS[k].length?'<span class="pf-chips">'+PRESETS[k].map(function(v){return'<button type="button" data-chip="'+k+'">'+esc(v)+'</button>'}).join('')+'</span>':'')+'</label>'}).join('')+
        '<label>Gamme de prix<select name="price_range">'+['','€','€€','€€€'].map(function(v){return'<option'+(v===(p.price_range||'')?' selected':'')+'>'+v+'</option>'}).join('')+'</select></label></section>'+
      '<section id="pf-s5"><h3>Photos</h3><div class="pf-photos"><div><small>Logo</small><div class="pf-logo" data-pf-logo></div><button type="button" class="am-link" data-pf-pick="logo">Changer le logo</button></div><div><small>Photo principale (devanture ou vitrine)</small><div class="pf-cover" data-pf-cover></div><button type="button" class="am-link" data-pf-pick="cover">Changer la photo</button></div></div>'+
        '<small>Galerie <span class="pf-hint">— vitrine, produits, équipe, intérieur. 4 à 12 photos.</span></small><div class="pf-gallery" data-pf-gallery></div><button type="button" class="am-link" data-pf-pick="gallery">＋ Ajouter des photos</button></section>'+
      '<section id="pf-s6"><h3>SEO</h3><label>Titre de la page (balise title) <small>30–60 caractères, ex. « Boucherie halal à Nice — Boucherie de la Gare »</small><input name="seo_title" maxlength="80" value="'+esc(p.seo_title)+'"><span data-count></span></label>'+
        '<label>Méta-description <small>120–160 caractères : spécialités + quartier + action</small><textarea name="seo_description" rows="3" maxlength="200">'+esc(p.seo_description)+'</textarea><span data-count></span></label>'+
        '<div class="pf-serp" data-pf-serp></div>'+
        '<h3>Questions fréquentes</h3><p class="pf-hint">Affichées sur la fiche et balisées pour Google (FAQ). Ex. « Faites-vous la livraison à Nice ? », « Où se garer ? », « Proposez-vous des colis barbecue ? »</p><div class="pf-faq" data-pf-faq></div><button type="button" class="am-link" data-pf-faq-add>＋ Ajouter une question</button></section>'+
      '</div></div><p class="ac-error" data-pf-error hidden></p><footer><button type="button" data-pf-close>Annuler</button><button class="ad-btn" type="submit">Enregistrer la fiche</button></footer></form>');
    var f=o.querySelector('form');
    function photos(){
      o.querySelector('[data-pf-logo]').innerHTML=st.logo?'<img src="'+esc(st.logo)+'" alt="">':'<span>Aucun logo</span>';
      o.querySelector('[data-pf-cover]').innerHTML=st.cover?'<img src="'+esc(st.cover)+'" alt="">':'<span>Aucune photo</span>';
      o.querySelector('[data-pf-gallery]').innerHTML=st.gallery.map(function(g,i){return'<figure><img src="'+esc(g.url)+'" alt=""><input data-g-alt="'+i+'" value="'+esc(g.alt||'')+'" placeholder="Description de la photo (texte alternatif)"><button type="button" data-g-del="'+i+'" aria-label="Retirer">×</button></figure>'}).join('')||'<p class="pf-hint">Aucune photo dans la galerie.</p>';
    }
    function faq(){o.querySelector('[data-pf-faq]').innerHTML=st.faq.map(function(x,i){return'<div class="pf-faq-item"><input data-faq-q="'+i+'" value="'+esc(x.q)+'" placeholder="Question"><textarea data-faq-a="'+i+'" rows="2" placeholder="Réponse">'+esc(x.a)+'</textarea><button type="button" data-faq-del="'+i+'" aria-label="Supprimer">×</button></div>'}).join('')}
    function current(){var v={};['business_name','category','contact_name','description','address','postal_code','city','phone','email','website','google_maps_url','google_review_url','price_range','seo_title','seo_description'].forEach(function(k){v[k]=f.elements[k].value.trim()||null});
      v.published=f.elements.published.checked;v.opening_hours=hoursValue(f);
      var sl={};SOCIAL.forEach(function(x){var val=f.elements['social_'+x[0]].value.trim();if(val)sl[x[0]]=val});v.social_links=sl;
      Object.keys(LIST_LABEL).forEach(function(k){v[k]=splitList(f.elements['list_'+k].value)});
      var lat=parseFloat(String(f.elements.latitude.value).replace(',','.')),lng=parseFloat(String(f.elements.longitude.value).replace(',','.'));v.latitude=isFinite(lat)?lat:null;v.longitude=isFinite(lng)?lng:null;
      v.logo_url=st.logo||null;v.image_url=st.cover||null;v.gallery=st.gallery;v.faq=st.faq.filter(function(x){return x.q&&x.a});return v}
    function refresh(){var v=Object.assign({},p,current()),sc=score(v);
      o.querySelector('[data-pf-score]').innerHTML='<div class="pf-ring" style="--p:'+sc.pct+'"><b>'+sc.pct+'%</b></div><small>Score SEO de la fiche</small><ul>'+sc.list.map(function(c){return'<li class="'+(c[1]?'ok':'')+'">'+(c[1]?'✓':'○')+' '+esc(c[0])+'</li>'}).join('')+'</ul>';
      var t=v.seo_title||(v.business_name+' — Boucherie à '+(v.city||'')),d=v.seo_description||v.description||'';
      o.querySelector('[data-pf-serp]').innerHTML='<small>Aperçu Google</small><span>butcher.sbmarketing.fr › boucheries › '+esc(p.slug||'')+'</span><b>'+esc(t.slice(0,60))+(t.length>60?'…':'')+'</b><p>'+esc(d.slice(0,160))+(d.length>160?'…':'')+'</p>'}
    photos();faq();counter(f.elements.description,300,2000);counter(f.elements.seo_title,30,60);counter(f.elements.seo_description,120,160);refresh();
    f.addEventListener('input',function(e){var t=e.target;if(t.dataset.gAlt!==undefined)st.gallery[+t.dataset.gAlt].alt=t.value;if(t.dataset.faqQ!==undefined)st.faq[+t.dataset.faqQ].q=t.value;if(t.dataset.faqA!==undefined)st.faq[+t.dataset.faqA].a=t.value;refresh()});
    f.addEventListener('change',function(e){var m=e.target.name&&e.target.name.match(/^closed_(\d)$/);if(m){var inp=f.elements['slots_'+m[1]];inp.disabled=e.target.checked}refresh()});
    o.addEventListener('click',function(e){var b=e.target.closest('button');if(!b)return;
      if('pfClose' in b.dataset){o.remove();return}
      if(b.dataset.chip){var inp=f.elements['list_'+b.dataset.chip],list=splitList(inp.value);if(list.indexOf(b.textContent)<0)list.push(b.textContent);inp.value=list.join(', ');refresh();return}
      if('copyHours' in b.dataset){for(var i=1;i<6;i++){f.elements['slots_'+i].value=f.elements.slots_0.value;f.elements['closed_'+i].checked=f.elements.closed_0.checked;f.elements['slots_'+i].disabled=f.elements.closed_0.checked}refresh();return}
      if(b.dataset.gDel!==undefined){st.gallery.splice(+b.dataset.gDel,1);photos();refresh();return}
      if(b.dataset.faqDel!==undefined){st.faq.splice(+b.dataset.faqDel,1);faq();refresh();return}
      if('pfFaqAdd' in b.dataset){st.faq.push({q:'',a:''});faq();return}
      if(b.dataset.pfPick){var kind=b.dataset.pfPick;pick(kind==='gallery',async function(files){var err=o.querySelector('[data-pf-error]');err.hidden=true;var label=b.textContent;b.disabled=true;b.textContent='Envoi…';
        try{for(var i=0;i<files.length;i++){if(files[i].size>10*1024*1024)throw new Error('« '+files[i].name+' » dépasse 10 Mo.');var url=await upload(p.id,files[i],kind==='gallery'?'gallery':kind);if(kind==='logo')st.logo=url;else if(kind==='cover')st.cover=url;else st.gallery.push({url:url,alt:''})}photos();refresh()}
        catch(x){err.textContent=x.message;err.hidden=false}finally{b.disabled=false;b.textContent=label}})}
    });
    f.addEventListener('submit',async function(e){e.preventDefault();var btn=f.querySelector('[type=submit]'),err=o.querySelector('[data-pf-error]');err.hidden=true;
      var v=current();if(!v.business_name){err.textContent='Le nom de la boucherie est obligatoire.';err.hidden=false;return}
      btn.disabled=true;btn.textContent='Enregistrement…';
      try{var r=await ctx().db.from('butcher_profiles').update(v).eq('id',p.id).select('*').single();if(r.error)throw r.error;ctx().shops[p.id]=r.data;o.remove();ctx().note('Fiche enregistrée — score SEO '+score(r.data).pct+' %.');window.dispatchEvent(new HashChangeEvent('hashchange'))}
      catch(x){err.textContent='Erreur : '+x.message;err.hidden=false;btn.disabled=false;btn.textContent='Enregistrer la fiche'}});
    o.querySelectorAll('.pf-nav a').forEach(function(a){a.addEventListener('click',function(e){e.preventDefault();var t=o.querySelector(a.getAttribute('href'));if(t)t.scrollIntoView({behavior:'smooth',block:'start'})})});
  }
  document.addEventListener('click',function(e){var b=e.target.closest('[data-edit-profile]');if(!b||!ctx())return;e.preventDefault();e.stopPropagation();open(b.dataset.editProfile)},true);
})();
