import { useState } from 'react';
import { Check, Eye, EyeOff, Pencil } from 'lucide-react';
import { Card, CardHeader, PageHeader, Badge, Tabs, Loading, ErrorBox, Empty } from '../components/ui.jsx';
import { useAction } from '../components/Layout.jsx';
import { api, useApi } from '../data/api.js';
import { QuestionEditor, QuestionView } from './Library.jsx';

// ============================================================
// ⚠️ Shikoyatlar: talabalar "⚠️ Javob xato" bosgan savollar.
// 3 xil talaba shikoyat qilsa savol avtomatik yashiriladi.
// Admin: javobni tuzatadi → shikoyat yopiladi (savol qaytariladi), yoki savolni yashirin qoldiradi
// ============================================================

export default function Reports() {
  const act = useAction();
  const [tab, setTab] = useState('open');
  const [editing, setEditing] = useState(null);
  const { data, error, loading, reload } = useApi('/questions/reported', { refreshMs: 60000 });
  const resolve = (x, body, msg) => act(() => api(`/questions/${x.hash}/resolve`, { method: 'POST', body }), msg).then(reload);
  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBox error={error} onRetry={reload} />;
  const list = tab === 'open' ? data.open : data.resolved;
  return (
    <>
      <PageHeader title="Shikoyatlar" subtitle={`Talabalar "⚠️ Javob xato" deb belgilagan savollar. 3 ta shikoyatda savol avtomatik yashiriladi.`} />
      <Card>
        <CardHeader title="Savollar" right={<Tabs value={tab} onChange={setTab} items={[{ value: 'open', label: 'Ochiq', count: data.open.length }, { value: 'resolved', label: "Ko'rib chiqilgan" }]} />} />
        <div className="space-y-3 p-4">
          {list.map((x) => (
            <div key={x.hash}>
              {x.tests.length > 0 && <p className="mb-1 text-xs text-slate-500">📘 {x.tests.join(' · ')}</p>}
              {editing === x.hash ? (
                <QuestionEditor q={x} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); resolve(x, { hidden: false }, '✅ Javob tuzatildi, savol qaytarildi'); }} />
              ) : (
                <QuestionView q={x} actions={tab === 'open' && <button className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-sky-600" title="Tahrirlash" onClick={() => setEditing(x.hash)}><Pencil size={15} /></button>} />
              )}
              {tab === 'open' && editing !== x.hash && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <span className="self-center text-xs text-slate-500">To'g'ri javob:</span>
                  {x.options.map((o, j) => (
                    <button key={j} className={`rounded-full px-2.5 py-1 text-xs ${j === x.correctIndex ? 'bg-emerald-600 text-white' : 'bg-white/70 hover:bg-white'}`} onClick={() => resolve(x, { correctIndex: j, hidden: false }, '✅ Javob saqlandi, savol qaytarildi')}>{String.fromCharCode(65 + j)}</button>
                  ))}
                  <span className="flex-1" />
                  <button className="btn-light" onClick={() => resolve(x, { hidden: false }, "✅ Javob to'g'ri — shikoyat yopildi")}><Check size={15} /> Javob to'g'ri</button>
                  {x.hidden
                    ? <button className="btn-light" onClick={() => resolve(x, { hidden: false }, '👁 Savol qaytarildi')}><Eye size={15} /> Qaytarish</button>
                    : <button className="btn-light text-rose-600" onClick={() => resolve(x, { hidden: true }, '🙈 Savol yashirildi')}><EyeOff size={15} /> Yashirish</button>}
                  {x.hidden && <button className="btn-light" onClick={() => resolve(x, { hidden: true }, 'Yashirin qoldirildi')}>Yashirin qoldirish</button>}
                </div>
              )}
              {tab === 'resolved' && x.hidden && <Badge tone="red">yashirin qoldirilgan</Badge>}
            </div>
          ))}
          {!list.length && <Empty icon="✅" text={tab === 'open' ? "Ochiq shikoyat yo'q" : "Hali ko'rib chiqilgan yo'q"} />}
        </div>
      </Card>
    </>
  );
}
