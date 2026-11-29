import type { Badge } from '../api';
import { BADGE_IMG, DIAMOND, PIN, UI } from '../assets';

// Belgi (niqob): rasm shakli, rangi matn rangidan (faol/nofaol holatda o'zgaradi)
export function MaskIcon({ src, size = 18, className = '' }: { src: string; size?: number; className?: string }) {
  const m = `url(${src}) center / contain no-repeat`;
  return <span aria-hidden className={`inline-block shrink-0 bg-current ${className}`} style={{ width: size, height: size, WebkitMask: m, mask: m }} />;
}

// Olmos (ball belgisi) — dizayn to'plamidan
export function Diamond({ size = 14 }: { size?: number }) {
  return <img src={DIAMOND} alt="" width={size} height={size} className="inline-block shrink-0 object-contain" style={{ width: size, height: size }} />;
}

export const BackIcon = () => <MaskIcon src={UI.back} size={19} />;
export const SearchIcon = () => <MaskIcon src={UI.search} size={19} />;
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
