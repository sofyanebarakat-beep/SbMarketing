/* REVIVE — cinematic hero (GSAP + ScrollTrigger)
 * 1. Intro timeline (autoplay): dark → logo → headlights → dirty bodywork → copy.
 * 2. Ambient camera drift + pointer parallax.
 * 3. Pinned, scrubbed scroll timeline with labelled slots for the upcoming
 *    cleaning animations (foam / rinse / dry / shine) — not implemented yet.
 *    Public handle: window.REVIVE = { intro, scrollTl, addStep }.
 */
(function () {
  "use strict";
  if (!window.gsap || !window.ScrollTrigger) return;
  gsap.registerPlugin(ScrollTrigger);

  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return gsap.utils.toArray(s); };
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var camera = $("#camera");
  var carSvg = $(".car__svg");
  var logo = $("#logo");
  var letters = $$(".logo__mark span");
  var leds = $$("#headlights .led");
  var drls = $$("#headlights .drl");
  var blooms = $$(".bloom");
  var pools = $$(".pool");
  var lightbars = $$(".lightbar");
  var titleLines = $$(".hero__title .line > span");

  gsap.set(".car", { xPercent: -50, yPercent: -50, x: 0, y: 0 });

  // Logo starts in the centre of the screen, larger, then settles at the top.
  function logoCentreOffset() {
    var r = logo.getBoundingClientRect();
    return window.innerHeight / 2 - (r.top + r.height / 2);
  }

  /* ---------------- 1. Intro ---------------- */
  var intro = gsap.timeline({ paused: true, defaults: { ease: "power2.out" } });

  intro
    .set(logo, { y: logoCentreOffset, scale: 1.9 })
    .addLabel("logo", 0.6)
    .fromTo(letters,
      { opacity: 0, filter: "blur(12px)", y: 8 },
      { opacity: 1, filter: "blur(0px)", y: 0, duration: 1.4, stagger: 0.12, ease: "power3.out" }, "logo")
    .to(".logo__sub", { opacity: 1, duration: 1.1 }, "logo+=1.1")
    .to(logo, { y: 0, scale: 1, duration: 1.4, ease: "power3.inOut" }, "logo+=2.4")

    // Headlights: two short flickers then steady on
    .addLabel("lights", "logo+=3.1")
    .to(drls, { opacity: 1, duration: 0.05 }, "lights")
    .to(drls, { opacity: 0.1, duration: 0.06 }, "lights+=0.09")
    .to(drls, { opacity: 1, duration: 0.05 }, "lights+=0.22")
    .to(drls, { opacity: 0.2, duration: 0.05 }, "lights+=0.3")
    .to(drls, { opacity: 1, duration: 0.25 }, "lights+=0.42")
    .to(leds, { opacity: 0.9, duration: 0.5 }, "lights+=0.5")
    .to(blooms, { opacity: 0.55, duration: 0.8 }, "lights+=0.45")
    .to(pools, { opacity: 0.22, duration: 1.8, ease: "power1.inOut" }, "lights+=0.55")

    // Studio wakes up and the dirty bodywork is slowly revealed
    .addLabel("reveal", "lights+=1.2")
    .to(".studio", { opacity: 1, duration: 2.6, ease: "power1.inOut" }, "reveal")
    .to(lightbars, { opacity: 1, duration: 0.12, stagger: { each: 0.14, from: "center" } }, "reveal+=0.2")
    .to(carSvg, { filter: "brightness(1)", duration: 3.2, ease: "power1.inOut" }, "reveal")
    .to("#dirt", { opacity: 1, duration: 3.4, ease: "power1.inOut" }, "reveal+=0.6")
    .fromTo("#sweep", { attr: { x: -260 } }, { attr: { x: 1180 }, duration: 2.6, ease: "power2.inOut" }, "reveal+=1.2")
    .to(".car__reflection", { opacity: 1, duration: 2 }, "reveal+=1.4")

    // Copy
    .addLabel("copy", "reveal+=2.6")
    .to(titleLines, { y: "0%", duration: 1.3, stagger: 0.14, ease: "power4.out" }, "copy")
    .to("#location", { opacity: 1, duration: 1 }, "copy+=0.7")
    .to("#scrollCue", { opacity: 1, duration: 1 }, "copy+=1.1");

  /* ---------------- 2. Camera ---------------- */
  var drift;
  if (!reduced) {
    // slow push-in during the intro, then a gentle breathing drift
    gsap.fromTo(camera, { scale: 1.08 }, { scale: 1, duration: 9, ease: "power2.out" });
    drift = gsap.to(camera, {
      x: "+=10", y: "-=6", rotation: 0.25,
      duration: 7, ease: "sine.inOut", yoyo: true, repeat: -1, delay: 2
    });

    if (window.matchMedia("(pointer: fine)").matches) {
      var px = gsap.quickTo(".car", "xPercent", { duration: 1.6, ease: "power3.out" });
      var ry = gsap.quickTo(".studio", "x", { duration: 2, ease: "power3.out" });
      window.addEventListener("pointermove", function (e) {
        var nx = e.clientX / window.innerWidth - 0.5;
        px(-50 + nx * -1.4);
        ry(nx * 18);
      }, { passive: true });
    }
  }

  /* ---------------- 3. Pinned scroll timeline ---------------- */
  var steps = $$("#steps li");
  var scrollTl = gsap.timeline({
    defaults: { ease: "none" },
    scrollTrigger: {
      trigger: "#hero",
      start: "top top",
      end: function () { return "+=" + window.innerHeight * 4; },
      pin: true,
      scrub: 1,
      anticipatePin: 1,
      invalidateOnRefresh: true,
      onUpdate: function (self) {
        // If the visitor scrolls during the intro, jump to its end state.
        if (self.progress > 0.01 && intro.progress() < 1) intro.progress(1);
        var label = scrollTl.currentLabel();
        steps.forEach(function (li) { li.classList.toggle("is-active", li.dataset.step === label); });
      }
    }
  });

  // Opening move: copy leaves, camera moves closer to the bodywork.
  scrollTl
    .addLabel("intro-out")
    .to(".hero__copy", { opacity: 0, y: -40, duration: 0.6 }, "intro-out")
    .to("#scrollCue", { opacity: 0, duration: 0.3 }, "intro-out")
    .to(".car", { scale: 1.18, yPercent: -44, duration: 1 }, "intro-out")
    .to("#steps", { opacity: 1, duration: 0.3 }, "intro-out+=0.5");

  // Empty, labelled slots — one unit each — for the cleaning phases.
  // Fill later with e.g. REVIVE.addStep("foam", tl => tl.to(...)).
  ["foam", "rinse", "dry", "shine"].forEach(function (name) {
    scrollTl.addLabel(name).to({}, { duration: 1 });
  });

  function addStep(name, build) {
    var sub = gsap.timeline();
    build(sub);
    scrollTl.add(sub, name);
    ScrollTrigger.refresh();
    return sub;
  }

  /* ---------------- Start ---------------- */
  function start() {
    if (reduced) { intro.progress(1); return; }
    intro.play(0);
  }
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(start);
  } else {
    window.addEventListener("load", start);
  }

  window.REVIVE = { intro: intro, scrollTl: scrollTl, addStep: addStep, drift: drift };
})();
