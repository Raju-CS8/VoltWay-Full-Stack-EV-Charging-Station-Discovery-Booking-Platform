import { useState, type PointerEvent, type ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'

/** Control-room frame shared by the admin pages. */
export function AdminLayout({ title, status, children }: { title: string; status: string; children: ReactNode }) {
  const { logout } = useAuth()
  const [failed, setFailed] = useState(false)

  // A soft light follows the pointer across the room.
  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    event.currentTarget.style.setProperty('--mx', `${event.clientX}px`)
    event.currentTarget.style.setProperty('--my', `${event.clientY}px`)
  }

  return (
    <main className="ad" onPointerMove={onPointerMove}>
      <style>{CSS}</style>
      <div className="ad-floor" aria-hidden="true" />

      <nav className="ad-nav">
        <span className="ad-brand">ChargeSlot control</span>
        <NavLink to="/admin" end>Stations</NavLink>
        <NavLink to="/admin/users">Users</NavLink>
        <NavLink to="/settings">Settings</NavLink>
        <button type="button" onClick={() => logout().catch(() => setFailed(true))}>
          Log out
        </button>
      </nav>

      <div className="ad-body">
        <header className="ad-head">
          <div className="ad-radar" aria-hidden="true">
            <i />
            <b />
          </div>
          <div>
            <h1>{title}</h1>
            <p role="status">{status}</p>
          </div>
        </header>
        {failed && (
          <p role="alert" className="text-danger">
            Could not log out. Try again.
          </p>
        )}
        {children}
      </div>
    </main>
  )
}

// Redefines the theme variables so every control inside turns dark.
const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Manrope:wght@400;600;800&family=Unbounded:wght@500;700&display=swap');
.ad{--surface:#050b14;--card:#0b1830;--text:#eef6ff;--muted:#9db1cc;--border:#27405f;--primary:#b6ff5c;--on-primary:#0a1604;--danger:#ff9a90;color-scheme:dark;position:relative;min-height:100svh;overflow:hidden;color:var(--text);font-family:Manrope,system-ui,sans-serif;background:radial-gradient(500px at var(--mx,70%) var(--my,10%),#3ee7ff1c,transparent),linear-gradient(#030712,#0a1830 70%,#050b14)}
.ad h1,.ad h2,.ad-brand{font-family:Unbounded,Manrope,sans-serif}
.ad-floor{position:fixed;inset:55% -50% 0;background:linear-gradient(#3ee7ff22 1px,transparent 1px) 0 0/100% 44px,linear-gradient(90deg,#3ee7ff22 1px,transparent 1px) 0 0/64px 100%;transform:perspective(320px) rotateX(58deg);transform-origin:top;animation:ad-floor 2.5s linear infinite;pointer-events:none}
.ad-nav{position:relative;z-index:2;display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:14px clamp(16px,5vw,56px);border-bottom:1px solid #3ee7ff22;background:#050b14aa;backdrop-filter:blur(14px)}
.ad-brand{margin-right:auto;font-weight:700}
.ad-nav a,.ad-nav button{padding:8px 16px;border-radius:999px;color:var(--muted);font-weight:600;transition:background .2s,color .2s}
.ad-nav a:hover,.ad-nav button:hover{color:var(--text);background:#ffffff12}
.ad-nav a.active{color:var(--on-primary);background:var(--primary)}
.ad-body{position:relative;z-index:1;width:min(920px,100%);margin:auto;padding:40px 16px 80px;display:grid;gap:24px}
.ad-head{display:flex;align-items:center;gap:22px}
.ad h1{font-size:clamp(1.5rem,4vw,2.4rem);line-height:1.2;margin:0}
.ad-head p{color:var(--muted);margin-top:6px}
.ad-radar{position:relative;flex:none;width:92px;height:92px;border-radius:50%;overflow:hidden;border:1px solid #3ee7ff66;background:repeating-radial-gradient(circle,transparent 0 14px,#3ee7ff33 14px 15px);box-shadow:0 0 40px #3ee7ff33}
.ad-radar i{position:absolute;inset:0;background:conic-gradient(#3ee7ff99,transparent 25%);animation:ad-spin 3s linear infinite}
.ad-radar b{position:absolute;left:62%;top:30%;width:7px;height:7px;border-radius:50%;background:var(--primary);box-shadow:0 0 12px var(--primary);animation:ad-blink 3s infinite}
.ad-panel{padding:22px;border-radius:22px;border:1px solid #3ee7ff2e;background:linear-gradient(150deg,#102444cc,#081222cc);box-shadow:0 24px 60px #0007,inset 0 1px #ffffff14;backdrop-filter:blur(10px);animation:ad-in .6s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(var(--i,0) * 80ms);transition:transform .25s,border-color .25s}
.ad-panel:hover{transform:translateY(-3px);border-color:#3ee7ff77}
.ad input{background:#07111f;color:var(--text)}
.ad input:focus{border-color:#3ee7ff;box-shadow:0 0 0 4px #3ee7ff22}
.ad-avatar{display:grid;place-items:center;flex:none;width:48px;height:48px;border-radius:14px;font-weight:800;color:#04101c;background:linear-gradient(140deg,#dff8ff,var(--tone,#3ee7ff));box-shadow:0 0 22px #3ee7ff44}
@keyframes ad-spin{to{transform:rotate(360deg)}}
@keyframes ad-blink{40%{opacity:.15}}
@keyframes ad-floor{to{background-position:0 44px,0 0}}
@keyframes ad-in{from{opacity:0;transform:translateY(24px) scale(.97)}}
@media (prefers-reduced-motion:reduce){.ad *{animation:none!important;transition:none!important}}
`