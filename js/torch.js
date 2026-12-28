// The horror room: two renders of the same view, torch off and torch on.
(function () {
  "use strict";
  var room = document.getElementById("horror");
  if (!room) return;
  var view = room.querySelector(".room"), lit = room.querySelector(".room-lit"), gift = room.querySelector(".gift"), note = room.querySelector("[data-found]");
  var still = window.matchMedia("(prefers-reduced-motion: reduce)");
  var GIFT = { x: .404, y: .487 }, RATIO = 4 / 3;   // where the present is in the render
  var pos = { x: 0, y: 0 }, want = { x: 0, y: 0 }, at = { x: 0, y: 0 }, own = true, seen = false, raf = 0, t0 = 0;

  function place() {
    var focus = parseFloat(getComputedStyle(lit).objectPosition) / 100, w = view.clientWidth, h = view.clientHeight, iw = Math.max(w, h * RATIO), ih = iw / RATIO;
    at.x = (w - iw) * focus + iw * GIFT.x;
    at.y = (h - ih) * .5 + ih * GIFT.y;
    gift.style.left = at.x + "px"; gift.style.top = at.y + "px"; gift.style.setProperty("--size", iw * .075 + "px");
    if (own) { sweep(0); pos.x = want.x; pos.y = want.y; put(); }
  }
  function sweep(k) { // stays off the present, so there is something to find
    var w = view.clientWidth, small = w < 700;
    want.x = w * (small ? .5 + .28 * Math.sin(k * .55) : .85 + .07 * Math.sin(k * .55));
    want.y = view.clientHeight * ((small ? .24 : .48) + .06 * Math.sin(k * .9));
  }
  function put() { view.style.setProperty("--tx", pos.x + "px"); view.style.setProperty("--ty", pos.y + "px"); }
  function tick(t) {
    raf = 0;
    if (!seen) return;
    if (own) { // nobody has touched it yet: sweep the far wall
      sweep((t - t0) / 1000);
    }
    var e = own ? .05 : .22;
    pos.x += (want.x - pos.x) * e; pos.y += (want.y - pos.y) * e; put();
    if (own || Math.hypot(want.x - pos.x, want.y - pos.y) > .3) raf = requestAnimationFrame(tick);
  }
  function wake() {
    if (still.matches) { if (!own) { pos.x = want.x; pos.y = want.y; put(); } return; }
    if (!raf && seen) raf = requestAnimationFrame(tick);
  }
  function aim(e) { var b = view.getBoundingClientRect(); own = false; want.x = e.clientX - b.left; want.y = e.clientY - b.top; wake(); }
  room.addEventListener("pointermove", aim);
  room.addEventListener("pointerdown", aim);
  gift.addEventListener("focus", function () { if (!gift.matches(":focus-visible")) return; own = false; want.x = at.x; want.y = at.y; wake(); });
  gift.addEventListener("click", function () {
    gift.classList.add("is-found"); note.textContent = "You found the present."; if (window.Moon) window.Moon.light("torch");
  });
  new ResizeObserver(place).observe(view);
  new IntersectionObserver(function (e) { seen = e[0].isIntersecting; t0 = t0 || performance.now(); wake(); }).observe(view);
})();
