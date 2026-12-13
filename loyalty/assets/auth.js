(function () {
  'use strict';
  var config = window.SB_SUPABASE;
  var form = document.querySelector('[data-login-form]');
  var message = document.querySelector('[data-message]');
  var regForm = document.querySelector('[data-register-form]');
  var regMessage = document.querySelector('[data-register-message]');

  // Tab switcher: Connexion / Inscrire mon commerce
  var tabs = document.querySelectorAll('[data-auth-tab]');
  var panes = document.querySelectorAll('[data-auth-pane]');
  function setTab(name) {
    tabs.forEach(function (t) { t.setAttribute('aria-selected', String(t.dataset.authTab === name)); });
    panes.forEach(function (p) { p.hidden = p.dataset.authPane !== name; });
  }
  tabs.forEach(function (t) {
    t.addEventListener('click', function () { setTab(t.dataset.authTab); });
  });
  if (location.hash === '#register') setTab('register');

  if (!config || !window.supabase) {
    if (message) message.textContent = 'Configuration indisponible.';
    return;
  }

  var client = window.supabase.createClient(config.url, config.key, {
    auth: { persistSession: true, detectSessionInUrl: true },
  });

  function show(el, text, ok) {
    if (!el) return;
    el.textContent = text;
    el.style.color = ok ? '#15803D' : '';
  }

  async function enter() {
    var role = await client.rpc('is_platform_admin');
    location.replace(role.data === true ? '/loyalty/admin/' : '/loyalty/dashboard/');
  }

  client.auth.getSession().then(function (result) {
    if (result.data && result.data.session) enter();
  });

  if (form) {
    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      var button = form.querySelector('[type=submit]');
      var data = new FormData(form);
      button.disabled = true;
      button.textContent = 'Connexion…';
      show(message, '');
      var result = await client.auth.signInWithPassword({
        email: String(data.get('email')).trim(),
        password: String(data.get('password')),
      });
      if (result.error) {
        show(message, 'E-mail ou mot de passe incorrect.');
        button.disabled = false;
        button.textContent = 'Accéder à mon espace';
        return;
      }
      enter();
    });
  }

  var resetBtn = document.querySelector('[data-reset]');
  if (resetBtn && form) {
    resetBtn.addEventListener('click', async function () {
      var email = form.elements.email.value.trim();
      if (!email) {
        show(message, 'Saisissez d’abord votre adresse e-mail.');
        form.elements.email.focus();
        return;
      }
      resetBtn.disabled = true;
      var result = await client.auth.resetPasswordForEmail(email, {
        redirectTo: location.origin + '/loyalty/',
      });
      resetBtn.disabled = false;
      show(
        message,
        result.error
          ? 'Impossible d’envoyer le lien pour le moment.'
          : 'Lien de réinitialisation envoyé par e-mail.',
        !result.error
      );
    });
  }

  if (regForm) {
    regForm.addEventListener('submit', async function (event) {
      event.preventDefault();
      var button = regForm.querySelector('[type=submit]');
      var data = new FormData(regForm);
      button.disabled = true;
      button.textContent = 'Envoi en cours…';
      show(regMessage, '');
      var isNative = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
      var res = await client.from('loyalty_access_leads').insert({
        business_name: String(data.get('business_name') || '').trim(),
        full_name: String(data.get('full_name') || '').trim(),
        email: String(data.get('email') || '').trim().toLowerCase(),
        phone: String(data.get('phone') || '').trim(),
        location: String(data.get('location') || '').trim(),
        language: 'fr',
        status: 'new',
        source: isNative ? 'mobile_app_register' : 'web_login_register',
      });
      button.disabled = false;
      button.textContent = 'Demander mon accès';
      if (res.error) {
        show(regMessage, 'Impossible d’envoyer la demande : ' + res.error.message);
        return;
      }
      regForm.reset();
      show(
        regMessage,
        'Demande envoyée ✓ L’équipe Stamup vous contacte rapidement pour ouvrir votre espace.',
        true
      );
    });
  }
})();
