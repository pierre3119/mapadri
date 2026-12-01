/* MapAdri – © 2026 Pierre DULOY – https://github.com/pierre3119/mapadri
   Feu d'artifice de victoire (canvas 2D transparent par-dessus le globe). */
(function (global) {
  'use strict';

  var cv = null, g = null, W = 0, H = 0, dpr = 1;
  var rockets = [], sparks = [], flashes = [];
  var running = false, until = 0, nextLaunch = 0, last = 0, onBoom = null, onLaunch = null;

  function rnd(a, b) { return a + Math.random() * (b - a); }

  function resize() {
    dpr = Math.min(global.devicePixelRatio || 1, 1.5);
    W = cv.clientWidth || global.innerWidth;
    H = cv.clientHeight || global.innerHeight;
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
  }

  function explode(x, y, hue) {
    var n = Math.round(rnd(70, 120)), s = Math.min(W, H) * rnd(0.3, 0.52);
    var ringLike = Math.random() < 0.3, hue2 = Math.random() < 0.55 ? (hue + rnd(40, 180)) % 360 : hue;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = s * (ringLike ? rnd(0.88, 1) : Math.pow(Math.random(), 0.55));
      sparks.push({
        x: x, y: y, px: x, py: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0, max: rnd(1.0, 1.9), hue: (i % 2 ? hue2 : hue) + rnd(-12, 12),
        size: rnd(2.2, 4.4), twinkle: Math.random() < 0.3
      });
    }
    flashes.push({ x: x, y: y, life: 0, hue: hue });
    if (onBoom) onBoom();
  }

  function launch() {
    var tx = W * rnd(0.12, 0.88);
    rockets.push({
      x0: tx + rnd(-0.08, 0.08) * W, y0: H + 10, tx: tx, ty: H * rnd(0.12, 0.5),
      x: tx, y: H + 10, t: 0, dur: rnd(0.5, 0.85), hue: Math.random() * 360
    });
    if (onLaunch) onLaunch();
  }

  function step(dt) {
    var i;
    for (i = rockets.length - 1; i >= 0; i--) {
      var r = rockets[i], ox = r.x, oy = r.y;
      r.t += dt / r.dur;
      var e = 1 - (1 - Math.min(1, r.t)) * (1 - Math.min(1, r.t));
      r.x = r.x0 + (r.tx - r.x0) * e;
      r.y = r.y0 + (r.ty - r.y0) * e;
      g.strokeStyle = 'rgba(255,236,170,0.9)';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(ox, oy);
      g.lineTo(r.x, r.y);
      g.stroke();
      if (r.t >= 1) {
        rockets.splice(i, 1);
        explode(r.x, r.y, r.hue);
      }
    }

    for (i = flashes.length - 1; i >= 0; i--) {
      var f = flashes[i];
      f.life += dt;
      if (f.life > 0.25) { flashes.splice(i, 1); continue; }
      var rad = Math.min(W, H) * 0.16 * (0.4 + f.life * 3), gr = g.createRadialGradient(f.x, f.y, 0, f.x, f.y, rad);
      gr.addColorStop(0, 'hsla(' + f.hue + ',100%,92%,' + (0.6 * (1 - f.life / 0.25)) + ')');
      gr.addColorStop(1, 'hsla(' + f.hue + ',100%,60%,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(f.x, f.y, rad, 0, Math.PI * 2);
      g.fill();
    }

    var grav = Math.min(W, H) * 0.42, dragF = Math.exp(-1.9 * dt);
    for (i = sparks.length - 1; i >= 0; i--) {
      var s = sparks[i];
      s.life += dt;
      if (s.life >= s.max) { sparks.splice(i, 1); continue; }
      s.px = s.x; s.py = s.y;
      s.vx *= dragF;
      s.vy = s.vy * dragF + grav * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      var k = s.life / s.max, alpha = 1 - k * k;
      if (s.twinkle) alpha *= 0.55 + 0.45 * Math.sin(s.life * 45);
      g.strokeStyle = 'hsla(' + s.hue + ',100%,' + (62 + 25 * (1 - k)) + '%,' + alpha + ')';
      g.lineWidth = s.size;
      g.beginPath();
      g.moveTo(s.px, s.py);
      g.lineTo(s.x, s.y);
      g.stroke();
    }
  }

  function frame(ts) {
    if (!running) return;
    var elapsed = Math.min(0.3, Math.max(0, (ts - last) / 1000));
    last = ts;
    if (cv.clientWidth !== W || cv.clientHeight !== H) resize();

    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // on efface doucement l'image précédente : les étincelles laissent une traînée
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = 'rgba(0,0,0,' + Math.min(1, elapsed * 9) + ')';
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';

    if (ts < until && ts >= nextLaunch) {
      launch();
      nextLaunch = ts + rnd(170, 430);
    }

    // petits pas de simulation : le feu d'artifice garde sa vitesse même si l'appareil est lent
    var n = Math.max(1, Math.ceil(elapsed / 0.034));
    for (var i = 0; i < n; i++) step(elapsed / n);

    if (ts >= until && !rockets.length && !sparks.length && !flashes.length) {
      stop();
      return;
    }
    requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    rockets = []; sparks = []; flashes = [];
    if (cv) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, cv.width, cv.height);
      cv.style.display = 'none';
    }
  }

  global.FX = {
    // Tire un feu d'artifice pendant ms millisecondes. opts.boom / opts.launch : sons associés.
    fireworks: function (ms, opts) {
      opts = opts || {};
      if (!cv) {
        cv = document.getElementById('fx');
        g = cv.getContext('2d');
      }
      cv.style.display = 'block';
      resize();
      onBoom = opts.boom || null;
      onLaunch = opts.launch || null;
      var t = performance.now();
      until = t + ms;
      nextLaunch = t + 120;
      // deux bouquets tout de suite : la récompense doit être immédiate
      explode(W * rnd(0.2, 0.42), H * rnd(0.2, 0.42), rnd(0, 360));
      explode(W * rnd(0.58, 0.8), H * rnd(0.2, 0.42), rnd(0, 360));
      launch();
      if (!running) {
        running = true;
        last = t;
        requestAnimationFrame(frame);
      }
    },
    stop: stop,
    active: function () { return running; }
  };
})(window);
