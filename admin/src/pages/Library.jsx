import { useEffect, useState } from 'react';
import { Search, Lock, Globe, EyeOff, Eye, Trash2, Save, Pencil, X, BookOpen, Bot } from 'lucide-react';
import { Card, PageHeader, Badge, Tabs, Modal, Loading, ErrorBox, Empty, fmt, date } from '../components/ui.jsx';
import { useAction } from '../components/Layout.jsx';
import { api, useApi } from '../data/api.js';

// ============================================================
// 📚 Test kutubxonasi: talabalar yuklagan va tayyor (admin) testlar.
// Testni ochish → savollarni tahrirlash, yashirish, testdan olib tashlash;
// testni umumiy/shaxsiy qilish, kutubxonada yashirish, o'chirish
// ============================================================

const SOURCE = { file: ['slate', 'fayldan'], ai: ['violet', 'AI taxmini'], verified: ['green', 'tasdiqlangan'] };

// Bitta savolni tahrirlash (matn, variantlar, to'g'ri javob)
export function QuestionEditor({ q, onSaved, onCancel }) {
  const act = useAction();
  const [text, setText] = useState(q.q);
  const [opts, setOpts] = useState(q.options);
  const [correct, setCorrect] = useState(q.correctIndex);
  const save = () => act(() => api(`/questions/${q.hash}`, { method: 'PUT', body: { q: text, options: opts, correctIndex: correct } }), '💾 Savol saqlandi').then((r) => r && onSaved?.());
  return (
    <div className="space-y-2 rounded-xl bg-white/80 p-3">
      <textarea className="input min-h-16" value={text} onChange={(e) => setText(e.target.value)} />
      {opts.map((o, i) => (
        <div key={i} className="flex items-center gap-2">
          <input type="radio" name={`c_${q.hash}`} checked={correct === i} onChange={() => setCorrect(i)} title="To'g'ri javob" />
          <input className="input" value={o} onChange={(e) => setOpts(opts.map((x, j) => (j === i ? e.target.value : x)))} />
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1 text-xs text-slate-600"><input type="radio" name={`c_${q.hash}`} checked={correct === null} onChange={() => setCorrect(null)} /> Javob noma'lum</label>
        <span className="flex-1" />
        <button className="btn-light" onClick={onCancel}><X size={15} /> Bekor</button>
        <button className="btn-dark" onClick={save}><Save size={15} /> Saqlash</button>
      </div>
    </div>
  );
}

export function QuestionView({ q, i, onEdit, actions }) {
  const [tone, label] = SOURCE[q.source] || ['amber', 'javobsiz'];
  return (
    <div className={`rounded-xl p-3 ${q.hidden ? 'bg-rose-50/70' : 'bg-white/60'}`}>
      <div className="flex items-start gap-2">
        <p className="flex-1 text-sm font-medium">{i !== undefined && <span className="text-slate-400">{i + 1}. </span>}{q.q}</p>
        <div className="flex shrink-0 items-center gap-1">
          <Badge tone={q.correctIndex === null ? 'amber' : tone}>{q.correctIndex === null ? 'javobsiz' : label}</Badge>
          {q.hidden && <Badge tone="red">yashirin</Badge>}
          {q.reports > 0 && <Badge tone="red">⚠️ {q.reports}</Badge>}
          {onEdit && <button className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-sky-600" title="Tahrirlash" onClick={onEdit}><Pencil size={15} /></button>}
          {actions}
        </div>
      </div>
      <ul className="mt-1 space-y-0.5 text-sm">
        {q.options.map((o, j) => <li key={j} className={j === q.correctIndex ? 'font-semibold text-emerald-700' : 'text-slate-600'}>{j === q.correctIndex ? '✅' : '▫️'} {o}</li>)}
      </ul>
    </div>
  );
}

function TestModal({ id, onClose, onChanged }) {
  const act = useAction();
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState(null);
  const [title, setTitle] = useState('');
  const [confirmDel, setConfirmDel] = useState(false);
  const { data, error, loading, reload } = useApi(`/library/${id}?page=${page}&filter=${filter}&q=${encodeURIComponent(q)}`);
  useEffect(() => { if (data?.test) setTitle(data.test.title); }, [data?.test?.id]); // eslint-disable-line
  const t = data?.test;
  const patch = (body, msg) => act(() => api(`/library/${id}`, { method: 'PUT', body }), msg).then((r) => { if (r) { reload(); onChanged(); } });
  const hide = (x) => act(() => api(`/questions/${x.hash}/hidden`, { method: 'POST', body: { hidden: !x.hidden } }), x.hidden ? '👁 Savol qaytarildi' : '🙈 Savol yashirildi').then(reload);
  const removeQ = (x) => act(() => api(`/library/${id}/remove-question`, { method: 'POST', body: { hash: x.hash } }), 'Savol testdan olib tashlandi').then(() => { reload(); onChanged(); });
  const del = () => act(() => api(`/library/${id}`, { method: 'DELETE' }), "🗑 Test o'chirildi").then((r) => { if (r) { onChanged(); onClose(); } });
  const pages = data ? Math.max(1, Math.ceil(data.total / data.per)) : 1;
  return (
    <Modal wide open onClose={onClose} title={t ? `📘 ${t.title}` : 'Test'} footer={t && !t.builtin && (confirmDel
      ? <><span className="mr-auto self-center text-sm text-rose-700">Test hamma kabinetlardan o'chiriladi. Rostdanmi?</span><button className="btn-light" onClick={() => setConfirmDel(false)}>Yo'q</button><button className="btn-red" onClick={del}>Ha, o'chirish</button></>
      : <button className="btn-light mr-auto text-rose-600" onClick={() => setConfirmDel(true)}><Trash2 size={15} /> Testni o'chirish</button>)}>
      {loading && !data ? <Loading /> : error && !data ? <ErrorBox error={error} onRetry={reload} /> : (
        <div className="max-h-[70vh] space-y-3 overflow-y-auto pr-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <Badge tone={t.builtin ? 'blue' : t.isPrivate ? 'slate' : 'green'}>{t.builtin ? 'Tayyor fan' : t.isPrivate ? 'Shaxsiy' : 'Umumiy'}</Badge>
            {t.hiddenTest && <Badge tone="red">Kutubxonada yashirin</Badge>}
            <span>👤 {t.ownerName || '—'}{t.univ ? ` · ${t.univ}` : ''}</span><span>📝 {t.questions} savol</span><span>👥 {t.users} talaba</span>
            {t.unanswered > 0 && <span className="text-amber-600">❓ {t.unanswered} javobsiz</span>}
            <span>🕒 {date(t.createdAt)}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input className="input !w-64" value={title} onChange={(e) => setTitle(e.target.value)} />
            <button className="btn-light" disabled={title === t.title} onClick={() => patch({ title }, '💾 Nom saqlandi')}><Save size={15} /> Nom</button>
            {!t.builtin && <button className="btn-light" onClick={() => patch({ isPrivate: !t.isPrivate }, t.isPrivate ? '🌐 Umumiy qilindi' : '🔒 Shaxsiy qilindi')}>{t.isPrivate ? <><Globe size={15} /> Umumiy qilish</> : <><Lock size={15} /> Shaxsiy qilish</>}</button>}
            {!t.builtin && <button className="btn-light" title="Yashirilgan test yangi yuklovchilarga moslashtirilmaydi; kabinetidagilar ishlatishda davom etadi" onClick={() => patch({ hiddenTest: !t.hiddenTest }, t.hiddenTest ? 'Kutubxonaga qaytarildi' : 'Kutubxonada yashirildi')}>{t.hiddenTest ? <><Eye size={15} /> Kutubxonaga qaytarish</> : <><EyeOff size={15} /> Kutubxonada yashirish</>}</button>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Tabs value={filter} onChange={(v) => { setFilter(v); setPage(0); }} items={[{ value: 'all', label: 'Hammasi' }, { value: 'unanswered', label: 'Javobsiz' }, { value: 'ai', label: 'AI taxmini' }, { value: 'hidden', label: 'Yashirin' }]} />
            <div className="relative ml-auto w-full sm:w-60"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="input pl-9" placeholder="Savol matni" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} /></div>
          </div>
          {data.questions.map((x, i) => (editing === x.hash
            ? <QuestionEditor key={x.hash} q={x} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />
            : <QuestionView key={x.hash} q={x} i={page * data.per + i} onEdit={() => setEditing(x.hash)} actions={<>
                <button className="rounded-lg p-1 text-slate-400 hover:bg-white" title={x.hidden ? 'Qaytarish' : 'Yashirish'} onClick={() => hide(x)}>{x.hidden ? <Eye size={15} /> : <EyeOff size={15} />}</button>
                <button className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-rose-500" title="Testdan olib tashlash" onClick={() => removeQ(x)}><Trash2 size={15} /></button>
              </>} />))}
          {!data.questions.length && <Empty icon="🔍" text="Savol topilmadi" />}
          {pages > 1 && (
            <div className="flex items-center justify-center gap-2 text-xs">
              <button className="btn-light !px-2.5 !py-1 text-xs" disabled={page === 0} onClick={() => setPage(page - 1)}>Oldingi</button>
              <span>{page + 1} / {pages}</span>
              <button className="btn-light !px-2.5 !py-1 text-xs" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>Keyingi</button>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

export default function Library() {
  const [tab, setTab] = useState('all');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);
  const { data, error, loading, reload } = useApi(`/library?tab=${tab}&q=${encodeURIComponent(q)}`);
  return (
    <>
      <PageHeader title="Test kutubxonasi" subtitle="Talabalar yuklagan va tayyor testlar: savollarni tahrirlash, yashirish, o'chirish" />
      {data && (
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Card className="p-4"><p className="text-xs text-slate-500">Testlar</p><p className="text-2xl font-bold">{fmt(data.counts.all)}</p></Card>
          <Card className="p-4"><p className="text-xs text-slate-500">Savollar bazasi</p><p className="text-2xl font-bold">{fmt(data.bank.questions)}</p></Card>
          <Card className="p-4"><p className="text-xs text-slate-500">Javobi bor</p><p className="text-2xl font-bold">{fmt(data.bank.withAnswer)}</p></Card>
          <Card className="p-4"><p className="text-xs text-slate-500">Javobsiz savolli testlar</p><p className="text-2xl font-bold text-amber-600">{fmt(data.counts.unanswered)}</p></Card>
        </div>
      )}
      <Card>
        <div className="flex flex-wrap items-center gap-3 p-4">
          <Tabs value={tab} onChange={setTab} items={[
            { value: 'all', label: 'Hammasi', count: data?.counts.all },
            { value: 'public', label: 'Umumiy', count: data?.counts.public },
            { value: 'private', label: 'Shaxsiy', count: data?.counts.private },
            { value: 'unanswered', label: 'Javobsiz bor', count: data?.counts.unanswered },
          ]} />
          <div className="relative ml-auto w-full sm:w-72"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="input pl-9" placeholder="Test, yuklovchi yoki universitet" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        </div>
        {loading && !data ? <Loading /> : error && !data ? <div className="p-4"><ErrorBox error={error} onRetry={reload} /></div> : data.tests.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px]">
              <thead><tr className="border-y border-white/60"><th className="th">Test</th><th className="th">Yuklagan</th><th className="th text-right">Savollar</th><th className="th text-right">Javobsiz</th><th className="th text-right">Talabalar</th><th className="th">Holat</th><th className="th">Sana</th></tr></thead>
              <tbody>
                {data.tests.map((t) => (
                  <tr key={t.id} className="cursor-pointer border-b border-white/50 hover:bg-white/40" onClick={() => setOpen(t.id)}>
                    <td className="td"><div className="flex items-center gap-2">{t.builtin ? <BookOpen size={16} className="text-sky-600" /> : <span>📘</span>}<span className="max-w-[260px] truncate font-medium">{t.title}</span></div></td>
                    <td className="td"><p className="max-w-[180px] truncate">{t.ownerName || '—'}</p><p className="max-w-[180px] truncate text-xs text-slate-500">{t.univ}</p></td>
                    <td className="td text-right">{fmt(t.questions)}{t.ai > 0 && <span className="ml-1 text-xs text-violet-600" title="AI taxmini"><Bot size={11} className="inline" /> {t.ai}</span>}</td>
                    <td className={`td text-right ${t.unanswered ? 'font-semibold text-amber-600' : 'text-slate-400'}`}>{t.unanswered || '—'}</td>
                    <td className="td text-right">{t.users}</td>
                    <td className="td"><div className="flex flex-wrap gap-1"><Badge tone={t.builtin ? 'blue' : t.isPrivate ? 'slate' : 'green'}>{t.builtin ? 'Tayyor' : t.isPrivate ? 'Shaxsiy' : 'Umumiy'}</Badge>{t.hiddenTest && <Badge tone="red">yashirin</Badge>}{t.hidden > 0 && <Badge tone="red">🙈 {t.hidden}</Badge>}</div></td>
                    <td className="td text-xs text-slate-500">{date(t.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty icon="📚" text="Test topilmadi" />}
      </Card>
      {open && <TestModal id={open} onClose={() => setOpen(null)} onChanged={reload} />}
    </>
  );
}
