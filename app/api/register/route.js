import { NextResponse } from 'next/server';
import { normalise, validate } from '@/lib/validate';
import { availability, store } from '@/lib/store';
import { limited } from '@/lib/auth';
import { MAX_TICKETS, orderAmount } from '@/lib/order';

export const dynamic = 'force-dynamic';

// Asked just before the payment window opens, so nobody pays for a closed event.
export async function GET(req) {
  const count = Math.min(MAX_TICKETS, Math.max(1, Number.parseInt(new URL(req.url).searchParams.get('tickets'), 10) || 1));
  try { return NextResponse.json(await availability(count)); }
  catch (e) { console.error('[register]', e); return NextResponse.json({ open: false, reason: 'unavailable' }, { status: 503 }); }
}

export async function POST(req) {
  // Generous, because a whole campus can share one address.
  if (limited(req, 'register', 40, 10)) return NextResponse.json({ error: 'Too many attempts from this network. Please wait a few minutes and try again.' }, { status: 429 });
  let body;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'The form could not be read. Please try again.' }, { status: 400 }); }
  const data = normalise(body || {});
  const errors = validate(data);
  if (Object.keys(errors).length) return NextResponse.json({ error: 'Please check the highlighted fields.', errors }, { status: 422 });
  try {
    // Someone submitting now has already paid. Record them even if registration
    // closed in the meantime, and let the admin decide.
    const { open } = await availability(data.guests.length);
    const now = new Date().toISOString();
    const reg = await store().create({
      ...data, guests: data.guests.map((g) => ({ ...g, checkedInAt: null })), quantity: data.guests.length,
      amount: orderAmount(data.guests), status: 'pending', late: !open,
      emailStatus: 'not_sent', emailSentAt: null, note: '',
      createdAt: now, updatedAt: now, history: [{ at: now, action: 'Registered' }],
    });
    return NextResponse.json({ registrationId: reg.registrationId, name: reg.name, email: reg.email, quantity: reg.quantity }, { status: 201 });
  } catch (e) {
    if (e.message === 'DUPLICATE_TRX') {
      const msg = 'This transaction ID has already been registered. Please check it against your bKash message.';
      return NextResponse.json({ error: msg, errors: { trxId: msg } }, { status: 409 });
    }
    console.error('[register]', e);
    return NextResponse.json({ error: 'We could not save your registration. Your details are still here, so please try again in a moment. You do not need to pay again.' }, { status: 500 });
  }
}
