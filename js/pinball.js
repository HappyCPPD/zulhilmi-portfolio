// RPG Pinball in the browser. The table, the numbers and the collision code follow
// A2.cpp, PhysicsObject.cpp and CollisionDetection.cpp from the C++ version.
(function () {
  "use strict";
  var cv = document.getElementById("pinball");
  if (!cv) return;
  var box = document.getElementById("pinballGame"), g = cv.getContext("2d");
  var still = window.matchMedia("(prefers-reduced-motion: reduce)");
  var ui = {};
  box.querySelectorAll("[data-ui]").forEach(function (e) { ui[e.dataset.ui] = e; });

  var DT = 1 / 60, R = 2.5, RAD = Math.PI / 180;
  var VIEW = { x: -50, y: 53, w: 114, h: 94 };   // the part of the 133 x 100 world with the table in it

  function v(x, y) { return { x: x, y: y }; }
  function body(o) {
    return Object.assign({ pos: v(0, 0), vel: v(0, 0), acc: v(0, 0), mass: 0, spin: 0, angle: 0, bounce: 1 }, o);
  }
  function newBall(x, y) { return body({ pos: v(x, y), acc: v(0, -200), mass: R, bounce: .75, trail: [] }); }
  function rx(n) { return -30 + Math.floor(Math.random() * n); }

  var BOXES = [[45, 30, 2, 40, 0], [45, -5, 2, 6, 0], [38, -10, 2, 15, -70], [25.4, -21.2, 2, 21.6, -33],
    [-45, 22.5, 2, 60, 0], [-38, -10, 2, 15, 70], [-25.4, -21.2, 2, 21.6, 33], [0, 50, 150, 2, 0]]
    .map(function (b) { return body({ pos: v(b[0], b[1]), w: b[2], h: b[3], angle: b[4] }); });
  var LINES = [[v(45, -2), v(60, 9)], [v(60, 9), v(60, 50)]];
  var BUMPERS = [[27.5, 25], [-27.5, 25], [0, 5]].map(function (b) { return body({ pos: v(b[0], b[1]), hit: 0 }); });
  var STARS = [[-36, 41, .35], [-17, 38, .25], [15, 42, .3], [36, 36, .25], [-38, 12, .25], [-14, 16, .35], [13, 14, .25], [38, 8, .35], [-22, 2, .3], [20, -4, .3], [-9, -9, .25], [31, 45, .2], [-29, -6, .2], [52, 30, .25], [6, -16, .2]];
  var PIVOT = [v(-20, -30), v(20, -30)];

  var s, keys = [false, false], mode = "demo", debug = false, marks = [], bits = [], pops = [], best = 0;

  function reset() {
    s = {
      balls: [newBall(10, 20)],
      flip: [body({ w: 15, h: 2.5, angle: -20 }), body({ w: 15, h: 2.5, angle: 200 })],
      spinner: [0, 90].map(function (a) { return body({ pos: v(0, 30), w: 12.5, h: 2, spin: 400, angle: a }); }),
      foes: [], level: 1, levelT: 0, score: 0, lives: 3, damage: 1,
      orb: body({ pos: v(0, 100), mass: R }), orbOn: false, orbT: 0, orbR: 5, orbs: 0, note: "", noteT: 0
    };
    for (var i = 0; i < 5; i++) s.foes.push(foe(60));
    marks = []; bits = []; pops = [];
    hud();
  }
  function foe(y) { return body({ pos: v(rx(61), y), square: Math.random() < .5, r: 6, size: 10, hp: 100, max: 100, hurt: 0 }); }

  /* PhysicsObject::UpdatePhysics */
  function move(o) {
    o.pos.x += o.vel.x * DT; o.pos.y += o.vel.y * DT;
    o.vel.x += o.acc.x * DT; o.vel.y += o.acc.y * DT;
    o.angle += o.spin * DT;
  }

  /* CollisionDetection.cpp */
  function circleCircle(a, ra, b, rb) {
    var dx = a.pos.x - b.pos.x, dy = a.pos.y - b.pos.y, d = Math.hypot(dx, dy);
    if (d > ra + rb || !d) return null;
    return { a: a, b: b, pen: ra + rb - d, n: v(dx / d, dy / d), at: v(b.pos.x + dx / d * rb, b.pos.y + dy / d * rb) };
  }
  function circleBox(c, r, b) {
    var hw = b.w / 2, hh = b.h / 2, co = Math.cos(b.angle * RAD), si = Math.sin(b.angle * RAD);
    var dx = c.pos.x - b.pos.x, dy = c.pos.y - b.pos.y;
    var lx = dx * co + dy * si, ly = -dx * si + dy * co;
    var qx = Math.max(-hw, Math.min(hw, lx)), qy = Math.max(-hh, Math.min(hh, ly));
    var ex = lx - qx, ey = ly - qy, d = Math.hypot(ex, ey);
    if (d > r) return null;
    var nx = d > 1e-4 ? ex / d : 1, ny = d > 1e-4 ? ey / d : 0;
    return { a: c, b: b, pen: r - d, n: v(nx * co - ny * si, nx * si + ny * co), at: v(b.pos.x + qx * co - qy * si, b.pos.y + qx * si + qy * co) };
  }
  function resolve(c) {
    var ia = c.a.mass > 0 ? 1 / c.a.mass : 0, ib = c.b.mass > 0 ? 1 / c.b.mass : 0, t = ia + ib > 0 ? 1 / (ia + ib) : 0;
    // a spinning body adds its own speed at the contact, as in the original
    function turn(o) { var w = o.spin * RAD; return v(o.pos.y * w, -o.pos.x * w); }
    var ta = turn(c.a), tb = turn(c.b);
    var rel = (c.a.vel.x + ta.x - c.b.vel.x - tb.x) * c.n.x + (c.a.vel.y + ta.y - c.b.vel.y - tb.y) * c.n.y;
    c.a.pos.x += c.pen * c.n.x * t * ia; c.a.pos.y += c.pen * c.n.y * t * ia;
    c.b.pos.x -= c.pen * c.n.x * t * ib; c.b.pos.y -= c.pen * c.n.y * t * ib;
    var ja = (.75 + c.a.bounce) * t * ia * rel, jb = (.75 + c.b.bounce) * t * ib * rel;
    c.a.vel.x -= ja * c.n.x; c.a.vel.y -= ja * c.n.y;
    c.b.vel.x += jb * c.n.x; c.b.vel.y += jb * c.n.y;
    mark(c.at, c.n);
  }
  function circleLine(o, r, p, q) {
    var tx = q.x - p.x, ty = q.y - p.y, len = Math.hypot(tx, ty); tx /= len; ty /= len;
    var dx = o.pos.x - p.x, dy = o.pos.y - p.y, along = Math.max(0, Math.min(len, dx * tx + dy * ty));
    var nx = o.pos.x - (p.x + tx * along), ny = o.pos.y - (p.y + ty * along), d = Math.hypot(nx, ny);
    if (d > r || !d) return;
    nx /= d; ny /= d;
    o.pos.x += (r - d) * nx; o.pos.y += (r - d) * ny;
    var vn = 1.9 * (o.vel.x * nx + o.vel.y * ny);
    if (vn < 0) { o.vel.x -= vn * nx; o.vel.y -= vn * ny; }
    mark(v(p.x + tx * along, p.y + ty * along), v(nx, ny));
  }
  function circleSquare(o, f) {
    var h = f.size / 2, qx = Math.max(f.pos.x - h, Math.min(o.pos.x, f.pos.x + h)), qy = Math.max(f.pos.y - h, Math.min(o.pos.y, f.pos.y + h));
    var dx = o.pos.x - qx, dy = o.pos.y - qy, d = Math.hypot(dx, dy);
    if (d >= R || !d) return false;
    dx /= d; dy /= d;
    o.pos.x += dx * (R - d); o.pos.y += dy * (R - d);
    var vn = o.vel.x * dx + o.vel.y * dy;
    if (vn < 0) { o.vel.x -= dx * 1.2 * vn; o.vel.y -= dy * 1.2 * vn; }
    mark(v(qx, qy), v(dx, dy));
    return true;
  }
  function mark(at, n) { marks.push({ x: at.x, y: at.y, n: n, t: .45 }); if (marks.length > 40) marks.shift(); }

  function bounce(ball, amount, c) {
    if (!c) return false;
    ball.bounce = amount; resolve(c); ball.bounce = .75;
    return true;
  }
  function spray(x, y, colour, n) {
    if (still.matches) return;
    for (var i = 0; i < n; i++) { var a = Math.random() * 6.28, k = 10 + Math.random() * 34; bits.push({ x: x, y: y, vx: Math.cos(a) * k, vy: Math.sin(a) * k, t: .5, c: colour }); }
  }
  function hurt(f) {
    var pts = (50 * (s.level * .75) + 50) * s.damage;
    s.score += pts; f.hp -= 50 * s.damage; f.hurt = .15;
    pops.push({ x: f.pos.x, y: f.pos.y + 8, t: .8, text: "+" + Math.round(pts) });
    if (f.hp <= 0) { spray(f.pos.x, f.pos.y, "#e5484d", 22); respawn(f); }
    if (mode === "play" && s.score >= 500 && window.Moon) window.Moon.light("pinball");
  }
  function respawn(f) { f.pos = v(rx(61), 60); f.max = f.hp = 100 + (s.level - 1) * 50; f.square = Math.random() < .5; }

  function step() {
    var held = keys;
    if (mode === "demo") {
      held = [false, false];
      s.balls.forEach(function (b) {
        if (b.pos.y < -19 && b.pos.y > -36 && b.vel.y < 20) { if (b.pos.x < 1) held[0] = true; if (b.pos.x > -1) held[1] = true; }
      });
    }

    s.balls.forEach(function (b) {
      move(b);
      if (Math.abs(b.pos.x) > 130 || b.pos.y > 97 || b.pos.y < -97) { b.pos = v(52.5, 40); b.vel = v(0, 0); b.trail = []; }
      b.trail.push(b.pos.x, b.pos.y); if (b.trail.length > 28) b.trail.splice(0, 2);
    });
    s.flip.forEach(move); s.spinner.forEach(move);

    var L = s.flip[0], Rf = s.flip[1];
    L.spin = held[0] ? (L.angle < 50 ? 250 : 0) : (L.angle > -20 ? -250 : 0);
    Rf.spin = held[1] ? (Rf.angle > 130 ? -250 : 0) : (Rf.angle < 200 ? 250 : 0);
    L.angle = Math.max(-20, Math.min(50, L.angle)); Rf.angle = Math.max(130, Math.min(200, Rf.angle));
    s.flip.forEach(function (f, i) {
      f.pos = v(PIVOT[i].x + Math.cos(f.angle * RAD) * f.w / 2, PIVOT[i].y + Math.sin(f.angle * RAD) * f.w / 2);
    });

    s.balls.slice().forEach(function (b) {
      s.balls.forEach(function (o) { if (o !== b) { var c = circleCircle(b, R, o, R); if (c) resolve(c); } });
      if (s.orbOn && Math.hypot(b.pos.x - s.orb.pos.x, b.pos.y - s.orb.pos.y) <= R + s.orbR) upgrade();
      s.flip.forEach(function (f) { bounce(b, 1.4, circleBox(b, R, f)); });
      s.spinner.forEach(function (f) { bounce(b, 1.1, circleBox(b, R, f)); });
      BOXES.forEach(function (w) { bounce(b, .75, circleBox(b, R, w)); });
      LINES.forEach(function (l) { circleLine(b, R, l[0], l[1]); });
      BUMPERS.forEach(function (m) { if (bounce(b, 1.4, circleCircle(b, R, m, 5))) { m.hit = .25; spray(b.pos.x, b.pos.y, "#f7c156", 5); } });
      s.foes.slice(0, s.level).forEach(function (f) {
        if (f.square ? circleSquare(b, f) : bounce(b, 1, circleCircle(b, R, f, f.r))) hurt(f);
      });
    });

    if (s.orbOn) {
      var o = s.orb; move(o);
      s.flip.concat(s.spinner, BOXES).forEach(function (w) { var c = circleBox(o, R, w); if (c) resolve(c); });
      LINES.forEach(function (l) { circleLine(o, R, l[0], l[1]); });
      BUMPERS.forEach(function (m) { var c = circleCircle(o, R, m, 5); if (c) resolve(c); });
      if (o.pos.y < -97) s.orbOn = false;
    }
    if ((s.orbT += DT) > 20) { s.orbT = 0; s.orbOn = true; s.orb.pos = v(rx(61), 45); s.orb.vel = v(0, 0); s.orb.acc = v(0, -200); }
    s.noteT = Math.max(0, s.noteT - DT);

    s.foes.slice(0, s.level).forEach(function (f) {
      f.vel = v(0, -5 - 2 * s.level); move(f); f.hurt -= DT;
      if (f.pos.y < -40) { s.lives--; respawn(f); }
    });
    if ((s.levelT += DT) > 30) {
      s.levelT = 0; s.level++;
      s.foes.forEach(function (f) { respawn(f); f.pos.y = 57 + Math.random() * 15; f.hp = f.max / 2; });
    }
    if (s.lives <= 0) { if (mode === "play") over(); else reset(); }
  }
  function upgrade() {
    s.orbOn = false; s.noteT = 3;
    if (s.orbs < 4) { s.balls.push(newBall(52.5, 40)); s.note = "Upgrade: extra ball"; }
    else { s.damage += .25; s.note = "Upgrade: extra damage"; }
    s.orbs++; s.orbR = Math.max(.25, s.orbR / 2);
    spray(s.orb.pos.x, s.orb.pos.y, "#fff3d9", 18);
  }

  /* drawing */
  var sc = 1, dpr = 1;
  function X(x) { return (x - VIEW.x) * sc; }
  function Y(y) { return (VIEW.y - y) * sc; }
  function size() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = cv.clientWidth; if (!w) return;
    cv.width = Math.round(w * dpr); cv.height = Math.round(w * VIEW.h / VIEW.w * dpr);
    sc = cv.width / VIEW.w; draw();
  }
  function slab(b, colour, round) {
    g.save(); g.translate(X(b.pos.x), Y(b.pos.y)); g.rotate(-b.angle * RAD);
    g.fillStyle = colour; g.beginPath(); g.roundRect(-b.w / 2 * sc, -b.h / 2 * sc, b.w * sc, b.h * sc, (round || 0) * sc); g.fill(); g.restore();
  }
  function disc(x, y, r, colour) { g.fillStyle = colour; g.beginPath(); g.arc(X(x), Y(y), r * sc, 0, 6.3); g.fill(); }
  function mooncake(m) {
    var r = 5 * (m.hit > 0 ? 1.12 : 1), x = X(m.pos.x), y = Y(m.pos.y);
    if (m.hit > 0) m.hit -= DT;
    g.fillStyle = "#b5651d"; g.beginPath();
    for (var i = 0; i < 12; i++) { var a = i / 12 * 6.2832; g.moveTo(x, y); g.arc(x + Math.cos(a) * r * .82 * sc, y + Math.sin(a) * r * .82 * sc, r * .24 * sc, 0, 6.3); }
    g.fill(); disc(m.pos.x, m.pos.y, r * .84, m.hit > 0 ? "#ffe9a6" : "#f7c156");
    g.strokeStyle = "#b5651d"; g.lineWidth = .45 * sc; g.beginPath(); g.arc(x, y, r * .56 * sc, 0, 6.3); g.stroke();
    g.beginPath(); for (i = 0; i < 4; i++) { a = i / 4 * 6.2832 + .785; g.moveTo(x, y); g.lineTo(x + Math.cos(a) * r * .5 * sc, y + Math.sin(a) * r * .5 * sc); } g.stroke();
  }
  function draw() {
    g.fillStyle = "#0a1130"; g.fillRect(0, 0, cv.width, cv.height);
    g.fillStyle = "#101b4a"; g.beginPath();
    [[-45, 50], [60, 50], [60, 9], [45, -2], [45, -8], [31, -12.6], [20, -30], [20, -41], [-20, -41], [-20, -30], [-31, -12.6], [-45, -8]].forEach(function (p, i) { g[i ? "lineTo" : "moveTo"](X(p[0]), Y(p[1])); });
    g.fill();
    g.fillStyle = "#ffe9a6"; g.globalAlpha = .5;
    STARS.forEach(function (p) { g.beginPath(); g.arc(X(p[0]), Y(p[1]), p[2] * sc, 0, 6.3); g.fill(); });
    g.globalAlpha = 1;

    g.strokeStyle = "#fff3d9"; g.lineWidth = 1.1 * sc; g.lineCap = "round"; g.lineJoin = "round";
    g.beginPath(); g.moveTo(X(45), Y(-2)); g.lineTo(X(60), Y(9)); g.lineTo(X(60), Y(50)); g.stroke();
    BOXES.forEach(function (b) { slab(b, "#fff3d9", .9); });
    BUMPERS.forEach(mooncake);
    s.spinner.forEach(function (b) { slab(b, "#8ea2f0", 1); });
    s.flip.forEach(function (b) { slab(b, "#f7c156", 1.2); });

    s.foes.slice(0, s.level).forEach(function (f) {
      var c = f.hurt > 0 ? "#fff3d9" : "#e5484d";
      if (f.square) { g.fillStyle = c; g.beginPath(); g.roundRect(X(f.pos.x - 5), Y(f.pos.y + 5), 10 * sc, 10 * sc, sc); g.fill(); } else disc(f.pos.x, f.pos.y, 6, c);
      g.fillStyle = "#0a1130"; g.fillRect(X(f.pos.x - 5), Y(f.pos.y + 9.6), 10 * sc, 2 * sc);
      g.fillStyle = "#7be08a"; g.fillRect(X(f.pos.x - 4.6), Y(f.pos.y + 9.2), 9.2 * sc * Math.max(0, f.hp / f.max), 1.2 * sc);
    });
    if (s.orbOn) { g.globalAlpha = .3; disc(s.orb.pos.x, s.orb.pos.y, s.orbR + 1.4, "#ffe9a6"); g.globalAlpha = 1; disc(s.orb.pos.x, s.orb.pos.y, s.orbR, "#ffe9a6"); }

    s.balls.forEach(function (b) {
      for (var i = 0; i < b.trail.length; i += 2) { g.globalAlpha = i / b.trail.length * .28; disc(b.trail[i], b.trail[i + 1], R * (.4 + .6 * i / b.trail.length), "#ffe9a6"); }
      g.globalAlpha = 1; disc(b.pos.x, b.pos.y, R, "#fff3d9");
    });
    bits = bits.filter(function (b) { b.t -= DT; b.x += b.vx * DT; b.y += b.vy * DT; g.globalAlpha = Math.max(0, b.t * 2); disc(b.x, b.y, .6, b.c); return b.t > 0; });
    g.textAlign = "center"; g.fillStyle = "#fff3d9"; g.font = "800 " + 4 * sc + "px Gabarito, sans-serif";
    pops = pops.filter(function (p) { p.t -= DT; g.globalAlpha = Math.max(0, Math.min(1, p.t * 2)); g.fillText(p.text, X(p.x), Y(p.y + (1 - p.t) * 7)); return p.t > 0; });
    g.globalAlpha = 1;
    if (s.noteT > 0) { g.fillStyle = "#f7c156"; g.font = "800 " + 5 * sc + "px Gabarito, sans-serif"; g.fillText(s.note, X(0), Y(-24)); }
    if (debug) wires();
  }
  function wires() {
    var teal = "#5ff0d0";
    g.lineWidth = Math.max(1.5 * dpr, .28 * sc); g.strokeStyle = teal;
    BOXES.concat(s.spinner, s.flip).forEach(function (b) {
      g.save(); g.translate(X(b.pos.x), Y(b.pos.y)); g.rotate(-b.angle * RAD); g.strokeRect(-b.w / 2 * sc, -b.h / 2 * sc, b.w * sc, b.h * sc); g.restore();
    });
    function ring(x, y, r) { g.beginPath(); g.arc(X(x), Y(y), r * sc, 0, 6.3); g.stroke(); }
    BUMPERS.forEach(function (m) { ring(m.pos.x, m.pos.y, 5); });
    s.foes.slice(0, s.level).forEach(function (f) { if (f.square) g.strokeRect(X(f.pos.x - 5), Y(f.pos.y + 5), 10 * sc, 10 * sc); else ring(f.pos.x, f.pos.y, 6); });
    s.balls.forEach(function (b) { ring(b.pos.x, b.pos.y, R); arrow(b.pos.x, b.pos.y, b.vel.x * .12, b.vel.y * .12, "#7be08a"); });
    marks = marks.filter(function (m) { m.t -= DT; g.globalAlpha = Math.max(0, m.t / .45); arrow(m.x, m.y, m.n.x * 8, m.n.y * 8, "#ff8a5c"); return m.t > 0; });
    g.globalAlpha = 1;
  }
  function arrow(x, y, dx, dy, colour) {
    var l = Math.hypot(dx, dy); if (l < .5) return;
    g.save(); g.strokeStyle = g.fillStyle = colour; g.lineWidth = Math.max(2 * dpr, .5 * sc);
    g.beginPath(); g.moveTo(X(x), Y(y)); g.lineTo(X(x + dx), Y(y + dy)); g.stroke();
    g.translate(X(x + dx), Y(y + dy)); g.rotate(-Math.atan2(dy, dx)); g.beginPath(); g.moveTo(1.4 * sc, 0); g.lineTo(-1 * sc, -1.1 * sc); g.lineTo(-1 * sc, 1.1 * sc); g.fill(); g.restore();
  }

  var shown = "";
  function hud() {
    var now = [Math.round(s.score), s.lives, s.level].join();
    if (now === shown) return;
    shown = now;
    ui.score.textContent = Math.round(s.score); ui.lives.textContent = Math.max(0, s.lives); ui.level.textContent = s.level;
  }

  /* loop: runs only while the table is on screen */
  var raf = 0, seen = false, last = 0, left = 0;
  function frame(t) {
    raf = 0;
    if (!seen || document.hidden || mode === "over") return;
    if (mode === "demo" && still.matches) return;
    left += Math.min(.1, (t - last) / 1000); last = t;
    while (left >= DT && mode !== "over") { step(); left -= DT; }
    draw(); hud();
    raf = requestAnimationFrame(frame);
  }
  function wake() { if (!raf && seen) { last = performance.now(); left = 0; raf = requestAnimationFrame(frame); } }
  function start() {
    reset(); mode = "play"; keys = [false, false]; box.dataset.mode = "play";
    ui.cover.hidden = true; cv.focus({ preventScroll: true }); wake();
  }
  function over() {
    mode = "over"; box.dataset.mode = "over"; best = Math.max(best, Math.round(s.score));
    ui.coverText.textContent = "You scored " + Math.round(s.score) + "." + (best > Math.round(s.score) ? " Your best is " + best + "." : "");
    ui.coverText.hidden = false; ui.play.textContent = "Play again"; ui.cover.hidden = false; ui.play.focus({ preventScroll: true });
  }

  function side(e) { return e.key === "a" || e.key === "A" || e.key === "ArrowLeft" ? 0 : e.key === "d" || e.key === "D" || e.key === "ArrowRight" ? 1 : -1; }
  window.addEventListener("keydown", function (e) {
    var i = side(e);
    if (i < 0 || mode !== "play" || !seen || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    keys[i] = true; e.preventDefault();
  });
  window.addEventListener("keyup", function (e) { var i = side(e); if (i > -1) keys[i] = false; });
  window.addEventListener("blur", function () { keys = [false, false]; });
  ui.play.addEventListener("click", start);
  ui.debug.addEventListener("click", function () {
    debug = !debug; ui.debug.setAttribute("aria-pressed", debug); ui.legend.hidden = !debug; draw();
  });
  // touch: each half of the table and each paddle button is a flipper
  [ui.left, ui.right].forEach(function (b, i) {
    b.addEventListener("pointerdown", function (e) { b.setPointerCapture(e.pointerId); if (mode !== "play") start(); keys[i] = true; e.preventDefault(); });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach(function (n) { b.addEventListener(n, function () { keys[i] = false; }); });
  });
  var touches = {};
  cv.addEventListener("pointerdown", function (e) {
    if (mode !== "play") return;
    var b = cv.getBoundingClientRect(), i = e.clientX - b.left < b.width / 2 ? 0 : 1;
    cv.setPointerCapture(e.pointerId); touches[e.pointerId] = i; keys[i] = true; e.preventDefault();
  });
  ["pointerup", "pointercancel"].forEach(function (n) { cv.addEventListener(n, function (e) { if (e.pointerId in touches) { keys[touches[e.pointerId]] = false; delete touches[e.pointerId]; } }); });

  reset();
  if (still.matches) for (var i = 0; i < 150; i++) step();
  new ResizeObserver(size).observe(cv);
  new IntersectionObserver(function (e) { seen = e[0].isIntersecting; wake(); }, { threshold: .15 }).observe(cv);
  document.addEventListener("visibilitychange", wake);
})();
