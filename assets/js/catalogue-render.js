/* Catalogue digital — page renderer (canvas). Shared by the dashboard, the public reader, PDF and print. */
(function(){
  'use strict';
  var W=1240,H=1754,F='Outfit, "DM Sans", Arial, sans-serif',PER_PAGE=4;
  var THEMES={
    bordeaux:{name:'Bordeaux',dark:'#5e0f1a',main:'#9f2030',accent:'#9f2030',soft:'#f8eef0',paper:'#fffaf7'},
    noir:{name:'Noir & or',dark:'#141414',main:'#1f1f1f',accent:'#a8833a',soft:'#f5f0e6',paper:'#fffdf8'},
    foret:{name:'Vert forêt',dark:'#173a2a',main:'#2f6b4f',accent:'#2f6b4f',soft:'#eef5f0',paper:'#fbfdfb'}
  };
  var cache={};
  function loadImage(src){
    if(!src)return Promise.resolve(null);
    if(cache[src])return cache[src];
    cache[src]=new Promise(function(ok){var img=new Image();img.crossOrigin='anonymous';img.onload=function(){ok(img)};img.onerror=function(){ok(null)};img.src=src});
    return cache[src];
  }
  function fonts(){if(!document.fonts||!document.fonts.load)return Promise.resolve();return Promise.all([document.fonts.load('700 60px Outfit'),document.fonts.load('500 30px Outfit'),document.fonts.load('400 30px Outfit')]).catch(function(){})}
  function rr(x,X,Y,w,h,r){x.beginPath();x.moveTo(X+r,Y);x.arcTo(X+w,Y,X+w,Y+h,r);x.arcTo(X+w,Y+h,X,Y+h,r);x.arcTo(X,Y+h,X,Y,r);x.arcTo(X,Y,X+w,Y,r);x.closePath()}
  function cover(x,img,X,Y,w,h){var s=Math.max(w/img.width,h/img.height),sw=w/s,sh=h/s;x.drawImage(img,(img.width-sw)/2,(img.height-sh)/2,sw,sh,X,Y,w,h)}
  function lines(x,text,max,limit){var words=String(text||'').replace(/\s+([!?:;»€%])/g,' $1').split(/ +/),out=[],line='';
    words.forEach(function(w){var t=line?line+' '+w:w;if(x.measureText(t).width>max&&line){out.push(line);line=w}else line=t});if(line)out.push(line);
    if(limit&&out.length>limit){out=out.slice(0,limit);var l=out[limit-1];while(l.length&&x.measureText(l+'…').width>max)l=l.slice(0,-1);out[limit-1]=l.replace(/\s+$/,'')+'…'}return out}
  function price(v){return v==null||v===''?'':Number(v).toLocaleString('fr-FR',{style:'currency',currency:'EUR'})}
  function canvas(){var c=document.createElement('canvas');c.width=W;c.height=H;return c}
  function initials(name){return String(name||'?').split(/\s+/).filter(Boolean).slice(0,2).map(function(w){return w[0].toUpperCase()}).join('')}
  function addressLine(shop){return[shop.address,[shop.postal_code,shop.city].filter(Boolean).join(' ')].filter(Boolean).join(', ')}

  async function drawCover(data,t){
    var c=canvas(),x=c.getContext('2d'),shop=data.shop||{},firstPhoto=(data.products||[]).filter(function(p){return p.image_url})[0],
        img=await loadImage(data.cover_image_url||(firstPhoto&&firstPhoto.image_url)||'/assets/images/etal.jpg');
    x.fillStyle=t.dark;x.fillRect(0,0,W,H);
    if(img)cover(x,img,0,0,W,1180);
    var g=x.createLinearGradient(0,620,0,1200);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,t.dark);x.fillStyle=g;x.fillRect(0,600,W,600);
    x.fillStyle=t.main;x.fillRect(0,0,W,14);
    x.textAlign='left';x.fillStyle='rgba(255,255,255,.85)';x.font='600 32px '+F;x.fillText(String(shop.business_name||'').toUpperCase(),90,1210);
    x.fillStyle='#fff';x.font='700 104px '+F;var y=1320;lines(x,data.title||'Catalogue',W-180,2).forEach(function(l){x.fillText(l,90,y);y+=108});
    if(data.subtitle){x.font='400 42px '+F;x.fillStyle='rgba(255,255,255,.88)';lines(x,data.subtitle,W-180,2).forEach(function(l){x.fillText(l,90,y+4);y+=54})}
    if(data.validity){x.font='600 30px '+F;var vw=x.measureText(data.validity).width+64;y+=26;x.fillStyle='#fff';rr(x,90,y,vw,62,31);x.fill();x.fillStyle=t.dark;x.fillText(data.validity,122,y+41);y+=62}
    x.fillStyle='rgba(255,255,255,.7)';x.font='400 28px '+F;var a=addressLine(shop);if(a)x.fillText(a,90,H-90);
    if(shop.phone){x.textAlign='right';x.fillStyle='#fff';x.font='600 30px '+F;x.fillText(shop.phone,W-90,H-90)}
    return c}

  async function drawProducts(data,t,items,pageNo){
    var c=canvas(),x=c.getContext('2d'),shop=data.shop||{},M=70,gap=40,cw=(W-2*M-gap)/2,ch=690,top=200;
    x.fillStyle=t.paper;x.fillRect(0,0,W,H);
    x.fillStyle=t.main;x.fillRect(0,0,W,10);
    x.textAlign='left';x.fillStyle='#1b1b1b';x.font='700 34px '+F;x.fillText(shop.business_name||'',M,104);
    x.textAlign='right';x.fillStyle='#8a8a8a';x.font='500 28px '+F;x.fillText(lines(x,data.title||'',560,1)[0]||'',W-M,104);
    x.fillStyle='#e9e2dd';x.fillRect(M,140,W-2*M,2);
    var imgs=await Promise.all(items.map(function(p){return loadImage(p.image_url)}));
    items.forEach(function(p,i){
      var X=M+(i%2)*(cw+gap),Y=top+Math.floor(i/2)*(ch+gap),ph=380;
      x.save();x.shadowColor='rgba(60,30,20,.10)';x.shadowBlur=30;x.shadowOffsetY=10;x.fillStyle='#fff';rr(x,X,Y,cw,ch,28);x.fill();x.restore();
      x.save();x.beginPath();x.moveTo(X,Y+ph);x.lineTo(X,Y+28);x.arcTo(X,Y,X+28,Y,28);x.lineTo(X+cw-28,Y);x.arcTo(X+cw,Y,X+cw,Y+28,28);x.lineTo(X+cw,Y+ph);x.closePath();x.clip();
      if(imgs[i])cover(x,imgs[i],X,Y,cw,ph);else{x.fillStyle=t.soft;x.fillRect(X,Y,cw,ph);x.fillStyle=t.accent;x.font='700 90px '+F;x.textAlign='center';x.fillText(initials(p.name),X+cw/2,Y+ph/2+32)}
      x.restore();
      var tx=X+30,ty=Y+ph+52;x.textAlign='left';
      if(p.category){x.font='700 21px '+F;var tw=x.measureText(p.category.toUpperCase()).width+28;x.fillStyle=t.soft;rr(x,tx,ty-30,tw,40,20);x.fill();x.fillStyle=t.accent;x.fillText(p.category.toUpperCase(),tx+14,ty-3);ty+=52}
      x.fillStyle='#1b1b1b';x.font='700 38px '+F;lines(x,p.name,cw-60,2).forEach(function(l){x.fillText(l,tx,ty);ty+=44});
      if(p.description){x.fillStyle='#7a7a7a';x.font='400 25px '+F;lines(x,p.description,cw-60,2).forEach(function(l){x.fillText(l,tx,ty+4);ty+=32})}
      var pr=price(p.price);if(pr){x.fillStyle=t.accent;x.font='700 54px '+F;x.fillText(pr,tx,Y+ch-38);
        if(p.unit){var pw=x.measureText(pr).width;x.fillStyle='#8a8a8a';x.font='500 26px '+F;x.fillText(p.unit,tx+pw+12,Y+ch-40)}}
    });
    x.textAlign='center';x.fillStyle='#a3a3a3';x.font='400 22px '+F;x.fillText('Prix TTC · dans la limite des stocks disponibles',W/2,H-70);
    x.fillStyle='#1b1b1b';x.font='600 24px '+F;x.fillText(String(pageNo),W/2,H-36);
    return c}

  async function drawBack(data,t){
    var c=canvas(),x=c.getContext('2d'),shop=data.shop||{};
    x.fillStyle=t.soft;x.fillRect(0,0,W,H);x.fillStyle=t.main;x.fillRect(0,H-14,W,14);
    x.textAlign='center';x.fillStyle='#1b1b1b';x.font='700 70px '+F;x.fillText('Merci de votre visite',W/2,300);
    x.fillStyle=t.accent;x.font='700 46px '+F;x.fillText(shop.business_name||'',W/2,390);
    var y=470;x.fillStyle='#555';x.font='400 32px '+F;[shop.address,[shop.postal_code,shop.city].filter(Boolean).join(' ')].filter(Boolean).forEach(function(l){x.fillText(l,W/2,y);y+=46});
    if(shop.phone){x.fillStyle='#1b1b1b';x.font='700 44px '+F;x.fillText(shop.phone,W/2,y+30);y+=80}
    if(data.public_url&&window.QRCode){var holder=document.createElement('div');new window.QRCode(holder,{text:data.public_url,width:420,height:420,colorDark:'#171717',colorLight:'#ffffff',correctLevel:window.QRCode.CorrectLevel.M});
      var q=holder.querySelector('canvas');if(q){var qs=420,qx=(W-qs-80)/2,qy=y+70;x.fillStyle='#fff';rr(x,qx,qy,qs+80,qs+80,36);x.fill();x.drawImage(q,qx+40,qy+40,qs,qs);
        x.fillStyle='#555';x.font='500 30px '+F;x.fillText('Feuilletez ce catalogue en ligne',W/2,qy+qs+150)}}
    x.fillStyle='#9a9a9a';x.font='400 24px '+F;x.fillText('Catalogue réalisé avec Les Artisans Bouchers',W/2,H-70);
    return c}

  async function buildPages(data){
    await fonts();var t=THEMES[data.theme]||THEMES.bordeaux,products=data.products||[],pages=[await drawCover(data,t)];
    for(var i=0;i<products.length;i+=PER_PAGE)pages.push(await drawProducts(data,t,products.slice(i,i+PER_PAGE),pages.length+1));
    pages.push(await drawBack(data,t));return pages}

  function loadJsPdf(){if(window.jspdf)return Promise.resolve(window.jspdf);return new Promise(function(ok,ko){var s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';s.onload=function(){ok(window.jspdf)};s.onerror=ko;document.head.appendChild(s)})}
  function slug(s){return String(s||'catalogue').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'catalogue'}
  async function toPdf(data,pages){var lib=await loadJsPdf();pages=pages||await buildPages(data);var pdf=new lib.jsPDF({unit:'mm',format:'a4',orientation:'portrait',compress:true});
    pages.forEach(function(p,i){if(i)pdf.addPage('a4','portrait');pdf.addImage(p.toDataURL('image/jpeg',.9),'JPEG',0,0,210,297,undefined,'FAST')});pdf.save(slug(data.title)+'.pdf')}
  function print(pages){var f=document.createElement('iframe');f.style.cssText='position:fixed;right:0;bottom:0;width:0;height:0;border:0';document.body.appendChild(f);
    var doc=f.contentDocument;doc.open();doc.write('<!doctype html><html><head><style>@page{size:A4;margin:0}html,body{margin:0}img{display:block;width:210mm;height:297mm;page-break-after:always}</style></head><body>'+pages.map(function(p){return'<img src="'+p.toDataURL('image/jpeg',.92)+'">'}).join('')+'</body></html>');doc.close();
    var imgs=doc.images,n=imgs.length,done=0;function go(){setTimeout(function(){f.contentWindow.focus();f.contentWindow.print();setTimeout(function(){f.remove()},60000)},200)}
    if(!n)go();[].forEach.call(imgs,function(i){if(i.complete){if(++done===n)go()}else i.onload=i.onerror=function(){if(++done===n)go()}})}

  /* square visual for social media (1080x1080) */
  async function productVisual(p,shop,theme){await fonts();var t=THEMES[theme]||THEMES.bordeaux,S=1080,c=document.createElement('canvas');c.width=S;c.height=S;var x=c.getContext('2d'),img=await loadImage(p.image_url);
    x.fillStyle=t.dark;x.fillRect(0,0,S,S);if(img)cover(x,img,0,0,S,S);
    var g=x.createLinearGradient(0,S*.42,0,S);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,.85)');x.fillStyle=g;x.fillRect(0,0,S,S);
    x.textAlign='left';x.fillStyle='rgba(255,255,255,.85)';x.font='600 30px '+F;x.fillText(String((shop&&shop.business_name)||'').toUpperCase(),70,S-270);
    x.fillStyle='#fff';x.font='700 76px '+F;var y=S-185;var ls=lines(x,p.name,S-140,2);y-=(ls.length-1)*80;ls.forEach(function(l){x.fillText(l,70,y);y+=80});
    var pr=price(p.price);if(pr){var label=pr+(p.unit?' '+p.unit:'');x.font='700 44px '+F;var w=x.measureText(label).width+60;x.fillStyle=t.main==='#1f1f1f'?t.accent:t.main;rr(x,70,S-110,w,76,38);x.fill();x.fillStyle='#fff';x.fillText(label,100,S-58)}
    return c}

  window.CatalogueRender={THEMES:THEMES,PER_PAGE:PER_PAGE,buildPages:buildPages,drawCoverOnly:async function(data){await fonts();return drawCover(data,THEMES[data.theme]||THEMES.bordeaux)},toPdf:toPdf,print:print,productVisual:productVisual,slug:slug,price:price};
})();
