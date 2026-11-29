import { useState } from 'react';
import { Check, GitMerge, Search } from 'lucide-react';
import { Card, PageHeader, Badge, Loading, ErrorBox, Empty, ago } from '../components/ui.jsx';
import { useAction } from '../components/Layout.jsx';
import { api, useApi } from '../data/api.js';

// Talabalar "Ro'yxatda yo'q" deb yozgan universitetlar (university_raw, pending):
// yangi OTM sifatida qo'shish yoki mavjudiga birlashtirish
const norm = (s) => String(s || '').toLowerCase().replace(/[ʻʼ‘’'`]/g, '').replace(/[^a-z0-9а-яё ]+/gi, ' ').trim();

function Row({ r, universities, onDone }) {
  const act = useAction();
  const [q, setQ] = useState('');
  const words = norm(q || r.name).split(/\s+/).filter((w) => w.length >= 2);
  const hits = universities.filter((u) => words.some((w) => norm(u.name).includes(w))).slice(0, 6);
  const resolve = (univId) => act(() => api(`/universities/requests/${r.id}/resolve`, { method: 'POST', body: { univId } }), (x) => `✅ ${x.target.name}: ${x.users} ta talaba`).then(onDone);
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-2">
        <div><p className="font-semibold">{r.name}</p><p className="text-xs text-slate-500">{ago(r.at)} · <Badge tone="amber">{r.count || 1} ta talaba</Badge></p></div>
        <button className="btn-green shrink-0" onClick={() => resolve(null)}><Check size={16} /> Yangi OTM</button>
      </div>
      <div className="mt-3 flex items-center gap-2"><Search size={14} className="text-slate-400" /><input className="input" placeholder="Mavjud OTMni qidirish..." value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {hits.map((u) => <button key={u.id} className="flex items-center gap-1 rounded-full bg-white/70 px-2.5 py-1 text-xs hover:bg-white" onClick={() => resolve(u.id)}><GitMerge size={12} /> {u.name}</button>)}
      </div>
    </Card>
  );
}

export default function Universities() {
  const { data, error, loading, reload } = useApi('/universities/requests', { refreshMs: 60000 });
  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBox error={error} onRetry={reload} />;
  return (
    <>
      <PageHeader title="Universitetlar" subtitle={`Ro'yxatda ${data.universities.length} ta OTM. Talabalar yozgan yangi nomlarni tasdiqlang yoki birlashtiring.`} />
      {data.requests.length
        ? <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{data.requests.map((r) => <Row key={r.id} r={r} universities={data.universities} onDone={reload} />)}</div>
        : <Card><Empty icon="🎓" text="Yangi so'rov yo'q" /></Card>}
    </>
  );
}
