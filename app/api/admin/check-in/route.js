import { NextResponse } from 'next/server';
import { adminRoute, readTicketCode } from '@/lib/auth';
import { store } from '@/lib/store';
import { guestName, ticketId } from '@/lib/order';

export const dynamic = 'force-dynamic';
async function find(code) {
  const t = readTicketCode(code);
  if (t.signed && !t.genuine) return { error: 'This ticket code is not genuine.' };
  const item = await store().get(t.id);
  if (!item) return { error: `No registration found for “${t.full}”.` };
  // An order number alone points at its only guest, or at nobody in particular in a group.
  const no = t.no ?? (item.guests.length === 1 ? item.guests[0].no : null);
  if (no && !item.guests.some((g) => g.no === no)) return { error: `${t.full} is no longer part of this order.` };
  return { item, no, scanned: t.genuine };
}
export const GET = adminRoute(async (req) => {
  const r = await find(new URL(req.url).searchParams.get('code'));
  return NextResponse.json(r, { status: r.error ? 404 : 200 });
});
export const POST = adminRoute(async (req) => {
  const r = await find((await req.json()).code);
  if (r.error) return NextResponse.json(r, { status: 404 });
  const guest = r.item.guests.find((g) => g.no === r.no);
  if (!guest) return NextResponse.json({ error: 'Choose which guest to check in.' }, { status: 422 });
  const item = await store().checkIn(r.item.registrationId, guest.no, new Date().toISOString(), `${ticketId(r.item, guest)} checked in (${guestName(r.item, guest)})`);
  if (!item) return NextResponse.json({ error: 'Entry refused: this ticket is already used or is not approved.' }, { status: 409 });
  return NextResponse.json({ item, no: guest.no });
});
