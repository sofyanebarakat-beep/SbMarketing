window.BUTCHER_SUPABASE={
  url:'https://juoyoqcmpqkcwsdtanhv.supabase.co',
  key:'sb_publishable_Wn1V8FZCZ1C05UdtYopqvA_K5PpKPEN'
};
/* Super admin "open as client": the client session lives only in this tab's sessionStorage,
   so the admin's own session (localStorage) in other tabs is untouched. */
(function(){
  'use strict';
  var FLAG='lab-admin-as',KEY='sb-juoyoqcmpqkcwsdtanhv-auth-token';
  try{
    var m=location.hash.match(/^#admin-as=([A-Za-z0-9_-]+)$/);
    if(m){
      var raw=m[1].replace(/-/g,'+').replace(/_/g,'/');while(raw.length%4)raw+='=';
      var data=JSON.parse(decodeURIComponent(escape(atob(raw))));
      sessionStorage.setItem(KEY,JSON.stringify(data.session));
      sessionStorage.setItem(FLAG,data.name||'client');
      history.replaceState(null,'',location.pathname+location.search);
    }
  }catch(e){}
  var name=null;try{name=sessionStorage.getItem(FLAG)}catch(e){}
  if(!name||!window.supabase||!window.supabase.createClient)return;
  window.BUTCHER_ADMIN_AS=name;
  var create=window.supabase.createClient;
  window.supabase.createClient=function(url,key,opts){
    opts=opts||{};opts.auth=Object.assign({},opts.auth,{storage:window.sessionStorage,storageKey:KEY});
    var c=create.call(this,url,key,opts),out=c.auth.signOut.bind(c.auth);
    c.auth.signOut=function(){try{sessionStorage.removeItem(FLAG)}catch(e){}return out({scope:'local'})};
    return c;
  };
  function quit(){try{sessionStorage.removeItem(FLAG);sessionStorage.removeItem(KEY)}catch(e){}window.close();setTimeout(function(){location.href='/admin/#boucheries'},150)}
  document.addEventListener('DOMContentLoaded',function(){
    var bar=document.createElement('div');bar.className='admin-as-bar';bar.setAttribute('role','status');
    bar.innerHTML='<span><b>Mode super admin</b> · vous modifiez le compte de <b></b></span><button type="button">Quitter</button>';
    bar.querySelector('b+b').textContent=name;bar.querySelector('button').onclick=quit;
    var st=document.createElement('style');st.textContent='.admin-as-bar{position:sticky;top:0;z-index:9999;display:flex;align-items:center;justify-content:center;gap:14px;padding:8px 14px;background:#1d1d1f;color:#fff;font:500 13px/1.3 system-ui,sans-serif}.admin-as-bar b{color:#ffb4bd}.admin-as-bar b:first-child{color:#fff}.admin-as-bar button{border:0;border-radius:99px;padding:5px 14px;background:#b51f2e;color:#fff;font:600 12px system-ui,sans-serif;cursor:pointer}';
    document.head.appendChild(st);document.body.insertBefore(bar,document.body.firstChild);
  });
})();
