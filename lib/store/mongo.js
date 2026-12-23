import { MongoClient } from 'mongodb';
import { upgrade } from '../order';

// One client per server process, kept across hot reloads.
function connect() {
  if (!globalThis.__mmMongo) {
    const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
    globalThis.__mmMongo = client.connect().then(async () => {
      const db = client.db(process.env.MONGODB_DB || 'moonstruck_melody');
      await Promise.all([
        db.collection('registrations').createIndex({ registrationId: 1 }, { unique: true }),
        db.collection('registrations').createIndex({ trxId: 1 }, { unique: true }),
        db.collection('registrations').createIndex({ createdAt: -1 }),
      ]);
      return db;
    }).catch((e) => { globalThis.__mmMongo = null; throw e; });
  }
  return globalThis.__mmMongo;
}
const regs = async () => (await connect()).collection('registrations');
const plain = { projection: { _id: 0 } };
const guardTrx = (e) => { if (e.code === 11000 && /trxId/.test(e.message)) throw new Error('DUPLICATE_TRX'); throw e; };

export default {
  kind: 'mongodb',
  async create(doc) {
    const db = await connect();
    if (await db.collection('registrations').findOne({ trxId: doc.trxId })) throw new Error('DUPLICATE_TRX');
    const c = await db.collection('counters').findOneAndUpdate(
      { _id: 'registration' }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: 'after' });
    const full = { registrationId: `MM-${String(c.seq).padStart(3, '0')}`, ...doc };
    await db.collection('registrations').insertOne({ ...full }).catch(guardTrx);
    return full;
  },
  async list() { return (await (await regs()).find({}, plain).sort({ createdAt: -1 }).toArray()).map(upgrade); },
  async get(id) { return upgrade(await (await regs()).findOne({ registrationId: id }, plain)); },
  // `where` makes a change conditional and atomic; returns null when it no longer applies.
  async update(id, set, action, where = {}) {
    const change = { $set: { ...set, updatedAt: new Date().toISOString() } };
    if (action) change.$push = { history: { at: new Date().toISOString(), action } };
    return upgrade(await (await regs()).findOneAndUpdate({ ...where, registrationId: id }, change, { returnDocument: 'after', ...plain }).catch(guardTrx));
  },
  // Checks one guest in, or back out. Atomic: returns null if the ticket is already used or not approved.
  async checkIn(id, no, at, action) {
    const c = await regs();
    const old = await c.findOne({ registrationId: id, guests: { $exists: false } }, plain);
    if (old) await c.updateOne({ registrationId: id, guests: { $exists: false } }, { $set: { guests: upgrade(old).guests, quantity: 1 } });
    const now = new Date().toISOString();
    return c.findOneAndUpdate(
      at ? { registrationId: id, status: 'approved', guests: { $elemMatch: { no, checkedInAt: null } } } : { registrationId: id, 'guests.no': no },
      { $set: { 'guests.$.checkedInAt': at, updatedAt: now }, $push: { history: { at: now, action } } }, { returnDocument: 'after', ...plain });
  },
  async remove(id) { return (await (await regs()).deleteOne({ registrationId: id })).deletedCount === 1; },
  // Seats taken: tickets, not orders.
  async seatsTaken() {
    const [r] = await (await regs()).aggregate([{ $match: { status: { $ne: 'rejected' } } }, { $group: { _id: null, n: { $sum: { $ifNull: ['$quantity', 1] } } } }]).toArray();
    return r?.n || 0;
  },
  async settings() {
    return { open: true, capacity: null, ...(await (await connect()).collection('settings').findOne({ _id: 'event' }, plain)) };
  },
  async saveSettings(s) {
    await (await connect()).collection('settings').updateOne({ _id: 'event' }, { $set: s }, { upsert: true });
    return this.settings();
  },
};
