'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { priceFor, taka } from '@/lib/config';
import { guestName, mix, plural, ticketId } from '@/lib/order';
import { api, when } from './api';
import Drawer, { EMAIL } from './Drawer';

const TABS = ['all', 'pending', 'approved', 'rejected'];
const sum = (a) => a.reduce((n, r) => n + r.amount, 0);
const seatsIn = (a) => a.reduce((n, r) => n + r.guests.length, 0);
const arrived = (r) => r.guests.filter((g) => g.checkedInAt).length;

// One line per guest, so the file doubles as a door list. Ticket prices add up to the order total.
function exportCsv(orders) {
  const rows = orders.flatMap((r) => r.guests.map((g) => ({ ...r, g })));
  // A leading = + - @ would run as a formula in Excel, so those cells are defused.
  const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
  const cols = [['Ticket number', (r) => ticketId(r, r.g)], ['Guest', (r) => guestName(r, r.g)], ['Ticket', (r) => (r.g.isStudent ? 'Student' : 'General')], ['Price BDT', (r) => priceFor(r.g.isStudent)], ['University ID', (r) => r.g.universityId], ['University', (r) => r.g.universityName], ['Checked in', (r) => when(r.g.checkedInAt)], ['Order', 'registrationId'], ['Buyer', 'name'], ['Phone', (r) => `88${r.phone}`], ['Email', 'email'], ['Order total BDT', 'amount'], ['Transaction ID', 'trxId'], ['Status', 'status'], ['Ticket emailed', (r) => when(r.emailSentAt)], ['Registered', (r) => when(r.createdAt)], ['Note', 'note']];
  const csv = [cols.map((c) => cell(c[0])), ...rows.map((r) => cols.map(([, k]) => cell(typeof k === 'function' ? k(r) : r[k])))].map((l) => l.join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv' }));
  a.download = `moonstruck-registrations-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export default function Dashboard() {
  const router = useRouter();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);
  const [tab, setTab] = useState('pending');
  const [type, setType] = useState('any');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('newest');
  const [picked, setPicked] = useState(() => new Set());
  const [openId, setOpenId] = useState(null);
  const [panel, setPanel] = useState('');
  const [paste, setPaste] = useState('');
  const [seats, setSeats] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try { setData(await api('/api/admin/registrations')); setError(''); } catch (e) { setError(e.message); }
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(() => document.visibilityState === 'visible' && load(), 30000);
    return () => clearInterval(t);
  }, [load]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), toast.bad ? 9000 : 4000); return () => clearTimeout(t); }, [toast]);

  const items = useMemo(() => data?.items || [], [data]);
  const put = (item) => setData((d) => ({ ...d, items: d.items.map((r) => (r.registrationId === item.registrationId ? item : r)) }));

  // Returns the error, if any, so the edit form can show field messages.
  const act = async (it, action, extra = {}) => {
    setBusy(true);
    try {
      const d = await api(`/api/admin/registrations/${it.registrationId}`, 'PATCH', { action, ...extra });
      put(d.item);
      const said = { approve: 'approved and emailed', resend: 'ticket sent', reject: 'rejected', pending: 'moved back to pending', edit: 'updated', note: 'note saved', 'undo-check-in': 'check-in undone' }[action];
      setToast(d.warning ? { bad: true, text: `${it.registrationId}: ${d.warning}` } : { text: `${it.registrationId} ${said}.` });
    } catch (e) { setToast({ bad: true, text: e.message }); return e; }
    finally { setBusy(false); }
  };
  const remove = async (it) => {
    setBusy(true);
    try { await api(`/api/admin/registrations/${it.registrationId}`, 'DELETE'); setOpenId(null); await load(); setToast({ text: `${it.registrationId} deleted.` }); }
    catch (e) { setToast({ bad: true, text: e.message }); }
    setBusy(false);
  };
  const saveSettings = async (s) => {
    try { const d = await api('/api/admin/settings', 'PATCH', s); setData((o) => ({ ...o, settings: d.settings })); setToast({ text: 'Settings saved.' }); }
    catch (e) { setToast({ bad: true, text: e.message }); }
  };

  const warnings = useMemo(() => {
    const live = items.filter((r) => r.status !== 'rejected');
    const map = {};
    const group = (key, text) => {
      const g = {};
      live.forEach((r) => new Set([key(r)].flat().filter(Boolean)).forEach((k) => (g[k] ||= []).push(r.registrationId)));
      Object.values(g).filter((ids) => ids.length > 1).forEach((ids) => ids.forEach((id) => (map[id] ||= []).push(`${text} ${ids.filter((x) => x !== id).join(', ')}.`)));
    };
    group((r) => r.guests.map((g) => g.isStudent && `${g.universityId}|${g.universityName}`.toLowerCase()), 'Same university ID as');
    group((r) => r.phone, 'Same phone number as');
    group((r) => r.email, 'Same email as');
    items.forEach((r) => { if (r.late) (map[r.registrationId] ||= []).push('Submitted after registration closed or filled up.'); });
    return map;
  }, [items]);

  // Any code of 8 to 12 characters with both a letter and a digit counts as a TrxID.
  const match = useMemo(() => {
    const codes = [...new Set((paste.toUpperCase().match(/\b[A-Z0-9]{8,12}\b/g) || []).filter((c) => /[A-Z]/.test(c) && /\d/.test(c)))];
    const by = Object.fromEntries(items.map((r) => [r.trxId, r]));
    return { codes, pending: codes.filter((c) => by[c]?.status === 'pending').map((c) => by[c]), done: codes.filter((c) => by[c] && by[c].status !== 'pending').length, unknown: codes.filter((c) => !by[c]) };
  }, [paste, items]);

  const rows = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const out = items.filter((r) => (tab === 'all' || r.status === tab) && (type === 'any' || r.guests.some((g) => g.isStudent === (type === 'student')))
      && words.every((w) => [r.registrationId, r.name, r.phone, r.email, r.trxId, ...r.guests.flatMap((g) => [ticketId(r, g), g.name, g.universityId, g.universityName])].join(' ').toLowerCase().includes(w)));
    const by = { newest: (a, b) => b.createdAt.localeCompare(a.createdAt), oldest: (a, b) => a.createdAt.localeCompare(b.createdAt), name: (a, b) => a.name.localeCompare(b.name) };
    return out.sort(by[sort]);
  }, [items, tab, type, q, sort]);

  const ready = items.filter((r) => picked.has(r.registrationId) && r.status === 'pending');
  const shown = rows.filter((r) => r.status === 'pending');
  const toggle = (id) => setPicked((o) => { const n = new Set(o); if (!n.delete(id)) n.add(id); return n; });
  const approveAll = async () => {
    if (!confirm(`Approve ${ready.length} registration${ready.length > 1 ? 's' : ''} and email the tickets?`)) return;
    setBusy(true);
    let ok = 0; const bad = [];
    for (const r of ready) {
      setToast({ text: `Approving ${r.registrationId} (${ok + bad.length + 1} of ${ready.length})…` });
      try { const d = await api(`/api/admin/registrations/${r.registrationId}`, 'PATCH', { action: 'approve' }); put(d.item); if (d.warning) bad.push(r.registrationId); else ok++; }
      catch { bad.push(r.registrationId); }
    }
    setPicked(new Set()); setBusy(false);
    setToast(bad.length ? { bad: true, text: `${ok} approved and emailed. Check these, their ticket was not emailed: ${bad.join(', ')}.` } : { text: `${ok} approved and emailed.` });
  };
  const logout = async () => { await api('/api/admin/session', 'DELETE').catch(() => {}); router.refresh(); };

  if (!data) return <main className="adm"><p className="empty">{error ? <>{error} <button className="b" onClick={load}>Try again</button></> : 'Loading registrations…'}</p></main>;

  const { settings } = data;
  const of = (s) => items.filter((r) => r.status === s);
  const approved = of('approved'), active = items.filter((r) => r.status !== 'rejected'), live = seatsIn(active);
  const open = items.find((r) => r.registrationId === openId);
  return (
    <main className="adm">
      <header className="bar">
        <img src="/art/logo-night.webp" width="44" height="48" alt="Guru Greeho" />
        <h1>Moonstruck Melody</h1>
        <nav>
          <a href="/admin/check-in">Door check-in</a>
          <button onClick={() => { setPanel(panel === 'settings' ? '' : 'settings'); setSeats(settings.capacity ?? ''); }} aria-expanded={panel === 'settings'}>Settings</button>
          <a href="/">View site</a>
          <button onClick={logout}>Sign out</button>
        </nav>
      </header>

      <div className="body">
        {error && <p className="warn">Could not refresh: {error}</p>}
        {data.storage !== 'mongodb' && <p className="warn">Test mode: registrations are saved to a file on this computer. Add MONGODB_URI to .env.local to use MongoDB Atlas.</p>}
        {!data.mailReady && <p className="warn">Email is not set up, so approving will not send tickets yet. Add the SMTP details to .env.local.</p>}

        <dl className="figures">
          <div><dt>Confirmed income</dt><dd>{taka(sum(approved))}</dd></div>
          <div><dt>Waiting to be verified</dt><dd>{taka(sum(of('pending')))}</dd></div>
          <div><dt>Seats taken</dt><dd>{live}{settings.capacity ? ` of ${settings.capacity}` : ''}</dd></div>
          <div><dt>Students</dt><dd>{active.flatMap((r) => r.guests).filter((g) => g.isStudent).length}</dd></div>
          <div><dt>Checked in</dt><dd>{items.reduce((n, r) => n + arrived(r), 0)} of {seatsIn(approved)}</dd></div>
          <div><dt>Registration</dt><dd>{!settings.open ? 'Closed' : settings.capacity && live >= settings.capacity ? 'Full' : 'Open'}</dd></div>
        </dl>

        {panel === 'settings' && (
          <section className="panel">
            <h2>Settings</h2>
            <label className="tick"><input type="checkbox" checked={settings.open} onChange={(e) => saveSettings({ open: e.target.checked })} /> Accept new registrations</label>
            <form className="row" onSubmit={(e) => { e.preventDefault(); saveSettings({ capacity: seats === '' ? null : Number(seats) }); }}>
              <label>Total seats (leave empty for no limit)<input type="number" min="1" value={seats} onChange={(e) => setSeats(e.target.value)} /></label>
              <button className="b">Save seats</button>
            </form>
          </section>
        )}

        {panel === 'match' && (
          <section className="panel">
            <h2>Match payments</h2>
            <p>Paste your bKash messages or statement. Transaction IDs are picked out and compared with the pending registrations. This compares IDs only, so check the amounts yourself.</p>
            <textarea rows="4" value={paste} onChange={(e) => setPaste(e.target.value)} aria-label="bKash messages or transaction IDs" placeholder="You have received Tk 1,000.00 from 017… TrxID DA35K8XP2Q" />
            {match.codes.length > 0 && (
              <div className="found" role="status">
                <p><b>{match.pending.length}</b> pending matched{match.pending.length ? `: ${match.pending.map((r) => `${r.registrationId} (${r.guests.length > 1 ? `${plural(r.guests.length)}, ` : ''}${taka(r.amount)})`).join(', ')}` : ''}. {match.done > 0 && `${match.done} already handled. `}</p>
                {match.unknown.length > 0 && <p>Not in any registration: {match.unknown.join(', ')}</p>}
                {match.pending.length > 0 && <button className="b main" onClick={() => { setPicked(new Set(match.pending.map((r) => r.registrationId))); setTab('pending'); setType('any'); setQ(''); }}>Select matched</button>}
              </div>
            )}
          </section>
        )}

        <div className="tools">
          <div className="tabs" role="group" aria-label="Filter by status">
            {TABS.map((t) => <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>{t} <span>{t === 'all' ? items.length : of(t).length}</span></button>)}
          </div>
          <input type="search" placeholder="Search guest, phone, email or TrxID" aria-label="Search registrations" value={q} onChange={(e) => setQ(e.target.value)} />
          <select aria-label="Ticket type" value={type} onChange={(e) => setType(e.target.value)}><option value="any">All tickets</option><option value="student">Students</option><option value="general">General</option></select>
          <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="name">By name</option></select>
          <button className="b" aria-expanded={panel === 'match'} onClick={() => setPanel(panel === 'match' ? '' : 'match')}>Match payments</button>
          <button className="b" disabled={!rows.length} onClick={() => exportCsv(rows)}>Export CSV</button>
        </div>

        {ready.length > 0 && <div className="bulk"><span>{ready.length} selected, {plural(seatsIn(ready))}, {taka(sum(ready))}</span><button className="b main" disabled={busy} onClick={approveAll}>Approve and email tickets</button><button className="b quiet" onClick={() => setPicked(new Set())}>Clear</button></div>}

        {rows.length === 0 ? <p className="empty">{items.length === 0 ? 'No registrations yet. They will appear here as soon as someone registers.' : q ? `Nothing matches “${q}”.` : 'Nothing in this list.'}</p> : (
          <table>
            <thead><tr>
              <th className="c">{shown.length > 0 && <input type="checkbox" aria-label="Select all pending shown" checked={shown.every((r) => picked.has(r.registrationId))} onChange={(e) => setPicked(e.target.checked ? new Set(shown.map((r) => r.registrationId)) : new Set())} />}</th>
              <th>Registration</th><th>Buyer</th><th>Tickets</th><th>Transaction ID</th><th>Status</th><th />
            </tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.registrationId} className={picked.has(r.registrationId) ? 'on' : ''}>
                  <td className="c">{r.status === 'pending' && <input type="checkbox" aria-label={`Select ${r.registrationId}`} checked={picked.has(r.registrationId)} onChange={() => toggle(r.registrationId)} />}</td>
                  <td><button className="id" onClick={() => setOpenId(r.registrationId)}>{r.registrationId}</button><small>{when(r.createdAt)}</small></td>
                  <td><b>{r.name}</b><small>{r.phone}</small><small>{r.email}</small></td>
                  <td><b>{taka(r.amount)}</b>{r.guests.length > 1 ? <><small>{plural(r.guests.length)}</small><small>{mix(r.guests)}</small></> : <><small>{mix(r.guests)}</small>{r.guests[0].isStudent && <small>{r.guests[0].universityId}, {r.guests[0].universityName}</small>}</>}</td>
                  <td><code>{r.trxId}</code>{warnings[r.registrationId] && <small className="flag">{warnings[r.registrationId][0]}</small>}</td>
                  <td><span className={`tag ${r.status}`}>{r.status}</span>{r.status === 'approved' && <small className={r.emailStatus === 'sent' ? '' : 'flag'}>{EMAIL[r.emailStatus] || 'Not emailed'}</small>}{arrived(r) > 0 && <small>{r.guests.length > 1 ? `${arrived(r)} of ${r.guests.length} checked in` : 'Checked in'}</small>}</td>
                  <td className="acts">{r.status === 'pending' && <button className="b main" disabled={busy} onClick={() => act(r, 'approve')}>Approve</button>}<button className="b" onClick={() => setOpenId(r.registrationId)}>Details</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {open && <Drawer key={openId} item={open} warnings={warnings[openId] || []} act={act} remove={remove} busy={busy} onClose={() => setOpenId(null)} />}
      {toast && <p className={`toast${toast.bad ? ' bad' : ''}`} role="status" popover="manual" ref={(el) => { if (el?.showPopover) { try { el.hidePopover(); } catch {} el.showPopover(); } }}>{toast.text}</p>}
    </main>
  );
}
