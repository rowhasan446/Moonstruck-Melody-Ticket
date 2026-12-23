'use client';
import { useEffect, useRef, useState } from 'react';
import { EVENT, taka } from '@/lib/config';
import { guestName, kindOf, mix, orderAmount, plural, ticketId } from '@/lib/order';
import { when } from './api';

export const EMAIL = { sent: 'Ticket emailed', failed: 'Email failed', not_configured: 'Not emailed', not_sent: '' };
const FIELDS = [['name', 'Name'], ['phone', 'Phone number'], ['email', 'Email'], ['trxId', 'Transaction ID']];
const GUEST = [['name', 'Name'], ['universityId', 'University ID'], ['universityName', 'University']];

export default function Drawer({ item: it, warnings, act, remove, busy, onClose }) {
  const ref = useRef(null);
  const [draft, setDraft] = useState(null);
  const [errors, setErrors] = useState({});
  const [note, setNote] = useState(it.note || '');
  const [ticket, setTicket] = useState(null); // number of the guest being previewed
  useEffect(() => { ref.current.showModal(); }, []);
  // Opening or closing the edit form changes the height, so start again from the top.
  const editing = !!draft;
  useEffect(() => { ref.current.scrollTop = 0; }, [editing]);
  const save = async (e) => {
    e.preventDefault();
    const err = await act(it, 'edit', { fields: draft });
    if (err) setErrors(err.errors || {}); else { setDraft(null); setErrors({}); }
  };
  const approved = it.status === 'approved', many = it.guests.length > 1;
  const file = `/api/admin/registrations/${it.registrationId}/ticket`;
  const edit = () => { setErrors({}); setDraft({ ...Object.fromEntries(FIELDS.map(([k]) => [k, it[k] || ''])), guests: it.guests.map((g) => ({ ...g })) }); };
  // On a single ticket the guest is the buyer, so correcting one name corrects both.
  const setField = (k, v) => setDraft((d) => ({ ...d, [k]: v, guests: k === 'name' && d.guests.length === 1 && d.guests[0].name === d.name ? [{ ...d.guests[0], name: v }] : d.guests }));
  const setGuest = (no, change) => setDraft((d) => ({ ...d, guests: d.guests.map((g) => (g.no === no ? { ...g, ...change } : g)) }));
  const drop = (no) => { setErrors({}); setDraft((d) => ({ ...d, guests: d.guests.filter((g) => g.no !== no) })); };
  return (
    <dialog ref={ref} className="drawer" onClose={onClose} onClick={(e) => e.target === ref.current && ref.current.close()} aria-labelledby="dr-t">
      <div className="drawer-in">
        <header>
          <div><h2 id="dr-t">{it.registrationId}</h2><span className={`tag ${it.status}`}>{it.status}</span></div>
          <button className="b quiet" onClick={() => ref.current.close()}>Close</button>
        </header>
        {warnings.map((w) => <p className="warn" key={w}>{w}</p>)}

        {draft ? (
          <form className="edit" onSubmit={save}>
            {FIELDS.map(([k, l]) => (
              <label key={k}>{k === 'name' && many ? 'Buyer name' : l}<input value={draft[k]} onChange={(e) => setField(k, e.target.value)} aria-invalid={!!errors[k]} />{errors[k] && <span className="err">{errors[k]}</span>}</label>
            ))}
            {draft.guests.map((g, i) => (
              <fieldset key={g.no}>
                <legend>{many ? ticketId(it, g) : 'Ticket'}</legend>
                <label className="tick"><input type="checkbox" checked={g.isStudent} onChange={(e) => setGuest(g.no, { isStudent: e.target.checked })} /> Student ticket (500 BDT)</label>
                {GUEST.filter(([k]) => (k === 'name' ? many : g.isStudent)).map(([k, l]) => {
                  const err = errors[`guests.${i}.${k}`];
                  return <label key={k}>{l}<input value={g[k]} placeholder={k === 'name' ? guestName(draft, { name: '' }) : undefined} onChange={(e) => setGuest(g.no, { [k]: e.target.value })} aria-invalid={!!err} />{err && <span className="err">{err}</span>}</label>;
                })}
                {draft.guests.length > 1 && !g.checkedInAt && <button type="button" className="b danger" onClick={() => drop(g.no)}>Remove this guest</button>}
              </fieldset>
            ))}
            <p>New total: <b>{taka(orderAmount(draft.guests))}</b> for {plural(draft.guests.length)}</p>
            {approved && <p className="muted">After saving, send the tickets again so the buyer has the corrected ones.</p>}
            <div className="row"><button className="b main" disabled={busy}>Save changes</button><button type="button" className="b" onClick={() => { setDraft(null); setErrors({}); }}>Cancel</button></div>
          </form>
        ) : (
          <>
            <div className="match"><span>Transaction ID to match</span><b>{it.trxId}</b><span>Should be {taka(it.amount)}</span></div>
            <dl>
              <dt>{many ? 'Buyer' : 'Name'}</dt><dd>{it.name}</dd>
              <dt>Phone</dt><dd><a href={`tel:${it.phone}`}>{it.phone}</a></dd>
              <dt>Email</dt><dd><a href={`mailto:${it.email}?subject=${encodeURIComponent(`${EVENT.title}: registration ${it.registrationId}`)}`}>{it.email}</a></dd>
              <dt>{many ? 'Tickets' : 'Ticket'}</dt><dd>{many ? `${it.guests.length} (${mix(it.guests)})` : kindOf(it.guests[0])}</dd>
              <dt>Registered</dt><dd>{when(it.createdAt)}</dd>
              {approved && <><dt>Email</dt><dd>{EMAIL[it.emailStatus] || 'Not emailed'}{it.emailSentAt ? `, ${when(it.emailSentAt)}` : ''}</dd></>}
            </dl>
            <div className="row">
              {!approved && <button className="b main" disabled={busy} onClick={() => act(it, 'approve')}>Approve and email {many ? 'tickets' : 'ticket'}</button>}
              {approved && <button className="b main" disabled={busy} onClick={() => act(it, 'resend')}>{`Send ${many ? 'tickets' : 'ticket'}${it.emailStatus === 'sent' ? ' again' : ''}`}</button>}
              {it.status !== 'rejected' && <button className="b danger" disabled={busy} onClick={() => act(it, 'reject')}>Reject</button>}
              {it.status !== 'pending' && <button className="b" disabled={busy} onClick={() => act(it, 'pending')}>Back to pending</button>}
              <button className="b" onClick={edit}>Edit details</button>
            </div>
          </>
        )}

        <section>
          <h3>{many ? `${it.guests.length} guests` : 'Ticket'}</h3>
          <ul className="guest-list">
            {it.guests.map((g) => (
              <li key={g.no}>
                <div>
                  <b>{guestName(it, g)}</b>
                  <small>{ticketId(it, g)}, {kindOf(g)}</small>
                  {g.isStudent && <small>{g.universityId}, {g.universityName}</small>}
                  {g.checkedInAt && <small>Checked in {when(g.checkedInAt)}</small>}
                </div>
                {g.checkedInAt && <button className="b" disabled={busy} onClick={() => act(it, 'undo-check-in', { no: g.no })}>Undo check-in</button>}
                <button className="b" aria-expanded={ticket === g.no} onClick={() => setTicket(ticket === g.no ? null : g.no)}>{ticket === g.no ? 'Hide' : 'Preview'}</button>
                {ticket === g.no && <img src={`${file}?no=${g.no}&v=${it.updatedAt}`} alt={`Ticket for ${guestName(it, g)}`} width="1600" height="710" />}
              </li>
            ))}
          </ul>
          <a className="b" href={file} target="_blank" rel="noreferrer">Open the PDF</a>
        </section>
        <section>
          <h3><label htmlFor="note">Private note</label></h3>
          <textarea id="note" rows="3" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
          {note !== (it.note || '') && <button className="b" disabled={busy} onClick={() => act(it, 'note', { note })}>Save note</button>}
        </section>
        <section>
          <h3>History</h3>
          <ul className="hist">{[...(it.history || [])].reverse().map((h, i) => <li key={i}><span>{when(h.at)}</span>{h.action}</li>)}</ul>
        </section>
        <button className="b danger quiet" disabled={busy} onClick={() => confirm(`Permanently delete ${it.registrationId} (${it.name}, ${plural(it.guests.length)})? This cannot be undone.`) && remove(it)}>Delete registration</button>
      </div>
    </dialog>
  );
}
