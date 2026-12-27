// 3D animated background for the House Price Predictor.
// A glowing wireframe city (houses, flats and plots) on a neon grid.
// The camera slowly circles the city and follows the mouse.
// Every prediction sends a shockwave across the city.
// Plain canvas code with simple 3D maths, no libraries needed.
(function () {
  if (window.__bg3d) return;

  var canvas = document.createElement('canvas');
  canvas.id = 'bg3d-canvas';
  canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:-1;pointer-events:none;';
  document.body.appendChild(canvas);
  var ctx = canvas.getContext('2d');

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- small helpers ----------
  var seed = 7;
  function rand() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function easeOutBack(x) { var c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function norm(a) { var l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }

  // ---------- theme ----------
  var theme = {};
  function setTheme(dark) {
    theme.dark = dark;
    theme.blend = dark ? 'lighter' : 'source-over';
    theme.a = [108, 92, 231];        // purple
    theme.b = dark ? [0, 206, 201] : [0, 150, 146]; // teal
    theme.gold = [253, 203, 110];
    theme.green = [0, 229, 160];
    theme.fill = dark ? 'rgba(10,12,28,0.82)' : 'rgba(255,255,255,0.6)';
    theme.grid = dark ? 0.22 : 0.18;
    theme.line = dark ? 1 : 0.75;
  }
  setTheme(true);
  function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a.toFixed(3) + ')'; }
  function mix(c1, c2, t) { return [Math.round(c1[0] + (c2[0] - c1[0]) * t), Math.round(c1[1] + (c2[1] - c1[1]) * t), Math.round(c1[2] + (c2[2] - c1[2]) * t)]; }

  // ---------- build the city ----------
  var buildings = [];
  var SP = 4.2, N = 5;
  for (var gx = -N; gx <= N; gx++) {
    for (var gz = -N; gz <= N; gz++) {
      var dist = Math.hypot(gx, gz);
      if (dist > N + 0.4) continue;
      var r = rand();
      if (gx === 0 && gz === 0) {
        buildings.push({ kind: 'house', x: 0, z: 0, w: 3.0, d: 3.0, h: 2.6, rh: 1.6, hero: true });
        continue;
      }
      if (r < 0.18) continue; // empty street
      var b = { x: gx * SP + (rand() - 0.5) * 0.6, z: gz * SP + (rand() - 0.5) * 0.6 };
      if (r < 0.36) { b.kind = 'plot'; b.w = 2.6 + rand(); b.d = 2.6 + rand(); b.h = 0; }
      else if (r < 0.55 && dist > 1.5) { b.kind = 'tower'; b.w = 2.0 + rand() * 0.6; b.d = 2.0 + rand() * 0.6; b.h = 5 + rand() * 7 * (1 - dist / (N + 2)); }
      else { b.kind = 'house'; b.w = 2.2 + rand() * 0.8; b.d = 2.2 + rand() * 0.8; b.h = 1.6 + rand() * 1.4; b.rh = 0.9 + rand() * 0.7; }
      buildings.push(b);
    }
  }
  buildings.forEach(function (b) {
    b.delay = 0.25 + Math.hypot(b.x, b.z) * 0.045 + rand() * 0.25;
    b.hue = rand();
    b.glow = 0;
    // windows: points on the four walls (towers get floors of windows, houses get two)
    b.windows = [];
    var floors = b.kind === 'tower' ? Math.floor(b.h / 1.1) : (b.kind === 'house' ? 1 : 0);
    var cols = b.kind === 'tower' ? 3 : 2;
    for (var side = 0; side < 4; side++) {
      for (var f = 0; f < floors; f++) {
        for (var c = 0; c < cols; c++) {
          b.windows.push({ side: side, u: (c + 0.5) / cols, v: (f + 0.55) / Math.max(floors, 1) * (b.kind === 'house' ? 0.6 : 0.95), on: rand() < 0.55, ph: rand() * 6.28, sp: 0.2 + rand() * 0.8 });
        }
      }
    }
  });

  // floating sparks
  var sparks = [];
  for (var i = 0; i < 140; i++) sparks.push({ x: (rand() - 0.5) * 60, y: rand() * 22, z: (rand() - 0.5) * 60, s: 0.4 + rand() * 1.1, v: 0.4 + rand() * 1.2, ph: rand() * 6.28, gold: rand() < 0.25 });
  // stars (screen space)
  var stars = [];
  for (i = 0; i < 120; i++) stars.push({ x: rand(), y: rand() * 0.5, s: rand() * 1.4 + 0.3, ph: rand() * 6.28 });

  // shockwaves and burst particles
  var waves = [];
  var debris = [];
  function burst(kind) {
    var col = kind === 'expensive' ? theme.gold : kind === 'affordable' ? theme.green : theme.b;
    waves.push({ t0: now, col: col, speed: 26, max: 40, strong: true });
    for (var k = 0; k < 90; k++) {
      var ang = rand() * 6.283, el = rand() * 1.2 + 0.2, sp = 6 + rand() * 12;
      debris.push({ x: 0, y: 6, z: 0, vx: Math.cos(ang) * Math.cos(el) * sp, vy: Math.sin(el) * sp + 4, vz: Math.sin(ang) * Math.cos(el) * sp, life: 1, col: rand() < 0.5 ? col : theme.a });
    }
    buildings.forEach(function (b) { b.jumpT = now + Math.hypot(b.x, b.z) / 26; });
  }

  // ---------- camera ----------
  var W = 0, H = 0, DPR = 1, F = 1;
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 1.5);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    F = Math.min(W, H * 1.6) * 0.85;
  }
  window.addEventListener('resize', resize);
  resize();

  var mouse = { x: 0, y: 0, sx: 0, sy: 0 };
  window.addEventListener('mousemove', function (e) { mouse.x = e.clientX / W * 2 - 1; mouse.y = e.clientY / H * 2 - 1; });

  var eye, right, up, fwd;
  function setCamera(t) {
    mouse.sx += (mouse.x - mouse.sx) * 0.04;
    mouse.sy += (mouse.y - mouse.sy) * 0.04;
    var ang = t * 0.045 + mouse.sx * 0.35;
    var radius = 54 - Math.sin(t * 0.07) * 5;
    var height = 19 + mouse.sy * 6 + Math.sin(t * 0.11) * 2.5;
    eye = [Math.sin(ang) * radius, height, Math.cos(ang) * radius];
    var target = [0, 1, 0];
    fwd = norm(sub(target, eye));
    right = norm(cross(fwd, [0, 1, 0]));
    up = cross(right, fwd);
  }
  function toCam(p) { var d = sub(p, eye); return [dot(d, right), dot(d, up), dot(d, fwd)]; }
  var NEAR = 0.5;
  function proj(c) { return [W * 0.5 + F * c[0] / c[2], H * 0.62 - F * c[1] / c[2], c[2]]; }
  function fog(z) { return clamp(1.35 - z / 85, 0.06, 0.85); }

  // draw a 3D line, clipped at the near plane
  function line3(p1, p2, col, alpha, width) {
    var a = toCam(p1), b = toCam(p2);
    if (a[2] < NEAR && b[2] < NEAR) return;
    if (a[2] < NEAR) { var t = (NEAR - a[2]) / (b[2] - a[2]); a = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR]; }
    if (b[2] < NEAR) { var s = (NEAR - b[2]) / (a[2] - b[2]); b = [b[0] + (a[0] - b[0]) * s, b[1] + (a[1] - b[1]) * s, NEAR]; }
    var A = proj(a), B = proj(b);
    var f = fog((a[2] + b[2]) / 2);
    ctx.strokeStyle = rgba(col, alpha * f);
    ctx.lineWidth = width;
    ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
  }

  // ---------- drawing ----------
  var start = performance.now() / 1000, now = 0, last = 0;

  function drawGrid(t) {
    var ext = 44, step = 4.2;
    var scroll = (t * 0.6) % step;
    for (var v = -ext; v <= ext; v += step) {
      var edge = 1 - Math.abs(v) / ext;
      line3([v, 0, -ext], [v, 0, ext], theme.a, theme.grid * edge, 1);
      line3([-ext, 0, v + scroll - step / 2], [ext, 0, v + scroll - step / 2], theme.b, theme.grid * 0.8 * edge, 1);
    }
  }

  function drawWaves() {
    for (var i = waves.length - 1; i >= 0; i--) {
      var w = waves[i], r = (now - w.t0) * w.speed;
      if (r > w.max) { waves.splice(i, 1); continue; }
      var a = (1 - r / w.max) * (w.strong ? 0.9 : 0.45);
      var prev = null;
      for (var k = 0; k <= 72; k++) {
        var ang = k / 72 * 6.2832, p = [Math.cos(ang) * r, 0.05, Math.sin(ang) * r];
        if (prev) { line3(prev, p, w.col, a * 0.35, 6); line3(prev, p, w.col, a, 1.6); }
        prev = p;
      }
      buildings.forEach(function (b) {
        var d = Math.abs(Math.hypot(b.x, b.z) - r);
        if (d < 3) b.glow = Math.max(b.glow, (1 - d / 3) * (w.strong ? 1 : 0.6));
        if (d < 3) b.glowCol = w.col;
      });
    }
  }

  function buildingColor(b) {
    var base = mix(theme.a, theme.b, b.hue);
    if (b.glow > 0.01) base = mix(base, b.glowCol || theme.b, b.glow);
    return base;
  }

  function drawBuilding(b, t) {
    var grow = clamp((t - b.delay) / 1.3, 0, 1);
    if (grow <= 0) return;
    var g = easeOutBack(grow);
    var lift = 0;
    if (b.jumpT && now > b.jumpT && now < b.jumpT + 0.6) lift = Math.sin((now - b.jumpT) / 0.6 * Math.PI) * 1.2;
    var col = buildingColor(b);
    var lw = theme.line * (1 + b.glow * 1.5);
    var hx = b.w / 2, hz = b.d / 2, x = b.x, z = b.z;

    if (b.kind === 'plot') {
      // dashed outline on the ground with corner posts
      var y0 = 0.04, pulse = 0.5 + 0.5 * Math.sin(t * 1.5 + b.hue * 6);
      var c = [[x - hx, y0, z - hz], [x + hx, y0, z - hz], [x + hx, y0, z + hz], [x - hx, y0, z + hz]];
      ctx.setLineDash([5, 5]);
      for (var i = 0; i < 4; i++) line3(c[i], c[(i + 1) % 4], col, (0.45 + 0.4 * pulse) * g, lw);
      ctx.setLineDash([]);
      for (i = 0; i < 4; i++) line3(c[i], [c[i][0], 0.6 * g, c[i][2]], col, 0.8 * g, lw);
      return;
    }

    var h = b.h * g, y = lift;
    var rh = b.kind === 'house' ? b.rh * g : 0;
    var P = [
      [x - hx, y, z - hz], [x + hx, y, z - hz], [x + hx, y, z + hz], [x - hx, y, z + hz],
      [x - hx, y + h, z - hz], [x + hx, y + h, z - hz], [x + hx, y + h, z + hz], [x - hx, y + h, z + hz]
    ];
    if (rh) { P.push([x - hx, y + h + rh, z]); P.push([x + hx, y + h + rh, z]); }

    // faces (for the dark glass fill)
    var faces = [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
    if (rh) faces.push([4, 5, 9, 8], [7, 6, 9, 8], [4, 8, 7], [5, 9, 6]);
    else faces.push([4, 5, 6, 7]);
    var C = P.map(toCam);
    for (i = 0; i < C.length; i++) if (C[i][2] < NEAR) return;
    var S = C.map(proj);

    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = theme.fill;
    faces.forEach(function (f) {
      ctx.beginPath(); ctx.moveTo(S[f[0]][0], S[f[0]][1]);
      for (var k = 1; k < f.length; k++) ctx.lineTo(S[f[k]][0], S[f[k]][1]);
      ctx.closePath(); ctx.fill();
    });

    ctx.globalCompositeOperation = theme.blend;
    var edges = [[0, 1], [1, 2], [2, 3], [3, 0], [0, 4], [1, 5], [2, 6], [3, 7], [4, 5], [5, 6], [6, 7], [7, 4]];
    if (rh) edges.push([8, 9], [4, 8], [7, 8], [5, 9], [6, 9]);
    var f0 = fog(C[0][2]);
    edges.forEach(function (e) {
      var A = S[e[0]], B = S[e[1]];
      ctx.strokeStyle = rgba(col, 0.12 * f0 * (1 + b.glow * 2));
      ctx.lineWidth = lw * 5;
      ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
      ctx.strokeStyle = rgba(col, (0.6 + 0.4 * b.glow) * f0);
      ctx.lineWidth = lw * 1.2;
      ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
    });

    // windows on walls that face the camera
    var normals = [[0, 0, -1], [1, 0, 0], [0, 0, 1], [-1, 0, 0]];
    var wcol = theme.dark ? [255, 236, 170] : [230, 160, 40];
    b.windows.forEach(function (wn) {
      var nrm = normals[wn.side];
      var wx, wz;
      if (wn.side === 0) { wx = x - hx + wn.u * b.w; wz = z - hz - 0.01; }
      else if (wn.side === 1) { wx = x + hx + 0.01; wz = z - hz + wn.u * b.d; }
      else if (wn.side === 2) { wx = x + hx - wn.u * b.w; wz = z + hz + 0.01; }
      else { wx = x - hx - 0.01; wz = z + hz - wn.u * b.d; }
      var p = [wx, y + wn.v * h, wz];
      if (dot(nrm, sub(eye, p)) <= 0) return;
      var lit = wn.on ? 0.55 + 0.45 * Math.sin(t * wn.sp + wn.ph) : 0.08;
      lit = Math.max(lit, b.glow);
      var c2 = toCam(p);
      if (c2[2] < NEAR) return;
      var s = proj(c2), size = clamp(F * 0.22 / c2[2], 1, 6);
      ctx.fillStyle = rgba(wcol, lit * fog(c2[2]));
      ctx.fillRect(s[0] - size / 2, s[1] - size / 2, size, size);
    });

    // the hero house gets a spinning gold diamond (a price pin) above it
    if (b.hero && grow > 0.6) {
      var topY = y + h + rh + 2.4 + Math.sin(t * 1.6) * 0.35, rad = 0.9, spin = t * 1.3;
      var ring = [];
      for (i = 0; i < 4; i++) ring.push([x + Math.cos(spin + i * 1.5708) * rad, topY, z + Math.sin(spin + i * 1.5708) * rad]);
      var tip1 = [x, topY + 1.3, z], tip2 = [x, topY - 1.3, z];
      for (i = 0; i < 4; i++) {
        var nx = ring[(i + 1) % 4];
        line3(ring[i], nx, theme.gold, 0.3, 7); line3(ring[i], nx, theme.gold, 1, 1.6);
        line3(ring[i], tip1, theme.gold, 0.3, 7); line3(ring[i], tip1, theme.gold, 1, 1.6);
        line3(ring[i], tip2, theme.gold, 0.3, 7); line3(ring[i], tip2, theme.gold, 1, 1.6);
      }
      line3(tip2, [x, y + h + rh, z], theme.gold, 0.35 + 0.25 * Math.sin(t * 3), 2);
    }
  }

  function drawSparks(dt) {
    ctx.globalCompositeOperation = theme.blend;
    sparks.forEach(function (p) {
      if (!reduceMotion) p.y += p.v * dt;
      if (p.y > 24) { p.y = 0; }
      var c = toCam([p.x + Math.sin(now * 0.3 + p.ph) * 0.8, p.y, p.z]);
      if (c[2] < NEAR) return;
      var s = proj(c), size = clamp(F * 0.06 * p.s / c[2], 0.5, 4);
      var a = fog(c[2]) * (0.5 + 0.5 * Math.sin(now * 2 + p.ph)) * (1 - p.y / 26);
      ctx.fillStyle = rgba(p.gold ? theme.gold : theme.b, a);
      ctx.beginPath(); ctx.arc(s[0], s[1], size, 0, 6.283); ctx.fill();
    });
    for (var i = debris.length - 1; i >= 0; i--) {
      var d = debris[i];
      d.vy -= 9 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.life -= dt * 0.55;
      if (d.life <= 0 || d.y < 0) { debris.splice(i, 1); continue; }
      var c3 = toCam([d.x, d.y, d.z]);
      if (c3[2] < NEAR) continue;
      var s3 = proj(c3), sz = clamp(F * 0.12 / c3[2], 1, 5);
      ctx.fillStyle = rgba(d.col, d.life);
      ctx.beginPath(); ctx.arc(s3[0], s3[1], sz, 0, 6.283); ctx.fill();
    }
  }

  function drawStars() {
    if (!theme.dark) return;
    ctx.globalCompositeOperation = 'lighter';
    stars.forEach(function (s) {
      var a = 0.25 + 0.35 * Math.sin(now * 1.2 + s.ph);
      ctx.fillStyle = 'rgba(220,225,255,' + a.toFixed(3) + ')';
      ctx.fillRect(s.x * W, s.y * H, s.s, s.s);
    });
  }

  var nextWave = 2.5;
  function frame() {
    var t = performance.now() / 1000 - start;
    var dt = Math.min(t - last, 0.05); last = t; now = t;
    if (reduceMotion) t = 40; // still picture for people who turn motion off
    setCamera(t);
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, W, H);
    drawStars();
    ctx.globalCompositeOperation = theme.blend;
    drawGrid(t);
    if (now > nextWave) { waves.push({ t0: now, col: theme.b, speed: 14, max: 34, strong: false }); nextWave = now + 7; }
    buildings.forEach(function (b) { b.glow *= Math.pow(0.12, dt); });
    drawWaves();
    // far buildings first, so near ones cover them
    buildings.forEach(function (b) { b.camZ = toCam([b.x, 0, b.z])[2]; });
    buildings.slice().sort(function (p, q) { return q.camZ - p.camZ; }).forEach(function (b) { drawBuilding(b, t); });
    drawSparks(dt);
    ctx.globalCompositeOperation = 'source-over';
    if (!document.hidden) requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { last = performance.now() / 1000 - start; requestAnimationFrame(frame); } });
  requestAnimationFrame(frame);

  window.__bg3d = { setTheme: setTheme, burst: burst, lastToken: null };
})();
