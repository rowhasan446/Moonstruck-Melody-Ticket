// Development stand-in with the same interface as mongo.js, so the whole site
// can be tried before Atlas credentials exist. Never used in production.
import { promises as fs } from 'fs';
import path from 'path';
import { upgrade } from '../order';

const FILE = path.join(process.cwd(), '.data', 'dev-db.json');
async function readFile() {
  try { return JSON.parse(await fs.readFile(FILE, 'utf8')); }
  catch (e) { if (e.code === 'ENOENT') return { seq: 0, registrations: [], settings: {} }; throw e; }
}
// Runs one read-change-write at a time.
function tx(fn) {
  const run = (globalThis.__mmLock || Promise.resolve()).then(async () => {
    const db = await readFile();
    const out = await fn(db);
    await fs.mkdir(path.dirname(FILE), { recursive: true });
    await fs.writeFile(FILE, JSON.stringify(db, null, 2));
    return out;
  });
  globalThis.__mmLock = run.catch(() => {});
  return run;
}
// Reads wait for any write in progress, so they never see half a file.
const read = () => (globalThis.__mmLock || Promise.resolve()).then(readFile);
const matches = (r, where) => Object.entries(where).every(([k, v]) => (r[k] ?? null) === v);

export default {
  kind: 'local file',
  create: (doc) => tx((db) => {
    if (db.registrations.some((r) => r.trxId === doc.trxId)) throw new Error('DUPLICATE_TRX');
    const full = { registrationId: `MM-${String(++db.seq).padStart(3, '0')}`, ...doc };
    db.registrations.push(full);
    return full;
  }),
  async list() { return (await read()).registrations.reverse().map(upgrade); },
  async get(id) { return upgrade((await read()).registrations.find((r) => r.registrationId === id) || null); },
  update: (id, set, action, where = {}) => tx((db) => {
    const r = db.registrations.find((x) => x.registrationId === id);
    if (!r || !matches(r, where)) return null;
    if (set.trxId && db.registrations.some((x) => x !== r && x.trxId === set.trxId)) throw new Error('DUPLICATE_TRX');
    const now = new Date().toISOString();
    Object.assign(r, set, { updatedAt: now });
    if (action) (r.history ||= []).push({ at: now, action });
    return upgrade(r);
  }),
  checkIn: (id, no, at, action) => tx((db) => {
    const i = db.registrations.findIndex((x) => x.registrationId === id);
    if (i < 0) return null;
    const r = (db.registrations[i] = upgrade(db.registrations[i])), g = r.guests.find((x) => x.no === no);
    if (!g || (at && (r.status !== 'approved' || g.checkedInAt))) return null;
    g.checkedInAt = at;
    r.updatedAt = new Date().toISOString();
    (r.history ||= []).push({ at: r.updatedAt, action });
    return r;
  }),
  remove: (id) => tx((db) => {
    const n = db.registrations.length;
    db.registrations = db.registrations.filter((r) => r.registrationId !== id);
    return db.registrations.length < n;
  }),
  async seatsTaken() { return (await read()).registrations.filter((r) => r.status !== 'rejected').reduce((n, r) => n + (r.quantity || 1), 0); },
  async settings() { return { open: true, capacity: null, ...(await read()).settings }; },
  saveSettings: (s) => tx((db) => { db.settings = { ...db.settings, ...s }; return { open: true, capacity: null, ...db.settings }; }),
};
