(function(){
  'use strict';
  var config=window.BUTCHER_SUPABASE,form=document.querySelector('[data-admin-login-form]'),message=document.querySelector('[data-admin-login-message]');
  if(!config||!window.supabase){message.textContent='Le service de connexion est momentanément indisponible.';return}
  var db=window.supabase.createClient(config.url,config.key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
  function show(text){message.textContent=text||''}
  function busy(on){var button=form.querySelector('[type="submit"]');button.disabled=on;button.textContent=on?'Vérification…':'Accéder au tableau de bord'}
  async function isAdmin(){var result=await db.rpc('is_platform_admin');return !result.error&&result.data===true}
  document.querySelector('[data-password-toggle]').addEventListener('click',function(){var input=form.elements.password,visible=input.type==='text';input.type=visible?'password':'text';this.textContent=visible?'Afficher':'Masquer';this.setAttribute('aria-label',visible?'Afficher le mot de passe':'Masquer le mot de passe')});
  form.addEventListener('submit',async function(event){
    event.preventDefault();show('');busy(true);
    try{
      var values=new FormData(form),result=await db.auth.signInWithPassword({email:String(values.get('email')).trim(),password:String(values.get('password'))});
      if(result.error)throw result.error;
      if(!await isAdmin()){await db.auth.signOut();show('Ce compte ne dispose pas des droits super administrateur.');busy(false);return}
      location.replace('/admin/');
    }catch(error){show(/invalid login credentials/i.test(error.message||'')?'Adresse e-mail ou mot de passe incorrect.':'Connexion impossible. Veuillez réessayer.');busy(false)}
  });
  if(new URLSearchParams(location.search).get('error')==='forbidden')show('Ce compte ne dispose pas des droits super administrateur.');
  db.auth.getSession().then(async function(result){if(result.data.session&&await isAdmin())location.replace('/admin/')});
})();
