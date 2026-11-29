import { tg } from './tg';

export type Period = 'daily' | 'weekly' | 'monthly';
export type Scope = 'university' | 'all';
export type Badge = { key: 'streak' | 'scholar' | 'premium' | string; label: string };
export type Row = {
  rank: number;
  user_id: number | null;
  is_me: boolean;
  name: string;
  avatar_url: string | null;
  university_short: string;
  badges: Badge[];
  points: number;
};
export type Page = { items: Row[]; total: number };
export type Me = { user_id: number; rank: number | null; points: number; points_to_next_rank: number; name: string; avatar_url: string; registered: boolean; hidden: boolean };
export type Profile = {
  user_id: number; name: string; avatar_url: string; university: string; university_short: string;
  total_points: number; learned: number; streak: number; badges: Badge[];
};

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

// Har so'rovda Telegram initData: backend uni bot tokeni bilan tekshiradi (user_id faqat shundan olinadi)
async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', Authorization: `tma ${tg?.initData || ''}`, ...(init.headers || {}) },
  });
  if (!res.ok) throw new ApiError(res.status === 401 ? 'auth' : `HTTP ${res.status}`, res.status);
  return res.json() as Promise<T>;
}

export const api = {
  page: (period: Period, scope: Scope, offset: number, q = '') =>
    call<Page>(`/api/leaderboard?${new URLSearchParams({ period, scope, offset: String(offset), limit: '30', ...(q ? { q } : {}) })}`),
  me: (period: Period, scope: Scope) => call<Me>(`/api/leaderboard/me?${new URLSearchParams({ period, scope })}`),
  profile: (id: number) => call<Profile>(`/api/leaderboard/user/${id}`),
};

// 1200 → 1.2K, 2500000 → 2.5M
export function compact(n: number): string {
  if (n < 1000) return String(n);
  const [d, s] = n < 1_000_000 ? [1000, 'K'] : [1_000_000, 'M'];
  return `${(n / d).toFixed(1).replace(/\.0$/, '')}${s}`;
}
