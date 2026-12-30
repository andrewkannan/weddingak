import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const DEFAULT_DB_PATH = path.resolve(process.cwd(), 'data', 'wedding.db');

export function normalizePhone(raw) {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.trim().replace(/[^\d+]/g, '');
  if (cleaned.startsWith('+60')) return `0${cleaned.slice(3)}`;
  if (cleaned.startsWith('60') && cleaned.length >= 10) return `0${cleaned.slice(2)}`;
  return cleaned;
}

function generateConfirmationCode() {
  const num = crypto.randomInt(1000, 9999);
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const c1 = letters[crypto.randomInt(0, letters.length)];
  const c2 = letters[crypto.randomInt(0, letters.length)];
  return `AK-${c1}${c2}${num}`;
}

export function createDatabase(dbPath = process.env.DATABASE_PATH || DEFAULT_DB_PATH) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS rsvps (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      confirmation_code TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      phone_normalized TEXT NOT NULL,
      phone_display TEXT NOT NULL,
      email TEXT,
      attending INTEGER NOT NULL CHECK (attending IN (0, 1)),
      session TEXT CHECK (session IN ('session_1', 'session_2') OR session IS NULL),
      guests_count INTEGER NOT NULL DEFAULT 1 CHECK (guests_count >= 0 AND guests_count <= 15),
      transport_mode TEXT CHECK (transport_mode IN ('shuttle', 'dropoff_shuttle', 'ehailing') OR transport_mode IS NULL),
      dietary_notes TEXT,
      wishes TEXT,
      show_wish INTEGER NOT NULL DEFAULT 1 CHECK (show_wish IN (0, 1)),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_rsvps_phone ON rsvps (phone_normalized);
    CREATE INDEX IF NOT EXISTS idx_rsvps_attending ON rsvps (attending);
  `);

  const findByPhoneStmt = db.prepare(
    'SELECT * FROM rsvps WHERE phone_normalized = ? ORDER BY id DESC LIMIT 1'
  );
  const findByCodeStmt = db.prepare(
    'SELECT * FROM rsvps WHERE UPPER(confirmation_code) = UPPER(?) LIMIT 1'
  );
  const insertStmt = db.prepare(`
    INSERT INTO rsvps (
      confirmation_code, full_name, phone_normalized, phone_display, email,
      attending, session, guests_count, transport_mode, dietary_notes, wishes,
      show_wish, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const updateByCodeStmt = db.prepare(`
    UPDATE rsvps
    SET full_name = ?,
        phone_display = ?,
        email = ?,
        attending = ?,
        session = ?,
        guests_count = ?,
        transport_mode = ?,
        dietary_notes = ?,
        wishes = ?,
        updated_at = ?
    WHERE UPPER(confirmation_code) = UPPER(?)
  `);

  function createRsvp(input) {
    const phoneNorm = normalizePhone(input.phone);
    const existing = findByPhoneStmt.get(phoneNorm);
    if (existing) {
      return { conflict: true, existingCode: existing.confirmation_code };
    }

    let code = generateConfirmationCode();
    while (findByCodeStmt.get(code)) {
      code = generateConfirmationCode();
    }

    const now = new Date().toISOString();
    const attendingInt = input.attending ? 1 : 0;
    const guestsCount = attendingInt ? input.guestsCount : 0;
    const session = attendingInt ? input.session : null;
    const transportMode = attendingInt ? input.transportMode : null;

    const info = insertStmt.run(
      code,
      input.fullName,
      phoneNorm,
      input.phone.trim(),
      input.email || null,
      attendingInt,
      session,
      guestsCount,
      transportMode,
      input.dietaryNotes || null,
      input.wishes || null,
      1,
      now,
      now
    );

    const created = db.prepare('SELECT * FROM rsvps WHERE id = ?').get(info.lastInsertRowid);
    return { conflict: false, rsvp: sanitizePublicRsvp(created) };
  }

  function updateRsvp(code, phone, input) {
    const existing = findByCodeStmt.get(code);
    if (!existing) {
      return { notFound: true };
    }
    if (normalizePhone(phone) !== existing.phone_normalized) {
      return { unauthorized: true };
    }

    const now = new Date().toISOString();
    const attendingInt = input.attending ? 1 : 0;
    const guestsCount = attendingInt ? input.guestsCount : 0;
    const session = attendingInt ? input.session : null;
    const transportMode = attendingInt ? input.transportMode : null;

    updateByCodeStmt.run(
      input.fullName,
      input.phone.trim(),
      input.email || null,
      attendingInt,
      session,
      guestsCount,
      transportMode,
      input.dietaryNotes || null,
      input.wishes === undefined ? existing.wishes : input.wishes || null,
      now,
      existing.confirmation_code
    );

    const updated = findByCodeStmt.get(existing.confirmation_code);
    return { rsvp: sanitizePublicRsvp(updated) };
  }

  function lookupRsvp(query, phoneVerification) {
    const trimmed = String(query || '').trim();
    if (!trimmed) return null;

    let row = findByCodeStmt.get(trimmed);
    if (!row) {
      const phoneNorm = normalizePhone(trimmed);
      if (phoneNorm.length >= 8) {
        row = findByPhoneStmt.get(phoneNorm);
      }
    }
    if (!row) return null;

    const verified =
      phoneVerification && normalizePhone(phoneVerification) === row.phone_normalized;

    if (verified) {
      return { verified: true, rsvp: sanitizePublicRsvp(row) };
    }
    return {
      verified: false,
      confirmationCode: row.confirmation_code,
      fullName: row.full_name,
      attending: Boolean(row.attending),
      session: row.session,
      guestsCount: row.guests_count,
    };
  }

  function getPublicWishes(limit = 40) {
    return db
      .prepare(`
        SELECT id, full_name, attending, wishes, created_at
        FROM rsvps
        WHERE show_wish = 1 AND wishes IS NOT NULL AND TRIM(wishes) != ''
        ORDER BY id DESC
        LIMIT ?
      `)
      .all(limit)
      .map((row) => ({
        id: row.id,
        fullName: row.full_name,
        attending: Boolean(row.attending),
        wishes: row.wishes,
        createdAt: row.created_at,
      }));
  }

  function getAdminSummaryAndList({ search = '', attending = 'all', session = 'all' } = {}) {
    const allRows = db.prepare('SELECT * FROM rsvps ORDER BY updated_at DESC, id DESC').all();

    const stats = {
      totalResponses: allRows.length,
      attendingResponses: 0,
      declinedResponses: 0,
      totalGuestsPax: 0,
      session1Pax: 0,
      session2Pax: 0,
      shuttlePax: 0,
      ehailingPax: 0,
    };

    for (const r of allRows) {
      if (r.attending === 1) {
        stats.attendingResponses += 1;
        stats.totalGuestsPax += r.guests_count;
        if (r.session === 'session_1') stats.session1Pax += r.guests_count;
        if (r.session === 'session_2') stats.session2Pax += r.guests_count;
        if (r.transport_mode === 'shuttle' || r.transport_mode === 'dropoff_shuttle') {
          stats.shuttlePax += r.guests_count;
        }
        if (r.transport_mode === 'ehailing') {
          stats.ehailingPax += r.guests_count;
        }
      } else {
        stats.declinedResponses += 1;
      }
    }

    const q = search.trim().toLowerCase();
    const filtered = allRows.filter((r) => {
      if (attending === 'yes' && r.attending !== 1) return false;
      if (attending === 'no' && r.attending !== 0) return false;
      if (session !== 'all' && r.session !== session) return false;
      if (q) {
        const hay = `${r.full_name} ${r.phone_display} ${r.confirmation_code} ${r.email || ''} ${r.dietary_notes || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return {
      stats,
      rsvps: filtered.map((r) => ({
        id: r.id,
        confirmationCode: r.confirmation_code,
        fullName: r.full_name,
        phone: r.phone_display,
        email: r.email || '',
        attending: Boolean(r.attending),
        session: r.session,
        guestsCount: r.guests_count,
        transportMode: r.transport_mode,
        dietaryNotes: r.dietary_notes || '',
        wishes: r.wishes || '',
        showWish: Boolean(r.show_wish),
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
    };
  }

  function setWishVisibility(id, show) {
    const res = db
      .prepare('UPDATE rsvps SET show_wish = ? WHERE id = ?')
      .run(show ? 1 : 0, id);
    return res.changes > 0;
  }

  function deleteRsvp(id) {
    const res = db.prepare('DELETE FROM rsvps WHERE id = ?').run(id);
    return res.changes > 0;
  }

  return {
    db,
    createRsvp,
    updateRsvp,
    lookupRsvp,
    getPublicWishes,
    getAdminSummaryAndList,
    setWishVisibility,
    deleteRsvp,
  };
}

function sanitizePublicRsvp(row) {
  return {
    confirmationCode: row.confirmation_code,
    fullName: row.full_name,
    phone: row.phone_display,
    email: row.email || '',
    attending: Boolean(row.attending),
    session: row.session,
    guestsCount: row.guests_count,
    transportMode: row.transport_mode,
    dietaryNotes: row.dietary_notes || '',
    wishes: row.wishes || '',
    updatedAt: row.updated_at,
  };
}
