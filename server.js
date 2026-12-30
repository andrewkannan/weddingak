import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import compression from 'compression';
import QRCode from 'qrcode';
import { EVENT_CONFIG } from './src/eventConfig.js';
import { createDatabase, normalizePhone } from './src/db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp({
  dbPath = process.env.DATABASE_PATH,
  adminPassword = process.env.ADMIN_PASSWORD || 'andrew-kenisha-2027',
  sessionSecret = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
} = {}) {
  if (!process.env.ADMIN_PASSWORD && process.env.NODE_ENV === 'production') {
    console.warn('[WARN] ADMIN_PASSWORD is not set in production! Using fallback password.');
  }

  const store = createDatabase(dbPath);
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          imgSrc: ["'self'", 'data:', 'blob:'],
          connectSrc: ["'self'"],
          frameSrc: ["'none'"],
          mediaSrc: ["'self'", 'blob:'],
        },
      },
    })
  );
  app.use(compression());
  app.use(express.json({ limit: '64kb' }));

  // Simple in-memory rate limiter for RSVP submissions
  const rateBuckets = new Map();
  function rateLimitRsvp(req, res, next) {
    const ip = req.ip || 'unknown';
    const now = Date.now();
    const windowMs = 15 * 60 * 1000;
    const entry = rateBuckets.get(ip) || { count: 0, resetAt: now + windowMs };
    if (now > entry.resetAt) {
      entry.count = 0;
      entry.resetAt = now + windowMs;
    }
    entry.count += 1;
    rateBuckets.set(ip, entry);
    if (entry.count > 30) {
      return res.status(429).json({
        error: 'Too many requests. Please wait a few minutes before trying again.',
      });
    }
    next();
  }

  // Cookie & admin auth helpers
  function parseCookies(req) {
    const header = req.headers.cookie || '';
    const out = {};
    for (const part of header.split(';')) {
      const idx = part.indexOf('=');
      if (idx > 0) {
        const k = part.slice(0, idx).trim();
        const v = part.slice(idx + 1).trim();
        out[k] = decodeURIComponent(v);
      }
    }
    return out;
  }

  function signAdminToken() {
    const payload = Buffer.from(
      JSON.stringify({ role: 'admin', exp: Date.now() + 7 * 24 * 60 * 60 * 1000 })
    ).toString('base64url');
    const sig = crypto.createHmac('sha256', sessionSecret).update(payload).digest('base64url');
    return `${payload}.${sig}`;
  }

  function verifyAdminToken(token) {
    if (!token || !token.includes('.')) return false;
    const [payload, sig] = token.split('.');
    const expected = crypto.createHmac('sha256', sessionSecret).update(payload).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return false;
    }
    try {
      const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      return parsed.role === 'admin' && parsed.exp > Date.now();
    } catch {
      return false;
    }
  }

  function requireAdmin(req, res, next) {
    const cookies = parseCookies(req);
    if (!verifyAdminToken(cookies.wedding_admin)) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    next();
  }

  function validateRsvpPayload(body) {
    const errors = {};
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const guestsCount = Number.parseInt(body.guestsCount, 10);
    // Wishes are no longer collected by the e-card. Leave them undefined when the field is
    // absent so updating an RSVP keeps any wish a guest submitted earlier.
    const wishes = typeof body.wishes === 'string' ? body.wishes.trim() : undefined;

    if (fullName.length < 2 || fullName.length > 100) {
      errors.fullName = 'Please enter your full name (2–100 characters).';
    }
    if (normalizePhone(phone).length < 8 || phone.length > 25) {
      errors.phone = 'Please enter a valid phone or WhatsApp number.';
    }
    if (!Number.isInteger(guestsCount) || guestsCount < 1 || guestsCount > 10) {
      errors.guestsCount = 'Please select between 1 and 10 guests.';
    }
    if (wishes !== undefined && wishes.length > 500) {
      errors.wishes = 'Wishes must be 500 characters or fewer.';
    }

    if (Object.keys(errors).length > 0) {
      return { valid: false, errors };
    }

    return {
      valid: true,
      data: {
        fullName,
        phone,
        email: '',
        attending: true,
        session: null,
        guestsCount,
        transportMode: null,
        dietaryNotes: '',
        wishes,
      },
    };
  }

  // Healthcheck for Railway
  app.get('/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  // Public event configuration
  app.get('/api/config', (_req, res) => {
    res.json(EVENT_CONFIG);
  });

  // Public wishes wall
  app.get('/api/wishes', (_req, res) => {
    res.json({ wishes: store.getPublicWishes(40) });
  });

  // Submit new RSVP
  app.post('/api/rsvp', rateLimitRsvp, (req, res) => {
    const validated = validateRsvpPayload(req.body || {});
    if (!validated.valid) {
      return res.status(400).json({ error: 'Please check your RSVP details.', fields: validated.errors });
    }

    const result = store.createRsvp(validated.data);
    if (result.conflict) {
      return res.status(409).json({
        error: 'An RSVP with this phone number already exists. You can update your existing RSVP using your confirmation code.',
        existingCode: result.existingCode,
      });
    }

    res.status(201).json({
      message: 'Thank you! Your RSVP has been recorded.',
      rsvp: result.rsvp,
    });
  });

  // Lookup RSVP
  app.get('/api/rsvp/lookup', (req, res) => {
    const q = String(req.query.q || '').trim();
    const phone = String(req.query.phone || '').trim();
    if (!q) {
      return res.status(400).json({ error: 'Please enter a confirmation code or phone number.' });
    }

    const found = store.lookupRsvp(q, phone);
    if (!found) {
      return res.status(404).json({ error: 'No matching RSVP was found.' });
    }
    res.json(found);
  });

  // Update existing RSVP
  app.put('/api/rsvp/:code', rateLimitRsvp, (req, res) => {
    const validated = validateRsvpPayload(req.body || {});
    if (!validated.valid) {
      return res.status(400).json({ error: 'Please check your RSVP details.', fields: validated.errors });
    }

    const verifyPhone = req.body?.verifyPhone || validated.data.phone;
    const result = store.updateRsvp(req.params.code, verifyPhone, validated.data);
    if (result.notFound) {
      return res.status(404).json({ error: 'RSVP confirmation code not found.' });
    }
    if (result.unauthorized) {
      return res.status(403).json({ error: 'Phone number does not match this RSVP.' });
    }

    res.json({
      message: 'Your RSVP has been updated.',
      rsvp: result.rsvp,
    });
  });

  // Dynamic QR code SVG pointing to the live URL
  app.get('/api/qr', async (req, res) => {
    try {
      const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
      const host = req.headers['x-forwarded-host'] || req.get('host');
      const targetUrl = `${proto}://${host}/`;
      const svg = await QRCode.toString(targetUrl, {
        type: 'svg',
        margin: 1,
        width: 220,
        color: {
          dark: '#3A3631',
          light: '#FAF7F2',
        },
      });
      res.type('image/svg+xml').send(svg);
    } catch {
      res.status(500).send('Unable to generate QR code');
    }
  });

  // Calendar .ics download
  app.get('/api/calendar.ics', (_req, res) => {
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Andrew & Kenisha Wedding//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      'UID:andrew-kenisha-wedding-20270227@deromance.jb',
      'DTSTAMP:20261229T000000Z',
      'DTSTART;TZID=Asia/Kuala_Lumpur:20270227T180000',
      'DTEND;TZID=Asia/Kuala_Lumpur:20270227T223000',
      'SUMMARY:Wedding of Andrew Kannan & Kenisha Mary Asudasan',
      'LOCATION:De Romance, 31A Lorong 2C, Johor Bahru, Johor Darul Ta\'zim',
      'DESCRIPTION:Together with their families, Andrew Kannan & Kenisha Mary Asudasan invite you to celebrate their wedding.\\n\\nShuttle & Parking: Metro Parking (Touch \'n Go). White Toyota Vellfire (PS395) runs for Session 1 (5:00 PM - 7:00 PM) and Session 2 (7:30 PM - 10:30 PM).',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="Andrew-Kenisha-Wedding.ics"');
    res.send(ics);
  });

  // Admin auth & management routes
  app.post('/api/admin/login', (req, res) => {
    const submitted = typeof req.body?.password === 'string' ? req.body.password : '';
    const a = Buffer.from(submitted);
    const b = Buffer.from(adminPassword);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(401).json({ error: 'Incorrect password.' });
    }
    const token = signAdminToken();
    res.setHeader(
      'Set-Cookie',
      `wedding_admin=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800${
        process.env.NODE_ENV === 'production' ? '; Secure' : ''
      }`
    );
    res.json({ ok: true });
  });

  app.post('/api/admin/logout', (_req, res) => {
    res.setHeader('Set-Cookie', 'wedding_admin=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
    res.json({ ok: true });
  });

  app.get('/api/admin/rsvps', requireAdmin, (req, res) => {
    const data = store.getAdminSummaryAndList({
      search: String(req.query.search || ''),
      attending: String(req.query.attending || 'all'),
      session: String(req.query.session || 'all'),
    });
    res.json(data);
  });

  app.get('/api/admin/rsvps.csv', requireAdmin, (_req, res) => {
    const { rsvps } = store.getAdminSummaryAndList();
    const escapeCsv = (val) => {
      const str = String(val ?? '');
      if (/[",\n\r]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const headers = [
      'Confirmation Code',
      'Full Name',
      'Phone',
      'Pax',
      'Wishes',
      'Updated At',
    ];
    const lines = [headers.join(',')];
    for (const r of rsvps) {
      lines.push(
        [
          r.confirmationCode,
          r.fullName,
          r.phone,
          r.guestsCount,
          r.wishes,
          r.updatedAt,
        ]
          .map(escapeCsv)
          .join(',')
      );
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="wedding-rsvps.csv"');
    res.send(lines.join('\r\n'));
  });

  app.patch('/api/admin/wishes/:id', requireAdmin, (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid ID.' });
    const ok = store.setWishVisibility(id, Boolean(req.body?.show));
    if (!ok) return res.status(404).json({ error: 'RSVP not found.' });
    res.json({ ok: true });
  });

  app.delete('/api/admin/rsvps/:id', requireAdmin, (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid ID.' });
    const ok = store.deleteRsvp(id);
    if (!ok) return res.status(404).json({ error: 'RSVP not found.' });
    res.json({ ok: true });
  });

  // Static files & clean routes
  const indexTemplate = fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8');
  const escapeHtml = (value) =>
    String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  function renderIndex(req, res) {
    const host = req.get('host') || 'localhost';
    const origin = `${req.protocol}://${host}`;
    const rawTo = typeof req.query.to === 'string' ? req.query.to.replace(/\s+/g, ' ').trim().slice(0, 60) : '';
    const title = rawTo
      ? `${rawTo}, you're invited to Andrew & Kenisha's Wedding`
      : "You're invited to Andrew & Kenisha's Wedding";
    const html = indexTemplate
      .replaceAll('%%ORIGIN%%', escapeHtml(origin))
      .replaceAll('%%OG_TITLE%%', escapeHtml(title));
    res.set('Cache-Control', 'no-cache');
    res.type('html').send(html);
  }

  app.get('/', renderIndex);
  app.get('/index.html', (_req, res) => res.redirect(301, '/'));

  app.use(
    express.static(path.join(__dirname, 'public'), {
      index: false,
      setHeaders(res, filePath) {
        // Code revalidates on every load (cheap ETag check) so redeploys show up instantly;
        // images/fonts are cached for a week.
        if (/\.(?:html|js|css)$/i.test(filePath)) {
          res.setHeader('Cache-Control', 'no-cache');
        } else {
          res.setHeader('Cache-Control', 'public, max-age=604800');
        }
      },
    })
  );

  app.get('/admin', (_req, res) => {
    res.set('Cache-Control', 'no-cache');
    res.sendFile(path.join(__dirname, 'public', 'admin.html'));
  });

  return { app, store };
}

// Only start listening if executed directly
if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const port = Number.parseInt(process.env.PORT || '3000', 10);
  const { app } = createApp();
  app.listen(port, '0.0.0.0', () => {
    console.log(`Wedding E-Card server listening on http://0.0.0.0:${port}`);
  });
}
