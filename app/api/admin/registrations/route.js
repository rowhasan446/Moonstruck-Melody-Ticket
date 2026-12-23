import { NextResponse } from 'next/server';
import { adminRoute } from '@/lib/auth';
import { store } from '@/lib/store';
import { mailReady } from '@/lib/mail';

export const dynamic = 'force-dynamic';
export const GET = adminRoute(async () => {
  const s = store();
  const [items, settings] = await Promise.all([s.list(), s.settings()]);
  return NextResponse.json({ items, settings, mailReady: mailReady(), storage: s.kind });
});
