import nodemailer from 'nodemailer';
import { EVENT, priceFor, taka } from './config';
import { guestName, plural, ticketId } from './order';
import { renderBanner, renderPdf } from './ticket';

export const mailReady = () => Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const bannerCid = (order) => `banner-${order.registrationId.toLowerCase()}@moonstruck-melody`;

export function ticketEmail(order) {
  const n = order.guests.length, many = n > 1, students = order.guests.filter((g) => g.isStudent).length;
  const guests = order.guests.map((g) => [ticketId(order, g), guestName(order, g), g.isStudent ? 'Student' : 'General', taka(priceFor(g.isStudent))]);
  const rows = [
    [many ? 'Order number' : 'Registration number', order.registrationId],
    ...(many ? [] : [['Ticket', `${students ? 'Student ticket' : 'General ticket'}, ${taka(order.amount)}`]]),
    ['Date and time', `${EVENT.dateLong}, ${EVENT.time}`], ['Venue', `${EVENT.venue}, ${EVENT.venueLine}`],
  ];
  const verified = (b) => (many
    ? `Your payment has been verified and your ${b(plural(n))} for ${b(EVENT.title)}, an evening of classical music with ${EVENT.artist}, are confirmed.`
    : `Your payment has been verified and your place at ${b(EVENT.title)}, an evening of classical music with ${EVENT.artist}, is confirmed.`);
  const notes = [
    many
      ? `All ${n} tickets are in the attached PDF, one on each page. Every guest has their own QR code, so you may arrive separately. Simply forward the PDF or share each page with the right guest.`
      : 'Your ticket is in the attached PDF. Please show it at the entrance, on your phone or in print.',
    'Each ticket is for one guest and can be scanned once.',
    students && (many ? 'Guests with a student ticket should also carry their valid university ID card. It will be checked at the entrance.'
      : 'As this is a student ticket, please also carry your valid university ID card. It will be checked at the entrance.'),
    many ? 'We look forward to welcoming you all.' : 'We look forward to welcoming you.',
  ].filter(Boolean);

  const text = [
    `Dear ${order.name},`, verified((s) => s), rows.map(([a, b]) => `${a}: ${b}`).join('\n'),
    many && `Your guests\n${guests.map((g) => g.join(', ')).join('\n')}\nTotal paid: ${taka(order.amount)}`,
    ...notes, `Warm regards,\n${EVENT.presenter}`,
  ].filter(Boolean).join('\n\n');

  const p = 'margin:0 0 16px;font:16px/1.65 Georgia,serif;color:#3d2030';
  const td = 'padding:10px 10px 10px 0;border-bottom:1px solid #dcc3a4;font:14px/1.45 Arial,sans-serif;color:#24082b;vertical-align:top;';
  const table = (inner) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 22px;border-top:1px solid #dcc3a4">${inner}</table>`;
  const guestTable = many ? `<p style="margin:0 0 8px;font:bold 18px/1.4 Georgia,serif;color:#9c1238">Your guests</p>${table(`${guests.map(([id, name, kind, price]) => `
<tr><td style="${td}color:#7b3103;white-space:nowrap">${id}</td><td style="${td}font-weight:bold">${esc(name)}</td><td style="${td}">${kind}</td><td class="end" align="right" style="${td}padding-right:0;white-space:nowrap">${price}</td></tr>`).join('')}
<tr><td colspan="3" style="${td}border:0;font-weight:bold">Total paid</td><td class="end" align="right" style="${td}border:0;padding-right:0;font-weight:bold;white-space:nowrap">${taka(order.amount)}</td></tr>`)}` : '';
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
@media (max-width:480px){.out{padding:0!important}.in{padding:26px 18px!important}.lab{width:92px!important}.in td{padding-right:7px!important}.in td.end{padding-right:0!important}}
</style></head><body class="out" style="margin:0;background:#24082b;padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="640" cellpadding="0" cellspacing="0" style="max-width:640px;width:100%;background:#fdf0dc">
<tr><td bgcolor="#24082b" align="center" style="background:#24082b;color:#eebe70;font:24px/1.5 Georgia,serif;text-align:center"><img src="cid:${bannerCid(order)}" width="640" alt="${EVENT.title}" style="display:block;width:100%;height:auto;border:0;color:#eebe70;font:24px/1.5 Georgia,serif;text-align:center"></td></tr>
<tr><td class="in" style="padding:34px 32px 30px">
<p style="${p}">Dear ${esc(order.name)},</p>
<p style="${p}">${verified((s) => `<strong>${s}</strong>`)}</p>
${table(rows.map(([a, b]) => `
<tr><td class="lab" style="${td}color:#7b3103;width:150px">${a}</td><td style="${td}font-weight:bold">${esc(b)}</td></tr>`).join(''))}
${guestTable}
${notes.map((t) => `<p style="${p}">${t}</p>`).join('\n')}
<p style="${p};margin:0">Warm regards,<br>${EVENT.presenter}</p>
</td></tr></table></td></tr></table></body></html>`;
  return { subject: `Your ${many ? plural(n) : 'ticket'} for ${EVENT.title} (${order.registrationId})`, text, html };
}

export async function sendTickets(order, origin) {
  const port = Number(process.env.SMTP_PORT || 465);
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST, port, secure: port === 465, connectionTimeout: 15000,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  const [banner, pdf] = await Promise.all([renderBanner(order), renderPdf(order, origin)]);
  await transport.sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER, to: { name: order.name, address: order.email }, ...ticketEmail(order),
    attachments: [
      { filename: `Moonstruck-Melody-${order.registrationId}.pdf`, content: pdf, contentType: 'application/pdf' },
      // Must stay "inline": Gmail may not show it in the message otherwise.
      { filename: 'banner.jpg', content: banner, contentType: 'image/jpeg', cid: bannerCid(order), contentDisposition: 'inline' },
    ],
  });
}
