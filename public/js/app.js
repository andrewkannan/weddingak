(() => {
  'use strict';

  const WEDDING_TARGET_MS = new Date('2027-02-27T18:00:00+08:00').getTime();
  const METRO_PARKING_URL = 'https://maps.app.goo.gl/QeuWdRm3vwcYEk6aA?g_st=ac';

  // 1. Live Countdown
  const cdDays = document.getElementById('cd-days');
  const cdHours = document.getElementById('cd-hours');
  const cdMins = document.getElementById('cd-mins');
  const cdSecs = document.getElementById('cd-secs');

  function updateCountdown() {
    const diff = Math.max(0, WEDDING_TARGET_MS - Date.now());
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
    const mins = Math.floor((diff / (1000 * 60)) % 60);
    const secs = Math.floor((diff / 1000) % 60);

    if (cdDays) cdDays.textContent = String(days);
    if (cdHours) cdHours.textContent = String(hours).padStart(2, '0');
    if (cdMins) cdMins.textContent = String(mins).padStart(2, '0');
    if (cdSecs) cdSecs.textContent = String(secs).padStart(2, '0');
  }
  updateCountdown();
  setInterval(updateCountdown, 1000);

  // 2. Share & Copy Parking Link
  const shareBtn = document.getElementById('share-btn');
  const shareStatus = document.getElementById('share-status');
  if (shareBtn) {
    shareBtn.addEventListener('click', async () => {
      const shareData = {
        title: 'Andrew Kannan & Kenisha Mary Asudasan — Wedding Invitation',
        text: 'You are invited to the wedding of Andrew & Kenisha on Saturday, 27 Feb 2027 at De Romance, Johor Bahru!',
        url: window.location.origin + '/',
      };
      try {
        if (navigator.share) {
          await navigator.share(shareData);
        } else if (navigator.clipboard) {
          await navigator.clipboard.writeText(shareData.url);
          if (shareStatus) shareStatus.textContent = 'Invitation link copied to clipboard.';
          shareBtn.textContent = 'Link Copied!';
          setTimeout(() => {
            shareBtn.textContent = 'Share Invitation';
          }, 2500);
        }
      } catch {
        // User cancelled share
      }
    });
  }

  const copyParkingBtn = document.getElementById('copy-parking-btn');
  const copyParkingFeedback = document.getElementById('copy-parking-feedback');
  if (copyParkingBtn) {
    copyParkingBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(METRO_PARKING_URL);
        if (copyParkingFeedback) {
          copyParkingFeedback.textContent = 'Metro Parking Google Maps link copied!';
        }
      } catch {
        if (copyParkingFeedback) {
          copyParkingFeedback.textContent = METRO_PARKING_URL;
        }
      }
    });
  }

  // 3. Original Cards Modal Dialog (with closedby fallback for Safari)
  const cardsDialog = document.getElementById('print-cards-dialog');
  const openCardsBtn = document.getElementById('open-cards-btn');
  const footerCardsBtn = document.getElementById('footer-cards-btn');
  const closeCardsBtn = document.getElementById('close-cards-btn');

  function openCardsModal() {
    if (cardsDialog && typeof cardsDialog.showModal === 'function') {
      cardsDialog.showModal();
    }
  }
  if (openCardsBtn) openCardsBtn.addEventListener('click', openCardsModal);
  if (footerCardsBtn) footerCardsBtn.addEventListener('click', openCardsModal);
  if (closeCardsBtn && cardsDialog) {
    closeCardsBtn.addEventListener('click', () => cardsDialog.close());
  }
  if (cardsDialog && !('closedBy' in HTMLDialogElement.prototype)) {
    let pressedOutside = false;
    const isOutside = (e) => {
      const r = cardsDialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    cardsDialog.addEventListener('pointerdown', (e) => {
      pressedOutside = isOutside(e);
    });
    cardsDialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && isOutside(e)) cardsDialog.close();
    });
  }

  // 4. RSVP Tabs
  const tabNew = document.getElementById('tab-new-rsvp');
  const tabLookup = document.getElementById('tab-lookup-rsvp');
  const panelNew = document.getElementById('panel-new-rsvp');
  const panelLookup = document.getElementById('panel-lookup-rsvp');

  function switchTab(mode) {
    const isNew = mode === 'new';
    tabNew.classList.toggle('is-active', isNew);
    tabNew.setAttribute('aria-selected', String(isNew));
    tabLookup.classList.toggle('is-active', !isNew);
    tabLookup.setAttribute('aria-selected', String(!isNew));
    panelNew.hidden = !isNew;
    panelLookup.hidden = isNew;
  }

  if (tabNew && tabLookup) {
    tabNew.addEventListener('click', () => switchTab('new'));
    tabLookup.addEventListener('click', () => switchTab('lookup'));
  }

  // 5. RSVP Form Logic
  const rsvpForm = document.getElementById('rsvp-form');
  const rsvpSuccess = document.getElementById('rsvp-success');
  const rsvpAlert = document.getElementById('rsvp-form-alert');
  const attendingDetails = document.getElementById('attending-details');
  const editBanner = document.getElementById('rsvp-edit-banner');
  const editingCodeLabel = document.getElementById('editing-code-label');
  const cancelEditBtn = document.getElementById('cancel-edit-btn');
  const submitBtn = document.getElementById('rsvp-submit-btn');

  const guestsInput = document.getElementById('guestsCount');
  const paxMinus = document.getElementById('pax-minus');
  const paxPlus = document.getElementById('pax-plus');

  let editingCode = null;
  let editingVerifyPhone = null;
  let lastSubmittedRsvp = null;

  function setGuestsValue(val) {
    const clamped = Math.max(1, Math.min(10, val));
    guestsInput.value = String(clamped);
    clearFieldError('guestsCount');
  }

  if (paxMinus && paxPlus && guestsInput) {
    paxMinus.addEventListener('click', () => {
      setGuestsValue((Number.parseInt(guestsInput.value, 10) || 1) - 1);
    });
    paxPlus.addEventListener('click', () => {
      setGuestsValue((Number.parseInt(guestsInput.value, 10) || 1) + 1);
    });
  }

  function syncAttendingVisibility() {
    const selected = rsvpForm.querySelector('input[name="attending"]:checked')?.value === 'yes';
    attendingDetails.hidden = !selected;
    for (const radio of rsvpForm.querySelectorAll('input[name="session"]')) {
      radio.required = selected;
    }
    guestsInput.required = selected;
  }

  for (const radio of rsvpForm.querySelectorAll('input[name="attending"]')) {
    radio.addEventListener('change', syncAttendingVisibility);
  }
  syncAttendingVisibility();

  function setFieldError(name, message) {
    const errEl = document.getElementById(`${name}-error`);
    const inputEl = document.getElementById(name);
    if (errEl) errEl.textContent = message || '';
    if (inputEl) {
      if (message) inputEl.setAttribute('aria-invalid', 'true');
      else inputEl.removeAttribute('aria-invalid');
    }
  }

  function clearFieldError(name) {
    setFieldError(name, '');
  }

  for (const id of ['fullName', 'phone', 'email', 'guestsCount']) {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', () => clearFieldError(id));
    }
  }
  for (const radio of rsvpForm.querySelectorAll('input[name="session"]')) {
    radio.addEventListener('change', () => clearFieldError('session'));
  }

  function enterEditMode(rsvp) {
    editingCode = rsvp.confirmationCode;
    editingVerifyPhone = rsvp.phone;
    editingCodeLabel.textContent = rsvp.confirmationCode;
    editBanner.hidden = false;

    document.getElementById('fullName').value = rsvp.fullName || '';
    document.getElementById('phone').value = rsvp.phone || '';
    document.getElementById('email').value = rsvp.email || '';
    document.getElementById('dietaryNotes').value = rsvp.dietaryNotes || '';
    document.getElementById('wishes').value = rsvp.wishes || '';

    const attVal = rsvp.attending ? 'yes' : 'no';
    const attRadio = rsvpForm.querySelector(`input[name="attending"][value="${attVal}"]`);
    if (attRadio) attRadio.checked = true;
    syncAttendingVisibility();

    if (rsvp.session) {
      const sesRadio = rsvpForm.querySelector(`input[name="session"][value="${rsvp.session}"]`);
      if (sesRadio) sesRadio.checked = true;
    }
    if (rsvp.guestsCount) {
      setGuestsValue(rsvp.guestsCount);
    }
    if (rsvp.transportMode) {
      const trRadio = rsvpForm.querySelector(`input[name="transportMode"][value="${rsvp.transportMode}"]`);
      if (trRadio) trRadio.checked = true;
    }

    submitBtn.textContent = 'Save Updated RSVP';
    rsvpSuccess.hidden = true;
    rsvpForm.hidden = false;
    switchTab('new');
    document.getElementById('fullName').focus();
  }

  function exitEditMode() {
    editingCode = null;
    editingVerifyPhone = null;
    editBanner.hidden = true;
    submitBtn.textContent = 'Confirm RSVP';
    rsvpForm.reset();
    setGuestsValue(1);
    syncAttendingVisibility();
  }

  if (cancelEditBtn) {
    cancelEditBtn.addEventListener('click', exitEditMode);
  }

  rsvpForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    rsvpAlert.hidden = true;
    rsvpAlert.textContent = '';

    const fullName = document.getElementById('fullName').value.trim();
    const phone = document.getElementById('phone').value.trim();
    const email = document.getElementById('email').value.trim();
    const attending = rsvpForm.querySelector('input[name="attending"]:checked')?.value === 'yes';
    const session = rsvpForm.querySelector('input[name="session"]:checked')?.value || null;
    const guestsCount = Number.parseInt(guestsInput.value, 10);
    const transportMode = rsvpForm.querySelector('input[name="transportMode"]:checked')?.value || null;
    const dietaryNotes = document.getElementById('dietaryNotes').value.trim();
    const wishes = document.getElementById('wishes').value.trim();

    let firstInvalid = null;
    if (fullName.length < 2) {
      setFieldError('fullName', 'Please enter your full name.');
      firstInvalid = firstInvalid || document.getElementById('fullName');
    }
    if (phone.replace(/[^\d]/g, '').length < 8) {
      setFieldError('phone', 'Please enter a valid phone or WhatsApp number.');
      firstInvalid = firstInvalid || document.getElementById('phone');
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFieldError('email', 'Please enter a valid email address.');
      firstInvalid = firstInvalid || document.getElementById('email');
    }
    if (attending) {
      if (!session) {
        setFieldError('session', 'Please select either Session 1 or Session 2.');
        firstInvalid = firstInvalid || rsvpForm.querySelector('input[name="session"]');
      }
      if (!Number.isInteger(guestsCount) || guestsCount < 1 || guestsCount > 10) {
        setFieldError('guestsCount', 'Please enter between 1 and 10 guests.');
        firstInvalid = firstInvalid || guestsInput;
      }
    }

    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = editingCode ? 'Saving...' : 'Submitting...';

    try {
      const url = editingCode ? `/api/rsvp/${encodeURIComponent(editingCode)}` : '/api/rsvp';
      const method = editingCode ? 'PUT' : 'POST';
      const payload = {
        fullName,
        phone,
        email,
        attending,
        session,
        guestsCount: attending ? guestsCount : 0,
        transportMode: attending ? transportMode : null,
        dietaryNotes,
        wishes,
        verifyPhone: editingVerifyPhone || phone,
      };

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok) {
        if (data.fields) {
          for (const [k, msg] of Object.entries(data.fields)) {
            setFieldError(k, msg);
          }
        }
        if (res.status === 409 && data.existingCode) {
          rsvpAlert.innerHTML = '';
          const msgSpan = document.createElement('span');
          msgSpan.textContent = `${data.error} Code: ${data.existingCode}. `;
          const jumpBtn = document.createElement('button');
          jumpBtn.type = 'button';
          jumpBtn.className = 'footer-link-btn';
          jumpBtn.textContent = 'Update my RSVP instead';
          jumpBtn.addEventListener('click', () => {
            document.getElementById('lookup-query').value = data.existingCode;
            document.getElementById('lookup-phone').value = phone;
            switchTab('lookup');
          });
          rsvpAlert.append(msgSpan, jumpBtn);
          rsvpAlert.hidden = false;
        } else {
          rsvpAlert.textContent = data.error || 'Could not submit your RSVP. Please try again.';
          rsvpAlert.hidden = false;
        }
        return;
      }

      lastSubmittedRsvp = data.rsvp;
      document.getElementById('success-name').textContent = data.rsvp.fullName;
      document.getElementById('success-message').textContent = data.rsvp.attending
        ? `We look forward to celebrating with you (${data.rsvp.guestsCount} guest${data.rsvp.guestsCount > 1 ? 's' : ''})!`
        : 'Thank you for letting us know. You will be missed!';
      document.getElementById('success-code').textContent = data.rsvp.confirmationCode;

      rsvpForm.hidden = true;
      editBanner.hidden = true;
      rsvpSuccess.hidden = false;
      rsvpSuccess.focus();
      loadWishes();
    } catch {
      rsvpAlert.textContent = 'Network error. Please check your connection and try again.';
      rsvpAlert.hidden = false;
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = editingCode ? 'Save Updated RSVP' : 'Confirm RSVP';
    }
  });

  const editSubmittedBtn = document.getElementById('edit-submitted-btn');
  if (editSubmittedBtn) {
    editSubmittedBtn.addEventListener('click', () => {
      if (lastSubmittedRsvp) {
        enterEditMode(lastSubmittedRsvp);
      }
    });
  }

  // 6. Lookup Form
  const lookupForm = document.getElementById('lookup-form');
  const lookupAlert = document.getElementById('lookup-alert');
  const lookupSubmitBtn = document.getElementById('lookup-submit-btn');

  if (lookupForm) {
    lookupForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      lookupAlert.hidden = true;
      const q = document.getElementById('lookup-query').value.trim();
      const phone = document.getElementById('lookup-phone').value.trim();

      if (!q || !phone) {
        lookupAlert.textContent = 'Please enter both your confirmation code (or phone) and verification phone number.';
        lookupAlert.hidden = false;
        return;
      }

      lookupSubmitBtn.disabled = true;
      lookupSubmitBtn.textContent = 'Searching...';

      try {
        const res = await fetch(
          `/api/rsvp/lookup?q=${encodeURIComponent(q)}&phone=${encodeURIComponent(phone)}`
        );
        const data = await res.json();
        if (!res.ok) {
          lookupAlert.textContent = data.error || 'No matching RSVP found.';
          lookupAlert.hidden = false;
          return;
        }
        if (!data.verified) {
          lookupAlert.textContent = 'We found that RSVP, but the verification phone number did not match.';
          lookupAlert.hidden = false;
          return;
        }
        enterEditMode(data.rsvp);
      } catch {
        lookupAlert.textContent = 'Network error. Please try again.';
        lookupAlert.hidden = false;
      } finally {
        lookupSubmitBtn.disabled = false;
        lookupSubmitBtn.textContent = 'Find My RSVP';
      }
    });
  }

  // 7. Wishes Wall
  const wishesGrid = document.getElementById('wishes-grid');
  async function loadWishes() {
    if (!wishesGrid) return;
    try {
      const res = await fetch('/api/wishes');
      const data = await res.json();
      const wishes = data.wishes || [];
      wishesGrid.innerHTML = '';

      if (wishes.length === 0) {
        const p = document.createElement('p');
        p.className = 'empty-wishes';
        p.textContent = 'Be the first to leave a wedding wish for Andrew & Kenisha when you RSVP!';
        wishesGrid.appendChild(p);
        return;
      }

      for (const item of wishes) {
        const card = document.createElement('article');
        card.className = 'wish-card';

        const quote = document.createElement('p');
        quote.className = 'wish-quote';
        quote.textContent = `“${item.wishes}”`;

        const author = document.createElement('div');
        author.className = 'wish-author';
        author.textContent = `— ${item.fullName}`;

        card.append(quote, author);
        wishesGrid.appendChild(card);
      }
    } catch {
      wishesGrid.innerHTML = '<p class="empty-wishes">Unable to load wishes right now.</p>';
    }
  }
  loadWishes();
})();
