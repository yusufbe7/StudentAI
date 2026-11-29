import type { ReactNode } from 'react';

// Rasm fayllarsiz SVG ramkalar: tishli (gulsimon) halqa + dafna barglari; 1-o'rinda toj va qizil toshlar
type Place = 1 | 2 | 3;
const COLORS: Record<Place, [string, string, string]> = {
  1: ['#FBBF24', '#F59E0B', '#B45309'],
  2: ['#CBD5E1', '#93C5FD', '#64748B'],
  3: ['#F97316', '#EF4444', '#9A3412'],
};

function spikes(cx: number, cy: number, outer: number, inner: number, n: number) {
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (Math.PI * i) / n - Math.PI / 2;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(' ');
}

function Laurel({ c, cx, cy, r, side }: { c: string; cx: number; cy: number; r: number; side: 1 | -1 }) {
  const leaves = [0, 1, 2, 3];
  return (
    <g>
      {leaves.map((i) => {
        const a = (Math.PI / 2) + side * (0.35 + i * 0.28);
        const x = cx + r * Math.cos(a);
        const y = cy + r * Math.sin(a);
        const rot = (a * 180) / Math.PI + (side === 1 ? 70 : 110);
        return <ellipse key={i} cx={x} cy={y} rx={r * 0.17} ry={r * 0.07} fill={c} transform={`rotate(${rot} ${x} ${y})`} />;
      })}
    </g>
  );
}

export function Frame({ place, avatar, children }: { place: Place; avatar: number; children: ReactNode }) {
  const [light, mid, dark] = COLORS[place];
  const S = avatar * 1.5;               // ramka o'lchami
  const c = S / 2;
  const id = `fr${place}`;
  return (
    <div className="relative grid place-items-center" style={{ width: S, height: S }}>
      <svg width={S} height={S} viewBox={`0 0 ${S} ${S}`} className="absolute inset-0 drop-shadow-[0_6px_12px_rgba(0,0,0,.35)]" aria-hidden>
        <defs>
          <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={light} /><stop offset="1" stopColor={mid} /></linearGradient>
          <radialGradient id={`${id}r`}><stop offset=".7" stopColor={light} /><stop offset="1" stopColor={dark} /></radialGradient>
        </defs>
        <polygon points={spikes(c, c, S * 0.47, S * 0.4, 14)} fill={`url(#${id}g)`} stroke={dark} strokeOpacity=".35" strokeWidth="1" />
        <circle cx={c} cy={c} r={avatar / 2 + S * 0.06} fill={`url(#${id}r)`} />
        <circle cx={c} cy={c} r={avatar / 2 + S * 0.025} fill={dark} fillOpacity=".55" />
        <Laurel c={dark} cx={c} cy={c} r={S * 0.42} side={1} />
        <Laurel c={dark} cx={c} cy={c} r={S * 0.42} side={-1} />
        {place === 1 && (
          <>
            <circle cx={c - S * 0.4} cy={c} r={S * 0.045} fill="#DC2626" stroke="#FDE68A" strokeWidth="1.5" />
            <circle cx={c + S * 0.4} cy={c} r={S * 0.045} fill="#DC2626" stroke="#FDE68A" strokeWidth="1.5" />
          </>
        )}
      </svg>
      {place === 1 && (
        <svg width={S * 0.36} height={S * 0.26} viewBox="0 0 64 46" className="absolute left-1/2 z-10 -translate-x-1/2 drop-shadow" style={{ top: -S * 0.13 }} aria-hidden>
          <defs><linearGradient id="crown" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FDE68A" /><stop offset="1" stopColor="#F59E0B" /></linearGradient></defs>
          <path d="M4 40 0 10l18 14L32 0l14 24L64 10l-4 30z" fill="url(#crown)" stroke="#B45309" strokeWidth="2" strokeLinejoin="round" />
          <rect x="4" y="38" width="56" height="7" rx="2" fill="#F59E0B" stroke="#B45309" strokeWidth="2" />
          <circle cx="32" cy="22" r="4.5" fill="#DC2626" />
        </svg>
      )}
      <div className="relative z-[1] overflow-hidden rounded-full" style={{ width: avatar, height: avatar }}>{children}</div>
    </div>
  );
}
