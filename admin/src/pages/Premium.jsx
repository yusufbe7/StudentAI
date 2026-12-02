import { useEffect, useState } from 'react';
import { Check, X, ImageOff, ZoomIn, Link2, Trash2, Gift, Save, Wallet, Users, TrendingUp, Star, Bot, QrCode, RefreshCw, Power } from 'lucide-react';
import { Card, CardHeader, PageHeader, Badge, Avatar, Tabs, Modal, Loading, ErrorBox, Empty, StatCard, Toggle, som, ago, date } from '../components/ui.jsx';
import { useAction } from '../components/Layout.jsx';
import { api, apiBlobUrl, useApi } from '../data/api.js';
import OldPayments from './Payments.jsx';

// ============================================================
// ⭐ Premium va to'lovlar: noyob summa bilan avtomatik tasdiq (userbot),
// mos kelmagan to'lovlar, chek skrinshotlari, qo'lda premium, sozlamalar, statistika
// ============================================================

const STATUS = {
  pending: ['amber', 'Kutilmoqda'], paid: ['green', "To'langan"], expired: ['slate', "Muddati o'tgan"],
  manual_review: ['sky', 'Qo\'lda tekshirish'], rejected: ['red', 'Rad etilgan'], cancelled: ['slate', 'Bekor qilingan'],
};
const StatusBadge = ({ s }) => { const [tone, label] = STATUS[s] || ['slate', s]; return <Badge tone={tone}>{label}</Badge>; };
const planLabel = (p) => (p === 'week' ? '1 hafta' : p === 'month' ? '1 oy' : p);

function Screenshot({ id, onZoom }) {
  const [src, setSrc] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let url;
    apiBlobUrl(`/premium/payments/${id}/screenshot`).then((u) => { url = u; setSrc(u); }).catch(() => setFailed(true));
    return () => url && URL.revokeObjectURL(url);
  }, [id]);
  if (failed) return <div className="grid h-44 place-items-center rounded-xl bg-white/50 text-sm text-slate-500"><ImageOff /> Rasm yuklanmadi</div>;
  if (!src) return <div className="h-44 animate-pulse rounded-xl bg-white/50" />;
  return (
    <button className="group relative block h-44 w-full overflow-hidden rounded-xl bg-white" onClick={() => onZoom(src)}>
      <img src={src} alt="Chek" className="h-full w-full object-cover object-top" />
      <span className="absolute inset-0 grid place-items-center bg-slate-900/0 text-white opacity-0 transition group-hover:bg-slate-900/30 group-hover:opacity-100"><ZoomIn /></span>
    </button>
  );
}

function PaymentsTab() {
  const [status, setStatus] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const q = new URLSearchParams({ status, ...(from ? { from } : {}), ...(to ? { to } : {}) }).toString();
  const { data, error, loading, reload } = useApi(`/premium/payments?${q}`, { refreshMs: 30000 });
  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBox error={error} onRetry={reload} />;
  const c = data.counts;
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2 p-4">
        <select className="input !w-auto" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">Barchasi ({c.all || 0})</option>
          {Object.keys(STATUS).map((s) => <option key={s} value={s}>{STATUS[s][1]} ({c[s] || 0})</option>)}
        </select>
        <input type="date" className="input !w-auto" value={from} onChange={(e) => setFrom(e.target.value)} />
        <span className="text-slate-400">—</span>
        <input type="date" className="input !w-auto" value={to} onChange={(e) => setTo(e.target.value)} />
      </div>
      {data.payments.length ? (
        <div className="overflow-x-auto px-2 pb-3">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-500"><tr><th className="p-2">Foydalanuvchi</th><th className="p-2">Tarif</th><th className="p-2">Summa</th><th className="p-2">Holat</th><th className="p-2">Yaratilgan</th><th className="p-2">To'langan</th></tr></thead>
            <tbody>
              {data.payments.map((p) => (
                <tr key={p.id} className="border-t border-white/60">
                  <td className="p-2"><div className="font-medium">{p.name || p.userId}</div><div className="text-xs text-slate-500">ID {p.userId}{p.phone ? ` · ${p.phone}` : ''}</div></td>
                  <td className="p-2">{planLabel(p.plan)}</td>
                  <td className="p-2 font-semibold">{som(p.uniqueAmount)}</td>
                  <td className="p-2"><StatusBadge s={p.status} />{p.by && p.by !== 'auto' ? <span className="ml-1 text-xs text-slate-400">qo'lda</span> : null}</td>
                  <td className="p-2 text-slate-500">{ago(p.createdAt)}</td>
                  <td className="p-2 text-slate-500">{p.paidAt ? date(p.paidAt) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Empty icon="🧾" text="To'lov yo'q" />}
    </Card>
  );
}

function UnmatchedTab() {
  const act = useAction();
  const { data, error, loading, reload } = useApi('/premium/unmatched', { refreshMs: 30000 });
  const [linking, setLinking] = useState(null);
  const [userId, setUserId] = useState('');
  const [plan, setPlan] = useState('month');
  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBox error={error} onRetry={reload} />;
  const link = (body) => act(() => api(`/premium/unmatched/${linking.id}/link`, { method: 'POST', body }), "✅ Ulandi — premium yoqildi").then((r) => { if (r) { setLinking(null); reload(); } });
  return (
    <>
      {data.unmatched.length ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {data.unmatched.map((x) => (
            <Card key={x.id} className="p-4">
              <div className="flex items-center justify-between"><span className="text-lg font-bold">{som(x.amount)}</span><span className="text-xs text-slate-500">{ago(x.createdAt)}</span></div>
              <pre className="mt-2 max-h-32 overflow-auto whitespace-pre-wrap rounded-xl bg-white/60 p-2 text-xs">{x.rawMessage}</pre>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button className="btn-light justify-center" onClick={() => act(() => api(`/premium/unmatched/${x.id}/ignore`, { method: 'POST' }), "E'tiborsiz qoldirildi").then(reload)}><Trash2 size={16} /> E'tiborsiz</button>
                <button className="btn-dark justify-center" onClick={() => { setLinking(x); setUserId(''); setPlan('month'); }}><Link2 size={16} /> Foydalanuvchiga ulash</button>
              </div>
            </Card>
          ))}
        </div>
      ) : <Card><Empty icon="✅" text="Mos kelmagan to'lov yo'q" /></Card>}
      <Modal open={!!linking} onClose={() => setLinking(null)} title={`${linking ? som(linking.amount) : ''} — foydalanuvchiga ulash`}
        footer={<><button className="btn-light" onClick={() => setLinking(null)}>Bekor qilish</button><button className="btn-green" onClick={() => link({ userId, plan })}>Ulash</button></>}>
        {linking?.candidates?.length ? (
          <div className="mb-4 space-y-2">
            <p className="text-sm text-slate-600">Shu summa bilan yaqinda yaratilgan to'lovlar:</p>
            {linking.candidates.map((c) => (
              <button key={c.id} className="flex w-full items-center gap-3 rounded-xl bg-white/70 px-3 py-2 text-left hover:bg-white" onClick={() => link({ paymentId: c.id })}>
                <Avatar name={c.name || '?'} size={30} /><span className="flex-1 text-sm">{c.name || c.userId} · {planLabel(c.plan)}</span><StatusBadge s={c.status} />
              </button>
            ))}
          </div>
        ) : null}
        <label className="text-sm text-slate-600">Foydalanuvchi Telegram ID</label>
        <input className="input mt-1" value={userId} onChange={(e) => setUserId(e.target.value.trim())} placeholder="123456789" />
        <label className="mt-3 block text-sm text-slate-600">Tarif</label>
        <select className="input mt-1" value={plan} onChange={(e) => setPlan(e.target.value)}><option value="week">1 hafta</option><option value="month">1 oy</option></select>
      </Modal>
    </>
  );
}

function ScreenshotsTab() {
  const act = useAction();
  const { data, error, loading, reload } = useApi('/premium/payments?status=manual_review', { refreshMs: 30000 });
  const [zoom, setZoom] = useState(null);
  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBox error={error} onRetry={reload} />;
  const decide = (p, approve) => act(() => api(`/premium/payments/${p.id}/decide`, { method: 'POST', body: { approve } }), approve ? '✅ Tasdiqlandi, premium yoqildi' : '❌ Rad etildi').then(reload);
  return (
    <>
      {data.payments.length ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {data.payments.map((p) => (
            <Card key={p.id} className="p-4">
              <div className="mb-3 flex items-center gap-3">
                <Avatar name={p.name || '?'} />
                <div className="min-w-0 flex-1"><p className="truncate font-medium">{p.name || p.userId}</p><p className="truncate text-xs text-slate-500">ID {p.userId}{p.phone ? ` · ${p.phone}` : ''} · {ago(p.createdAt)}</p></div>
                <div className="text-right"><div className="text-sm font-bold">{som(p.uniqueAmount)}</div><div className="text-xs text-slate-500">{planLabel(p.plan)}</div></div>
              </div>
              {p.screenshotFileId ? <Screenshot id={p.id} onZoom={setZoom} /> : <div className="grid h-20 place-items-center rounded-xl bg-white/50 text-sm text-slate-500">Rasm yo'q</div>}
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button className="btn-light justify-center text-rose-600" onClick={() => decide(p, false)}><X size={16} /> Rad etish</button>
                <button className="btn-green justify-center" onClick={() => decide(p, true)}><Check size={16} /> Tasdiqlash</button>
              </div>
            </Card>
          ))}
        </div>
      ) : <Card><Empty icon="🧾" text="Tekshiriladigan chek yo'q" /></Card>}
      <Modal open={!!zoom} onClose={() => setZoom(null)} title="Chek">{zoom && <img src={zoom} alt="Chek" className="max-h-[70vh] w-full rounded-xl object-contain" />}</Modal>
    </>
  );
}

// 💳 Userbot (CardXabar): avto-to'lov holati
function UserbotCard() {
  const act = useAction();
  const { data, reload } = useApi('/premium/userbot', { refreshMs: 15000 });
  if (!data) return null;
  const on = data.state === 'connected';
  const tone = on ? 'green' : ['error', 'bad', 'no_bot'].includes(data.state) ? 'red' : 'slate';
  const label = on ? 'Ulangan' : !data.hasApi ? 'API sozlanmagan' : { error: 'Tarmoq xatosi (qayta ulanadi)', bad: 'Sessiya bekor — qayta ulang', no_bot: 'Bank boti topilmadi' }[data.state] || 'Ulanmagan';
  return (
    <Card className="p-5 xl:col-span-2">
      <div className="flex flex-wrap items-center gap-2">
        <Bot size={18} className="text-emerald-600" /><h3 className="font-semibold">Avto-to'lov (userbot · @{data.bankBot})</h3>
        <Badge tone={tone}>{label}</Badge>
      </div>
      {on && (
        <div className="mt-3 grid grid-cols-2 gap-3 text-sm lg:grid-cols-4">
          <div><div className="text-xs text-slate-500">Akkaunt</div><div className="font-medium">{data.account?.name}{data.account?.username ? ` (@${data.account.username})` : ''}</div></div>
          <div><div className="text-xs text-slate-500">Bank xabarlari</div><div className="font-medium">{data.msgCount} {data.lastMsgAt ? `· ${ago(data.lastMsgAt)}` : ''}</div></div>
          <div><div className="text-xs text-slate-500">Avto-tasdiqlangan</div><div className="font-medium">{data.paidCount} {data.lastPaidAt ? `· ${ago(data.lastPaidAt)}` : ''}</div></div>
          <div><div className="text-xs text-slate-500">Ishga tushgan</div><div className="font-medium">{data.startedAt ? ago(data.startedAt) : '—'}</div></div>
        </div>
      )}
      {on && data.recent?.length > 0 && (
        <div className="mt-3 space-y-1 text-xs">
          <div className="font-medium text-slate-600">Oxirgi bank xabarlari</div>
          {data.recent.map((x, i) => (
            <div key={i} className="rounded-lg bg-white/50 px-2 py-1"><span className="text-slate-500">{ago(x.at)}</span> · <b>{x.result}</b><div className="truncate text-slate-500">{x.text}</div></div>
          ))}
        </div>
      )}
      {['error', 'bad', 'no_bot'].includes(data.state) && <p className="mt-2 text-sm text-rose-600">{data.error}</p>}
      {!data.hasApi ? (
        <p className="mt-2 text-sm text-slate-600">Render → Environment'ga <code>USERBOT_API_ID</code> va <code>USERBOT_API_HASH</code> qo'shing (my.telegram.org → API development tools), keyin shu yerdan yoki botda <code>/userbot</code> orqali QR bilan ulang.</p>
      ) : (
        <>
          <p className="mt-2 text-xs text-slate-500">QR kod sizning Telegram'ingizga (botga) yuboriladi. Telefonda: Sozlamalar → Qurilmalar → Qurilmani ulash → skanerlang. Botda <code>/userbot</code> buyrug'i ham shu ishni qiladi.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="btn-dark" onClick={() => act(() => api('/premium/userbot/qr', { method: 'POST' }), "📷 QR kod Telegram'ingizga yuborildi").then(reload)}><QrCode size={16} /> {on ? 'Boshqa akkaunt (QR)' : 'QR orqali ulash'}</button>
            {on && <button className="btn-light" onClick={() => act(() => api('/premium/userbot/check', { method: 'POST' }), (r) => `🔍 ${r.count} ta xabar tekshirildi, tasdiqlandi: ${r.paid}`).then(reload)}><RefreshCw size={16} /> Hozir tekshirish</button>}
            {on && <button className="btn-light" onClick={() => act(() => api('/premium/userbot/restart', { method: 'POST' }), '🔄 Qayta ulandi').then(reload)}><RefreshCw size={16} /> Qayta ulash</button>}
            {on && <button className="btn-light" onClick={() => { if (confirm("Userbot uzilsinmi? Avto-to'lov o'chadi.")) act(() => api('/premium/userbot/off', { method: 'POST' }), '⛔ Uzildi').then(reload); }}><Power size={16} /> Uzish</button>}
          </div>
        </>
      )}
    </Card>
  );
}

function GiveAndSettings() {
  const act = useAction();
  const { data, error, loading, reload } = useApi('/premium/settings');
  const [s, setS] = useState(null);
  const [userId, setUserId] = useState('');
  const [days, setDays] = useState('30');
  useEffect(() => { if (data) setS(data.settings); }, [data]);
  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBox error={error} onRetry={reload} />;
  if (!s) return null;
  const field = (k, label, type = 'number', hint) => (
    <div className="flex items-center justify-between gap-3 py-2">
      <span className="text-sm"><span className="font-medium">{label}</span>{hint && <span className="block text-xs text-slate-500">{hint}</span>}</span>
      <input type={type} className="input !w-48" value={s[k] ?? ''} onChange={(e) => setS({ ...s, [k]: type === 'number' ? Number(e.target.value) : e.target.value })} />
    </div>
  );
  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
      <UserbotCard />
      <Card className="p-5">
        <div className="flex items-center gap-2"><Gift size={18} className="text-violet-600" /><h3 className="font-semibold">Qo'lda premium berish</h3></div>
        <p className="mt-1 text-xs text-slate-500">Faol premium bo'lsa, muddat uning tugash sanasidan qo'shiladi.</p>
        <div className="mt-3 grid grid-cols-[1fr_7rem_auto] gap-2">
          <input className="input" placeholder="Telegram ID" value={userId} onChange={(e) => setUserId(e.target.value.trim())} />
          <input type="number" className="input" value={days} onChange={(e) => setDays(e.target.value)} />
          <button className="btn-dark" onClick={() => act(() => api('/premium/give', { method: 'POST', body: { userId, days: Number(days) } }), (r) => `✅ ${date(r.until)} gacha`)}>Berish</button>
        </div>
      </Card>
      <Card className="p-5">
        <div className="flex items-center gap-2"><Save size={18} className="text-sky-600" /><h3 className="font-semibold">Sozlamalar</h3></div>
        <div className="mt-2 divide-y divide-white/60">
          {field('cardNumber', 'Karta raqami', 'text', "Foydalanuvchiga <code> ichida ko'rsatiladi")}
          {field('cardOwner', 'Karta egasi', 'text')}
          {field('priceWeek', "1 hafta narxi (so'm)")}
          {field('priceMonth', "1 oy narxi (so'm)")}
          {field('freeQuestions', 'Bepul ochiq savollar', 'number', 'Har bir testdan tasodifiy')}
          {field('freeUploads', 'Bepul yuklashlar soni')}
          {field('suffixMin', 'Qo\'shimcha (min)', 'number', 'Noyob summa = narx + qo\'shimcha, masalan 7 000 + 12 = 7 012')}
          {field('suffixMax', 'Qo\'shimcha (max)', 'number', 'Standart: 11–99')}
          {field('ttlMin', "To'lov muddati (daqiqa)")}
          {field('lateMin', "Kech to'lov oynasi (daqiqa)", 'number', "Muddatdan keyin shuncha vaqt summa band turadi va kech kelgan pul ham shu to'lovga yoziladi")}
          <div className="py-2"><Toggle checked={!!s.autoConfirm} onChange={(v) => setS({ ...s, autoConfirm: v })} label="Avto-tasdiq" hint="O'chiq bo'lsa, mos kelgan to'lov adminga 'Tasdiqlash' tugmasi bilan boradi" /></div>
          {field('maxQuestionsPerFile', 'Faylda maksimal savol')}
          {field('dailyUploadCap', 'Kunlik yuklash chegarasi', 'number', 'Suiiste\'molga qarshi (premium uchun ham)')}
          {field('firstUploadPremiumDays', 'Birinchi test uchun Premium (kun)', 'number', "Universitetida birinchi bo'lib umumiy test yuklaganga; 0 — o'chiq")}
          {field('firstUploadMinQuestions', 'Bonus uchun minimal savollar', 'number', 'Javobi bor savollar soni')}
        </div>
        <button className="btn-dark mt-3" onClick={() => act(() => api('/premium/settings', { method: 'PUT', body: s }), '💾 Saqlandi').then(reload)}><Save size={16} /> Saqlash</button>
      </Card>
    </div>
  );
}

// 📨 Bank xabarlari jurnali: har bir CardXabar xabari va natijasi
function NoticesTab() {
  const { data, error, loading, reload } = useApi('/premium/notices', { refreshMs: 20000 });
  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBox error={error} onRetry={reload} />;
  const tone = (r) => (['matched', 'late'].includes(r) ? 'green' : ['unmatched', 'ambiguous', 'fractional', 'no_amount'].includes(r) ? 'amber' : r === 'matched_manual' ? 'blue' : 'slate');
  return (
    <Card>
      <CardHeader title="Bank xabarlari" subtitle="Userbot o'qigan va admin forward qilgan xabarlar. Bitta xabar faqat bir marta hisoblanadi." />
      {data.notices.length ? (
        <div className="divide-y divide-white/60">
          {data.notices.map((n) => (
            <div key={n.key} className="flex flex-col gap-1 px-4 py-3 text-sm sm:flex-row sm:items-start sm:gap-4">
              <div className="w-40 shrink-0 text-xs text-slate-500">{ago(n.at)}<div className="truncate">{n.key.startsWith('fwd:') ? '📨 forward' : '🤖 userbot'}</div></div>
              <div className="w-28 shrink-0 font-semibold">{n.amount ? som(n.amount) : '—'}{n.last4 && <div className="text-xs font-normal text-slate-500">***{n.last4}</div>}</div>
              <div className="w-52 shrink-0"><Badge tone={tone(n.result)}>{n.resultText}</Badge></div>
              <pre className="min-w-0 flex-1 whitespace-pre-wrap break-words font-sans text-xs text-slate-600">{n.text}</pre>
            </div>
          ))}
        </div>
      ) : <Empty icon="📨" text="Hali bank xabari kelmagan" />}
    </Card>
  );
}

function StatsTab() {
  const { data, error, loading, reload } = useApi('/premium/stats', { refreshMs: 60000 });
  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBox error={error} onRetry={reload} />;
  const max = Math.max(1, ...data.revenueByDay.map((d) => d.sum));
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={Wallet} tone="green" title="Jami daromad" value={som(data.revenueTotal)} hint={`${data.paidCount} ta to'lov`} />
        <StatCard icon={Star} tone="amber" title="Faol premiumlar" value={data.activePremium} />
        <StatCard icon={TrendingUp} tone="sky" title="Konversiya" value={`${data.conversion}%`} hint={`${data.payers} / ${data.users} foydalanuvchi`} />
        <StatCard icon={Users} tone="rose" title="Kutilmoqda" value={data.pending} hint={`${data.manualReview} chek · ${data.unmatched} mos kelmagan`} />
      </div>
      <Card>
        <CardHeader title="Kunlik daromad" subtitle="Oxirgi 30 kun" />
        {data.revenueByDay.length ? (
          <div className="flex h-48 items-end gap-1 px-4 pb-4">
            {data.revenueByDay.map((d) => (
              <div key={d.date} className="group relative flex-1">
                <div className="rounded-t bg-sky-500/80" style={{ height: `${(d.sum / max) * 170}px` }} />
                <span className="pointer-events-none absolute -top-6 left-1/2 hidden -translate-x-1/2 whitespace-nowrap rounded bg-slate-900 px-1.5 py-0.5 text-[10px] text-white group-hover:block">{d.date}: {som(d.sum)}</span>
              </div>
            ))}
          </div>
        ) : <Empty icon="📈" text="Hali to'lov yo'q" />}
      </Card>
    </div>
  );
}

export default function Premium() {
  const [tab, setTab] = useState('payments');
  const { data: st } = useApi('/premium/stats', { refreshMs: 30000 });
  return (
    <>
      <PageHeader title="Premium va to'lovlar" subtitle="Noyob summa bilan avtomatik tasdiq, mos kelmagan to'lovlar, cheklar va sozlamalar" />
      <div className="mb-4">
        <Tabs value={tab} onChange={setTab} items={[
          { value: 'payments', label: "To'lovlar" },
          { value: 'unmatched', label: 'Mos kelmaganlar', count: st?.unmatched },
          { value: 'screens', label: 'Skrinshotlar', count: st?.manualReview },
          { value: 'notices', label: 'Bank xabarlari' },
          { value: 'settings', label: 'Premium berish va sozlamalar' },
          { value: 'stats', label: 'Statistika' },
          { value: 'archive', label: 'Arxiv (eski VIP cheklar)' },
        ]} />
      </div>
      {tab === 'payments' && <PaymentsTab />}
      {tab === 'unmatched' && <UnmatchedTab />}
      {tab === 'screens' && <ScreenshotsTab />}
      {tab === 'notices' && <NoticesTab />}
      {tab === 'settings' && <GiveAndSettings />}
      {tab === 'stats' && <StatsTab />}
      {tab === 'archive' && <OldPayments embedded />}
    </>
  );
}
