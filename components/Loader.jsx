// Entirely CSS-driven: it plays before JavaScript arrives and always finishes.
// The house in the logo is drawn, the musician appears, then an arch opens onto the page.
const ARCH = 'M-50 62V-17A8 8 0 0 1-46-29A9 9 0 0 1-37-41A9 9 0 0 1-24-51A9 9 0 0 1-10-57Q-4-58 0-63Q4-58 10-57A9 9 0 0 1 24-51A9 9 0 0 1 37-41A9 9 0 0 1 46-29A8 8 0 0 1 50-17V62Z';

export default function Loader() {
  return (
    <div className="loader" role="status" aria-label="Loading Moonstruck Melody">
      <svg className="loader-veil" viewBox="-100 -100 200 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <mask id="veil" maskUnits="userSpaceOnUse" x="-100" y="-100" width="200" height="200">
            <rect x="-100" y="-100" width="200" height="200" fill="#fff" />
            <path className="loader-hole" d={ARCH} fill="#000" />
          </mask>
          <radialGradient id="veil-glow" r=".5"><stop offset="0" stopColor="#43103f" /><stop offset="1" stopColor="#1b0621" /></radialGradient>
        </defs>
        <rect x="-100" y="-100" width="200" height="200" fill="url(#veil-glow)" mask="url(#veil)" />
        <path className="loader-hole loader-rim" d={ARCH} />
      </svg>
      <svg className="loader-logo" viewBox="95 55 395 430" aria-hidden="true">
        <path className="loader-house" pathLength="1" d="M153 384V184H113L292 69L470 184H430V384" />
        <image className="loader-figure" href="/art/logo-figure.webp" x="95" y="55" width="395" height="430" />
        <g className="loader-strings"><path d="M338 140L323 345" /><path d="M341 140L327 345" /></g>
        <image className="loader-words" href="/art/logo-words.webp" x="95" y="55" width="395" height="430" />
      </svg>
    </div>
  );
}
