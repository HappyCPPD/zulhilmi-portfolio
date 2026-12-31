// Arena shooter in the browser. The arena, waves, guns, enemies, damage and drops are read from
// the Unity project. Changed for the browser: colours, a slightly wider view on small screens and
// a touch mode that aims for you.
(function () {
  "use strict";
  var root = document.getElementById("play");
  if (!root) return;
  root.innerHTML =
    '<div class="raid swarm" data-mode="demo">' +
      '<dl class="hud"><div><dt>Health</dt><dd data-ui="hp">100</dd></div><div><dt>Wave</dt><dd data-ui="wave">1</dd></div><div><dt>Score</dt><dd data-ui="score">0</dd></div><div class="goal"><dt>Gun</dt><dd data-ui="gun">Shotgun 8/8</dd></div></dl>' +
      '<div class="table-view raid-view"><canvas tabindex="0" role="img" aria-label="Top-down arena with walls. You are a triangle and the enemies are hexagons."></canvas>' +
        '<div class="cover" data-ui="cover"><p data-ui="text">Five waves, then the boss.</p><button class="btn btn-solid" type="button" data-ui="play">Play</button></div></div>' +
      '<div class="pads"><button type="button" data-do="dash">Dash</button><button type="button" data-do="swap">Swap gun</button><button type="button" data-do="reload">Reload</button></div>' +
      '<p class="hint">Move with WASD, aim with the mouse and hold to shoot. Shift dashes, 1 and 2 swap guns and R reloads. Without a mouse, hold Space to shoot at the nearest enemy.</p>' +
      '<p class="hint-touch">Drag to move. You shoot at the nearest enemy on your own.</p>' +
      '<p class="sr" role="status" data-ui="say"></p>' +
    "</div>";
  var box = root.querySelector(".swarm"), cv = root.querySelector("canvas"), g = cv.getContext("2d"), ui = {};
  root.querySelectorAll("[data-ui]").forEach(function (e) { ui[e.dataset.ui] = e; });
  var still = window.matchMedia("(prefers-reduced-motion: reduce)"), DT = .02, RAD = Math.PI / 180;

  // centre x, centre y, width, height
  var OX = 4.44593, OY = -2.23134, WALLS = [[0, 10, 31, 1], [0, -10, 31, 1], [15, 0, 1, 21], [-15, 0, 1, 21], [OX + 8.024, OY + .531, 4.12, 1], [OX - 4.506, OY + 10.431, 1, 3.58], [OX + .324, OY - 3.779, 1, 3.58], [OX - 14.126, OY - 2.899, 4.12, 1], [OX - 12.846, OY + 5.391, 4.12, 1]];
  var GUNS = [{ name: "Shotgun", size: 8, shots: 6, spread: 20, gap: .5, hit: 30, load: 2.25 }, { name: "Rifle", size: 15, shots: 1, spread: 0, gap: .1, hit: 50, load: 1.25 }];
  var KINDS = {
    plain: { hp: 100, v: 1, hit: 10, c: "#fff3d9", per: 50, drop: .025 },
    fast: { hp: 150, v: 2, hit: 15, c: "#5b78f0", per: 50, drop: .025 },
    split: { hp: 150, v: 1.25, hit: 10, c: "#ff7a72", per: 50, drop: .025 },
    half: { hp: 50, v: 1.25, hit: 10, c: "#ff7a72", per: 50, drop: 0, r: .25 },
    gunner: { hp: 75, v: .5, hit: 5, c: "#f7d356", per: 25, drop: .05 },
    boss: { hp: 5000, v: 2, hit: 15, c: "#ffffff", per: 50, drop: 0, r: 1.5 }
  };
  var WAVES = [[["plain", 8]], [["plain", 10], ["split", 3]], [["plain", 6], ["fast", 5]], [["plain", 5], ["split", 5], ["fast", 5]], [["plain", 3], ["split", 5], ["fast", 5], ["gunner", 3]], "boss"];

  var s, mode = "demo", keys = {}, mouse = null, firing = false, stick = null, touch = false;
  function reset() {
    s = { p: { x: 0, y: 0, vx: 0, vy: 0, hp: 100, dash: 100, a: 0, hurt: 0, power: 0 }, gun: 0, ammo: [8, 15], gap: 0, load: 0, foes: [], shots: [], bits: [], drops: [], wave: -1, queue: [], next: 0, rest: 1, score: 0, t: 0, boss: 0, shake: 0, cam: { x: 0, y: 0 }, call: 0 };
  }

  /* walls push circles out */
  function out(o, r) {
    var hit = false;
    WALLS.forEach(function (w) {
      var dx = o.x - w[0], dy = o.y - w[1], qx = Math.max(-w[2] / 2, Math.min(w[2] / 2, dx)), qy = Math.max(-w[3] / 2, Math.min(w[3] / 2, dy)), ex = dx - qx, ey = dy - qy, d = Math.hypot(ex, ey);
      if (d >= r) return;
      hit = true;
      if (d < 1e-4) { if (w[2] / 2 - Math.abs(dx) < w[3] / 2 - Math.abs(dy)) { ex = Math.sign(dx) || 1; ey = 0; } else { ex = 0; ey = Math.sign(dy) || 1; } d = 0; } else { ex /= d; ey /= d; }
      o.x += ex * (r - d); o.y += ey * (r - d); var v = o.vx * ex + o.vy * ey; if (v < 0) { o.vx -= ex * v; o.vy -= ey * v; }
    });
    return hit;
  }
  function spawn(kind, x, y) {
    var k = KINDS[kind], i = 0;
    if (x == null) do { x = (Math.random() * 2 - 1) * 13; y = (Math.random() * 2 - 1) * 8.6; } while (Math.hypot(x - s.p.x, y - s.p.y) < 5.5 && i++ < 40);
    s.foes.push({ kind: kind, k: k, r: k.r || .5, x: x, y: y, vx: 0, vy: 0, hp: k.hp, hurt: 0, a: Math.random() * 6, gap: 2, born: .35 });
  }
  function nextWave() {
    s.wave++; s.call = 2; var w = WAVES[s.wave]; s.queue = [];
    if (w === "boss") { s.boss = 200; s.b1 = 2.5; s.b2 = 3; spawn("boss", 0, s.p.y > 0 ? -6 : 6); return; }
    w.forEach(function (q) { for (var i = 0; i < q[1]; i++) s.queue.push(q[0]); }); s.next = .5;
  }
  function near() { return s.foes.slice().sort(function (a, b) { return Math.hypot(a.x - s.p.x, a.y - s.p.y) - Math.hypot(b.x - s.p.x, b.y - s.p.y); })[0]; }
  function bit(x, y, c, n, v) { for (var i = 0; i < n; i++) { var a = Math.random() * 6.3, q = Math.random() * v; s.bits.push({ x: x, y: y, vx: Math.cos(a) * q, vy: Math.sin(a) * q, t: .25 + Math.random() * .4, c: c }); } }

  function step() {
    var p = s.p; s.t += DT; s.gap -= DT; s.shake *= .88; if (s.call > 0) s.call -= DT; if (p.hurt > 0) p.hurt -= DT; if (p.power > 0) p.power -= DT;
    p.dash = Math.min(100, p.dash + 17.5 * DT);
    var x = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0), y = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0), d = Math.hypot(x, y);
    if (stick) { x = stick.dx; y = stick.dy; } else if (d) { x /= d; y /= d; }
    if (mode === "play") {
      p.vx += x * 6 * DT; p.vy += y * 6 * DT;
      if (keys.dash) { keys.dash = false; if (p.dash >= 100 && (x || y)) { p.dash = 0; p.vx += x * 150 * DT; p.vy += y * 150 * DT; s.shake = .12; bit(p.x, p.y, "#5ff0d0", 14, 5); } }
    }
    p.vx /= 1 + 2 * DT; p.vy /= 1 + 2 * DT; p.x += p.vx * DT; p.y += p.vy * DT; out(p, .36);
    var auto = touch || keys.Space, aim = auto || !mouse ? near() : { x: s.cam.x + mouse.x, y: s.cam.y + mouse.y };
    if (aim) p.a = Math.atan2(aim.y - p.y, aim.x - p.x);
    var G = GUNS[s.gun];
    if (s.load > 0) { s.load -= DT; if (s.load <= 0) s.ammo[s.gun] = G.size; }
    else if (mode === "play" && (firing || auto && aim && Math.hypot(aim.x - p.x, aim.y - p.y) < 9) && s.gap <= 0) {
      s.gap = G.gap; s.ammo[s.gun]--; s.shake = Math.max(s.shake, .07);
      for (var i = 0; i < G.shots; i++) { var a = p.a + (Math.random() * 2 - 1) * G.spread * RAD; s.shots.push({ x: p.x + Math.cos(p.a) * .55, y: p.y + Math.sin(p.a) * .55, vx: Math.cos(a) * 10, vy: Math.sin(a) * 10, t: 2.5, hit: G.hit * (p.power > 0 ? 1.5 : 1), mine: true }); }
      if (!s.ammo[s.gun]) s.load = G.load;
    }
    if (mode === "play") waves();
    s.foes.forEach(function (f) {
      if (f.born > 0) { f.born -= DT; return; }
      if (f.hurt > 0) f.hurt -= DT;
      var dx = p.x - f.x, dy = p.y - f.y, q = Math.hypot(dx, dy) || 1, sp = f.k.v * 2 * DT;
      f.vx = (f.vx + dx / q * sp) / (1 + DT); f.vy = (f.vy + dy / q * sp) / (1 + DT); f.a += DT * f.k.v;
      if (f.kind === "gunner" && (f.gap -= DT) <= 0) { f.gap = 2; s.shots.push({ x: f.x + dx / q * .7, y: f.y + dy / q * .7, vx: dx / q * 8, vy: dy / q * 8, t: 2.5, hit: 15 }); }
      f.x += f.vx * DT; f.y += f.vy * DT; out(f, f.r * .9);
      if (q < f.r + .4 && mode === "play") {   // a hit throws you back with a force of 250
        p.hp -= f.k.hit; p.hurt = .1; s.shake = .3; p.vx += dx / q * 250 * DT * 1.2; p.vy += dy / q * 250 * DT * 1.2; f.vx -= dx / q * 2; f.vy -= dy / q * 2; if (p.hp <= 0) return end(false);
      }
    });
    for (var m = 0; m < s.foes.length; m++) for (var n = m + 1; n < s.foes.length; n++) { var A = s.foes[m], B = s.foes[n], ex = B.x - A.x, ey = B.y - A.y, e = Math.hypot(ex, ey) || .01, o = (A.r + B.r) * .92 - e; if (o > 0) { var wa = B.r / (A.r + B.r); A.x -= ex / e * o * wa; A.y -= ey / e * o * wa; B.x += ex / e * o * (1 - wa); B.y += ey / e * o * (1 - wa); } }
    s.shots = s.shots.filter(function (b) {
      b.x += b.vx * DT; b.y += b.vy * DT; b.t -= DT;
      if (b.t <= 0) return false;
      if (WALLS.some(function (w) { return Math.abs(b.x - w[0]) < w[2] / 2 + .1 && Math.abs(b.y - w[1]) < w[3] / 2 + .1; })) { bit(b.x, b.y, "#c3c5d8", 3, 3); return false; }
      if (!b.mine) { if (mode === "play" && Math.hypot(b.x - p.x, b.y - p.y) < .5) { p.hp -= b.hit; p.hurt = .1; s.shake = .25; if (p.hp <= 0) end(false); return false; } return true; }
      for (var i = 0; i < s.foes.length; i++) { var f = s.foes[i]; if (f.born <= 0 && Math.hypot(b.x - f.x, b.y - f.y) < f.r + .125) { f.hp -= b.hit; f.hurt = .1; f.vx += b.vx * .04 / f.r; f.vy += b.vy * .04 / f.r; bit(b.x, b.y, f.k.c, 3, 4); if (f.hp <= 0) die(f); return false; } }
      return true;
    });
    s.drops = s.drops.filter(function (o) { o.t += DT; if (Math.hypot(o.x - p.x, o.y - p.y) > .75) return o.t < 20; if (o.k === "heal") p.hp = Math.min(100, p.hp + 20); else p.power = 10; bit(o.x, o.y, "#5ff0d0", 12, 4); return false; });
    s.bits = s.bits.filter(function (b) { b.t -= DT; b.x += b.vx * DT; b.y += b.vy * DT; b.vx *= .95; b.vy *= .95; return b.t > 0; });
    s.cam.x += (p.x - s.cam.x) * .12; s.cam.y += (p.y - s.cam.y) * .12;
  }
  function die(f) {
    s.foes.splice(s.foes.indexOf(f), 1); s.score += f.k.hp / f.k.per; bit(f.x, f.y, f.k.c, 16, 6); s.shake = Math.max(s.shake, .12);
    if (f.kind === "split") { spawn("half", f.x - .3, f.y); spawn("half", f.x + .3, f.y); s.foes.slice(-2).forEach(function (h) { h.born = 0; }); }
    if (Math.random() < f.k.drop * 2) s.drops.push({ x: f.x, y: f.y, k: Math.random() < .5 ? "heal" : "power", t: 0 });
    if (f.kind === "boss") end(true);
  }
  function waves() {
    if (s.wave < 0) { if ((s.rest -= DT) <= 0) nextWave(); return; }
    if (WAVES[s.wave] === "boss") {
      s.boss -= DT; if (s.boss <= 0) return end(true);
      if (s.foes.length < 100) { if ((s.b1 -= DT) <= 0) { s.b1 = 2.5; spawn("fast"); } if ((s.b2 -= DT) <= 0) { s.b2 = 3; spawn("gunner"); } }
      return;
    }
    if (s.queue.length) { if ((s.next -= DT) <= 0) { s.next = .5; spawn(s.queue.shift()); } }
    else if (!s.foes.length) { s.rest = (s.rest <= 0 ? 1.2 : s.rest) - DT; if (s.rest <= 0) nextWave(); }
  }

  /* drawing */
  var W = 0, H = 0, z = 1, dpr = 1;
  function size() { dpr = Math.min(2, window.devicePixelRatio || 1); W = cv.width = Math.max(2, Math.round(cv.clientWidth * dpr)); H = cv.height = Math.max(2, Math.round(cv.clientHeight * dpr)); z = Math.max(H / 11.5, W / 19); draw(); }
  function X(x) { return (x - s.cam.x + s.sx) * z + W / 2; } function Y(y) { return H / 2 - (y - s.cam.y + s.sy) * z; }
  function hex(x, y, r, a, c) { g.fillStyle = c; g.beginPath(); for (var i = 0; i < 6; i++) g.lineTo(X(x + Math.cos(a + i * Math.PI / 3) * r), Y(y + Math.sin(a + i * Math.PI / 3) * r)); g.fill(); }
  function disc(x, y, r, c) { g.fillStyle = c; g.beginPath(); g.arc(X(x), Y(y), r * z, 0, 6.3); g.fill(); }
  function draw() {
    if (!s || !W) return;
    var k = still.matches ? 0 : s.shake; s.sx = (Math.random() - .5) * k; s.sy = (Math.random() - .5) * k;
    g.fillStyle = "#050a20"; g.fillRect(0, 0, W, H); g.fillStyle = "#14215a"; g.fillRect(X(-15), Y(10), 30 * z, 20 * z);
    g.strokeStyle = "rgb(255 243 217 / .05)"; g.lineWidth = dpr; g.beginPath(); for (var i = -15; i <= 15; i++) { g.moveTo(X(i), Y(-10)); g.lineTo(X(i), Y(10)); } for (i = -10; i <= 10; i++) { g.moveTo(X(-15), Y(i)); g.lineTo(X(15), Y(i)); } g.stroke();
    s.drops.forEach(function (o) { disc(o.x, o.y, .34 + Math.sin(o.t * 5) * .03, o.k === "heal" ? "#65df4a" : "#ff8a5c"); g.fillStyle = "#0a1130"; if (o.k === "heal") { g.fillRect(X(o.x - .18), Y(o.y + .055), .36 * z, .11 * z); g.fillRect(X(o.x - .055), Y(o.y + .18), .11 * z, .36 * z); } else { g.beginPath(); g.moveTo(X(o.x), Y(o.y + .2)); g.lineTo(X(o.x + .18), Y(o.y - .12)); g.lineTo(X(o.x - .18), Y(o.y - .12)); g.fill(); } });
    WALLS.forEach(function (w) { g.fillStyle = "#46528f"; g.fillRect(X(w[0] - w[2] / 2), Y(w[1] + w[3] / 2), w[2] * z, w[3] * z); });
    s.shots.forEach(function (b) { disc(b.x, b.y, .125, b.mine ? "#ffe9a6" : "#ff8a3c"); });
    s.foes.forEach(function (f) {
      if (f.born > 0) { g.globalAlpha = .4; hex(f.x, f.y, f.r * (1 - f.born), f.a, f.k.c); g.globalAlpha = 1; return; }
      hex(f.x, f.y, f.r, f.a, f.hurt > 0 ? "#ff2a2a" : f.k.c); if (f.kind === "gunner") disc(f.x, f.y, .18, "#0a1130");
      if (f.hp < f.k.hp) { var w = f.r * 1.7; g.fillStyle = "#050a20"; g.fillRect(X(f.x - w / 2), Y(f.y + f.r + .3), w * z, .13 * z); g.fillStyle = "#ff5b4a"; g.fillRect(X(f.x - w / 2), Y(f.y + f.r + .3), w * z * f.hp / f.k.hp, .13 * z); }
    });
    var p = s.p; g.save(); g.translate(X(p.x), Y(p.y)); g.rotate(-p.a); g.scale(z, z); g.fillStyle = p.hurt > 0 ? "#ff2a2a" : p.power > 0 ? "#ff8a5c" : "#5ff0d0"; g.beginPath(); g.moveTo(.58, 0); g.lineTo(-.42, .34); g.lineTo(-.25, 0); g.lineTo(-.42, -.34); g.fill(); g.restore();
    if (mode !== "demo") { g.lineWidth = .08 * z; g.strokeStyle = "rgb(255 243 217 / .2)"; g.beginPath(); g.arc(X(p.x), Y(p.y), .85 * z, 0, 6.3); g.stroke(); g.strokeStyle = s.load > 0 ? "#f7c156" : "#5ff0d0"; g.beginPath(); g.arc(X(p.x), Y(p.y), .85 * z, -1.57, -1.57 + 6.283 * (s.load > 0 ? 1 - s.load / GUNS[s.gun].load : p.dash / 100)); g.stroke(); }
    s.bits.forEach(function (b) { g.globalAlpha = Math.min(1, b.t * 4); g.fillStyle = b.c; g.fillRect(X(b.x) - .05 * z, Y(b.y) - .05 * z, .1 * z, .1 * z); }); g.globalAlpha = 1;
    if (s.call > 0 && mode === "play") { g.globalAlpha = Math.min(1, s.call * 1.5); g.fillStyle = "#fff3d9"; g.textAlign = "center"; g.font = "900 " + .9 * z + "px Gabarito, sans-serif"; g.fillText(WAVES[s.wave] === "boss" ? "Boss" : "Wave " + (s.wave + 1), W / 2, H * .24); g.globalAlpha = 1; }
    if (stick) { g.strokeStyle = "rgb(255 243 217 / .5)"; g.lineWidth = 3 * dpr; g.beginPath(); g.arc(stick.x * dpr, stick.y * dpr, 46 * dpr, 0, 6.3); g.stroke(); g.fillStyle = "rgb(255 243 217 / .8)"; g.beginPath(); g.arc((stick.x + stick.dx * 46) * dpr, (stick.y - stick.dy * 46) * dpr, 20 * dpr, 0, 6.3); g.fill(); }
  }
  var shown = "";
  function hud() {
    var G = GUNS[s.gun], now = [Math.max(0, Math.round(s.p.hp)), WAVES[s.wave] === "boss" ? "Boss" : Math.max(1, s.wave + 1), Math.round(s.score), G.name + (s.load > 0 ? " reloading" : " " + s.ammo[s.gun] + "/" + G.size)];
    if (now.join() === shown) return; shown = now.join(); ui.hp.textContent = now[0]; ui.wave.textContent = now[1]; ui.score.textContent = now[2]; ui.gun.textContent = now[3];
  }

  /* loop: runs only while the arena is on screen */
  var raf = 0, seen = false, last = 0, left = 0;
  function frame(t) { raf = 0; if (!seen || document.hidden || mode === "over" || (mode === "demo" && still.matches)) return; left += Math.min(.1, (t - last) / 1000); last = t; while (left >= DT && mode !== "over") { step(); left -= DT; } draw(); hud(); raf = requestAnimationFrame(frame); }
  function wake() { if (!raf && seen) { last = performance.now(); left = 0; raf = requestAnimationFrame(frame); } }
  function drop() { keys = {}; firing = false; stick = null; }
  function start() { reset(); drop(); mode = box.dataset.mode = "play"; ui.cover.hidden = true; ui.say.textContent = ""; cv.focus({ preventScroll: true }); cv.scrollIntoView({ block: "nearest" }); wake(); }
  function end(won) {
    if (mode !== "play") return; mode = box.dataset.mode = "over"; drop(); draw(); hud();
    ui.text.textContent = won ? "You beat the boss with a score of " + Math.round(s.score) + "." : "You reached " + (WAVES[s.wave] === "boss" ? "the boss" : "wave " + (s.wave + 1)) + " and scored " + Math.round(s.score) + ".";
    ui.play.textContent = "Play again"; ui.cover.hidden = false; ui.play.focus({ preventScroll: true });
  }
  function act(name) { if (mode !== "play") return; if (name === "dash") keys.dash = true; if (name === "swap") { s.gun = 1 - s.gun; s.load = s.ammo[s.gun] ? 0 : GUNS[s.gun].load; } if (name === "reload" && s.load <= 0 && s.ammo[s.gun] < GUNS[s.gun].size) s.load = GUNS[s.gun].load; }

  /* input */
  var USED = /^(Key[WASDR]|Arrow(Up|Down|Left|Right)|Space|Shift(Left|Right)|Digit[12])$/;
  window.addEventListener("keydown", function (e) {
    if (mode !== "play" || !seen || e.ctrlKey || e.metaKey || e.altKey || !USED.test(e.code) || (e.target !== cv && e.target !== document.body)) return;
    e.preventDefault(); if (e.repeat) return;
    if (/^Shift/.test(e.code)) act("dash"); else if (e.code === "KeyR") act("reload"); else if (/^Digit/.test(e.code)) { if (s.gun !== Number(e.code[5]) - 1) act("swap"); } else keys[e.code] = true;
  });
  window.addEventListener("keyup", function (e) { delete keys[e.code]; }); window.addEventListener("blur", drop);
  root.querySelectorAll("[data-do]").forEach(function (b) { b.addEventListener("pointerdown", function (e) { e.preventDefault(); act(b.dataset.do); }); b.addEventListener("click", function (e) { if (!e.detail) act(b.dataset.do); }); });
  ui.play.addEventListener("click", start);
  function spot(e) { var b = cv.getBoundingClientRect(); return { px: e.clientX - b.left, py: e.clientY - b.top, x: ((e.clientX - b.left) * dpr - W / 2) / z, y: (H / 2 - (e.clientY - b.top) * dpr) / z }; }
  cv.addEventListener("pointerdown", function (e) { if (mode !== "play" || e.button) return; var m = spot(e); e.preventDefault(); cv.setPointerCapture(e.pointerId); cv.focus({ preventScroll: true }); if (e.pointerType === "mouse") { touch = false; mouse = m; firing = true; } else { touch = true; if (!stick) stick = { id: e.pointerId, x: m.px, y: m.py, dx: 0, dy: 0 }; } });
  cv.addEventListener("pointermove", function (e) { var m = spot(e); if (e.pointerType === "mouse") { mouse = m; return; } if (!stick || stick.id !== e.pointerId) return; var dx = (m.px - stick.x) / 46, dy = (stick.y - m.py) / 46, d = Math.max(1, Math.hypot(dx, dy)); stick.dx = dx / d; stick.dy = dy / d; });
  ["pointerup", "pointercancel"].forEach(function (n) { cv.addEventListener(n, function (e) { if (e.pointerType === "mouse") firing = false; else if (stick && stick.id === e.pointerId) stick = null; }); });

  reset(); ["plain", "fast", "split", "gunner", "plain", "fast"].forEach(function (k, i) { var at = [[5.2, 1.4], [1, 3.4], [-4.6, 2.4], [-5.6, -1.6], [4.4, -2.6], [7, -1]][i]; spawn(k, at[0], at[1]); s.foes[i].born = 0; });
  new ResizeObserver(size).observe(cv);
  new IntersectionObserver(function (e) { seen = e[0].isIntersecting; if (!seen) drop(); wake(); }, { threshold: .15 }).observe(cv);
  document.addEventListener("visibilitychange", wake);
  if (location.hash === "#play") root.scrollIntoView();
})();
