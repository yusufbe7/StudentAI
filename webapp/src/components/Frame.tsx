import type { ReactNode } from 'react';
import { FRAMES, type Place } from '../assets';

// Bezakli ramka (rasm) — foydalanuvchining Telegram profil rasmi ramka teshigi ostida turadi.
// avatar — teshik ichida ko'rinadigan rasm diametri (px); ramka kattaligi shunga qarab hisoblanadi.
export function Frame({ place, avatar, children }: { place: Place; avatar: number; children: ReactNode }) {
  const f = FRAMES[place];
  const hole = avatar * 1.06;               // ramka ichki chetiga biroz kirib tursin (bo'shliq qolmasin)
  const W = hole / f.d;
  const H = (W * f.h) / f.w;
  return (
    <div className="relative" style={{ width: W, height: H }}>
      <div
        className="absolute overflow-hidden rounded-full bg-violet-950"
        style={{ width: hole, height: hole, left: f.cx * W - hole / 2, top: f.cy * H - hole / 2 }}
      >
        {children}
      </div>
      <img
        src={f.src}
        alt=""
        draggable={false}
        className="pointer-events-none absolute inset-0 z-[1] h-full w-full select-none drop-shadow-[0_8px_14px_rgba(20,0,50,.45)]"
      />
    </div>
  );
}
