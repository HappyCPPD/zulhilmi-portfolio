// The catch minigame from the duck fishing stall, with the numbers from SceneFishing.cpp.
// The duck in the picture is the C++ game itself, rendered at 16 steps of the reel.
(function () {
  "use strict";
  var game = document.getElementById("fishingGame");
  if (!game) return;
  var ui = {};
  game.querySelectorAll("[data-ui]").forEach(function (e) { ui[e.dataset.ui] = e; });
  var STEPS = 16, DT = 1 / 60, DUCKS = ["small", "medium", "big"];
  var g = ui.view.getContext("2d"), frames = [], shown = -1;
  var on = false, hold = false, size = 0, score = 0, raf = 0, last = 0, left = 0, seen = false;
  var bar, duck, target, wait, reel, need;

  function load() {
    if (frames.length) return;
    for (var i = 0; i < STEPS; i++) {
      var im = new Image();
      im.onload = function () { if (this === frames[Math.max(0, shown)]) { shown = -1; paint(0); } };
      im.src = "images/duck/" + (i < 10 ? "0" : "") + i + ".webp"; frames.push(im);
    }
  }
  function paint(k) {
    var i = Math.max(0, Math.min(STEPS - 1, Math.round(k * (STEPS - 1))));
    if (i === shown || !frames[i] || !frames[i].complete || !frames[i].naturalWidth) return;
    shown = i; g.drawImage(frames[i], 0, 0, ui.view.width, ui.view.height);
  }
  function meter() {
    // positions on the original 400 wide track
    ui.bar.style.left = (40 + bar) / 4 + "%"; ui.duck.style.left = (40 + duck) / 4 + "%";
    ui.fill.style.transform = "scaleY(" + Math.max(0, Math.min(1, reel / need)) + ")";
    ui.bar.classList.toggle("is-on", over());
  }
  function over() { return Math.abs(bar - duck) < (90 + 15) / 2; }

  function cast() {
    load(); on = true; hold = false; bar = 0; duck = 0; target = 0; wait = 0; reel = 20; need = (size + 1) * 30 + 50;
    game.dataset.on = ""; ui.say.textContent = "Reeling in a " + DUCKS[size] + " duck. Hold to move right, let go to move left.";
    ui.go.textContent = "Hold to reel"; meter(); wake();
  }
  function end(caught) {
    on = false; hold = false; delete game.dataset.on;
    if (caught) {
      score += size + 1; ui.score.textContent = score; paint(1);
      ui.say.textContent = "You caught the " + DUCKS[size] + " duck. " + (size < 2 ? "The next one is harder." : "That was the biggest one.");
      size = Math.min(2, size + 1); if (window.Moon) window.Moon.light("duck");
      ui.go.textContent = "Cast again";
    } else { paint(0); ui.say.textContent = "It got away. Keep the green bar over the yellow line."; ui.go.textContent = "Try again"; }
    ready = performance.now() + 500;
  }
  function step() {
    bar = Math.max(0, Math.min(300, bar + (hold ? 200 : -200) * DT));
    if ((wait += DT) > Math.floor((size + 1) / 4) + 1.75) { wait = 0; target = Math.floor(Math.random() * 321); }
    duck += (target - duck) * .25;
    reel += (over() ? 15 : -10) * DT;
    if (reel >= need) end(true); else if (reel <= 0) end(false);
  }
  function tick(t) {
    raf = 0;
    if (!on || !seen || document.hidden) return;
    left += Math.min(.1, (t - last) / 1000); last = t;
    while (left >= DT && on) { step(); left -= DT; }
    if (on) { meter(); paint(reel / need); }
    raf = requestAnimationFrame(tick);
  }
  function wake() { if (!raf && on && seen) { last = performance.now(); left = 0; raf = requestAnimationFrame(tick); } }

  var ready = 0;
  function press() { if (on) hold = true; else if (performance.now() > ready) { cast(); hold = true; } }
  function release() { hold = false; }
  var played = false;   // the press that ends a catch shouldn't also start the next one
  ui.scene.addEventListener("click", function () { if (!on && !played && performance.now() > ready) cast(); played = false; });
  [ui.go, ui.scene].forEach(function (el) {
    el.addEventListener("pointerdown", function (e) {
      if (e.button) return;
      played = on;
      if (el === ui.scene && !on) return;   // a swipe over the picture should scroll the page
      el.setPointerCapture(e.pointerId); press();
    });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach(function (n) { el.addEventListener(n, release); });
    el.addEventListener("contextmenu", function (e) { if (on) e.preventDefault(); });
  });
  ui.go.addEventListener("keydown", function (e) { if ((e.key === " " || e.key === "Enter") && !e.repeat) press(); if (e.key === " " || e.key === "Enter") e.preventDefault(); });
  ui.go.addEventListener("keyup", release);
  ui.go.addEventListener("blur", release);

  new IntersectionObserver(function (e) { seen = e[0].isIntersecting; if (seen) load(); wake(); }, { rootMargin: "300px 0px" }).observe(game);
  document.addEventListener("visibilitychange", wake);
})();
