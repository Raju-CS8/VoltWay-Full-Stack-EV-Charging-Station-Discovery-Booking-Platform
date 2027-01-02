import { useEffect, useRef, type CSSProperties, type PointerEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'

// A real sequence: each step happens after the one before it.
const STEPS = [
  {
    title: 'Find your charger',
    text: 'Search the map and filter by connector, power and price before you leave.',
  },
  {
    title: 'Hold your slot',
    text: 'Reserve a time. The same slot cannot be given to two drivers.',
  },
  {
    title: 'Watch it charge',
    text: 'Energy and cost update live, and a receipt is ready when you finish.',
  },
]

const STARS = Array.from({ length: 40 }, (_, i) => ({
  left: `${(i * 37) % 100}%`,
  top: `${(i * 53) % 46}%`,
  animationDelay: `${(i % 7) * 0.6}s`,
}))

function Car() {
  return (
    <svg viewBox="0 0 520 190" className="vw-car" role="img" aria-label="Electric car">
      <defs>
        <linearGradient id="vwBody" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#dbeeff" />
          <stop offset="0.35" stopColor="#5f7fa6" />
          <stop offset="1" stopColor="#0d1b30" />
        </linearGradient>
        <linearGradient id="vwGlass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3ee7ff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#061222" />
        </linearGradient>
        <linearGradient id="vwBeam" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#dff8ff" stopOpacity="0.7" />
          <stop offset="1" stopColor="#dff8ff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <ellipse cx="258" cy="168" rx="240" ry="12" fill="#3ee7ff" opacity="0.18" />
      <polygon className="vw-beam" points="488,108 720,80 720,170 488,120" fill="url(#vwBeam)" />
      <path
        d="M22 132 Q20 96 66 88 L128 78 Q186 30 276 30 Q352 32 402 80 L462 92 Q498 100 498 126 L494 142 Q490 150 470 150 L46 150 Q24 148 22 132Z"
        fill="url(#vwBody)"
      />
      <path d="M146 78 Q196 42 262 42 L262 78Z M274 42 Q340 44 380 78 L274 78Z" fill="url(#vwGlass)" />
      <path d="M40 112 H480" stroke="#3ee7ff" strokeWidth="2.5" className="vw-pulse" />
      <rect x="468" y="102" width="28" height="8" rx="4" fill="#e9fbff" />
      <rect x="22" y="100" width="20" height="9" rx="4" fill="#ff5a4f" />
      <circle cx="98" cy="106" r="6" fill="#b6ff5c" className="vw-pulse" />
      {[130, 402].map((x) => (
        <g key={x} transform={`translate(${x} 148)`}>
          <circle r="36" fill="#03070d" />
          <g className="vw-wheel">
            <circle r="23" fill="none" stroke="#9fb6d4" strokeWidth="4" />
            <path d="M0-22V22M-22 0H22M-16-16L16 16M-16 16L16-16" stroke="#9fb6d4" strokeWidth="3" />
          </g>
          <circle r="6" fill="#3ee7ff" />
        </g>
      ))}
    </svg>
  )
}

export function LandingPage() {
  const { user } = useAuth()
  const root = useRef<HTMLElement>(null)

  useEffect(() => {
    const page = root.current
    if (!page) return

    const onScroll = () => {
      const range = document.documentElement.scrollHeight - window.innerHeight
      page.style.setProperty('--scroll', String(range > 0 ? window.scrollY / range : 0))
    }
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => entry.target.classList.toggle('is-on', entry.isIntersecting)),
      { threshold: 0.4 },
    )
    page.querySelectorAll('[data-reveal]').forEach((node) => observer.observe(node))
    window.addEventListener('scroll', onScroll, { passive: true })
    onScroll()

    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', onScroll)
    }
  }, [])

  // The login page forwards a signed-in user to the home page for their role.
  if (user) return <Navigate to="/login" replace />

  // The light in the sky follows the pointer.
  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    event.currentTarget.style.setProperty('--mx', `${event.clientX - box.left}px`)
    event.currentTarget.style.setProperty('--my', `${event.clientY - box.top}px`)
  }

  return (
    <main ref={root} className="vw">
      <style>{CSS}</style>
      <div className="vw-progress" aria-hidden="true" />

      <nav className="vw-nav">
        <span className="vw-brand">ChargeSlot</span>
        <Link to="/login" className="vw-btn vw-ghost">
          Log in
        </Link>
      </nav>

      <section className="vw-hero" onPointerMove={onPointerMove}>
        <div aria-hidden="true">
          {STARS.map((style, i) => (
            <i key={i} className="vw-star" style={style as CSSProperties} />
          ))}
          <div className="vw-skyline" />
        </div>

        <div className="vw-copy">
          <h1>
            <span>Your charger,</span>
            <span>waiting for you.</span>
          </h1>
          <p>Find an EV charging station, reserve your time and watch the power flow.</p>
          <div className="vw-actions">
            <Link to="/signup" className="vw-btn vw-solid">
              Create account
            </Link>
            <a href="#journey" className="vw-btn vw-ghost">
              See how it works
            </a>
          </div>
        </div>

        <div className="vw-scene">
          <div className="vw-road" aria-hidden="true" />
          <div className="vw-arrive">
            <Car />
          </div>
          <div className="vw-post" aria-hidden="true">
            <b />
          </div>
          <svg className="vw-cable" viewBox="0 0 200 100" aria-hidden="true">
            <path d="M196 8 C180 110 70 100 4 38" />
          </svg>
          <div className="vw-hud" aria-hidden="true">
            <span>Charging preview</span>
            <div>
              <b />
            </div>
          </div>
        </div>
      </section>

      <section id="journey" className="vw-journey">
        <h2>Three moves from empty to ready</h2>
        <ol>
          {STEPS.map((step, i) => (
            <li key={step.title} data-reveal>
              <span>{i + 1}</span>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="vw-final" data-reveal>
        <h2>Plug into your next drive</h2>
        <Link to="/signup" className="vw-btn vw-solid">
          Create account
        </Link>
        <p>
          Demonstration project: chargers and payments are simulated.{' '}
          <Link to="/terms">Terms</Link>
        </p>
      </section>
    </main>
  )
}

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Manrope:wght@400;600;800&family=Unbounded:wght@500;700&display=swap');
.vw{--cyan:#3ee7ff;--volt:#b6ff5c;--ink:#eef6ff;--soft:#9db1cc;background:#050b14;color:var(--ink);font-family:Manrope,system-ui,sans-serif;overflow-x:clip}
.vw h1,.vw h2,.vw h3,.vw-brand{font-family:Unbounded,Manrope,sans-serif}
.vw-progress{position:fixed;top:0;left:0;height:3px;width:100%;z-index:20;transform-origin:left;transform:scaleX(var(--scroll,0));background:linear-gradient(90deg,var(--cyan),var(--volt))}
.vw-nav{position:absolute;inset:0 0 auto;z-index:10;display:flex;justify-content:space-between;align-items:center;padding:20px clamp(16px,5vw,64px)}
.vw-btn{display:inline-block;border-radius:999px;padding:12px 26px;font-weight:800;transition:transform .25s,box-shadow .25s,background .25s}
.vw-btn:hover{transform:translateY(-3px)}
.vw-solid{background:var(--volt);color:#0a1604}
.vw-solid:hover{box-shadow:0 0 36px #b6ff5c88}
.vw-ghost{border:1px solid #ffffff38;background:#ffffff0d;backdrop-filter:blur(10px)}
.vw-ghost:hover{background:#ffffff1f}
.vw-hero{position:relative;min-height:100svh;display:flex;flex-direction:column;justify-content:space-between;overflow:hidden;padding-top:110px;background:radial-gradient(420px at var(--mx,70%) var(--my,30%),#3ee7ff26,transparent),linear-gradient(#030712,#0a1c36 62%,#1b2b4d 74%,#050b14 74%)}
.vw-star{position:absolute;width:2px;height:2px;border-radius:50%;background:#fff;animation:vw-twinkle 4s infinite}
.vw-skyline{position:absolute;left:0;right:0;bottom:26%;height:150px;opacity:.75;transform:translateX(calc(var(--scroll,0) * -140px));width:130%;background:repeating-linear-gradient(90deg,#071224 0 46px,transparent 46px 52px,#0a1830 52px 88px,transparent 88px 96px);clip-path:polygon(0 60%,8% 60%,8% 20%,16% 20%,16% 70%,27% 70%,27% 0,33% 0,33% 55%,48% 55%,48% 30%,57% 30%,57% 75%,70% 75%,70% 12%,78% 12%,78% 60%,90% 60%,90% 35%,100% 35%,100% 100%,0 100%)}
.vw-copy{position:relative;z-index:2;padding:0 clamp(16px,5vw,64px)}
.vw h1{font-size:clamp(2rem,6.4vw,5rem);line-height:1.08;letter-spacing:-.03em;margin:0}
.vw h1 span{display:block;animation:vw-rise 1.1s cubic-bezier(.2,.8,.2,1) both}
.vw h1 span+span{animation-delay:.18s;color:var(--soft)}
.vw-copy p{max-width:46ch;margin:18px 0 26px;font-size:1.1rem;color:var(--soft);animation:vw-rise 1.1s .4s both}
.vw-actions{display:flex;flex-wrap:wrap;gap:12px;animation:vw-rise 1.1s .55s both}
.vw-scene{position:relative;height:clamp(210px,36vw,340px)}
.vw-road{position:absolute;inset:auto -10% 0;height:42%;background:linear-gradient(#0d1a2e,#050b14);border-top:1px solid #3ee7ff55}
.vw-road::after{content:'';position:absolute;inset:62% 0 auto;height:4px;background:repeating-linear-gradient(90deg,#9db1cc88 0 60px,transparent 60px 120px);animation:vw-road 1s linear 3 forwards}
.vw-arrive{position:absolute;bottom:10%;left:clamp(0px,14vw,260px);width:min(560px,70vw);animation:vw-drive 2.8s cubic-bezier(.16,.84,.3,1) both}
.vw-car{display:block;width:100%;overflow:visible}
.vw-wheel{animation:vw-spin 2.8s cubic-bezier(.16,.84,.3,1) both}
.vw-beam{animation:vw-fade 1.2s 2.4s both reverse}
.vw-pulse{animation:vw-glow 2s 2.8s infinite}
.vw-post{position:absolute;right:clamp(12px,9vw,160px);bottom:22%;width:46px;height:68%;border-radius:14px 14px 4px 4px;background:linear-gradient(90deg,#1a2c48,#314d75,#14243c)}
.vw-post b{position:absolute;inset:14px 9px auto;height:34px;border-radius:6px;background:var(--cyan);box-shadow:0 0 30px var(--cyan)}
.vw-cable{position:absolute;right:clamp(35px,11vw,180px);bottom:16%;width:min(260px,28vw);fill:none;stroke:var(--volt);stroke-width:4;stroke-linecap:round;filter:drop-shadow(0 0 8px var(--volt));stroke-dasharray:14 8;animation:vw-fade .6s 2.8s both,vw-flow .8s linear infinite}
.vw-hud{position:absolute;right:clamp(12px,3vw,48px);top:0;width:190px;padding:12px 14px;border-radius:16px;background:#0b1930b3;border:1px solid #3ee7ff44;backdrop-filter:blur(12px);font-size:.8rem;animation:vw-rise 1s 2.9s both}
.vw-hud div{margin-top:8px;height:8px;border-radius:8px;background:#ffffff1a;overflow:hidden}
.vw-hud div b{display:block;height:100%;background:linear-gradient(90deg,var(--cyan),var(--volt));transform-origin:left;animation:vw-charge 6s 3s infinite}
.vw-journey{padding:120px clamp(16px,5vw,64px);max-width:1000px;margin:auto}
.vw h2{font-size:clamp(1.6rem,4vw,2.8rem);line-height:1.2;margin:0 0 48px}
.vw ol{list-style:none;padding:0;border-left:2px solid #3ee7ff33}
.vw li{position:relative;padding:28px 0 28px 48px;opacity:.25;transform:translateX(40px);transition:opacity .7s,transform .7s}
.vw li.is-on{opacity:1;transform:none}
.vw li>span{position:absolute;left:-19px;top:30px;width:36px;height:36px;display:grid;place-items:center;border-radius:50%;background:#050b14;border:2px solid var(--cyan);font-weight:800}
.vw li.is-on>span{box-shadow:0 0 24px var(--cyan)}
.vw li h3{margin:0 0 8px;font-size:1.3rem}
.vw li p,.vw-final p{color:var(--soft);max-width:52ch}
.vw-final{text-align:center;padding:110px 16px 60px;background:radial-gradient(60% 70% at 50% 100%,#15803d55,transparent)}
.vw-final p{margin:48px auto 0;font-size:.9rem}
.vw-final p a{color:var(--cyan);text-decoration:underline}
@keyframes vw-rise{from{opacity:0;transform:translateY(34px);filter:blur(8px)}}
@keyframes vw-drive{from{transform:translateX(-120vw)}}
@keyframes vw-spin{from{transform:rotate(-1440deg)}}
@keyframes vw-road{to{background-position:-120px 0}}
@keyframes vw-twinkle{50%{opacity:.15}}
@keyframes vw-glow{50%{opacity:.35}}
@keyframes vw-fade{from{opacity:0}}
@keyframes vw-flow{to{stroke-dashoffset:-22}}
@keyframes vw-charge{from{transform:scaleX(.08)}80%,to{transform:scaleX(1)}}
@media (max-width:640px){.vw-hud{display:none}}
@media (prefers-reduced-motion:reduce){.vw *,.vw *::after{animation:none!important;transition:none!important}.vw li{opacity:1;transform:none}}
`