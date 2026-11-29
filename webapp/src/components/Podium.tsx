import type { Row } from '../api';
import { compact } from '../api';
import { Avatar } from './Avatar';
import { Frame } from './Frame';
import { Badges, Diamond, UnivTag } from './Icons';

type Place = 1 | 2 | 3;
// 3D blok: ustki yuza ochroq (trapetsiya), old yuza to'qroq
const BLOCK: Record<Place, { h: number; top: string; front: [string, string]; delay: string }> = {
  1: { h: 150, top: '#FCD34D', front: ['#F59E0B', '#D97706'], delay: '0ms' },
  2: { h: 112, top: '#E0E7FF', front: ['#C7D2FE', '#A5B4FC'], delay: '90ms' },
  3: { h: 86, top: '#FB923C', front: ['#EA580C', '#C2410C'], delay: '160ms' },
};

function Block({ place }: { place: Place }) {
  const b = BLOCK[place];
  return (
    <div className="w-full animate-rise" style={{ animationDelay: b.delay }}>
      <div className="h-4 w-full" style={{ background: b.top, clipPath: 'polygon(9% 0, 91% 0, 100% 100%, 0 100%)' }} />
      <div className="grid w-full place-items-start justify-center pt-2" style={{ height: b.h, background: `linear-gradient(180deg, ${b.front[0]}, ${b.front[1]})` }}>
        <span className="text-[48px] font-extrabold leading-none text-white/50 drop-shadow-sm">{place}</span>
      </div>
    </div>
  );
}

function Winner({ row, place, onOpen }: { row?: Row; place: Place; onOpen: (r: Row) => void }) {
  const avatar = place === 1 ? 96 : 72;
  return (
    <div className="flex w-full flex-col items-center">
      <button
        className="flex flex-col items-center animate-pop disabled:cursor-default"
        style={{ animationDelay: place === 1 ? '120ms' : '220ms' }}
        disabled={!row || row.user_id === null}
        onClick={() => row && onOpen(row)}
      >
        <Frame place={place} avatar={avatar}>
          {row ? <Avatar name={row.name} url={row.avatar_url} size={avatar} /> : <div className="h-full w-full bg-white/15" />}
        </Frame>
        <div className="-mt-1 flex max-w-[110px] items-center gap-1">
          <span className={`truncate text-[14px] font-semibold ${row?.is_me ? 'text-amber-200' : 'text-white'}`}>{row ? row.name.split(/\s+/)[0] : '—'}</span>
          {row && <UnivTag short={row.university_short} />}
        </div>
        <div className="mt-0.5 h-[18px]">{row && <Badges badges={row.badges} size={19} />}</div>
        <div className="mt-0.5 flex items-center gap-1 text-[13px] font-semibold">
          <Diamond size={13} /> {row ? compact(row.points) : '0'}
        </div>
      </button>
      <div className="mt-2 w-full"><Block place={place} /></div>
    </div>
  );
}

export function Podium({ top, onOpen }: { top: Row[]; onOpen: (r: Row) => void }) {
  return (
    <div className="flex items-end gap-0 px-3 pt-6">
      <div className="w-[32%]"><Winner row={top[1]} place={2} onOpen={onOpen} /></div>
      <div className="z-[2] w-[36%]"><Winner row={top[0]} place={1} onOpen={onOpen} /></div>
      <div className="w-[32%]"><Winner row={top[2]} place={3} onOpen={onOpen} /></div>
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
