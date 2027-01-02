import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

/** Split-screen frame: an animated charging bay beside the form. */
export function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="au">
      <style>{CSS}</style>

      <aside className="au-stage">
        <Link to="/" className="au-brand">
          ChargeSlot
        </Link>

        <svg viewBox="0 0 420 300" className="au-art" aria-hidden="true">
          <ellipse cx="210" cy="262" rx="180" ry="16" fill="#3ee7ff" opacity=".14" />
          <rect x="300" y="70" width="62" height="190" rx="16" fill="#1b2f4f" />
          <rect x="312" y="88" width="38" height="46" rx="8" fill="#3ee7ff" className="au-screen" />
          <path d="M318 178 C318 290 200 280 188 226" className="au-cable" />
          <path
            d="M30 222 Q30 190 70 182 L112 176 Q150 134 208 134 Q262 136 292 180 L300 182 Q312 190 310 226 Q308 238 292 238 L46 238 Q30 236 30 222Z"
            fill="#4d6b93"
          />
          <path d="M126 176 Q158 145 200 145 L200 176Z M210 145 Q252 148 274 176 L210 176Z" fill="#0b2238" />
          <path d="M46 204 H298" stroke="#3ee7ff" strokeWidth="3" />
          {[94, 246].map((x) => (
            <g key={x}>
              <circle cx={x} cy="238" r="27" fill="#03070d" />
              <circle cx={x} cy="238" r="13" fill="none" stroke="#9fb6d4" strokeWidth="4" />
            </g>
          ))}
          <path d="M214 60 L186 108 H208 L196 142 L240 90 H216 L232 60Z" fill="#b6ff5c" className="au-bolt" />
        </svg>

        <p className="au-line">Plug in. Book ahead. Drive on.</p>
      </aside>

      <section className="au-panel">
        <div className="au-card">
          <h1>{title}</h1>
          {children}
        </div>
      </section>
    </main>
  )
}

// The variables are redefined here, so the shared form fields turn dark too.
const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Manrope:wght@400;600;800&family=Unbounded:wght@500;700&display=swap');
.au{--surface:#050b14;--card:#0b1830;--text:#eef6ff;--muted:#9db1cc;--border:#27405f;--primary:#b6ff5c;--on-primary:#0a1604;--danger:#ff9a90;color-scheme:dark;min-height:100svh;display:grid;background:#050b14;color:var(--text);font-family:Manrope,system-ui,sans-serif}
.au h1,.au-brand,.au-line{font-family:Unbounded,Manrope,sans-serif}
.au-stage{position:relative;display:flex;flex-direction:column;justify-content:space-between;align-items:center;gap:12px;padding:24px;overflow:hidden;background:radial-gradient(circle at 60% 40%,#3ee7ff2b,transparent 55%),linear-gradient(#030712,#0b1f3b)}
.au-stage::after{content:'';position:absolute;inset:auto 0 0;height:30%;background:repeating-linear-gradient(90deg,#3ee7ff1f 0 1px,transparent 1px 48px);transform:perspective(240px) rotateX(55deg);transform-origin:bottom}
.au-brand{align-self:flex-start;font-weight:700;position:relative;z-index:1}
.au-art{position:relative;z-index:1;width:min(520px,100%);animation:au-in 1.4s cubic-bezier(.16,.84,.3,1) both}
.au-line{position:relative;z-index:1;font-size:clamp(1rem,2vw,1.5rem);text-align:center}
.au-cable{fill:none;stroke:#b6ff5c;stroke-width:5;stroke-linecap:round;stroke-dasharray:14 9;filter:drop-shadow(0 0 7px #b6ff5c);animation:au-flow .8s linear infinite}
.au-bolt{filter:drop-shadow(0 0 14px #b6ff5c);animation:au-float 3s ease-in-out infinite}
.au-screen{animation:au-glow 2.4s ease-in-out infinite}
.au-panel{display:grid;place-items:center;padding:32px 16px}
.au-card{width:min(420px,100%);display:grid;gap:22px;padding:30px;border-radius:24px;background:linear-gradient(160deg,#0e1f3bcc,#081222cc);border:1px solid #3ee7ff33;box-shadow:0 30px 80px #0009,0 0 60px #3ee7ff14;animation:au-rise .8s cubic-bezier(.2,.8,.2,1) both}
.au h1{font-size:1.5rem;line-height:1.3;margin:0}
.au input:not([type=radio]):not([type=checkbox]){background:#07111f;color:var(--text);transition:border-color .2s,box-shadow .2s}
.au input:focus{border-color:#3ee7ff;box-shadow:0 0 0 4px #3ee7ff22}
.au input:-webkit-autofill{-webkit-box-shadow:0 0 0 40px #0d2340 inset;-webkit-text-fill-color:#eef6ff}
.au input[type=radio],.au input[type=checkbox]{accent-color:#b6ff5c}
.au button[type=submit]{transition:transform .2s,box-shadow .2s}
.au button[type=submit]:hover:not(:disabled){transform:translateY(-2px);box-shadow:0 0 34px #b6ff5c77}
@media (min-width:900px){.au{grid-template-columns:1.15fr 1fr}.au-stage{padding:32px 40px 60px}}
@media (max-width:899px){.au-art{width:min(260px,70%)}.au-line{display:none}}
@keyframes au-in{from{opacity:0;transform:translateX(-60px)}}
@keyframes au-rise{from{opacity:0;transform:translateY(28px)}}
@keyframes au-flow{to{stroke-dashoffset:-23}}
@keyframes au-float{50%{transform:translateY(-10px)}}
@keyframes au-glow{50%{opacity:.4}}
@media (prefers-reduced-motion:reduce){.au *{animation:none!important;transition:none!important}}
`