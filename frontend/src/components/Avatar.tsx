import type { ReactNode } from 'react'
/* Simple original SVG portraits for the two characters. */

export function PatientPortrait({ sex = 'male' }: { sex?: 'male' | 'female' }) {
  const hair = '#9aa3ad'
  return (
    <svg viewBox="0 0 120 120" className="h-full w-full" aria-hidden>
      <defs>
        <linearGradient id="pbg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#e0f2fe" /><stop offset="1" stopColor="#bae6fd" /></linearGradient>
      </defs>
      <rect width="120" height="120" fill="url(#pbg)" />
      {/* pillow */}
      <ellipse cx="60" cy="58" rx="46" ry="30" fill="#f8fafc" />
      {/* gown */}
      <path d="M18 120c3-24 20-36 42-36s39 12 42 36z" fill="#7dd3c8" />
      <path d="M50 86l10 10 10-10" fill="none" stroke="#5eb8ad" strokeWidth="3" />
      {/* neck + head */}
      <rect x="52" y="70" width="16" height="16" rx="6" fill="#e8b48f" />
      <ellipse cx="60" cy="54" rx="20" ry="23" fill="#f1c39f" />
      {sex === 'male'
        ? <path d="M40 50c0-16 9-24 20-24s20 8 20 24c-3-7-8-10-12-11-6 4-17 5-28 11z" fill={hair} />
        : <path d="M38 60c-2-22 8-34 22-34s24 12 22 34c-3-10-6-16-10-20-8 4-20 4-30 4-2 4-3 10-4 16z" fill={hair} />}
      <ellipse cx="52" cy="56" rx="2.2" ry="2.6" fill="#33302e" />
      <ellipse cx="68" cy="56" rx="2.2" ry="2.6" fill="#33302e" />
      <path d="M48 50q4-3 8-1M64 49q4-2 8 1" stroke="#7c736c" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <path d="M54 67q6 3 12 0" stroke="#b5735a" strokeWidth="2" fill="none" strokeLinecap="round" />
      {/* nasal cannula-free, slight worry lines */}
      <path d="M56 45h8" stroke="#d9a785" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  )
}

export function ExaminerPortrait() {
  return (
    <svg viewBox="0 0 120 120" className="h-full w-full" aria-hidden>
      <defs>
        <linearGradient id="ebg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#e2e8f0" /><stop offset="1" stopColor="#cbd5e1" /></linearGradient>
      </defs>
      <rect width="120" height="120" fill="url(#ebg)" />
      {/* white coat */}
      <path d="M14 120c3-26 22-38 46-38s43 12 46 38z" fill="#ffffff" />
      <path d="M48 84l12 22 12-22" fill="#14305a" />
      <path d="M48 84l-6 36M72 84l6 36" stroke="#e2e8f0" strokeWidth="2" />
      {/* stethoscope */}
      <path d="M44 86c-4 14 2 22 10 22M76 86c4 14-2 22-10 22" stroke="#0f766e" strokeWidth="3" fill="none" strokeLinecap="round" />
      <circle cx="60" cy="110" r="4" fill="#0f766e" />
      {/* badge */}
      <rect x="78" y="96" width="14" height="8" rx="2" fill="#0d9488" />
      {/* head */}
      <rect x="52" y="66" width="16" height="18" rx="6" fill="#c98e6b" />
      <ellipse cx="60" cy="50" rx="19" ry="22" fill="#d9a07b" />
      <path d="M41 48c-1-16 8-25 19-25s21 8 19 25c-2-8-6-12-10-13-8 3-18 4-28 13z" fill="#2b2522" />
      <circle cx="52.5" cy="52" r="5.5" fill="none" stroke="#1e293b" strokeWidth="1.6" />
      <circle cx="67.5" cy="52" r="5.5" fill="none" stroke="#1e293b" strokeWidth="1.6" />
      <path d="M58 52h4" stroke="#1e293b" strokeWidth="1.6" />
      <circle cx="52.5" cy="52" r="1.8" fill="#1e293b" />
      <circle cx="67.5" cy="52" r="1.8" fill="#1e293b" />
      <path d="M54 63q6 2.5 12 0" stroke="#8a4f3a" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  )
}

export function CharacterCard({ name, role, speaking, tone, children, status }: {
  name: string; role: string; speaking: boolean; tone: 'patient' | 'mentor'; children: ReactNode; status?: string
}) {
  const ring = tone === 'patient' ? 'rgba(14,165,233,0.45)' : 'rgba(13,148,136,0.45)'
  const accent = tone === 'patient' ? 'text-sky-700 bg-sky-50 ring-sky-200' : 'text-teal-700 bg-teal-50 ring-teal-200'
  return (
    <div className="card flex items-center gap-4 p-4">
      <div
        className={`relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl ring-2 sm:h-24 sm:w-24 ${tone === 'patient' ? 'ring-sky-200' : 'ring-teal-200'} ${speaking ? 'speaking' : ''}`}
        style={{ ['--ring' as string]: ring }}
      >
        {children}
      </div>
      <div className="min-w-0">
        <span className={`chip ring-1 ${accent}`}>{role}</span>
        <div className="mt-1 truncate font-semibold text-navy-900">{name}</div>
        <div className="mt-1 h-5 text-xs text-slate-500">
          {speaking
            ? <span className={`eq inline-flex h-4 items-end gap-0.5 ${tone === 'patient' ? 'text-sky-500' : 'text-teal-500'}`}>
                {[0, 1, 2, 3].map(i => <span key={i} className="block h-4 w-1 rounded bg-current" />)}
                <span className="ml-2 !animate-none text-slate-500">Speaking</span>
              </span>
            : status}
        </div>
      </div>
    </div>
  )
}
