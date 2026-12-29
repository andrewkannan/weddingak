# Andrew Kannan & Kenisha Mary Asudasan — Wedding E-Card

A responsive, production-ready wedding e-card web application built with Node.js, Express, and SQLite (`node:sqlite`), tailored for mobile guests and ready to host on **Railway**.

## Features

- **Digital Wedding Card:** Faithful to the printed invitation design with live countdown to **Saturday, 27 February 2027 at 6:00 PM**, **Add to Calendar (`.ics`)**, **Share Invitation**, and a **View Print Cards** modal.
- **Directions, Parking & Shuttle Guide (English):**
  - Venue directions for **De Romance** (Google Maps & Waze)
  - Driver drop-off courtesy notice
  - **Metro Parking** Google Maps link & Touch 'n Go payment notice
  - Complimentary **White Toyota Vellfire (`PS395`)** shuttle schedule for **Session 1 (5:00 PM – 7:00 PM)** and **Session 2 (7:30 PM – 10:30 PM)**
- **Interactive RSVP & Lookup:** Guests can submit their attendance, preferred session, guest count, transport mode, dietary notes, and wishes, receive a confirmation code (`AK-XXXX`), and update their RSVP later.
- **Live Guestbook / Wishes Wall:** Displays warm wishes submitted by guests.
- **Dynamic QR Code:** `/api/qr` generates an SVG QR code pointing to your live hosted URL.
- **Couple's Admin Portal (`/admin`):** Password-protected dashboard showing total pax, Session 1 vs Session 2 counts, shuttle headcount, search/filters, wish moderation, and one-click CSV export.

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
