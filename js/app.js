/* MapAdri – © 2026 Pierre DULOY – https://github.com/pierre3119/mapadri
   L'application : écrans, exploration, voyage, jeux des drapeaux et réglages. */
(function (global) {
  'use strict';

  var Globe = global.Globe, Geo = global.Geo, Sound = global.Sound, FX = global.FX, Buddy = global.Buddy;
  var DATA = global.COUNTRIES, PHOTOS = global.PHOTOS || {};
  var body = document.body;
  var FRANCE_AREA = 551695;
  var ROUND = 6;                       // nombre de drapeaux par partie du mode « Jouer »
  var MAX_PINS = 6;                    // petits drapeaux plantés sur le globe (jeu des continents)
  var PHOTO_MS = 3800;                 // durée d'affichage d'une photo pendant le voyage
  var GREEN = 0x3ddc6a, YELLOW = 0xfff06a, RED = 0xff4d4d, DIM = 0x8d96b0;

  // Jeu « tous les drapeaux » : le monde entier ou un continent.
  // view : où regarder au départ (latitude, longitude, largeur en degrés).
  var SCOPES = {
    W: { n: 'Monde entier', of: 'du monde entier', into: 'partout dans le monde', ico: '🌍', cls: 'explore' },
    EU: { n: 'Europe', of: "d'Europe", into: 'en Europe', ico: '🏰', cls: 'l2', view: [52, 14, 46] },
    AF: { n: 'Afrique', of: "d'Afrique", into: 'en Afrique', ico: '🦁', cls: 'play', view: [2, 18, 74] },
    AS: { n: 'Asie', of: "d'Asie", into: 'en Asie', ico: '🐼', cls: 'l3', view: [30, 88, 90] },
    NA: { n: 'Amérique du Nord', of: "d'Amérique du Nord", into: 'en Amérique du Nord', ico: '🦅', cls: 'trip', view: [38, -96, 80] },
    SA: { n: 'Amérique du Sud', of: "d'Amérique du Sud", into: 'en Amérique du Sud', ico: '🦜', cls: 'l1', view: [-20, -60, 66] },
    OC: { n: 'Océanie', of: "d'Océanie", into: 'en Océanie', ico: '🦘', cls: 'all', view: [-18, 152, 76] }
  };

  var store = load();
  var head = loadHead();               // photo choisie pour la tête du bonhomme : { img, skin } ou null
  var screen = 'loading', timers = [], toastTimer = 0, trayTimer = 0, bravoToken = 0;
  var selected = null, cardOpen = false;
  var game = null, trip = null, photoToken = 0;
  var pins = [], capital = null, freeBox = null;

  function $(id) { return document.getElementById(id); }

  /* ---------------------------------------------------------------- outils */

  // Tout est enregistré dans le navigateur, sur l'appareil : rien n'est envoyé ailleurs.
  // « mapadri » : étoiles, progression et préférences ; « mapadri-tete » : la photo du bonhomme.
  function load() {
    try { return JSON.parse(global.localStorage.getItem('mapadri') || '{}') || {}; } catch (e) { return {}; }
  }
  function save() {
    try {
      global.localStorage.setItem('mapadri', JSON.stringify(store));
      return true;
    } catch (e) {
      return false;                                        // navigation privée, stockage plein…
    }
  }
  function loadHead() {
    try {
      var h = JSON.parse(global.localStorage.getItem('mapadri-tete') || 'null');
      return h && /^data:image\/(png|webp|jpeg);base64,/.test(h.img || '') ? h : null;
    } catch (e) {
      return null;
    }
  }
  function saveHead() {
    try {
      if (head) global.localStorage.setItem('mapadri-tete', JSON.stringify(head));
      else global.localStorage.removeItem('mapadri-tete');
      return true;
    } catch (e) {
      return false;
    }
  }

  function later(fn, ms) {
    var t = setTimeout(function () {
      timers.splice(timers.indexOf(t), 1);
      fn();
    }, ms);
    timers.push(t);
  }
  function clearTimers() {
    timers.forEach(clearTimeout);
    timers = [];
  }

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = a[i];
      a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function flagUrl(id) { return 'flags/' + id.toLowerCase() + '.svg'; }

  // Les noms sont stockés avec leur article ("la France", "les États-Unis", "Cuba").
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function bare(n) { return cap(n.replace(/^(les |le |la |l')/i, '')); }
  function plural(n) { return /^les /i.test(n); }
  function itIs(n) { return (plural(n) ? 'ce sont ' : "c'est ") + n; }

  function fmtInt(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0'); }
  function dec1(x) { return String(Math.round(x * 10) / 10).replace('.', ','); }
  function fmtPop(p) {
    if (p >= 995e6) { var b = Math.round(p / 1e8) / 10; return dec1(b) + (b >= 2 ? ' milliards' : ' milliard'); }
    if (p >= 1e6) { var m = p >= 1e7 ? Math.round(p / 1e6) : Math.round(p / 1e5) / 10; return dec1(m) + (m >= 2 ? ' millions' : ' million'); }
    if (p >= 1e4) return fmtInt(Math.round(p / 1000) * 1000);
    if (p >= 1000) return fmtInt(Math.round(p / 100) * 100);
    return fmtInt(p);
  }
  function nice(x) { return x < 3 ? dec1(Math.round(x * 2) / 2) : fmtInt(Math.round(x)); }
  function compare(id, area) {
    if (id === 'FR' || !area) return '';
    var r = area / FRANCE_AREA;
    if (r >= 1.4) return 'Grand comme ' + nice(r) + ' fois la France';
    if (r > 0.7) return 'Presque la même taille que la France';
    if (r < 1 / 2000) return 'Minuscule !';
    return 'La France est ' + nice(1 / r) + ' fois plus grande';
  }
  function contIcon(c) {
    if (/Antarctique/.test(c)) return '❄️';
    if (/Amérique/.test(c)) return '🌎';
    if (/^Asie|Océanie/.test(c)) return '🌏';
    return '🌍';
  }

  function portrait() { return global.matchMedia('(max-aspect-ratio: 4/5)').matches; }

  /* ---------------------------------------------------------------- écrans */

  function setScreen(name) {
    screen = name;
    clearTimers();
    FX.stop();
    hideBravo(true);
    hideToast();
    Sound.hush();
    Globe.stop();
    Buddy.run();
    body.setAttribute('data-screen', name);
  }

  // Dit au globe quelle place l'interface lui laisse, pour qu'il se centre dans le vide.
  function updateInsets(resized) {
    var W = global.innerWidth, H = global.innerHeight, i = { top: 0, right: 0, bottom: 0, left: 0 }, lift = 0;
    if (screen === 'home' || screen === 'levels' || screen === 'conts') {
      var p = $(screen);
      i.top = p.querySelector('.title').getBoundingClientRect().bottom + 4;
      i.bottom = H - p.querySelector('.choices').getBoundingClientRect().top + 4;
    } else if ((screen === 'explore' && cardOpen) || screen === 'trip') {
      var side = $(screen === 'trip' ? 'trip' : 'card');
      if (portrait()) { i.bottom = side.offsetHeight + 14; lift = i.bottom; }
      else i.right = side.offsetWidth + 26;
    } else if (screen === 'game') {
      i.top = $('target').getBoundingClientRect().bottom + 4;
      i.bottom = H - $('tray').getBoundingClientRect().top + 4;
    }
    body.style.setProperty('--lift', lift + 'px');
    Globe.setInsets(i, resized === true);
    // zone où le petit bonhomme peut courir quand la Terre déborde de l'écran
    var bar = $('top-right').getBoundingClientRect().bottom || 0;
    freeBox = { l: i.left, t: Math.max(i.top, bar), r: W - i.right, b: H - i.bottom };
  }

  function resetGlobe() {
    Globe.prefer = null;
    Globe.select(null);
    Globe.pulse(null);
    Globe.setHover(null);
    Globe.resetColors();
    clearPins();
    hideCapital();
    closeCard();
    selected = null;
  }

  function goHome() {
    setScreen('home');
    resetGlobe();
    game = null;
    trip = null;
    applyStyle();
    Globe.setAutoRotate(true);
    updateInsets();
    Globe.home(900);
  }

  function goLevels() {
    setScreen('levels');
    updateInsets();
    Globe.home(600);
    Sound.say('Choisis ton niveau !');
  }

  /* ---------------------------------------------------------------- vue satellite */

  // Le bouton 🛰️ est présent dans tous les modes ; il reste allumé tant que la vue satellite est active.
  function applyStyle() {
    var b = $('btn-style');
    Globe.setStyle(store.sat ? 'sat' : 'map');
    b.classList.toggle('on', !!store.sat);
    b.setAttribute('aria-pressed', store.sat ? 'true' : 'false');
  }

  /* ---------------------------------------------------------------- exploration */

  function startExplore() {
    setScreen('explore');
    resetGlobe();
    Globe.setAutoRotate(false);
    $('tip').classList.add('show');
    updateInsets();
    Globe.home(700);
    Sound.say('Touche un pays pour le découvrir !');
  }

  function addRow(icon, label, value, sub, cls) {
    var li = document.createElement('li');
    var ico = document.createElement('span'), txt = document.createElement('div');
    var lab = document.createElement('span'), val = document.createElement('b');
    if (cls) li.className = cls;
    ico.className = 'ico'; ico.textContent = icon;
    lab.className = 'lab'; lab.textContent = label;
    val.className = 'val'; val.textContent = value;
    txt.appendChild(lab);
    txt.appendChild(val);
    if (sub) {
      var s = document.createElement('span');
      s.className = 'sub'; s.textContent = sub;
      txt.appendChild(s);
    }
    li.appendChild(ico);
    li.appendChild(txt);
    $('card-rows').appendChild(li);
  }

  function fillCard(id) {
    var d = DATA[id], name = bare(d.n);
    $('card-flag').src = flagUrl(id);
    $('card-flag').alt = 'Drapeau : ' + name;
    $('card-name').textContent = name + (d.fun ? ' ' + d.fun : '');
    $('card-rows').innerHTML = '';
    if (d.cap) addRow('🏛️', 'Capitale', d.cap);
    if (d.pop) addRow('👪', 'Habitants', fmtPop(d.pop));
    if (d.area) addRow('📏', 'Superficie', fmtInt(d.area) + ' km²', compare(id, d.area));
    if (d.lang) addRow('🗣️', d.lang.indexOf(',') > 0 ? 'Langues' : 'Langue', d.lang);
    if (d.cont) addRow(contIcon(d.cont), 'Continent', d.cont);
    if (d.cur) addRow('💰', 'Monnaie', d.cur);
    if (d.terr && DATA[d.terr]) addRow('🤝', 'Rattaché à', bare(DATA[d.terr].n));
    if (d.fact) addRow(d.fact.slice(0, d.fact.indexOf(' ')), 'Le savais-tu ?', factText(d), null, 'fact');
    $('card').scrollTop = 0;
  }

  // Le fait remarquable est stocké sous la forme "emoji phrase".
  function factText(d) { return d.fact ? d.fact.slice(d.fact.indexOf(' ') + 1) : ''; }
  function factSpoken(d) { return d.fact ? ' Le savais-tu ? ' + factText(d).replace(/[«»]/g, '') : ''; }

  function speakCard(id) {
    var d = DATA[id], s = [cap(d.n) + '.'];
    if (d.cap) s.push('Capitale : ' + d.cap + '.');
    if (d.pop) s.push(d.pop >= 1e6 ? fmtPop(d.pop) + " d'habitants." : Math.round(d.pop) + ' habitants.');
    if (d.lang) s.push('On y parle ' + d.lang.replace(/,([^,]*)$/, ' et$1') + '.');
    if (d.cont) s.push('Continent : ' + d.cont + '.');
    Sound.say(s.join(' ') + factSpoken(d));
  }

  function openCard() { $('card').classList.add('open'); cardOpen = true; }
  function closeCard() { $('card').classList.remove('open'); cardOpen = false; }

  function selectCountry(c) {
    var d = DATA[c.id];
    if (!d) return;
    selected = c.id;
    $('tip').classList.remove('show');
    fillCard(c.id);
    openCard();
    updateInsets();
    Globe.select(c.id, YELLOW);
    Globe.pulse(c.size < 3 ? c.id : null);
    Globe.focus(c.id);
    showCapital(c.id);
    Sound.pop();
    Sound.say(cap(d.n) + ' !' + (d.cap ? ' Capitale : ' + d.cap + '.' : '') + factSpoken(d));
  }

  function deselect() {
    selected = null;
    Globe.select(null);
    Globe.pulse(null);
    hideCapital();
    closeCard();
    updateInsets();
  }

  /* ---------------------------------------------------------------- jeu */

  function pool(level) {
    return Object.keys(DATA).filter(function (id) {
      var l = DATA[id].lvl;
      return l && l <= level && Globe.byId[id];
    });
  }

  function scopeOf(id) {
    var c = DATA[id].cont;
    if (/^Europe/.test(c)) return 'EU';
    if (/^Asie/.test(c)) return 'AS';
    if (c === 'Afrique') return 'AF';
    if (c === 'Amérique du Sud') return 'SA';
    if (/^Amérique/.test(c)) return 'NA';
    if (c === 'Océanie') return 'OC';
    return null;
  }

  // Tous les pays d'un continent (ou du monde), les plus connus d'abord.
  function scopeList(scope) {
    return pool(3).filter(function (id) {
      return scope === 'W' || scopeOf(id) === scope;
    }).sort(function (a, b) {
      return (DATA[a].lvl - DATA[b].lvl) || ((DATA[b].pop || 0) - (DATA[a].pop || 0));
    });
  }

  // Pays déjà trouvés dans un continent : on les garde d'une fois sur l'autre.
  function atlas(scope) {
    var list = scopeList(scope), done = ((store.atlas || {})[scope] || []).filter(function (id) {
      return list.indexOf(id) >= 0;
    });
    return { list: list, done: done };
  }

  function goConts() {
    setScreen('conts');
    Array.prototype.forEach.call(document.querySelectorAll('#conts-list [data-scope]'), function (b) {
      var s = b.getAttribute('data-scope'), a = atlas(s), medals = (store.medals || {})[s] || 0;
      b.querySelector('small').textContent = (medals ? '🏅 ' : '') + a.done.length + ' / ' + a.list.length;
    });
    updateInsets();
    Globe.home(600);
    Sound.say('Trouve tous les drapeaux ! Choisis un continent.');
  }

  // cfg.level : partie de 6 drapeaux (1 facile, 2 moyen, 3 expert).
  // cfg.scope : tous les drapeaux d'un continent ou du monde ; la progression est enregistrée.
  function startGame(cfg) {
    setScreen('game');
    resetGlobe();
    Globe.setAutoRotate(false);
    var list, found = {};
    if (cfg.scope) {
      var a = atlas(cfg.scope);
      list = a.list;
      if (a.done.length < list.length) a.done.forEach(function (id) { found[id] = true; });
      store.atlas = store.atlas || {};
      store.atlas[cfg.scope] = Object.keys(found);
      // le reste du monde est grisé : on voit tout de suite où chercher
      var inList = {};
      list.forEach(function (id) { inList[id] = true; });
      Globe.countries.forEach(function (c) { if (!inList[c.id]) Globe.paint(c.id, DIM); });
      Object.keys(found).forEach(function (id) { Globe.paint(id, GREEN, true); });
    } else {
      var ids = shuffle(pool(cfg.level)), prev = store.last || [];
      var fresh = ids.filter(function (id) { return prev.indexOf(id) < 0; });
      if (fresh.length >= ROUND) ids = fresh;
      list = ids.slice(0, ROUND);
      store.last = list;
    }
    save();
    game = { cfg: cfg, level: cfg.level || 0, scope: cfg.scope || null, list: list, found: found, current: null, errors: 0, busy: false };

    var tray = $('tray');
    tray.innerHTML = '';
    tray.scrollLeft = 0;
    list.forEach(function (id) {
      if (found[id]) return;
      var b = document.createElement('button'), img = document.createElement('img');
      b.type = 'button';
      b.setAttribute('data-id', id);
      b.setAttribute('aria-label', bare(DATA[id].n));
      img.src = flagUrl(id);
      img.alt = '';
      img.draggable = false;
      if (list.length > 24) img.loading = 'lazy';
      b.appendChild(img);
      b.addEventListener('click', function () {
        Sound.unlock();
        if (!game || game.busy || game.found[id]) return;
        Sound.pop();
        setTarget(id);
      });
      tray.appendChild(b);
    });
    updateScore(false);
    setTarget(list.filter(function (id) { return !found[id]; })[0]);
    // le globe se place pour ce nouvel écran (au niveau facile, il tourne déjà tout seul)
    var v = cfg.scope && SCOPES[cfg.scope].view;
    if (v) Globe.frame(v[0], v[1], v[2], 1300);
    else if (cfg.level !== 1) Globe.home(700);
  }

  function ask() {
    if (!game || !game.current) return;
    var n = DATA[game.current].n;
    Sound.say((plural(n) ? 'Où sont ' : 'Où est ') + n + ' ?');
  }

  function updateCount() {
    var el = $('target-count');
    if (!game || !game.scope) { el.textContent = ''; return; }
    el.textContent = '✓ ' + Object.keys(game.found).length + ' / ' + game.list.length;
  }

  function setTarget(id) {
    var n = DATA[id].n, t = $('target');
    clearTimers();
    game.current = id;
    game.errors = 0;
    Globe.prefer = id;
    Globe.select(null);
    Globe.pulse(null);
    hideCapital();
    $('target-flag').src = flagUrl(id);
    $('target-q').textContent = plural(n) ? 'Où sont' : 'Où est';
    $('target-name').textContent = n + '\u00a0?';
    updateCount();
    t.classList.remove('pop');
    void t.offsetWidth;
    t.classList.add('pop');
    Array.prototype.forEach.call($('tray').children, function (b) {
      var on = b.getAttribute('data-id') === id;
      b.classList.toggle('current', on);
      if (on) centerInTray(b);
    });
    updateInsets();
    // Niveau facile : le globe se tourne tout seul vers la bonne région du monde.
    if (game.level === 1) Globe.showRegion(id);
    ask();
  }

  // Fait défiler la liste des drapeaux pour montrer celui qu'on cherche.
  function centerInTray(b) {
    var tray = $('tray'), x = b.offsetLeft - (tray.clientWidth - b.offsetWidth) / 2;
    x = Math.max(0, Math.min(x, tray.scrollWidth - tray.clientWidth));
    clearTimeout(trayTimer);
    if (Math.abs(tray.scrollLeft - x) < 2) return;
    if (!tray.scrollTo) { tray.scrollLeft = x; return; }
    tray.scrollTo({ left: x, behavior: 'smooth' });
    // si le défilement en douceur n'a pas eu lieu (certains navigateurs), on y va directement
    trayTimer = setTimeout(function () {
      if (b.parentNode === tray && Math.abs(tray.scrollLeft - x) > 4) tray.scrollLeft = x;
    }, 700);
  }

  function showHint(spoken) {
    if (!game || game.busy || !game.current) return;
    Globe.focus(game.current, { wide: true });
    Globe.select(game.current, YELLOW);
    Globe.pulse(game.current, 0xffffff);
    if (spoken) Sound.say("Regarde, c'est ici !");
  }

  function gameTap(r) {
    if (!game || game.busy || !r.onGlobe) return;
    var c = r.country;
    if (!c) {
      Sound.splash();
      toast(null, "Plouf ! C'est la mer 🌊");
      return;
    }
    if (c.id === game.current) { found(c); return; }
    var d = DATA[c.id];
    if (!d) return;
    game.errors++;
    Sound.bad();
    Buddy.sad(2800);
    Globe.flash(c.id, RED);
    toast(c.id, cap('ça, ' + itIs(d.n)));
    // dans le jeu des continents, on rappelle où chercher quand on s'est trompé de continent
    var away = game.scope && game.scope !== 'W' && scopeOf(c.id) !== game.scope;
    if (game.errors >= 2) {
      Sound.say('Ça, ' + itIs(d.n) + '. Regarde, je te montre !');
      later(function () { showHint(false); }, 1500);
    } else {
      Sound.say('Ça, ' + itIs(d.n) + '. ' + (away ? 'Cherche ' + SCOPES[game.scope].into + ' !' : 'Essaie encore !'));
    }
  }

  // Bonne réponse : feu d'artifice, la Terre tournoie puis ralentit, « Bravo ! Tu as gagné ! ».
  function found(c) {
    var d = DATA[c.id], g = game, spoken = false, waited = false, moved = false;
    clearTimers();
    game.busy = true;
    game.found[c.id] = true;
    store.stars = (store.stars || 0) + 1;
    if (g.scope) store.atlas[g.scope] = Object.keys(g.found);
    save();
    updateScore(true);
    updateCount();

    hideToast();
    Globe.prefer = null;
    Globe.select(null);
    Globe.pulse(null);
    Globe.setHover(null);
    Globe.paint(c.id, GREEN, true);
    Globe.flash(c.id, 0xffffff, 900);
    addPin(c.id);
    hideCapital();
    var b = $('tray').querySelector('[data-id="' + c.id + '"]');
    if (b) { b.classList.add('done'); b.classList.remove('current'); }

    Sound.good();
    FX.fireworks(3300, { boom: Sound.boom, launch: Sound.whistle });
    showBravo();
    Buddy.cheer(4400);
    // quand la Terre s'arrête sur le pays trouvé, on montre sa capitale
    Globe.spin(c.id, 3700, function () {
      if (game === g && screen === 'game' && !moved) showCapital(c.id);
    });

    // On passe au drapeau suivant quand la fête est finie ET que la voix a fini sa phrase.
    function next() {
      if (moved || !spoken || !waited || game !== g || screen !== 'game') return;
      moved = true;
      clearTimers();
      g.busy = false;
      // dans la longue liste d'un continent, le drapeau trouvé laisse sa place aux suivants
      if (g.scope && b) b.remove();
      var i = g.list.indexOf(c.id);
      for (var k = 1; k <= g.list.length; k++) {
        var id = g.list[(i + k) % g.list.length];
        if (!g.found[id]) { setTarget(id); return; }
      }
      roundWon();
    }
    Sound.say('Bravo ! Tu as gagné ! ' + cap(itIs(d.n)) + (d.cap ? ', capitale : ' + d.cap : '') + ' !',
      function () { spoken = true; next(); });
    later(function () { hideBravo(false); }, 4000);
    later(function () { waited = true; next(); }, 5600);
    later(function () { spoken = waited = true; next(); }, 10000);
  }

  function roundWon() {
    var n = game.list.length, cfg = game.cfg;
    setScreen('win');
    game = { cfg: cfg };
    Globe.prefer = null;
    hideCapital();
    if (cfg.scope) {
      // continent terminé : une médaille, et la prochaine fois on repart de zéro
      store.medals = store.medals || {};
      store.medals[cfg.scope] = (store.medals[cfg.scope] || 0) + 1;
      store.atlas[cfg.scope] = [];
      save();
    }
    $('win-text').textContent = cfg.scope ? 'Tu as trouvé les ' + n + ' pays ' + SCOPES[cfg.scope].of + ' !'
      : 'Tu as trouvé les ' + n + ' drapeaux !';
    var stars = $('win-stars'), count = cfg.scope ? 1 : Math.min(n, 8);
    stars.innerHTML = '';
    for (var i = 0; i < count; i++) {
      var s = document.createElement('span');
      s.textContent = cfg.scope ? '🏅' : '⭐';
      s.style.animationDelay = (0.25 + i * 0.14) + 's';
      stars.appendChild(s);
    }
    updateInsets();
    Globe.setAutoRotate(true);
    Globe.home(1200);
    Sound.win();
    Buddy.cheer(3600000);
    FX.fireworks(cfg.scope ? 9000 : 5200, { boom: Sound.boom, launch: Sound.whistle });
    Sound.say(cfg.scope ? 'Bravo champion ! Tu as trouvé tous les pays ' + SCOPES[cfg.scope].of + ' !'
      : 'Bravo champion ! Tu as trouvé tous les drapeaux !');
  }

  /* ---------------------------------------------------------------- voyage */

  function wrap180(a) { return ((a + 180) % 360 + 360) % 360 - 180; }

  // L'itinéraire : on part de France, puis on va chaque fois au pays le plus proche pas encore visité.
  function tripRoute() {
    var left = pool(3), route = [], cur = left.indexOf('FR') >= 0 ? 'FR' : left[0];
    while (cur) {
      route.push(cur);
      left.splice(left.indexOf(cur), 1);
      var a = Globe.byId[cur], best = null, bd = 1e9;
      for (var i = 0; i < left.length; i++) {
        var b = Globe.byId[left[i]], d = Geo.angle(a.lat, a.lng, b.lat, b.lng);
        if (d < bd) { bd = d; best = left[i]; }
      }
      cur = best;
    }
    if (DATA.AQ && Globe.byId.AQ) route.push('AQ');      // et pour finir : les manchots !
    return route;
  }

  // Là où le bonhomme pose les pieds : la capitale si on connaît sa position, sinon le milieu du pays.
  function tripPlace(id) {
    var d = DATA[id], c = Globe.byId[id];
    return d.clat != null ? { lat: d.clat, lng: d.clng } : { lat: c.lat, lng: c.lng };
  }

  function startTrip() {
    setScreen('trip');
    resetGlobe();
    Globe.setAutoRotate(false);
    var route = tripRoute();
    trip = { route: route, i: 0, id: null, phase: 'move', token: 0, paused: false, ready: false, place: null, photos: [] };
    setPaused(false);
    updateInsets();
    tripGo(Math.max(0, route.indexOf(store.trip)));    // on reprend le voyage là où on s'était arrêté
  }

  function setPaused(p) {
    var b = $('trip-pause');
    trip.paused = p;
    b.textContent = p ? '▶️' : '⏸️';
    b.setAttribute('aria-label', p ? 'Reprendre le voyage' : 'Pause');
    b.classList.toggle('on', p);
    if (!p && trip.ready && trip.phase === 'stay') tripGo(trip.i + 1);
  }

  // En route vers le pays numéro i de l'itinéraire.
  function tripGo(i) {
    var n = trip.route.length;
    i = ((i % n) + n) % n;
    var id = trip.route[i], d = DATA[id], c = Globe.byId[id], v = Globe.view(), to = tripPlace(id);
    clearTimers();
    Sound.hush();

    // Le bonhomme reste près du centre de l'écran pendant que la Terre tourne sous ses pieds :
    // on note sa position par rapport au centre, au départ puis à l'arrivée.
    var from = trip.place ? { dlat: trip.place.lat - v.lat, dlng: wrap180(trip.place.lng - v.lng) } : { dlat: 0, dlng: 0 };
    if (Math.abs(from.dlat) > 30 || Math.abs(from.dlng) > 40) from = { dlat: 0, dlng: 0 };
    var ang = Geo.angle(v.lat, v.lng, c.lat, c.lng);
    var ms = Math.round(Math.max(1700, Math.min(4800, 1300 + ang * 34)));
    trip.i = i;
    trip.id = id;
    trip.token++;
    trip.phase = 'move';
    trip.ready = false;
    trip.from = from;
    trip.to = { dlat: to.lat - Math.max(-80, Math.min(80, c.lat)), dlng: wrap180(to.lng - c.lng) };
    trip.place = to;
    trip.t0 = performance.now();
    trip.dur = ms;
    trip.flying = ang > 22;                               // loin : il prend l'avion
    trip.photos = PHOTOS[id] || [];
    store.trip = id;
    save();

    Globe.select(null);
    Globe.pulse(null);
    Globe.setHover(null);
    hideCapital();
    $('trip').classList.add('moving');
    photoToken++;                                         // annule une photo encore en chargement
    $('trip-imgs').innerHTML = '';
    $('trip-bg').style.backgroundImage = 'none';
    $('trip-flag').src = flagUrl(id);
    $('trip-flag').alt = 'Drapeau : ' + bare(d.n);
    $('trip-name').textContent = bare(d.n) + (d.fun ? ' ' + d.fun : '');
    $('trip-step').textContent = 'Étape ' + (i + 1) + ' / ' + n;
    $('trip-caption').textContent = '';
    $('trip-caption').style.display = 'none';
    $('trip-credit').textContent = '';
    $('trip-dots').innerHTML = '';
    var fact = $('trip-fact');
    fact.style.display = d.fact ? '' : 'none';
    fact.querySelector('.ico').textContent = d.fact ? d.fact.slice(0, d.fact.indexOf(' ')) : '';
    fact.querySelector('.txt').textContent = factText(d);
    trip.photos.forEach(function (p) { new Image().src = photoUrl(p); });   // prêtes à l'arrivée
    updateInsets();

    Sound.whistle();
    Globe.focus(id, { ms: ms, lock: true, lift: Math.min(1.2, ang / 60) });
    later(tripArrive, ms + 60);
  }

  // Arrivé : la voix présente le pays pendant que les photos défilent, puis on repart.
  function tripArrive() {
    if (screen !== 'trip' || !trip) return;
    var t = trip, token = t.token, id = t.id, d = DATA[id], c = Globe.byId[id], v = Globe.view();
    var spoken = false, seen = false, gone = false;
    t.phase = 'stay';
    // si on a bougé le globe pendant le trajet, on revient sur le pays
    if (Geo.angle(v.lat, v.lng, c.lat, c.lng) > 4) Globe.focus(id, { ms: 700 });
    $('trip').classList.remove('moving');
    Globe.select(id, YELLOW);
    Globe.pulse(c.size < 3 ? id : null);
    showCapital(id);
    Buddy.hop();
    Sound.pop();
    function leave() {
      if (gone || !spoken || !seen || trip !== t || t.token !== token || screen !== 'trip') return;
      if (t.paused) { t.ready = true; return; }
      gone = true;
      tripGo(t.i + 1);
    }
    // on repart quand toutes les photos ont été vues ET que la voix a fini
    t.onSeen = function () { seen = true; leave(); };
    showPhoto(0);
    if (t.photos.length < 2) later(t.onSeen, PHOTO_MS + 600);
    Sound.say(cap(d.n) + ' ! ' + (d.cap ? 'Capitale : ' + d.cap + '.' : '') + factSpoken(d), function () {
      spoken = true;
      if (trip === t && t.token === token) later(leave, 1200);
    });
    later(function () { spoken = seen = true; leave(); }, 45000);
  }

  function photoUrl(p) { return 'photos/' + p.f; }

  function showPhoto(k) {
    var t = trip, token = t.token, list = t.photos, dots = $('trip-dots');
    if (!list.length) {                                   // pas de photo : le drapeau en grand
      setPhoto(flagUrl(t.id), '', '', true);
      return;
    }
    k = k % list.length;
    var p = list[k];
    setPhoto(photoUrl(p), p.t, 'Photo : ' + p.a + ' · ' + p.l, false);
    if (dots.children.length !== list.length) {
      dots.innerHTML = '';
      list.forEach(function () { dots.appendChild(document.createElement('i')); });
    }
    Array.prototype.forEach.call(dots.children, function (dot, j) { dot.classList.toggle('on', j === k); });
    if (list.length > 1) {
      later(function () {
        if (trip !== t || t.token !== token || screen !== 'trip') return;
        // dernière photo vue : c'est le moment de repartir (sinon on recommence au début)
        if (k === list.length - 1) {
          t.onSeen();
          if (trip !== t || t.token !== token) return;
        }
        showPhoto(k + 1);
      }, PHOTO_MS);
    }
  }

  // Fondu enchaîné : chaque photo est une nouvelle image, affichée seulement une fois chargée,
  // en même temps que sa légende.
  function setPhoto(src, caption, credit, isFlag) {
    var box = $('trip-imgs'), token = ++photoToken, img = new Image();
    img.alt = '';
    img.draggable = false;
    if (isFlag) img.className = 'flag';
    img.onload = function () {
      if (token !== photoToken || screen !== 'trip') return;
      var old = Array.prototype.slice.call(box.children);
      box.appendChild(img);
      void img.offsetWidth;
      img.classList.add('on');
      old.forEach(function (o) {
        o.classList.remove('on');
        setTimeout(function () { if (o.parentNode) o.parentNode.removeChild(o); }, 800);
      });
      $('trip-bg').style.backgroundImage = isFlag ? 'none' : 'url("' + src + '")';
      $('trip-caption').textContent = caption;
      $('trip-caption').style.display = caption ? '' : 'none';
      $('trip-credit').textContent = credit;
    };
    img.src = src;                                        // photo absente : on garde la précédente
  }

  // Où se tient le bonhomme à l'écran (appelé à chaque image).
  function tripSpot(ts) {
    var t = trip, lat, lng;
    if (t.phase === 'move') {
      var e = Globe.ease(Math.max(0, Math.min(1, (ts - t.t0) / t.dur))), v = Globe.view();
      lat = v.lat + t.from.dlat + (t.to.dlat - t.from.dlat) * e;
      lng = v.lng + t.from.dlng + (t.to.dlng - t.from.dlng) * e;
    } else {
      lat = t.place.lat;
      lng = t.place.lng;
    }
    var s = Globe.project(Math.max(-89, Math.min(89, lat)), lng);
    return { x: s.x, y: s.y, front: s.front, moving: t.phase === 'move', flying: t.flying };
  }

  /* ---------------------------------------------------------------- petits éléments */

  function updateScore(bump) {
    var el = $('score');
    $('score-n').textContent = store.stars || 0;
    if (bump) {
      el.classList.remove('bump');
      void el.offsetWidth;
      el.classList.add('bump');
    }
  }

  function toast(id, text) {
    var t = $('toast'), img = $('toast-flag');
    if (id) { img.src = flagUrl(id); img.style.display = ''; } else img.style.display = 'none';
    $('toast-text').textContent = text;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 2800);
  }
  function hideToast() {
    clearTimeout(toastTimer);
    $('toast').classList.remove('show');
  }

  function buildBravo() {
    var el = $('bravo'), i = 0;
    ['Bravo !', 'Tu as gagné !'].forEach(function (text, li) {
      var line = document.createElement('div');
      line.className = 'line b' + (li + 1);
      text.split('').forEach(function (ch) {
        var s = document.createElement('span');
        s.textContent = ch === ' ' ? '\u00a0' : ch;
        s.style.setProperty('--i', i);
        s.style.setProperty('--h', (i * 41) % 360);
        i++;
        line.appendChild(s);
      });
      el.appendChild(line);
    });
  }
  function showBravo() {
    var el = $('bravo');
    bravoToken++;
    el.classList.remove('show', 'out');
    void el.offsetWidth;
    el.classList.add('show');
  }
  function hideBravo(now) {
    var el = $('bravo'), token = ++bravoToken;
    if (now || !el.classList.contains('show')) { el.classList.remove('show', 'out'); return; }
    el.classList.add('out');
    setTimeout(function () { if (token === bravoToken) el.classList.remove('show', 'out'); }, 450);
  }

  // Petit drapeau planté sur chaque pays trouvé.
  function addPin(id) {
    var c = Globe.byId[id], el = document.createElement('div'), pole = document.createElement('i'), img = document.createElement('img');
    el.className = 'pin';
    img.src = flagUrl(id);
    img.alt = '';
    el.appendChild(pole);
    el.appendChild(img);
    $('pins').appendChild(el);
    pins.push({ el: el, lat: c.lat, lng: c.lng });
    // dans le jeu des continents il y a beaucoup de pays : seuls les derniers gardent leur drapeau
    while (game && game.scope && pins.length > MAX_PINS) {
      var old = pins.shift();
      if (old.el.parentNode) old.el.parentNode.removeChild(old.el);
    }
  }
  function clearPins() {
    pins = [];
    $('pins').innerHTML = '';
  }
  function updatePins() {
    for (var i = 0; i < pins.length; i++) {
      var p = pins[i], s = Globe.project(p.lat, p.lng);
      if (s.front) {
        p.el.style.display = '';
        p.el.style.transform = 'translate(' + s.x.toFixed(1) + 'px,' + s.y.toFixed(1) + 'px)';
      } else {
        p.el.style.display = 'none';
      }
    }
    if (capital) {
      var c = Globe.project(capital.lat, capital.lng), el = $('capital');
      el.style.display = c.front ? 'block' : 'none';
      el.style.transform = 'translate(' + c.x.toFixed(1) + 'px,' + c.y.toFixed(1) + 'px)';
    }
  }

  // Étoile + nom de la capitale, à son vrai emplacement sur le globe.
  function showCapital(id) {
    var d = DATA[id];
    if (!d || !d.cap || d.clat == null) { hideCapital(); return; }
    capital = { lat: d.clat, lng: d.clng };
    $('capital-name').textContent = d.cap;
  }
  function hideCapital() {
    capital = null;
    $('capital').style.display = 'none';
  }

  function toggleFullscreen() {
    var d = document, el = d.documentElement;
    if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
    else (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
  }

  /* ---------------------------------------------------------------- réglages (pour les parents) */

  var HEAD_W = 450, HEAD_H = 600;                          // taille interne du cadre de réglage
  var OVAL = { cx: 225, cy: 300, rx: 172, ry: 262 };       // l'ovale du visage dans ce cadre
  var HEAD_OUT = 320;                                      // hauteur de l'image enregistrée
  var HEAD_NOTE = "La photo reste sur cet appareil : elle n'est envoyée nulle part.";
  var ed = null, edPointers = {};                          // photo en cours de cadrage

  function applyHead() {
    Buddy.setHead(head ? head.img : null, head ? head.skin : null);
  }

  function openSettings() {
    endEdit();
    $('settings').classList.remove('confirm');
    $('head-note').textContent = HEAD_NOTE;
    refreshSettings('');
    body.classList.add('settings');
  }

  function closeSettings() {
    endEdit();
    body.classList.remove('settings');
  }

  function refreshSettings(msg) {
    var found = 0, medals = 0, stars = store.stars || 0, k;
    for (k in (store.atlas || {})) found += (store.atlas[k] || []).length;
    for (k in (store.medals || {})) medals += store.medals[k] || 0;
    var parts = [
      '⭐ ' + stars + (stars > 1 ? ' étoiles' : ' étoile'),
      '🏅 ' + medals + (medals > 1 ? ' médailles' : ' médaille'),
      '🏆 ' + found + (found > 1 ? ' pays trouvés' : ' pays trouvé') + ' dans «\u00a0Continents\u00a0»',
      '✈️ voyage ' + (store.trip && DATA[store.trip] ? 'en cours (' + bare(DATA[store.trip].n) + ')' : 'pas commencé')
    ];
    $('set-counts').textContent = (msg ? msg + ' ' : '') + parts.join(' · ');
    $('head-preview').src = head ? head.img : Buddy.defaultHead;
    $('settings').classList.toggle('custom', !!head);
  }

  // Remet les compteurs à zéro. La photo du bonhomme et les préférences (son, vue satellite) sont gardées.
  function resetCounts() {
    ['stars', 'last', 'atlas', 'medals', 'trip'].forEach(function (k) { delete store[k]; });
    var ok = save();
    updateScore(false);
    $('settings').classList.remove('confirm');
    refreshSettings(ok ? '✓ Remis à zéro.' : '');
  }

  /* ----- la photo du bonhomme */

  function pickHead(file) {
    if (!file) return;
    var url = URL.createObjectURL(file), img = new Image();
    img.onload = function () {
      startEdit(img);
      URL.revokeObjectURL(url);
    };
    img.onerror = function () {
      URL.revokeObjectURL(url);
      $('head-file').value = '';
      $('head-note').textContent = "Cette image n'a pas pu être lue. Essaie avec une photo JPEG ou PNG.";
    };
    img.src = url;
  }

  function startEdit(img) {
    // copie de travail, pas trop grande : le cadrage reste fluide même avec une photo de téléphone
    var k = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight));
    var w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
    var work = document.createElement('canvas'), g, data = null;
    work.width = w;
    work.height = h;
    g = work.getContext('2d');
    g.drawImage(img, 0, 0, w, h);
    try { data = g.getImageData(0, 0, w, h).data; } catch (e) { /* on se passera de l'analyse */ }
    ed = { src: work, w: w, h: h, cutout: false };

    // Image déjà détourée (coins transparents) : on la garde telle quelle, sans ovale.
    if (data) {
      var clear = 0;
      [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]].forEach(function (p) {
        if (data[(p[1] * w + p[0]) * 4 + 3] < 20) clear++;
      });
      if (clear >= 3) {
        var x0 = w, y0 = h, x1 = -1, y1 = -1, x, y;
        for (y = 0; y < h; y++) {
          for (x = 0; x < w; x++) {
            if (data[(y * w + x) * 4 + 3] > 24) {
              if (x < x0) x0 = x;
              if (x > x1) x1 = x;
              if (y < y0) y0 = y;
              if (y > y1) y1 = y;
            }
          }
        }
        if (x1 >= x0 && y1 >= y0) {
          ed.cutout = true;
          ed.box = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
        }
      }
    }
    if (!ed.cutout) {
      ed.min = Math.max(2 * OVAL.rx / w, 2 * OVAL.ry / h);  // la photo couvre toujours tout l'ovale
      ed.scale = ed.min;
      ed.x = OVAL.cx - w * ed.scale / 2;
      ed.y = OVAL.cy - h * ed.scale / 2;
      $('head-zoom').value = 0;
    }
    $('head-help').textContent = ed.cutout
      ? 'Cette image est déjà détourée (fond transparent) : elle sera utilisée telle quelle.'
      : "Fais glisser la photo et règle le zoom pour que le visage remplisse l'ovale.";
    $('head-note').textContent = HEAD_NOTE;
    $('settings').classList.toggle('cutout', ed.cutout);
    $('settings').classList.remove('confirm');
    $('settings').classList.add('editing');
    document.querySelector('#settings .sheet').scrollTop = 0;
    drawEdit();
  }

  function endEdit() {
    ed = null;
    edPointers = {};
    $('settings').classList.remove('editing', 'cutout');
    $('head-file').value = '';                             // pour pouvoir rechoisir le même fichier
  }

  function drawEdit() {
    var g = $('head-canvas').getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, HEAD_W, HEAD_H);
    if (ed.cutout) {
      var b = ed.box, k = Math.min((HEAD_W - 40) / b.w, (HEAD_H - 40) / b.h);
      g.drawImage(ed.src, b.x, b.y, b.w, b.h, (HEAD_W - b.w * k) / 2, (HEAD_H - b.h * k) / 2, b.w * k, b.h * k);
      return;
    }
    g.drawImage(ed.src, ed.x, ed.y, ed.w * ed.scale, ed.h * ed.scale);
    // ce qui est en dehors de l'ovale ne sera pas gardé : on l'assombrit
    g.fillStyle = 'rgba(16, 22, 70, .7)';
    g.beginPath();
    g.rect(0, 0, HEAD_W, HEAD_H);
    g.ellipse(OVAL.cx, OVAL.cy, OVAL.rx, OVAL.ry, 0, 0, Math.PI * 2);
    g.fill('evenodd');
    g.strokeStyle = '#fff';
    g.lineWidth = 4;
    g.setLineDash([14, 10]);
    g.beginPath();
    g.ellipse(OVAL.cx, OVAL.cy, OVAL.rx, OVAL.ry, 0, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
  }

  function clampEdit() {
    ed.x = Math.min(OVAL.cx - OVAL.rx, Math.max(OVAL.cx + OVAL.rx - ed.w * ed.scale, ed.x));
    ed.y = Math.min(OVAL.cy - OVAL.ry, Math.max(OVAL.cy + OVAL.ry - ed.h * ed.scale, ed.y));
  }

  // Zoom autour du centre de l'ovale.
  function zoomEdit(scale) {
    if (!ed || ed.cutout) return;
    scale = Math.max(ed.min, Math.min(ed.min * 5, scale));
    var k = scale / ed.scale;
    ed.x = OVAL.cx - (OVAL.cx - ed.x) * k;
    ed.y = OVAL.cy - (OVAL.cy - ed.y) * k;
    ed.scale = scale;
    clampEdit();
    $('head-zoom').value = Math.round(100 * Math.log(scale / ed.min) / Math.log(5));
    drawEdit();
  }

  // Couleur moyenne des parties claires du milieu du visage : pour les bras et les jambes.
  function skinOf(cv) {
    var w = cv.width, h = cv.height, d, i, n = 0, lum = 0, r = 0, g = 0, b = 0, m = 0;
    try {
      d = cv.getContext('2d').getImageData(Math.round(w * 0.3), Math.round(h * 0.45),
        Math.max(1, Math.round(w * 0.4)), Math.max(1, Math.round(h * 0.3))).data;
    } catch (e) {
      return null;
    }
    for (i = 0; i < d.length; i += 4) {
      if (d[i + 3] > 200) { lum += d[i] + d[i + 1] + d[i + 2]; n++; }
    }
    if (!n) return null;
    lum /= n;
    for (i = 0; i < d.length; i += 4) {
      if (d[i + 3] > 200 && d[i] + d[i + 1] + d[i + 2] >= lum) { r += d[i]; g += d[i + 1]; b += d[i + 2]; m++; }
    }
    if (!m) return null;
    r /= m; g /= m; b /= m;
    // une couleur qui ne ressemble pas à de la peau (fond, vêtement, photo mal cadrée) : on garde la teinte du dessin
    if (r < b || r < g * 0.95 || g < b * 0.9) return null;
    return '#' + [r, g, b].map(function (c) { return ('0' + Math.round(c).toString(16)).slice(-2); }).join('');
  }

  function finishEdit() {
    if (!ed) return;
    var out = document.createElement('canvas'), g, w, h;
    if (ed.cutout) {
      var b = ed.box, k = HEAD_OUT / Math.max(b.w, b.h);
      w = Math.max(1, Math.round(b.w * k));
      h = Math.max(1, Math.round(b.h * k));
      out.width = w;
      out.height = h;
      g = out.getContext('2d');
      g.drawImage(ed.src, b.x, b.y, b.w, b.h, 0, 0, w, h);
    } else {
      h = HEAD_OUT;
      w = Math.round(HEAD_OUT * OVAL.rx / OVAL.ry);
      var f = h / (2 * OVAL.ry);
      out.width = w;
      out.height = h;
      g = out.getContext('2d');
      g.drawImage(ed.src, (ed.x - (OVAL.cx - OVAL.rx)) * f, (ed.y - (OVAL.cy - OVAL.ry)) * f, ed.w * ed.scale * f, ed.h * ed.scale * f);
      // on ne garde que l'ovale, avec un bord adouci
      g.globalCompositeOperation = 'destination-in';
      g.translate(w / 2, h / 2);
      g.scale(w / 2, h / 2);
      var gr = g.createRadialGradient(0, 0, 0.93, 0, 0, 1);
      gr.addColorStop(0, 'rgba(0,0,0,1)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(-1, -1, 2, 2);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'source-over';
    }
    var url = out.toDataURL('image/webp', 0.9);
    if (url.indexOf('data:image/webp') !== 0) url = out.toDataURL('image/png');
    head = { img: url, skin: skinOf(out) };
    var ok = saveHead();
    applyHead();
    endEdit();
    refreshSettings('');
    $('head-note').textContent = ok ? HEAD_NOTE
      : "La photo est utilisée, mais ce navigateur n'a pas pu l'enregistrer : il faudra la choisir à nouveau la prochaine fois.";
  }

  function resetHead() {
    head = null;
    saveHead();
    applyHead();
    endEdit();
    $('head-note').textContent = HEAD_NOTE;
    refreshSettings('');
  }

  function bindSettings() {
    var cv = $('head-canvas'), panel = $('settings');
    press('btn-settings', openSettings);
    press('set-close', closeSettings);
    press('head-pick', function () { $('head-file').click(); });
    press('head-reset', resetHead);
    press('head-ok', finishEdit);
    press('head-cancel', function () { endEdit(); refreshSettings(''); });
    press('reset-ask', function () {
      panel.classList.add('confirm');
      $('reset-confirm').scrollIntoView({ block: 'nearest' });  // sur un petit écran, la question doit se voir
    });
    press('reset-no', function () { panel.classList.remove('confirm'); });
    press('reset-yes', resetCounts);
    $('head-file').addEventListener('change', function () { pickHead(this.files && this.files[0]); });
    $('head-zoom').addEventListener('input', function () { if (ed && !ed.cutout) zoomEdit(ed.min * Math.pow(5, this.value / 100)); });
    panel.addEventListener('click', function (e) { if (e.target === panel) closeSettings(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && body.classList.contains('settings')) closeSettings();
    });

    // cadrage : glisser pour déplacer, pincer ou molette pour zoomer
    cv.addEventListener('pointerdown', function (e) {
      if (!ed || ed.cutout) return;
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* sans importance */ }
      edPointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    });
    cv.addEventListener('pointermove', function (e) {
      var p = edPointers[e.pointerId], ids = Object.keys(edPointers);
      if (!p || !ed || ed.cutout) return;
      function gap() {
        var a = edPointers[ids[0]], b = edPointers[ids[1]];
        return Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y));
      }
      if (ids.length >= 2) {
        var before = gap();
        p.x = e.clientX;
        p.y = e.clientY;
        if (before > 0) zoomEdit(ed.scale * gap() / before);
        return;
      }
      var f = HEAD_W / cv.getBoundingClientRect().width;
      ed.x += (e.clientX - p.x) * f;
      ed.y += (e.clientY - p.y) * f;
      p.x = e.clientX;
      p.y = e.clientY;
      clampEdit();
      drawEdit();
    });
    function release(e) { delete edPointers[e.pointerId]; }
    cv.addEventListener('pointerup', release);
    cv.addEventListener('pointercancel', release);
    cv.addEventListener('wheel', function (e) {
      if (!ed || ed.cutout) return;
      e.preventDefault();
      zoomEdit(ed.scale * Math.exp(-(e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY) * 0.0015));
    }, { passive: false });
  }

  /* ---------------------------------------------------------------- branchements */

  function press(id, fn) {
    $(id).addEventListener('click', function () {
      Sound.unlock();
      Sound.pop();
      fn();
    });
  }

  function bind() {
    press('go-explore', startExplore);
    press('go-trip', startTrip);
    press('go-play', goLevels);
    press('go-all', goConts);
    press('btn-home', function () { if (screen !== 'home') goHome(); });
    press('btn-zin', function () { Globe.zoom(0.6); });
    press('btn-zout', function () { Globe.zoom(1.65); });
    press('btn-hint', function () { showHint(true); });
    press('target-speak', ask);
    press('card-close', deselect);
    press('card-speak', function () { if (selected) speakCard(selected); });
    press('win-again', function () { startGame(game && game.cfg ? game.cfg : { level: 1 }); });
    press('win-home', goHome);
    press('trip-prev', function () { if (trip) tripGo(trip.i - 1); });
    press('trip-next', function () { if (trip) tripGo(trip.i + 1); });
    press('trip-pause', function () { if (trip) setPaused(!trip.paused); });
    press('btn-style', function () { store.sat = !store.sat; save(); applyStyle(); });
    press('btn-sound', function () {
      store.muted = !store.muted;
      save();
      Sound.setMuted(store.muted);
      $('btn-sound').textContent = store.muted ? '🔇' : '🔊';
      if (!store.muted) Sound.pop();
    });
    $('target-flag').addEventListener('click', ask);
    Array.prototype.forEach.call(document.querySelectorAll('#levels [data-level]'), function (b) {
      var level = +b.getAttribute('data-level');
      $('n-l' + level).textContent = pool(level).length + ' pays';
      b.addEventListener('click', function () {
        Sound.unlock();
        Sound.pop();
        startGame({ level: level });
      });
    });
    Object.keys(SCOPES).forEach(function (s) {
      var sc = SCOPES[s], b = document.createElement('button');
      b.type = 'button';
      b.className = 'big ' + sc.cls;
      b.setAttribute('data-scope', s);
      ['ico', 'txt'].forEach(function (cls, k) {
        var el = document.createElement('span');
        el.className = cls;
        el.textContent = k ? sc.n : sc.ico;
        b.appendChild(el);
      });
      b.appendChild(document.createElement('small'));
      b.addEventListener('click', function () {
        Sound.unlock();
        Sound.pop();
        startGame({ scope: s });
      });
      $('conts-list').appendChild(b);
    });
    // à la souris, la molette fait défiler la longue liste de drapeaux
    $('tray').addEventListener('wheel', function (e) {
      if (this.scrollWidth <= this.clientWidth) return;
      e.preventDefault();
      this.scrollLeft += (e.deltaY || e.deltaX) * (e.deltaMode === 1 ? 32 : 1);
    }, { passive: false });
    var el = document.documentElement;
    if (el.requestFullscreen || el.webkitRequestFullscreen) press('btn-full', toggleFullscreen);
    else $('btn-full').style.display = 'none';

    Globe.onFrame = function (ts, dt) {
      updatePins();
      Buddy.update(Globe.disc(), dt, ts, freeBox, screen === 'trip' && trip ? tripSpot(ts) : null);
    };
    Globe.onTap = function (r) {
      Sound.unlock();
      if (screen === 'explore') {
        if (r.country) selectCountry(r.country);
        else if (selected) deselect();
        else if (r.onGlobe) Sound.splash();
      } else if (screen === 'game') {
        gameTap(r);
      } else if (screen === 'trip' && trip && r.country) {
        // on peut envoyer le bonhomme où on veut : il reprend son voyage à partir de là
        var k = trip.route.indexOf(r.country.id);
        if (k >= 0 && k !== trip.i) tripGo(k);
      }
    };
    global.addEventListener('resize', function () { updateInsets(true); });
    document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
    bindSettings();
  }

  function fail() {
    $('loading').classList.add('error');
    $('loading-text').textContent = 'Oups ! Ce navigateur ne sait pas afficher la Terre en 3D. Essaie avec Chrome, Edge, Firefox ou Safari.';
  }

  function start() {
    if (!global.THREE || !global.WORLD_DATA || !DATA) { fail(); return; }
    buildBravo();
    applyHead();
    Sound.setMuted(!!store.muted);
    $('btn-sound').textContent = store.muted ? '🔇' : '🔊';
    updateScore(false);
    Globe.init($('globe'), {
      onProgress: function (p) { $('bar').style.width = Math.round(p * 100) + '%'; },
      onError: fail,
      onReady: function () {
        bind();
        goHome();
      }
    });
  }

  start();
})(window);
