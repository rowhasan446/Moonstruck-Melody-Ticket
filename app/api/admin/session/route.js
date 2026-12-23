import { NextResponse } from 'next/server';
import { endSession, limited, passwordMatches, startSession } from '@/lib/auth';

export async function POST(req) {
  if (limited(req, 'login', 10, 10)) return NextResponse.json({ error: 'Too many attempts. Please wait 10 minutes.' }, { status: 429 });
  const { password } = await req.json().catch(() => ({}));
  if (!process.env.ADMIN_PASSWORD) return NextResponse.json({ error: 'ADMIN_PASSWORD is not set on the server.' }, { status: 500 });
  if (!passwordMatches(password || '')) return NextResponse.json({ error: 'That password is not correct.' }, { status: 401 });
  await startSession();
  return NextResponse.json({ ok: true });
}
export async function DELETE() { await endSession(); return NextResponse.json({ ok: true }); }
