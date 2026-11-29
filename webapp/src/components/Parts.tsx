import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Me, Period, Profile, Row, Scope } from '../api';
import { api, compact } from '../api';
import { Avatar } from './Avatar';
import { BackIcon, BadgeIcon, Badges, CloseIcon, Diamond, MaskIcon, SearchIcon, UnivTag } from './Icons';
import { UI } from '../assets';

const round = 'grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#5B21B6]/70 text-white shadow-[inset_0_1px_0_rgba(255,255,255,.18),0_4px_12px_rgba(40,10,90,.35)] ring-1 ring-white/10 active:scale-95 transition';

export function Header({ onBack, searchOpen, onToggleSearch, query, onQuery }: {
  onBack: () => void; searchOpen: boolean; onToggleSearch: () => void; query: string; onQuery: (q: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (searchOpen) input.current?.focus(); }, [searchOpen]);
  return (
    <header className="flex items-center gap-3 px-4 pt-7">
      <button className={round} onClick={onBack} aria-label="Orqaga"><BackIcon /></button>
      {searchOpen ? (
        <input
          ref={input}
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder="Ism bo'yicha qidirish..."
          className="h-10 min-w-0 flex-1 rounded-full bg-white/15 px-4 text-[15px] text-white placeholder-white/60 outline-none ring-1 ring-white/20 focus:ring-white/50"
        />
      ) : (
        <div className="flex flex-1 items-center justify-center gap-1.5">
          <img src={UI.laurelL} alt="" className="h-9 w-auto" />
          <div className="relative">
            <img src={UI.crown} alt="" className="absolute -top-[18px] left-1/2 h-[18px] w-auto -translate-x-1/2" />
            <h1 className="text-[22px] font-bold tracking-wide">Reyting</h1>
          </div>
          <img src={UI.laurelR} alt="" className="h-9 w-auto" />
        </div>
      )}
      <button className={round} onClick={onToggleSearch} aria-label="Qidirish">{searchOpen ? <CloseIcon /> : <SearchIcon />}</button>
    </header>
  );
}

const PERIODS: [Period, string, string][] = [['daily', 'Kunlik', UI.calendar], ['weekly', 'Haftalik', UI.calendar], ['monthly', 'Oylik', UI.trophyIcon]];
export function Segmented({ value, onChange }: { value: Period; onChange: (p: Period) => void }) {
  const idx = PERIODS.findIndex(([p]) => p === value);
  return (
    <div className="relative mx-4 mt-5 flex rounded-full bg-[#5B21B6]/55 p-1 ring-1 ring-white/10">
      <div className="absolute inset-y-1 left-1 rounded-full bg-white shadow-md transition-transform duration-300 ease-out" style={{ width: 'calc((100% - 8px) / 3)', transform: `translateX(${idx * 100}%)` }} />
      {PERIODS.map(([p, label, icon]) => (
        <button key={p} onClick={() => onChange(p)} className={`relative z-[1] flex flex-1 items-center justify-center gap-1.5 rounded-full py-2.5 text-[14px] font-semibold transition-colors duration-300 ${p === value ? 'text-[#5B21B6]' : 'text-white'}`}>
          <MaskIcon src={icon} size={16} />{label}
        </button>
      ))}
    </div>
  );
}

export function ScopeFilter({ value, onChange }: { value: Scope; onChange: (s: Scope) => void }) {
  const item = (s: Scope, label: string, icon: string) => (
    <button onClick={() => onChange(s)} className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition ${value === s ? 'bg-white text-[#5B21B6] shadow-[0_0_14px_rgba(255,255,255,.35)]' : 'bg-[#5B21B6]/55 text-white ring-1 ring-white/10'}`}>
      <MaskIcon src={icon} size={16} />{label}
    </button>
  );
  return <div className="mt-3 flex justify-center gap-2.5">{item('university', 'Universitetim', UI.cap)}{item('all', 'Hammasi', UI.globe)}</div>;
}

export function ListRow({ row, onOpen }: { row: Row; onOpen: (r: Row) => void }) {
  return (
    <button
      onClick={() => onOpen(row)}
      disabled={row.user_id === null}
      className={`flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left transition active:bg-white/10 ${row.is_me ? 'bg-white/10 ring-1 ring-amber-300/60' : ''}`}
    >
      <span className="w-7 shrink-0 text-[15px] font-semibold text-white/60">{String(row.rank).padStart(2, '0')}</span>
      <Avatar name={row.name} url={row.avatar_url} size={48} className="shrink-0 ring-2 ring-white/80" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-[15px] font-bold">{row.name}</span>
          <UnivTag short={row.university_short} />
        </div>
        <div className="mt-0.5 h-[18px]"><Badges badges={row.badges} /></div>
      </div>
      <span className="flex shrink-0 items-center gap-1 text-[15px] font-semibold"><Diamond size={15} />{compact(row.points)}</span>
    </button>
  );
}

export function ListSkeleton({ n = 6 }: { n?: number }) {
  return (
    <div className="space-y-3 px-2 py-2">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <div className="skeleton animate-shimmer h-4 w-6 rounded" />
          <div className="skeleton animate-shimmer h-12 w-12 rounded-full" />
          <div className="flex-1 space-y-2"><div className="skeleton animate-shimmer h-3.5 w-32 rounded-full" /><div className="skeleton animate-shimmer h-3 w-16 rounded-full" /></div>
          <div className="skeleton animate-shimmer h-4 w-12 rounded-full" />
        </div>
      ))}
    </div>
  );
}

// Doim ko'rinadigan "Mening o'rnim" paneli
export function MePanel({ me, onOpen }: { me: Me | null; onOpen: () => void }) {
  if (!me) return null;
  const hint = me.rank === null
    ? <>Birinchi to'g'ri javob bilan reytingga kirishingiz mumkin. <img src={UI.rocket} alt="" className="inline h-3.5 w-auto align-[-2px]" /></>
    : me.points_to_next_rank > 0 ? `Keyingi o'ringacha ${compact(me.points_to_next_rank)} ball qoldi 🔥` : 'Siz birinchisiz! Shu o\'rinni saqlang 👑';
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-[430px] px-3 pb-[max(10px,env(safe-area-inset-bottom))]">
      <button onClick={onOpen} className="w-full rounded-[22px] bg-[#5B21B6]/95 px-4 py-3 text-left text-white shadow-[0_-6px_28px_rgba(30,10,60,.45),inset_0_1px_0_rgba(255,255,255,.15)] ring-1 ring-white/15 backdrop-blur-md active:scale-[.99] transition">
        <div className="flex items-center gap-3">
          <span className="w-8 shrink-0 text-center text-[20px] font-extrabold">{me.rank ?? '—'}</span>
          <div className="relative shrink-0">
            <Avatar name={me.name} url={me.avatar_url} size={46} className="ring-2 ring-violet-300" />
            <img src={UI.crownSmall} alt="" className="absolute -right-1.5 -top-2.5 h-5 w-auto rotate-[18deg] drop-shadow" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[16px] font-bold">Siz{me.hidden ? <span className="ml-1 text-xs font-medium text-white/70">(anonim)</span> : null}</div>
            <div className="text-[12px] leading-snug text-white/80">{hint}</div>
          </div>
          <span className="flex items-center gap-1.5 text-[17px] font-bold"><Diamond size={20} />{compact(me.points)}</span>
        </div>
      </button>
    </div>
  );
}

// Talaba profili (bottom sheet)
export function ProfileSheet({ userId, fallback, onClose }: { userId: number | null; fallback: Row | null; onClose: () => void }) {
  const [p, setP] = useState<Profile | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    setP(null); setErr(false);
    if (userId !== null) api.profile(userId).then(setP).catch(() => setErr(true));
  }, [userId]);
  const name = p?.name || fallback?.name || '';
  const stat = (label: string, value: string, icon?: ReactNode) => (
    <div className="rounded-2xl bg-white/10 px-3 py-2.5 text-center">
      <div className="flex items-center justify-center gap-1 text-[17px] font-bold">{icon}{value}</div>
      <div className="text-[11px] text-white/70">{label}</div>
    </div>
  );
  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/45 animate-fade" onClick={onClose}>
      <div className="w-full max-w-[430px] rounded-t-[28px] bg-gradient-to-b from-violet-600 to-violet-900 px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-3 shadow-2xl animate-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-white/30" />
        <div className="flex items-center gap-4">
          <Avatar name={name || '?'} url={p?.avatar_url || fallback?.avatar_url || null} size={64} className="ring-2 ring-white/80" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5"><span className="truncate text-[19px] font-bold">{name}</span>{(p?.university_short || fallback?.university_short) && <UnivTag short={p?.university_short || fallback?.university_short || ''} />}</div>
            <div className="truncate text-[13px] text-white/75">{p?.university || (err ? '' : '…')}</div>
          </div>
        </div>
        {err ? <p className="mt-5 text-center text-sm text-white/70">Profil ma'lumotlari yopiq.</p> : (
          <>
            <div className="mt-5 grid grid-cols-3 gap-2">
              {stat('Umumiy ball', p ? compact(p.total_points) : '…', <Diamond size={15} />)}
              {stat('Yodlagan savol', p ? compact(p.learned) : '…')}
              {stat('Ketma-ket', p ? `${p.streak} kun` : '…')}
            </div>
            {!!p?.badges.length && (
              <div className="mt-4 space-y-1.5">
                {p.badges.map((b) => <div key={b.key} className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2 text-[14px]"><BadgeIcon badge={b} size={24} />{b.label}</div>)}
              </div>
            )}
          </>
        )}
        <button onClick={onClose} className="mt-5 w-full rounded-full bg-white py-3 text-[15px] font-bold text-violet-800 active:scale-[.98] transition">Yopish</button>
      </div>
    </div>
  );
}
