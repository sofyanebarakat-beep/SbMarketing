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
    var slider = new window.Splide(logoLoop, options);
    if (window.splide && window.splide.Extensions) slider.mount(window.splide.Extensions);
    else slider.mount();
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

  function initMotion() {
    showFadeContent();
    initLogoLoop();
    initIndustrySlider();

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
      var targets = section.querySelectorAll("h2, h3, .b2b-home-product-item, .case-study-card, .swiper-slide, .article-card, .primary-big-button");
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

    window.ScrollTrigger.refresh();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initMotion);
  else initMotion();
}());
