import { useState } from 'react';

const GRADIENTS = [
  ['#F472B6', '#DB2777'], ['#60A5FA', '#2563EB'], ['#34D399', '#059669'], ['#FBBF24', '#D97706'],
  ['#A78BFA', '#7C3AED'], ['#F87171', '#DC2626'], ['#22D3EE', '#0891B2'], ['#FB923C', '#EA580C'],
];
const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || '').join('') || '?';
const pick = (name: string) => GRADIENTS[[...name].reduce((s, c) => s + c.charCodeAt(0), 0) % GRADIENTS.length];

// Rasm bo'lmasa — ism bosh harflari rangli gradient doira ichida
export function Avatar({ name, url, size, className = '' }: { name: string; url: string | null; size: number; className?: string }) {
  const [failed, setFailed] = useState(false);
  const [a, b] = pick(name);
  const style = { width: size, height: size };
  if (url && !failed) {
    return <img src={url} alt={name} loading="lazy" onError={() => setFailed(true)} className={`rounded-full object-cover ${className}`} style={style} />;
  }
  return (
    <div className={`grid place-items-center rounded-full font-bold text-white ${className}`} style={{ ...style, background: `linear-gradient(135deg, ${a}, ${b})`, fontSize: size * 0.36 }}>
      {initials(name)}
    </div>
  );
}
