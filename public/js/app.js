(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

  const root = document.documentElement;
  const body = document.body;
  const main = $('#main');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  const WEDDING_START = new Date('2027-02-27T18:00:00+08:00').getTime();
  const WEDDING_END = new Date('2027-02-27T22:30:00+08:00').getTime();
  const METRO_PARKING_URL = 'https://maps.app.goo.gl/QeuWdRm3vwcYEk6aA?g_st=ac';

  /* ------------------------------------------------------------------
     1. Personalised greeting (?to=Guest%20Name)
     ------------------------------------------------------------------ */
  const params = new URLSearchParams(window.location.search);
  const guestName = (params.get('to') || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (guestName) {
    const introDear = $('#intro-dear');
    const inviteDear = $('#invite-dear');
    introDear.textContent = `Dear ${guestName},`;
    introDear.hidden = false;
    inviteDear.textContent = `Dear ${guestName},`;
    inviteDear.hidden = false;
    const nameField = $('#fullName');
    if (nameField && !nameField.value) nameField.value = guestName;
  }

  /* ------------------------------------------------------------------
     2. Music
     ------------------------------------------------------------------ */
  const musicBtn = $('#music-btn');
  const Music = window.AKMusic || { play() {}, toggle: () => false, isPlaying: () => false, supported: false };

  function syncMusicButton(isOn) {
    musicBtn.setAttribute('aria-pressed', String(isOn));
    musicBtn.setAttribute('aria-label', isOn ? 'Pause background music' : 'Play background music');
  }
  if (Music.supported === false) {
    musicBtn.hidden = true;
  } else {
    Music.onChange = syncMusicButton;
    musicBtn.addEventListener('click', () => syncMusicButton(Music.toggle()));
  }

  /* ------------------------------------------------------------------
     3. Ambient petals & gold dust (+ celebration burst)
     ------------------------------------------------------------------ */
  const petals = (() => {
    const canvas = $('#petals');
    if (!canvas || reduceMotion) return { start() {}, burst() {} };
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const small = window.innerWidth < 700;
    const flakes = [];
    const confetti = [];
    let w = 0;
    let h = 0;
    let running = false;
    let rafId = 0;

    const PETAL_COLORS = ['#f3d9d3', '#f6e4dc', '#fbefe8', '#efe3cf'];
    const CONFETTI_COLORS = ['#cdb283', '#b08d57', '#5f7355', '#f3d9d3', '#e6d8b8', '#ffffff'];

    function resize() {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function makeFlake(randomY) {
      const isPetal = Math.random() < 0.55;
      return {
        petal: isPetal,
        x: Math.random() * w,
        y: randomY ? Math.random() * h : -20,
        s: isPetal ? 5 + Math.random() * 6 : 1 + Math.random() * 1.8,
        vy: isPetal ? 0.35 + Math.random() * 0.55 : 0.15 + Math.random() * 0.3,
        vx: (Math.random() - 0.5) * 0.3,
        sway: Math.random() * Math.PI * 2,
        swaySpeed: 0.008 + Math.random() * 0.012,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.02,
        flip: Math.random() * Math.PI * 2,
        alpha: isPetal ? 0.55 + Math.random() * 0.35 : 0.4 + Math.random() * 0.5,
        color: PETAL_COLORS[Math.floor(Math.random() * PETAL_COLORS.length)],
      };
    }

    function petalPath(s) {
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.bezierCurveTo(s * 0.95, -s * 0.9, s * 0.8, s * 0.6, 0, s);
      ctx.bezierCurveTo(-s * 0.8, s * 0.6, -s * 0.95, -s * 0.9, 0, -s);
    }

    function drawPetal(f) {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.rot);
      ctx.scale(Math.cos(f.flip) * 0.8 + 0.2, 1);
      ctx.globalAlpha = f.alpha;
      ctx.fillStyle = f.color;
      petalPath(f.s);
      ctx.fill();
      ctx.globalAlpha = f.alpha * 0.5;
      ctx.strokeStyle = '#e3bfb5';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(0, -f.s * 0.7);
      ctx.lineTo(0, f.s * 0.7);
      ctx.stroke();
      ctx.restore();
    }

    function drawDust(f, t) {
      const twinkle = 0.55 + Math.sin(t * 0.003 + f.sway) * 0.45;
      ctx.globalAlpha = f.alpha * twinkle;
      ctx.fillStyle = '#d9bf8c';
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.s, 0, Math.PI * 2);
      ctx.fill();
    }

    function frame(t) {
      ctx.clearRect(0, 0, w, h);
      for (const f of flakes) {
        f.sway += f.swaySpeed;
        f.x += f.vx + Math.sin(f.sway) * 0.45;
        f.y += f.vy;
        f.rot += f.vr;
        f.flip += 0.02;
        if (f.y > h + 20) Object.assign(f, makeFlake(false));
        if (f.x < -20) f.x = w + 20;
        if (f.x > w + 20) f.x = -20;
        if (f.petal) drawPetal(f);
        else drawDust(f, t);
      }
      for (let i = confetti.length - 1; i >= 0; i--) {
        const c = confetti[i];
        c.vy += 0.12;
        c.vx *= 0.985;
        c.x += c.vx;
        c.y += c.vy;
        c.rot += c.vr;
        c.life -= 1;
        if (c.life <= 0 || c.y > h + 30) {
          confetti.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rot);
        ctx.scale(Math.cos(c.rot * 2), 1);
        ctx.globalAlpha = Math.min(1, c.life / 40);
        ctx.fillStyle = c.color;
        if (c.shape === 'petal') {
          petalPath(c.s);
          ctx.fill();
        } else {
          ctx.fillRect(-c.s / 2, -c.s / 4, c.s, c.s / 2);
        }
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(frame);
    }

    function start() {
      if (running) return;
      running = true;
      resize();
      const count = small ? 22 : 38;
      for (let i = 0; i < count; i++) flakes.push(makeFlake(true));
      rafId = requestAnimationFrame(frame);
      window.addEventListener('resize', resize);
      document.addEventListener('visibilitychange', () => {
        cancelAnimationFrame(rafId);
        if (!document.hidden) rafId = requestAnimationFrame(frame);
      });
    }

    function burst(x, y) {
      if (!running) start();
      for (let i = 0; i < 90; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 3 + Math.random() * 7;
        confetti.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 4,
          rot: Math.random() * Math.PI,
          vr: (Math.random() - 0.5) * 0.3,
          s: 5 + Math.random() * 6,
          life: 120 + Math.random() * 60,
          shape: Math.random() < 0.5 ? 'petal' : 'strip',
          color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
        });
      }
    }

    return { start, burst };
  })();

  /* ------------------------------------------------------------------
     4. Scroll engine: progress, topbar, parallax, word reveal,
        timeline & journey progress
     ------------------------------------------------------------------ */
  const progressBar = $('#progress-bar');
  const topbar = $('#topbar');
  const hero = $('#home');
  const parallaxEls = reduceMotion ? [] : $$('[data-parallax]');
  const timeline = $('#timeline');
  const tlItems = $$('.tl-item');
  const journey = $('#journey-track');
  const road = journey ? $('.road', journey) : null;
  const jSteps = $$('.j-step');

  const wordBlocks = $$('[data-words]').map((el) => {
    const text = el.textContent.trim();
    const words = text.split(/\s+/);
    el.textContent = '';
    const label = document.createElement('span');
    label.className = 'sr-only';
    label.textContent = text;
    el.appendChild(label);
    const spans = words.map((word, i) => {
      const span = document.createElement('span');
      span.className = 'w';
      span.setAttribute('aria-hidden', 'true');
      span.textContent = i < words.length - 1 ? `${word} ` : word;
      el.appendChild(span);
      return span;
    });
    return { el, spans };
  });

  let ticking = false;
  function onScroll() {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(updateScroll);
    }
  }

  function updateScroll() {
    ticking = false;
    const y = window.scrollY;
    const vh = window.innerHeight;
    const max = document.documentElement.scrollHeight - vh;

    progressBar.style.transform = `scaleX(${max > 0 ? clamp(y / max, 0, 1) : 0})`;
    topbar.classList.toggle('is-shown', y > hero.offsetHeight * 0.7);
    body.classList.toggle('is-scrolled', y > 80);

    for (const el of parallaxEls) {
      const r = el.parentElement.getBoundingClientRect();
      if (r.bottom < -200 || r.top > vh + 200) continue;
      const speed = parseFloat(el.dataset.parallax) || 0.15;
      const offset = (r.top + r.height / 2 - vh / 2) * -speed;
      el.style.setProperty('--py', `${offset.toFixed(1)}px`);
    }

    for (const block of wordBlocks) {
      const r = block.el.getBoundingClientRect();
      if (r.top > vh || r.bottom < 0) continue;
      const p = reduceMotion ? 1 : clamp((vh * 0.9 - r.top) / (vh * 0.45 + r.height * 0.6), 0, 1);
      const lit = p * block.spans.length;
      block.spans.forEach((span, i) => {
        span.style.opacity = (0.14 + clamp(lit - i, 0, 1) * 0.86).toFixed(3);
      });
    }

    const trigger = vh * 0.62;
    if (timeline) {
      const r = timeline.getBoundingClientRect();
      timeline.style.setProperty('--tl', clamp((trigger - r.top) / r.height, 0, 1).toFixed(4));
      for (const item of tlItems) {
        item.classList.toggle('is-lit', item.getBoundingClientRect().top + 14 < trigger);
      }
    }

    if (journey && road) {
      const r = journey.getBoundingClientRect();
      const p = clamp((trigger - r.top) / (r.height * 0.92), 0, 1);
      journey.style.setProperty('--jp', p.toFixed(4));
      journey.style.setProperty('--jy', `${(p * road.offsetHeight).toFixed(1)}px`);
      for (const step of jSteps) {
        step.classList.toggle('is-lit', step.getBoundingClientRect().top + 10 < trigger);
      }
    }
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);

  /* ------------------------------------------------------------------
     5. Envelope intro & site reveal
     ------------------------------------------------------------------ */
  const intro = $('#intro');
  const envelope = $('#envelope');
  const sealBtn = $('#seal-btn');
  const skipBtn = $('#intro-skip');
  let siteRevealed = false;

  function revealSite() {
    if (siteRevealed) return;
    siteRevealed = true;
    body.classList.remove('is-locked');
    main.inert = false;
    body.classList.add('is-open');
    requestAnimationFrame(() => requestAnimationFrame(() => body.classList.add('is-revealed')));
    try {
      sessionStorage.setItem('ak_opened', '1');
    } catch {
      /* storage unavailable */
    }
    petals.start();
    onScroll();
  }

  function openInvitation({ withMusic }) {
    if (envelope.classList.contains('is-open')) return;
    if (withMusic && !(Music.userMutedBefore && Music.userMutedBefore())) Music.play();

    if (reduceMotion) {
      intro.classList.add('is-gone');
      revealSite();
      hero.focus({ preventScroll: true });
      return;
    }
    envelope.classList.add('is-open');
    setTimeout(() => envelope.classList.add('is-letter'), 650);
    setTimeout(() => {
      intro.classList.add('is-exit');
      revealSite();
    }, 2050);
    setTimeout(() => {
      intro.classList.add('is-gone');
      hero.focus({ preventScroll: true });
    }, 3300);
  }

  /* ------------------------------------------------------------------
     6. Reveal on scroll + active section nav
     ------------------------------------------------------------------ */
  const revealTargets = $$('[data-reveal]');
  if ('IntersectionObserver' in window && !reduceMotion) {
    const revealObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            revealObserver.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.06, rootMargin: '0px 0px -4% 0px' }
    );
    revealTargets.forEach((el) => revealObserver.observe(el));
  } else {
    revealTargets.forEach((el) => el.classList.add('is-visible'));
  }

  if ('IntersectionObserver' in window) {
    const navLinks = $$('[data-nav]');
    const sectionObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const id = entry.target.id;
          navLinks.forEach((a) => a.classList.toggle('is-active', a.dataset.nav === id));
        }
      },
      { rootMargin: '-45% 0px -50% 0px' }
    );
    ['date', 'venue', 'schedule', 'journey', 'rsvp', 'wishes', 'help'].forEach((id) => {
      const section = document.getElementById(id);
      if (section) sectionObserver.observe(section);
    });
  }

  /* ------------------------------------------------------------------
     7. Countdown + twinkling lights
     ------------------------------------------------------------------ */
  const cdEls = {
    days: $('[data-cd="days"]'),
    hours: $('[data-cd="hours"]'),
    mins: $('[data-cd="mins"]'),
    secs: $('[data-cd="secs"]'),
  };
  const countdown = $('#countdown');
  const cdDone = $('#cd-done');

  function setUnit(el, value) {
    if (el.textContent === value) return;
    el.textContent = value;
    if (!reduceMotion) {
      el.classList.remove('tick');
      void el.offsetWidth;
      el.classList.add('tick');
    }
  }

  function tickCountdown() {
    const now = Date.now();
    if (now >= WEDDING_START) {
      countdown.hidden = true;
      cdDone.hidden = false;
      cdDone.textContent = now < WEDDING_END ? 'Today is the day!' : 'Thank you for celebrating with us';
      return false;
    }
    const diff = WEDDING_START - now;
    setUnit(cdEls.days, String(Math.floor(diff / 86400000)));
    setUnit(cdEls.hours, String(Math.floor((diff / 3600000) % 24)).padStart(2, '0'));
    setUnit(cdEls.mins, String(Math.floor((diff / 60000) % 60)).padStart(2, '0'));
    setUnit(cdEls.secs, String(Math.floor((diff / 1000) % 60)).padStart(2, '0'));
    return true;
  }
  if (tickCountdown()) {
    const cdTimer = setInterval(() => {
      if (!tickCountdown()) clearInterval(cdTimer);
    }, 1000);
  }

  const twinkles = $('#twinkles');
  if (twinkles && !reduceMotion) {
    const frag = document.createDocumentFragment();
    for (let i = 0; i < 30; i++) {
      const s = document.createElement('span');
      s.style.left = `${Math.random() * 100}%`;
      s.style.top = `${Math.random() * 60}%`;
      s.style.setProperty('--t', `${2 + Math.random() * 3}s`);
      s.style.setProperty('--td', `${-Math.random() * 4}s`);
      s.style.scale = String(0.5 + Math.random() * 0.9);
      frag.appendChild(s);
    }
    twinkles.appendChild(frag);
  }

  /* ------------------------------------------------------------------
     8. 3D tilt (desktop pointers only)
     ------------------------------------------------------------------ */
  if (finePointer && !reduceMotion) {
    $$('[data-tilt]').forEach((el) => {
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width - 0.5;
        const py = (e.clientY - r.top) / r.height - 0.5;
        el.classList.add('is-tilting');
        el.style.setProperty('--ry', `${(px * 8).toFixed(2)}deg`);
        el.style.setProperty('--rx', `${(-py * 8).toFixed(2)}deg`);
      });
      el.addEventListener('pointerleave', () => {
        el.classList.remove('is-tilting');
        el.style.setProperty('--ry', '0deg');
        el.style.setProperty('--rx', '0deg');
      });
    });
  }

  /* ------------------------------------------------------------------
     9. Copy parking link, share, printed-cards dialog
     ------------------------------------------------------------------ */
  async function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    return false;
  }

  $('#copy-parking-btn').addEventListener('click', async () => {
    const note = $('#copy-parking-note');
    try {
      note.textContent = (await copyText(METRO_PARKING_URL))
        ? 'Metro Parking link copied — paste it into WhatsApp or your maps app.'
        : METRO_PARKING_URL;
    } catch {
      note.textContent = METRO_PARKING_URL;
    }
  });

  $('#share-btn').addEventListener('click', async () => {
    const note = $('#share-note');
    const url = `${window.location.origin}/`;
    const data = {
      title: "Andrew & Kenisha's Wedding",
      text: 'You are invited to the wedding of Andrew & Kenisha — Saturday, 27 February 2027 at De Romance, Johor Bahru.',
      url,
    };
    try {
      if (navigator.share) {
        await navigator.share(data);
      } else if (await copyText(url)) {
        note.textContent = 'Invitation link copied to clipboard.';
      } else {
        note.textContent = url;
      }
    } catch {
      /* share sheet dismissed */
    }
  });

  const cardsDialog = $('#cards-dialog');
  $('#view-cards-btn').addEventListener('click', () => {
    if (typeof cardsDialog.showModal === 'function') cardsDialog.showModal();
  });
  $('#close-cards-btn').addEventListener('click', () => cardsDialog.close());
  if (typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
    let pressedOutside = false;
    const outside = (e) => {
      const r = cardsDialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    cardsDialog.addEventListener('pointerdown', (e) => {
      pressedOutside = outside(e);
    });
    cardsDialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && outside(e)) cardsDialog.close();
    });
  }

  /* ------------------------------------------------------------------
     10. RSVP (name, phone, pax, wishes) + lookup / edit
     ------------------------------------------------------------------ */
  const tabs = $('.tabs');
  const tabNew = $('#tab-new');
  const tabLookup = $('#tab-lookup');
  const panelNew = $('#panel-new');
  const panelLookup = $('#panel-lookup');

  function switchTab(mode) {
    const isNew = mode === 'new';
    tabNew.classList.toggle('is-active', isNew);
    tabLookup.classList.toggle('is-active', !isNew);
    tabNew.setAttribute('aria-selected', String(isNew));
    tabLookup.setAttribute('aria-selected', String(!isNew));
    tabs.classList.toggle('is-lookup', !isNew);
    panelNew.hidden = !isNew;
    panelLookup.hidden = isNew;
  }
  tabNew.addEventListener('click', () => switchTab('new'));
  tabLookup.addEventListener('click', () => switchTab('lookup'));

  const form = $('#rsvp-form');
  const alertBox = $('#rsvp-alert');
  const submitBtn = $('#rsvp-submit');
  const submitLabel = $('.btn-label', submitBtn);
  const success = $('#rsvp-success');
  const editBanner = $('#edit-banner');
  const nameInput = $('#fullName');
  const phoneInput = $('#phone');
  const paxInput = $('#guestsCount');
  const wishesInput = $('#wishesText');
  const wishesCount = $('#wishes-count');

  let editingCode = null;
  let editingVerifyPhone = null;
  let lastRsvp = null;

  const FIELD_IDS = { fullName: 'fullName', phone: 'phone', guestsCount: 'guestsCount', wishes: 'wishesText' };

  function setError(field, message) {
    const id = FIELD_IDS[field] || field;
    const err = document.getElementById(`${id}-error`);
    const input = document.getElementById(id);
    if (err) err.textContent = message || '';
    if (input) {
      if (message) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    }
  }

  ['fullName', 'phone', 'guestsCount'].forEach((id) => {
    document.getElementById(id).addEventListener('input', () => setError(id, ''));
  });

  function setPax(value, animate = true) {
    const v = clamp(Number.parseInt(value, 10) || 1, 1, 10);
    paxInput.value = String(v);
    setError('guestsCount', '');
    if (animate && !reduceMotion) {
      paxInput.classList.remove('pop');
      void paxInput.offsetWidth;
      paxInput.classList.add('pop');
    }
  }
  $('#pax-minus').addEventListener('click', () => setPax((Number.parseInt(paxInput.value, 10) || 1) - 1));
  $('#pax-plus').addEventListener('click', () => setPax((Number.parseInt(paxInput.value, 10) || 1) + 1));
  paxInput.addEventListener('blur', () => setPax(paxInput.value, false));

  wishesInput.addEventListener('input', () => {
    wishesCount.textContent = `${wishesInput.value.length} / 500`;
  });

  function defaultSubmitLabel() {
    return editingCode ? 'Save My Changes' : 'Send My RSVP';
  }

  function setLoading(isLoading, label) {
    submitBtn.disabled = isLoading;
    submitBtn.classList.toggle('is-loading', isLoading);
    submitLabel.textContent = label;
  }

  function fillForm(rsvp) {
    nameInput.value = rsvp.fullName || '';
    phoneInput.value = rsvp.phone || '';
    wishesInput.value = rsvp.wishes || '';
    wishesCount.textContent = `${wishesInput.value.length} / 500`;
    setPax(rsvp.guestsCount || 1, false);
  }

  function enterEditMode(rsvp) {
    editingCode = rsvp.confirmationCode;
    editingVerifyPhone = rsvp.phone;
    $('#edit-code').textContent = rsvp.confirmationCode;
    editBanner.hidden = false;
    fillForm(rsvp);
    success.hidden = true;
    form.hidden = false;
    alertBox.hidden = true;
    submitLabel.textContent = defaultSubmitLabel();
    switchTab('new');
    nameInput.focus();
  }

  function exitEditMode() {
    editingCode = null;
    editingVerifyPhone = null;
    editBanner.hidden = true;
    form.reset();
    if (guestName) nameInput.value = guestName;
    setPax(1, false);
    wishesCount.textContent = '0 / 500';
    submitLabel.textContent = defaultSubmitLabel();
  }
  $('#cancel-edit-btn').addEventListener('click', exitEditMode);

  function showAlert(message, actionLabel, action) {
    alertBox.textContent = message;
    if (actionLabel) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'link-btn';
      btn.textContent = actionLabel;
      btn.addEventListener('click', action);
      alertBox.append(' ', btn);
    }
    alertBox.hidden = false;
  }

  function showSuccess(rsvp) {
    lastRsvp = rsvp;
    $('#success-name').textContent = rsvp.fullName.split(' ')[0];
    $('#pass-name').textContent = rsvp.fullName;
    $('#pass-pax').textContent = `${rsvp.guestsCount} ${rsvp.guestsCount > 1 ? 'Guests' : 'Guest'}`;
    $('#pass-code').textContent = rsvp.confirmationCode;
    $('#save-pass-note').textContent = '';

    const pass = $('#guest-pass');
    pass.style.animation = 'none';
    void pass.offsetWidth;
    pass.style.animation = '';

    form.hidden = true;
    editBanner.hidden = true;
    success.hidden = false;
    success.focus({ preventScroll: true });
    success.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });

    setTimeout(() => {
      const r = pass.getBoundingClientRect();
      petals.burst(r.left + r.width / 2, Math.max(80, r.top + 40));
    }, 650);
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    alertBox.hidden = true;
    alertBox.textContent = '';

    const fullName = nameInput.value.trim();
    const phone = phoneInput.value.trim();
    const guestsCount = Number.parseInt(paxInput.value, 10);
    const wishes = wishesInput.value.trim();

    let firstInvalid = null;
    if (fullName.length < 2) {
      setError('fullName', 'Please enter your full name.');
      firstInvalid = firstInvalid || nameInput;
    }
    if (phone.replace(/\D/g, '').length < 8) {
      setError('phone', 'Please enter a valid phone or WhatsApp number.');
      firstInvalid = firstInvalid || phoneInput;
    }
    if (!Number.isInteger(guestsCount) || guestsCount < 1 || guestsCount > 10) {
      setError('guestsCount', 'Please choose between 1 and 10 guests.');
      firstInvalid = firstInvalid || paxInput;
    }
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    setLoading(true, editingCode ? 'Saving…' : 'Sending…');
    try {
      const res = await fetch(editingCode ? `/api/rsvp/${encodeURIComponent(editingCode)}` : '/api/rsvp', {
        method: editingCode ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          phone,
          guestsCount,
          wishes,
          verifyPhone: editingVerifyPhone || phone,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (data.fields) {
          Object.entries(data.fields).forEach(([k, msg]) => setError(k, msg));
        }
        if (res.status === 409 && data.existingCode) {
          showAlert(`You've already RSVP'd with this number (code ${data.existingCode}).`, 'Update it instead', () => {
            $('#lookup-query').value = data.existingCode;
            $('#lookup-phone').value = phone;
            switchTab('lookup');
            $('#lookup-submit').focus();
          });
        } else {
          showAlert(data.error || 'We could not save your RSVP. Please try again.');
        }
        return;
      }

      editingCode = null;
      editingVerifyPhone = null;
      showSuccess(data.rsvp);
      loadWishes();
    } catch {
      showAlert('Network error — please check your connection and try again.');
    } finally {
      setLoading(false, defaultSubmitLabel());
    }
  });

  $('#edit-submitted-btn').addEventListener('click', () => {
    if (lastRsvp) enterEditMode(lastRsvp);
  });

  const lookupForm = $('#lookup-form');
  const lookupAlert = $('#lookup-alert');
  const lookupBtn = $('#lookup-submit');
  lookupForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    lookupAlert.hidden = true;
    const q = $('#lookup-query').value.trim();
    const phone = $('#lookup-phone').value.trim();
    if (!q || !phone) {
      lookupAlert.textContent = 'Please enter your confirmation code (or phone) and your phone number.';
      lookupAlert.hidden = false;
      return;
    }
    lookupBtn.disabled = true;
    lookupBtn.textContent = 'Searching…';
    try {
      const res = await fetch(`/api/rsvp/lookup?q=${encodeURIComponent(q)}&phone=${encodeURIComponent(phone)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        lookupAlert.textContent = data.error || 'No matching RSVP was found.';
        lookupAlert.hidden = false;
      } else if (!data.verified) {
        lookupAlert.textContent = 'We found that RSVP, but the phone number does not match.';
        lookupAlert.hidden = false;
      } else {
        enterEditMode(data.rsvp);
      }
    } catch {
      lookupAlert.textContent = 'Network error — please try again.';
      lookupAlert.hidden = false;
    } finally {
      lookupBtn.disabled = false;
      lookupBtn.textContent = 'Find My RSVP';
    }
  });

  /* ------------------------------------------------------------------
     11. Guest pass → PNG (share sheet on mobile, download on desktop)
     ------------------------------------------------------------------ */
  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  function fitFont(ctx, text, weightFamily, startSize, maxWidth) {
    let size = startSize;
    ctx.font = `${size}px ${weightFamily}`;
    while (ctx.measureText(text).width > maxWidth && size > 22) {
      size -= 2;
      ctx.font = `${size}px ${weightFamily}`;
    }
  }

  async function buildPassImage(rsvp) {
    const W = 1080;
    const H = 1520;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const c = canvas.getContext('2d');

    await Promise.all([
      document.fonts.load('112px "Pinyon Script"'),
      document.fonts.load('italic 400 40px "Cormorant Garamond"'),
      document.fonts.load('600 56px "Cormorant Garamond"'),
      document.fonts.load('500 26px "Jost"'),
    ]).catch(() => {});
    const art = await loadImage('/assets/hero-art.jpg');

    c.fillStyle = '#FBF8F2';
    c.fillRect(0, 0, W, H);
    c.strokeStyle = '#CDB283';
    c.lineWidth = 2;
    c.strokeRect(36, 36, W - 72, H - 72);
    c.lineWidth = 1;
    c.strokeRect(50, 50, W - 100, H - 100);

    const aw = 560;
    const ah = 690;
    const ax = (W - aw) / 2;
    const ay = 110;
    const rr = aw / 2;
    c.save();
    c.beginPath();
    c.moveTo(ax, ay + ah);
    c.lineTo(ax, ay + rr);
    c.arc(ax + rr, ay + rr, rr, Math.PI, 0);
    c.lineTo(ax + aw, ay + ah);
    c.closePath();
    c.clip();
    const scale = Math.max(aw / art.width, ah / art.height) * 1.05;
    const dw = art.width * scale;
    const dh = art.height * scale;
    c.drawImage(art, ax + (aw - dw) / 2, ay + (ah - dh) * 0.7, dw, dh);
    c.restore();

    c.strokeStyle = '#CDB283';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(ax - 14, ay + ah + 14);
    c.lineTo(ax - 14, ay + rr);
    c.arc(ax + rr, ay + rr, rr + 14, Math.PI, 0);
    c.lineTo(ax + aw + 14, ay + ah + 14);
    c.stroke();

    const spacing = (px) => {
      if ('letterSpacing' in c) c.letterSpacing = px;
    };

    c.textAlign = 'center';
    spacing('8px');
    c.fillStyle = '#5F7355';
    c.font = '500 24px "Jost", sans-serif';
    c.fillText('WEDDING GUEST PASS', W / 2, 880);
    spacing('0px');

    c.fillStyle = '#2E2A25';
    c.font = '112px "Pinyon Script", cursive';
    c.fillText('Andrew & Kenisha', W / 2, 1000);

    c.fillStyle = '#5B5449';
    c.font = 'italic 400 40px "Cormorant Garamond", serif';
    c.fillText('Saturday, 27 February 2027 · 6:00 PM', W / 2, 1070);
    c.fillText('De Romance, Johor Bahru', W / 2, 1120);

    c.strokeStyle = '#CDB283';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(W / 2 - 170, 1170);
    c.lineTo(W / 2 - 14, 1170);
    c.moveTo(W / 2 + 14, 1170);
    c.lineTo(W / 2 + 170, 1170);
    c.stroke();
    c.save();
    c.translate(W / 2, 1170);
    c.rotate(Math.PI / 4);
    c.strokeRect(-5, -5, 10, 10);
    c.restore();

    c.fillStyle = '#2E2A25';
    fitFont(c, rsvp.fullName, '600 "Cormorant Garamond", serif', 60, 860);
    c.fillText(rsvp.fullName, W / 2, 1260);

    spacing('6px');
    c.fillStyle = '#5F7355';
    c.font = '500 26px "Jost", sans-serif';
    c.fillText(`ADMIT ${rsvp.guestsCount} ${rsvp.guestsCount > 1 ? 'GUESTS' : 'GUEST'}`, W / 2, 1325);
    c.fillStyle = '#8C8377';
    c.font = '500 22px "Jost", sans-serif';
    c.fillText(`CONFIRMATION  ${rsvp.confirmationCode}`, W / 2, 1385);
    spacing('0px');

    c.fillStyle = '#B08D57';
    c.font = '54px "Pinyon Script", cursive';
    c.fillText('A&K', W / 2, 1450);

    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not create image'))), 'image/png');
    });
  }

  $('#save-pass-btn').addEventListener('click', async (e) => {
    if (!lastRsvp) return;
    const btn = e.currentTarget;
    const note = $('#save-pass-note');
    btn.disabled = true;
    note.textContent = 'Preparing your guest pass…';
    try {
      const blob = await buildPassImage(lastRsvp);
      const fileName = `Andrew-Kenisha-Guest-Pass-${lastRsvp.confirmationCode}.png`;
      const file = new File([blob], fileName, { type: 'image/png' });
      if (!finePointer && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'My Wedding Guest Pass' });
        note.textContent = '';
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        note.textContent = 'Guest pass saved.';
      }
    } catch (err) {
      note.textContent = err && err.name === 'AbortError' ? '' : 'Sorry, the pass could not be saved. Please take a screenshot instead.';
    } finally {
      btn.disabled = false;
    }
  });

  /* ------------------------------------------------------------------
     12. Wishes marquee
     ------------------------------------------------------------------ */
  const wishesStage = $('#wishes-stage');

  function wishCard(item) {
    const fig = document.createElement('figure');
    fig.className = 'wish';
    const p = document.createElement('blockquote');
    p.textContent = item.wishes;
    const foot = document.createElement('figcaption');
    foot.textContent = `— ${item.fullName}`;
    fig.append(p, foot);
    return fig;
  }

  function buildMarquee(items, reverse) {
    const row = document.createElement('div');
    row.className = `marquee${reverse ? ' marquee--reverse' : ''}`;
    const repeats = Math.max(1, Math.ceil(8 / items.length));
    const seq = [];
    for (let i = 0; i < repeats; i++) seq.push(...items);
    const duration = Math.max(30, seq.length * 7);
    for (let t = 0; t < 2; t++) {
      const track = document.createElement('div');
      track.className = 'marquee-track';
      track.style.setProperty('--dur', `${duration}s`);
      if (t === 1) {
        track.setAttribute('aria-hidden', 'true');
        track.inert = true;
      }
      seq.forEach((item) => track.appendChild(wishCard(item)));
      row.appendChild(track);
    }
    return row;
  }

  function showWishesMessage(text) {
    wishesStage.textContent = '';
    const p = document.createElement('p');
    p.className = 'wishes-empty';
    p.textContent = text;
    wishesStage.appendChild(p);
  }

  async function loadWishes() {
    try {
      const res = await fetch('/api/wishes');
      if (!res.ok) throw new Error('Request failed');
      const { wishes = [] } = await res.json();
      wishesStage.textContent = '';

      if (wishes.length === 0) {
        showWishesMessage('Be the first to leave a wish for Andrew & Kenisha when you RSVP.');
        return;
      }
      if (wishes.length < 3 || reduceMotion) {
        const wrap = document.createElement('div');
        wrap.className = 'wishes-static';
        wishes.forEach((w) => wrap.appendChild(wishCard(w)));
        wishesStage.appendChild(wrap);
        return;
      }
      if (wishes.length >= 6) {
        const half = Math.ceil(wishes.length / 2);
        wishesStage.appendChild(buildMarquee(wishes.slice(0, half), false));
        wishesStage.appendChild(buildMarquee(wishes.slice(half), true));
      } else {
        wishesStage.appendChild(buildMarquee(wishes, false));
      }
    } catch {
      showWishesMessage('Wishes are unavailable right now — please check back soon.');
    }
  }
  loadWishes();

  /* ------------------------------------------------------------------
     13. Boot
     ------------------------------------------------------------------ */
  if (root.classList.contains('skip-intro') || !intro) {
    if (intro) intro.classList.add('is-gone');
    revealSite();
  } else {
    body.classList.add('is-locked');
    main.inert = true;
    sealBtn.addEventListener('click', () => openInvitation({ withMusic: true }));
    skipBtn.addEventListener('click', () => openInvitation({ withMusic: false }));
    sealBtn.focus({ preventScroll: true });
  }
  updateScroll();
})();
