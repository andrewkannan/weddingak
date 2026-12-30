# Andrew Kannan & Kenisha Mary Asudasan — Wedding E-Card

A responsive, production-ready wedding e-card web application built with Node.js, Express, and SQLite (`node:sqlite`), tailored for mobile guests and ready to host on **Railway**.

## Features

- **Cinematic envelope intro:** a 3D envelope with a sage wax seal. Tapping the seal opens the flap, slides the letter out, and fades into the site.
- **Personalised invitations:** `/?to=Uncle%20David` greets the guest by name on the envelope and in the invitation, pre-fills their RSVP name, and personalises the WhatsApp/Facebook link-preview title. Links are generated in the admin portal (with a one-tap WhatsApp share).
- **Background music:** "A Thousand Years" (piano & cello), streamed from `public/assets/music.m4a` (audio extracted from the source video and compressed to ~3 MB AAC). It starts when the seal is opened, loops, has a floating toggle, pauses when the tab is hidden, works with lock-screen controls, and remembers when a guest mutes it.
- **Motion design:** the couple's names are written in with an ink effect, the hero art is revealed inside an arch, doves fly across the hero, petals and gold dust drift, sections fade up gently as you scroll, and petal confetti bursts on RSVP. Scroll-linked motion (hero art drift, route line, progress bar) uses CSS scroll-driven animations so it runs on the compositor and never lags behind native scrolling; browsers without support simply show the static version. All of it respects `prefers-reduced-motion`.
- **Venue artwork:** watercolour illustrations of De Romance (poolside arched walls, the round pool platform, the white villa and lawn reception at dusk), based on photos of the real venue.
- **Sections:** Hero (date, time, venue), Invitation message, Venue, Parking & Shuttle (drop-off → Metro Parking with Touch 'n Go → white Toyota Vellfire shuttle for RSVP 1: 5:00–7:00 PM and RSVP 2: 7:30–10:30 PM), RSVP, Need a Hand? contacts, QR & share.
- **RSVP (name, phone, pax):** gives a confirmation code (`AK-XXXXXX`) and an **RSVP card** that can be saved as a PNG (share sheet on mobile, download on desktop). Guests can look up and edit their RSVP. (Wishes are no longer collected; any wishes submitted earlier are kept and remain visible in the couple's portal.)
- **Couple's portal (`/admin`):** password-protected. Shows RSVP & pax totals, search, wish moderation, delete, CSV export and the personalised link generator.
- **Share previews:** Open Graph image/title for WhatsApp, Facebook and Telegram link previews.

## Local Development

```bash
npm install
npm start
```

Open `http://localhost:3000` for the e-card and `http://localhost:3000/admin` for the couple's portal.

Run tests:
```bash
npm test
```

## Deploying to Railway

1. Push this repository to GitHub (or deploy directly with `railway up`).
2. Create a new project in [Railway](https://railway.app) from your repo.
3. **Add a Persistent Volume** (so RSVPs are preserved across redeploys):
   - In your Railway service settings, add a **Volume** mounted at `/data`.
4. **Set Environment Variables** in Railway:
   - `NODE_ENV=production`
   - `DATABASE_PATH=/data/wedding.db`
   - `ADMIN_PASSWORD=<your-strong-password>`
   - `SESSION_SECRET=<random-long-secret-string>`
5. Railway will automatically detect `railway.json`, run `npm start`, and verify `/health`.
