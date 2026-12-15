// Home page hero: Stamup card animation (GSAP). The four petals open one by one, each with its word,
// then the name and tagline appear. Loops, and only plays while the card is on screen.
(function () {
  "use strict";
  var card = document.querySelector("[data-stamup-card]"), gsap = window.gsap;
  if (!card || !gsap || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  var petals = card.querySelectorAll(".stamup-card__logo path"), rings = card.querySelectorAll(".stamup-card__logo circle");
  var step = card.querySelector(".stamup-card__step"), name = card.querySelector(".stamup-card__name"), tagline = card.querySelector(".stamup-card__tagline");
  var words = card.getAttribute("data-steps").split("|");
  var origins = ["76 57", "84 57", "76 64", "84 64"], turns = [-16, 16, 14, -14];

  petals.forEach(function (petal, i) { gsap.set(petal, { opacity: 0, scale: 0.12, rotation: turns[i], svgOrigin: origins[i] }); });
  gsap.set(rings, { opacity: 0, scale: 0.45, svgOrigin: "80 60" });
  gsap.set([name, tagline], { opacity: 0, y: 10 });

  var tl = gsap.timeline({ paused: true, repeat: -1, repeatDelay: 0.3 });
  function ripple(at) {
    rings.forEach(function (ring, i) {
      tl.fromTo(ring, { opacity: 0.4 - i * 0.15, scale: 0.45 }, { opacity: 0, scale: 2.35 + i * 0.45, duration: 1.1, ease: "power2.out", immediateRender: false }, at + i * 0.15);
    });
  }
  petals.forEach(function (petal, i) {
    var at = i * 1.3;
    tl.to(petal, { opacity: 1, scale: 1, rotation: 0, duration: 1.05, ease: "elastic.out(1, 0.58)" }, at);
    ripple(at + 0.05);
    tl.call(function () { step.textContent = words[i]; }, null, at + 0.01);
    tl.fromTo(step, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.3, ease: "power2.out", immediateRender: false }, at + 0.05);
    tl.to(step, { opacity: 0, y: -6, duration: 0.25, ease: "power2.in" }, at + 1);
  });
  ripple(5.2);
  tl.to(name, { opacity: 1, y: 0, duration: 0.7, ease: "power3.out" }, 5.25);
  tl.to(tagline, { opacity: 1, y: 0, duration: 0.7, ease: "power2.out" }, 5.7);
  tl.to([petals, name, tagline], { opacity: 0, duration: 0.5, ease: "power1.in" }, 11.5);

  if (!("IntersectionObserver" in window)) { tl.play(); return; }
  new IntersectionObserver(function (entries) {
    entries[entries.length - 1].isIntersecting ? tl.play() : tl.pause();
  }, { threshold: 0.25 }).observe(card);
})();
