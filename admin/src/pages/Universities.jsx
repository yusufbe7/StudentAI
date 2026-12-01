import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Check, Copy, GitMerge, Plus, Save, Trash2, X, Users, TrendingUp, BookOpen, Inbox } from 'lucide-react';
import { Card, CardHeader, PageHeader, Badge, Loading, ErrorBox, Empty, StatCard, ago } from '../components/ui.jsx';
import { useAction, useToast } from '../components/Layout.jsx';
import { api, useApi } from '../data/api.js';

// ============================================================
// 🎓 Universitetlar
//  • Ro'yxatdan o'tishdagi tugmalar (AFU, TATU, ...) + har biri uchun reklama havolasi (?start=u_<id>)
//  • "Boshqa" orqali yozilgan nomlar — so'rovlar: birlashtirish / yangi universitet / e'tiborsiz
//  • Universitet va havola (manba) bo'yicha statistika
// ============================================================

const norm = (s) => String(s || '').toLowerCase().replace(/[ʻʼ‘’'`".,()«»-]/g, '').trim();

function UnivPicker({ known, value, onChange, placeholder = 'Universitetni qidiring...' }) {
  const [q, setQ] = useState('');
  const hits = useMemo(() => {
    const words = norm(q).split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    return known.filter((u) => words.every((w) => norm(u.name).includes(w) || u.id.includes(w))).slice(0, 8);
  }, [q, known]);
  const picked = known.find((u) => u.id === value);
  return (
    <div className="relative">
      {picked ? (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-white/80 px-3 py-2 text-sm">
          <span className="truncate">{picked.name}</span>
          <button className="text-slate-400 hover:text-slate-700" onClick={() => onChange(null)}><X size={14} /></button>
        </div>
      ) : (
        <input className="input" placeholder={placeholder} value={q} onChange={(e) => setQ(e.target.value)} />
      )}
      {!picked && hits.length > 0 && (
        <div className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-xl bg-white shadow-lg ring-1 ring-slate-200">
          {hits.map((u) => <button key={u.id} className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-50" onClick={() => { onChange(u.id); setQ(''); }}>{u.name}</button>)}
        </div>
      )}
    </div>
  );
}

function ButtonsEditor({ data, onSaved }) {
  const act = useAction();
  const toast = useToast();
  const [list, setList] = useState(data.buttons);
  const [newId, setNewId] = useState(null);
  const [newLabel, setNewLabel] = useState('');
  useEffect(() => setList(data.buttons), [data.buttons]);
  const move = (i, d) => { const l = [...list]; const j = i + d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; setList(l); };
  const add = () => {
    const label = newLabel.trim() || data.known.find((u) => u.id === newId)?.name || '';
    if (!label) return;
    setList([...list, { id: newId || '', label, users: 0, tests: 0, link: '' }]);
    setNewId(null); setNewLabel('');
  };
  const copy = (text) => navigator.clipboard?.writeText(text).then(() => toast('📋 Havola nusxalandi'));
  return (
    <Card>
      <CardHeader title="Ro'yxatdan o'tishdagi tugmalar" subtitle="Talaba shulardan birini tanlaydi yoki «✍️ Boshqa» ni bosib nomini yozadi. Havolani reklamaga qo'ying — undan kelgan talabaning universiteti avtomatik yoziladi." />
      <div className="space-y-2 px-4 pb-4">
        {list.map((b, i) => (
          <div key={`${b.id}-${i}`} className="flex flex-wrap items-center gap-2 rounded-2xl bg-white/50 p-3">
            <div className="flex flex-col">
              <button className="text-slate-400 hover:text-slate-700 disabled:opacity-30" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={14} /></button>
              <button className="text-slate-400 hover:text-slate-700 disabled:opacity-30" disabled={i === list.length - 1} onClick={() => move(i, 1)}><ArrowDown size={14} /></button>
            </div>
            <input className="input !w-48" value={b.label} onChange={(e) => setList(list.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
            <span className="text-xs text-slate-500">{data.known.find((u) => u.id === b.id)?.name || (b.id ? b.id : 'yangi')}</span>
            <Badge tone="sky">{b.users} talaba</Badge>
            <Badge tone="green">{b.tests} test</Badge>
            {b.link && <button className="btn-light !py-1 text-xs" onClick={() => copy(b.link)} title={b.link}><Copy size={13} /> Havola</button>}
            <button className="ml-auto text-rose-500 hover:text-rose-700" onClick={() => setList(list.filter((_, j) => j !== i))}><Trash2 size={16} /></button>
          </div>
        ))}
        <div className="grid grid-cols-1 gap-2 rounded-2xl border border-dashed border-slate-300 p-3 sm:grid-cols-[1fr_12rem_auto]">
          <UnivPicker known={data.known} value={newId} onChange={setNewId} placeholder="Ro'yxatdan tanlang (yoki bo'sh qoldiring)" />
          <input className="input" placeholder="Tugmadagi yozuv, mas: TATU" value={newLabel} onChange={(e) => setNewLabel(e.target.value)} />
          <button className="btn-light" onClick={add}><Plus size={16} /> Qo'shish</button>
        </div>
        <button className="btn-dark" onClick={() => act(() => api('/universities/buttons', { method: 'PUT', body: { buttons: list.map(({ id, label }) => ({ id, label })) } }), '💾 Tugmalar saqlandi').then((r) => r && onSaved())}>
          <Save size={16} /> Saqlash
        </button>
      </div>
    </Card>
  );
}

function RequestCard({ r, data, onDone }) {
  const act = useAction();
  const [mergeId, setMergeId] = useState(null);
  const [label, setLabel] = useState(r.name);
  const [addButton, setAddButton] = useState(false);
  const resolve = (body, msg) => act(() => api('/universities/requests/resolve', { method: 'POST', body: { key: r.key, ...body } }), msg).then((x) => x && onDone());
  const variants = Object.entries(r.names).sort((a, b) => b[1] - a[1]);
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold">{r.name}</p>
          <p className="text-xs text-slate-500">{ago(r.lastAt)} · {r.users.map((u) => u.name).filter(Boolean).join(', ')}{r.count > r.users.length ? '…' : ''}</p>
        </div>
        <Badge tone="amber">{r.count} talaba</Badge>
      </div>
      {variants.length > 1 && <p className="mt-2 text-xs text-slate-500">Yozilishlari: {variants.map(([n, c]) => `${n} (${c})`).join(' · ')}</p>}

      <div className="mt-3 space-y-2">
        <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Mavjud universitetga birlashtirish</div>
        <div className="flex flex-wrap gap-1.5">
          {data.buttons.filter((b) => b.id).map((b) => (
            <button key={b.id} className="flex items-center gap-1 rounded-full bg-white/80 px-2.5 py-1 text-xs hover:bg-white" onClick={() => resolve({ action: 'merge', univId: b.id }, `🔀 ${b.label} ga birlashtirildi`)}><GitMerge size={12} /> {b.label}</button>
          ))}
        </div>
        <div className="flex gap-2">
          <div className="flex-1"><UnivPicker known={data.known} value={mergeId} onChange={setMergeId} /></div>
          <button className="btn-light shrink-0" disabled={!mergeId} onClick={() => resolve({ action: 'merge', univId: mergeId }, '🔀 Birlashtirildi')}><GitMerge size={16} /></button>
        </div>
      </div>

      <div className="mt-3 space-y-2 border-t border-white/60 pt-3">
        <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Yangi universitet sifatida</div>
        <div className="flex gap-2">
          <input className="input" value={label} onChange={(e) => setLabel(e.target.value)} />
          <button className="btn-green shrink-0" onClick={() => resolve({ action: 'new', label, addButton }, `✅ ${label} qo'shildi`)}><Check size={16} /> Qo'shish</button>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={addButton} onChange={(e) => setAddButton(e.target.checked)} /> Ro'yxatdan o'tish tugmalariga ham qo'shish</label>
      </div>
      <button className="mt-3 text-xs text-slate-500 hover:text-rose-600" onClick={() => resolve({ action: 'ignore' }, "E'tiborsiz qoldirildi")}>E'tiborsiz qoldirish (nomi shundayligicha qoladi)</button>
    </Card>
  );
}

export default function Universities() {
  const { data, error, loading, reload } = useApi('/universities', { refreshMs: 60000 });
  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBox error={error} onRetry={reload} />;
  const top = data.stats.filter((s) => s.key !== 'none');
  return (
    <>
      <PageHeader title="Universitetlar" subtitle="Talabalar qaysi universitetdan kelyapti, «Boshqa» so'rovlari va reklama havolalari" />
      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={Users} tone="sky" title="Ro'yxatdan o'tganlar" value={data.totalUsers} />
        <StatCard icon={Inbox} tone="amber" title="«Boshqa» so'rovlari" value={data.requests.length} hint={`${data.requests.reduce((s, r) => s + r.count, 0)} talaba`} />
        <StatCard icon={TrendingUp} tone="green" title="Eng ko'p" value={top[0]?.name || '—'} hint={top[0] ? `${top[0].users} talaba` : ''} />
        <StatCard icon={BookOpen} tone="rose" title="Umumiy testlar" value={data.stats.reduce((s, x) => s + x.tests, 0)} />
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <ButtonsEditor data={data} onSaved={reload} />
        <div className="space-y-4">
          <h3 className="px-1 font-semibold">«Boshqa» orqali yozilganlar — so'rovlar</h3>
          {data.requests.length
            ? data.requests.map((r) => <RequestCard key={r.key} r={r} data={data} onDone={reload} />)
            : <Card><Empty icon="✅" text="Yangi so'rov yo'q" /></Card>}
        </div>
      </div>

      <Card className="mt-5">
        <CardHeader title="Universitetlar bo'yicha statistika" subtitle="Faol — shu hafta test ishlab ball to'plaganlar" />
        <div className="overflow-x-auto px-2 pb-3">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-500"><tr><th className="p-2">Universitet</th><th className="p-2">Talabalar</th><th className="p-2">7 kunda yangi</th><th className="p-2">Haftada faol</th><th className="p-2">Testlar</th><th className="p-2">Premium</th><th className="p-2">To'lagan</th></tr></thead>
            <tbody>
              {data.stats.map((s) => (
                <tr key={s.key} className="border-t border-white/60">
                  <td className="p-2 font-medium">{s.name} {s.pending && <Badge tone="amber">so'rov</Badge>} {s.tests === 0 && s.key !== 'none' && <Badge tone="red">test yo'q</Badge>}</td>
                  <td className="p-2">{s.users}</td><td className="p-2">{s.new7d}</td><td className="p-2">{s.active7d}</td>
                  <td className="p-2">{s.tests}</td><td className="p-2">{s.premium}</td><td className="p-2">{s.payers}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="mt-5">
        <CardHeader title="Havolalar va reklama manbalari" subtitle="Talaba qaysi havola orqali kelgani (?start=...). O'z havolangizni yasash: t.me/BOT?start=ig_tatu" />
        {data.sources.length ? (
          <div className="overflow-x-auto px-2 pb-3">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-slate-500"><tr><th className="p-2">Manba</th><th className="p-2">Talabalar</th><th className="p-2">To'lagan</th><th className="p-2">Konversiya</th></tr></thead>
              <tbody>
                {data.sources.map((s) => (
                  <tr key={s.source} className="border-t border-white/60">
                    <td className="p-2 font-mono text-xs">{s.source}</td><td className="p-2">{s.users}</td><td className="p-2">{s.payers}</td>
                    <td className="p-2">{s.users ? `${Math.round((s.payers / s.users) * 1000) / 10}%` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty icon="🔗" text="Hali ma'lumot yo'q" />}
      </Card>
    </>
  );
}
