import { useCallback, useEffect, useRef, useState } from 'react';
import type { Me, Period, Row, Scope } from './api';
import { api, ApiError } from './api';
import { haptic, initTelegram, inTelegram, tg } from './tg';
import { UI } from './assets';
import { MaskIcon } from './components/Icons';
import { Podium, PodiumSkeleton } from './components/Podium';
import { Header, ListRow, ListSkeleton, MePanel, ProfileSheet, ScopeFilter, Segmented } from './components/Parts';

const EMPTY_TEXT: Record<Period, string> = {
  daily: 'Bugun hali hech kim ball to\'plamadi.',
  weekly: 'Bu hafta hali hech kim ball to\'plamadi.',
  monthly: 'Bu oy hali hech kim ball to\'plamadi.',
};

export default function App() {
  const [period, setPeriod] = useState<Period>('daily');
  const [scope, setScope] = useState<Scope>('university');
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [sheet, setSheet] = useState<{ id: number | null; row: Row | null } | null>(null);
  const reqId = useRef(0);

  useEffect(() => { initTelegram(); }, []);
  useEffect(() => { const t = setTimeout(() => setDebounced(query.trim()), 300); return () => clearTimeout(t); }, [query]);

  // Birinchi sahifa + "mening o'rnim"
  useEffect(() => {
    const id = ++reqId.current;
    setLoading(true); setError(null); setRows([]);
    Promise.all([api.page(period, scope, 0, debounced), api.me(period, scope)])
      .then(([page, m]) => { if (id !== reqId.current) return; setRows(page.items); setTotal(page.total); setMe(m); })
      .catch((e: unknown) => { if (id === reqId.current) setError(e instanceof ApiError && e.status === 401 ? 'auth' : 'net'); })
      .finally(() => { if (id === reqId.current) setLoading(false); });
  }, [period, scope, debounced]);

  // Cheksiz scroll: 30 tadan
  const loadMore = useCallback(() => {
    if (loading || loadingMore || rows.length >= total) return;
    const id = reqId.current;
    setLoadingMore(true);
    api.page(period, scope, rows.length, debounced)
      .then((page) => { if (id === reqId.current) setRows((r) => [...r, ...page.items]); })
      .catch(() => {})
      .finally(() => setLoadingMore(false));
  }, [loading, loadingMore, rows.length, total, period, scope, debounced]);
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) loadMore(); }, { rootMargin: '300px' });
    io.observe(el);
    return () => io.disconnect();
  }, [loadMore]);

  // Orqaga: profil oynasi → qidiruv → WebApp'ni yopish (header tugmasi va Telegram BackButton bir xil)
  const back = useCallback(() => {
    if (sheet) return setSheet(null);
    if (searchOpen) { setSearchOpen(false); setQuery(''); return; }
    tg?.close();
  }, [sheet, searchOpen]);
  useEffect(() => {
    const bb = tg?.BackButton;
    if (!bb) return;
    bb.show(); bb.onClick(back);
    return () => bb.offClick(back);
  }, [back]);

  const changePeriod = (p: Period) => { if (p !== period) { haptic.selection(); setPeriod(p); } };
  const changeScope = (s: Scope) => { if (s !== scope) { haptic.selection(); setScope(s); } };
  const openRow = (r: Row) => { if (r.user_id !== null) setSheet({ id: r.user_id, row: r }); };
  const openMe = () => { haptic.light(); if (me) setSheet({ id: me.user_id, row: rows.find((r) => r.is_me) || null }); };

  const searching = !!debounced;
  const top = searching ? [] : rows.slice(0, 3);
  const rest = searching ? rows : rows.slice(3);

  if (!inTelegram || error === 'auth') {
    return (
      <div className="grid min-h-screen place-items-center px-8 text-center">
        <div><div className="text-5xl">🏆</div><p className="mt-4 text-lg font-semibold">Reytingni bot ichidan oching</p><p className="mt-1 text-sm text-white/70">📊 Statistika → 🏆 Reytingni ochish</p></div>
      </div>
    );
  }

  return (
    <div className="mx-auto min-h-screen max-w-[430px] pb-28">
      <Header onBack={back} searchOpen={searchOpen} onToggleSearch={() => { setSearchOpen((v) => !v); setQuery(''); }} query={query} onQuery={setQuery} />
      <Segmented value={period} onChange={changePeriod} />
      <ScopeFilter value={scope} onChange={changeScope} />

      {error === 'net' && <p className="mx-4 mt-6 rounded-2xl bg-white/10 p-4 text-center text-sm">Yuklab bo'lmadi. Internetni tekshirib, qayta oching.</p>}

      {loading ? (
        <>
          {!searching && <PodiumSkeleton />}
          <div className={`relative z-[3] rounded-t-[28px] bg-card px-3 pt-4 ${searching ? 'mt-5' : ''}`}><ListSkeleton /></div>
        </>
      ) : !rows.length && !error ? (
        <div className="mx-4 mt-6 text-center">
          <img src={UI.trophy} alt="" className="mx-auto w-[210px] animate-pop drop-shadow-[0_10px_30px_rgba(251,191,36,.25)]" />
          <p className="mx-auto mt-4 max-w-[300px] text-[18px] font-bold leading-snug">{searching ? 'Hech kim topilmadi' : EMPTY_TEXT[period]}</p>
          {!searching && (
            <>
              <p className="mt-1 text-[15px] text-white/80">Birinchi bo'ling! <img src={UI.rocket} alt="" className="inline h-4 w-auto align-[-2px]" /></p>
              <button onClick={() => tg?.close()} className="mt-6 inline-flex items-center gap-2.5 rounded-full bg-white py-2.5 pl-3 pr-4 text-[16px] font-bold text-[#4C1D95] shadow-[0_0_24px_rgba(255,255,255,.3)] active:scale-95 transition">
                <img src={UI.brain} alt="" className="h-8 w-auto" />
                Yodlashni boshlash
                <MaskIcon src={UI.arrow} size={18} className="text-[#5B21B6]" />
              </button>
            </>
          )}
        </div>
      ) : (
        <>
          {!searching && <Podium key={`${period}-${scope}`} top={top} onOpen={openRow} />}
          {(rest.length > 0 || searching) && (
            <div className={`relative z-[3] min-h-[40vh] rounded-t-[28px] bg-card px-3 pb-4 pt-3 shadow-[0_-10px_30px_rgba(40,10,80,.35)] ${searching ? 'mt-5' : ''}`}>
              {rest.map((r) => <ListRow key={`${r.rank}-${r.user_id ?? r.name}`} row={r} onOpen={openRow} />)}
              {loadingMore && <ListSkeleton n={2} />}
              <div ref={sentinel} className="h-1" />
            </div>
          )}
        </>
      )}

      <MePanel me={me} onOpen={openMe} />
      {sheet && <ProfileSheet userId={sheet.id} fallback={sheet.row} onClose={() => setSheet(null)} />}
    </div>
  );
}
