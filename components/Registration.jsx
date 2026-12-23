'use client';
import { useEffect, useRef, useState } from 'react';
import { BKASH, EVENT, PRICE, taka } from '@/lib/config';
import { normalise, validate } from '@/lib/validate';
import { kindOf, MAX_TICKETS, mix, orderAmount, plural } from '@/lib/order';

// `name: null` on the first guest means "same as the buyer" until it is edited.
const newGuest = (i) => ({ name: i ? '' : null, isStudent: i ? false : null, universityId: '', universityName: '' });
const EMPTY = { name: '', phone: '', email: '', trxId: '', quantity: 1, guests: [newGuest(0)] };
// What is sent: only the chosen number of guests, with the first name filled in.
const toOrder = (f) => ({ ...f, guests: f.guests.slice(0, f.quantity).map((g) => ({ ...g, name: f.quantity === 1 ? f.name : g.name ?? f.name })) });
const DRAFT = 'mm-draft-2';
const UNIVERSITIES = ['University of Dhaka', 'Jagannath University', 'Jahangirnagar University', 'BUET', 'University of Rajshahi', 'University of Chittagong', 'Khulna University', 'North South University', 'BRAC University', 'Independent University, Bangladesh', 'East West University', 'United International University', 'American International University-Bangladesh', 'Daffodil International University', 'University of Liberal Arts Bangladesh', 'Shanto-Mariam University of Creative Technology', 'National University, Bangladesh'];
const CLOSED = {
  closed: 'Registration is closed at the moment, so please do not send a payment.',
  few: (n) => `Only ${n === 1 ? '1 seat is' : `${n} seats are`} left. Please choose fewer tickets before paying.`,
  full: 'All seats have been taken, so please do not send a payment.',
  unavailable: 'We cannot take registrations right now. Please do not pay yet, and try again in a few minutes.',
};

function Field({ id, label, hint, error, ...input }) {
  return (
    <div className={`field${error ? ' bad' : ''}`}>
      <label htmlFor={id}>{label}</label>
      <input id={id} name={id} aria-invalid={!!error} aria-describedby={error || hint ? `${id}-note` : undefined} {...input} />
      {(error || hint) && <p id={`${id}-note`} className="note">{error || hint}</p>}
    </div>
  );
}

function Unfold({ open, children }) {
  return <div className={`unfold${open ? ' open' : ''}`} inert={!open}><div>{children}</div></div>;
}

function useDialog(open) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    // showModal focuses the first button, which on a small phone scrolls past the heading.
    if (open && !d.open) { d.showModal(); d.scrollTop = 0; }
    if (!open && d.open) d.close();
  }, [open]);
  return ref;
}

function Payment({ open, onClose, onDone, qr, amount }) {
  const ref = useDialog(open);
  const [copied, setCopied] = useState('');
  const copy = async () => {
    try { await navigator.clipboard.writeText(BKASH.number); setCopied('Copied'); }
    catch {
      // The clipboard API is blocked in some in-app browsers: select the number
      // and use the older copy command, leaving it selected if that fails too.
      const r = document.createRange(); r.selectNodeContents(ref.current.querySelector('.pay-number b'));
      const s = getSelection(); s.removeAllRanges(); s.addRange(r);
      const plain = (e) => { e.clipboardData.setData('text/plain', BKASH.number); e.preventDefault(); };
      document.addEventListener('copy', plain, { once: true });
      const ok = document.execCommand('copy');
      document.removeEventListener('copy', plain);
      setCopied(ok ? 'Copied' : 'Selected');
    }
    setTimeout(() => setCopied(''), 2200);
  };
  return (
    <dialog ref={ref} className="pay" onClose={onClose} aria-labelledby="pay-title" onClick={(e) => e.target === ref.current && ref.current.close()}>
      <div className="pay-in">
        <button type="button" className="x" aria-label="Close payment window" onClick={() => ref.current.close()}>×</button>
        <h3 id="pay-title">Send {taka(amount)} by bKash</h3>
        <div className="pay-qr"><img src={qr} width="190" height="190" alt={`QR code for bKash number ${BKASH.number}`} /></div>
        <div className="pay-number">
          <div><span>bKash number</span><b>{BKASH.display}</b></div>
          <button type="button" onClick={copy} aria-live="polite">{copied || 'Copy number'}</button>
        </div>
        <ol>
          <li>In bKash, choose <strong>Send Money</strong> and paste the number, or scan the code.</li>
          <li>Send exactly <strong>{taka(amount)}</strong>.</li>
          <li>Copy the <strong>transaction ID (TrxID)</strong> from the confirmation, then come back here.</li>
        </ol>
        <button type="button" className="btn wide" onClick={onDone}>Done, I have paid</button>
      </div>
    </dialog>
  );
}

function Complete({ result, onClose }) {
  const ref = useDialog(!!result);
  return (
    <dialog ref={ref} className="complete" onClose={onClose} aria-labelledby="done-title">
      {result && (
        <div className="complete-in">
          <img src="/art/logo.webp" width="76" height="83" alt="Guru Greeho" />
          <h3 id="done-title">Registration complete</h3>
          <p className="complete-id">{result.registrationId}</p>
          <p>Dear {result.name},</p>
          <p>Thank you for registering for {EVENT.title}, an evening of classical music with {EVENT.artist}. We have received your details and transaction ID, and our team will now verify your payment.</p>
          <p>Once it is verified, your confirmation and {result.quantity > 1 ? plural(result.quantity) : 'ticket'} will be sent to <strong>{result.email}</strong> very soon. Until then, kindly keep your registration number for reference.</p>
          <p className="spam-note">If you do not see our email in your inbox, kindly check your <strong>spam or junk folder</strong> as well.</p>
          <p>We look forward to welcoming you.</p>
          <button type="button" className="btn wide" onClick={() => ref.current.close()}>Close</button>
        </div>
      )}
    </dialog>
  );
}

export default function Registration({ qr }) {
  const [f, setF] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [paid, setPaid] = useState(0); // the amount marked as sent
  const [paying, setPaying] = useState(false);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [result, setResult] = useState(null);
  const formRef = useRef(null);
  const loaded = useRef(false);

  // Phones often drop the tab while the bKash app is open, so the draft survives a reload.
  useEffect(() => {
    try {
      const d = JSON.parse(sessionStorage.getItem(DRAFT));
      if (d?.f?.guests?.length) { setF({ ...EMPTY, ...d.f }); setPaid(Number(d.paid) || 0); }
    } catch {}
    loaded.current = true;
  }, []);
  useEffect(() => {
    if (!loaded.current) return;
    try { sessionStorage.setItem(DRAFT, JSON.stringify({ f, paid })); } catch {}
  }, [f, paid]);

  const forget = (...keys) => {
    setErrors((o) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k))));
    setMessage('');
  };
  const set = (k, v) => { setF((o) => ({ ...o, [k]: v })); forget(k); };
  const setGuest = (i, k, v) => {
    setF((o) => ({ ...o, guests: o.guests.map((g, x) => (x === i ? { ...g, [k]: v } : g)) }));
    // Switching to general also clears complaints about the student fields.
    forget(`guests.${i}.${k}`, ...(k === 'isStudent' ? ['name', 'universityId', 'universityName'].map((n) => `guests.${i}.${n}`) : []));
  };
  // Guests beyond the chosen number are kept, so stepping down and up again loses nothing.
  const setQuantity = (n) => {
    if (n < 1 || n > MAX_TICKETS) return;
    setF((o) => ({ ...o, quantity: n, guests: Array.from({ length: Math.max(n, o.guests.length) }, (_, i) => o.guests[i] || newGuest(i)) }));
    setErrors((o) => Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith('guests.'))));
    setMessage('');
  };
  const bind = (k) => ({ value: f[k], error: errors[k], onChange: (e) => set(k, e.target.value) });
  const bindGuest = (i, k) => ({
    id: `guests.${i}.${k}`, error: errors[`guests.${i}.${k}`],
    value: k === 'name' ? f.guests[i].name ?? f.name : f.guests[i][k], onChange: (e) => setGuest(i, k, e.target.value),
  });
  const show = (errs) => {
    setErrors(errs);
    if (!Object.keys(errs).length) return true;
    requestAnimationFrame(() => [...formRef.current.querySelectorAll('[name]')].find((el) => errs[el.name])?.focus());
    return false;
  };

  const pay = async () => {
    if (!show(validate(normalise(toOrder(f)), { payment: false }))) return;
    setBusy('pay'); setMessage('');
    let s;
    try { s = await (await fetch(`/api/register?tickets=${f.quantity}`, { cache: 'no-store' })).json(); } catch { s = { open: false, reason: 'unavailable' }; }
    setBusy('');
    if (!s.open) return setMessage(s.reason === 'few' ? CLOSED.few(s.left) : CLOSED[s.reason] || CLOSED.unavailable);
    setPaying(true);
  };
  const done = () => {
    setPaid(amount); setPaying(false);
    setTimeout(() => {
      const el = document.getElementById('trxId');
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' }); el?.focus({ preventScroll: true });
    }, 80);
  };
  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (!show(validate(normalise(toOrder(f))))) return;
    setBusy('send'); setMessage('');
    try {
      const res = await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(toOrder(f)) });
      const d = await res.json();
      if (!res.ok) { if (d.errors) show(d.errors); setMessage(d.errors?.trxId ? '' : d.error); return; }
      setResult(d); setF(EMPTY); setPaid(0); setErrors({});
    } catch {
      setMessage('The connection dropped before we could save your registration. Your details are still here, so please try again. You do not need to pay again.');
    } finally { setBusy(''); }
  };

  const guests = f.guests.slice(0, f.quantity), group = f.quantity > 1;
  const chosen = guests.every((g) => g.isStudent !== null), amount = orderAmount(guests);
  const changed = paid > 0 && paid !== amount;
  return (
    <section className="reserve" id="reserve">
      <div className="wrap">
        <div className="reserve-head" data-reveal>
          <h2>Reserve your seat</h2>
          <p>Fill in your details, send the payment by bKash, and enter the transaction ID. You can book up to {MAX_TICKETS} tickets for yourself and your guests in one payment.</p>
        </div>

        <form className="invite" ref={formRef} onSubmit={submit} noValidate data-reveal>
          <div className="invite-main">
            <Field id="name" label={group ? 'Your name' : 'Name'} autoComplete="name" maxLength={80} {...bind('name')} />
            <div className="pair">
              <Field id="phone" label="Phone number" type="tel" inputMode="tel" autoComplete="tel" placeholder="01XXXXXXXXX" {...bind('phone')} />
              <Field id="email" label="Email" type="email" autoComplete="email" hint={group ? 'All the tickets will be sent here.' : 'Your ticket will be sent here.'} maxLength={160} {...bind('email')} />
            </div>

            <div className="many">
              <div>
                <b id="many-label">How many tickets?</b>
                <span>Up to {MAX_TICKETS}</span>
              </div>
              <div className="stepper" role="group" aria-labelledby="many-label">
                <button type="button" aria-label="One ticket fewer" disabled={f.quantity <= 1} onClick={() => setQuantity(f.quantity - 1)}>−</button>
                <output aria-live="polite" key={f.quantity}>{f.quantity}</output>
                <button type="button" aria-label="One ticket more" disabled={f.quantity >= MAX_TICKETS} onClick={() => setQuantity(f.quantity + 1)}>+</button>
              </div>
            </div>

            {group ? (
              <div className="guests">
                <h3>Your guests</h3>
                <p>Names are optional for general tickets. Student tickets need a name and university details for the 50% discount.</p>
                {guests.map((g, i) => {
                  const key = `guests.${i}.isStudent`;
                  return (
                    <fieldset className="guest" key={i}>
                      <legend>Guest {i + 1}</legend>
                      <div className="guest-row">
                        <Field label={g.isStudent ? 'Name' : 'Name (optional)'} maxLength={80} autoComplete="off" {...bindGuest(i, 'name')} />
                        <div>
                          <div className="kind">
                            {[[false, 'General', PRICE.general], [true, 'Student', PRICE.student]].map(([v, t, p]) => (
                              <label key={t}><input type="radio" name={key} checked={g.isStudent === v} onChange={() => setGuest(i, 'isStudent', v)} /><span><b>{t}</b> {taka(p)}</span></label>
                            ))}
                          </div>
                          {errors[key] && <p className="note alert" role="alert">{errors[key]}</p>}
                        </div>
                      </div>
                      <Unfold open={g.isStudent}>
                        <div className="pair">
                          <Field label="University ID" maxLength={40} autoComplete="off" {...bindGuest(i, 'universityId')} />
                          <Field label="University name" list="universities" maxLength={120} autoComplete="off" {...bindGuest(i, 'universityName')} />
                        </div>
                      </Unfold>
                    </fieldset>
                  );
                })}
                {guests.some((g) => g.isStudent) && <p className="student-note">Each student should bring their own university ID card to the concert.</p>}
              </div>
            ) : (
              <div>
                <fieldset className={errors['guests.0.isStudent'] ? 'bad' : ''}>
                  <legend>Are you a university student?</legend>
                  <div className="choice">
                    {[[true, 'Yes, I am', PRICE.student, 'Student concert ticket, 50% off'], [false, 'No', PRICE.general, 'General concert ticket']].map(([v, t, p, d]) => (
                      <label key={t}>
                        <input type="radio" name="guests.0.isStudent" checked={guests[0].isStudent === v} onChange={() => setGuest(0, 'isStudent', v)} />
                        <span><b>{t}</b><em>{d}</em><strong>{taka(p)}</strong></span>
                      </label>
                    ))}
                  </div>
                  {errors['guests.0.isStudent'] && <p className="note" role="alert">{errors['guests.0.isStudent']}</p>}
                </fieldset>
                <Unfold open={guests[0].isStudent}>
                  <div className="pair">
                    <Field label="University ID" maxLength={40} autoComplete="off" {...bindGuest(0, 'universityId')} />
                    <Field label="University name" list="universities" maxLength={120} autoComplete="off" {...bindGuest(0, 'universityName')} />
                  </div>
                  <p className="student-note">These details are only for your 50% ticket discount. Please bring your university ID card to the concert.</p>
                </Unfold>
              </div>
            )}
            <datalist id="universities">{UNIVERSITIES.map((u) => <option key={u} value={u} />)}</datalist>

            <div className={`paybar${paid && !changed ? ' paid' : ''}`}>
              <div>
                <span>{paid && !changed ? 'Payment marked as sent' : 'Payment by bKash'}{group && chosen ? `, ${mix(guests)}` : ''}</span>
                <b>{chosen ? taka(amount) : 'Choose your ticket type above'}</b>
              </div>
              <button type="button" className="btn dark" onClick={pay} disabled={busy === 'pay'}>
                {busy === 'pay' ? 'One moment…' : paid && !changed ? 'View payment details' : 'Pay with bKash'}
              </button>
              {changed && <p className="paybar-note" role="alert">You marked {taka(paid)} as sent, but your total is now {taka(amount)}. The transaction must be for the full amount.</p>}
            </div>

            <Field id="trxId" label="Transaction ID of payment" hint="Paste the TrxID from your bKash confirmation, for example DA35K8XP2Q." autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={40} {...bind('trxId')} />

            {message && <p className="form-msg" role="alert">{message}</p>}
            <button type="submit" className="btn wide" disabled={busy === 'send'}>{busy === 'send' ? 'Saving your registration…' : 'Complete registration'}</button>
          </div>

          <aside className="stub" aria-hidden="true">
            <img src="/art/logo-mark.webp" width="120" height="105" alt="" />
            <p className="stub-title">Moonstruck Melody</p>
            <div className="stub-name"><span>{group ? 'Booked by' : 'Guest'}</span><b>{f.name.trim() || 'Your name'}</b></div>
            <dl>
              <div><dt>Date</dt><dd>{EVENT.dateShort}</dd></div>
              <div><dt>Time</dt><dd>{EVENT.time}</dd></div>
              <div><dt>{group ? 'Tickets' : 'Ticket'}</dt><dd>{group ? <>{plural(f.quantity)}{chosen && <><br />{mix(guests)}</>}</> : chosen ? kindOf(guests[0]) : 'Not chosen yet'}</dd></div>
            </dl>
            <div className="stub-foot"><span>To pay</span><p className="stub-price" key={chosen ? amount : 'none'}>{chosen ? taka(amount) : '–'}</p></div>
          </aside>
        </form>
      </div>
      <Payment open={paying} onClose={() => setPaying(false)} onDone={done} qr={qr} amount={amount} />
      <Complete result={result} onClose={() => setResult(null)} />
    </section>
  );
}
