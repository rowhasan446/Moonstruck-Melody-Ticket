'use client';
import { useEffect, useRef, useState } from 'react';
import { EVENT, PRICE, taka } from '@/lib/config';

const START = new Date(EVENT.startsAt).getTime();
const DAY = 864e5;

// The moon waxes over the last 30 days and is full when the concert begins.
function Moon({ left }) {
  const lit = left === null ? 0.62 : Math.min(1, Math.max(0.08, 1 - left / (30 * DAY)));
  // Terminator of a waxing moon: an ellipse whose width follows the lit fraction.
  const k = (1 - 2 * lit) * 100;
  const shade = `M100 -4A104 104 0 0 0 100 204A${Math.abs(k) + 0.01} 104 0 0 ${k > 0 ? 0 : 1} 100 -4Z`;
  return (
    <svg className="moon" viewBox="0 0 200 200" aria-hidden="true">
      <defs>
        <filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="5" /></filter>
        <mask id="lit" maskUnits="userSpaceOnUse" x="-10" y="-10" width="220" height="220">
          <rect x="-10" y="-10" width="220" height="220" fill="#fff" />
          {lit < 1 && <path d={shade} fill="#1c1c1c" filter="url(#soft)" />}
        </mask>
      </defs>
      <g mask="url(#lit)" transform="rotate(-18 100 100)">
        <image href="/art/moon.webp" width="200" height="200" />
      </g>
    </svg>
  );
}

export default function Hero() {
  const ref = useRef(null);
  const [left, setLeft] = useState(null);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, START - Date.now()));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);

  // The scene leans very slightly with the pointer.
  const lean = (e) => {
    if (e.pointerType !== 'mouse') return;
    ref.current.style.setProperty('--px', (e.clientX / window.innerWidth - 0.5).toFixed(3));
    ref.current.style.setProperty('--py', (e.clientY / window.innerHeight - 0.5).toFixed(3));
  };

  const units = left === null ? [['days'], ['hours'], ['minutes'], ['seconds']] : [
    ['days', Math.floor(left / DAY)], ['hours', Math.floor(left / 36e5) % 24],
    ['minutes', Math.floor(left / 6e4) % 60], ['seconds', Math.floor(left / 1e3) % 60],
  ];
  return (
    <section className="hero" ref={ref} onPointerMove={lean}>
      <div className="hero-sky"><Moon left={left} /></div>
      <picture className="hero-photo">
        <source media="(max-width: 820px)" srcSet="/art/singer-moon.webp" width="892" height="1117" />
        <img src="/art/singer-crimson.webp" width="984" height="1065" alt="Priyanka Gope singing into a microphone in a crimson sari, with lamplit pavilions and water behind" fetchPriority="high" />
      </picture>
      <h1 className="hero-title"><span>Moonstruck</span> <span>Melody</span></h1>
      <div className="hero-body">
        <p className="hero-by">An evening of classical music with {EVENT.artist}</p>
        <p className="hero-when">{EVENT.dateLong}, {EVENT.time}<br />{EVENT.venue}, {EVENT.venueLine}</p>
        <div className="hero-act">
          <a className="btn" href="#reserve">Reserve your seat</a>
          <p>{taka(PRICE.general)}<br /><span>{taka(PRICE.student)} for university students</span></p>
        </div>
        {left === 0 ? <p className="count-done">The evening has begun.</p> : (
          <div className="count" role="timer" aria-label="Time until the concert begins">
            {units.map(([name, n]) => (
              <div key={name}>
                <b>{n === undefined ? '––' : String(n).padStart(2, '0').split('').map((c, i) => <i key={`${i}${c}`}>{c}</i>)}</b>
                <span>{n === 1 ? name.slice(0, -1) : name}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
