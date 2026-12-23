import { NextResponse } from 'next/server';
import { adminRoute } from '@/lib/auth';
import { store } from '@/lib/store';

export const PATCH = adminRoute(async (req) => {
  const b = await req.json();
  const set = {};
  if (typeof b.open === 'boolean') set.open = b.open;
  if ('capacity' in b) {
    const n = b.capacity === null || b.capacity === '' ? null : Number(b.capacity);
    if (n !== null && (!Number.isInteger(n) || n < 1)) return NextResponse.json({ error: 'Seats must be a whole number, or empty for no limit.' }, { status: 422 });
    set.capacity = n;
  }
  return NextResponse.json({ settings: Object.keys(set).length ? await store().saveSettings(set) : await store().settings() });
});
