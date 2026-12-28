// Stealth shooter in the browser. The map, guards, routes and numbers follow Scene2.cpp.
// Changed for the browser: walls block the guards' view, taking the gold gives your health
// back, and hits do less damage (2 a shot and 15 a baton swing, from 5 and 35).
(function () {
  "use strict";
  var root = document.getElementById("play");
  if (!root) return;
  root.innerHTML =
    '<div class="raid" data-mode="demo">' +
      '<dl class="hud"><div><dt>Health</dt><dd data-ui="hp">100</dd></div><div><dt>Guards</dt><dd data-ui="left">7</dd></div><div class="goal"><dt>Goal</dt><dd data-ui="goal">Take the gold</dd></div></dl>' +
      '<div class="table-view raid-view"><canvas tabindex="0" role="img" aria-label="Top-down map of a building with seven guards. The gold is on the right and the way out is at the top left."></canvas>' +
        '<div class="cover" data-ui="cover"><p data-ui="text">Stay out of the light.</p><button class="btn btn-solid" type="button" data-ui="play">Play</button></div></div>' +
      '<div class="paddles paddles-one"><button type="button" data-ui="fire">Hold to shoot</button></div>' +
      '<p class="hint">Move with WASD or the arrow keys. Aim with the mouse and hold to shoot, or hold Space to shoot at the nearest guard.</p>' +
      '<p class="hint-touch">Drag on the map to move. Your shots go to the nearest guard you can see.</p>' +
      '<p class="sr" role="status" data-ui="say"></p>' +
    "</div>";

  var box = root.querySelector(".raid"), cv = root.querySelector("canvas"), g = cv.getContext("2d"), ui = {};
  root.querySelectorAll("[data-ui]").forEach(function (e) { ui[e.dataset.ui] = e; });
  var still = window.matchMedia("(prefers-reduced-motion: reduce)");
  var DT = 1 / 60, RAD = Math.PI / 180, SIGHT = 470, NEAR = 200;

  // centre x, centre y, width, height
  var WALLS = [[-300, 400, 400, 100], [-150, 200, 100, 400], [-200, 0, 200, 100], [525, 600, 250, 100], [400, 450, 100, 400],
    [525, -300, 250, 100], [400, -450, 100, 400], [-550, 0, 100, 1500], [700, 0, 100, 1500], [25, 700, 1250, 100], [25, -700, 1250, 100]]
    .map(function (w) { return { x: w[0], y: w[1], w: w[2], h: w[3], l: w[0] - w[2] / 2, r: w[0] + w[2] / 2, b: w[1] - w[3] / 2, t: w[1] + w[3] / 2 }; });
  var WORLD = { l: -600, r: 750, b: -750, t: 750 }, GOLD = { x: 640, y: 30 }, EXIT = { x: -510, y: 550 };
  var KINDS = {
    heavy: { hp: 200, r: 40, size: 50, hit: 60, gap: .125, muzzle: 105 },
    runner: { hp: 50, r: 30, size: 35, hit: 30 },
    guard: { hp: 100, r: 30, size: 35, hit: 30, gap: .2, muzzle: 70 },
    backup: { hp: 225, r: 40, size: 60, hit: 50, gap: 1.25, muzzle: 70 }
  };
  var GUARDS = [["heavy", 180, [[300, -300], [0, -300]]], ["heavy", 180, [[300, 500], [150, 500], [150, 100]]],
    ["runner", 0, [[-350, 550]]], ["runner", 270, [[550, 400]]], ["guard", 270, [[300, 350]], true],
    ["guard", 180, [[100, -500], [-300, -500], [-300, -300]]], ["guard", 0, [[0, 350], [0, 0]]]];

  var s, mode = "demo", keys = {}, mouse = null, firing = false, stick = null;

  function guard(kind, rot, route, turns) {
    var k = KINDS[kind];
    return { kind: kind, k: k, x: route[0][0], y: route[0][1], rot: rot, home: rot, route: route, turns: turns, next: 0, back: false, hp: k.hp, wait: 0, turn: 0, trail: [], sees: false, look: 0, pop: 0, hurt: 0, swing: 0 };
  }
  function reset() {
    s = { p: { x: -450, y: 220, hp: 100, aim: 0, gap: 0, hurt: 0 }, guards: GUARDS.map(function (a) { return guard(a[0], a[1], a[2], a[3]); }), shots: [], bits: [], gold: false, t: 0 };
  }

  /* walls */
  function push(o, size) {
    WALLS.forEach(function (w) {
      var dx = Math.abs(w.x - o.x), dy = Math.abs(w.y - o.y), ox = (size + 15 + w.w) / 2 - dx, oy = (size + 15 + w.h) / 2 - dy;
      if (ox < 0 || oy < 0) return;
      if (ox < oy) o.x += o.x < w.x ? -ox : ox; else o.y += o.y < w.y ? -oy : oy;
    });
  }
  function solid(x, y) { return WALLS.some(function (w) { return Math.abs(x - w.x) <= (7 + w.w) / 2 && Math.abs(y - w.y) <= (7 + w.h) / 2; }); }
  // how far a ray gets before it meets a wall
  function ray(x, y, dx, dy, max) {
    WALLS.forEach(function (w) {
      var a = (w.l - x) / dx, b = (w.r - x) / dx, c = (w.b - y) / dy, d = (w.t - y) / dy;
      var near = Math.max(Math.min(a, b), Math.min(c, d)), far = Math.min(Math.max(a, b), Math.max(c, d));
      if (near >= 0 && near <= far && near < max) max = near;
    });
    return max;
  }
  function clear(a, b) {
    var dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
    return ray(a.x, a.y, dx / d || 1e-9, dy / d || 1e-9, d) >= d;
  }
  function turnTo(from, to) { return ((to - from + 540) % 360 + 360) % 360 - 180; }

  function shoot(x, y, tx, ty, muzzle, mine) {
    var dx = tx - x, dy = ty - y, d = Math.hypot(dx, dy) || 1;
    s.shots.push({ x: x + dx / d * muzzle, y: y + dy / d * muzzle, vx: dx / d * 600, vy: dy / d * 600, mine: mine });
  }
  function spray(x, y, colour, n) {
    if (still.matches) return;
    while (n--) { var a = Math.random() * 6.28, v = 40 + Math.random() * 170; s.bits.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: .35, c: colour }); }
  }
  function nearest() {
    var best = null, far = 700;
    s.guards.forEach(function (e) { var d = Math.hypot(e.x - s.p.x, e.y - s.p.y); if (d < far && clear(s.p, e)) { far = d; best = e; } });
    return best;
  }

  function see(e) {
    var dx = s.p.x - e.x, dy = s.p.y - e.y, d = Math.hypot(dx, dy), off = Math.abs(turnTo(e.rot, Math.atan2(dy, dx) / RAD));
    var spotted = mode === "play" && (e.kind === "backup" ? off <= 35 && d < 725 : off <= 30 && d < SIGHT || d < NEAR) && clear(e, s.p);
    if (spotted && !e.sees) { e.pop = .9; if (!s.t0) { s.t0 = 1; ui.say.textContent = "A guard has seen you."; } }
    e.sees = spotted;
    return d;
  }
  function walk(e, x, y, speed) {
    var dx = x - e.x, dy = y - e.y, d = Math.hypot(dx, dy);
    if (d < 1) return d;
    e.x += dx / d * speed * DT; e.y += dy / d * speed * DT;
    return d;
  }
  function face(e, x, y) { e.rot += turnTo(e.rot, Math.atan2(y - e.y, x - e.x) / RAD) * .08; }

  function hunt(e, d) {
    var p = s.p, last = e.trail[e.trail.length - 1];
    if (!last || Math.hypot(last.x - e.x, last.y - e.y) > 40) e.trail.push({ x: e.x, y: e.y });
    e.wait += DT;
    if (e.kind === "runner") {
      if (d > 70) walk(e, p.x, p.y, 300);
      e.rot = Math.atan2(p.y - e.y, p.x - e.x) / RAD;
      if (d < 75 && e.wait > .75) { e.wait = 0; e.swing = .2; hurt(15); }
      return;
    }
    walk(e, p.x, p.y, (d < 175 ? -1 : 1) * (e.kind === "backup" ? 125 : 100));
    e.rot = Math.atan2(p.y - e.y, p.x - e.x) / RAD;
    if (e.wait < e.k.gap) return;
    e.wait = 0;
    // the original spreads shots by scaling the point they aim at
    var n = e.kind === "backup" ? 13 : 1;
    while (n--) {
      var k = e.kind === "backup" ? .6 + Math.random() * .8 : e.kind === "heavy" ? (9 + Math.floor(Math.random() * 3)) / 10 : (93 + Math.floor(Math.random() * 16)) / 100;
      shoot(e.x, e.y, p.x * k, p.y * k, e.k.muzzle, false);
    }
  }
  function patrol(e) {
    if (e.kind === "runner") return;
    if (e.trail.length) { var t = e.trail[e.trail.length - 1]; face(e, t.x, t.y); if (walk(e, t.x, t.y, 70) < 10) e.trail.pop(); return; }
    if (e.kind === "backup") { e.rot += turnTo(e.rot, 0) * .05; return; }
    if (e.turns) { // stands still and looks from one side to the other
      if ((e.turn += DT) > 3.4) { e.turn = 0; e.back = !e.back; }
      e.rot += Math.max(-3.75, Math.min(3.75, turnTo(e.rot, e.back ? 180 : 270)));
      return;
    }
    var to = e.route[e.next];
    if (Math.hypot(to[0] - e.x, to[1] - e.y) < 10) {
      if (e.next === e.route.length - 1) e.back = true; else if (e.next === 0) e.back = false;
      e.next += e.back ? -1 : 1; to = e.route[e.next];
    }
    face(e, to[0], to[1]); walk(e, to[0], to[1], 70);
  }
  function hurt(n) {
    if (mode !== "play") return;
    s.p.hp = Math.max(0, s.p.hp - n); s.p.hurt = .25;
    if (!s.p.hp) end(false);
  }

  function step() {
    var p = s.p, dx = 0, dy = 0;
    s.t += DT;
    if (mode === "play") {
      if (keys.KeyW || keys.ArrowUp) dy++; if (keys.KeyS || keys.ArrowDown) dy--;
      if (keys.KeyD || keys.ArrowRight) dx++; if (keys.KeyA || keys.ArrowLeft) dx--;
      if (stick) { dx = stick.dx; dy = stick.dy; }
      p.x += dx * 140 * DT; p.y += dy * 140 * DT; push(p, 30);

      var auto = keys.Space || firing === "auto", target = auto && nearest();
      if (target) p.aim = Math.atan2(target.y - p.y, target.x - p.x);
      else if (mouse && !auto) { var m = toWorld(mouse); p.aim = Math.atan2(m.y - p.y, m.x - p.x); }
      else if (dx || dy) p.aim = Math.atan2(dy, dx);
      p.gap += DT;
      if ((firing || keys.Space) && p.gap > .1) { p.gap = 0; shoot(p.x, p.y, p.x + Math.cos(p.aim), p.y + Math.sin(p.aim), 70, true); }

      if (!s.gold && Math.hypot(p.x - GOLD.x, p.y - GOLD.y) < 45) {
        s.gold = true; p.hp = 100; spray(GOLD.x, GOLD.y, "#f7c156", 26);
        s.guards.push(guard("backup", 0, [[-400, 550]]));
        ui.say.textContent = "You have the gold. Get to the way out at the top left.";
      }
      if (s.gold && Math.hypot(p.x - EXIT.x, p.y - EXIT.y) < 60) end(true);
    }

    s.guards.forEach(function (e) {
      var d = see(e);
      e.look += ((e.sees ? 1 : 0) - e.look) * .2; e.pop -= DT; e.hurt -= DT; e.swing -= DT;
      if (e.sees) hunt(e, d); else patrol(e);
      push(e, e.k.size);
    });

    s.shots = s.shots.filter(function (b) {
      b.x += b.vx * DT; b.y += b.vy * DT;
      if (solid(b.x, b.y)) { spray(b.x - b.vx * DT, b.y - b.vy * DT, b.mine ? "#ffe9a6" : "#ff8a5c", 3); return false; }
      if (!b.mine) { if (Math.hypot(b.x - p.x, b.y - p.y) < 25) { hurt(2); return false; } return true; }
      return !s.guards.some(function (e) {
        if (Math.hypot(b.x - e.x, b.y - e.y) > e.k.hit) return false;
        e.hp -= 5; e.hurt = .08; if (e.hp <= 0) spray(e.x, e.y, "#fff3d9", 24);
        return true;
      });
    });
    s.guards = s.guards.filter(function (e) { return e.hp > 0; });
    p.hurt -= DT;
    s.bits = s.bits.filter(function (b) { b.t -= DT; b.x += b.vx * DT; b.y += b.vy * DT; return b.t > 0; });
  }

  /* drawing */
  var sc = 1, dpr = 1, cam = { x: 0, y: 0 }, VW = 1350, VH = 760;
  function X(x) { return (x - cam.x + VW / 2) * sc; }
  function Y(y) { return (cam.y - y + VH / 2) * sc; }
  function toWorld(m) { return { x: m.x * VW + cam.x - VW / 2, y: cam.y + VH / 2 - m.y * VH }; }
  function size() {
    var w = cv.clientWidth, h = cv.clientHeight; if (!w) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    VW = w > 700 ? 1350 : 780; VH = VW * h / w;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); sc = cv.width / VW; draw();
  }
  function aimCam() {
    function hold(v, half, lo, hi) { return hi - lo <= half * 2 ? (lo + hi) / 2 : Math.max(lo + half, Math.min(hi - half, v)); }
    var at = mode === "demo" ? { x: VW > 1000 ? 75 : 260, y: 250 } : s.p;
    cam.x = hold(at.x, VW / 2, WORLD.l, WORLD.r); cam.y = hold(at.y, VH / 2, WORLD.b, WORLD.t);
  }
  // the floor a guard can see, cut off by the walls
  function light(e, half, reach) {
    var a0 = e.rot * RAD - half, angles = [], i;
    for (i = 0; i <= 40; i++) angles.push(i / 40 * half * 2);
    WALLS.forEach(function (w) {
      [[w.l, w.b], [w.l, w.t], [w.r, w.b], [w.r, w.t]].forEach(function (c) {
        if (Math.hypot(c[0] - e.x, c[1] - e.y) > reach) return;
        var a = ((Math.atan2(c[1] - e.y, c[0] - e.x) - a0) % 6.28319 + 6.28319) % 6.28319;
        if (a < half * 2) angles.push(a - .0005, a + .0005);
      });
    });
    angles.sort(function (a, b) { return a - b; });
    g.beginPath(); if (half < 3) g.moveTo(X(e.x), Y(e.y));
    angles.forEach(function (a) {
      var dx = Math.cos(a0 + a), dy = Math.sin(a0 + a), d = ray(e.x, e.y, dx || 1e-9, dy || 1e-9, reach);
      g.lineTo(X(e.x + dx * d), Y(e.y + dy * d));
    });
    g.closePath();
  }
  function disc(x, y, r, c) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill(); }
  function slab(x, y, w, h, c, a) { g.save(); g.translate(x, y); if (a) g.rotate(a); g.fillStyle = c; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, 2); g.fill(); g.restore(); }
  function at(o, rot, fn) { g.save(); g.translate(X(o.x), Y(o.y)); g.rotate(-rot); g.scale(sc, sc); fn(); g.restore(); }
  function gun(r, len, c, ready) {
    g.save(); if (!ready) { g.translate(-r * .1, r * .55); g.rotate(.5); }
    slab(r + len / 2, 0, len, 13, "#050817"); disc(r * .95, 0, 11, c); disc(r * 1.45, 0, 10, c); g.restore();
  }
  function body(e) {
    var hit = e.hurt > 0, up = e.sees;
    if (e.kind === "heavy" || e.kind === "backup") {
      var a = e.kind === "heavy" ? "#2f9e52" : "#2a2f45", b = e.kind === "heavy" ? "#247a40" : "#181c2e";
      slab(-20, 0, 60, 34, a); slab(2, 44, 50, 20, a, -.09); slab(2, -44, 50, 20, a, .09); slab(-28, 24, 50, 20, a, 1.05); slab(-28, -24, 50, 20, a, -1.05);
      disc(0, 0, 40, hit ? "#fff3d9" : b); if (e.hp > 80) slab(28, 0, 32, 60, "#8b95bd");
      gun(40, 62, b, up); return;
    }
    if (e.kind === "runner") {
      slab(21, 0, 24, 45, "#5a6694"); disc(0, 0, 30, hit ? "#fff3d9" : "#050817"); slab(0, 0, 60, 18, "#5a6694"); disc(16, 7, 4, "#5ff0d0"); disc(16, -7, 4, "#5ff0d0");
      g.save(); g.translate(e.swing > 0 ? 26 : 0, 34); g.rotate(e.swing > 0 ? -.7 : 0); slab(26, 0, 62, 9, "#c3c5d8"); disc(0, 0, 11, "#5a6694"); g.restore(); disc(0, -34, 11, "#5a6694"); return;
    }
    disc(0, 0, 30, hit ? "#fff3d9" : "#e9bf97"); slab(-2, 0, 44, 48, "#5a6694"); slab(20, 0, 10, 38, "#8ea2f0");
    gun(30, 46, "#e9bf97", up);
  }

  function draw() {
    aimCam();
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = "#0a1130"; g.fillRect(0, 0, cv.width, cv.height);
    g.fillStyle = "#14215a"; g.fillRect(X(-500), Y(650), 1150 * sc, 1300 * sc);
    g.strokeStyle = "rgb(195 197 216 / .055)"; g.lineWidth = Math.max(1, sc); g.beginPath();
    for (var i = -500; i <= 650; i += 50) { g.moveTo(X(i), Y(650)); g.lineTo(X(i), Y(-650)); }
    for (i = -650; i <= 650; i += 50) { g.moveTo(X(-500), Y(i)); g.lineTo(X(650), Y(i)); }
    g.stroke();

    // way out, and the gold
    var beat = still.matches ? .5 : .5 + .5 * Math.sin(s.t * 4);
    g.fillStyle = s.gold ? "rgb(247 193 86 / " + (.18 + .16 * beat) + ")" : "rgb(195 197 216 / .08)"; g.fillRect(X(-500), Y(625), 90 * sc, 150 * sc);
    slab(X(-497), Y(550), 14 * sc, 150 * sc, s.gold ? "#f7c156" : "#46528f");
    if (!s.gold) {
      var glow = g.createRadialGradient(X(GOLD.x), Y(GOLD.y), 0, X(GOLD.x), Y(GOLD.y), 90 * sc);
      glow.addColorStop(0, "rgb(247 193 86 / " + (.35 + .2 * beat) + ")"); glow.addColorStop(1, "rgb(247 193 86 / 0)");
      g.fillStyle = glow; g.fillRect(X(GOLD.x - 90), Y(GOLD.y + 90), 180 * sc, 180 * sc);
      slab(X(GOLD.x), Y(GOLD.y), 24 * sc, 34 * sc, "#f7c156"); slab(X(GOLD.x - 3), Y(GOLD.y + 3), 12 * sc, 20 * sc, "#ffe9a6");
    }

    s.guards.forEach(function (e) {
      var wide = e.kind === "backup" ? 35 : 30, far = e.kind === "backup" ? 725 : SIGHT, c = e.sees ? "255 122 92" : "255 233 166";
      var f = g.createRadialGradient(X(e.x), Y(e.y), 0, X(e.x), Y(e.y), far * sc);
      f.addColorStop(0, "rgb(" + c + " / .5)"); f.addColorStop(1, "rgb(" + c + " / .12)");
      light(e, wide * RAD, far); g.fillStyle = f; g.fill();
      if (e.kind !== "backup") { light(e, Math.PI, NEAR); g.fillStyle = "rgb(" + c + " / .07)"; g.fill(); }
    });

    WALLS.forEach(function (w) { g.fillStyle = "rgb(5 8 23 / .45)"; g.fillRect(X(w.l), Y(w.t - 14), w.w * sc, w.h * sc); });
    WALLS.forEach(function (w) { g.fillStyle = "#33427f"; g.fillRect(X(w.l), Y(w.t), w.w * sc, w.h * sc); });
    WALLS.forEach(function (w, i) { if (i > 6) return; g.fillStyle = "#3e4e92"; g.fillRect(X(w.l + 8), Y(w.t - 8), (w.w - 16) * sc, (w.h - 16) * sc); });

    s.shots.forEach(function (b) { disc(X(b.x), Y(b.y), 5 * sc, b.mine ? "#ffe9a6" : "#ff7a5c"); });
    s.guards.forEach(function (e) {
      at(e, e.rot * RAD, function () { body(e); });
      if (e.hp < e.k.hp || e.sees) {
        g.fillStyle = "#050817"; g.fillRect(X(e.x - 40), Y(e.y + 74), 80 * sc, 12 * sc);
        g.fillStyle = "#fff3d9"; g.fillRect(X(e.x - 37), Y(e.y + 71), 74 * sc * e.hp / e.k.hp, 6 * sc);
      }
      if (e.pop > 0) { g.fillStyle = "#ff7a5c"; g.textAlign = "center"; g.font = "900 " + 54 * sc + "px Gabarito, sans-serif"; g.fillText("!", X(e.x), Y(e.y + 88)); }
    });
    if (mode !== "demo") {
      at(s.p, s.p.aim, function () {
        if (s.gold) disc(-24, 0, 22, "#f7c156");
        disc(0, 0, 30, s.p.hurt > 0 ? "#ff7a5c" : "#fff3d9");
        g.strokeStyle = "#3554c8"; g.lineWidth = 9; g.beginPath(); g.arc(0, 0, 24, -1.1, 1.1); g.stroke();
        gun(27, 46, "#c3c5d8", firing || keys.Space);
      });
      pointer(s.gold ? EXIT : GOLD);
    }
    s.bits.forEach(function (b) { g.globalAlpha = Math.min(1, b.t * 4); disc(X(b.x), Y(b.y), 4 * sc, b.c); }); g.globalAlpha = 1;
    if (stick) { g.strokeStyle = "rgb(255 243 217 / .5)"; g.lineWidth = 3 * dpr; g.beginPath(); g.arc(stick.x * dpr, stick.y * dpr, 46 * dpr, 0, 6.3); g.stroke(); disc((stick.x + stick.dx * 46) * dpr, (stick.y - stick.dy * 46) * dpr, 20 * dpr, "rgb(255 243 217 / .8)"); }
  }
  // an arrow at the edge while the goal is off screen
  function pointer(o) {
    var x = X(o.x), y = Y(o.y), m = 34 * dpr;
    if (x > 0 && x < cv.width && y > 0 && y < cv.height) return;
    var a = Math.atan2(y - Y(s.p.y), x - X(s.p.x));
    g.save(); g.translate(Math.max(m, Math.min(cv.width - m, x)), Math.max(m, Math.min(cv.height - m, y))); g.rotate(a); g.scale(dpr, dpr);
    g.fillStyle = "#f7c156"; g.beginPath(); g.moveTo(18, 0); g.lineTo(-10, -14); g.lineTo(-10, 14); g.fill(); g.restore();
  }

  var shown = "";
  function hud() {
    var goal = s.gold ? "Get out" : "Take the gold", now = [s.p.hp, s.guards.length, goal].join();
    if (now === shown) return;
    shown = now; ui.hp.textContent = s.p.hp; ui.left.textContent = s.guards.length; ui.goal.textContent = goal;
  }

  /* loop: runs only while the map is on screen */
  var raf = 0, seen = false, last = 0, left = 0;
  function frame(t) {
    raf = 0;
    if (!seen || document.hidden || mode === "over" || (mode === "demo" && still.matches)) return;
    left += Math.min(.1, (t - last) / 1000); last = t;
    while (left >= DT && mode !== "over") { step(); left -= DT; }
    draw(); hud(); raf = requestAnimationFrame(frame);
  }
  function wake() { if (!raf && seen) { last = performance.now(); left = 0; raf = requestAnimationFrame(frame); } }
  function drop() { keys = {}; firing = false; stick = null; }
  function start() {
    reset(); drop(); mouse = null; mode = box.dataset.mode = "play"; ui.say.textContent = "";
    ui.cover.hidden = true; cv.focus({ preventScroll: true }); wake();
  }
  function end(won) {
    var spare = s.guards.length;
    mode = box.dataset.mode = "over"; drop();
    ui.text.textContent = won ? "You got out with the gold in " + Math.round(s.t) + " seconds." : s.gold ? "They caught you with the gold." : "They caught you. " + (spare > 5 ? "Wait for the light to turn away, then go." : "Try sneaking past a few.");
    ui.play.textContent = "Play again"; ui.cover.hidden = false; ui.play.focus({ preventScroll: true }); hud();
  }

  var GAME_KEYS = /^(Key[WASD]|Arrow(Up|Down|Left|Right)|Space)$/;
  window.addEventListener("keydown", function (e) {
    if (mode !== "play" || !seen || e.ctrlKey || e.metaKey || e.altKey || !GAME_KEYS.test(e.code) || (e.target !== cv && e.target !== document.body)) return;
    keys[e.code] = true; e.preventDefault();
  });
  window.addEventListener("keyup", function (e) { delete keys[e.code]; });
  window.addEventListener("blur", drop);
  ui.play.addEventListener("click", start);

  function spot(e) { var b = cv.getBoundingClientRect(); return { x: (e.clientX - b.left) / b.width, y: (e.clientY - b.top) / b.height, px: e.clientX - b.left, py: e.clientY - b.top }; }
  cv.addEventListener("pointerdown", function (e) {
    if (mode !== "play" || e.button) return;
    var m = spot(e); cv.setPointerCapture(e.pointerId);
    if (e.pointerType === "mouse") { mouse = m; firing = true; } else if (!stick) stick = { id: e.pointerId, x: m.px, y: m.py, dx: 0, dy: 0 };
    e.preventDefault(); cv.focus({ preventScroll: true });
  });
  cv.addEventListener("pointermove", function (e) {
    var m = spot(e);
    if (e.pointerType === "mouse") { mouse = m; return; }
    if (!stick || stick.id !== e.pointerId) return;
    var dx = (m.px - stick.x) / 46, dy = (stick.y - m.py) / 46, d = Math.max(1, Math.hypot(dx, dy));
    stick.dx = dx / d; stick.dy = dy / d;
  });
  ["pointerup", "pointercancel"].forEach(function (n) {
    cv.addEventListener(n, function (e) { if (e.pointerType === "mouse") firing = false; else if (stick && stick.id === e.pointerId) stick = null; });
    ui.fire.addEventListener(n, function () { firing = false; });
  });
  ui.fire.addEventListener("pointerdown", function (e) { if (mode !== "play") return; ui.fire.setPointerCapture(e.pointerId); firing = "auto"; e.preventDefault(); });
  ui.fire.addEventListener("contextmenu", function (e) { e.preventDefault(); });

  reset();
  new ResizeObserver(size).observe(cv);
  new IntersectionObserver(function (e) { seen = e[0].isIntersecting; if (!seen) drop(); wake(); }, { threshold: .15 }).observe(cv);
  document.addEventListener("visibilitychange", wake);
  if (location.hash === "#play") root.scrollIntoView();
})();
