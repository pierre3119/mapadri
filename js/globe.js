/* MapAdri – © 2026 Pierre DULOY – https://github.com/pierre3119/mapadri
   Le globe 3D : rendu, caméra, zoom et sélection des pays. */
(function (global) {
  'use strict';

  var THREE = global.THREE, Geo = global.Geo;
  var D2R = Math.PI / 180, R2D = 180 / Math.PI;
  var FOV = 38, TAN = Math.tan(FOV * D2R / 2);
  var R_LAND = 1.004, R_HI = 1.0062, R_LINE = 1.0085, R_MARK = 1.011, R_RING = 1.016;
  var MIN_DIST = 1.16;
  var TINY = 1.0;                       // en dessous de cette taille (degrés) le pays reçoit une pastille
  var PALETTE = [0xffd95a, 0xffa45c, 0xff8a9a, 0xc8a6ff, 0x8ee6a0, 0x62d8c8, 0xc4ea6c];
  var ICE = 0xf2f7ff;

  var canvas, renderer, scene, camera, W = 1, H = 1;
  var countries = [], byId = {}, tiny = [];
  var posAttr, colAttr, land, satMarks, style = 'map', lines, stars, markWhite, markColor, markColAttr, ring, ringState = null;
  var hl = {}, selectState = null, flashState = null, hoverId = null;
  var view = { lat: 22, lng: 12, dist: 3.4 };
  var homeDist = 3.4, maxDist = 4.3;
  var insets = { top: 0, right: 0, bottom: 0, left: 0 }, off = { x: 0, y: 0 }, offT = { x: 0, y: 0 }, offA = { x: 0, y: 0 };
  var fly = null, vel = { lat: 0, lng: 0 }, autoRotate = false, idleSince = 0, locked = false;
  var pointers = {}, npointers = 0, drag = null, pinch = null;
  var raycaster, ndc, unit, tmpV, tmpA = [0, 0, 0];
  var last = 0, starAngle = 0, starLng = 0;

  var G = { ready: false, countries: countries, byId: byId, onTap: null, onFrame: null, prefer: null };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function wrap(a) { return ((a + 180) % 360 + 360) % 360 - 180; }
  function now() { return performance.now(); }
  function easeInOut(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  // Départ en trombe puis long ralentissement (la Terre qui tourne pour fêter la victoire).
  function spinEase(t) {
    var s = clamp(t / 0.1, 0, 1);
    return (1 - Math.pow(1 - t, 3.2)) * s * s * (3 - 2 * s);
  }

  /* ---------------------------------------------------------------- construction */

  function discTexture(soft) {
    var c = document.createElement('canvas');
    c.width = c.height = 64;
    var g = c.getContext('2d');
    if (soft) {
      var gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(0.35, 'rgba(255,255,255,0.85)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 64, 64);
    } else {
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(32, 32, 29, 0, Math.PI * 2);
      g.fill();
    }
    return new THREE.CanvasTexture(c);
  }

  function buildEarth() {
    var mat = new THREE.MeshBasicMaterial({ color: 0x2a6fc0 });
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(1, 128, 64), mat));
    if (global.EARTH_TEXTURE) {
      new THREE.TextureLoader().load(global.EARTH_TEXTURE, function (tx) {
        tx.anisotropy = renderer.capabilities.getMaxAnisotropy();
        mat.map = tx;
        mat.color.set(0xffffff);
        mat.needsUpdate = true;
      });
    }
  }

  function buildSky() {
    var n = 1500, p = new Float32Array(n * 3), c = new Float32Array(n * 3);
    for (var i = 0; i < n; i++) {
      var u = Math.random() * 2 - 1, a = Math.random() * 2 * Math.PI, s = Math.sqrt(1 - u * u);
      p[3 * i] = 150 * s * Math.cos(a);
      p[3 * i + 1] = 150 * u;
      p[3 * i + 2] = 150 * s * Math.sin(a);
      var b = 0.3 + 0.7 * Math.pow(Math.random(), 2.2), tint = Math.random();
      c[3 * i] = b * (tint > 0.75 ? 1 : 0.88);
      c[3 * i + 1] = b * 0.92;
      c[3 * i + 2] = b * (tint < 0.25 ? 0.8 : 1);
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    stars = new THREE.Points(g, new THREE.PointsMaterial({
      size: 3.2, sizeAttenuation: false, vertexColors: true, map: discTexture(true),
      transparent: true, depthWrite: false
    }));
    stars.frustumCulled = false;
    stars.renderOrder = -2;
    scene.add(stars);
  }

  function buildAtmosphere() {
    var vs = 'varying vec3 vN; varying vec3 vV;' +
      'void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal);' +
      ' vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }';
    // halo extérieur
    var glow = new THREE.Mesh(new THREE.SphereGeometry(1.2, 64, 32), new THREE.ShaderMaterial({
      vertexShader: vs,
      fragmentShader: 'varying vec3 vN; varying vec3 vV;' +
        'void main(){ float f = clamp(-dot(normalize(vN), normalize(vV)) / 0.553, 0.0, 1.0);' +
        ' gl_FragColor = vec4(0.36, 0.66, 1.0, 1.0) * pow(f, 2.4) * 0.95; }',
      side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false
    }));
    glow.renderOrder = -1;
    scene.add(glow);
    // voile bleuté sur le bord du disque : donne du volume à la sphère
    var rim = new THREE.Mesh(new THREE.SphereGeometry(1.018, 64, 32), new THREE.ShaderMaterial({
      vertexShader: vs,
      fragmentShader: 'varying vec3 vN; varying vec3 vV;' +
        'void main(){ float f = 1.0 - max(dot(normalize(vN), normalize(vV)), 0.0);' +
        ' gl_FragColor = vec4(0.62, 0.84, 1.0, pow(f, 2.8) * 0.9); }',
      transparent: true, depthWrite: false
    }));
    rim.renderOrder = 9;
    scene.add(rim);
  }

  function baseColor(c) {
    return c.id === 'AQ' ? ICE : PALETTE[(c.colorIndex - 1) % PALETTE.length];
  }

  function paint(c, hex) {
    var r = (hex >> 16) & 255, g = (hex >> 8) & 255, b = hex & 255, a = colAttr.array;
    for (var i = c.start * 3, e = (c.start + c.count) * 3; i < e; i += 3) {
      a[i] = r; a[i + 1] = g; a[i + 2] = b;
    }
    colAttr.needsUpdate = true;
    if (c.tinyIndex != null) {
      markColAttr.setXYZ(c.tinyIndex, r / 255, g / 255, b / 255);
      markColAttr.needsUpdate = true;
    }
  }

  function buildLand(positions) {
    posAttr = new THREE.BufferAttribute(positions, 3);
    colAttr = new THREE.BufferAttribute(new Uint8Array(positions.length), 3, true);

    tiny = countries.filter(function (c) { return c.size < TINY; });
    var mp = new Float32Array(tiny.length * 3);
    tiny.forEach(function (c, i) { c.tinyIndex = i; Geo.xyz(c.lng, c.lat, mp, i * 3); });
    markColAttr = new THREE.BufferAttribute(new Float32Array(tiny.length * 3), 3);

    countries.forEach(function (c) { paint(c, baseColor(c)); });

    var g = new THREE.BufferGeometry();
    g.setAttribute('position', posAttr);
    g.setAttribute('color', colAttr);
    land = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0.93, depthWrite: false, side: THREE.DoubleSide
    }));
    land.scale.setScalar(R_LAND);
    land.frustumCulled = false;
    land.renderOrder = 1;
    scene.add(land);

    // En vue satellite les pays ne sont plus coloriés ; ceux qu'on a trouvés le restent grâce à
    // ce second maillage, qui ne dessine que les plages de sommets qu'on lui indique.
    var sg = new THREE.BufferGeometry();
    sg.setAttribute('position', posAttr);
    sg.setAttribute('color', colAttr);
    satMarks = new THREE.Mesh(sg, [new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide
    })]);
    satMarks.scale.setScalar(R_LAND);
    satMarks.frustumCulled = false;
    satMarks.renderOrder = 1;
    satMarks.visible = false;
    scene.add(satMarks);

    var lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(Geo.buildBorders(countries), 3));
    lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.62, depthWrite: false
    }));
    lines.scale.setScalar(R_LINE);
    lines.frustumCulled = false;
    lines.renderOrder = 5;
    scene.add(lines);

    // pastilles des tout petits pays
    var dot = discTexture(false);
    var mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
    mg.setAttribute('color', markColAttr);
    markWhite = new THREE.Points(mg, new THREE.PointsMaterial({
      color: 0xffffff, size: 10, sizeAttenuation: false, map: dot, transparent: true, depthWrite: false
    }));
    markColor = new THREE.Points(mg, new THREE.PointsMaterial({
      vertexColors: true, size: 7, sizeAttenuation: false, map: dot, transparent: true, depthWrite: false
    }));
    [markWhite, markColor].forEach(function (m, i) {
      m.scale.setScalar(R_MARK);
      m.frustumCulled = false;
      m.renderOrder = 6 + i;
      scene.add(m);
    });

    // surbrillances : elles partagent les sommets des pays et n'en dessinent qu'une plage
    [['hover', 0xffffff, 0.3, 2], ['flash', 0xff4d4d, 0, 3], ['select', 0xfff06a, 0.6, 4]].forEach(function (d) {
      var hg = new THREE.BufferGeometry();
      hg.setAttribute('position', posAttr);
      hg.setDrawRange(0, 0);
      var m = new THREE.Mesh(hg, new THREE.MeshBasicMaterial({
        color: d[1], transparent: true, opacity: d[2], depthWrite: false, side: THREE.DoubleSide
      }));
      m.scale.setScalar(R_HI);
      m.frustumCulled = false;
      m.visible = false;
      m.renderOrder = d[3];
      scene.add(m);
      hl[d[0]] = m;
    });

    ring = new THREE.Mesh(new THREE.RingGeometry(0.87, 1, 72), new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide
    }));
    ring.visible = false;
    ring.renderOrder = 8;
    scene.add(ring);
  }

  function setRange(mesh, c) {
    if (c && c.count > 0) {
      mesh.geometry.setDrawRange(c.start, c.count);
      mesh.visible = true;
    } else {
      mesh.visible = false;
    }
  }

  /* ---------------------------------------------------------------- caméra */

  function applyView() {
    var la = view.lat * D2R, lo = view.lng * D2R, c = Math.cos(la);
    camera.position.set(c * Math.cos(lo) * view.dist, Math.sin(la) * view.dist, -c * Math.sin(lo) * view.dist);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    // les étoiles suivent presque la caméra : c'est la Terre qui semble tourner, pas le ciel
    starAngle += wrap(view.lng - starLng) * 0.92;
    starLng = view.lng;
    if (stars) stars.rotation.y = starAngle * D2R;
  }

  function degPerPx() { return (view.dist - 1) * 2 * TAN / H * R2D; }
  function markerPx() { return clamp(11 / (view.dist - 1), 6, 20); }

  // snap : après un changement de taille d'écran, un globe qui était à sa distance « normale »
  // y reste (sinon il déborderait de l'écran ou deviendrait tout petit).
  function computeHome(snap) {
    var old = homeDist, wasHome = Math.abs(view.dist - old) < 0.03 * old;
    var fw = W - insets.left - insets.right, fh = H - insets.top - insets.bottom;
    var m = Math.max(Math.min(fw, fh), 0.7 * Math.min(W, H));
    homeDist = clamp(1 / Math.sin(Math.atan(0.95 * m * TAN / H)), 2, 9);
    maxDist = homeDist * 1.25;
    if (!snap) return;
    if (fly) {
      if (Math.abs(fly.b.dist - old) < 0.03 * old) fly.b.dist = homeDist;
    } else if (wasHome) {
      view.dist = homeDist;
    }
  }

  function applyOffset() {
    offA.x = off.x; offA.y = off.y;
    camera.setViewOffset(W, H, -off.x, -off.y, W, H);
  }

  function resize() {
    W = Math.max(1, canvas.clientWidth || global.innerWidth);
    H = Math.max(1, canvas.clientHeight || global.innerHeight);
    renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2));
    renderer.setSize(W, H, false);
    applyOffset();
    computeHome(true);
    view.dist = clamp(view.dist, MIN_DIST, maxDist);
  }

  // Distance de la caméra pour qu'un arc de « deg » degrés occupe la part « share » de la place libre.
  function distFor(deg, share) {
    var free = Math.max(Math.min(W - insets.left - insets.right, H - insets.top - insets.bottom), 0.5 * Math.min(W, H));
    return clamp(1 + (deg * D2R) / (share * free * 2 * TAN / H), MIN_DIST, homeDist);
  }

  function fitDist(c) { return distFor(c.fit, 0.5); }

  // opts.lift : la caméra prend du recul au milieu du trajet ; opts.lock : on ne peut pas
  // attraper le globe pendant le trajet.
  function flyTo(to, ms, opts) {
    opts = opts || {};
    var a = { lat: view.lat, lng: view.lng, dist: view.dist };
    var b = {
      lat: to.lat == null ? a.lat : clamp(to.lat, -80, 80),
      lng: a.lng,
      dist: to.dist == null ? clamp(a.dist, MIN_DIST, maxDist) : clamp(to.dist, MIN_DIST, maxDist)
    };
    if (to.lng != null) b.lng = a.lng + wrap(to.lng - a.lng);
    if (opts.turns) {
      if (b.lng > a.lng) b.lng -= 360;
      b.lng -= 360 * opts.turns;
    }
    vel.lat = vel.lng = 0;
    locked = !!opts.lock;
    if (locked) releaseAll();
    fly = {
      t0: now(), dur: Math.max(1, ms == null ? 900 : ms), a: a, b: b, ease: opts.ease || easeInOut,
      lift: opts.lift || 0, done: opts.done
    };
  }

  function updateMotion(ts, dt) {
    if (fly) {
      var t = clamp((ts - fly.t0) / fly.dur, 0, 1), e = fly.ease(t), a = fly.a, b = fly.b;
      view.lat = a.lat + (b.lat - a.lat) * e;
      view.lng = a.lng + (b.lng - a.lng) * e;
      view.dist = Math.min(maxDist, a.dist + (b.dist - a.dist) * e + fly.lift * Math.sin(Math.PI * clamp(e, 0, 1)));
      if (t >= 1) {
        var done = fly.done;
        fly = null;
        locked = false;
        view.lng = wrap(view.lng);
        if (done) done();
      }
      return;
    }
    if (drag) return;
    if (Math.abs(vel.lng) + Math.abs(vel.lat) > 0.4) {
      view.lng = wrap(view.lng + vel.lng * dt);
      view.lat = clamp(view.lat + vel.lat * dt, -80, 80);
      var f = Math.exp(-3.2 * dt);
      vel.lng *= f; vel.lat *= f;
      idleSince = ts;
    } else if (autoRotate && ts - idleSince > 2500) {
      view.lng = wrap(view.lng - 5 * dt);
    }
    if (view.dist > maxDist) view.dist += (maxDist - view.dist) * Math.min(1, 6 * dt);
  }

  /* ---------------------------------------------------------------- sélection */

  function project(lat, lng, r) {
    Geo.xyz(lng, lat, tmpA, 0);
    var p = camera.position;
    var front = tmpA[0] * p.x + tmpA[1] * p.y + tmpA[2] * p.z > 1.03;
    tmpV.set(tmpA[0] * r, tmpA[1] * r, tmpA[2] * r).project(camera);
    return { x: (tmpV.x + 1) / 2 * W, y: (1 - tmpV.y) / 2 * H, front: front };
  }

  function markerAt(x, y, target) {
    var best = null, bd = 1e9, rad = markerPx() / 2 + 3;
    for (var i = 0; i < tiny.length; i++) {
      var c = tiny[i], p = project(c.lat, c.lng, R_MARK);
      if (!p.front) continue;
      var d = Math.sqrt((p.x - x) * (p.x - x) + (p.y - y) * (p.y - y));
      if (c === target && d <= Math.max(rad, 26)) return c;
      if (d <= rad && d < bd) { bd = d; best = c; }
    }
    return best;
  }

  // Quel pays se trouve sous le doigt ? "prefer" est le pays recherché dans le jeu : pour lui
  // on est généreux (un petit doigt de 4 ans vise à peu près).
  function pick(cx, cy, prefer) {
    var rect = canvas.getBoundingClientRect(), x = cx - rect.left, y = cy - rect.top;
    var res = { onGlobe: false, country: null, lat: 0, lng: 0 };
    var target = prefer ? byId[prefer] : null;
    ndc.set(x / rect.width * 2 - 1, -(y / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    var mk = markerAt(x, y, target);
    var hit = raycaster.ray.intersectSphere(unit, tmpV);
    if (!hit) {
      if (mk) { res.onGlobe = true; res.country = mk; }
      return res;
    }
    res.onGlobe = true;
    res.lat = Math.asin(clamp(hit.y, -1, 1)) * R2D;
    res.lng = Math.atan2(-hit.z, hit.x) * R2D;
    var dpp = raycaster.ray.origin.distanceTo(hit) * 2 * TAN / H * R2D;
    var inside = Geo.locate(countries, res.lng, res.lat);
    if (target) {
      if (inside === target || mk === target) { res.country = target; return res; }
      var tol = clamp(26 - target.size / dpp / 3, 7, 26) * dpp;
      if (Geo.distTo(target, res.lng, res.lat, tol) <= tol) { res.country = target; return res; }
    }
    res.country = mk || inside || Geo.nearest(countries, res.lng, res.lat, 12 * dpp);
    return res;
  }

  /* ---------------------------------------------------------------- entrées */

  function pinchDist() {
    var k = Object.keys(pointers);
    if (k.length < 2) return 0;
    var a = pointers[k[0]], b = pointers[k[1]];
    return Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y));
  }

  function setHover(id) {
    if (id === hoverId) return;
    hoverId = id;
    setRange(hl.hover, id ? byId[id] : null);
    canvas.classList.toggle('pointing', !!id);
  }

  function releaseAll() {
    pointers = {}; npointers = 0; drag = null; pinch = null;
    canvas.classList.remove('grabbing');
  }

  function onDown(e) {
    if (locked || (e.pointerType === 'mouse' && e.button !== 0)) return;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* sans importance */ }
    pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    npointers = Object.keys(pointers).length;
    fly = null;
    vel.lat = vel.lng = 0;
    idleSince = now();
    if (npointers === 1) {
      drag = { x0: e.clientX, y0: e.clientY, t0: now(), lastT: now(), moved: 0, multi: false };
      canvas.classList.add('grabbing');
    } else if (drag) {
      drag.multi = true;
      pinch = { d0: pinchDist(), dist0: view.dist };
    }
  }

  function onMove(e) {
    var p = pointers[e.pointerId];
    if (!p) {
      if (e.pointerType === 'mouse' && !locked && G.ready) setHover((pick(e.clientX, e.clientY, null).country || {}).id || null);
      return;
    }
    var dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (locked || !drag) return;
    idleSince = now();
    if (npointers >= 2) {
      var d = pinchDist();
      if (pinch && pinch.d0 > 0 && d > 0) view.dist = clamp(1 + (pinch.dist0 - 1) * pinch.d0 / d, MIN_DIST, maxDist);
      return;
    }
    drag.moved = Math.max(drag.moved, Math.abs(e.clientX - drag.x0) + Math.abs(e.clientY - drag.y0));
    var k = degPerPx() * 1.3, t = now(), dt = Math.max(4, t - drag.lastT) / 1000;
    var dLng = -dx * k / Math.max(0.35, Math.cos(view.lat * D2R)), dLat = dy * k;
    view.lng = wrap(view.lng + dLng);
    view.lat = clamp(view.lat + dLat, -80, 80);
    vel.lng = vel.lng * 0.5 + dLng / dt * 0.5;
    vel.lat = vel.lat * 0.5 + dLat / dt * 0.5;
    drag.lastT = t;
  }

  function onUp(e) {
    if (!pointers[e.pointerId]) return;
    delete pointers[e.pointerId];
    npointers = Object.keys(pointers).length;
    if (npointers > 0) { pinch = null; return; }
    var d = drag, t = now();
    drag = null; pinch = null;
    canvas.classList.remove('grabbing');
    if (!d) return;
    var tap = e.type === 'pointerup' && !d.multi && t - d.t0 < 700 && d.moved < (e.pointerType === 'mouse' ? 7 : 16);
    if (tap || t - d.lastT > 90) vel.lat = vel.lng = 0;
    vel.lng = clamp(vel.lng, -360, 360);
    vel.lat = clamp(vel.lat, -200, 200);
    if (tap && !locked && G.onTap) {
      applyView();
      G.onTap(pick(e.clientX, e.clientY, G.prefer));
    }
  }

  function bindEvents() {
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('pointerleave', function () { if (!drag) setHover(null); });
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      if (locked) return;
      fly = null;
      idleSince = now();
      var dy = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY;
      view.dist = clamp(1 + (view.dist - 1) * Math.exp(clamp(dy, -400, 400) * 0.0013), MIN_DIST, maxDist);
    }, { passive: false });
  }

  /* ---------------------------------------------------------------- boucle */

  function frame(ts) {
    requestAnimationFrame(frame);
    var dt = clamp((ts - last) / 1000, 0, 0.05);
    last = ts;
    if (canvas.clientWidth !== W || canvas.clientHeight !== H) resize();

    updateMotion(ts, dt);
    applyView();

    var k = 1 - Math.exp(-7 * dt);
    off.x += (offT.x - off.x) * k;
    off.y += (offT.y - off.y) * k;
    if (Math.abs(off.x - offA.x) > 0.2 || Math.abs(off.y - offA.y) > 0.2) applyOffset();

    var mp = markerPx();
    markWhite.material.size = mp;
    markColor.material.size = mp * 0.66;

    if (selectState) hl.select.material.opacity = 0.5 + 0.28 * Math.sin((ts - selectState.t0) / 1000 * 6.5);
    if (flashState) {
      var ft = (ts - flashState.t0) / flashState.dur;
      if (ft >= 1) { flashState = null; hl.flash.visible = false; }
      else hl.flash.material.opacity = 0.85 * (1 - ft * ft);
    }
    if (ringState) {
      var c = ringState.c, ph = ((ts - ringState.t0) / 1100) % 1;
      var base = Math.max(Math.min(c.fit * 0.75, 12), 26 * degPerPx()) * D2R;
      ring.scale.setScalar(base * (2.4 - 1.4 * easeOut(ph)));
      ring.material.opacity = Math.min(1, ph * 4) * (1 - Math.max(0, ph - 0.8) * 5) * 0.95;
    }

    renderer.render(scene, camera);
    if (G.onFrame) G.onFrame(ts, dt);
  }

  /* ---------------------------------------------------------------- API */

  G.init = function (cv, opts) {
    opts = opts || {};
    canvas = cv;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch (e) {
      if (opts.onError) opts.onError(e);
      return false;
    }
    renderer.setClearColor(0x000000, 0);
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 500);
    raycaster = new THREE.Raycaster();
    ndc = new THREE.Vector2();
    unit = new THREE.Sphere(new THREE.Vector3(), 1);
    tmpV = new THREE.Vector3();

    buildEarth();
    buildSky();
    buildAtmosphere();
    resize();
    view.dist = homeDist;
    applyView();
    renderer.render(scene, camera);

    Geo.decode(global.WORLD_DATA).forEach(function (c) { countries.push(c); byId[c.id] = c; });
    Geo.buildMesh(countries, opts.onProgress, function (positions) {
      buildLand(positions);
      bindEvents();
      G.ready = true;
      last = now();
      requestAnimationFrame(frame);
      if (opts.onReady) opts.onReady();
    });
    return true;
  };

  // Zone occupée par l'interface : le globe se centre dans la place qui reste.
  // resized : l'écran vient de changer de taille (fenêtre redimensionnée, tablette tournée).
  G.setInsets = function (i, resized) {
    if (resized && (canvas.clientWidth !== W || canvas.clientHeight !== H)) resize();
    insets = { top: i.top || 0, right: i.right || 0, bottom: i.bottom || 0, left: i.left || 0 };
    offT.x = (insets.left - insets.right) / 2;
    offT.y = (insets.top - insets.bottom) / 2;
    computeHome(resized);
    if (resized) { off.x = offT.x; off.y = offT.y; applyOffset(); }
  };

  G.flyTo = flyTo;
  G.project = function (lat, lng) { return project(lat, lng, R_MARK); };
  // Cercle de la Terre à l'écran (centre et rayon en pixels).
  G.disc = function () {
    return { x: W / 2 + off.x, y: H / 2 + off.y, r: H / (2 * TAN) / Math.sqrt(Math.max(1e-6, view.dist * view.dist - 1)) };
  };
  G.pick = pick;
  G.view = function () { return { lat: view.lat, lng: view.lng, dist: view.dist, home: homeDist }; };
  G.isBusy = function () { return !!fly || !!drag; };

  G.home = function (ms) { flyTo({ dist: homeDist }, ms == null ? 800 : ms); };

  G.zoom = function (factor) {
    if (locked) return;                 // pas pendant un trajet du voyage ni pendant la fête
    flyTo({ dist: 1 + (view.dist - 1) * factor }, 320, { ease: easeOut });
  };

  // Amène un pays face à nous. opts.wide : garde du recul pour voir les pays voisins.
  G.focus = function (id, opts) {
    var c = byId[id];
    if (!c) return;
    opts = opts || {};
    var d = fitDist(c);
    d = opts.wide ? clamp(d * 1.7, Math.min(1.9, homeDist), homeDist) : Math.max(d, 1.3);
    flyTo({ lat: c.lat, lng: c.lng, dist: d }, opts.ms || 1100, { done: opts.done, lift: opts.lift, lock: opts.lock });
  };

  // Montre la région du pays sans le centrer exactement (aide du niveau facile).
  G.showRegion = function (id) {
    var c = byId[id];
    if (!c) return;
    var a = Math.random() * 2 * Math.PI, r = 10 + Math.random() * 12;
    flyTo({ lat: c.lat + Math.sin(a) * r * 0.6, lng: c.lng + Math.cos(a) * r, dist: homeDist }, 1300);
  };

  // La Terre tourne très vite puis ralentit, et s'arrête face au pays trouvé.
  G.spin = function (id, ms, done) {
    var c = byId[id] || { lat: view.lat, lng: view.lng, fit: 40 };
    flyTo({ lat: clamp(c.lat, -60, 60), lng: c.lng, dist: clamp(fitDist(c) * 1.9, homeDist * 0.8, homeDist) },
      ms || 3600, { turns: 3, ease: spinEase, lock: true, done: done });
  };

  // Cadre une région du monde (un continent) : centre et largeur en degrés.
  G.frame = function (lat, lng, extent, ms) {
    flyTo({ lat: lat, lng: lng, dist: distFor(extent, 0.9) }, ms || 1200);
  };

  G.ease = easeInOut;
  G.stop = function () { fly = null; vel.lat = vel.lng = 0; locked = false; };
  G.setAutoRotate = function (on) { autoRotate = !!on; idleSince = 0; };

  G.setHover = setHover;

  // Surbrillance clignotante du pays choisi (null pour l'enlever).
  G.select = function (id, color) {
    var c = id ? byId[id] : null;
    setRange(hl.select, c);
    selectState = c ? { t0: now() } : null;
    if (c) hl.select.material.color.set(color == null ? 0xfff06a : color);
  };

  G.flash = function (id, color, ms) {
    var c = byId[id];
    if (!c) return;
    setRange(hl.flash, c);
    hl.flash.material.color.set(color == null ? 0xff4d4d : color);
    flashState = { t0: now(), dur: ms || 900 };
  };

  // Anneau qui se resserre sur le pays pour attirer l'oeil.
  G.pulse = function (id, color) {
    var c = id ? byId[id] : null;
    ringState = c ? { c: c, t0: now() } : null;
    ring.visible = !!c;
    if (!c) return;
    Geo.xyz(c.lng, c.lat, tmpA, 0);
    ring.position.set(tmpA[0] * R_RING, tmpA[1] * R_RING, tmpA[2] * R_RING);
    ring.lookAt(tmpA[0] * 3, tmpA[1] * 3, tmpA[2] * 3);
    ring.material.color.set(color == null ? 0xffffff : color);
  };

  // keep : le pays reste colorié même en vue satellite (pays trouvé).
  G.paint = function (id, hex, keep) {
    var c = byId[id];
    if (!c) return;
    paint(c, hex == null ? baseColor(c) : hex);
    if (keep && c.count > 0 && !c.kept) {
      c.kept = true;
      satMarks.geometry.addGroup(c.start, c.count, 0);
    }
  };

  G.resetColors = function () {
    countries.forEach(function (c) { paint(c, baseColor(c)); c.kept = false; });
    satMarks.geometry.clearGroups();
  };

  // 'map' : pays coloriés ; 'sat' : vue satellite avec seulement les frontières.
  G.setStyle = function (s) {
    style = s === 'sat' ? 'sat' : 'map';
    land.visible = style === 'map';
    satMarks.visible = style === 'sat';
    lines.material.opacity = style === 'sat' ? 0.8 : 0.62;
    markColor.visible = style === 'map';
  };

  global.Globe = G;
})(window);
