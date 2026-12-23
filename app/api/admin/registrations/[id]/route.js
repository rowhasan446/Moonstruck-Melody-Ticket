import { NextResponse } from 'next/server';
import { adminRoute } from '@/lib/auth';
import { store } from '@/lib/store';
import { mailReady, sendTickets } from '@/lib/mail';
import { normalise, validate } from '@/lib/validate';
import { orderAmount, plural, ticketId } from '@/lib/order';

export const maxDuration = 60;
const fail = (error, status = 422, extra) => NextResponse.json({ error, ...extra }, { status });

async function emailTicket(reg, req) {
  const s = store(), id = reg.registrationId;
  if (!mailReady()) return { item: await s.update(id, { emailStatus: 'not_configured' }), warning: 'Approved, but no email was sent because email is not set up yet.' };
  try {
    await sendTickets(reg, new URL(req.url).origin);
    return { item: await s.update(id, { emailStatus: 'sent', emailSentAt: new Date().toISOString() }, `${reg.quantity > 1 ? plural(reg.quantity) : 'Ticket'} emailed to ${reg.email}`) };
  } catch (e) {
    console.error('[mail]', e);
    return { item: await s.update(id, { emailStatus: 'failed' }, 'Ticket email failed'), warning: `The ticket email to ${reg.email} failed (${e.code || e.message}). Use “Send ticket again” to retry.` };
  }
}

export const PATCH = adminRoute(async (req, { params }) => {
  const { id } = await params;
  const b = await req.json();
  const s = store();
  const reg = await s.get(id);
  if (!reg) return fail('This registration no longer exists.', 404);

  if (b.action === 'approve') {
    // Conditional, so a double click cannot approve or email twice.
    const done = await s.update(id, { status: 'approved' }, 'Approved', { status: reg.status === 'approved' ? 'pending' : reg.status });
    if (!done) return fail('This registration is already approved.', 409);
    return NextResponse.json(await emailTicket(done, req));
  }
  if (b.action === 'resend') {
    if (reg.status !== 'approved') return fail('Approve the registration before sending its ticket.', 409);
    return NextResponse.json(await emailTicket(reg, req));
  }
  if (b.action === 'reject' || b.action === 'pending') {
    const status = b.action === 'reject' ? 'rejected' : 'pending';
    return NextResponse.json({ item: await s.update(id, { status }, status === 'rejected' ? 'Rejected' : 'Moved back to pending') });
  }
  if (b.action === 'undo-check-in') {
    const g = reg.guests.find((x) => x.no === b.no);
    if (!g) return fail('That guest is no longer in this order.', 404);
    return NextResponse.json({ item: await s.checkIn(id, g.no, null, `Check-in undone for ${ticketId(reg, g)}`) });
  }
  if (b.action === 'note') return NextResponse.json({ item: await s.update(id, { note: String(b.note || '').slice(0, 1000) }) });
  if (b.action === 'edit') {
    // Guests keep their ticket number. They can be corrected or removed here, not added,
    // because every extra ticket needs its own payment.
    const kept = (Array.isArray(b.fields?.guests) ? b.fields.guests : reg.guests).filter((g) => reg.guests.some((x) => x.no === g?.no));
    if (new Set(kept.map((g) => g.no)).size !== kept.length) return fail('The guest list could not be read. Please reload and try again.');
    if (reg.guests.some((x) => x.checkedInAt && !kept.some((g) => g.no === x.no))) return fail('A guest who has already checked in cannot be removed.');
    const { guests: list, ...buyer } = normalise({ ...reg, ...b.fields, guests: kept });
    const errors = validate({ ...buyer, guests: list });
    if (Object.keys(errors).length) return fail('Please check the highlighted fields.', 422, { errors });
    const guests = list.map((g, i) => ({ ...g, no: kept[i].no, checkedInAt: reg.guests.find((x) => x.no === kept[i].no).checkedInAt }));
    const names = { name: 'buyer name', phone: 'phone', email: 'email', trxId: 'transaction ID' };
    const changed = Object.keys(names).filter((k) => buyer[k] !== reg[k]).map((k) => names[k]);
    const row = (g) => JSON.stringify([g.no, g.name, g.isStudent, g.universityId, g.universityName]);
    if (guests.map(row).join() !== reg.guests.map(row).join()) changed.push(guests.length < reg.guests.length ? `guests (now ${plural(guests.length)})` : 'guest details');
    if (!changed.length) return NextResponse.json({ item: reg });
    // Applies only to the version we read, so it cannot undo a check-in made meanwhile.
    const item = await s.update(id, { ...buyer, guests, quantity: guests.length, amount: orderAmount(guests) }, `Edited ${changed.join(', ')}`, { updatedAt: reg.updatedAt });
    return item ? NextResponse.json({ item }) : fail('This order changed while you were editing. Please try again.', 409);
  }
  return fail('Unknown action.', 400);
});

export const DELETE = adminRoute(async (_req, { params }) => {
  const { id } = await params;
  return (await store().remove(id)) ? NextResponse.json({ ok: true }) : fail('This registration no longer exists.', 404);
});
