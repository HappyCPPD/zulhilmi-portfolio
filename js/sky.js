// Stars behind the moon. Click the sky for a shooting star.
(function () {
  "use strict";
  var cv = document.querySelector(".stars");
  if (!cv) return;
  var hero = cv.parentNode, g = cv.getContext("2d");
  var still = window.matchMedia("(prefers-reduced-motion: reduce)");
  var w, h, dpr, stars = [], shots = [], raf = 0, seen = false, last = 0;

  function size() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = hero.clientWidth; h = hero.clientHeight;
    cv.width = w * dpr; cv.height = h * dpr;
    var n = Math.round(Math.min(130, w * h / 9500));
    var seed = 7;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    stars = [];
    for (var i = 0; i < n; i++) {
      var big = rnd() > .86, x = rnd() * w, y = Math.pow(rnd(), 1.25) * h * .78;
      if (w < 761 ? y > h * .26 && y < h * .5 : x < w * .42 && y > h * .46) continue;   // keep the words clear
      stars.push({ x: x, y: y, r: big ? 2.2 + rnd() * 1.3 : .8 + rnd() * .9, t: rnd() * 6.28, s: .5 + rnd() * 1.4 });
    }
    paint(last);
  }
  function paint(now) {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    g.fillStyle = "#ffe9a6";
    stars.forEach(function (s) {
      g.globalAlpha = still.matches ? .8 : .45 + .5 * Math.abs(Math.sin(s.t + now / 1000 * s.s * .7));
      g.beginPath(); g.arc(s.x, s.y, s.r, 0, 6.3); g.fill();
    });
    g.lineCap = "round";
    shots = shots.filter(function (s) { return now - s.at < 1100; });
    shots.forEach(function (s) {
      var k = Math.max(0, (now - s.at) / 1100), head = 1 - Math.pow(1 - k, 3), tail = Math.max(0, head - .3 * (1 - k));
      var a = [s.x + s.dx * tail, s.y + s.dy * tail], b = [s.x + s.dx * head, s.y + s.dy * head];
      var line = g.createLinearGradient(a[0], a[1], b[0], b[1]);
      line.addColorStop(0, "rgb(255 233 166 / 0)"); line.addColorStop(1, "#fff3d9");
      g.globalAlpha = 1 - k; g.strokeStyle = line; g.lineWidth = 3;
      g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
    });
    g.globalAlpha = 1;
  }
  function tick(now) { last = now; paint(now); raf = seen && !still.matches ? requestAnimationFrame(tick) : 0; }
  function wake() { if (!raf && seen && !still.matches) raf = requestAnimationFrame(tick); }
  function shoot(x, y, delay) {
    shots.push({ x: x, y: y, dx: 260 + Math.random() * 240, dy: 110 + Math.random() * 110, at: performance.now() + (delay || 0) });
  }

  new IntersectionObserver(function (e) { seen = e[0].isIntersecting; wake(); }).observe(hero);
  new ResizeObserver(size).observe(hero);
  hero.addEventListener("click", function (e) {
    if (still.matches || e.target.closest("a, button, dl")) return;
    var b = hero.getBoundingClientRect();
    shoot(e.clientX - b.left, e.clientY - b.top);
  });
  window.addEventListener("moon", function (e) {
    if (e.detail < 4) return;
    for (var i = 0; i < 14; i++) shoot(Math.random() * w * .8, Math.random() * h * .35, i * 220);
  });
  setTimeout(function () { if (seen) shoot(w * .12, h * .12); }, 2200);
})();
