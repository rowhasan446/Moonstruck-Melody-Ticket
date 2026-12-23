'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

// The four strings of a tanpura: Pa, Sa, Sa, and the low Sa.
const NOTES = [155.56, 207.65, 207.65, 103.83];
const Y = [30, 62, 94, 126];

// Karplus-Strong plucked string, softened and long-ringing like a tanpura.
function pluckBuffer(ctx, hz) {
  const rate = ctx.sampleRate, len = rate * 6, period = rate / hz, n = Math.floor(period);
  const buf = ctx.createBuffer(1, len, rate), out = buf.getChannelData(0);
  const line = new Float32Array(n + 1);
  let last = 0;
  for (let i = 0; i <= n; i++) { last = last * 0.55 + (Math.random() * 2 - 1) * 0.45; line[i] = last; }
  for (let i = 0, p = 0; i < len; i++) {
    const q = (p + 1) % (n + 1);
    out[i] = line[p] * Math.min(1, i / 300) * Math.min(1, (len - i) / rate);
    line[p] = (line[p] * 0.52 + line[q] * 0.48) * 0.9988;
    p = q;
  }
  return buf;
}

export default function Strings() {
  const paths = useRef([]);
  const state = useRef(NOTES.map(() => ({ t: -99, x: 500, amp: 0 })));
  const raf = useRef(0);
  const audio = useRef(null);
  const lastY = useRef(null);
  const [on, setOn] = useState(false);

  const draw = useCallback(function frame(now) {
    let alive = false;
    state.current.forEach((s, i) => {
      const t = (now - s.t) / 1000, a = s.amp * Math.exp(-t * 1.5);
      const d = a > 0.15 ? a * Math.sin(t * 2 * Math.PI * (9 - i)) : 0;
      if (d) alive = true;
      paths.current[i]?.setAttribute('d', `M0 ${Y[i]}Q${s.x} ${Y[i] + d * 2} 1000 ${Y[i]}`);
    });
    raf.current = alive ? requestAnimationFrame(frame) : 0;
  }, []);

  const pluck = useCallback((i, x = 500, amp = 13) => {
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      state.current[i] = { t: performance.now(), x, amp };
      if (!raf.current) raf.current = requestAnimationFrame(draw);
    }
    const a = audio.current;
    if (a?.ctx.state === 'running' && a.on) {
      const src = a.ctx.createBufferSource(), g = a.ctx.createGain();
      src.buffer = a.bufs[i]; g.gain.value = 0.5;
      src.connect(g).connect(a.out); src.start();
    }
  }, [draw]);

  // Visual pluck when the pointer crosses a string.
  const cross = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const y = ((e.clientY - r.top) / r.height) * 156, x = ((e.clientX - r.left) / r.width) * 1000;
    if (lastY.current !== null) Y.forEach((sy, i) => { if ((lastY.current - sy) * (y - sy) < 0) pluck(i, x); });
    lastY.current = y;
  };

  const toggle = () => {
    if (!audio.current) {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const out = ctx.createGain(), lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 3200;
      out.connect(lp).connect(ctx.destination);
      audio.current = { ctx, out, bufs: NOTES.map((h) => pluckBuffer(ctx, h)), on: false };
    }
    const a = audio.current;
    a.on = !on;
    a.ctx.resume();
    a.out.gain.setTargetAtTime(on ? 0 : 0.55, a.ctx.currentTime, on ? 0.35 : 0.1);
    setOn(!on);
  };

  useEffect(() => {
    if (!on) return;
    let i = 0;
    const go = () => { pluck(i % 4, 380 + Math.random() * 240, 11); i++; };
    const first = setTimeout(go, 150), t = setInterval(go, 1050);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [on, pluck]);
  useEffect(() => () => { cancelAnimationFrame(raf.current); audio.current?.ctx.close(); }, []);

  return (
    <section className="strings" aria-label="Tanpura">
      <div className="strings-field" onPointerMove={cross} onPointerLeave={() => { lastY.current = null; }}>
        <svg viewBox="0 0 1000 156" preserveAspectRatio="none" aria-hidden="true">
          {Y.map((y, i) => <path key={y} ref={(el) => { paths.current[i] = el; }} d={`M0 ${y}Q500 ${y} 1000 ${y}`} style={{ strokeWidth: [1.3, 1, 1, 2.2][i] }} />)}
        </svg>
      </div>
      <button type="button" className="strings-btn" onClick={toggle} aria-pressed={on}>
        <svg viewBox="0 0 24 24" aria-hidden="true">{on ? <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" /> : <path d="M8 5l11 7-11 7z" />}</svg>
        {on ? 'Quiet the tanpura' : 'Play the tanpura'}
      </button>
    </section>
  );
}
