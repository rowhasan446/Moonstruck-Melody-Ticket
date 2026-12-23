// An order has one buyer and 1 to 15 guests; every guest holds one ticket.
// Shared by the form, the admin panel and the server.
import { priceFor } from './config';

export const MAX_TICKETS = 15;
export const orderAmount = (guests) => guests.reduce((n, g) => n + priceFor(g.isStudent), 0);
export const plural = (n) => `${n} ticket${n === 1 ? '' : 's'}`;
export const kindOf = (g) => (g.isStudent ? 'Student ticket' : 'General ticket');

// MM-001 for a single ticket, MM-001-1, MM-001-2 and so on for a group.
// Numbers belong to the guest, so removing one never renumbers the rest.
export const ticketId = (order, guest) => (order.guests.length === 1 && guest.no === 1 ? order.registrationId : `${order.registrationId}-${guest.no}`);
export const guestName = (order, guest) => guest.name || `Guest of ${order.name}`;

export function mix(guests) {
  if (guests.length === 1) return kindOf(guests[0]);
  const s = guests.filter((g) => g.isStudent).length, n = guests.length - s;
  return [n && `${n} general`, s && `${s} student`].filter(Boolean).join(', ');
}

// Registrations saved before group orders existed hold their one guest at the top level.
export function upgrade(r) {
  if (!r || r.guests) return r;
  const { isStudent, universityId = '', universityName = '', checkedInAt = null, ...rest } = r;
  return { ...rest, quantity: 1, guests: [{ no: 1, name: r.name, isStudent: !!isStudent, universityId, universityName, checkedInAt }] };
}
