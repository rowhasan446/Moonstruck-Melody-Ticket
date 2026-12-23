import mongo from './mongo';
import local from './local';

export function store() {
  if (process.env.MONGODB_URI) return mongo;
  if (process.env.NODE_ENV === 'production') throw new Error('MONGODB_URI is not set');
  return local;
}

// Is there room for this many more tickets?
export async function availability(count = 1) {
  const s = store();
  const { open, capacity } = await s.settings();
  if (!open) return { open: false, reason: 'closed' };
  if (!capacity) return { open: true };
  const left = Math.max(0, capacity - (await s.seatsTaken()));
  if (left === 0) return { open: false, reason: 'full' };
  return left < count ? { open: false, reason: 'few', left } : { open: true };
}
