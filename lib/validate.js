import { MAX_TICKETS } from './order';

// Shared by the form (instant feedback) and the API (the real check).
const clean = (v, max) => String(v ?? '').normalize('NFC').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

export function normalisePhone(v) {
  const d = String(v ?? '').replace(/[^\d]/g, '').replace(/^00/, '');
  if (/^8801[3-9]\d{8}$/.test(d)) return d.slice(2);
  if (/^1[3-9]\d{8}$/.test(d)) return `0${d}`;
  return d.slice(0, 20);
}
export const normaliseTrx = (v) => String(v ?? '').replace(/\s/g, '').toUpperCase().slice(0, 40);

const bool = (v) => (v === true || v === false ? v : null);

export function normalise(input = {}) {
  const list = Array.isArray(input.guests) ? input.guests.slice(0, MAX_TICKETS + 1) : [];
  const name = clean(input.name, 80);
  return {
    name,
    phone: normalisePhone(input.phone),
    email: clean(input.email, 160).toLowerCase(),
    trxId: normaliseTrx(input.trxId),
    guests: list.map((g, i) => {
      const isStudent = bool(g?.isStudent);
      return {
        no: i + 1,
        // A single ticket falls back to the buyer's name; in a group a blank stays blank.
        name: clean(g?.name, 80) || (list.length === 1 ? name : ''),
        isStudent,
        universityId: isStudent ? clean(g?.universityId, 40) : '',
        universityName: isStudent ? clean(g?.universityName, 120) : '',
      };
    }),
  };
}

const LATIN = /^[\p{Script=Latin}\p{M}\d .,'’()-]+$/u;
const ENGLISH = 'Please write the name in English letters, so it prints correctly on the ticket.';

// Guest problems are keyed by position, for example "guests.2.universityId".
export function validate(d, { payment = true } = {}) {
  const e = {};
  if (d.name.length < 2) e.name = 'Please enter your full name.';
  else if (!LATIN.test(d.name)) e.name = ENGLISH;
  if (!/^01[3-9]\d{8}$/.test(d.phone)) e.phone = 'Enter an 11-digit Bangladeshi mobile number, such as 01712345678.';
  if (!/^[^\s@<>"(),;:]+@[^\s@<>"(),;:]+\.[^\s@<>"(),;:]{2,}$/.test(d.email)) e.email = 'Enter a valid email address. Your tickets are sent here.';
  if (d.guests.length < 1 || d.guests.length > MAX_TICKETS) e.quantity = `Choose between 1 and ${MAX_TICKETS} tickets.`;
  const seen = new Set();
  d.guests.forEach((g, i) => {
    const k = `guests.${i}.`;
    if (g.isStudent === null) e[`${k}isStudent`] = 'Please choose one.';
    if (g.name && !LATIN.test(g.name)) e[`${k}name`] = ENGLISH;
    else if (d.guests.length > 1 && g.isStudent && g.name.length < 2) e[`${k}name`] = 'A student ticket needs the guest’s name.';
    if (!g.isStudent) return;
    const id = `${g.universityId}|${g.universityName}`.toLowerCase();
    if (g.universityId.length < 3) e[`${k}universityId`] = 'Enter the university ID number for the student discount.';
    else if (seen.has(id)) e[`${k}universityId`] = 'This university ID is already used for another guest.';
    seen.add(id);
    if (g.universityName.length < 2) e[`${k}universityName`] = 'Enter the name of the university.';
  });
  if (payment && !/^[A-Z0-9]{8,12}$/.test(d.trxId)) e.trxId = 'Enter the transaction ID from bKash. It is usually 10 letters and numbers.';
  return e;
}
