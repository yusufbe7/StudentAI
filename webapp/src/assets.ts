// Dizayn rasmlari (siz bergan to'plamdan qirqilgan, fon shaffof): public/lb/
// Ramka teshigi geometriyasi rasmdan o'lchangan — avatar aynan teshik ostiga tushadi
const base = `${import.meta.env.BASE_URL}lb/`;
export const img = (name: string) => `${base}${name}.png`;

export type Place = 1 | 2 | 3;
// w/h — rasm o'lchami (px), cx/cy — teshik markazi (ulush), d — teshik diametri (kenglikka nisbatan)
export const FRAMES: Record<Place, { src: string; w: number; h: number; cx: number; cy: number; d: number }> = {
  1: { src: img('frame1'), w: 316, h: 345, cx: 0.4953, cy: 0.5319, d: 0.5285 },
  2: { src: img('frame2'), w: 262, h: 272, cx: 0.5057, cy: 0.5202, d: 0.584 },
  3: { src: img('frame3'), w: 241, h: 270, cx: 0.4896, cy: 0.5315, d: 0.6369 },
};

// Shohsupa: bloklar kengligi (chapdan: 2, 1, 3) va har blok ustki chegarasi (rasm balandligiga nisbatan)
export const PODIUM = { src: img('podium'), w: 507, h: 257, cols: [0.3136, 0.355, 0.3314], tops: [0.29, 0, 0.3424] };

export const BADGE_IMG: Record<string, string> = {
  premium: img('badge_premium'),
  scholar: img('badge_scholar'),
  streak: img('badge_streak'),
};
// 2-to'plam (sarlavha, tablar, bo'sh holat, pastki panel): public/ui/
const ui = (name: string) => `${import.meta.env.BASE_URL}ui/${name}.png`;
export const UI = {
  crown: ui('crown'), laurelL: ui('laurel_l'), laurelR: ui('laurel_r'), trophy: ui('trophy'), brain: ui('brain'),
  crownSmall: ui('crown_small'), rocket: ui('rocket'),
  // Oq niqob belgilar (rang CSS'dan: currentColor)
  back: ui('back'), search: ui('search'), calendar: ui('calendar'), trophyIcon: ui('trophy_ic'), cap: ui('cap'), globe: ui('globe'), arrow: ui('arrow'),
};
export const DIAMOND = ui('diamond');
export const PIN = img('pin');
