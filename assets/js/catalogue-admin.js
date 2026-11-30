/* Catalogue digital — dashboard: Mes produits / Mes catalogues */
(function(){
  'use strict';
  var view=document.querySelector('[data-catalogue-view]');if(!view||!window.CatalogueRender)return;
  var CR=window.CatalogueRender,$=function(s,r){return(r||document).querySelector(s)},
      titleEl=$('[data-cv-title]',view),subEl=$('[data-cv-sub]',view),actions=$('[data-cv-actions]',view),notice=$('[data-cv-notice]',view),body=$('[data-cv-body]',view),
      client=null,session=null,shop={},products=[],catalogues=[],demo=false,loaded=false,state={q:'',cat:'all'},reader=null;
  var CATS=['Bœuf','Veau','Agneau','Volaille','Porc','Charcuterie','Préparations','Plats cuisinés','Colis','Épicerie','Autre'],
      UNITS=['le kg','la pièce','les 100 g','la barquette','le lot','la portion'];
  if(window.supabase&&window.BUTCHER_SUPABASE)client=window.supabase.createClient(window.BUTCHER_SUPABASE.url,window.BUTCHER_SUPABASE.key,{auth:{persistSession:true}});

  /* ---------- helpers ---------- */
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function route(){var m=location.pathname.match(/\/dashboard\/catalogue(\/catalogues)?\/?$/);return m?(m[1]?'catalogues':'produits'):null}
  function norm(s){return String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'')}
  function fmtDate(v){return v?new Intl.DateTimeFormat('fr-FR',{day:'2-digit',month:'short',year:'numeric'}).format(new Date(v)):'—'}
  function initials(n){return String(n||'?').split(/\s+/).filter(Boolean).slice(0,2).map(function(w){return w[0].toUpperCase()}).join('')}
  function demoBlock(){if(!demo)return false;alert('Mode démonstration : connectez-vous à votre compte boucherie pour enregistrer vos produits et catalogues.');return true}
  function citySlug(c){var v=norm(c).trim();return v==='nice'?'nice':v==='le mans'?'le-mans':null}
  function shopUrl(){var cs=citySlug(shop.city);return shop.published&&cs&&shop.slug?location.origin+'/boucheries/'+cs+'/'+shop.slug:location.origin+'/'}
  function publicUrl(c){return location.origin+'/catalogue/'+c.public_token}
  function overlay(cls,html){var o=document.createElement('div');o.className='cv-overlay '+(cls||'');o.innerHTML=html;document.body.appendChild(o);document.body.classList.add('cv-lock');
    o.close=function(){o.remove();if(!document.querySelector('.cv-overlay'))document.body.classList.remove('cv-lock')};
    o.addEventListener('click',function(e){if(e.target===o||e.target.closest('[data-cv-close]'))o.close()});return o}
  document.addEventListener('keydown',function(e){if(e.key==='Escape'){var all=document.querySelectorAll('.cv-overlay');if(all.length&&!document.fullscreenElement)all[all.length-1].close()}});

  /* ---------- data ---------- */
  function demoData(){
    shop={business_name:'Boucherie Démo',address:'12 Rue Bonaparte',postal_code:'06300',city:'Nice',phone:'04 93 00 12 34'};
    products=[['Entrecôte de bœuf','Race charolaise, maturée 21 jours',32.9,'le kg','Bœuf','/assets/images/etal.jpg'],['Côtelettes d’agneau','Agneau français, découpe fine',24.5,'le kg','Agneau','/assets/images/loyalty-reward-600.webp'],['Poulet fermier','Label Rouge, entier prêt à cuire',14.9,'la pièce','Volaille',null],['Merguez maison','Bœuf et agneau, épices maison',15.9,'le kg','Préparations','/assets/images/loyalty-points-600.webp'],['Viande hachée 5 %','Hachée minute devant vous',16.5,'le kg','Bœuf','/assets/images/loyalty-qr-scan-600.webp'],['Colis barbecue','Merguez, brochettes, côtelettes et chipolatas',39.9,'les 3 kg','Colis','/assets/images/loyalty-purchase-v2-600.webp']]
      .map(function(p,i){return{id:'demo-p'+i,name:p[0],description:p[1],price:p[2],unit:p[3],category:p[4],image_url:p[5],active:true}});
    catalogues=[{id:'demo-c1',title:'Offres de la semaine',subtitle:'Viandes françaises sélectionnées par votre artisan',validity:'Du 1er au 7 décembre',theme:'bordeaux',product_ids:products.map(function(p){return p.id}),status:'draft',public_token:'demo',updated_at:new Date().toISOString()}]}
  async function load(force){
    if(loaded&&!force)return;
    if(!session){demo=true;demoData();loaded=true;return}
    demo=false;var uid=session.user.id;
    var r=await Promise.all([client.from('butcher_profiles').select('business_name,address,postal_code,city,phone,website,image_url,slug,published').eq('id',uid).maybeSingle(),
      client.from('butcher_products').select('*').eq('butcher_id',uid).order('sort_order').order('created_at',{ascending:false}),
      client.from('butcher_catalogues').select('*').eq('butcher_id',uid).order('updated_at',{ascending:false})]);
    if(r[1].error)throw r[1].error;if(r[2].error)throw r[2].error;
    shop=r[0].data||{};products=r[1].data||[];catalogues=r[2].data||[];loaded=true}
  function counts(){[].forEach.call(document.querySelectorAll('[data-cat-count]'),function(b){var n=b.dataset.catCount==='products'?products.length:catalogues.length;b.textContent=n;b.hidden=!n})}

  async function resizeUpload(file,folder){
    if(!/^image\//.test(file.type))throw new Error('Format d’image non pris en charge.');
    var img=await new Promise(function(ok,ko){var i=new Image();i.onload=function(){ok(i)};i.onerror=function(){ko(new Error('Image illisible.'))};i.src=URL.createObjectURL(file)});
    var max=1400,s=Math.min(1,max/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=Math.round(img.width*s);c.height=Math.round(img.height*s);c.getContext('2d').drawImage(img,0,0,c.width,c.height);
    var blob=await new Promise(function(ok){c.toBlob(ok,'image/jpeg',.85)});
    if(demo)return URL.createObjectURL(blob);
    var path=session.user.id+'/'+folder+'/'+Date.now()+'-'+Math.random().toString(36).slice(2,8)+'.jpg';
    var up=await client.storage.from('butcher-media').upload(path,blob,{contentType:'image/jpeg',upsert:false});if(up.error)throw up.error;
    return client.storage.from('butcher-media').getPublicUrl(path).data.publicUrl}

  /* ---------- Mes produits ---------- */
  function renderProducts(){
    titleEl.textContent='Mes produits';subEl.textContent='Ajoutez vos produits avec photo, catégorie et prix, puis utilisez-les dans vos catalogues.';
    actions.innerHTML='<button type="button" class="ld-btn ld-btn--ok" data-cv-new-product>＋ Ajouter un produit</button>';
    var cats=['all'].concat(CATS.filter(function(c){return products.some(function(p){return p.category===c})}));
    var rows=products.filter(function(p){return(state.cat==='all'||p.category===state.cat)&&(!state.q||norm(p.name+' '+(p.description||'')+' '+(p.category||'')).indexOf(norm(state.q))>-1)});
    var html='<div class="ld-toolbar"><label class="ld-search"><span aria-hidden="true">⌕</span><input type="search" data-cv-q placeholder="Rechercher un produit…" value="'+esc(state.q)+'"></label>'
      +'<div class="ld-tabs">'+cats.map(function(c){return'<button type="button" data-cv-cat="'+esc(c)+'" aria-selected="'+(state.cat===c)+'">'+(c==='all'?'Tous':esc(c))+'</button>'}).join('')+'</div></div>';
    if(!products.length)html+='<div class="cv-panel">'+emptyBox('🥩','Aucun produit pour le moment','Ajoutez votre premier produit : une photo, un nom, une catégorie et un prix suffisent.','<button type="button" class="ld-btn ld-btn--ok" data-cv-new-product>＋ Ajouter un produit</button>')+'</div>';
    else if(!rows.length)html+='<div class="cv-panel">'+emptyBox('⌕','Aucun résultat','Aucun produit ne correspond à votre recherche.')+'</div>';
    else html+='<div class="cv-grid">'+rows.map(function(p){
      return'<article class="cv-card'+(p.active===false?' is-hidden':'')+'"><div class="cv-photo">'+(p.image_url?'<img src="'+esc(p.image_url)+'" alt="" loading="lazy">':'<span>'+esc(initials(p.name))+'</span>')+(p.active===false?'<em>Masqué</em>':'')+'</div>'
        +'<div class="cv-info">'+(p.category?'<small class="cv-cat">'+esc(p.category)+'</small>':'')+'<h3>'+esc(p.name)+'</h3>'+(p.description?'<p>'+esc(p.description)+'</p>':'')+'<b class="cv-price">'+(p.price!=null?esc(CR.price(p.price))+(p.unit?' <span>'+esc(p.unit)+'</span>':''):'<span>Prix non renseigné</span>')+'</b></div>'
        +'<div class="cv-card-actions"><button type="button" data-cv-edit="'+esc(p.id)+'">Modifier</button><button type="button" data-cv-share-product="'+esc(p.id)+'">Partager</button><button type="button" class="cv-danger" data-cv-delete-product="'+esc(p.id)+'" aria-label="Supprimer '+esc(p.name)+'">Supprimer</button></div></article>'}).join('')+'</div>';
    body.innerHTML=html}
  function emptyBox(icon,t,p,btn){return'<div class="ld-empty"><span>'+icon+'</span><h3>'+esc(t)+'</h3><p>'+esc(p)+'</p>'+(btn?'<div style="margin-top:16px">'+btn+'</div>':'')+'</div>'}

  function openProduct(p){
    p=p||{active:true};var isNew=!p.id,photo=p.image_url||'',file=null;
    var o=overlay('cv-modal','<form class="cv-dialog" novalidate><header><h2>'+(isNew?'Ajouter un produit':'Modifier le produit')+'</h2><button type="button" class="cv-x" data-cv-close aria-label="Fermer">×</button></header>'
      +'<div class="cv-form"><label class="cv-upload"><input type="file" accept="image/*" data-file hidden><span class="cv-upload-preview" data-preview>'+(photo?'<img src="'+esc(photo)+'" alt="">':'<i>📷</i><b>Ajouter une photo</b><small>JPG, PNG ou WebP</small>')+'</span></label>'
      +'<div class="cv-fields"><label>Nom du produit<input name="name" required maxlength="120" value="'+esc(p.name||'')+'" placeholder="Ex. Entrecôte de bœuf"></label>'
      +'<div class="cv-row"><label>Catégorie<select name="category"><option value="">— Choisir —</option>'+CATS.map(function(c){return'<option'+(p.category===c?' selected':'')+'>'+esc(c)+'</option>'}).join('')+'</select></label>'
      +'<label>Prix (€)<input name="price" type="number" min="0" step="0.01" inputmode="decimal" value="'+(p.price!=null?esc(p.price):'')+'" placeholder="0,00"></label>'
      +'<label>Unité<input name="unit" list="cv-units" maxlength="30" value="'+esc(p.unit||'le kg')+'"><datalist id="cv-units">'+UNITS.map(function(u){return'<option value="'+esc(u)+'">'}).join('')+'</datalist></label></div>'
      +'<label>Description <span>facultatif</span><textarea name="description" rows="3" maxlength="300" placeholder="Origine, découpe, conseil de cuisson…">'+esc(p.description||'')+'</textarea></label>'
      +'<label class="cv-switch"><input type="checkbox" name="active"'+(p.active!==false?' checked':'')+'><span></span>Visible sur ma fiche publique et dans mes catalogues</label></div></div>'
      +'<p class="cv-error" data-error hidden></p><footer>'+(isNew?'':'<button type="button" class="ld-btn cv-danger-btn" data-delete>Supprimer</button>')+'<span></span><button type="button" class="ld-btn" data-cv-close>Annuler</button><button type="submit" class="ld-btn ld-btn--ok">'+(isNew?'Ajouter le produit':'Enregistrer')+'</button></footer></form>');
    var form=$('form',o),input=$('[data-file]',o),err=$('[data-error]',o);
    input.addEventListener('change',function(){file=input.files[0];if(file)$('[data-preview]',o).innerHTML='<img src="'+URL.createObjectURL(file)+'" alt="">'});
    if(!isNew)$('[data-delete]',o).addEventListener('click',function(){o.close();deleteProduct(p)});
    form.addEventListener('submit',async function(e){e.preventDefault();err.hidden=true;var f=new FormData(form),name=String(f.get('name')||'').trim();
      if(name.length<2){err.textContent='Indiquez le nom du produit (2 caractères minimum).';err.hidden=false;return}
      if(demoBlock())return;
      var btn=form.querySelector('[type=submit]');btn.disabled=true;btn.textContent='Enregistrement…';
      try{if(file)photo=await resizeUpload(file,'products');
        var priceV=String(f.get('price')||'').replace(',','.'),row={butcher_id:session.user.id,name:name,category:f.get('category')||null,price:priceV===''?null:Number(priceV),unit:String(f.get('unit')||'').trim()||null,description:String(f.get('description')||'').trim()||null,image_url:photo||null,active:f.get('active')==='on'};
        var r=isNew?await client.from('butcher_products').insert(row).select().single():await client.from('butcher_products').update(row).eq('id',p.id).select().single();
        if(r.error)throw r.error;
        if(isNew)products.unshift(r.data);else products=products.map(function(x){return x.id===p.id?r.data:x});
        o.close();refresh()}
      catch(ex){err.textContent='Enregistrement impossible : '+(ex.message||ex);err.hidden=false;btn.disabled=false;btn.textContent=isNew?'Ajouter le produit':'Enregistrer'}});
    $('[name=name]',o).focus()}

  async function deleteProduct(p){if(!confirm('Supprimer « '+p.name+' » ? Il sera aussi retiré de vos catalogues.'))return;if(demoBlock())return;
    var r=await client.from('butcher_products').delete().eq('id',p.id);if(r.error){alert('Suppression impossible : '+r.error.message);return}
    products=products.filter(function(x){return x.id!==p.id});refresh()}

  /* ---------- share sheet ---------- */
  async function shareSheet(opts){
    var o=overlay('cv-modal','<div class="cv-dialog cv-share"><header><h2>'+esc(opts.heading)+'</h2><button type="button" class="cv-x" data-cv-close aria-label="Fermer">×</button></header><div class="cv-share-img" data-img><div class="ld-loading"><i></i><i></i><i></i></div></div><div class="cv-share-btns" data-btns></div><p class="cv-share-note">'+esc(opts.note||'')+'</p></div>');
    var canvas=await opts.image(),blob=await new Promise(function(ok){canvas.toBlob(ok,'image/jpeg',.9)}),url=URL.createObjectURL(blob),fileName=CR.slug(opts.title)+'.jpg';
    $('[data-img]',o).innerHTML='<img src="'+url+'" alt="Aperçu du visuel">';
    var text=opts.text,link=opts.url,enc=encodeURIComponent,b=$('[data-btns]',o),file=new File([blob],fileName,{type:'image/jpeg'});
    var btns=[];
    if(navigator.share)btns.push(['native','📤 Partager…']);
    btns.push(['facebook','Facebook'],['whatsapp','WhatsApp'],['x','X (Twitter)'],['email','E-mail'],['copy','🔗 Copier le lien'],['download','⬇︎ Télécharger l’image (Instagram)']);
    b.innerHTML=btns.map(function(x){return'<button type="button" class="cv-share-btn cv-share-btn--'+x[0]+'" data-net="'+x[0]+'">'+x[1]+'</button>'}).join('');
    b.addEventListener('click',async function(e){var t=e.target.closest('[data-net]');if(!t)return;var n=t.dataset.net;
      if(n==='native'){try{var payload={title:opts.title,text:text,url:link};if(navigator.canShare&&navigator.canShare({files:[file]}))payload.files=[file];await navigator.share(payload)}catch(x){}return}
      if(n==='copy'){try{await navigator.clipboard.writeText(link);t.textContent='✓ Lien copié'}catch(x){prompt('Copiez ce lien :',link)}return}
      if(n==='download'){var a=document.createElement('a');a.href=url;a.download=fileName;a.click();return}
      var href=n==='facebook'?'https://www.facebook.com/sharer/sharer.php?u='+enc(link):n==='whatsapp'?'https://wa.me/?text='+enc(text+' '+link):n==='x'?'https://twitter.com/intent/tweet?text='+enc(text)+'&url='+enc(link):'mailto:?subject='+enc(opts.title)+'&body='+enc(text+'\n\n'+link);
      window.open(href,'_blank','noopener,width=640,height=600')})}
  function shareProduct(p){shareSheet({heading:'Partager ce produit',title:p.name,text:p.name+(p.price!=null?' — '+CR.price(p.price)+(p.unit?' '+p.unit:''):'')+' chez '+(shop.business_name||'votre boucherie'),url:shopUrl(),
    image:function(){return CR.productVisual(p,shop,(catalogues[0]&&catalogues[0].theme)||'bordeaux')},note:shop.published?'Le lien ouvre votre fiche publique.':'Publiez votre fiche boucherie pour que le lien mène à votre page.'})}

  /* ---------- Mes catalogues ---------- */
  function dataFor(c){var byId={};products.forEach(function(p){byId[p.id]=p});
    return{title:c.title,subtitle:c.subtitle,validity:c.validity,theme:c.theme,cover_image_url:c.cover_image_url,shop:shop,public_url:publicUrl(c),
      products:(c.product_ids||[]).map(function(id){return byId[id]}).filter(function(p){return p&&p.active!==false})}}
  function pageCount(c){var n=dataFor(c).products.length;return 2+Math.ceil(n/CR.PER_PAGE)}
  function renderCatalogues(){
    titleEl.textContent='Mes catalogues';subEl.textContent='Composez des catalogues à partir de vos produits, publiez-les et partagez-les.';
    actions.innerHTML='<button type="button" class="ld-btn ld-btn--ok" data-cv-new-catalogue>＋ Créer un catalogue</button>';
    if(!catalogues.length){body.innerHTML='<div class="cv-panel">'+emptyBox('📖','Aucun catalogue pour le moment',products.length?'Créez votre premier catalogue en sélectionnant vos produits.':'Ajoutez d’abord quelques produits, puis créez votre catalogue.','<button type="button" class="ld-btn ld-btn--ok" '+(products.length?'data-cv-new-catalogue>＋ Créer un catalogue':'data-cv-goto="catalogue">Ajouter des produits')+'</button>')+'</div>';return}
    body.innerHTML='<div class="cv-cat-grid">'+catalogues.map(function(c){var pub=c.status==='published';
      return'<article class="cv-catalogue"><button type="button" class="cv-cover" data-cv-preview="'+esc(c.id)+'" aria-label="Aperçu de '+esc(c.title)+'"><span class="cv-cover-img" data-cover="'+esc(c.id)+'"></span><i>Feuilleter</i></button>'
        +'<div class="cv-cat-info"><span class="ld-badge '+(pub?'ld-badge--ok':'ld-badge--wait')+'">'+(pub?'● Publié':'Brouillon')+'</span><h3>'+esc(c.title)+'</h3><small>'+(c.product_ids||[]).length+' produit'+((c.product_ids||[]).length>1?'s':'')+' · '+pageCount(c)+' pages · modifié le '+fmtDate(c.updated_at)+'</small></div>'
        +'<div class="cv-card-actions"><button type="button" data-cv-open="'+esc(c.id)+'">Modifier</button><button type="button" data-cv-pdf="'+esc(c.id)+'">PDF</button>'+(pub?'<button type="button" data-cv-share-cat="'+esc(c.id)+'">Partager</button>':'<button type="button" data-cv-preview="'+esc(c.id)+'">Aperçu</button>')+'</div></article>'}).join('')+'</div>';
    catalogues.forEach(async function(c){var slot=$('[data-cover="'+c.id+'"]',body);if(!slot)return;var cv=await CR.drawCoverOnly(dataFor(c));var small=document.createElement('canvas');small.width=310;small.height=438;small.getContext('2d').drawImage(cv,0,0,310,438);slot.appendChild(small)})}

  async function openReader(c){var data=dataFor(c),o=overlay('cv-reader-wrap','<div class="cv-reader" data-reader><div class="ld-loading"><i></i><i></i><i></i></div></div>');
    var pages=await CR.buildPages(data);
    reader=await window.CatalogueReader.mount($('[data-reader]',o),{pages:pages,title:c.title,subtitle:shop.business_name,onPdf:function(){CR.toPdf(data,pages)},onPrint:function(){CR.print(pages)},
      onShare:c.status==='published'?function(){shareCatalogue(c)}:null,onClose:function(){reader&&reader.destroy();o.close()}});
    var origClose=o.close;o.close=function(){reader&&reader.destroy();origClose()}}
  async function pdf(c,btn){var label=btn&&btn.textContent;if(btn){btn.disabled=true;btn.textContent='…'}try{await CR.toPdf(dataFor(c))}catch(e){alert('Le PDF n’a pas pu être créé.')}finally{if(btn){btn.disabled=false;btn.textContent=label}}}
  function shareCatalogue(c){shareSheet({heading:'Partager le catalogue',title:c.title,text:c.title+' — '+(shop.business_name||''),url:publicUrl(c),image:function(){return CR.drawCoverOnly(dataFor(c))},note:'Le lien ouvre le catalogue à feuilleter, accessible à tous.'})}

  function openEditor(c){
    c=c?JSON.parse(JSON.stringify(c)):{title:'',subtitle:'',validity:'',theme:'bordeaux',product_ids:products.filter(function(p){return p.active!==false}).map(function(p){return p.id}),status:'draft'};
    var isNew=!c.id,coverFile=null,dirty=false;
    var o=overlay('cv-editor-wrap','<div class="cv-editor"><header class="cv-ed-head"><button type="button" class="ld-btn" data-cv-close>← Retour</button><div><b data-ed-title>'+esc(c.title||'Nouveau catalogue')+'</b><span class="ld-badge '+(c.status==='published'?'ld-badge--ok':'ld-badge--wait')+'" data-ed-status>'+(c.status==='published'?'● Publié':'Brouillon')+'</span></div>'
      +'<div class="cv-ed-actions"><button type="button" class="ld-btn" data-ed-preview>Aperçu</button><button type="button" class="ld-btn" data-ed-pdf>PDF</button><button type="button" class="ld-btn" data-ed-save>Enregistrer</button><button type="button" class="ld-btn ld-btn--ok" data-ed-publish>'+(c.status==='published'?'Dépublier':'Publier')+'</button></div></header>'
      +'<div class="cv-ed-body"><div class="cv-ed-form">'
      +'<section class="cv-box"><h3>1. Informations</h3><label>Titre du catalogue<input data-f="title" maxlength="120" value="'+esc(c.title)+'" placeholder="Ex. Offres de la semaine"></label><label>Sous-titre <span>facultatif</span><input data-f="subtitle" maxlength="160" value="'+esc(c.subtitle||'')+'" placeholder="Ex. Viandes françaises sélectionnées par votre artisan"></label><label>Période de validité <span>facultatif</span><input data-f="validity" maxlength="120" value="'+esc(c.validity||'')+'" placeholder="Ex. Du 1er au 7 décembre"></label></section>'
      +'<section class="cv-box"><h3>2. Style</h3><div class="cv-themes">'+Object.keys(CR.THEMES).map(function(k){var t=CR.THEMES[k];return'<label class="cv-theme"><input type="radio" name="theme" value="'+k+'"'+(c.theme===k?' checked':'')+'><span style="--a:'+t.dark+';--b:'+t.accent+'"></span>'+esc(t.name)+'</label>'}).join('')+'</div>'
      +'<label class="cv-upload cv-upload--small"><input type="file" accept="image/*" data-cover-file hidden><span><b>Photo de couverture</b><small data-cover-label>'+(c.cover_image_url?'Photo personnalisée ✓ — cliquez pour changer':'Par défaut : la photo du premier produit')+'</small></span></label></section>'
      +'<section class="cv-box"><h3>3. Produits <small data-ed-count></small></h3><div class="cv-pick-tools"><label class="ld-search"><span aria-hidden="true">⌕</span><input type="search" data-pick-q placeholder="Rechercher…"></label><button type="button" class="ld-btn" data-pick-all>Tout</button><button type="button" class="ld-btn" data-pick-none>Aucun</button></div><div class="cv-pick" data-pick></div>'
      +'<h4>Ordre dans le catalogue</h4><ol class="cv-order" data-order></ol></section>'
      +(isNew?'':'<button type="button" class="cv-danger-link" data-ed-delete>Supprimer ce catalogue</button>')
      +'</div><aside class="cv-ed-preview"><div class="cv-ed-cover" data-ed-cover></div><p data-ed-pages></p><p class="cv-ed-link" data-ed-link></p></aside></div></div>');
    function field(n){return $('[data-f="'+n+'"]',o)}
    function selected(){return c.product_ids.map(function(id){return products.filter(function(p){return p.id===id})[0]}).filter(Boolean)}
    function renderPick(){var q=norm($('[data-pick-q]',o).value);
      $('[data-pick]',o).innerHTML=products.length?products.filter(function(p){return!q||norm(p.name+' '+(p.category||'')).indexOf(q)>-1}).map(function(p){var on=c.product_ids.indexOf(p.id)>-1;
        return'<label class="cv-pick-item'+(p.active===false?' is-hidden':'')+'"><input type="checkbox" data-pid="'+esc(p.id)+'"'+(on?' checked':'')+'><span class="cv-pick-thumb">'+(p.image_url?'<img src="'+esc(p.image_url)+'" alt="">':esc(initials(p.name)))+'</span><span><b>'+esc(p.name)+'</b><small>'+esc([p.category,p.price!=null?CR.price(p.price)+(p.unit?' '+p.unit:''):''].filter(Boolean).join(' · '))+(p.active===false?' · masqué':'')+'</small></span></label>'}).join(''):'<p class="ld-muted">Aucun produit. Ajoutez des produits dans « Mes produits ».</p>';
      var sel=selected();$('[data-order]',o).innerHTML=sel.length?sel.map(function(p,i){return'<li><span>'+(i+1)+'</span><b>'+esc(p.name)+'</b><button type="button" data-up="'+i+'" aria-label="Monter"'+(i?'':' disabled')+'>↑</button><button type="button" data-down="'+i+'" aria-label="Descendre"'+(i<sel.length-1?'':' disabled')+'>↓</button><button type="button" data-rm="'+esc(p.id)+'" aria-label="Retirer">×</button></li>'}).join(''):'<li class="ld-muted">Sélectionnez des produits ci-dessus.</li>';
      $('[data-ed-count]',o).textContent='('+sel.length+' sélectionné'+(sel.length>1?'s':'')+')';
      $('[data-ed-pages]',o).textContent=pageCount(c)+' pages · couverture, '+Math.ceil(dataFor(c).products.length/CR.PER_PAGE)+' page(s) produits, dos avec QR code';}
    var coverTimer;function renderCover(){clearTimeout(coverTimer);coverTimer=setTimeout(async function(){var cv=await CR.drawCoverOnly(dataFor(c));var box=$('[data-ed-cover]',o);box.innerHTML='';box.appendChild(cv)},250)}
    function link(){$('[data-ed-link]',o).innerHTML=c.status==='published'?'Lien public : <a href="'+esc(publicUrl(c))+'" target="_blank" rel="noopener">'+esc(publicUrl(c).replace(/^https?:\/\//,''))+'</a>':'Publiez le catalogue pour obtenir un lien public et l’afficher sur votre fiche.'}
    function sync(){c.title=field('title').value.trim();c.subtitle=field('subtitle').value.trim();c.validity=field('validity').value.trim();var t=$('[name=theme]:checked',o);c.theme=t?t.value:'bordeaux';$('[data-ed-title]',o).textContent=c.title||'Nouveau catalogue';dirty=true}
    o.addEventListener('input',function(e){if(e.target.matches('[data-f],[name=theme]')){sync();renderCover()}if(e.target.matches('[data-pick-q]'))renderPick()});
    o.addEventListener('change',function(e){var t=e.target;
      if(t.matches('[data-pid]')){var id=t.dataset.pid;if(t.checked){if(c.product_ids.indexOf(id)<0)c.product_ids.push(id)}else c.product_ids=c.product_ids.filter(function(x){return x!==id});dirty=true;renderPick();renderCover()}
      if(t.matches('[data-cover-file]')&&t.files[0]){coverFile=t.files[0];c.cover_image_url=URL.createObjectURL(coverFile);$('[data-cover-label]',o).textContent='Nouvelle photo ✓ — enregistrez pour la conserver';dirty=true;renderCover()}});
    o.addEventListener('click',async function(e){var t=e.target.closest('button');if(!t)return;var sel=c.product_ids;
      if(t.matches('[data-up]')){var i=+t.dataset.up;sel.splice(i-1,0,sel.splice(i,1)[0]);dirty=true;renderPick();renderCover()}
      else if(t.matches('[data-down]')){var j=+t.dataset.down;sel.splice(j+1,0,sel.splice(j,1)[0]);dirty=true;renderPick()}
      else if(t.matches('[data-rm]')){c.product_ids=sel.filter(function(x){return x!==t.dataset.rm});dirty=true;renderPick();renderCover()}
      else if(t.matches('[data-pick-all]')){c.product_ids=products.map(function(p){return p.id});dirty=true;renderPick();renderCover()}
      else if(t.matches('[data-pick-none]')){c.product_ids=[];dirty=true;renderPick();renderCover()}
      else if(t.matches('[data-ed-preview]')){sync();openReader(c)}
      else if(t.matches('[data-ed-pdf]')){sync();pdf(c,t)}
      else if(t.matches('[data-ed-save]')){sync();await save(t,c.status)}
      else if(t.matches('[data-ed-publish]')){sync();var to=c.status==='published'?'draft':'published';if(to==='published'&&!dataFor(c).products.length){alert('Ajoutez au moins un produit visible avant de publier.');return}await save(t,to)}
      else if(t.matches('[data-ed-delete]')){if(!confirm('Supprimer définitivement ce catalogue ?'))return;if(demoBlock())return;var r=await client.from('butcher_catalogues').delete().eq('id',c.id);if(r.error){alert(r.error.message);return}catalogues=catalogues.filter(function(x){return x.id!==c.id});o.close();refresh()}});
    async function save(btn,status){if(c.title.length<2){alert('Indiquez un titre (2 caractères minimum).');field('title').focus();return}if(demoBlock())return;
      var label=btn.textContent;btn.disabled=true;btn.textContent='…';
      try{if(coverFile){c.cover_image_url=await resizeUpload(coverFile,'catalogues');coverFile=null}
        var row={butcher_id:session.user.id,title:c.title,subtitle:c.subtitle||null,validity:c.validity||null,theme:c.theme,cover_image_url:c.cover_image_url||null,product_ids:c.product_ids,status:status};
        var r=c.id?await client.from('butcher_catalogues').update(row).eq('id',c.id).select().single():await client.from('butcher_catalogues').insert(row).select().single();
        if(r.error)throw r.error;var wasNew=!c.id;c=Object.assign(c,r.data);dirty=false;
        catalogues=wasNew?[r.data].concat(catalogues):catalogues.map(function(x){return x.id===c.id?r.data:x});
        var st=$('[data-ed-status]',o);st.textContent=c.status==='published'?'● Publié':'Brouillon';st.className='ld-badge '+(c.status==='published'?'ld-badge--ok':'ld-badge--wait');
        $('[data-ed-publish]',o).textContent=c.status==='published'?'Dépublier':'Publier';link();refresh(true);
        btn.textContent=status==='published'&&label==='Publier'?'✓ Publié':'✓ Enregistré';setTimeout(function(){btn.disabled=false;btn.textContent=btn.matches('[data-ed-publish]')?(c.status==='published'?'Dépublier':'Publier'):label},1400);
        if(status==='published'&&label==='Publier')shareCatalogue(c)}
      catch(ex){alert('Enregistrement impossible : '+(ex.message||ex));btn.disabled=false;btn.textContent=label}}
    var close=o.close;o.close=function(){if(dirty&&!demo&&!confirm('Des modifications ne sont pas enregistrées. Quitter quand même ?'))return;close()};
    renderPick();renderCover();link();field('title').focus()}

  /* ---------- wiring ---------- */
  function renderNotice(){if(demo){notice.innerHTML='<b>Mode démonstration.</b> Connectez-vous à votre compte boucherie pour créer vos produits et catalogues. <a href="/auth/">Se connecter</a>';notice.hidden=false}else notice.hidden=true}
  function refresh(keepEditor){var r=route();if(!r)return;renderNotice();if(r==='produits')renderProducts();else renderCatalogues();counts()}
  async function show(){var r=route();if(!r)return;if(!loaded){titleEl.textContent=r==='produits'?'Mes produits':'Mes catalogues';subEl.textContent='';actions.innerHTML='';body.innerHTML='<div class="ld-loading"><i></i><i></i><i></i></div>'}
    try{await load(false);refresh()}catch(e){body.innerHTML='<div class="cv-panel">'+emptyBox('!','Chargement impossible','Vérifiez votre connexion puis rechargez la page.'+(/column|relation|schema|does not exist/i.test(e.message||'')?' (La mise à jour de la base de données n’a pas encore été appliquée.)':''))+'</div>'}}
  view.addEventListener('input',function(e){if(e.target.matches('[data-cv-q]')){state.q=e.target.value;var pos=e.target.selectionStart;renderProducts();var i=$('[data-cv-q]',view);i.focus();try{i.setSelectionRange(pos,pos)}catch(x){}}});
  view.addEventListener('click',function(e){var t=e.target.closest('button');if(!t)return;var find=function(list,id){return list.filter(function(x){return String(x.id)===String(id)})[0]};
    if(t.matches('[data-cv-cat]')){state.cat=t.dataset.cvCat;renderProducts()}
    else if(t.matches('[data-cv-new-product]'))openProduct();
    else if(t.matches('[data-cv-edit]'))openProduct(find(products,t.dataset.cvEdit));
    else if(t.matches('[data-cv-share-product]'))shareProduct(find(products,t.dataset.cvShareProduct));
    else if(t.matches('[data-cv-delete-product]'))deleteProduct(find(products,t.dataset.cvDeleteProduct));
    else if(t.matches('[data-cv-new-catalogue]')){if(!products.length){alert('Ajoutez d’abord des produits.');return}openEditor()}
    else if(t.matches('[data-cv-open]'))openEditor(find(catalogues,t.dataset.cvOpen));
    else if(t.matches('[data-cv-preview]'))openReader(find(catalogues,t.dataset.cvPreview));
    else if(t.matches('[data-cv-pdf]'))pdf(find(catalogues,t.dataset.cvPdf),t);
    else if(t.matches('[data-cv-share-cat]'))shareCatalogue(find(catalogues,t.dataset.cvShareCat));
    else if(t.matches('[data-cv-goto]')&&window.dashboardNavigate)window.dashboardNavigate(t.dataset.cvGoto,false)});
  document.addEventListener('dashboard:route',function(){state.q='';if(route())show()});
  function init(){if(route())show()}
  if(client)client.auth.getSession().then(function(r){session=r.data.session;init()}).catch(init);else init();
})();
