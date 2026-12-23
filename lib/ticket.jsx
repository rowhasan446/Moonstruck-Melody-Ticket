import { ImageResponse } from 'next/og';
import { promises as fs } from 'fs';
import path from 'path';
import QRCode from 'qrcode';
import sharp from 'sharp';
import { PDFDocument } from 'pdf-lib';
import { EVENT, priceFor, taka } from './config';
import { guestName, kindOf, plural, ticketId } from './order';
import { ticketCode } from './auth';

const asset = (f) => fs.readFile(path.join(process.cwd(), 'assets', f));
const font = async (name, file, weight, style = 'normal') => ({ name, weight, style, data: await asset(`fonts/${file}`) });
let ready;
const load = () => (ready ||= Promise.all([
  asset('ticket-singer.jpg'), asset('logo.png'),
  Promise.all([
    font('Cinzel', 'cinzel-latin-500-normal.woff', 500),
    font('Hind', 'hind-siliguri-latin-400-normal.woff', 400),
    font('Hind', 'hind-siliguri-latin-600-normal.woff', 600),
    font('HindExt', 'hind-siliguri-latin-ext-600-normal.woff', 600),
    font('Tiro', 'tiro-bangla-latin-400-italic.woff', 400, 'italic'),
  ]),
]).catch((e) => { ready = null; throw e; }));

const column = { display: 'flex', flexDirection: 'column' };
const label = { fontSize: 22, color: '#d3a9a0' };
const value = { fontSize: 30, fontWeight: 600, color: '#fdf0dc', marginTop: 2 };
const nameSize = (s, big) => (s.length > 44 ? big * 0.6 : s.length > 24 ? big * 0.73 : big);

const Photo = ({ singer }) => (
  <div style={{ display: 'flex', position: 'relative', width: 504, height: 710 }}>
    <img src={`data:image/jpeg;base64,${singer.toString('base64')}`} width={504} height={710} />
    <div style={{ position: 'absolute', top: 0, right: 0, width: 200, height: 710, background: 'linear-gradient(90deg, rgba(36,8,43,0), #24082b)' }} />
  </div>
);
const Title = ({ size = 66 }) => (
  <div style={column}>
    <div style={{ fontFamily: 'Cinzel', fontSize: size, lineHeight: 1.05, color: '#fdf0dc' }}>MOONSTRUCK</div>
    <div style={{ fontFamily: 'Cinzel', fontSize: size, lineHeight: 1.05, color: '#eebe70' }}>MELODY</div>
    <div style={{ fontFamily: 'Tiro', fontStyle: 'italic', fontSize: size * 0.424, marginTop: 14, color: '#f3d9c4' }}>{`An evening of classical music with ${EVENT.artist}`}</div>
  </div>
);
// JPEG keeps a 15-ticket PDF small enough to email; full colour detail keeps the QR crisp.
async function draw(node, width, fonts) {
  const img = new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', background: '#24082b', fontFamily: 'Hind, HindExt', color: '#fdf0dc' }}>{node}</div>,
    { width, height: 710, fonts },
  );
  return sharp(Buffer.from(await img.arrayBuffer())).flatten({ background: '#24082b' }).jpeg({ quality: 88, chromaSubsampling: '4:4:4' }).toBuffer();
}

// One guest's ticket.
export async function renderTicket(order, guest, origin) {
  const [singer, logo, fonts] = await load();
  const base = process.env.NEXT_PUBLIC_SITE_URL || origin;
  const qr = await QRCode.toDataURL(`${base}/admin/check-in?code=${encodeURIComponent(ticketCode(order.registrationId, guest.no))}`, {
    margin: 0, width: 520, errorCorrectionLevel: 'M', color: { dark: '#24082b', light: '#fdf0dc' },
  });
  const name = guestName(order, guest);
  return draw(<>
    <Photo singer={singer} />
    <div style={{ ...column, width: 716, padding: '58px 40px 50px 24px', justifyContent: 'space-between' }}>
      <Title />
      <div style={column}>
        <div style={label}>Guest</div>
        <div style={{ ...value, fontSize: nameSize(name, 44), lineHeight: 1.15 }}>{name}</div>
      </div>
      <div style={{ display: 'flex' }}>
        <div style={{ ...column, width: 270 }}><div style={{ ...label, fontSize: 20 }}>{EVENT.dateLong}</div><div style={value}>{EVENT.time}</div></div>
        <div style={{ ...column, width: 390 }}><div style={{ ...label, fontSize: 20 }}>{EVENT.venueLine}</div><div style={value}>{EVENT.venue}</div></div>
      </div>
    </div>
    <div style={{ ...column, alignItems: 'center', justifyContent: 'space-between', width: 380, padding: '40px 0 38px', background: '#fdf0dc', color: '#24082b', borderLeft: '5px dashed #24082b' }}>
      <img src={`data:image/png;base64,${logo.toString('base64')}`} height={150} width={138} />
      <img src={qr} width={260} height={260} />
      <div style={{ ...column, alignItems: 'center' }}>
        <div style={{ fontFamily: 'Cinzel', fontSize: 50, color: '#9c1238' }}>{ticketId(order, guest)}</div>
        <div style={{ fontSize: 23 }}>{kindOf(guest)}</div>
        <div style={{ fontSize: 23, fontWeight: 600 }}>{taka(priceFor(guest.isStudent))}</div>
      </div>
    </div>
  </>, 1600, fonts);
}

// Every ticket in the order, one per page.
export async function renderPdf(order, origin) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${EVENT.title}: ${order.registrationId}`);
  pdf.setAuthor(EVENT.presenter);
  for (const guest of order.guests) {
    const width = 842, height = (width * 710) / 1600; // the width of A4 on its side
    pdf.addPage([width, height]).drawImage(await pdf.embedJpg(await renderTicket(order, guest, origin)), { x: 0, y: 0, width, height });
  }
  return Buffer.from(await pdf.save());
}

// Picture at the top of the email. It has no QR code, so nobody mistakes it for a ticket.
export async function renderBanner(order) {
  const [singer, , fonts] = await load();
  const many = order.guests.length > 1;
  const line = `${many ? `${plural(order.guests.length)} for ` : ''}${order.name}`;
  return draw(<>
    <Photo singer={singer} />
    <div style={{ ...column, width: 1096, padding: '64px 40px 60px 40px', justifyContent: 'space-between' }}>
      <Title size={98} />
      <div style={column}>
        <div style={{ ...label, fontSize: 36 }}>{`${many ? 'Order' : 'Ticket'} ${order.registrationId}`}</div>
        <div style={{ ...value, fontSize: nameSize(line, 62), lineHeight: 1.15 }}>{line}</div>
      </div>
    </div>
  </>, 1600, fonts);
}
