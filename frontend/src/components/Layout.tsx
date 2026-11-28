import { NavLink, Outlet, Link, useLocation } from 'react-router-dom'
import { Activity, FileText, LayoutDashboard, PlayCircle } from 'lucide-react'

const nav = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/materials', label: 'Materials', icon: FileText },
  { to: '/setup', label: 'Simulation', icon: PlayCircle },
]

export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2.5" aria-label="MediSim home">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-teal-500 to-teal-700 text-white shadow-sm">
        <Activity className="h-5 w-5" />
      </span>
      <span className="text-lg font-extrabold tracking-tight text-navy-900">Medi<span className="text-teal-600">Sim</span></span>
    </Link>
  )
}

export default function Layout() {
  const wide = useLocation().pathname === '/room'
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <nav className="flex items-center gap-1" aria-label="Main">
            {nav.map(({ to, label, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end}
                className={({ isActive }) => `flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${isActive ? 'bg-teal-50 text-teal-700' : 'text-slate-600 hover:bg-slate-100 hover:text-navy-900'}`}>
                <Icon className="h-4 w-4" /><span className="hidden sm:inline">{label}</span>
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      {import.meta.env.VITE_PREVIEW === '1' && (
        <div className="border-b border-violet-200 bg-violet-50 px-4 py-2 text-center text-xs text-violet-900">
          <strong>Preview build.</strong> This copy runs without the MediSim backend, so live voice, uploads and AI assessment are off. Open the labelled sample session from the dashboard to see the results page.
        </div>
      )}
      <main className={wide ? 'w-full flex-1 px-3 py-3' : 'mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6'}><Outlet /></main>
      <footer className="border-t border-slate-200/70 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-5 text-xs leading-relaxed text-slate-500 sm:px-6">
          <strong className="text-slate-700">Educational use only.</strong> MediSim is a practice simulator, not a medical device or a patient consultation service.
          All patients are fictional. Do not upload real patient records or identifiable clinical information. Simulated performance assesses verbal
          procedural knowledge only and does not certify clinical competence.
        </div>
      </footer>
    </div>
  )
}
