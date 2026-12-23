'use client';
import { useCallback, useEffect, useState } from 'react';
import { guestName, kindOf, ticketId } from '@/lib/order';
import { api, when } from './api';

export default function CheckIn({ initial }) {
  const [code, setCode] = useState(initial);
  const [r, setR] = useState(null);
  const [busy, setBusy] = useState(false);
  const look = useCallback(async (c) => {
    if (!c.trim()) return;
    setBusy(true);
    // Remembers what was looked up, so editing the box afterwards cannot check in someone else.
    try { setR({ ...(await api(`/api/admin/check-in?code=${encodeURIComponent(c)}`)), code: c }); } catch (e) { setR({ error: e.message }); }
    setBusy(false);
  }, []);
  useEffect(() => { if (initial) look(initial); }, [initial, look]);
  const checkIn = async () => {
    setBusy(true);
    try { const d = await api('/api/admin/check-in', 'POST', { code: r.code }); setR({ ...d, checkedIn: true }); }
    catch (e) { setR({ error: e.message }); }
    setBusy(false);
  };
  const it = r?.item, g = it?.guests.find((x) => x.no === r.no);
  const approved = it?.status === 'approved', used = g?.checkedInAt;
  const state = !r ? '' : r.checkedIn ? 'ok' : r.error || !approved || used ? 'no' : 'ready';
  const title = !r ? '' : r.error || (r.checkedIn ? 'Checked in' : !approved ? `Not approved (${it.status})` : !g ? 'Choose a guest below' : used ? `Already used, ${when(used)}` : 'Valid ticket');
  const inside = it?.guests.filter((x) => x.checkedInAt).length;
  return (
    <main className="adm door">
      <header><a href="/admin">Back to registrations</a><h1>Door check-in</h1></header>
      <p className="muted">Scan the ticket QR with this phone’s camera, or type the ticket number.</p>
      <form onSubmit={(e) => { e.preventDefault(); look(code); }}>
        <input aria-label="Ticket number" value={code} onChange={(e) => setCode(e.target.value)} placeholder="MM-001 or MM-001-2" autoCapitalize="characters" autoComplete="off" />
        <button className="b main" disabled={busy}>Find</button>
      </form>
      {r && (
        <section className={`verdict ${state}`} role="status">
          <h2>{title}</h2>
          {it && !g && <p>Order {it.registrationId}, booked by {it.name}</p>}
          {g && <>
            <p className="who">{guestName(it, g)}</p>
            <p>{ticketId(it, g)}, {kindOf(g)}</p>
            {g.isStudent && <p><b>Check the student ID card:</b> {g.universityId}, {g.universityName}</p>}
            {state === 'ready' && !r.scanned && <p>Number typed by hand, so ask for the ticket or the buyer’s phone number ({it.phone}).</p>}
          </>}
          {state === 'ready' && g && <button className="b main big" onClick={checkIn} disabled={busy}>Check in guest</button>}
        </section>
      )}
      {it?.guests.length > 1 && (
        <section className="party">
          <h2>{inside} of {it.guests.length} in this order checked in</h2>
          <ul className="guest-list">
            {it.guests.map((x) => (
              <li key={x.no}>
                <div><b>{guestName(it, x)}</b><small>{ticketId(it, x)}, {kindOf(x)}</small></div>
                {x.checkedInAt ? <small>In at {when(x.checkedInAt)}</small> : approved && x.no !== r.no && <button className="b" disabled={busy} onClick={() => { setCode(ticketId(it, x)); look(ticketId(it, x)); }}>Select</button>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
