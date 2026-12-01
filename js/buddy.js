/* MapAdri – © 2026 Pierre DULOY – https://github.com/pierre3119/mapadri
   Le petit bonhomme qui court et saute autour de la planète. Il fait la fête quand on gagne et
   baisse la tête quand on se trompe. En mode Voyage, il se tient sur le pays qu'il visite et
   court (ou prend l'avion) pour aller au suivant. Sa tête est un dessin par défaut ; on peut la
   remplacer par une photo dans les réglages (elle reste sur l'appareil). */
(function (global) {
  'use strict';

  var DEFAULT_HEAD = 'img/bonhomme_tete.svg', DEFAULT_SKIN = '#f6cba8';
  var XLINK = 'http://www.w3.org/1999/xlink';
  var head = DEFAULT_HEAD, skin = DEFAULT_SKIN;
  var SPEED = 15;            // degrés par seconde le long du bord de la Terre
  var SPOT = 48;             // pour réagir, il se place à moins de 48° du sommet de la planète
  var el = null, jump = null;
  var angle = 40;            // position sur le cercle : 0 = en haut, sens des aiguilles d'une montre
  var mode = 'run', until = 0, goal = null, nextHop = 0, size = 100;

  function limb(cls, x, y, len, extra) {
    return '<g transform="translate(' + x + ' ' + y + ')"><g class="' + cls + '">' +
      '<path class="b-skin" d="M0 0v' + len + '"/>' + extra + '</g></g>';
  }

  function build() {
    el = document.createElement('div');
    el.id = 'buddy';
    el.className = 'run';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<div class="b-jump"><svg viewBox="0 -22 120 212" xmlns="http://www.w3.org/2000/svg" ' +
      'xmlns:xlink="http://www.w3.org/1999/xlink">' +
      '<g transform="translate(60 186)"><g class="b-lean"><g transform="translate(-60 -186)">' +
      limb('b-leg b-l', 51, 142, 34, '<ellipse class="b-shoe" cx="-1" cy="38" rx="9" ry="6"/>') +
      limb('b-leg b-r', 69, 142, 34, '<ellipse class="b-shoe" cx="1" cy="38" rx="9" ry="6"/>') +
      '<rect class="b-shorts" x="41" y="122" width="38" height="26" rx="9"/>' +
      '<rect class="b-shirt" x="40" y="88" width="40" height="44" rx="13"/>' +
      '<path class="b-star" d="M60 101l3.1 6.4 7 .9-5.1 4.9 1.3 6.9-6.3-3.4-6.3 3.4 1.3-6.9-5.1-4.9 7-.9z"/>' +
      '<rect class="b-neck" x="54" y="80" width="12" height="13" rx="4"/>' +
      // Grosse tête façon dessin animé : on reconnaît mieux le visage. La photo est calée en bas
      // de son cadre (le menton sur le cou), quelle que soit sa forme.
      '<g transform="translate(60 90)"><g class="b-head">' +
      '<image x="-50" y="-110" width="100" height="110" preserveAspectRatio="xMidYMax meet"/>' +
      // une larme, visible seulement quand il est triste
      '<g transform="translate(23 -44)"><path class="b-tear" d="M0-7C4.5 0 5 6 0 6C-5 6-4.5 0 0-7z"/></g>' +
      '</g></g>' +
      // les bras passent devant la tête : on les voit quand il les lève
      limb('b-arm b-l', 42, 98, 29, '<path class="b-sleeve" d="M0 0v9"/><circle class="b-hand" cx="0" cy="31" r="5.5"/>') +
      limb('b-arm b-r', 78, 98, 29, '<path class="b-sleeve" d="M0 0v9"/><circle class="b-hand" cx="0" cy="31" r="5.5"/>') +
      '</g></g></g></svg><span class="b-plane">✈️</span></div>';
    jump = el.firstChild;
    jump.addEventListener('animationend', function (e) {
      if (e.target === jump) jump.classList.remove('hop');
    });
    document.body.appendChild(el);
    applyHead();
  }

  // Un peu plus foncé que la peau : pour le cou, dans l'ombre du menton.
  function darker(hex) {
    var n = parseInt(hex.slice(1), 16);
    return 'rgb(' + [n >> 16, (n >> 8) & 255, n & 255].map(function (c) { return Math.round(c * 0.86); }).join(',') + ')';
  }

  function applyHead() {
    if (!el) return;
    var img = el.querySelector('image');
    img.setAttribute('href', head);
    img.setAttributeNS(XLINK, 'xlink:href', head);         // anciens Safari
    el.style.setProperty('--skin', skin);
    el.style.setProperty('--skin-dark', darker(skin));
  }

  function setMode(m, ms) {
    if (!el) return;
    mode = m;
    until = ms ? performance.now() + ms : 0;
    jump.classList.remove('hop');
    // pour fêter ou bouder, il remonte vers le haut de la planète : on voit mieux son visage
    var a = ((angle + 180) % 360 + 360) % 360 - 180;
    goal = m === 'run' || Math.abs(a) <= SPOT ? null : (a > 0 ? SPOT : -SPOT);
    // côté gauche de la planète, il se penche dans l'autre sens (toujours vers l'extérieur)
    el.className = m + (m === 'run' ? '' : ' front') + (m === 'sad' && a < 0 ? ' mirror' : '');
  }

  var B = {
    // disc : cercle de la Terre à l'écran {x, y, r} ; box : zone libre de l'écran {l, t, r, b}.
    // spot : en voyage, l'endroit où il se tient {x, y, front, moving, flying} (sinon null).
    // À appeler à chaque image.
    update: function (disc, dt, ts, box, spot) {
      if (!el) build();
      var W = global.innerWidth, H = global.innerHeight;
      var s = Math.max(72, Math.min(150, Math.min(W, H) * 0.165));
      if (s !== size) { size = s; el.style.setProperty('--bs', s + 'px'); }
      box = box || { l: 0, t: 0, r: W, b: H };

      if (spot) {
        // Mode voyage : il est debout sur le pays qu'il visite, ou en route vers le suivant.
        var cls = 'trip ' + (spot.moving ? (spot.flying ? 'fly' : 'run') : 'wave');
        if (el.className !== cls) {
          el.className = cls;
          jump.classList.remove('hop');
        }
        el.style.display = spot.front ? '' : 'none';
        el.style.transform = 'translate(' + spot.x.toFixed(1) + 'px,' + spot.y.toFixed(1) + 'px) scale(.82)';
        return;
      }
      if (el.className.indexOf('trip') >= 0) {
        el.style.display = '';
        setMode('run');
      }

      if (mode !== 'run' && until && ts > until) setMode('run');
      if (mode === 'run') {
        angle = (angle + SPEED * dt) % 360;
        if (ts > nextHop) {
          if (nextHop) jump.classList.add('hop');
          nextHop = ts + 1800 + Math.random() * 2600;
        }
      } else if (goal !== null) {
        var a = ((angle + 180) % 360 + 360) % 360 - 180, d = goal - a, stepMax = 320 * dt;
        if (Math.abs(d) <= stepMax) { angle = goal; goal = null; }
        else angle = a + (d > 0 ? stepMax : -stepMax);
      }

      // Sur le bord de la Terre. Là où ce bord est caché (zoom, titre, drapeaux…), il se rapproche
      // du centre juste assez pour rester visible : il a besoin de place dans la direction de sa tête.
      var rad = angle * Math.PI / 180, dx = Math.sin(rad), dy = -Math.cos(rad), r = disc.r, t;
      var mx = s * (0.25 + Math.abs(dx)), my = s * (0.25 + Math.abs(dy));
      if (dx > 1e-6) { t = (box.r - mx - disc.x) / dx; if (t < r) r = t; }
      if (dx < -1e-6) { t = (box.l + mx - disc.x) / dx; if (t < r) r = t; }
      if (dy > 1e-6) { t = (box.b - my - disc.y) / dy; if (t < r) r = t; }
      if (dy < -1e-6) { t = (box.t + my - disc.y) / dy; if (t < r) r = t; }
      if (r < 0) r = 0;
      el.style.transform = 'translate(' + (disc.x + dx * r).toFixed(1) + 'px,' + (disc.y + dy * r).toFixed(1) +
        'px) rotate(' + angle.toFixed(1) + 'deg)';
    },
    cheer: function (ms) { setMode('cheer', ms || 4000); },   // il saute en agitant bras et jambes
    sad: function (ms) { setMode('sad', ms || 2600); },       // il se penche, tout triste
    run: function () { setMode('run'); },
    hop: function () {                                         // un petit saut de joie
      if (!jump) return;
      jump.classList.remove('hop');
      void jump.offsetWidth;
      jump.classList.add('hop');
    },
    defaultHead: DEFAULT_HEAD,
    // url : image de la tête (adresse ou « data: ») ; couleur : teinte de la peau des bras et des
    // jambes, au format #rrggbb. Sans argument, on revient au dessin d'origine.
    setHead: function (url, colour) {
      head = url || DEFAULT_HEAD;
      skin = url && /^#[0-9a-f]{6}$/i.test(colour || '') ? colour : DEFAULT_SKIN;
      applyHead();
    }
  };

  global.Buddy = B;
})(window);
