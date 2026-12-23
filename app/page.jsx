import { existsSync } from 'fs';
import path from 'path';
import QRCode from 'qrcode';
import Loader from '@/components/Loader';
import Hero from '@/components/Hero';
import Strings from '@/components/Strings';
import Registration from '@/components/Registration';
import Reveal from '@/components/Reveal';
import { BKASH, EVENT } from '@/lib/config';

export const dynamic = 'force-dynamic';

// An official QR saved from the bKash app (public/bkash-qr.png) wins over the generated one.
async function bkashQr() {
  const file = ['bkash-qr.png', 'bkash-qr.jpg', 'bkash-qr.svg'].find((f) => existsSync(path.join(process.cwd(), 'public', f)));
  if (file) return `/${file}`;
  const svg = await QRCode.toString(BKASH.number, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#24082b', light: '#ffffff' } });
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

export default async function Home() {
  const qr = await bkashQr();
  return (
    <>
      <Loader />
      <Reveal />
      <svg width="0" height="0" className="defs" aria-hidden="true">
        <clipPath id="arch" clipPathUnits="objectBoundingBox">
          <path transform="scale(.01 .008)" d="M0 125V46A8 8 0 0 1 4 34A9 9 0 0 1 13 22A9 9 0 0 1 26 12A9 9 0 0 1 40 6Q46 5 50 0Q54 5 60 6A9 9 0 0 1 74 12A9 9 0 0 1 87 22A9 9 0 0 1 96 34A8 8 0 0 1 100 46V125Z" />
        </clipPath>
      </svg>

      <header className="top">
        <a href="#main" className="top-logo"><img src="/art/logo-night.webp" width="66" height="72" alt="Guru Greeho" /></a>
        <nav aria-label="Main">
          <a href="#evening">The evening</a>
          <a href="#venue">Venue</a>
          <a href="#reserve" className="top-cta">Reserve a seat</a>
        </nav>
      </header>

      <main id="main">
        <Hero />
        <Strings />

        <section className="evening wrap" id="evening">
          <figure className="evening-photo" data-reveal="arch">
            <div className="arch-rim"><div className="arch-cut"><img src="/art/singer-marigold.webp" width="1146" height="891" alt="Priyanka Gope singing in a marigold and crimson sari, lamplit pavilions behind" loading="lazy" /></div></div>
          </figure>
          <div className="evening-text" data-reveal>
            <h2>One line of poetry, sung until it means everything.</h2>
            <p>Classical singing is an intimate art. A singer takes a single phrase of longing and returns to it again and again, bending a note here, holding a breath there, until the words open up.</p>
            <p>For one winter evening, {EVENT.presenter} brings that intimacy to the Faculty of Fine Arts, with {EVENT.artist} on stage and the night outside.</p>
            <dl className="facts">
              <div><dt>When</dt><dd>{EVENT.dateLong}<br />{EVENT.time}</dd></div>
              <div><dt>Where</dt><dd>{EVENT.venue}<br />{EVENT.venueLine}</dd></div>
            </dl>
          </div>
        </section>

        <Registration qr={qr} />

        <section className="venue" id="venue">
          <img className="venue-palace" src="/art/palace.webp" alt="" loading="lazy" />
          <div className="wrap venue-grid">
            <div data-reveal>
              <h2>{EVENT.venue}</h2>
              <p>{EVENT.venueLine}</p>
              <p className="venue-when">{EVENT.dateLong}, {EVENT.time}</p>
              <a className="link" href={EVENT.mapsLink} target="_blank" rel="noopener noreferrer">Get directions</a>
            </div>
            <div className="map" data-reveal>
              <iframe src={EVENT.mapEmbed} title={`Map to ${EVENT.venueLine}`} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
            </div>
          </div>
        </section>
      </main>

      <footer className="foot">
        <img src="/art/logo-night.webp" width="150" height="163" alt="Guru Greeho" loading="lazy" />
        <p>{EVENT.title} is presented by {EVENT.presenter}.</p>
        <a className="link" href="#reserve">Reserve a seat</a>
        <p className="credit">Developed and Maintained By Rownak Hasan</p>
        <a className="admin-link" href="/admin">Admin</a>
      </footer>
    </>
  );
}
