(function () {
  "use strict";

  function showFadeContent() {
    document.querySelectorAll("[data-fade-on-load]").forEach(function (element) {
      var delay = Number(element.getAttribute("data-fade-delay") || 0) * 1000;
      window.setTimeout(function () {
        element.style.visibility = "visible";
        element.style.opacity = "1";
      }, delay);
    });
  }

  function initLogoLoop() {
    var logoLoop = document.querySelector("#looping-logo");
    if (!logoLoop || !window.Splide || logoLoop.classList.contains("is-initialized")) return;
    var options = {
      type: "loop",
      autoWidth: true,
      drag: "free",
      arrows: false,
      pagination: false,
      gap: "16px",
      autoScroll: { speed: 0.8, pauseOnHover: false },
      breakpoints: { 580: { gap: "0px" } }
    };
    var images = Array.from(logoLoop.querySelectorAll("img"));
    var loads = images.map(function (image) {
      if (image.complete) return image.naturalWidth ? Promise.resolve() : Promise.reject(new Error("Could not load logo: " + image.src));
      return new Promise(function (resolve, reject) {
        image.addEventListener("load", resolve, { once: true });
        image.addEventListener("error", function () { reject(new Error("Could not load logo: " + image.src)); }, { once: true });
      });
    });
    Promise.allSettled(loads).then(function (results) {
      results.forEach(function (result) {
        if (result.status === "rejected") console.error(result.reason);
      });
      var slider = new window.Splide(logoLoop, options);
      if (window.splide && window.splide.Extensions) slider.mount(window.splide.Extensions);
      else slider.mount();
    });
  }

  function initIndustrySlider() {
    var industry = document.querySelector("#industry-swiper");
    if (!industry || !window.Swiper || industry.swiper) return;
    new window.Swiper(industry, {
      spaceBetween: 24,
      speed: 1000,
      navigation: { nextEl: "#industry-next", prevEl: "#industry-prev" },
      breakpoints: { 0: { slidesPerView: 1.4 }, 768: { slidesPerView: 2.5 }, 992: { slidesPerView: 4 } }
    });
  }

  function initAccordions() {
    document.querySelectorAll(".accordion-holder").forEach(function (holder) {
      var items = holder.querySelectorAll(".accordion-item");
      items.forEach(function (item, index) {
        var trigger = item.querySelector(".accordion-trigger");
        var content = item.querySelector(".accordion-content");
        if (!trigger || !content) return;
        var open = index === 0;
        trigger.classList.toggle("active", open);
        trigger.setAttribute("aria-expanded", String(open));
        content.style.height = open ? "auto" : "0px";
        content.style.opacity = open ? "1" : "0";
        content.style.overflow = "hidden";
        trigger.addEventListener("click", function (event) {
          event.preventDefault();
          event.stopImmediatePropagation();
          items.forEach(function (candidate) {
            var candidateTrigger = candidate.querySelector(".accordion-trigger");
            var candidateContent = candidate.querySelector(".accordion-content");
            var selected = candidate === item && candidateTrigger.getAttribute("aria-expanded") !== "true";
            candidateTrigger.classList.toggle("active", selected);
            candidateTrigger.setAttribute("aria-expanded", String(selected));
            if (window.gsap) window.gsap.to(candidateContent, { height: selected ? "auto" : 0, opacity: selected ? 1 : 0, duration: 0.35, ease: "power2.out" });
            else { candidateContent.style.height = selected ? "auto" : "0px"; candidateContent.style.opacity = selected ? "1" : "0"; }
          });
        });
      });
    });
  }

  function initMotion() {
    showFadeContent();
    initLogoLoop();
    initIndustrySlider();
    initAccordions();

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!window.gsap || !window.ScrollTrigger) return;

    var gsap = window.gsap;
    gsap.registerPlugin(window.ScrollTrigger);

    var hero = document.querySelector(".b2b-home-hero-section");
    if (hero) {
      var heroTimeline = gsap.timeline({ defaults: { ease: "power3.out" } });
      heroTimeline
        .from(hero.querySelectorAll("h1, h2"), { y: 80, opacity: 0, duration: 1.1, stagger: 0.16 })
        .fromTo(hero.querySelectorAll(".primary-big-button"), { y: 28, opacity: 0 }, { y: 0, opacity: 1, duration: 0.7 }, "-=0.5")
        .from(hero.querySelectorAll("img, video"), { scale: 1.08, opacity: 0, duration: 1.1 }, "-=0.65");
    }

    document.querySelectorAll("#main-wrapper > section:not(.b2b-home-hero-section)").forEach(function (section) {
      var targets = Array.from(section.querySelectorAll("h2, h3, .b2b-home-product-item, .case-study-card, .swiper-slide, .article-card, .primary-big-button"))
        .filter(function (target) { return !target.matches(".a2a-card > h3"); });
      if (!targets.length) targets = [section];
      gsap.from(targets, {
        scrollTrigger: { trigger: section, start: "top 82%", once: true },
        y: 64,
        opacity: 0,
        duration: 0.9,
        stagger: 0.08,
        ease: "power3.out"
      });
    });

    document.querySelectorAll(".cover-image, .b2b-home-security-image, .case-card-image-3-desktop").forEach(function (image) {
      gsap.fromTo(image, { yPercent: -4, scale: 1.04 }, {
        yPercent: 5,
        scale: 1,
        ease: "none",
        scrollTrigger: { trigger: image, start: "top bottom", end: "bottom top", scrub: 0.8 }
      });
    });

    var prefooterPhone = document.querySelector(".b2b-prefooter-image");
    if (prefooterPhone) {
      gsap.fromTo(prefooterPhone, { yPercent: 100, rotate: -7 }, {
        yPercent: 0,
        rotate: 0,
        ease: "power3.out",
        scrollTrigger: { trigger: prefooterPhone, start: "top 92%", end: "top 55%", scrub: 0.7 }
      });
    }

    document.querySelectorAll(".circle-arrow-button, .primary-big-button").forEach(function (button) {
      button.addEventListener("mouseenter", function () { gsap.to(button, { scale: 1.04, duration: 0.25 }); });
      button.addEventListener("mouseleave", function () { gsap.to(button, { scale: 1, duration: 0.25 }); });
    });

    document.querySelectorAll("[scrub-each-word]").forEach(function (heading) {
      if (!window.SplitType) return;
      var split = new window.SplitType(heading, { types: "words" });
      gsap.fromTo(split.words, { opacity: 0.16 }, {
        opacity: 1,
        stagger: 0.08,
        ease: "none",
        scrollTrigger: { trigger: heading, start: "top 82%", end: "bottom 42%", scrub: true }
      });
    });

    window.ScrollTrigger.refresh();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initMotion);
  else initMotion();
}());
