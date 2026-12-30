import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../server.js';

function request(server, method, path, { body, cookie } = {}) {
  return new Promise((resolve, reject) => {
    const addr = server.address();
    const headers = {};
    let payload = null;
    if (body !== undefined) {
      payload = JSON.stringify(body);
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(payload);
    }
    if (cookie) {
      headers.Cookie = cookie;
    }
    const req = http.request(
      { hostname: '127.0.0.1', port: addr.port, path, method, headers },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let json = null;
          try {
            json = JSON.parse(text);
          } catch {
            // non-JSON response
          }
          resolve({ status: res.statusCode, headers: res.headers, text, json });
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

test('Wedding E-Card API end-to-end flow', async (t) => {
  const { app } = createApp({ dbPath: ':memory:', adminPassword: 'test-secret-password' });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  t.after(() => server.close());

  // 1. Healthcheck
  const health = await request(server, 'GET', '/health');
  assert.equal(health.status, 200);
  assert.equal(health.json.ok, true);

  // 1b. Index page renders share-preview meta with origin + personalised title (escaped)
  const home = await request(server, 'GET', '/');
  assert.equal(home.status, 200);
  assert.match(home.text, /<meta property="og:image" content="http:\/\/127\.0\.0\.1:\d+\/assets\/og-card\.jpg">/);
  assert.doesNotMatch(home.text, /%%ORIGIN%%|%%OG_TITLE%%/);

  const personalised = await request(server, 'GET', `/?to=${encodeURIComponent('Uncle <b>Ben</b>')}`);
  assert.equal(personalised.status, 200);
  assert.match(personalised.text, /Uncle &lt;b&gt;Ben&lt;\/b&gt;, you&#39;re invited/);
  assert.doesNotMatch(personalised.text, /<b>Ben<\/b>/);

  const rawIndex = await request(server, 'GET', '/index.html');
  assert.equal(rawIndex.status, 301);

  // 2. Calendar ICS & QR
  const ics = await request(server, 'GET', '/api/calendar.ics');
  assert.equal(ics.status, 200);
  assert.match(ics.text, /BEGIN:VCALENDAR/);
  assert.match(ics.text, /De Romance/);

  const qr = await request(server, 'GET', '/api/qr');
  assert.equal(qr.status, 200);
  assert.match(qr.text, /<svg/);

  // 3. Submit RSVP (Name, Phone, Pax, Wishes)
  const createRes = await request(server, 'POST', '/api/rsvp', {
    body: {
      fullName: 'Daniel Lee',
      phone: '012-345 6789',
      guestsCount: 3,
      wishes: 'Wishing you both a lifetime of joy!',
    },
  });
  assert.equal(createRes.status, 201);
  const code = createRes.json.rsvp.confirmationCode;
  assert.match(code, /^AK-[A-Z]{2}\d{4}$/);

  // 4. Duplicate phone returns 409 with existingCode
  const dupRes = await request(server, 'POST', '/api/rsvp', {
    body: {
      fullName: 'Daniel Lee',
      phone: '+60123456789',
      guestsCount: 2,
    },
  });
  assert.equal(dupRes.status, 409);
  assert.equal(dupRes.json.existingCode, code);

  // 5. Lookup & update RSVP
  const lookup = await request(
    server,
    'GET',
    `/api/rsvp/lookup?q=${encodeURIComponent(code)}&phone=${encodeURIComponent('0123456789')}`
  );
  assert.equal(lookup.status, 200);
  assert.equal(lookup.json.verified, true);
  assert.equal(lookup.json.rsvp.guestsCount, 3);

  const updateRes = await request(server, 'PUT', `/api/rsvp/${code}`, {
    body: {
      fullName: 'Daniel Lee',
      phone: '012-345 6789',
      guestsCount: 4,
      wishes: 'Wishing you both a lifetime of joy!',
    },
  });
  assert.equal(updateRes.status, 200);
  assert.equal(updateRes.json.rsvp.guestsCount, 4);

  // 5b. The e-card no longer sends wishes: updating without the field keeps the earlier wish
  const updateNoWish = await request(server, 'PUT', `/api/rsvp/${code}`, {
    body: { fullName: 'Daniel Lee', phone: '012-345 6789', guestsCount: 4 },
  });
  assert.equal(updateNoWish.status, 200);
  assert.equal(updateNoWish.json.rsvp.wishes, 'Wishing you both a lifetime of joy!');

  // 6. Public wishes wall
  const wishes = await request(server, 'GET', '/api/wishes');
  assert.equal(wishes.status, 200);
  assert.equal(wishes.json.wishes.length, 1);
  assert.equal(wishes.json.wishes[0].fullName, 'Daniel Lee');

  // 7. Admin auth & stats
  const unauthAdmin = await request(server, 'GET', '/api/admin/rsvps');
  assert.equal(unauthAdmin.status, 401);

  const loginRes = await request(server, 'POST', '/api/admin/login', {
    body: { password: 'test-secret-password' },
  });
  assert.equal(loginRes.status, 200);
  const cookie = loginRes.headers['set-cookie'][0].split(';')[0];

  const adminList = await request(server, 'GET', '/api/admin/rsvps', { cookie });
  assert.equal(adminList.status, 200);
  assert.equal(adminList.json.stats.totalGuestsPax, 4);

  const csvRes = await request(server, 'GET', '/api/admin/rsvps.csv', { cookie });
  assert.equal(csvRes.status, 200);
  assert.match(csvRes.text, /Daniel Lee/);
});
