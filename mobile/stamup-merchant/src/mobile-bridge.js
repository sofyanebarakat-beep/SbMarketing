// Capacitor native bridge for Stamup Business (Android & iOS).
// Handles StatusBar, SplashScreen, Self-hosted OTA Live Updates (with "Update ready" toast),
// Native Merchant Push Alerts (FCM / APNs), Android back button, Keyboard and external links.
(function () {
  'use strict';
  var BUNDLE_VERSION = '__STAMUP_BUNDLE_VERSION__';
  window.__STAMUP_BUNDLE_VERSION__ = BUNDLE_VERSION;

  var cap = window.Capacitor;
  if (!cap || !cap.isNativePlatform || !cap.isNativePlatform()) return;
  var Plugins = cap.Plugins || {};
  var platform = cap.getPlatform ? cap.getPlatform() : 'android';
  var OTA_MANIFEST = 'https://stamup.sbmarketing.fr/app-update/latest.json';
  var otaChecking = false;
  var pushRegistered = false;

  // 1. StatusBar, SplashScreen & OTA Live Updates
  if (Plugins.CapacitorUpdater) {
    // Always tell the native updater this bundle booted cleanly (prevents automatic rollback).
    try { Plugins.CapacitorUpdater.notifyAppReady().catch(function () {}); } catch (e) {}
  }

  function showUpdateToast(bundleId, version) {
    if (document.getElementById('stamup-ota-toast')) return;
    var bar = document.createElement('div');
    bar.id = 'stamup-ota-toast';
    bar.className = 'stamup-ota-toast';
    bar.setAttribute('role', 'status');
    bar.innerHTML = '<span>Nouvelle version disponible</span><button type="button">Actualiser</button>';
    bar.querySelector('button').onclick = function () {
      this.disabled = true;
      this.textContent = '…';
      if (Plugins.CapacitorUpdater && Plugins.CapacitorUpdater.set) {
        Plugins.CapacitorUpdater.set({ id: bundleId }).catch(function () { location.reload(); });
      } else {
        location.reload();
      }
    };
    document.body.appendChild(bar);
  }

  function checkOtaUpdate() {
    if (!Plugins.CapacitorUpdater || otaChecking) return;
    otaChecking = true;
    fetch(OTA_MANIFEST + '?t=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (meta) {
        if (!meta || !meta.version || !meta.url) return;
        var current = localStorage.getItem('stamup_ota_version') || BUNDLE_VERSION;
        if (meta.version === current || meta.version === BUNDLE_VERSION) return;
        return Plugins.CapacitorUpdater.download({ url: meta.url, version: meta.version })
          .then(function (bundle) {
            if (!bundle || !bundle.id) return;
            localStorage.setItem('stamup_ota_version', meta.version);
            if (Plugins.CapacitorUpdater.next) {
              Plugins.CapacitorUpdater.next({ id: bundle.id }).catch(function () {});
            }
            showUpdateToast(bundle.id, meta.version);
          });
      })
      .catch(function () {})
      .finally(function () { otaChecking = false; });
  }

  // 2. Native Merchant Push Alerts (FCM / APNs)
  function getSupabase() {
    if (!window.SB_SUPABASE || !window.supabase) return null;
    if (!window.__stamupNativeDb) {
      window.__stamupNativeDb = window.supabase.createClient(window.SB_SUPABASE.url, window.SB_SUPABASE.key, {
        auth: { persistSession: true, detectSessionInUrl: false },
      });
    }
    return window.__stamupNativeDb;
  }

  async function saveDeviceToken(token) {
    try {
      var db = getSupabase();
      if (!db || !token) return false;
      var s = await db.auth.getSession();
      if (!s.data || !s.data.session) return false;
      var res = await db.rpc('register_my_merchant_device', { p_platform: platform, p_token: token });
      if (!res.error) {
        localStorage.setItem('stamup_push_token', token);
        return true;
      }
    } catch (e) {}
    return false;
  }

  async function registerPush() {
    if (!Plugins.PushNotifications) return { ok: false, reason: 'plugin_missing' };
    if (pushRegistered) return { ok: true };
    try {
      var perm = await Plugins.PushNotifications.checkPermissions();
      if (perm.receive === 'prompt' || perm.receive === 'prompt-with-rationale') {
        perm = await Plugins.PushNotifications.requestPermissions();
      }
      if (perm.receive !== 'granted') return { ok: false, reason: 'denied' };

      pushRegistered = true;
      Plugins.PushNotifications.addListener('registration', function (t) {
        if (t && t.value) saveDeviceToken(t.value);
      });
      Plugins.PushNotifications.addListener('pushNotificationActionPerformed', function (action) {
        var route = action && action.notification && action.notification.data && action.notification.data.route;
        if (route && route.charAt(0) === '#') {
          if (location.pathname.indexOf('/loyalty/dashboard') === 0) location.hash = route;
          else location.href = '/loyalty/dashboard/' + route;
        }
      });
      await Plugins.PushNotifications.register();
      return { ok: true };
    } catch (e) {
      pushRegistered = false;
      return { ok: false, reason: 'error' };
    }
  }

  async function sendTestAlert() {
    var db = getSupabase();
    if (!db) return { ok: false, error: 'offline' };
    var r = await db.functions.invoke('loyalty-merchant-push', { body: { action: 'test' } });
    if (r.error) return { ok: false, error: r.error.message || 'failed' };
    return r.data || { ok: true };
  }

  window.StamupMobile = {
    isNative: true,
    platform: platform,
    version: BUNDLE_VERSION,
    registerPush: registerPush,
    sendTestAlert: sendTestAlert,
    checkOtaUpdate: checkOtaUpdate,
  };

  if (Plugins.StatusBar) {
    try {
      Plugins.StatusBar.setBackgroundColor({ color: '#171717' }).catch(function () {});
      Plugins.StatusBar.setStyle({ style: 'DARK' }).catch(function () {});
    } catch (e) {}
  }
  window.addEventListener('load', function () {
    if (Plugins.SplashScreen) {
      Plugins.SplashScreen.hide().catch(function () {});
    }
    setTimeout(checkOtaUpdate, 2500);
    // Register native merchant push once signed in on the dashboard
    if (location.pathname.indexOf('/loyalty/dashboard') === 0) {
      setTimeout(registerPush, 1500);
    }
  });
  if (Plugins.App) {
    Plugins.App.addListener('appStateChange', function (state) {
      if (state && state.isActive) checkOtaUpdate();
    });
  }

  // 3. Android hardware back button
  if (Plugins.App) {
    Plugins.App.addListener('backButton', function (info) {
      var drawer = document.querySelector('.sbx-drawer[aria-hidden="false"]');
      if (drawer) {
        var closeBtn = document.querySelector('[data-quick-close]');
        if (closeBtn) { closeBtn.click(); return; }
      }
      if (document.body.classList.contains('menu-open')) {
        var menuBtn = document.querySelector('[data-menu]');
        if (menuBtn) { menuBtn.click(); return; }
      }
      var openDetails = document.querySelector('details[open]');
      if (openDetails) { openDetails.removeAttribute('open'); return; }

      if (location.pathname.indexOf('/loyalty/dashboard') === 0) {
        if (location.hash && location.hash !== '#overview') {
          if (info && info.canGoBack) history.back();
          else location.hash = 'overview';
          return;
        }
      }
      if (info && info.canGoBack && location.pathname !== '/loyalty/' && location.pathname !== '/loyalty/index.html') {
        history.back();
      } else {
        Plugins.App.exitApp();
      }
    });
  }

  // 4. Scroll focused input into view when native keyboard opens
  if (Plugins.Keyboard) {
    try {
      Plugins.Keyboard.addListener('keyboardDidShow', function () {
        var el = document.activeElement;
        if (el && typeof el.scrollIntoView === 'function') {
          setTimeout(function () { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 80);
        }
      });
    } catch (e) {}
  }

  // 5. Open external / marketing links outside the WebView via Capacitor Browser
  document.addEventListener('click', function (ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
    if (!a) return;
    var href = a.getAttribute('href') || '';
    if (!href || href.charAt(0) === '#') return;
    if (/^(mailto:|tel:)/i.test(href)) return;

    if (href.indexOf('/carte-fidelite-digitale') === 0 || href.indexOf('/en/') === 0) {
      ev.preventDefault();
      var target = 'https://stamup.sbmarketing.fr' + (href === '/carte-fidelite-digitale/' ? '/' : href);
      if (Plugins.Browser) Plugins.Browser.open({ url: target }).catch(function () { window.open(target, '_blank'); });
      else window.open(target, '_blank');
      return;
    }

    if (/^https?:\/\//i.test(href) && href.indexOf(location.origin) !== 0) {
      ev.preventDefault();
      if (Plugins.Browser) Plugins.Browser.open({ url: href }).catch(function () { window.open(href, '_blank'); });
      else window.open(href, '_blank');
    }
  }, true);
})();
