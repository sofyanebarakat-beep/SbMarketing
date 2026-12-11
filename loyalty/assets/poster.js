// Ready-to-print loyalty posters (PDF) in the SB Marketing style: navy, yellow stamps, cream paper.
// The preview and the PDF use the same drawing, at different sizes.
window.LoyaltyPoster=(function(){
  'use strict';
  var MODELS=[['color','Signature','Fond marine, touches jaunes'],['clean','Épuré','Fond clair, très lisible'],['card','Carte','Votre carte en vedette']];
  var SIZES=[['a4','A4','Vitrine, mur',210,297,300],['a3','A3','Grande vitrine',297,420,200],['a5','A5','Comptoir, caisse',148,210,300],['a6','A6','Table, présentoir',105,148,300],['square','10 × 10 cm','Autocollant',100,100,300],['mini','8,5 × 5,5 cm','Carte à distribuer',85,55,400],['round','Rond 8 cm','Sticker vitrine, comptoir',80,80,300],['sticker5','5 × 5 cm','Petit sticker',50,50,400]];
  var DARK='#111827',GOLD='#F1CA4B',CREAM='#FBF7EE',FONT='Inter,Arial,sans-serif';
  function lum(h){return[1,3,5].map(function(i){var c=parseInt(h.substr(i,2),16)/255;return c<=.03928?c/12.92:Math.pow((c+.055)/1.055,2.4)}).reduce(function(a,c,i){return a+c*[.2126,.7152,.0722][i]},0)}
  function contrast(a,b){var x=lum(a),y=lum(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
  function size(id){return SIZES.find(function(x){return x[0]===id})||SIZES[0]}

  function matrix(url){
    var q=new window.QRCode(document.createElement('div'),{text:url,width:64,height:64,correctLevel:window.QRCode.CorrectLevel.M})._oQRCode;
    return{n:q.getModuleCount(),dark:function(r,c){return q.isDark(r,c)}};
  }
  function loadLogo(src){
    return new Promise(function(ok){
      if(!/^https:/.test(src||''))return ok(null);
      var img=new Image();img.crossOrigin='anonymous';img.onload=function(){ok(img)};img.onerror=function(){ok(null)};img.src=src;
    });
  }
  // data: business, name, reward, required, color, logo, url, title
  async function prepare(data){
    var img=await loadLogo(data.logo);
    try{await Promise.all([document.fonts.load('800 40px Inter'),document.fonts.load('600 40px Inter')])}catch(x){}
    var color=/^#[0-9a-f]{6}$/i.test(data.color||'')?data.color:DARK,accent=/^#[0-9a-f]{6}$/i.test(data.accent||'')?data.accent:GOLD;
    // The yellow stays readable: on a light colour it becomes navy.
    if(contrast(accent,color)<1.8)accent=window.LoyaltyCard.ink(color)==='#ffffff'?'#ffffff':DARK;
    return Object.assign({},data,{img:img,qr:matrix(data.url),color:color,accent:accent});
  }

  // opts.bleed: extra margin in mm painted around the page for the printer (3 mm); opts.print: no screen-only effects.
  function draw(canvas,d,model,sizeId,ppmm,opts){
    opts=opts||{};
    var s=size(sizeId),W=Math.round(s[3]*ppmm),H=Math.round(s[4]*ppmm),bl=Math.round((opts.bleed||0)*ppmm);
    canvas.width=W+2*bl;canvas.height=H+2*bl;var g=canvas.getContext('2d');g.translate(bl,bl);
    var wide=W>H*1.2,square=!wide&&W>H*.9,u=wide?H/60:W/100,on=window.LoyaltyCard.ink(d.color),acc=d.accent||GOLD,accInk=window.LoyaltyCard.ink(acc),accent=on==='#ffffff'?d.color:DARK;
    g.textBaseline='alphabetic';

    function box(x,y,w,h,r,fill,stroke,line){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath();if(fill){g.fillStyle=fill;g.fill()}if(stroke){g.strokeStyle=stroke;g.lineWidth=line;g.stroke()}}
    // Breaks the text into lines and shrinks it until it fits.
    function fit(text,width,px,lines,weight){
      var words=String(text||'').trim().replace(/(\d)\s+([€%])/g,'$1\u00a0$2').split(/[ \n\t]+/),out; // keeps "5 €" together
      for(;;px*=.94){
        g.font=weight+' '+px+'px '+FONT;out=[''];
        words.forEach(function(w){var t=(out[out.length-1]+' '+w).trim();if(g.measureText(t).width<=width||!out[out.length-1])out[out.length-1]=t;else out.push(w)});
        if((out.length<=lines&&out.every(function(l){return g.measureText(l).width<=width}))||px<u)break;
      }
      return{lines:out,px:px,weight:weight,h:out.length*px*1.14};
    }
    function write(t,x,y,color,align){g.font=t.weight+' '+t.px+'px '+FONT;g.fillStyle=color;g.textAlign=align||'center';t.lines.forEach(function(l,i){g.fillText(l,x,y+t.px*.9+i*t.px*1.14)})}
    function qr(x,y,w,frame){
      box(x,y,w,w,w*.07,'#ffffff',frame,frame?u*.9:0);
      var n=d.qr.n,cell=Math.floor(w*.96/(n+8))||1,o=(w-cell*n)/2,x0=Math.round(x+o),y0=Math.round(y+o);g.fillStyle=DARK;
      for(var r=0;r<n;r++)for(var c=0;c<n;c++)if(d.qr.dark(r,c))g.fillRect(x0+c*cell,y0+r*cell,cell,cell);
    }
    // The logo on a white chip, or the shop's name when there is no logo.
    function brand(maxW,maxH,color,chip){
      if(!d.img){var t=fit(d.business,maxW,maxH*.5,2,800);return{w:maxW,h:t.h,draw:function(x,y,align){write(t,align==='left'?x:x+maxW/2,y,color,align)}}}
      var pad=chip?maxH*.12:0,k=Math.min((maxW-2*pad)/d.img.width,(maxH-2*pad)/d.img.height),w=d.img.width*k,h=d.img.height*k;
      return{w:w+2*pad,h:h+2*pad,draw:function(x,y,align){if(align!=='left')x+=(maxW-w-2*pad)/2;if(chip)box(x,y,w+2*pad,h+2*pad,maxH*.16,'#ffffff');g.drawImage(d.img,x+pad,y+pad,w,h)}};
    }
    function stamps(x,y,w,color,max){
      var n=Number(d.required)||10,cols=n<=6?n:n===8||n===16?4:n===12||n===18?6:5,rows=Math.ceil(n/cols),gap=w*.04,r=Math.min((w-gap*(cols-1))/cols,(max-gap*(rows-1))/rows),left=x+(w-(r*cols+gap*(cols-1)))/2;
      for(var i=0;i<n;i++){
        var cx=left+(i%cols)*(r+gap)+r/2,cy=y+Math.floor(i/cols)*(r+gap)+r/2;g.beginPath();g.arc(cx,cy,r*.46,0,7);
        if(i<3){g.fillStyle=acc;g.fill();star(cx,cy,r*.2,accInk)}else{g.save();g.setLineDash([r*.09,r*.07]);g.lineWidth=r*.035;g.strokeStyle=color;g.globalAlpha=.45;g.stroke();g.restore()}
      }
      return rows*r+(rows-1)*gap;
    }
    function star(cx,cy,R,color){g.beginPath();for(var k=0;k<10;k++){var a=-Math.PI/2+k*Math.PI/5,rr=k%2?R*.45:R;g.lineTo(cx+Math.cos(a)*rr,cy+Math.sin(a)*rr)}g.closePath();g.fillStyle=color;g.fill()}
    // Soft yellow light in a corner, like the card.
    function glow(x,y,r){var gr=g.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,'rgba(241,202,75,.28)');gr.addColorStop(1,'rgba(241,202,75,0)');g.fillStyle=gr;g.fillRect(-bl,-bl,W+2*bl,H+2*bl)}
    // Stacks the blocks from top to bottom and shares the free space between them.
    function stack(blocks,top,bottom){
      var used=blocks.reduce(function(a,b){return a+b.h},0),gap=Math.max(0,(bottom-top-used)/(blocks.length-1||1)),y=top;
      gap=Math.min(gap,u*9);y=top+(bottom-top-used-gap*(blocks.length-1))/2;
      blocks.forEach(function(b){b.draw(y);y+=b.h+gap});
    }
    function textBlock(text,px,lines,weight,color,width){var t=fit(text,width||W-u*16,px,lines,weight);return{h:t.h,draw:function(y){write(t,W/2,y,color)}}}

    var title=d.title||'Votre fidélité récompensée',note='Gratuit, sans application',scan='Scannez pour créer votre carte';
    var paper=model==='color'?d.color:CREAM,text=model==='color'?on:DARK,strong=model==='color'?acc:accent;
    g.fillStyle=paper;g.fillRect(-bl,-bl,W+2*bl,H+2*bl);
    if(model==='color'&&on==='#ffffff')glow(W,0,Math.max(W,H)*.7);

    if(wide){ // card to hand out: text on the left, QR code on the right
      var q=H-u*14,left=u*6,col=W-q-u*19;
      if(model==='card'){g.fillStyle=d.color;g.fillRect(-bl,-bl,col+u*9+bl,H+2*bl);text=strong=on}
      if(model==='clean'){g.fillStyle=acc;g.fillRect(-bl,-bl,u*2.2+bl,H+2*bl)}
      var b=brand(col,u*13,text,model!=='clean'),t1=fit(title,col,u*6.4,3,800),t2=fit(d.reward,col,u*4,2,600),t3=fit(note,col,u*2.9,1,600),total=b.h+t1.h+t2.h+t3.h,space=Math.min(u*4,(H-u*10-total)/3),y=(H-total-space*3)/2;
      b.draw(left,y,'left');y+=b.h+space;write(t1,left,y,strong,'left');y+=t1.h+space;write(t2,left,y,text,'left');y+=t2.h+space;write(t3,left,y,text,'left');
      qr(W-q-u*6,u*7,q,model==='clean'?acc:null);return;
    }

    // Round sticker: everything stays inside the circle (3 mm safe margin).
    if(sizeId==='round'){
      var rb=brand(u*52,u*12,text,model!=='clean');rb.draw((W-u*52)/2,u*12);
      qr((W-u*44)/2,u*28,u*44,acc);
      var rs=fit(scan,u*58,u*5.4,2,800);write(rs,W/2,u*76,model==='color'?acc:text);
      if(!opts.print){g.globalCompositeOperation='destination-in';g.beginPath();g.arc(W/2,H/2,W/2,0,7);g.fill();g.globalCompositeOperation='source-over'}
      return;
    }
    var blocks=[],topEdge=u*8,bottomEdge=H-u*8,qrW=square?u*47:u*49;
    function qrBlock(w){return{h:w,draw:function(y){qr((W-w)/2,y,w,model==='color'?acc:acc)}}}
    if(model==='card'){
      var cw=W-u*(square?16:20),pad=u*(square?4:6),inner=cw-2*pad,cb=brand(inner,u*(square?8:13),on,true),cn=fit(d.name,inner,u*(square?4.6:7),square?1:2,800),cr=fit(d.reward,inner,u*(square?3.4:4.4),square?1:2,600),sh=square?0:u*20;
      var ch=pad*2+cb.h+cn.h+cr.h+u*(square?2.5:5)+(sh?sh+u*3:0);
      blocks.push({h:ch,draw:function(y){
        var x=(W-cw)/2;g.save();g.shadowColor='rgba(7,17,13,.22)';g.shadowBlur=u*4;g.shadowOffsetY=u*1.6;box(x,y,cw,ch,u*4,d.color);g.restore();g.save();box(x,y,cw,ch,u*4);g.clip();var gr=g.createRadialGradient(x+cw,y,0,x+cw,y,cw*.8);gr.addColorStop(0,'rgba(241,202,75,.22)');gr.addColorStop(1,'rgba(241,202,75,0)');g.fillStyle=gr;g.fillRect(x,y,cw,ch);g.restore();
        y+=pad;cb.draw(x+pad,y,'left');y+=cb.h+u*(square?1.5:3);write(cn,x+pad,y,acc,'left');y+=cn.h+u*(square?1:2);write(cr,x+pad,y,on,'left');y+=cr.h+u*3;if(sh)stamps(x+pad,y,inner,on,sh);
      }});
      if(!square)blocks.push(textBlock(title,u*6.4,1,800,DARK));
      blocks.push(qrBlock(square?u*44:u*41));blocks.push(textBlock(square?scan:scan+'. '+note+'.',u*(square?3.8:3.6),1,600,DARK));
    }else{
      if(model==='clean'){g.fillStyle=d.color;g.fillRect(-bl,-bl,W+2*bl,u*(square?3:5)+bl);g.fillRect(-bl,H-u*(square?3:5),W+2*bl,u*(square?3:5)+bl);g.fillStyle=acc;g.fillRect(-bl,u*(square?3:5),W+2*bl,u*.8);g.fillRect(-bl,H-u*(square?3.8:5.8),W+2*bl,u*.8)}
      var bb=brand(u*(square?50:60),u*(square?11:19),text,model==='color');
      blocks.push({h:bb.h,draw:function(y){bb.draw((W-u*(square?50:60))/2,y)}});
      blocks.push(textBlock(title,u*(square?6.4:9.8),square?1:2,800,strong));
      if(!square){
        var rt=fit(d.reward,W-u*32,u*5,2,700),rh=rt.h+u*5;
        blocks.push({h:rh,draw:function(y){g.font='700 '+rt.px+'px '+FONT;var w=Math.max.apply(null,rt.lines.map(function(l){return g.measureText(l).width}))+u*12;box((W-w)/2,y,w,rh,Math.min(rh/2,u*5),model==='color'?acc:d.color);write(rt,W/2,y+u*2.5,model==='color'?accInk:(on==='#ffffff'?acc:on))}});
      }
      blocks.push(qrBlock(qrW));
      blocks.push(textBlock(square?d.reward:scan,u*(square?4.2:5),1,800,model==='color'?acc:text));
      if(!square)blocks.push(textBlock(note+(d.img?' · '+d.business:''),u*3.4,1,600,text));
    }
    stack(blocks,topEdge,bottomEdge);
  }

  function library(){
    if(window.jspdf)return Promise.resolve(window.jspdf);
    return new Promise(function(ok,no){var s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';s.onload=function(){ok(window.jspdf)};s.onerror=function(){s.remove();no(new Error('connexion interrompue'))};document.head.appendChild(s)});
  }
  // One page for each size.
  async function pdf(d,model,ids,filename){
    var lib=await library(),doc=null;
    ids.forEach(function(id){
      var s=size(id),format=[s[3],s[4]],way=s[3]>s[4]?'landscape':'portrait',c=document.createElement('canvas');
      draw(c,d,model,id,s[5]/25.4,{print:true});
      if(doc)doc.addPage(format,way);else doc=new lib.jsPDF({unit:'mm',format:format,orientation:way,compress:true});
      doc.addImage(c.toDataURL('image/jpeg',.94),'JPEG',0,0,s[3],s[4]);c.width=c.height=0;
    });
    doc.save(filename);
  }
  // ---- Print-ready PDF for a printer: CMYK, 3 mm bleed, crop marks, trim and bleed boxes. ----
  function pdfLib(){
    if(window.PDFLib)return Promise.resolve(window.PDFLib);
    return new Promise(function(ok,no){var s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js';s.onload=function(){ok(window.PDFLib)};s.onerror=function(){s.remove();no(new Error('connexion interrompue'))};document.head.appendChild(s)});
  }
  // Screen colours to CMYK (black generation: neutral greys and black text print with black ink only).
  function toCmyk(px){
    var out=new Uint8Array(px.length);
    for(var i=0;i<px.length;i+=4){
      var r=px[i]/255,gr=px[i+1]/255,b=px[i+2]/255,k=1-Math.max(r,gr,b);
      if(k>=.999){out[i+3]=255;continue}
      out[i]=Math.round((1-r-k)/(1-k)*255);out[i+1]=Math.round((1-gr-k)/(1-k)*255);out[i+2]=Math.round((1-b-k)/(1-k)*255);out[i+3]=Math.round(k*255);
    }
    return out;
  }
  var BLEED=3,MARKS=10;
  async function printPdf(d,model,ids,filename){
    var L=await pdfLib(),doc=await L.PDFDocument.create(),font=await doc.embedFont(L.StandardFonts.Helvetica),MM=72/25.4,REG=L.cmyk(1,1,1,1);
    doc.setTitle('Affiche fidélité · '+(d.business||''));doc.setCreator('SB Marketing');doc.setProducer('SB Marketing');
    for(var n=0;n<ids.length;n++){
      var id=ids[n],s=size(id),c=document.createElement('canvas');
      draw(c,d,model,id,s[5]/25.4,{bleed:BLEED,print:true});
      var w=c.width,h=c.height,cmyk=toCmyk(c.getContext('2d').getImageData(0,0,w,h).data);c.width=c.height=0;
      var ref=doc.context.register(doc.context.flateStream(cmyk,{Type:'XObject',Subtype:'Image',Width:w,Height:h,ColorSpace:'DeviceCMYK',BitsPerComponent:8}));cmyk=null;
      var tw=s[3]*MM,th=s[4]*MM,b=BLEED*MM,m=MARKS*MM,page=doc.addPage([tw+2*b+2*m,th+2*b+2*m]),pw=page.getWidth(),ph=page.getHeight();
      var im=page.node.newXObject('Poster',ref);
      page.pushOperators(L.pushGraphicsState(),L.concatTransformationMatrix(tw+2*b,0,0,th+2*b,m,m),L.drawObject(im),L.popGraphicsState());
      page.setBleedBox(m,m,tw+2*b,th+2*b);page.setTrimBox(m+b,m+b,tw,th);page.setArtBox(m+b,m+b,tw,th);
      // Crop marks at the trim corners, outside the bleed.
      var x0=m+b,y0=m+b,x1=x0+tw,y1=y0+th,gap=b+2,line={thickness:.25,color:REG};
      [[x0,y0],[x1,y0],[x0,y1],[x1,y1]].forEach(function(p){
        var left=p[0]===x0,bottom=p[1]===y0;
        page.drawLine(Object.assign({start:{x:left?p[0]-gap:p[0]+gap,y:p[1]},end:{x:left?2:pw-2,y:p[1]}},line));
        page.drawLine(Object.assign({start:{x:p[0],y:bottom?p[1]-gap:p[1]+gap},end:{x:p[0],y:bottom?2:ph-2}},line));
      });
      var slug=(d.business||'')+'  ·  '+s[1]+' ('+s[3]+' x '+s[4]+' mm)  ·  CMYK  ·  fonds perdus '+BLEED+' mm  ·  SB Marketing',fs=Math.min(6,(pw-x0-4)*6/font.widthOfTextAtSize(slug,6));
      page.drawText(slug,{x:x0,y:Math.max(3,m-b-12),size:fs,font:font,color:L.cmyk(0,0,0,1)});
      // Round sticker: the cutting line, as the "CutContour" spot colour used by sticker printers.
      if(id==='round'){
        var fn=doc.context.register(doc.context.obj({FunctionType:2,Domain:[0,1],C0:[0,0,0,0],C1:[0,1,0,0],N:1}));
        var cs=doc.context.register(doc.context.obj([L.PDFName.of('Separation'),L.PDFName.of('CutContour'),L.PDFName.of('DeviceCMYK'),fn]));
        var res=page.node.normalizedEntries().Resources,dict=res.lookup(L.PDFName.of('ColorSpace'));
        if(!dict){dict=doc.context.obj({});res.set(L.PDFName.of('ColorSpace'),dict)}
        dict.set(L.PDFName.of('CutContour'),cs);
        var cx=x0+tw/2,cy=y0+th/2,r=tw/2,k=.5523*r,O=L.PDFOperator,N=L.PDFOperatorNames;
        page.pushOperators(L.pushGraphicsState(),O.of(N.StrokingColorspace,[L.PDFName.of('CutContour')]),O.of(N.StrokingColorN,[L.PDFNumber.of(1)]),L.setLineWidth(.5),
          L.moveTo(cx+r,cy),L.appendBezierCurve(cx+r,cy+k,cx+k,cy+r,cx,cy+r),L.appendBezierCurve(cx-k,cy+r,cx-r,cy+k,cx-r,cy),
          L.appendBezierCurve(cx-r,cy-k,cx-k,cy-r,cx,cy-r),L.appendBezierCurve(cx+k,cy-r,cx+r,cy-k,cx+r,cy),L.closePath(),L.stroke(),L.popGraphicsState());
      }
      await new Promise(function(ok){setTimeout(ok,0)}); // lets the page breathe between large formats
    }
    var bytes=await doc.save({useObjectStreams:false}),a=document.createElement('a'),url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
    a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url)},4000);
  }
  return{MODELS:MODELS,SIZES:SIZES,prepare:prepare,draw:draw,pdf:pdf,printPdf:printPdf,BLEED:BLEED};
})();
