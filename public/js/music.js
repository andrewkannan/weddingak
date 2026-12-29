/*
 * Procedural music-box rendition of Pachelbel's Canon in D (public domain),
 * synthesised live with the Web Audio API — no audio files to download.
 * Exposes window.AKMusic = { play, pause, toggle, isPlaying, onChange }.
 */
(() => {
  'use strict';

  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) {
    window.AKMusic = { play() {}, pause() {}, toggle() { return false; }, isPlaying: () => false, supported: false };
    return;
  }

  const PREF_KEY = 'ak_music_pref';
  const BPM = 68;
  const BEAT = 60 / BPM;
  const EIGHTH = BEAT / 2;
  const CHORD_LEN = BEAT * 2;
  const freq = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

  // Canon progression: D – A – Bm – F#m – G – D – G – A
  const PROGRESSION = [
    { bass: 38, arp: [62, 66, 69, 74] },
    { bass: 45, arp: [61, 64, 69, 73] },
    { bass: 47, arp: [62, 66, 71, 74] },
    { bass: 42, arp: [61, 66, 69, 73] },
    { bass: 43, arp: [59, 62, 67, 71] },
    { bass: 38, arp: [62, 66, 69, 74] },
    { bass: 43, arp: [59, 62, 67, 71] },
    { bass: 45, arp: [61, 64, 69, 73] },
  ];

  // Each melody: 8 slots (one per chord); each slot is a list of [midi, beats] totalling 2 beats.
  const MELODIES = [
    null,
    [[[78, 2]], [[76, 2]], [[74, 2]], [[73, 2]], [[71, 2]], [[69, 2]], [[71, 2]], [[73, 2]]],
    [[[74, 2]], [[73, 2]], [[71, 2]], [[69, 2]], [[67, 2]], [[66, 2]], [[67, 2]], [[64, 2]]],
    [
      [[78, 1], [74, 1]],
      [[76, 1], [73, 1]],
      [[74, 1], [71, 1]],
      [[73, 1], [69, 1]],
      [[71, 1], [67, 1]],
      [[69, 1], [66, 1]],
      [[67, 1], [71, 1]],
      [[73, 1], [76, 1]],
    ],
    [
      [[74, 0.5], [78, 0.5], [81, 1]],
      [[79, 0.5], [78, 0.5], [76, 1]],
      [[74, 0.5], [78, 0.5], [79, 1]],
      [[78, 0.5], [76, 0.5], [73, 1]],
      [[74, 0.5], [71, 0.5], [74, 1]],
      [[69, 0.5], [74, 0.5], [78, 1]],
      [[79, 0.5], [78, 0.5], [76, 0.5], [74, 0.5]],
      [[73, 1], [76, 1]],
    ],
  ];

  let ctx = null;
  let master = null;
  let bus = null;
  let playing = false;
  let timer = null;
  let nextTime = 0;
  let chordIndex = 0;
  let cycle = 0;
  let resumeOnVisible = false;

  function buildImpulse(seconds, decay) {
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * seconds);
    const buffer = ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
      }
    }
    return buffer;
  }

  function init() {
    ctx = new AudioCtx();
    master = ctx.createGain();
    master.gain.value = 0;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.ratio.value = 3;
    master.connect(compressor);
    compressor.connect(ctx.destination);

    bus = ctx.createGain();
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 5200;
    bus.connect(tone);

    const dry = ctx.createGain();
    dry.gain.value = 0.72;
    const reverb = ctx.createConvolver();
    reverb.buffer = buildImpulse(3.4, 2.4);
    const wet = ctx.createGain();
    wet.gain.value = 0.42;

    tone.connect(dry);
    tone.connect(reverb);
    reverb.connect(wet);
    dry.connect(master);
    wet.connect(master);
  }

  // Music-box tine: pure fundamental + short metallic overtone.
  function pluck(midi, t, velocity, length) {
    const f = freq(midi);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(velocity, t + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, t + length);

    const fundamental = ctx.createOscillator();
    fundamental.type = 'sine';
    fundamental.frequency.value = f;

    const overtone = ctx.createOscillator();
    overtone.type = 'sine';
    overtone.frequency.value = f * 3.01;
    const overtoneEnv = ctx.createGain();
    overtoneEnv.gain.setValueAtTime(0.32, t);
    overtoneEnv.gain.exponentialRampToValueAtTime(0.001, t + length * 0.25);

    fundamental.connect(env);
    overtone.connect(overtoneEnv);
    overtoneEnv.connect(env);
    env.connect(bus);

    fundamental.start(t);
    overtone.start(t);
    fundamental.stop(t + length + 0.05);
    overtone.stop(t + length + 0.05);
  }

  function bass(midi, t, length) {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq(midi);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 520;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(0.11, t + 0.04);
    env.gain.exponentialRampToValueAtTime(0.0001, t + length * 1.4);
    osc.connect(lp);
    lp.connect(env);
    env.connect(bus);
    osc.start(t);
    osc.stop(t + length * 1.4 + 0.05);
  }

  function playChord(index, t) {
    const chord = PROGRESSION[index];
    bass(chord.bass, t, CHORD_LEN);

    const pattern = cycle % 2 === 0 ? [0, 1, 2, 3] : [0, 2, 1, 3];
    pattern.forEach((p, k) => {
      pluck(chord.arp[p], t + k * EIGHTH, k === 0 ? 0.085 : 0.06, 1.7);
    });

    const melody = MELODIES[cycle % MELODIES.length];
    if (melody) {
      let mt = t;
      for (const [note, beats] of melody[index]) {
        pluck(note, mt, 0.17, 2.6);
        mt += beats * BEAT;
      }
    }
  }

  function scheduler() {
    while (nextTime < ctx.currentTime + 0.7) {
      playChord(chordIndex, nextTime);
      nextTime += CHORD_LEN;
      chordIndex += 1;
      if (chordIndex >= PROGRESSION.length) {
        chordIndex = 0;
        cycle += 1;
      }
    }
  }

  function emit() {
    if (typeof api.onChange === 'function') api.onChange(playing);
  }

  function play() {
    try {
      if (!ctx) init();
      if (ctx.state === 'suspended') ctx.resume();
      if (playing) return true;
      playing = true;
      nextTime = ctx.currentTime + 0.12;
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(master.gain.value, now);
      master.gain.linearRampToValueAtTime(0.6, now + 2.5);
      scheduler();
      timer = setInterval(scheduler, 150);
      emit();
      return true;
    } catch {
      playing = false;
      emit();
      return false;
    }
  }

  function pause() {
    if (!ctx || !playing) return;
    playing = false;
    clearInterval(timer);
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(0, now + 0.6);
    setTimeout(() => {
      if (!playing && ctx.state === 'running') ctx.suspend();
    }, 800);
    emit();
  }

  function toggle() {
    if (playing) {
      pause();
      savePref('off');
    } else {
      play();
      savePref('on');
    }
    return playing;
  }

  function savePref(v) {
    try {
      localStorage.setItem(PREF_KEY, v);
    } catch {
      /* storage unavailable */
    }
  }

  function userMutedBefore() {
    try {
      return localStorage.getItem(PREF_KEY) === 'off';
    } catch {
      return false;
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && playing) {
      resumeOnVisible = true;
      pause();
    } else if (!document.hidden && resumeOnVisible) {
      resumeOnVisible = false;
      play();
    }
  });

  const api = {
    supported: true,
    play,
    pause,
    toggle,
    isPlaying: () => playing,
    userMutedBefore,
    onChange: null,
  };
  window.AKMusic = api;
})();
