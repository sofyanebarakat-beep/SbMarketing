// Hero video on the loyalty landing pages (FR, EN, ES, IT, DE). Only the picture loads with
// the page: YouTube is contacted when the visitor clicks play, and Stop removes
// the player and brings the picture back.
(function () {
  "use strict";
  var holder = document.querySelector("[data-video-id]");
  if (!holder) return;

  var texts = {
    fr: { play: "Voir la vidéo", stop: "Arrêter", stopLabel: "Arrêter la vidéo", title: "Présentation de la carte de fidélité digitale SB Marketing" },
    en: { play: "Watch the video", stop: "Stop", stopLabel: "Stop the video", title: "SB Marketing digital loyalty card presentation" },
    es: { play: "Ver el vídeo", stop: "Detener", stopLabel: "Detener el vídeo", title: "Presentación de la tarjeta de fidelización digital de SB Marketing" },
    it: { play: "Guarda il video", stop: "Ferma", stopLabel: "Ferma il video", title: "Presentazione della carta fedeltà digitale di SB Marketing" },
    de: { play: "Video ansehen", stop: "Stoppen", stopLabel: "Video stoppen", title: "Vorstellung der digitalen Kundenkarte von SB Marketing" }
  };
  var text = texts[(document.documentElement.lang || "fr").toLowerCase().slice(0, 2)] || texts.en;
  var player = null;

  function button(className, icon, label) {
    var element = document.createElement("button");
    element.type = "button";
    element.className = "hero-video-button " + className;
    element.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + icon + '"/></svg>';
    element.append(label);
    return element;
  }

  var play = button("hero-video-button--play", "M7 4v16l13-8z", text.play);
  var stop = button("hero-video-button--stop", "M6 6h12v12H6z", text.stop);
  stop.setAttribute("aria-label", text.stopLabel);
  stop.hidden = true;

  play.addEventListener("click", function () {
    player = document.createElement("iframe");
    player.src = "https://www.youtube-nocookie.com/embed/" + holder.dataset.videoId + "?autoplay=1&rel=0&playsinline=1&iv_load_policy=3";
    player.title = text.title;
    player.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    player.referrerPolicy = "strict-origin-when-cross-origin";
    holder.insertBefore(player, stop);
    play.hidden = true;
    stop.hidden = false;
    stop.focus({ preventScroll: true });
  });

  stop.addEventListener("click", function () {
    player.remove();
    player = null;
    stop.hidden = true;
    play.hidden = false;
    play.focus({ preventScroll: true });
  });

  holder.append(play, stop);
}());
