(function(){
  'use strict';
  var config=window.SB_SUPABASE,form=document.querySelector('[data-login-form]'),message=document.querySelector('[data-message]');
  if(!config||!window.supabase){message.textContent='Configuration indisponible.';return}
  var client=window.supabase.createClient(config.url,config.key,{auth:{persistSession:true,detectSessionInUrl:true}});
  function show(text,ok){message.textContent=text;message.style.color=ok?'#287c48':''}
  async function enter(){var role=await client.rpc('is_platform_admin');location.replace(role.data===true?'/loyalty/admin/':'/loyalty/dashboard/')}
  client.auth.getSession().then(function(result){if(result.data.session)enter()});
  form.addEventListener('submit',async function(event){event.preventDefault();var button=form.querySelector('[type=submit]'),data=new FormData(form);button.disabled=true;button.textContent='Connexion…';show('');var result=await client.auth.signInWithPassword({email:String(data.get('email')).trim(),password:String(data.get('password'))});if(result.error){show('E-mail ou mot de passe incorrect.');button.disabled=false;button.textContent='Accéder à mon espace';return}enter()});
  document.querySelector('[data-reset]').addEventListener('click',async function(){var email=form.elements.email.value.trim();if(!email){show('Saisissez d’abord votre adresse e-mail.');form.elements.email.focus();return}this.disabled=true;var result=await client.auth.resetPasswordForEmail(email,{redirectTo:location.origin+'/loyalty/'});this.disabled=false;show(result.error?'Impossible d’envoyer le lien pour le moment.':'Lien de réinitialisation envoyé par e-mail.',!result.error)});
}());
