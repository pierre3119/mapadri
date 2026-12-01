/* MapAdri – © 2026 Pierre DULOY – https://github.com/pierre3119/mapadri
   Géométrie : décodage des pays, maillage sur la sphère et recherche du pays touché. */
(function (global) {
  'use strict';

  var D2R = Math.PI / 180;
  var MAX_CHORD2 = Math.pow(2 * Math.sin(1.5 * D2R), 2); // arêtes de 3° maximum
  var POLE = -89.99;

  // Même convention que la texture de THREE.SphereGeometry : longitude 0 sur +X, est vers -Z.
  function xyz(lng, lat, out, o) {
    var la = lat * D2R, lo = lng * D2R, c = Math.cos(la);
    out[o] = c * Math.cos(lo);
    out[o + 1] = Math.sin(la);
    out[o + 2] = -c * Math.sin(lo);
    return out;
  }

  /* ---------------------------------------------------------------- décodage */

  function decode(data) {
    var s = data.scale;
    return data.countries.map(function (c) {
      var polys = c.p.map(function (rings) {
        var rs = rings.map(function (flat) {
          var a = new Float64Array(flat.length), x = 0, y = 0;
          for (var i = 0; i < flat.length; i += 2) {
            x += flat[i];
            y += flat[i + 1];
            a[i] = x / s;
            a[i + 1] = y / s;
          }
          return a;
        });
        var o = rs[0], p = { rings: rs, minX: 1e9, minY: 1e9, maxX: -1e9, maxY: -1e9 };
        for (var i = 0; i < o.length; i += 2) {
          if (o[i] < p.minX) p.minX = o[i];
          if (o[i] > p.maxX) p.maxX = o[i];
          if (o[i + 1] < p.minY) p.minY = o[i + 1];
          if (o[i + 1] > p.maxY) p.maxY = o[i + 1];
        }
        return p;
      });

      // Le premier polygone est le plus grand : il sert de référence pour la taille du pays.
      var main = polys[0];
      var k = Math.max(0.05, Math.cos((main.minY + main.maxY) / 2 * D2R));
      var size = Math.max((main.maxX - main.minX) * k, main.maxY - main.minY);
      var cx = (main.minX + main.maxX) / 2, cy = (main.minY + main.maxY) / 2, reach = 1.5 * size + 3;
      var f = { minX: main.minX, minY: main.minY, maxX: main.maxX, maxY: main.maxY };
      var b = { minX: 1e9, minY: 1e9, maxX: -1e9, maxY: -1e9 };
      polys.forEach(function (p) {
        b.minX = Math.min(b.minX, p.minX); b.maxX = Math.max(b.maxX, p.maxX);
        b.minY = Math.min(b.minY, p.minY); b.maxY = Math.max(b.maxY, p.maxY);
        var px = (p.minX + p.maxX) / 2, py = (p.minY + p.maxY) / 2;
        if (Math.abs(px - cx) * k <= reach && Math.abs(py - cy) <= reach) {
          f.minX = Math.min(f.minX, p.minX); f.maxX = Math.max(f.maxX, p.maxX);
          f.minY = Math.min(f.minY, p.minY); f.maxY = Math.max(f.maxY, p.maxY);
        }
      });
      return {
        id: c.id, colorIndex: c.c, lat: c.lat, lng: c.lng, merged: !!c.m, polys: polys,
        size: size,                                                   // étendue du plus grand morceau (degrés)
        fit: Math.max((f.maxX - f.minX) * k, f.maxY - f.minY),        // étendue utile pour cadrer le pays
        minX: b.minX, minY: b.minY, maxX: b.maxX, maxY: b.maxY,
        start: 0, count: 0
      };
    });
  }

  /* ---------------------------------------------------------------- recherche */

  function inRing(x, y, r) {
    var inside = false, n = r.length / 2;
    for (var i = 0, j = n - 1; i < n; j = i++) {
      var xi = r[2 * i], yi = r[2 * i + 1], xj = r[2 * j], yj = r[2 * j + 1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }

  function inPoly(x, y, p) {
    if (x < p.minX || x > p.maxX || y < p.minY || y > p.maxY) return false;
    if (!inRing(x, y, p.rings[0])) return false;
    for (var k = 1; k < p.rings.length; k++) if (inRing(x, y, p.rings[k])) return false;
    return true;
  }

  function contains(c, lng, lat) {
    if (lng < c.minX || lng > c.maxX || lat < c.minY || lat > c.maxY) return false;
    for (var i = 0; i < c.polys.length; i++) if (inPoly(lng, lat, c.polys[i])) return true;
    return false;
  }

  // Pays contenant le point (le plus petit si plusieurs se chevauchent).
  function locate(countries, lng, lat) {
    var best = null;
    for (var i = 0; i < countries.length; i++) {
      var c = countries[i];
      if (contains(c, lng, lat) && (!best || c.size < best.size)) best = c;
    }
    return best;
  }

  // Distance approximative (degrés) entre un point et un pays ; 0 si le point est dedans.
  function distTo(c, lng, lat, limit) {
    var k = Math.max(0.05, Math.cos(lat * D2R)), best = Infinity, lx = limit / k;
    if (lng < c.minX - lx || lng > c.maxX + lx || lat < c.minY - limit || lat > c.maxY + limit) return Infinity;
    for (var i = 0; i < c.polys.length; i++) {
      var p = c.polys[i];
      if (lng < p.minX - lx || lng > p.maxX + lx || lat < p.minY - limit || lat > p.maxY + limit) continue;
      if (inPoly(lng, lat, p)) return 0;
      for (var q = 0; q < p.rings.length; q++) {
        var r = p.rings[q], n = r.length / 2;
        for (var a = 0, j = n - 1; a < n; j = a++) {
          var ax = (r[2 * j] - lng) * k, ay = r[2 * j + 1] - lat;
          var dx = (r[2 * a] - lng) * k - ax, dy = r[2 * a + 1] - lat - ay;
          var l2 = dx * dx + dy * dy, t = l2 ? -(ax * dx + ay * dy) / l2 : 0;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          var qx = ax + t * dx, qy = ay + t * dy, d = qx * qx + qy * qy;
          if (d < best) best = d;
        }
      }
    }
    return Math.sqrt(best);
  }

  function nearest(countries, lng, lat, limit) {
    var best = null, bd = limit;
    for (var i = 0; i < countries.length; i++) {
      var d = distTo(countries[i], lng, lat, limit);
      if (d <= bd) { bd = d; best = countries[i]; }
    }
    return best;
  }

  /* ---------------------------------------------------------------- maillage */

  // Un sommet vit dans un plan 2D (lng/lat, ou projection polaire pour l'Antarctique) où les
  // milieux d'arêtes sont calculés, puis est projeté sur la sphère.
  function set3(v, polar) {
    var la, lo;
    if (polar) {
      la = (Math.sqrt(v.x * v.x + v.y * v.y) - 90) * D2R;
      lo = Math.atan2(v.y, v.x);
    } else {
      la = v.y * D2R;
      lo = v.x * D2R;
    }
    var c = Math.cos(la);
    v.px = c * Math.cos(lo);
    v.py = Math.sin(la);
    v.pz = -c * Math.sin(lo);
    return v;
  }

  function far(a, b) {
    var dx = a.px - b.px, dy = a.py - b.py, dz = a.pz - b.pz;
    return dx * dx + dy * dy + dz * dz > MAX_CHORD2;
  }

  function mid(a, b, polar) {
    return set3({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, polar);
  }

  function emit(a, b, c, out) {
    // Oriente la face vers l'extérieur de la sphère.
    var ux = b.px - a.px, uy = b.py - a.py, uz = b.pz - a.pz;
    var vx = c.px - a.px, vy = c.py - a.py, vz = c.pz - a.pz;
    var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * (a.px + b.px + c.px) + ny * (a.py + b.py + c.py) + nz * (a.pz + b.pz + c.pz) < 0) {
      var t = b; b = c; c = t;
    }
    out.push(a.px, a.py, a.pz, b.px, b.py, b.pz, c.px, c.py, c.pz);
  }

  // Découpe un triangle jusqu'à ce que ses arêtes suivent la courbure. Le critère ne dépend
  // que de l'arête : deux triangles voisins la coupent au même endroit (pas de fissure).
  function subdivide(a, b, c, polar, out) {
    var stack = [a, b, c], t;
    while (stack.length) {
      c = stack.pop(); b = stack.pop(); a = stack.pop();
      var fab = far(a, b), fbc = far(b, c), fca = far(c, a), n = fab + fbc + fca;
      if (n === 0) {
        emit(a, b, c, out);
      } else if (n === 3) {
        var mab = mid(a, b, polar), mbc = mid(b, c, polar), mca = mid(c, a, polar);
        stack.push(a, mab, mca, mab, b, mbc, mca, mbc, c, mab, mbc, mca);
      } else if (n === 2) {
        if (!fab) { t = a; a = b; b = c; c = t; }
        else if (!fbc) { t = c; c = b; b = a; a = t; }
        var m1 = mid(a, b, polar), m2 = mid(b, c, polar);
        stack.push(m1, b, m2, a, m1, m2, a, m2, c);
      } else {
        if (fbc) { t = a; a = b; b = c; c = t; }
        else if (fca) { t = c; c = b; b = a; a = t; }
        var m = mid(a, b, polar);
        stack.push(a, m, c, m, b, c);
      }
    }
  }

  function ringToVerts(r, polar) {
    var THREE = global.THREE, out = [], last = null;
    for (var i = 0; i < r.length; i += 2) {
      var lng = r[i], lat = r[i + 1], v;
      if (polar) {
        if (lat <= POLE) continue;                     // points artificiels au pôle
        var rad = 90 + lat, th = lng * D2R;
        v = new THREE.Vector2(rad * Math.cos(th), rad * Math.sin(th));
        if (last && Math.abs(v.x - last.x) < 1e-7 && Math.abs(v.y - last.y) < 1e-7) continue;
      } else {
        v = new THREE.Vector2(lng, lat);
      }
      out.push(set3(v, polar));
      last = v;
    }
    if (polar && out.length > 1) {
      var f = out[0], l = out[out.length - 1];
      if (Math.abs(f.x - l.x) < 1e-7 && Math.abs(f.y - l.y) < 1e-7) out.pop();
    }
    return out;
  }

  function polyTriangles(p, out) {
    var THREE = global.THREE, outer = p.rings[0], polar = false;
    for (var i = 1; i < outer.length; i += 2) if (outer[i] <= POLE) { polar = true; break; }
    var contour = ringToVerts(outer, polar);
    if (contour.length < 3) return;
    var holes = [];
    for (var h = 1; h < p.rings.length; h++) {
      var hv = ringToVerts(p.rings[h], polar);
      if (hv.length >= 3) holes.push(hv);
    }
    var faces = THREE.ShapeUtils.triangulateShape(contour, holes);
    var all = contour;
    for (h = 0; h < holes.length; h++) all = all.concat(holes[h]);
    for (var f = 0; f < faces.length; f++) {
      subdivide(all[faces[f][0]], all[faces[f][1]], all[faces[f][2]], polar, out);
    }
  }

  // Triangule tous les pays par petites tranches pour ne pas figer l'écran de chargement.
  // Chaque pays reçoit start/count : sa plage de sommets dans le tableau de positions.
  function buildMesh(countries, onProgress, onDone) {
    var out = [], ci = 0;
    function step() {
      var t0 = Date.now();
      while (ci < countries.length && Date.now() - t0 < 14) {
        var c = countries[ci++];
        c.start = out.length / 3;
        for (var i = 0; i < c.polys.length; i++) polyTriangles(c.polys[i], out);
        c.count = out.length / 3 - c.start;
      }
      if (onProgress) onProgress(ci / countries.length);
      if (ci < countries.length) setTimeout(step, 0);
      else onDone(new Float32Array(out));
    }
    step();
  }

  /* ---------------------------------------------------------------- frontières */

  function eachSegment(c, fn) {
    for (var i = 0; i < c.polys.length; i++) {
      var rings = c.polys[i].rings;
      for (var q = 0; q < rings.length; q++) {
        var r = rings[q], n = r.length / 2;
        for (var a = 0, j = n - 1; a < n; j = a++) {
          var x1 = r[2 * j], y1 = r[2 * j + 1], x2 = r[2 * a], y2 = r[2 * a + 1];
          // coutures artificielles : antiméridien et pôle Sud
          if ((Math.abs(x1) >= 179.99 && Math.abs(x2) >= 179.99) || y1 <= POLE || y2 <= POLE) continue;
          fn(x1, y1, x2, y2);
        }
      }
    }
  }

  function segKey(x1, y1, x2, y2) {
    return (x1 < x2 || (x1 === x2 && y1 < y2)) ? x1 + ',' + y1 + ',' + x2 + ',' + y2 : x2 + ',' + y2 + ',' + x1 + ',' + y1;
  }

  function buildBorders(countries) {
    var out = [], tmp = [0, 0, 0];
    countries.forEach(function (c) {
      var seen = null;
      if (c.merged) {
        // pays assemblé à partir de plusieurs morceaux : on masque les frontières internes
        seen = {};
        eachSegment(c, function (x1, y1, x2, y2) {
          var key = segKey(x1, y1, x2, y2);
          seen[key] = (seen[key] || 0) + 1;
        });
      }
      eachSegment(c, function (x1, y1, x2, y2) {
        if (seen && seen[segKey(x1, y1, x2, y2)] > 1) return;
        var n = Math.max(1, Math.ceil(Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1)) / 1.5));
        for (var i = 0; i < n; i++) {
          var t0 = i / n, t1 = (i + 1) / n;
          xyz(x1 + (x2 - x1) * t0, y1 + (y2 - y1) * t0, tmp, 0);
          out.push(tmp[0], tmp[1], tmp[2]);
          xyz(x1 + (x2 - x1) * t1, y1 + (y2 - y1) * t1, tmp, 0);
          out.push(tmp[0], tmp[1], tmp[2]);
        }
      });
    });
    return new Float32Array(out);
  }

  // Angle (en degrés) entre deux points du globe.
  function angle(lat1, lng1, lat2, lng2) {
    var a = xyz(lng1, lat1, [0, 0, 0], 0), b = xyz(lng2, lat2, [0, 0, 0], 0);
    return Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) / D2R;
  }

  global.Geo = {
    xyz: xyz, angle: angle, decode: decode, contains: contains, locate: locate, distTo: distTo, nearest: nearest,
    buildMesh: buildMesh, buildBorders: buildBorders
  };
})(window);
