// The obstacle race in the browser. The terrain, gates, walls, crates, cannons, walkers and the
// car's numbers are read from the Unity scene; the physics here is written for this page.
// Changed for the browser: it is night, the ragdolls and the cannons are simpler models, the best line
// is marked with arrows, and the car can be put back on the track.
(function () {
  "use strict";
  var root = document.getElementById("raceGame") || document.getElementById("play");
  if (!root) return;
  root.innerHTML =
    '<div class="race" data-mode="demo">' +
      '<dl class="hud"><div><dt>Time</dt><dd data-ui="time">0.0</dd></div><div><dt>km/h</dt><dd data-ui="speed">0</dd></div><div><dt>Best</dt><dd data-ui="best">None</dd></div></dl>' +
      '<div class="table-view race-view"><canvas tabindex="0" role="img" aria-label="A small race car at the start of an obstacle course in a valley at night"></canvas>' +
        '<canvas class="race-map" data-ui="map" width="256" height="274" aria-hidden="true"></canvas>' +
        '<button class="sling-next" type="button" data-ui="back" hidden>Back to the track</button>' +
        '<div class="cover" data-ui="cover"><p data-ui="text" hidden></p><button class="btn btn-solid" type="button" data-ui="play">Start the race</button></div></div>' +
      '<div class="pads" data-ui="pads" hidden><button type="button" data-key="KeyA">Left</button><button type="button" data-key="KeyD">Right</button><button type="button" data-key="ShiftLeft">Drift</button><button type="button" data-key="Space">Shoot</button></div>' +
      '<p class="sling-tip" data-ui="tip"></p><p class="sr" role="status" data-ui="say"></p>' +
    "</div>";
  var box = root.querySelector(".race"), cv = root.querySelector("canvas"), ui = {};
  root.querySelectorAll("[data-ui]").forEach(function (e) { ui[e.dataset.ui] = e; });
  var touch = window.matchMedia("(hover: none)").matches, still = window.matchMedia("(prefers-reduced-motion: reduce)");
  ui.tip.textContent = touch ? "The car drives by itself. Steer, drift through corners and shoot the walls down." : "Drive with WASD or the arrow keys. Hold Shift to drift, press Space to shoot the walls down and R to get back on the track.";

  /* the project's numbers */
  var MAX = 30, ACCEL = 12.5, TURN = 60, DRIFT = 120, G = 9.81, DT = .02, RELOAD = 1, SHOT = 20, BLAST = 7, RANGE = 42, WALK = 8, CHASE = 30, STEP = 1;

  var D, T, hgt, mode = "demo", keys = {}, s;
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function ground(x, z) {
    var gx = clamp((x - D.ox) / D.cell, 0, D.w - 1.001), gz = clamp((z - D.oz) / D.cell, 0, D.h - 1.001), i = gx | 0, j = gz | 0, u = gx - i, v = gz - j, k = j * D.w + i;
    return (hgt[k] * (1 - u) + hgt[k + 1] * u) * (1 - v) + (hgt[k + D.w] * (1 - u) + hgt[k + D.w + 1] * u) * v;
  }
  function turnBy(q, x, y, z) {   // rotate a vector by a quaternion
    var a = 2 * (q[1] * z - q[2] * y), b = 2 * (q[2] * x - q[0] * z), c = 2 * (q[0] * y - q[1] * x);
    return [x + q[3] * a + q[1] * c - q[2] * b, y + q[3] * b + q[2] * a - q[0] * c, z + q[3] * c + q[0] * b - q[1] * a];
  }
  // slabs you can drive on
  function slab(t) { var q = t.slice(3, 7); return { x: t[0], y: t[1], z: t[2], q: q, s: t.slice(7), X: turnBy(q, 1, 0, 0), Y: turnBy(q, 0, 1, 0), Z: turnBy(q, 0, 0, 1) }; }
  function top(b, x, z) {
    var dx = x - b.x, dz = z - b.z, dy = (b.s[1] / 2 - b.Y[0] * dx - b.Y[2] * dz) / b.Y[1];
    var lx = dx * b.X[0] + dy * b.X[1] + dz * b.X[2], lz = dx * b.Z[0] + dy * b.Z[1] + dz * b.Z[2];
    return Math.abs(lx) <= b.s[0] / 2 + .3 && Math.abs(lz) <= b.s[2] / 2 + .3 ? b.y + dy : -1e9;
  }
  // walls that block you, as a flat box seen from above
  function wall(t) {
    var b = slab(t), ax = [b.X, b.Y, b.Z].map(function (v, i) { return { v: v, h: b.s[i] / 2 }; }), up = 0;
    ax.forEach(function (a, i) { if (Math.abs(a.v[1]) > Math.abs(ax[up].v[1])) up = i; });
    var flat = ax.filter(function (a, i) { return i !== up; });
    b.u = flat[0].v; b.hu = flat[0].h; b.v = flat[1].v; b.hv = flat[1].h; b.hy = ax[up].h; return b;
  }

  function reset() {
    s = { t: 0, run: false, x: 94.5, z: 29.5, y: 0, vy: 0, a: -Math.PI / 2, v: 0, at: 0, up: [0, 1, 0], air: false, cd: 0, shots: [], bombs: [], bits: [], ride: null, jolt: 0, drift: 0, spin: 0, steer: 0, clock: 0, boom: [] };
    s.walls = D.walls.map(wall);
    s.gates = []; s.lift = null;
    D.gates.forEach(function (g) {
      var w = wall(g.t); w.A = g.a; w.B = g.b; w.v0 = g.v; w.hold = g.w; w.p = 0; w.dir = 1; w.wait = 0; w.len = Math.hypot(g.a[0] - g.b[0], g.a[1] - g.b[1], g.a[2] - g.b[2]); w.x = g.a[0]; w.y = g.a[1]; w.z = g.a[2];
      if (g.w) s.lift = w; else s.gates.push(w);
    });
    s.slabs = D.boxes.map(slab).concat(s.lift);
    s.guns = D.cannons.map(function (c) { return { x: c[0], y: c[1], z: c[2], cd: 0, a: 0 }; });
    s.legs = D.walkers.map(function (w) { return walker(w[0], w[2]); });
    s.dolls = D.robots.map(function (r, i) { return doll(r[0], r[1], i); });
    s.soft = D.soft.map(function (c) { return crate(c); }); s.softOn = false;
  }

  /* walkers: the body slides after you and each foot steps when it has drifted too far */
  function walker(x, z) {
    var w = { x: x, z: z, vx: 0, vz: 0, legs: [] };
    [[-1, -1], [1, 1], [1, -1], [-1, 1]].forEach(function (o, i) { w.legs.push({ ox: o[0], oz: o[1], x: x + o[0] * 6, z: z + o[1] * 6, y: 0, t: 1, pair: i < 2 ? 1 - i : 5 - i }); });
    return w;
  }
  function walk(w) {
    var dx = s.x - w.x, dz = s.z - w.z, d = Math.hypot(dx, dz) || 1, go = d <= CHASE && mode === "play" ? WALK : 0;
    w.vx += (dx / d * go - w.vx) * .5 * DT * 8; w.vz += (dz / d * go - w.vz) * .5 * DT * 8;
    if (ground(w.x + w.vx * .4, w.z + w.vz * .4) < 3) { w.x += w.vx * DT; w.z += w.vz * DT; } else { w.vx = w.vz = 0; }
    w.legs.forEach(function (l) {
      var hx = w.x + l.ox * 6, hz = w.z + l.oz * 6, far = Math.hypot(hx - l.x, hz - l.z);
      if (l.t >= 1 && far > STEP && w.legs[l.pair].t >= 1) { l.t = 0; l.sx = l.x; l.sz = l.z; l.tx = hx + w.vx * .3; l.tz = hz + w.vz * .3; }
      if (l.t < 1) {
        l.t = Math.min(1, l.t + DT / .35); l.x = l.sx + (l.tx - l.sx) * l.t; l.z = l.sz + (l.tz - l.sz) * l.t; l.y = Math.sin(l.t * Math.PI) * .5 + ground(l.x, l.z);
        if (l.t === 1 && Math.hypot(l.x - s.x, l.z - s.z) < 1.5 && s.y < 1) { s.v *= .55; s.vy = 3; s.y += .05; s.jolt = .3; }
      }
    });
  }

  /* soft crates: eight corners held together by springs between every pair */
  var PAIRS = []; (function () { for (var i = 0; i < 8; i++) for (var j = i + 1; j < 8; j++) { var n = [i ^ j].map(function (b) { return (b & 1) + (b >> 1 & 1) + (b >> 2 & 1); })[0]; PAIRS.push([i, j, Math.sqrt(n)]); } })();
  function crate(c) {
    var p = [], h = c[3] / 2; for (var i = 0; i < 8; i++) p.push(c[0] + (i & 1 ? h : -h), c[1] + (i & 2 ? h : -h), c[2] + (i & 4 ? h : -h));
    return { p: p, o: p.slice(), s: c[3], still: 0 };
  }
  function crates() {
    var all = s.soft, i, j, k, n = all.length, r = 1.18;
    for (i = 0; i < n; i++) {
      var c = all[i], p = c.p, o = c.o, move = 0;
      var near = Math.abs(cx(c) - s.x) < 7 && Math.abs(cz(c) - s.z) < 7;
      if (near) c.still = 0; if (c.still > 40) continue;
      for (k = 0; k < 24; k += 3) {
        var vx = (p[k] - o[k]) * .985, vy = (p[k + 1] - o[k + 1]) * .985, vz = (p[k + 2] - o[k + 2]) * .985; move += Math.abs(vx) + Math.abs(vy) + Math.abs(vz);
        o[k] = p[k]; o[k + 1] = p[k + 1]; o[k + 2] = p[k + 2]; p[k] += vx; p[k + 1] += vy - G * DT * DT; p[k + 2] += vz;
      }
      c.still = move < .06 ? c.still + 1 : 0;
      for (var it = 0; it < 3; it++) for (j = 0; j < PAIRS.length; j++) {
        var a = PAIRS[j][0] * 3, b = PAIRS[j][1] * 3, L = PAIRS[j][2] * c.s, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-4, f = (d - L) / d * .16;
        p[a] += dx * f; p[a + 1] += dy * f; p[a + 2] += dz * f; p[b] -= dx * f; p[b + 1] -= dy * f; p[b + 2] -= dz * f;
      }
      for (k = 0; k < 24; k += 3) {
        if (p[k + 1] < .02) { p[k + 1] = .02; o[k] += (p[k] - o[k]) * .35; o[k + 2] += (p[k + 2] - o[k + 2]) * .35; }
        if (near) { var ex = p[k] - s.x, ey = p[k + 1] - s.y - .6, ez = p[k + 2] - s.z, e = Math.hypot(ex, ey, ez); if (e < 1.75) { var m = (1.75 - e) / (e || 1); p[k] += ex * m; p[k + 1] += Math.max(0, ey) * m + .01; p[k + 2] += ez * m; if (mode === "play") s.v *= .996; } }
      }
    }
    for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) {
      var A = all[i], B = all[j]; if (A.still > 40 && B.still > 40) continue;
      var qx = cx(B) - cx(A), qz = cz(B) - cz(A), qy = cy(B) - cy(A), q = qx * qx + qy * qy + qz * qz; if (q > 4 * r * r || q < 1e-6) continue;
      q = Math.sqrt(q); var g = (2 * r - q) / q * .3; if (A.still > 40) A.still = 0; if (B.still > 40) B.still = 0;
      for (k = 0; k < 24; k += 3) { A.p[k] -= qx * g; A.p[k + 1] -= qy * g; A.p[k + 2] -= qz * g; B.p[k] += qx * g; B.p[k + 1] += qy * g; B.p[k + 2] += qz * g; }
    }
  }
  function cx(c) { return (c.p[0] + c.p[21]) / 2; } function cy(c) { return (c.p[1] + c.p[22]) / 2; } function cz(c) { return (c.p[2] + c.p[23]) / 2; }

  /* robots that go limp when you hit them */
  var BODY = [[0, 1.68, 0], [0, 1.42, 0], [-.22, 1.4, 0], [.22, 1.4, 0], [-.3, 1.08, 0], [.3, 1.08, 0], [-.32, .8, .06], [.32, .8, .06], [0, .95, 0], [-.13, .5, .02], [.13, .5, .02], [-.14, .05, 0], [.14, .05, 0]];
  var BONES = [[0, 1], [1, 2], [1, 3], [2, 4], [3, 5], [4, 6], [5, 7], [1, 8], [8, 9], [8, 10], [9, 11], [10, 12]], TIES = [[2, 3], [2, 8], [3, 8], [0, 8], [9, 10]];
  function doll(x, z, i) { var a = i * 1.7, p = []; BODY.forEach(function (b) { p.push(x + b[0] * Math.cos(a) + b[2] * Math.sin(a), b[1], z - b[0] * Math.sin(a) + b[2] * Math.cos(a)); }); return { x: x, z: z, p: p, o: p.slice(), limp: false }; }
  var LEN = BONES.concat(TIES).map(function (b) { return Math.hypot(BODY[b[0]][0] - BODY[b[1]][0], BODY[b[0]][1] - BODY[b[1]][1], BODY[b[0]][2] - BODY[b[1]][2]); });
  function dolls() {
    s.dolls.forEach(function (r) {
      var p = r.p, o = r.o, k, fx = Math.sin(s.a), fz = Math.cos(s.a);
      if (!r.limp) {
        if (Math.hypot(r.x - s.x, r.z - s.z) > 1.4 || s.y > 1.5) return;
        r.limp = true; s.jolt = .2; for (k = 0; k < p.length; k += 3) { o[k] -= fx * s.v * DT * 1.15; o[k + 1] -= (.05 + Math.random() * .07) * Math.abs(s.v) / 18; o[k + 2] -= fz * s.v * DT * 1.15; }
      }
      for (k = 0; k < p.length; k += 3) { var vx = p[k] - o[k], vy = p[k + 1] - o[k + 1], vz = p[k + 2] - o[k + 2]; o[k] = p[k]; o[k + 1] = p[k + 1]; o[k + 2] = p[k + 2]; p[k] += vx * .995; p[k + 1] += vy * .995 - G * DT * DT; p[k + 2] += vz * .995; }
      for (var it = 0; it < 4; it++) BONES.concat(TIES).forEach(function (b, n) { var A = b[0] * 3, B = b[1] * 3, dx = p[B] - p[A], dy = p[B + 1] - p[A + 1], dz = p[B + 2] - p[A + 2], d = Math.hypot(dx, dy, dz) || 1e-4, f = (d - LEN[n]) / d / 2; p[A] += dx * f; p[A + 1] += dy * f; p[A + 2] += dz * f; p[B] -= dx * f; p[B + 1] -= dy * f; p[B + 2] -= dz * f; });
      for (k = 0; k < p.length; k += 3) { var h = ground(p[k], p[k + 2]) + .07; if (p[k + 1] < h) { p[k + 1] = h; o[k] += (p[k] - o[k]) * .3; o[k + 2] += (p[k + 2] - o[k + 2]) * .3; } }
    });
  }

  /* one step of 0.02 seconds */
  function floor(x, z, y) {
    var best = ground(x, z), on = null;
    s.slabs.forEach(function (b) { var h = top(b, x, z); if (h > best && h < y + 1.3) { best = h; on = b; } });
    return { y: best, on: on };
  }
  function step() {
    s.clock += DT; if (s.run) s.t += DT; if (s.cd > 0) s.cd -= DT; if (s.jolt > 0) s.jolt -= DT;
    s.gates.concat(s.lift).forEach(function (g) {
      var ox = g.x, oy = g.y, oz = g.z;
      if (g.wait > 0) g.wait -= DT; else { g.p += g.v0 * DT / g.len * g.dir; if (g.p >= 1 || g.p <= 0) { g.p = clamp(g.p, 0, 1); g.dir = -g.dir; g.wait = g.hold; } }
      g.x = g.A[0] + (g.B[0] - g.A[0]) * g.p; g.y = g.A[1] + (g.B[1] - g.A[1]) * g.p; g.z = g.A[2] + (g.B[2] - g.A[2]) * g.p;
      if (s.ride === g) { s.x += g.x - ox; s.y += g.y - oy; s.z += g.z - oz; }
    });
    if (mode === "play") drive();
    s.legs.forEach(walk); dolls();
    if (!s.softOn && (Math.hypot(s.x - 90, s.z - 460) < 230)) s.softOn = true;
    if (s.softOn) crates();
    guns(); shots();
    s.bits = s.bits.filter(function (b) { b.t -= DT; b.vy -= G * DT; b.x += b.vx * DT; b.y += b.vy * DT; b.z += b.vz * DT; if (b.y < .15) { b.y = .15; b.vy *= -.35; b.vx *= .8; b.vz *= .8; } return b.t > 0; });
    s.boom = s.boom.filter(function (b) { b.t += DT; return b.t < .5; });
  }
  function drive() {
    var gas = keys.KeyW || keys.ArrowUp || touch ? 1 : 0, brake = keys.KeyS || keys.ArrowDown ? 1 : 0, side = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0), sl = keys.ShiftLeft || keys.ShiftRight;
    if (s.air) gas = brake = side = 0;
    var dv = ACCEL * DT;
    if (brake) s.v -= dv; else if (gas) s.v += dv; else s.v = s.v > 0 ? Math.max(0, s.v - dv) : Math.min(0, s.v + dv);
    s.v = clamp(s.v, -MAX, MAX);
    s.a += side * (sl ? DRIFT : TURN) * Math.PI / 180 * DT * s.v / MAX;
    s.steer += (side - s.steer) * .2; s.drift += ((sl && Math.abs(s.v) > 8 ? side : 0) - s.drift) * .1; s.spin += s.v * DT / .3;
    var ox = s.x, oz = s.z, nx = s.x + Math.sin(s.a) * s.v * DT, nz = s.z + Math.cos(s.a) * s.v * DT;
    // steep ground stops the car, so slide along it instead
    var gx = (ground(nx + .7, nz) - ground(nx - .7, nz)) / 1.4, gz = (ground(nx, nz + .7) - ground(nx, nz - .7)) / 1.4, gr = Math.hypot(gx, gz), here = floor(nx, nz, s.y);
    if (here.y - s.y > .25 && gr > .75 && !here.on) {
      var mx = nx - ox, mz = nz - oz, into = (mx * gx + mz * gz) / gr;
      if (into > 0) { nx = ox + mx - gx / gr * into * 1.15; nz = oz + mz - gz / gr * into * 1.15; s.v *= 1 - Math.min(.06, into / (Math.abs(s.v) * DT + 1e-4) * .06); }
      if (floor(nx, nz, s.y).y - s.y > .5) { nx = ox - gx / gr * .06; nz = oz - gz / gr * .06; s.v *= .9; }
    }
    s.x = nx; s.z = nz;
    s.walls.concat(s.gates).forEach(function (w) {
      if (s.y + 1 < w.y - w.hy || s.y > w.y + w.hy) return;
      var dx = s.x - w.x, dz = s.z - w.z, a = dx * w.u[0] + dz * w.u[2], b = dx * w.v[0] + dz * w.v[2], pa = w.hu + 1 - Math.abs(a), pb = w.hv + 1 - Math.abs(b);
      if (pa <= 0 || pb <= 0) return;
      var n = pa < pb ? w.u : w.v, m = pa < pb ? pa * Math.sign(a) : pb * Math.sign(b); s.x += n[0] * m; s.z += n[2] * m;
      var head = Math.abs(n[0] * Math.sin(s.a) + n[2] * Math.cos(s.a)); if (Math.abs(s.v) > 9 && head > .5) s.jolt = .25; s.v *= 1 - head * .3;
    });
    var f = floor(s.x, s.z, s.y);
    if (s.y > f.y + .12) { s.air = true; s.vy -= G * DT; s.y += s.vy * DT; }
    if (s.y <= f.y + .12 && !(s.vy > .5 && s.air && s.y > f.y)) { if (s.air && s.vy < -7) s.jolt = .25; s.vy = s.air ? 0 : clamp((f.y - s.y) / DT, -4, 12); s.y = f.y; s.air = false; }
    s.ride = !s.air && f.on === s.lift ? s.lift : null;
    if (s.air) { s.a += side * .2 * DT; }
    var hx = Math.sin(s.a), hz = Math.cos(s.a), e = 1.1, fr = floor(s.x + hx * e, s.z + hz * e, s.y).y, bk = floor(s.x - hx * e, s.z - hz * e, s.y).y, rt = floor(s.x + hz * .6, s.z - hx * .6, s.y).y, lf = floor(s.x - hz * .6, s.z + hx * .6, s.y).y;
    var pitch = s.air ? clamp(s.vy * .03, -.4, .4) : clamp((fr - bk) / (2 * e), -.7, .7), roll = s.air ? 0 : clamp((rt - lf) / 1.2, -.45, .45); s.pitch = (s.pitch || 0) + (pitch - (s.pitch || 0)) * .22; s.roll = (s.roll || 0) + (roll - (s.roll || 0)) * .22;
    // how far round the course
    for (var i = s.at; i < Math.min(D.line.length, s.at + 7); i++) if (Math.hypot(D.line[i][0] - s.x, D.line[i][1] - s.z) < 15) if (i > s.at) { s.at = i; s.lost = 0; }
    s.lost = s.ride ? 0 : (s.lost || 0) + DT; ui.back.hidden = s.lost < 5;   // no progress for a while
    if (!s.run && !s.over && s.x < 85) s.run = true;
    if (s.at > D.line.length - 8 && s.z < 49 && s.x > 118) end();
    if (keys.Space) shoot();
  }
  function back() {
    var p = D.line[s.at], q = D.line[Math.min(D.line.length - 1, s.at + 1)];
    if (s.at > 5 && s.x < 30 && s.z > 60 && s.z < 160 && s.x > -60) { p = [30, 60]; q = [20.5, 68]; }   // back to the foot of the ramp
    s.x = p[0]; s.z = p[1]; s.a = Math.atan2(q[0] - p[0], q[1] - p[1]); s.v = 0; s.vy = 0; s.air = false; s.y = ground(s.x, s.z); s.lost = 0; ui.back.hidden = true; snap = true;
  }
  function shoot() {
    if (s.cd > 0) return; s.cd = RELOAD;
    var x = Math.sin(s.a), z = Math.cos(s.a), p = Math.sin(Math.atan(s.pitch || 0));
    s.shots.push({ x: s.x + x, y: s.y + 1, z: s.z + z, vx: x * (SHOT + s.v), vy: p * (SHOT + s.v), vz: z * (SHOT + s.v), t: 5 });
  }
  function shots() {
    s.shots = s.shots.filter(function (b) {
      b.t -= DT; b.vy -= G * DT * .35; b.x += b.vx * DT; b.y += b.vy * DT; b.z += b.vz * DT;
      for (var i = 0; i < s.walls.length; i++) {
        var w = s.walls[i], dx = b.x - w.x, dz = b.z - w.z;
        if (Math.abs(dx * w.u[0] + dz * w.u[2]) < w.hu + .4 && Math.abs(dx * w.v[0] + dz * w.v[2]) < w.hv + .4 && b.y < w.y + w.hy) {
          s.walls.splice(i, 1);
          for (var n = 0; n < 26; n++) { var L = w.hu > w.hv ? w.u : w.v, k = (Math.random() - .5) * 2 * Math.max(w.hu, w.hv); s.bits.push({ x: w.x + L[0] * k, y: Math.random() * 11 + .5, z: w.z + L[2] * k, vx: b.vx * .25 + (Math.random() - .5) * 8, vy: Math.random() * 6, vz: b.vz * .25 + (Math.random() - .5) * 8, t: 1.2 + Math.random() * 1.2, r: .4 + Math.random() * .8, a: Math.random() * 6 }); }
          return false;
        }
      }
      return b.t > 0 && b.y > ground(b.x, b.z);
    });
  }
  function guns() {
    s.guns.forEach(function (c) {
      var dx = s.x - c.x, dy = s.y - c.y, dz = s.z - c.z; c.a = Math.atan2(dx, dz);
      if (mode !== "play" || s.y >= .2 || Math.hypot(dx, dy, dz) >= RANGE || c.cd > 0) { c.cd -= DT; return; }
      c.cd = 2;
      var ex = s.x + Math.random() * 4 - 2, ez = s.z + Math.random() * 4 - 2, sx = c.x + Math.sin(c.a) * 1.5, sz = c.z + Math.cos(c.a) * 1.5, up = Math.sqrt(2 / G), t = up + Math.sqrt(2 * Math.max(.01, 1 - (s.y - c.y)) / G);
      s.bombs.push({ x: sx, y: c.y, z: sz, vx: (ex - sx) / t, vy: G * up, vz: (ez - sz) / t, ex: ex, ez: ez, t: t });
    });
    s.bombs = s.bombs.filter(function (b) {
      b.t -= DT; b.vy -= G * DT; b.x += b.vx * DT; b.y += b.vy * DT; b.z += b.vz * DT;
      if (b.t > 0) return true;
      s.boom.push({ x: b.ex, z: b.ez, y: ground(b.ex, b.ez), t: 0 });
      // the blast is an impulse of 2000 on a 100 kg car, and only the upward part survives the steering code
      if (Math.hypot(s.x - b.ex, s.y, s.z - b.ez) < BLAST && mode === "play") { s.vy = 8.9; s.y += .15; s.air = true; s.jolt = .3; }
      return false;
    });
  }

  /* pictures */
  var draw = function () {}, snap = true;
  function build() {
    var gl = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: "high-performance" }); gl.outputColorSpace = "srgb-linear";
    var scene = new T.Scene(), cam = new T.PerspectiveCamera(60, 1, .3, 900), moon = new T.Vector3(-.45, .5, -.6).normalize();
    var lamp = { value: new T.Vector3() }, beam = { value: new T.Vector3(0, 0, -1) }, FOG = "vec3(.085, .165, .45)";
    function rgb(h) { return new T.Vector3((h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255); }
    var FRAG = "varying vec3 p; varying vec3 tint; uniform vec3 c, moon, lamp, beam; uniform float glow, rough; void main() { vec3 n = normalize(cross(dFdx(p), dFdy(p))); vec3 base = c * tint; if (rough > .5 && p.y < 2.5) { vec2 q = p.xz / 2.4, k0 = floor(q + .22 * sin(q.yx * 1.9)); float h = fract(sin(dot(k0, vec2(12.99, 78.23))) * 43758.5), far = 1. - smoothstep(25., 110., length(p - cameraPosition)); base *= 1. + (h - .5) * .34 * far; } vec3 o = base * (vec3(.30, .37, .66) * (.75 + .25 * n.y) + vec3(.80, .74, .60) * max(dot(n, moon), 0.));" +
      " vec3 r = p - lamp; float d = length(r), k = dot(r / max(d, .01), beam); o += base * vec3(1., .86, .55) * smoothstep(.8, .95, k) * (1. - smoothstep(6., 62., d)) * (.35 + .65 * max(dot(n, -r / max(d, .01)), 0.)) * 1.5; o = mix(o, base, glow); gl_FragColor = vec4(mix(o, " + FOG + ", smoothstep(70., 330., length(p - cameraPosition)) * .93), 1.); }";
    function paint(hex, o) {
      o = o || {}; var v = "varying vec3 p, tint; " + (o.vertex ? "attribute vec3 color; " : "") + "void main() { " + (o.vertex ? "tint = color;" : "tint = vec3(1.);") + " vec4 w = modelMatrix * " + (o.many ? "instanceMatrix * " : "") + "vec4(position, 1.); p = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }";
      return new T.ShaderMaterial({ uniforms: { c: { value: rgb(hex) }, moon: { value: moon }, lamp: lamp, beam: beam, glow: { value: o.glow || 0 }, rough: { value: o.rough || 0 } }, vertexShader: v, fragmentShader: FRAG, side: o.both ? T.DoubleSide : 0 });
    }
    function many(geo, hex, n, o) { o = o || {}; o.many = true; var m = new T.InstancedMesh(geo, paint(hex, o), n); m.frustumCulled = false; m.count = 0; scene.add(m); return m; }

    var sky = new T.Mesh(new T.SphereGeometry(700, 24, 16), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: { moon: { value: moon } }, vertexShader: "varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: "varying vec3 d; uniform vec3 moon; float h2(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); } void main() { vec3 n = normalize(d); vec3 c = mix(" + FOG + ", vec3(.035, .07, .24), smoothstep(0., .6, n.y)); float a = acos(clamp(dot(n, moon), -1., 1.)), b = acos(clamp(dot(n, normalize(moon + vec3(.05, .02, 0))), -1., 1.)); float disc = 1. - smoothstep(.085, .089, a), dark = 1. - smoothstep(.077, .081, b); vec2 g = vec2(atan(n.x, -n.z), asin(n.y)) * 40.; vec2 i = floor(g); vec2 o = fract(g) - .5; c += step(.94, h2(i)) * (1. - smoothstep(.04, .09, length(o))) * step(.05, n.y) * (1. - disc) * .8; c = mix(c, mix(vec3(1., .914, .65), vec3(.275, .32, .56), dark), disc); gl_FragColor = vec4(c + vec3(1., .85, .5) * .12 * exp(-a * 5.), 1.); }" }));
    scene.add(sky);

    /* the valley, one vertex for each point of the Unity terrain */
    var w = D.w, h = D.h, pos = new Float32Array(w * h * 3), col = new Float32Array(w * h * 3), idx = new Uint32Array((w - 1) * (h - 1) * 6), i, j, k = 0;
    for (j = 0; j < h; j++) for (i = 0; i < w; i++) {
      var y = hgt[j * w + i], n = j * w + i, m = clamp(y / 30, 0, 1), f = clamp((y - .1) / 1.6, 0, 1); pos.set([D.ox + i * D.cell, y, -(D.oz + j * D.cell)], n * 3);
      var a = [.27, .33, .56], b = [.40, .47, .76], c = [.86, .83, .80]; col.set([0, 1, 2].map(function (q) { return a[q] + (b[q] + (c[q] - b[q]) * m - a[q]) * f; }), n * 3);
      if (i < w - 1 && j < h - 1) { idx.set([n, n + 1, n + w, n + 1, n + w + 1, n + w], k); k += 6; }
    }
    var land = new T.BufferGeometry(); land.setAttribute("position", new T.BufferAttribute(pos, 3)); land.setAttribute("color", new T.BufferAttribute(col, 3)); land.setIndex(new T.BufferAttribute(idx, 1));
    scene.add(new T.Mesh(land, paint(0xffffff, { vertex: true, rough: 1 })));
    var flat = new T.Mesh(new T.PlaneGeometry(3000, 3000), paint(0x28346a)); flat.rotation.x = -Math.PI / 2; flat.position.y = -.15; scene.add(flat);

    /* car */
    var car = new T.Group(), wheels = [], at0 = 0; car.rotation.order = "YXZ";
    D.car.forEach(function (c) {
      var g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(D.carPos.slice(at0 * 3, (at0 + c[1]) * 3), 3)); g.setAttribute("color", new T.BufferAttribute(D.carCol.slice(at0 * 3, (at0 + c[1]) * 3), 3)); at0 += c[1];
      var me = new T.Mesh(g, paint(0xffffff, { vertex: true, glow: .25 })); me.position.set(c[2][0], c[2][1], c[2][2]); me.rotation.order = "YXZ"; car.add(me); if (/wheel/.test(c[0])) wheels.push({ m: me, front: /front/.test(c[0]) });
    });
    var pole = new T.Mesh(new T.CylinderGeometry(.037, .037, .83, 6), paint(0xc3c5d8)); pole.position.set(0, .95, -.75); car.add(pole);
    var flagG = new T.PlaneGeometry(1, .5, 10, 2), flag = new T.Mesh(flagG, paint(0xff4a4a, { both: true, glow: .45 })); flag.position.set(0, 1.12, -.75); car.add(flag); scene.add(car);

    /* everything else on the course */
    var cube = new T.BoxGeometry(1, 1, 1), M = new T.Matrix4(), Q = new T.Quaternion(), P = new T.Vector3(), S = new T.Vector3(), E = new T.Euler(), UP = new T.Vector3(0, 1, 0), V = new T.Vector3();
    var walls = many(cube, 0xb9775c, 22), gates = many(cube, 0xff7a5c, 6, { glow: .35 }), slabs = many(cube, 0xf7c156, 3, { glow: .2 }), legs = many(new T.CylinderGeometry(.16, .26, 1, 6), 0xc3c5d8, 48), bodies = many(cube, 0x5ff0d0, 4, { glow: .3 }), eyes = many(new T.SphereGeometry(.34, 10, 8), 0xff5b4a, 8, { glow: 1 }),
      guns = many(new T.CylinderGeometry(.55, .75, 3.4, 10), 0x6b77a8, 5), mounts = many(new T.CylinderGeometry(1.2, 1.5, 1.4, 8), 0x76371a, 5), balls = many(new T.SphereGeometry(.5, 12, 8), 0x20284e, 24), marks = many(new T.CylinderGeometry(1, 1, .12, 28), 0xff4a3a, 24, { glow: .75 }), shotM = many(new T.SphereGeometry(.28, 8, 6), 0xffe9a6, 12, { glow: 1 }), bits = many(cube, 0xb9775c, 260), booms = many(new T.SphereGeometry(1, 14, 10), 0xffc061, 12, { glow: 1 }),
      bones = many(new T.CylinderGeometry(.065, .075, 1, 6), 0xd9dcec, 96), heads = many(new T.SphereGeometry(.16, 10, 8), 0xf7c156, 8, { glow: .3 }), arrows = many((function () { var g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute([-1.3, 0, .9, 0, 0, -.6, 0, 0, .2, 0, 0, -.6, 1.3, 0, .9, 0, 0, .2, 0, 0, .2, 0, 0, -.6, 1.3, 0, .9, 0, 0, .2, -1.3, 0, .9, 0, 0, -.6], 3)); return g; })(), 0xf7c156, 60, { both: true, glow: .85 });
    function put(m, i, x, y, z, sx, sy, sz, q) { P.set(x, y, -z); S.set(sx, sy, sz); M.compose(P, q || Q.identity(), S); m.setMatrixAt(i, M); }
    function done(m, n) { m.count = n; m.instanceMatrix.needsUpdate = true; }
    function flipQ(q) { return Q.set(-q[0], -q[1], q[2], q[3]); }   // Unity is left-handed
    function rod(m, i, a, b, r) { V.set(b[0] - a[0], b[1] - a[1], -(b[2] - a[2])); var L = V.length() || .001; Q.setFromUnitVectors(UP, V.multiplyScalar(1 / L)); put(m, i, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, r || 1, L, r || 1, Q); }
    var na = 0; D.line.forEach(function (p, i) { if (i % 3 !== 1 || i > D.line.length - 3 || (i > 9 && i < 15)) return; var q = D.line[i + 1]; E.set(0, -Math.atan2(q[0] - p[0], q[1] - p[1]), 0); put(arrows, na++, p[0], .09, p[1], 1.25, 1, 2.6, Q.setFromEuler(E)); }); done(arrows, na);
    // start and finish banners
    function banner(ax, az, bx, bz, text) {
      var c = document.createElement("canvas"), x = c.getContext("2d"); c.width = 1024; c.height = 96; for (var i = 0; i < 64; i++) for (var j = 0; j < 6; j++) { x.fillStyle = (i + j) % 2 ? "#fff3d9" : "#0a1130"; x.fillRect(i * 16, j * 16, 16, 16); } x.fillStyle = "#f7c156"; x.fillRect(312, 0, 400, 96); x.fillStyle = "#0a1130"; x.font = "900 76px Gabarito, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(text, 512, 52);
      var t = new T.CanvasTexture(c), L = Math.hypot(bx - ax, bz - az), g = new T.Group(); [0, 1].forEach(function (s) { var m = new T.Mesh(new T.PlaneGeometry(L, L * .094), new T.MeshBasicMaterial({ map: t })); m.rotation.y = s * Math.PI; m.position.z = s ? -.02 : .02; g.add(m); });
      g.position.set((ax + bx) / 2, 8.2, -(az + bz) / 2); g.rotation.y = Math.atan2(bz - az, bx - ax); scene.add(g); [[ax, az], [bx, bz]].forEach(function (p) { var m = new T.Mesh(new T.CylinderGeometry(.3, .3, 9.5, 8), paint(0xc3c5d8)); m.position.set(p[0], 4.7, -p[1]); scene.add(m); });
    }
    banner(85.1, 18.3, 85.1, 41.5, "START"); banner(124.5, 49, 147.6, 46.7, "FINISH");

    var nc = D.soft.length, cg = new T.BufferGeometry(), cp = new Float32Array(nc * 24), ci = []; [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]].forEach(function (q) { for (var i = 0; i < nc; i++) { var b = i * 8; ci.push(b + q[0], b + q[2], b + q[1], b + q[0], b + q[3], b + q[2]); } });
    cg.setAttribute("position", new T.BufferAttribute(cp, 3)); cg.setIndex(ci); var cc = new Float32Array(nc * 24), tones = [[.97, .76, .34], [1, .48, .36], [.37, .94, .82], [.55, .62, .95]]; for (i = 0; i < nc; i++) for (j = 0; j < 8; j++) cc.set(tones[i % 4], (i * 8 + j) * 3); cg.setAttribute("color", new T.BufferAttribute(cc, 3));
    var soft = new T.Mesh(cg, paint(0xffffff, { vertex: true, both: true, glow: .2 })); soft.frustumCulled = false; scene.add(soft);

    /* map in the corner */
    var mc = ui.map.getContext("2d"), base = mc.createImageData(w, h); for (j = 0; j < h; j++) for (i = 0; i < w; i++) { var hh = hgt[(h - 1 - j) * w + i], o = (j * w + i) * 4, br = clamp(hh / 24, 0, 1); base.data.set(hh > .8 ? [90 + br * 120, 105 + br * 115, 173 + br * 60, 255] : [10, 17, 48, 190], o); }
    function map() { mc.putImageData(base, 0, 0); function q(x, z) { return [(x - D.ox) / D.cell, h - (z - D.oz) / D.cell]; } mc.strokeStyle = "rgb(247 193 86 / .75)"; mc.lineWidth = 2; mc.beginPath(); D.line.forEach(function (p, i) { var a = q(p[0], p[1]); mc[i ? "lineTo" : "moveTo"](a[0], a[1]); }); mc.stroke(); var a = q(s.x, s.z); mc.fillStyle = "#ff4a4a"; mc.strokeStyle = "#fff3d9"; mc.lineWidth = 3; mc.beginPath(); mc.arc(a[0], a[1], 7, 0, 6.3); mc.fill(); mc.stroke(); }

    var ratio = Math.min(1.5, window.devicePixelRatio || 1), W = 0, H = 0, slow = 0, count = 0, lastDraw = 0;
    function size() { W = cv.clientWidth; H = cv.clientHeight; if (!W || !H) return; gl.setPixelRatio(ratio); gl.setSize(W, H, false); cam.aspect = W / H; cam.fov = W / H < 1.2 ? 72 : 58; cam.updateProjectionMatrix(); draw(0); }
    draw = function (dt) {
      if (!W) return;
      if (dt) { slow += dt; if (++count === 60) { if (slow / 60 > .027 && ratio > .7) { ratio = ratio > 1 ? 1 : ratio * .8; count = slow = 0; size(); return; } count = slow = 0; } }
      var fx = Math.sin(s.a), fz = Math.cos(s.a);
      car.position.set(s.x, s.y, -s.z); car.rotation.set(-Math.atan(s.pitch || 0), Math.PI - s.a - s.drift * .3, Math.atan(s.roll || 0) + s.steer * s.v / MAX * .06);
      wheels.forEach(function (q) { q.m.rotation.set(s.spin % 6.2832, q.front ? -s.steer * .4 : 0, 0); });
      var fp = flagG.attributes.position; for (i = 0; i < fp.count; i++) { var u = (i % 11) / 10; fp.setXYZ(i, Math.sin(u * 5 - s.clock * 13) * .13 * u, (1 - Math.floor(i / 11)) * .25, -u * .85); } fp.needsUpdate = true;
      lamp.value.set(s.x + fx * .8, s.y + .9, -(s.z + fz * .8)); beam.value.set(fx, -.1 + (s.pitch || 0), -fz).normalize();
      s.walls.forEach(function (b, i) { put(walls, i, b.x, b.y, b.z, b.s[0], b.s[1], b.s[2], flipQ(b.q)); }); done(walls, s.walls.length);
      s.gates.forEach(function (b, i) { put(gates, i, b.x, b.y, b.z, b.s[0], b.s[1], b.s[2], flipQ(b.q)); }); done(gates, s.gates.length);
      s.slabs.forEach(function (b, i) { put(slabs, i, b.x, b.y, b.z, b.s[0], b.s[1], b.s[2], flipQ(b.q)); }); done(slabs, s.slabs.length);
      var L = 0; s.legs.forEach(function (b, i) {
        var by = 5.3 + Math.sin(s.clock * 3 + i) * .08; E.set(0, -Math.atan2(b.vx, b.vz + 1e-6), 0); put(bodies, i, b.x, by, b.z, 2, 2, 2, Q.setFromEuler(E)); var q = Math.atan2(s.x - b.x, s.z - b.z); [-.45, .45].forEach(function (o, n) { put(eyes, i * 2 + n, b.x + Math.sin(q + o) * 1.15, by + .3, b.z + Math.cos(q + o) * 1.15, 1, 1, 1); });
        b.legs.forEach(function (l) {   // two bones and a foot: the law of cosines gives the elbow
          var sh = [b.x + l.ox * 2, by, b.z + l.oz * 2], wr = [l.x, l.y + 4, l.z], dx = wr[0] - sh[0], dy = wr[1] - sh[1], dz = wr[2] - sh[2], d = Math.min(7.9, Math.hypot(dx, dy, dz)), th = Math.acos(clamp(d / 8, -1, 1)), hd = Math.hypot(dx, dz) || 1, el = Math.atan2(dy, hd) + th;
          var kn = [sh[0] + dx / hd * Math.cos(el) * 4, sh[1] + Math.sin(el) * 4, sh[2] + dz / hd * Math.cos(el) * 4]; rod(legs, L++, sh, kn); rod(legs, L++, kn, wr); rod(legs, L++, wr, [l.x, l.y, l.z]);
        });
      }); done(legs, L); done(bodies, 4); done(eyes, 8);
      s.guns.forEach(function (c, i) { E.set(-1.15, -c.a, 0, "YXZ"); put(guns, i, c.x + Math.sin(c.a) * .7, c.y + .2, c.z + Math.cos(c.a) * .7, 1, 1, 1, Q.setFromEuler(E)); put(mounts, i, c.x, c.y - 1.1, c.z, 1, 1, 1); }); done(guns, 5); done(mounts, 5);
      s.bombs.slice(0, 24).forEach(function (b, i) { put(balls, i, b.x, b.y, b.z, 1, 1, 1); put(marks, i, b.ex, ground(b.ex, b.ez) + .08, b.ez, BLAST, 1, BLAST); }); done(balls, Math.min(24, s.bombs.length)); done(marks, Math.min(24, s.bombs.length));
      s.shots.slice(0, 12).forEach(function (b, i) { put(shotM, i, b.x, b.y, b.z, 1, 1, 1); }); done(shotM, Math.min(12, s.shots.length));
      s.bits.slice(0, 260).forEach(function (b, i) { E.set(b.a + b.t * 5, b.a, 0); var z = b.r * Math.min(1, b.t * 2); put(bits, i, b.x, b.y, b.z, z, z * .7, z, Q.setFromEuler(E)); }); done(bits, Math.min(260, s.bits.length));
      s.boom.slice(0, 12).forEach(function (b, i) { var r = 1 + Math.sqrt(b.t * 2) * 4.5 * (1 - b.t * 1.2); put(booms, i, b.x, b.y, b.z, r, r * .7, r); }); done(booms, Math.min(12, s.boom.length));
      s.dolls.forEach(function (r, i) { BONES.forEach(function (b, n) { rod(bones, i * 12 + n, r.p.slice(b[0] * 3, b[0] * 3 + 3), r.p.slice(b[1] * 3, b[1] * 3 + 3), n === 7 ? 2.2 : 1); }); put(heads, i, r.p[0], r.p[1] + .05, r.p[2], 1, 1, 1); }); done(bones, 96); done(heads, 8);
      if (s.softOn || snap) { for (i = 0; i < nc; i++) for (k = 0; k < 24; k += 3) { cp[i * 24 + k] = s.soft[i].p[k]; cp[i * 24 + k + 1] = s.soft[i].p[k + 1]; cp[i * 24 + k + 2] = -s.soft[i].p[k + 2]; } cg.attributes.position.needsUpdate = true; }
      // the camera script: eight behind, four up, eased
      var tx = s.x - fx * 8, ty = s.y + 4, tz = -(s.z - fz * 8);
      if (mode === "demo") { var q = Math.sin(s.clock * .16) * .35 + 1.05; tx = s.x + Math.sin(q) * 5.6; ty = 1.7; tz = -s.z + Math.cos(q) * 5.6; }
      if (snap) { cam.position.set(tx, ty, tz); snap = false; } else { var e = 1 - Math.exp(-8 * (dt || .016)); cam.position.x += (tx - cam.position.x) * e; cam.position.y += (ty - cam.position.y) * e; cam.position.z += (tz - cam.position.z) * e; }
      cam.position.y = Math.max(cam.position.y, ground(cam.position.x, -cam.position.z) + 1.4);
      cam.lookAt(s.x, s.y + (mode === "demo" ? 1.25 : 1), -s.z); if (s.jolt > 0 && !still.matches) { cam.position.x += (Math.random() - .5) * s.jolt; cam.position.y += (Math.random() - .5) * s.jolt; }
      sky.position.copy(cam.position); gl.render(scene, cam); if (mode !== "demo") map();
    };
    new ResizeObserver(size).observe(cv); size();
  }

  /* loop: runs only while the race is on screen */
  var raf = 0, seen = false, last = 0, left = 0, shown = "";
  function hud() { var now = s.t.toFixed(1) + "|" + Math.round(Math.abs(s.v) * 3.6); if (now === shown) return; shown = now; ui.time.textContent = s.t.toFixed(1); ui.speed.textContent = Math.round(Math.abs(s.v) * 3.6); }
  function frame(t) {
    raf = 0; if (!seen || !s || document.hidden || (mode === "demo" && still.matches)) return;
    var dt = Math.min(.1, (t - last) / 1000); last = t; left += dt;
    while (left >= DT) { step(); left -= DT; }
    draw(dt); hud(); raf = requestAnimationFrame(frame);
  }
  function wake() { if (!raf && seen && s) { last = performance.now(); left = 0; raf = requestAnimationFrame(frame); } }
  function best(v) { try { if (v) localStorage.setItem("zulhilmi-race", v); return Number(localStorage.getItem("zulhilmi-race")) || 0; } catch (e) { return v || 0; } }
  function start() { reset(); keys = {}; snap = true; mode = box.dataset.mode = "play"; ui.cover.hidden = true; ui.pads.hidden = false; ui.say.textContent = "Go. " + ui.tip.textContent; cv.focus({ preventScroll: true }); wake(); }
  function end() {
    s.run = false; s.over = true; mode = box.dataset.mode = "over"; keys = {}; ui.pads.hidden = ui.back.hidden = true; s.v = 0;
    var t = Number(s.t.toFixed(1)), old = best(), fresh = !old || t < old; if (fresh) best(t); ui.best.textContent = (fresh ? t : old).toFixed(1);
    ui.text.textContent = "You finished in " + t.toFixed(1) + " seconds." + (old && fresh ? " That beats your best." : ""); ui.play.textContent = "Race again"; ui.text.hidden = ui.cover.hidden = false; ui.play.focus({ preventScroll: true }); if (window.Moon) window.Moon.light("race");
  }

  /* input */
  var USED = /^(Key[WASDR]|Arrow(Up|Down|Left|Right)|Space|Shift(Left|Right))$/;
  window.addEventListener("keydown", function (e) {
    if (mode !== "play" || !seen || e.ctrlKey || e.metaKey || e.altKey || !USED.test(e.code) || (e.target !== cv && e.target !== document.body)) return;
    e.preventDefault(); if (e.code === "KeyR") { if (!e.repeat) back(); return; } keys[e.code] = true;
  });
  window.addEventListener("keyup", function (e) { delete keys[e.code]; });
  window.addEventListener("blur", function () { keys = {}; });
  ui.pads.querySelectorAll("button").forEach(function (b) {
    b.addEventListener("pointerdown", function (e) { e.preventDefault(); b.setPointerCapture(e.pointerId); keys[b.dataset.key] = true; });
    ["pointerup", "pointercancel"].forEach(function (n) { b.addEventListener(n, function () { delete keys[b.dataset.key]; }); });
    b.addEventListener("contextmenu", function (e) { e.preventDefault(); });
  });
  cv.addEventListener("pointerdown", function (e) { if (mode === "play") { e.preventDefault(); cv.focus({ preventScroll: true }); if (!touch) shoot(); } });
  ui.back.addEventListener("click", function () { back(); cv.focus({ preventScroll: true }); });
  ui.play.addEventListener("click", function () { ready.then(start); });
  if (best()) ui.best.textContent = best().toFixed(1);

  /* the engine and the course load when the race is about to come into view */
  function unzip(src) { return fetch(src).then(function (r) { if (!r.ok) throw r; return new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(); }); }
  var go, ready = new Promise(function (r) { go = r; });
  function load() {
    Promise.all([import("./vendor/three.min.js"), fetch("js/data/race.json").then(function (r) { if (!r.ok) throw r; return r.json(); }), unzip("js/data/race-track.bin.gz"), unzip("js/data/race-car.bin.gz")]).then(function (a) {
      T = a[0]; D = a[1];
      var b = new Uint8Array(a[2]), n = D.w * D.h, i, j; hgt = new Float32Array(n);   // heights are stored as steps along each row
      for (j = 0; j < D.h; j++) { var sum = 0; for (i = 0; i < D.w; i++) { var k = j * D.w + i, v = b[k] | b[k + n] << 8; sum += v > 32767 ? v - 65536 : v; hgt[k] = sum * D.q; } }
      var tot = D.car.reduce(function (q, c) { return q + c[1]; }, 0); D.carPos = Float32Array.from(new Int16Array(a[3], 0, tot * 3), function (v) { return v / 5000; }); D.carCol = Float32Array.from(new Uint8Array(a[3], tot * 6), function (v) { return v / 255; });
      reset(); build(); hud(); go(); wake();
    }).catch(function () { ui.text.hidden = false; ui.text.textContent = "The race needs WebGL, and it didn’t load here."; ui.play.hidden = true; });
  }
  var near = new IntersectionObserver(function (e) { if (e[0].isIntersecting) { near.disconnect(); load(); } }, { rootMargin: "600px" });
  near.observe(cv);
  new IntersectionObserver(function (e) { seen = e[0].isIntersecting; if (!seen) keys = {}; wake(); }, { threshold: .1 }).observe(cv);
  document.addEventListener("visibilitychange", wake);
  if (location.hash === "#play") root.scrollIntoView();
})();
