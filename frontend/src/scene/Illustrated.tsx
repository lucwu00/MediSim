/* Illustrated fallback scene, used when photorealistic assets have not been generated.
   Mouths scale with the CSS variables --pl (patient) / --el (examiner) for a lightweight speaking animation. */
import type { VisualAction } from './types'

const SKIN = '#e9b896', SKIN_D = '#d39c78', SKIN2 = '#c98e6b', SKIN2_D = '#b47a58'

export function IllustratedRoom() {
  return (
    <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden>
      <defs>
        <linearGradient id="wall" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#eef2f4" /><stop offset="1" stopColor="#dfe6ea" /></linearGradient>
        <linearGradient id="floor" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#c9d2d8" /><stop offset="1" stopColor="#aab6be" /></linearGradient>
        <linearGradient id="win" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#dff3ff" /><stop offset="1" stopColor="#b9dcf0" /></linearGradient>
        <linearGradient id="curt" x1="0" x2="1"><stop offset="0" stopColor="#5fb7ad" /><stop offset=".5" stopColor="#7fcbc1" /><stop offset="1" stopColor="#4fa89e" /></linearGradient>
        <radialGradient id="light" cx=".25" cy=".25" r=".8"><stop offset="0" stopColor="#fff" stopOpacity=".55" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width="1600" height="640" fill="url(#wall)" />
      <rect y="640" width="1600" height="260" fill="url(#floor)" />
      <path d="M0 640h1600" stroke="#9aa7b0" strokeWidth="3" />
      {[...Array(9)].map((_, i) => <path key={i} d={`M${i * 200 - 100} 900L${i * 200 + 60} 640`} stroke="#b9c4cb" strokeWidth="2" opacity=".6" />)}
      {/* window with blinds */}
      <rect x="170" y="120" width="330" height="300" rx="6" fill="#cfd8dd" />
      <rect x="182" y="132" width="306" height="276" fill="url(#win)" />
      {[...Array(13)].map((_, i) => <rect key={i} x="182" y={138 + i * 21} width="306" height="9" fill="#f6f9fb" opacity=".85" />)}
      {/* curtain rail + curtain */}
      <rect x="0" y="40" width="1600" height="10" fill="#c3ccd2" />
      <path d="M0 50h120c-8 120 10 300-6 590H0z" fill="url(#curt)" />
      {[20, 50, 80].map(x => <path key={x} d={`M${x} 50c-6 200 8 400-4 590`} stroke="#3f978d" strokeWidth="3" opacity=".35" fill="none" />)}
      {/* wall monitor */}
      <rect x="1090" y="150" width="240" height="160" rx="12" fill="#1f2a33" />
      <rect x="1104" y="164" width="212" height="132" rx="6" fill="#0b1419" />
      <path d="M1112 230h30l10-25 14 50 12-38 8 13h40l8-14 12 30 10-16h50" stroke="#34d399" strokeWidth="3" fill="none" />
      <text x="1120" y="200" fill="#38bdf8" fontSize="22" fontFamily="sans-serif">SpO₂ 90</text>
      <text x="1230" y="200" fill="#fbbf24" fontSize="22" fontFamily="sans-serif">RR 24</text>
      <text x="1120" y="285" fill="#34d399" fontSize="22" fontFamily="sans-serif">HR 98</text>
      <rect x="1205" y="310" width="10" height="90" fill="#aab4bb" />
      {/* hand rub dispenser + sink */}
      <rect x="1430" y="260" width="56" height="96" rx="10" fill="#f8fafc" stroke="#c7d0d6" strokeWidth="3" />
      <rect x="1446" y="300" width="24" height="30" rx="4" fill="#5eead4" opacity=".8" />
      <rect x="1400" y="470" width="180" height="26" rx="6" fill="#e5eaee" stroke="#c7d0d6" strokeWidth="3" />
      <path d="M1480 470v-50h24" stroke="#9aa7b0" strokeWidth="8" fill="none" strokeLinecap="round" />
      {/* skirting cabinet */}
      <rect x="1380" y="496" width="220" height="144" fill="#dfe6ea" stroke="#c7d0d6" strokeWidth="3" />
      <rect width="1600" height="900" fill="url(#light)" />
    </svg>
  )
}

export function IllustratedPatient({ sex }: { sex: 'male' | 'female' }) {
  const hair = sex === 'male' ? '#8e959c' : '#5b524c'
  return (
    <svg viewBox="0 0 520 640" className="h-full w-full" preserveAspectRatio="xMidYMax meet" aria-hidden>
      <defs>
        <linearGradient id="gown" x1="0" x2="1"><stop offset="0" stopColor="#9fd0e8" /><stop offset="1" stopColor="#7cb8d6" /></linearGradient>
        <linearGradient id="mat" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#e2e8ec" /></linearGradient>
      </defs>
      {/* bed */}
      <ellipse cx="260" cy="628" rx="250" ry="12" fill="#000" opacity=".12" />
      <rect x="20" y="430" width="480" height="70" rx="16" fill="url(#mat)" stroke="#cfd6db" strokeWidth="3" />
      <rect x="30" y="500" width="460" height="24" rx="6" fill="#8b98a2" />
      <rect x="50" y="524" width="14" height="104" fill="#7b8790" /><rect x="456" y="524" width="14" height="104" fill="#7b8790" />
      <path d="M20 440 Q10 300 80 250 L120 250 L100 440z" fill="#eef2f4" stroke="#cfd6db" strokeWidth="3" />
      {/* legs */}
      <path d="M200 470 h50 v120 h-48z" fill="#6aa8c6" /><path d="M262 470 h50 v118 h-48z" fill="#6aa8c6" />
      <ellipse cx="226" cy="596" rx="30" ry="10" fill="#e6edf1" /><ellipse cx="288" cy="594" rx="30" ry="10" fill="#e6edf1" />
      {/* torso */}
      <path d="M170 470 C165 380 180 290 260 280 C340 290 355 380 350 470 Z" fill="url(#gown)" />
      <path d="M240 290 l20 30 l20 -30" fill="none" stroke="#6ba5c3" strokeWidth="4" />
      {[...Array(6)].map((_, i) => <circle key={i} cx={200 + (i % 3) * 60} cy={340 + Math.floor(i / 3) * 70} r="5" fill="#fff" opacity=".45" />)}
      {/* arms */}
      <path d="M178 300 C150 340 150 410 190 460" stroke="url(#gown)" strokeWidth="44" fill="none" strokeLinecap="round" />
      <path d="M342 300 C370 340 370 410 330 460" stroke="url(#gown)" strokeWidth="44" fill="none" strokeLinecap="round" />
      <ellipse cx="205" cy="468" rx="24" ry="16" fill={SKIN} /><ellipse cx="315" cy="468" rx="24" ry="16" fill={SKIN} />
      {/* neck + head */}
      <rect x="240" y="235" width="40" height="55" rx="16" fill={SKIN_D} />
      <g className="breath-head">
        <ellipse cx="260" cy="190" rx="58" ry="68" fill={SKIN} />
        <ellipse cx="203" cy="195" rx="10" ry="16" fill={SKIN_D} /><ellipse cx="317" cy="195" rx="10" ry="16" fill={SKIN_D} />
        {sex === 'male'
          ? <path d="M202 175 C200 128 228 112 262 112 C298 112 322 132 318 176 C312 150 296 140 280 138 C262 150 232 152 202 175z" fill={hair} />
          : <path d="M198 210 C188 140 220 110 262 110 C306 110 334 140 324 212 C318 170 306 148 290 140 C268 152 230 150 212 162 C204 176 200 192 198 210z" fill={hair} />}
        <path d="M228 172 q12 -6 24 -1 M270 171 q12 -5 24 1" stroke="#6b625b" strokeWidth="4" fill="none" strokeLinecap="round" />
        <ellipse cx="240" cy="190" rx="6" ry="7" fill="#2b2522" /><ellipse cx="282" cy="190" rx="6" ry="7" fill="#2b2522" />
        <circle cx="242" cy="188" r="2" fill="#fff" /><circle cx="284" cy="188" r="2" fill="#fff" />
        <path d="M256 196 q-6 20 2 24 q6 2 10 -2" stroke={SKIN_D} strokeWidth="3" fill="none" />
        <path d="M232 160 q30 -8 58 0" stroke={SKIN_D} strokeWidth="2" opacity=".5" fill="none" />
        <g className="mouth-p" style={{ transformOrigin: '262px 236px' }}><ellipse cx="262" cy="236" rx="15" ry="6" fill="#7a3b33" /></g>
        <path d="M246 232 q16 -5 32 0" stroke="#a8604c" strokeWidth="3" fill="none" strokeLinecap="round" />
      </g>
    </svg>
  )
}

export function IllustratedExaminer() {
  return (
    <svg viewBox="0 0 360 760" className="h-full w-full" preserveAspectRatio="xMidYMax meet" aria-hidden>
      <ellipse cx="180" cy="752" rx="120" ry="8" fill="#000" opacity=".12" />
      {/* legs */}
      <rect x="128" y="520" width="44" height="230" rx="12" fill="#1e3a5f" /><rect x="188" y="520" width="44" height="230" rx="12" fill="#1e3a5f" />
      {/* coat */}
      <path d="M90 250 C95 200 140 185 180 185 C220 185 265 200 270 250 L290 600 L70 600 Z" fill="#fbfcfd" stroke="#dbe2e7" strokeWidth="3" />
      <path d="M150 190 L180 300 L210 190" fill="#1e3a5f" />
      <path d="M180 300 L180 600" stroke="#dbe2e7" strokeWidth="3" />
      <path d="M150 190 L170 330 M210 190 L190 330" stroke="#e5eaee" strokeWidth="6" />
      <rect x="208" y="330" width="40" height="8" rx="3" fill="#cbd5db" /><rect x="212" y="300" width="30" height="34" rx="4" fill="#0d9488" />
      {/* stethoscope */}
      <path d="M140 200 C120 300 150 340 175 350 M220 200 C240 300 210 340 185 350" stroke="#2d3748" strokeWidth="6" fill="none" strokeLinecap="round" />
      <circle cx="180" cy="360" r="13" fill="#94a3b8" stroke="#2d3748" strokeWidth="4" />
      {/* arms + clipboard */}
      <path d="M98 260 C78 340 86 410 120 440" stroke="#fbfcfd" strokeWidth="46" fill="none" strokeLinecap="round" />
      <path d="M262 260 C282 340 270 400 236 430" stroke="#fbfcfd" strokeWidth="46" fill="none" strokeLinecap="round" />
      <rect x="110" y="380" width="120" height="150" rx="8" fill="#a47148" transform="rotate(-8 170 455)" />
      <rect x="122" y="394" width="96" height="124" rx="3" fill="#fff" transform="rotate(-8 170 455)" />
      {[0, 1, 2, 3, 4].map(i => <rect key={i} x="132" y={412 + i * 20} width="70" height="5" rx="2" fill="#cbd5e1" transform="rotate(-8 170 455)" />)}
      <ellipse cx="128" cy="448" rx="20" ry="15" fill={SKIN2} /><ellipse cx="230" cy="438" rx="20" ry="15" fill={SKIN2} />
      {/* neck + head */}
      <rect x="162" y="150" width="36" height="50" rx="14" fill={SKIN2_D} />
      <g>
        <path d="M118 118 C110 50 150 28 182 28 C220 28 252 52 244 120 C246 170 236 190 228 196 L136 196 C124 186 116 160 118 118z" fill="#1f1a17" />
        <ellipse cx="180" cy="112" rx="52" ry="62" fill={SKIN2} />
        <path d="M128 100 C130 54 160 44 182 44 C210 44 236 58 234 102 C222 74 196 66 178 70 C160 80 140 86 128 100z" fill="#1f1a17" />
        <circle cx="160" cy="112" r="15" fill="none" stroke="#1e293b" strokeWidth="3.5" /><circle cx="200" cy="112" r="15" fill="none" stroke="#1e293b" strokeWidth="3.5" />
        <path d="M175 112h10" stroke="#1e293b" strokeWidth="3.5" />
        <ellipse cx="160" cy="113" rx="5" ry="6" fill="#1e293b" /><ellipse cx="200" cy="113" rx="5" ry="6" fill="#1e293b" />
        <path d="M178 120 q-5 16 2 19 q5 1 8 -2" stroke={SKIN2_D} strokeWidth="3" fill="none" />
        <g className="mouth-e" style={{ transformOrigin: '180px 152px' }}><ellipse cx="180" cy="152" rx="13" ry="5" fill="#6b2f2a" /></g>
        <path d="M166 149 q14 4 28 0" stroke="#8a4f3a" strokeWidth="3" fill="none" strokeLinecap="round" />
      </g>
    </svg>
  )
}

const GLOVE = '#e9b896', GLOVE_D = '#cf9a76', SLEEVE = '#1e3a5f'

function Forearm({ x, rot }: { x: number; rot: number }) {
  return (
    <g transform={`rotate(${rot} ${x} 420)`}>
      <rect x={x - 46} y="250" width="92" height="200" rx="40" fill={SLEEVE} />
      <rect x={x - 40} y="200" width="80" height="80" rx="34" fill={GLOVE} />
    </g>
  )
}
function Fingers({ x, y, rot = 0, spread = 1 }: { x: number; y: number; rot?: number; spread?: number }) {
  return (
    <g transform={`rotate(${rot} ${x} ${y + 60})`}>
      <path d={`M${x - 48} ${y + 70} C${x - 56} ${y + 10} ${x + 56} ${y + 10} ${x + 48} ${y + 70} Z`} fill={GLOVE} />
      {[-30, -10, 10, 30].map((dx, i) => <rect key={i} x={x + dx * spread - 9} y={y - 40 + Math.abs(dx) * 0.8} width="18" height="70" rx="9" fill={GLOVE} stroke={GLOVE_D} strokeWidth="1.5" />)}
      <rect x={x - 66} y={y + 20} width="18" height="56" rx="9" fill={GLOVE} stroke={GLOVE_D} strokeWidth="1.5" transform={`rotate(-40 ${x - 57} ${y + 48})`} />
    </g>
  )
}

export function IllustratedHands({ action }: { action: VisualAction }) {
  return (
    <svg viewBox="0 0 600 420" className="h-full w-full" preserveAspectRatio="xMidYMax meet" aria-hidden>
      {action === 'hand_hygiene' && <>
        <Forearm x={240} rot={18} /><Forearm x={360} rot={-18} />
        <Fingers x={265} y={150} rot={25} /><Fingers x={335} y={150} rot={-25} />
        {[...Array(10)].map((_, i) => <circle key={i} cx={260 + (i * 37) % 90} cy={130 + (i * 23) % 70} r={4 + (i % 3) * 2} fill="#e0f7ff" opacity=".85" className="sparkle" />)}
      </>}
      {action === 'auscultation' && <>
        <Forearm x={330} rot={-14} /><Fingers x={350} y={140} rot={-14} spread={0.7} />
        <path d="M352 120 C420 200 520 220 590 420" stroke="#2d3748" strokeWidth="10" fill="none" strokeLinecap="round" />
        <circle cx="348" cy="112" r="38" fill="#cbd5e1" stroke="#475569" strokeWidth="8" /><circle cx="348" cy="112" r="20" fill="#e2e8f0" />
      </>}
      {action === 'palpation' && <>
        <Forearm x={210} rot={14} /><Forearm x={390} rot={-14} />
        <Fingers x={235} y={150} rot={14} /><Fingers x={365} y={150} rot={-14} />
      </>}
      {action === 'percussion' && <>
        <Forearm x={230} rot={10} /><Fingers x={250} y={150} rot={60} spread={1.1} />
        <Forearm x={380} rot={-22} /><Fingers x={400} y={170} rot={-30} spread={0.5} />
      </>}
      {action === 'pulse' && <>
        <Forearm x={320} rot={-10} /><Fingers x={335} y={150} rot={-10} spread={0.45} />
      </>}
      {action === 'blood_pressure' && <>
        <Forearm x={380} rot={-16} /><Fingers x={398} y={160} rot={-16} spread={0.8} />
        <ellipse cx="404" cy="140" rx="38" ry="48" fill="#334155" />
        <path d="M404 92 C380 40 300 50 240 90" stroke="#334155" strokeWidth="8" fill="none" />
        <rect x="160" y="70" width="110" height="70" rx="14" fill="#64748b" />
        <circle cx="215" cy="105" r="26" fill="#f8fafc" stroke="#334155" strokeWidth="4" /><path d="M215 105l14 -12" stroke="#e11d48" strokeWidth="3" />
      </>}
      {action === 'inspection' && <>
        <Forearm x={340} rot={-12} /><Fingers x={356} y={160} rot={-12} spread={0.6} />
        <rect x="330" y="40" width="22" height="120" rx="8" fill="#334155" transform="rotate(-12 341 100)" />
        <path d="M330 40 L250 -40 L330 -40 Z" fill="#fef9c3" opacity=".55" transform="rotate(-12 341 100)" />
      </>}
      {action === 'positioning' && <>
        <Forearm x={320} rot={-6} /><Fingers x={330} y={150} rot={-6} spread={1.2} />
        <path d="M420 90 C470 60 480 20 460 -10" stroke="#0d9488" strokeWidth="8" fill="none" strokeLinecap="round" />
        <path d="M448 0 l14 -14 l8 18 z" fill="#0d9488" />
      </>}
    </svg>
  )
}
