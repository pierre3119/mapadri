/* MapAdri – © 2026 Pierre DULOY – https://github.com/pierre3119/mapadri
   Sons synthétisés (aucun fichier audio) et voix française du navigateur. */
(function (global) {
  'use strict';

  var AC = global.AudioContext || global.webkitAudioContext;
  var synth = global.speechSynthesis;
  var ctx = null, master = null, muted = false, voice = null, sayTimer = 0, current = null;

  function audio() {
    if (muted || !AC) return null;
    if (!ctx) {
      try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.55;
        master.connect(ctx.destination);
      } catch (e) {
        ctx = null;
        return null;
      }
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, at, dur, o) {
    var a = audio();
    if (!a) return;
    o = o || {};
    var osc = a.createOscillator(), g = a.createGain(), t = a.currentTime + at;
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.vol == null ? 0.3 : o.vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  function noise(at, dur, o) {
    var a = audio();
    if (!a) return;
    o = o || {};
    var n = Math.max(1, Math.floor(a.sampleRate * dur)), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, o.decay || 2);
    var src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    src.buffer = buf;
    f.type = o.filter || 'lowpass';
    f.frequency.value = o.freq || 900;
    g.gain.value = o.vol == null ? 0.3 : o.vol;
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start(a.currentTime + at);
  }

  function notes(list, step, o) {
    list.forEach(function (f, i) { if (f) tone(f, i * step, o.dur, o); });
  }

  function pickVoice() {
    if (!synth) return;
    var vs = synth.getVoices().filter(function (v) { return /^fr/i.test(v.lang); });
    if (!vs.length) return;
    function score(v) {
      var s = 0;
      if (/fr[-_]FR/i.test(v.lang)) s += 4;
      if (/natural|neural|premium|enhanced/i.test(v.name)) s += 3;
      if (/google/i.test(v.name)) s += 2;
      if (/denise|hortense|julie|am[ée]lie|audrey|marie|[ée]lo[iï]se|l[ée]a/i.test(v.name)) s += 1;
      return s;
    }
    vs.sort(function (a, b) { return score(b) - score(a); });
    voice = vs[0];
  }
  if (synth) {
    pickVoice();
    if (synth.addEventListener) synth.addEventListener('voiceschanged', pickVoice);
  }

  var S = {
    // À appeler sur un geste de l'utilisateur : les navigateurs exigent cela pour démarrer le son.
    unlock: function () { audio(); },

    isMuted: function () { return muted; },
    setMuted: function (m) {
      muted = !!m;
      if (muted) {
        clearTimeout(sayTimer);
        if (synth) synth.cancel();
        if (ctx && ctx.state === 'running') ctx.suspend();
      }
    },

    say: function (text, done) {
      var finished = false;
      function end() {
        if (finished) return;
        finished = true;
        if (done) done();
      }
      if (muted || !synth || !global.SpeechSynthesisUtterance) {
        if (done) setTimeout(end, 0);
        return;
      }
      clearTimeout(sayTimer);
      synth.cancel();
      // Une phrase à la fois : certaines voix de Chrome se taisent au bout de 15 secondes
      // quand on leur donne un long texte d'un seul bloc.
      var parts = text.match(/[^.!?…]+[.!?…]*\s*/g) || [text];
      parts = parts.map(function (p) { return p.trim(); }).filter(function (p) { return /[0-9A-Za-zÀ-ÿ]/.test(p); });
      // petit délai : Chrome avale la phrase si on parle juste après cancel()
      sayTimer = setTimeout(function () {
        current = parts.map(function (p, i) {
          var u = new SpeechSynthesisUtterance(p);
          u.lang = 'fr-FR';
          if (voice) u.voice = voice;
          u.rate = 0.92;
          u.pitch = 1.12;
          u.onerror = end;
          if (i === parts.length - 1) u.onend = end;
          synth.speak(u);
          return u;           // on garde une référence : sinon Chrome peut oublier d'appeler onend
        });
        if (!current.length) end();
      }, 90);
    },

    hush: function () {
      clearTimeout(sayTimer);
      if (synth) synth.cancel();
    },

    pop: function () { tone(520, 0, 0.09, { to: 900, vol: 0.18 }); },
    good: function () { notes([523, 659, 784, 1047, 1319], 0.085, { dur: 0.24, type: 'triangle', vol: 0.3 }); },
    bad: function () { tone(330, 0, 0.16, { vol: 0.2 }); tone(247, 0.15, 0.26, { vol: 0.2 }); },
    splash: function () { tone(760, 0, 0.22, { to: 170, vol: 0.2 }); noise(0.03, 0.28, { freq: 2200, vol: 0.1 }); },
    boom: function () {
      noise(0, 0.75, { freq: 520, vol: 0.55, decay: 3 });
      noise(0.08, 0.6, { filter: 'highpass', freq: 3500, vol: 0.07, decay: 1.2 });
    },
    whistle: function () { tone(420, 0, 0.5, { to: 1500, vol: 0.045 }); },
    win: function () {
      notes([523, 523, 523, 659, 784, 0, 659, 784, 1047], 0.13, { dur: 0.3, type: 'triangle', vol: 0.3 });
      notes([262, 0, 0, 330, 392, 0, 0, 0, 523], 0.13, { dur: 0.5, type: 'sine', vol: 0.2 });
    }
  };

  global.Sound = S;
})(window);
