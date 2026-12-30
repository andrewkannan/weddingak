/*
 * Background music: "A Thousand Years" (piano & cello), streamed from /assets/music.m4a.
 * Exposes window.AKMusic = { play, pause, toggle, isPlaying, userMutedBefore, onChange, supported }.
 *
 * Notes:
 * - play() must be called from a user gesture (the wax-seal tap) – browsers block autoplay with sound.
 * - Volume fades work on desktop/Android. iOS ignores element volume, so there it starts/stops
 *   directly (the track itself has a gentle fade-in baked in).
 */
(() => {
  'use strict';

  const SRC = '/assets/music.m4a';
  const PREF_KEY = 'ak_music_pref';
  const TARGET_VOLUME = 0.8;
  const FADE_IN_MS = 2000;
  const FADE_OUT_MS = 600;

  const audio = document.createElement('audio');
  const supported =
    typeof audio.canPlayType === 'function' && audio.canPlayType('audio/mp4; codecs="mp4a.40.2"') !== '';

  if (!supported) {
    window.AKMusic = {
      supported: false,
      play() { return false; },
      pause() {},
      toggle: () => false,
      isPlaying: () => false,
      userMutedBefore: () => false,
      onChange: null,
    };
    return;
  }

  audio.src = SRC;
  audio.loop = true;
  audio.preload = 'none';
  audio.setAttribute('playsinline', '');

  let wanted = false; // what the guest asked for; drives the button state
  let fadeTimer = 0;
  let resumeOnVisible = false;

  function emit() {
    if (typeof api.onChange === 'function') api.onChange(wanted);
  }

  function fadeTo(target, ms, done) {
    clearInterval(fadeTimer);
    const from = audio.volume;
    const t0 = performance.now();
    fadeTimer = setInterval(() => {
      const p = Math.min(1, (performance.now() - t0) / ms);
      audio.volume = from + (target - from) * p;
      if (p >= 1) {
        clearInterval(fadeTimer);
        if (done) done();
      }
    }, 40);
  }

  function play() {
    wanted = true;
    clearInterval(fadeTimer);
    audio.volume = 0;
    emit();
    let attempt;
    try {
      attempt = audio.play();
    } catch {
      wanted = false;
      emit();
      return false;
    }
    if (attempt && typeof attempt.then === 'function') {
      attempt
        .then(() => {
          if (wanted) fadeTo(TARGET_VOLUME, FADE_IN_MS);
          else audio.pause();
        })
        .catch((err) => {
          // AbortError = paused again before playback started; anything else = blocked/failed.
          if (err && err.name === 'AbortError') return;
          wanted = false;
          emit();
        });
    } else {
      fadeTo(TARGET_VOLUME, FADE_IN_MS);
    }
    return true;
  }

  function pause() {
    if (!wanted) return;
    wanted = false;
    emit();
    fadeTo(0, FADE_OUT_MS, () => {
      if (!wanted) audio.pause();
    });
  }

  function toggle() {
    if (wanted) {
      pause();
      savePref('off');
    } else {
      play();
      savePref('on');
    }
    return wanted;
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

  // Keep the button in sync when playback is changed outside the page
  // (lock-screen / Control Center controls, phone calls, headphones unplugged).
  audio.addEventListener('pause', () => {
    if (wanted) {
      wanted = false;
      emit();
    }
  });
  audio.addEventListener('play', () => {
    if (!wanted) {
      wanted = true;
      clearInterval(fadeTimer);
      audio.volume = TARGET_VOLUME;
      emit();
    }
  });
  audio.addEventListener('error', () => {
    clearInterval(fadeTimer);
    if (wanted) {
      wanted = false;
      emit();
    }
  });

  // Pause while the tab is in the background; resume when the guest comes back.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && wanted) {
      resumeOnVisible = true;
      pause();
    } else if (!document.hidden && resumeOnVisible) {
      resumeOnVisible = false;
      play();
    }
  });

  // Warm the cache once the page has loaded so the music starts promptly on the seal tap
  // (ignored by iOS, which only loads media on play).
  window.addEventListener(
    'load',
    () => {
      if (!userMutedBefore()) audio.preload = 'auto';
    },
    { once: true }
  );

  if ('mediaSession' in navigator && typeof window.MediaMetadata === 'function') {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: 'A Thousand Years',
      artist: 'Andrew & Kenisha · 27.02.2027',
      artwork: [{ src: '/assets/og-card.jpg', sizes: '1200x630', type: 'image/jpeg' }],
    });
  }

  const api = {
    supported: true,
    play,
    pause,
    toggle,
    isPlaying: () => wanted,
    userMutedBefore,
    onChange: null,
  };
  window.AKMusic = api;
})();
