// Capacitor native bridge for Stamup Business (Android & iOS).
// Handles StatusBar, SplashScreen, Android hardware back button, Keyboard and external links.
(function () {
  'use strict';
  var cap = window.Capacitor;
  if (!cap || !cap.isNativePlatform || !cap.isNativePlatform()) return;
  var Plugins = cap.Plugins || {};

  // 1. StatusBar & SplashScreen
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
  });

  // 2. Android hardware back button
  if (Plugins.App) {
    Plugins.App.addListener('backButton', function (info) {
      // Close open quick-actions drawer or mobile sidebar first
      var drawer = document.querySelector('.sbx-drawer[aria-hidden="false"]');
      if (drawer) {
        var closeBtn = document.querySelector('[data-quick-close]');
        if (closeBtn) { closeBtn.click(); return; }
      }
      if (document.body.classList.contains('menu-open')) {
        var menuBtn = document.querySelector('[data-menu]');
        if (menuBtn) { menuBtn.click(); return; }
      }
      // Close any open <details> dropdown
      var openDetails = document.querySelector('details[open]');
      if (openDetails) { openDetails.removeAttribute('open'); return; }

      // If on a non-overview dashboard tab, return to overview before exiting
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

  // 3. Scroll focused input into view when native keyboard opens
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

  // 4. Open external / marketing links outside the WebView via Capacitor Browser
  document.addEventListener('click', function (ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
    if (!a) return;
    var href = a.getAttribute('href') || '';
    if (!href || href.charAt(0) === '#') return;
    if (/^(mailto:|tel:)/i.test(href)) return;

    // Marketing links on localhost -> open stamup.sbmarketing.fr in external browser
    if (href.indexOf('/carte-fidelite-digitale') === 0 || href.indexOf('/en/') === 0) {
      ev.preventDefault();
      var target = 'https://stamup.sbmarketing.fr' + (href === '/carte-fidelite-digitale/' ? '/' : href);
      if (Plugins.Browser) Plugins.Browser.open({ url: target }).catch(function () { window.open(target, '_blank'); });
      else window.open(target, '_blank');
      return;
    }

    // External https links -> open in Capacitor Browser
    if (/^https?:\/\//i.test(href) && href.indexOf(location.origin) !== 0) {
      ev.preventDefault();
      if (Plugins.Browser) Plugins.Browser.open({ url: href }).catch(function () { window.open(href, '_blank'); });
      else window.open(href, '_blank');
    }
  }, true);
})();
