(() => {
  'use strict';

  const loginSection = document.getElementById('login-section');
  const dashboardSection = document.getElementById('dashboard-section');
  const loginForm = document.getElementById('login-form');
  const loginAlert = document.getElementById('login-alert');
  const logoutBtn = document.getElementById('logout-btn');
  const tbody = document.getElementById('rsvps-tbody');
  const filterSearch = document.getElementById('filter-search');

  async function loadDashboard() {
    const params = new URLSearchParams({
      search: filterSearch.value.trim(),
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

    document.getElementById('st-responses').textContent = String(data.stats.totalResponses);
    document.getElementById('st-pax').textContent = String(data.stats.totalGuestsPax);

    tbody.innerHTML = '';
    if (!data.rsvps.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 6;
      td.textContent = 'No RSVPs match your current search.';
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }

    for (const r of data.rsvps) {
      const tr = document.createElement('tr');

      const tdCode = document.createElement('td');
      tdCode.innerHTML = `<code>${escapeHtml(r.confirmationCode)}</code>`;

      const tdName = document.createElement('td');
      tdName.innerHTML = `<strong>${escapeHtml(r.fullName)}</strong>`;

      const tdPhone = document.createElement('td');
      tdPhone.textContent = r.phone;

      const tdPax = document.createElement('td');
      tdPax.textContent = String(r.guestsCount);

      const tdWishes = document.createElement('td');
      tdWishes.textContent = r.wishes ? `“${r.wishes}”` : '—';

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

      tr.append(tdCode, tdName, tdPhone, tdPax, tdWishes, tdActions);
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

  filterSearch.addEventListener('input', loadDashboard);

  // Personalised invitation link generator
  const inviteForm = document.getElementById('invite-form');
  const inviteName = document.getElementById('invite-name');
  const inviteResult = document.getElementById('invite-result');
  const inviteLink = document.getElementById('invite-link');
  const inviteStatus = document.getElementById('invite-status');
  const waInviteBtn = document.getElementById('wa-invite-btn');

  inviteForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = inviteName.value.replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!name) {
      inviteName.focus();
      return;
    }
    const url = `${window.location.origin}/?to=${encodeURIComponent(name)}`;
    inviteLink.value = url;
    const message = `Dear ${name},\n\nWith joyful hearts, Andrew & Kenisha invite you to celebrate their wedding on Saturday, 27 February 2027 at 6:00 PM, De Romance, Johor Bahru.\n\nOpen your invitation & RSVP here:\n${url}`;
    waInviteBtn.href = `https://wa.me/?text=${encodeURIComponent(message)}`;
    inviteStatus.textContent = '';
    inviteResult.hidden = false;
  });

  document.getElementById('copy-invite-btn').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(inviteLink.value);
      inviteStatus.textContent = 'Link copied to clipboard.';
    } catch {
      inviteLink.select();
      inviteStatus.textContent = 'Press Ctrl+C (or long-press) to copy the selected link.';
    }
  });
  loadDashboard();
})();
