# Moonstruck Melody: ticket registration

Next.js (JSX), MongoDB Atlas, bKash (manual verification), email tickets.

    npm install
    npm run dev        # http://localhost:3000, admin at /admin

## Before going live

Settings live in `.env.local` (see `.env.example`). Restart the server after changing them.

1. **MongoDB Atlas**: set `MONGODB_URI`. In Atlas, allow your host under Network Access. Collections, indexes and the MM-001 counter are created automatically. Without it, development saves to `.data/dev-db.json` and production refuses registrations.
2. **Email**: for Gmail, turn on 2-Step Verification, create an App Password, and set `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS` and `MAIL_FROM`.
3. **Site address**: set `NEXT_PUBLIC_SITE_URL` before approving anyone. Ticket QR codes contain it.
4. **Admin**: `ADMIN_PASSWORD` was generated for you; change it if you like. Keep `AUTH_SECRET` the same everywhere, because it signs the tickets.
5. **bKash QR**: the generated QR holds only the number. To use the official one, save it from the bKash app as `public/bkash-qr.png`; it is picked up automatically.
6. **Map**: already set. To change the pin, replace `mapEmbed` in `lib/config.js`.

Set the same variables on your host (for example Vercel) and rebuild.

## Where things are

- `lib/config.js`: event details, prices, bKash number
- `components/`: loader, hero, tanpura strings, registration form
- `components/admin/`: admin panel and door check-in
- `lib/ticket.jsx`, `lib/mail.js`: ticket image and email
- `design-source/`: supplied artwork and the script that prepares it

## Group orders

- One buyer, 1 to 15 guests (`MAX_TICKETS` in `lib/order.js`), one payment, one email with a PDF holding a page per guest.
- A single ticket is numbered `MM-001`; a group uses `MM-001-1`, `MM-001-2` and so on. Each QR code checks in one guest.
- The seat limit counts tickets, not orders. The admin panel can correct or remove guests, but not add them, because extra tickets need their own payment.
- Registrations saved before group orders existed are read as one-ticket orders (`upgrade` in `lib/order.js`).
