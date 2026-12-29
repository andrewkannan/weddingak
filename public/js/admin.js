(() => {
  'use strict';

  const loginSection = document.getElementById('login-section');
  const dashboardSection = document.getElementById('dashboard-section');
  const loginForm = document.getElementById('login-form');
  const loginAlert = document.getElementById('login-alert');
  const logoutBtn = document.getElementById('logout-btn');
  const tbody = document.getElementById('rsvps-tbody');

  const filterSearch = document.getElementById('filter-search');
  const filterAttending = document.getElementById('filter-attending');
  const filterSession = document.getElementById('filter-session');

  const TRANSPORT_LABELS = {
    dropoff_shuttle: 'Drop-off + Metro Shuttle',
    shuttle: 'Metro Parking + Shuttle',
    ehailing: 'E-hailing / Drop-off only',
  };

  async function loadDashboard() {
    const params = new URLSearchParams({
      search: filterSearch.value.trim(),
      attending: filterAttending.value,
      session: filterSession.value,
    });

    const res = await fetch(`/api/admin/rsvps?${params.toString()}`);
    if (res.status === 401) {
      loginSection.hidden = false;
      dashboardSection.hidden = true;
      logoutBtn.hidden = true;
      return;
    }

    const data = await res.json();
    loginSection.hidden = true;
    dashboardSection.hidden = false;
    logoutBtn.hidden = false;

    document.getElementById('st-pax').textContent = String(data.stats.totalGuestsPax);
    document.getElementById('st-s1').textContent = String(data.stats.session1Pax);
    document.getElementById('st-s2').textContent = String(data.stats.session2Pax);
    document.getElementById('st-shuttle').textContent = String(data.stats.shuttlePax);
    document.getElementById('st-declined').textContent = String(data.stats.declinedResponses);

    tbody.innerHTML = '';
    if (!data.rsvps.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 8;
      td.textContent = 'No RSVPs match your current filter.';
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }

    for (const r of data.rsvps) {
      const tr = document.createElement('tr');

      const tdCode = document.createElement('td');
      tdCode.innerHTML = `<code>${escapeHtml(r.confirmationCode)}</code>`;

      const tdGuest = document.createElement('td');
      tdGuest.innerHTML = `<strong>${escapeHtml(r.fullName)}</strong><br><small>${escapeHtml(r.phone)}</small>${
        r.email ? `<br><small>${escapeHtml(r.email)}</small>` : ''
      }`;

      const tdStatus = document.createElement('td');
      const badge = document.createElement('span');
      badge.className = `badge ${r.attending ? 'badge-yes' : 'badge-no'}`;
      badge.textContent = r.attending ? 'Attending' : 'Declined';
      tdStatus.appendChild(badge);

      const tdSession = document.createElement('td');
      tdSession.textContent =
        r.session === 'session_1'
          ? 'Session 1 (5–7 PM)'
          : r.session === 'session_2'
            ? 'Session 2 (7:30–10:30 PM)'
            : '—';

      const tdPax = document.createElement('td');
      tdPax.textContent = r.attending ? String(r.guestsCount) : '0';

      const tdTransport = document.createElement('td');
      tdTransport.textContent = r.transportMode ? TRANSPORT_LABELS[r.transportMode] || r.transportMode : '—';

      const tdNotes = document.createElement('td');
      const parts = [];
      if (r.dietaryNotes) parts.push(`Diet: ${r.dietaryNotes}`);
      if (r.wishes) parts.push(`Wish: “${r.wishes}”`);
      tdNotes.textContent = parts.join(' | ') || '—';

      const tdActions = document.createElement('td');
      tdActions.className = 'row-actions';
      if (r.wishes) {
        const wishBtn = document.createElement('button');
        wishBtn.type = 'button';
        wishBtn.className = 'btn btn-ghost btn-sm';
        wishBtn.textContent = r.showWish ? 'Hide Wish' : 'Show Wish';
        wishBtn.addEventListener('click', async () => {
          await fetch(`/api/admin/wishes/${r.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ show: !r.showWish }),
          });
          loadDashboard();
        });
        tdActions.appendChild(wishBtn);
      }

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-ghost btn-sm';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', async () => {
        if (!window.confirm(`Delete RSVP for ${r.fullName}?`)) return;
        await fetch(`/api/admin/rsvps/${r.id}`, { method: 'DELETE' });
        loadDashboard();
      });
      tdActions.appendChild(delBtn);

      tr.append(tdCode, tdGuest, tdStatus, tdSession, tdPax, tdTransport, tdNotes, tdActions);
      tbody.appendChild(tr);
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    loginAlert.hidden = true;
    const password = document.getElementById('admin-password').value;
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      loginAlert.textContent = data.error || 'Incorrect password.';
      loginAlert.hidden = false;
      return;
    }
    document.getElementById('admin-password').value = '';
    loadDashboard();
  });

  logoutBtn.addEventListener('click', async () => {
    await fetch('/api/admin/logout', { method: 'POST' });
    loadDashboard();
  });

  for (const el of [filterSearch, filterAttending, filterSession]) {
    el.addEventListener('input', loadDashboard);
    el.addEventListener('change', loadDashboard);
  }

  loadDashboard();
})();
