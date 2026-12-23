import crypto from 'crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

const COOKIE = 'mm_admin';
const HOURS = 12;
function secret() {
  if (!process.env.AUTH_SECRET || process.env.AUTH_SECRET.length < 24) throw new Error('AUTH_SECRET is missing or too short');
  return process.env.AUTH_SECRET;
}
const hmac = (s) => crypto.createHmac('sha256', secret()).update(s).digest('base64url');
const same = (a, b) => {
  const [x, y] = [a, b].map((v) => crypto.createHash('sha256').update(String(v)).digest());
  return crypto.timingSafeEqual(x, y);
};

export const passwordMatches = (p) => Boolean(process.env.ADMIN_PASSWORD) && same(p, process.env.ADMIN_PASSWORD);
// The password is part of the signature, so changing it signs everyone out.
const sessionSig = (exp) => hmac(`session:${exp}:${process.env.ADMIN_PASSWORD}`);

export async function startSession() {
  const exp = Date.now() + HOURS * 3600e3;
  (await cookies()).set(COOKIE, `${exp}.${sessionSig(exp)}`, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: HOURS * 3600,
  });
}
export async function endSession() { (await cookies()).delete(COOKIE); }
export async function isAdmin() {
  const [exp, sig] = ((await cookies()).get(COOKIE)?.value || '').split('.');
  return Boolean(exp && sig && process.env.ADMIN_PASSWORD) && Number(exp) > Date.now() && same(sig, sessionSig(exp));
}
// Wraps an admin route: rejects strangers and turns crashes into clean JSON.
export const adminRoute = (fn) => async (req, ctx) => {
  try {
    if (!(await isAdmin())) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 });
    return await fn(req, ctx);
  } catch (e) {
    if (e.message === 'DUPLICATE_TRX') return NextResponse.json({ error: 'Another registration already uses that transaction ID.' }, { status: 409 });
    console.error('[admin]', e);
    return NextResponse.json({ error: 'Something went wrong on the server. Please try again.' }, { status: 500 });
  }
};

// Ticket codes look like MM-001-2.k3J... and cannot be forged without AUTH_SECRET.
// Tickets sent before group orders carry MM-001.k3J... and mean guest 1.
export const ticketCode = (id, no) => `${id}-${no}.${hmac(`ticket:${id}-${no}`).slice(0, 16)}`;
export function readTicketCode(code) {
  const [ref, sig] = String(code || '').trim().split('.');
  const full = (ref || '').toUpperCase();
  const m = full.match(/^(MM-\d+)(?:-(\d{1,2}))?$/);
  return {
    full, id: m?.[1] || full, no: m?.[2] ? Number(m[2]) : sig ? 1 : null,
    signed: Boolean(sig), genuine: Boolean(sig) && same(sig, hmac(`ticket:${full}`).slice(0, 16)),
  };
}

// Simple per-process limiter; enough to slow down guessing and spam.
const hits = (globalThis.__mmHits ||= new Map());
export function limited(req, bucket, max, minutes) {
  const ip = (req.headers.get('x-forwarded-for') || 'local').split(',')[0].trim();
  const key = `${bucket}:${ip}`, now = Date.now();
  if (hits.size > 5000) hits.clear();
  const recent = (hits.get(key) || []).filter((t) => now - t < minutes * 60e3);
  recent.push(now);
  hits.set(key, recent);
  return recent.length > max;
}
