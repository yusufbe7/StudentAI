import { useEffect, useRef, useState } from 'react';
import type { Row } from '../api';
import { compact } from '../api';
import { PODIUM, type Place } from '../assets';
import { Avatar } from './Avatar';
import { Frame } from './Frame';
import { Badges, Diamond, UnivTag } from './Icons';

function Winner({ row, place, onOpen }: { row?: Row; place: Place; onOpen: (r: Row) => void }) {
  const avatar = place === 1 ? 96 : 72;
  return (
    <button
      className="flex flex-col items-center animate-pop disabled:cursor-default"
      style={{ animationDelay: place === 1 ? '150ms' : '260ms' }}
      disabled={!row || row.user_id === null}
      onClick={() => row && onOpen(row)}
    >
      <Frame place={place} avatar={avatar}>
        {row ? <Avatar name={row.name} url={row.avatar_url} size={avatar * 1.06} /> : <div className="h-full w-full bg-white/10" />}
      </Frame>
      <div className="-mt-0.5 flex max-w-[118px] items-center gap-1">
        <span className={`truncate text-[14px] font-semibold drop-shadow ${row?.is_me ? 'text-amber-200' : 'text-white'}`}>{row ? row.name.split(/\s+/)[0] : '—'}</span>
        {row && <UnivTag short={row.university_short} />}
      </div>
      <div className="mt-0.5 h-[20px]">{row && <Badges badges={row.badges} size={20} />}</div>
      <div className="mb-1.5 mt-0.5 flex items-center gap-1 text-[13px] font-semibold drop-shadow">
        <Diamond size={14} /> {row ? compact(row.points) : '0'}
      </div>
    </button>
  );
}

// Tartib chapdan: 2, 1, 3 (rasmdagi bloklar kabi)
const ORDER: Place[] = [2, 1, 3];

export function Podium({ top, onOpen }: { top: Row[]; onOpen: (r: Row) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(366);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const imgH = (width * PODIUM.h) / PODIUM.w;
  return (
    <div className="px-3 pt-6">
      <div ref={box}>
        {/* G'oliblar o'z bloki ustida turadi: pastroq bloklar uchun pastga suriladi */}
        <div className="relative z-[2] flex items-end">
          {ORDER.map((place, i) => (
            <div key={place} className="flex justify-center" style={{ width: `${PODIUM.cols[i] * 100}%`, transform: `translateY(${PODIUM.tops[i] * imgH}px)` }}>
              <Winner row={top[place - 1]} place={place} onOpen={onOpen} />
            </div>
          ))}
        </div>
        <img src={PODIUM.src} alt="" draggable={false} className="pointer-events-none block w-full select-none animate-rise" style={{ height: imgH }} />
      </div>
    </div>
  );
}

export function PodiumSkeleton() {
  return (
    <div className="flex items-end px-3 pt-8">
      {[112, 150, 86].map((h, i) => (
        <div key={i} className="flex flex-1 flex-col items-center gap-2">
          <div className="skeleton animate-shimmer rounded-full" style={{ width: i === 1 ? 120 : 96, height: i === 1 ? 120 : 96 }} />
          <div className="skeleton animate-shimmer h-3 w-16 rounded-full" />
          <div className="skeleton animate-shimmer h-3 w-10 rounded-full" />
          <div className="skeleton animate-shimmer mt-2 w-full" style={{ height: h }} />
        </div>
      ))}
    </div>
  );
}
