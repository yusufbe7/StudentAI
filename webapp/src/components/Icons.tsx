import type { Badge } from '../api';

// Olmos (ball belgisi)
export function Diamond({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <defs>
        <linearGradient id="dm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#A5F3FC" /><stop offset="1" stopColor="#38BDF8" /></linearGradient>
      </defs>
      <path d="M6 3h12l4 6-10 12L2 9z" fill="url(#dm)" />
      <path d="M2 9h20M8.5 3 12 21 15.5 3M6 3l2.5 6M18 3l-2.5 6" stroke="#0EA5E9" strokeOpacity=".55" strokeWidth=".9" fill="none" />
    </svg>
  );
}

export const BackIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
);
export const SearchIcon = () => (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
);
export const CloseIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
);

// Qanotli nishonlar: streak — oltin, yodlagan — binafsha, premium — qizil
const BADGE_COLORS: Record<string, [string, string, string]> = {
  streak: ['#FDE68A', '#F59E0B', '#DC2626'],
  scholar: ['#DDD6FE', '#8B5CF6', '#6D28D9'],
  premium: ['#FECDD3', '#F43F5E', '#BE123C'],
};
export function BadgeIcon({ badge, size = 20 }: { badge: Badge; size?: number }) {
  const [light, mid, gem] = BADGE_COLORS[badge.key] || BADGE_COLORS.scholar;
  const id = `b-${badge.key}`;
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-label={badge.label}>
      <title>{badge.label}</title>
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={light} /><stop offset="1" stopColor={mid} /></linearGradient></defs>
      <path d="M16 9 3 6l3 7-2 3 6 2 6-5z" fill={`url(#${id})`} />
      <path d="M16 9l13-3-3 7 2 3-6 2-6-5z" fill={`url(#${id})`} />
      <path d="M16 6l6 7-6 13-6-13z" fill={`url(#${id})`} stroke="#fff" strokeOpacity=".5" strokeWidth=".8" />
      <path d="M16 10l3.4 4-3.4 6-3.4-6z" fill={gem} />
    </svg>
  );
}
export function Badges({ badges, size = 21 }: { badges: Badge[]; size?: number }) {
  if (!badges.length) return null;
  return <div className="flex items-center gap-0.5">{badges.slice(0, 3).map((b) => <BadgeIcon key={b.key} badge={b} size={size} />)}</div>;
}

// Universitet belgisi (ism yonida)
export function UnivTag({ short }: { short: string }) {
  if (!short) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-fuchsia-500/90 px-1.5 py-[1px] text-[10px] font-semibold leading-4 text-white shadow-sm" title={short}>
      <svg width="9" height="9" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3 1 9l11 6 9-4.9V17h2V9z" /><path d="M5 13.2V17c0 1.7 3.1 3 7 3s7-1.3 7-3v-3.8l-7 3.8z" /></svg>
      {short}
    </span>
  );
}
