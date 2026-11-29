import type { Badge } from '../api';
import { BADGE_IMG, DIAMOND, PIN } from '../assets';

// Olmos (ball belgisi) — dizayn to'plamidan
export function Diamond({ size = 14 }: { size?: number }) {
  return <img src={DIAMOND} alt="" width={size} height={size} className="inline-block shrink-0 object-contain" style={{ width: size, height: size }} />;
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

// Qanotli nishonlar (dizayn to'plamidan): streak — oltin, yodlagan — binafsha, premium — qizil
export function BadgeIcon({ badge, size = 20 }: { badge: Badge; size?: number }) {
  const src = BADGE_IMG[badge.key] || BADGE_IMG.scholar;
  return <img src={src} alt={badge.label} title={badge.label} className="inline-block shrink-0 object-contain" style={{ width: size * 1.3, height: size }} />;
}
export function Badges({ badges, size = 20 }: { badges: Badge[]; size?: number }) {
  if (!badges.length) return null;
  return <div className="flex items-center gap-0.5">{badges.slice(0, 3).map((b) => <BadgeIcon key={b.key} badge={b} size={size} />)}</div>;
}

// Universitet belgisi (ism yonida): binafsha joylashuv belgisi + qisqa nom
export function UnivTag({ short }: { short: string }) {
  if (!short) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-semibold leading-4 text-white/90" title={short}>
      <img src={PIN} alt="" className="h-4 w-4 object-contain" />
      {short}
    </span>
  );
}
