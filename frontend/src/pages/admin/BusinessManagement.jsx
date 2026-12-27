import { useCallback, useEffect, useState } from 'react';
import api, { unwrap } from '../../api/axios';
import Header from '../../components/Header';
import Loading from '../../components/Loading';
import { useLanguage } from '../../context/LanguageContext';
import './business-management.css';

const tabs = [
  ['overview', 'Overview'], ['plans', 'Subscriptions'], ['coupons', 'Coupons'], ['orders', 'Invoices'],
  ['waitlist', 'Waitlists'], ['expenses', 'Expenses'], ['commissions', 'Teacher commissions'],
  ['referrals', 'Referral rewards'], ['refunds', 'Refund requests'],
];
const khmerTabLabels = {
  overview: 'សង្ខេប', plans: 'ការជាវ', coupons: 'ប័ណ្ណបញ្ចុះតម្លៃ', orders: 'វិក្កយបត្រ',
  waitlist: 'បញ្ជីរង់ចាំ', expenses: 'ចំណាយ', commissions: 'កម្រៃគ្រូបង្រៀន',
  referrals: 'រង្វាន់ណែនាំ', refunds: 'សំណើសងប្រាក់',
};
const khmerLabels = {
  'No records yet.': 'មិនទាន់មានទិន្នន័យទេ។',
  'Recent invoices': 'វិក្កយបត្រថ្មីៗ',
  'Create subscription plan': 'បង្កើតគម្រោងជាវ',
  'Edit subscription plan': 'កែគម្រោងជាវ',
  'Subscription plans': 'គម្រោងជាវ',
  'Member subscriptions': 'សមាជិកភាពដែលបានទិញ',
  'Create coupon': 'បង្កើតប័ណ្ណបញ្ចុះតម្លៃ',
  'Edit coupon': 'កែប័ណ្ណបញ្ចុះតម្លៃ',
  Coupons: 'ប័ណ្ណបញ្ចុះតម្លៃ',
  'Invoices and orders': 'វិក្កយបត្រ និងការបញ្ជាទិញ',
  'Course waitlists': 'បញ្ជីរង់ចាំវគ្គសិក្សា',
  'Record expense': 'កត់ត្រាចំណាយ',
  'Edit expense': 'កែចំណាយ',
  'Expense ledger': 'បញ្ជីចំណាយ',
  'Teacher commissions · default 10%': 'កម្រៃគ្រូបង្រៀន · ១០%',
  'Referral rewards · 5% pending admin approval': 'រង្វាន់ណែនាំ · ៥% រង់ចាំអនុម័ត',
  'Refund requests · review and record manual payout': 'សំណើសងប្រាក់ · ពិនិត្យ និងកត់ត្រា',
  Name: 'ឈ្មោះ', 'Slug (optional)': 'ឈ្មោះសម្រាប់តំណ (មិនចាំបាច់)',
  Description: 'ពិពណ៌នា', Price: 'តម្លៃ', Currency: 'រូបិយប័ណ្ណ',
  Interval: 'រយៈពេលជាវ', 'Duration (days)': 'ចំនួនថ្ងៃ',
  'Course discount %': 'បញ្ចុះតម្លៃវគ្គ (%)', Tier: 'កម្រិត',
  Code: 'កូដ', 'Discount type': 'ប្រភេទបញ្ចុះតម្លៃ', Value: 'តម្លៃបញ្ចុះ',
  'Max redemptions': 'ចំនួនប្រើប្រាស់អតិបរមា', Starts: 'ចាប់ផ្តើម', Ends: 'បញ្ចប់',
  Title: 'ចំណងជើង', Category: 'ប្រភេទ', Vendor: 'អ្នកផ្គត់ផ្គង់',
  Amount: 'ចំនួនទឹកប្រាក់', Date: 'កាលបរិច្ឆេទ', Note: 'កំណត់ចំណាំ',
  Invoice: 'វិក្កយបត្រ', Customer: 'អតិថិជន', Status: 'ស្ថានភាព',
  Plan: 'គម្រោង', 'Course discount': 'បញ្ចុះតម្លៃវគ្គ', Active: 'សកម្ម',
  Actions: 'សកម្មភាព', Learner: 'អ្នកសិក្សា', Expires: 'ផុតកំណត់',
  Discount: 'បញ្ចុះតម្លៃ', Used: 'បានប្រើ', State: 'ស្ថានភាព',
  Total: 'សរុប', Paid: 'បានបង់', Course: 'វគ្គសិក្សា', Joined: 'បានចូលរួម',
  Expense: 'ចំណាយ', Teacher: 'គ្រូបង្រៀន', Rate: 'អត្រា',
  Commission: 'កម្រៃ', Referrer: 'អ្នកណែនាំ', 'New learner': 'អ្នកសិក្សាថ្មី',
  Reward: 'រង្វាន់', Reason: 'មូលហេតុ',
  Edit: 'កែប្រែ', Deactivate: 'បិទដំណើរការ', 'Notify next': 'ជូនដំណឹង',
  Cancel: 'បោះបង់', Approve: 'អនុម័ត', Reject: 'បដិសេធ',
  'Mark paid': 'សម្គាល់ថាបានបង់', 'Record refunded': 'កត់ត្រាថាបានសង',
  Delete: 'លុប', 'Create plan': 'បង្កើតគម្រោង', 'Save plan': 'រក្សាទុកគម្រោង',
  'Cancel edit': 'បោះបង់ការកែប្រែ',
  'Save coupon': 'រក្សាទុកប័ណ្ណ', 'Add expense': 'បន្ថែមចំណាយ',
  'Save expense': 'រក្សាទុកចំណាយ', 'Saving…': 'កំពុងរក្សាទុក…',
};
const businessText = (text, language) => language === 'km' ? khmerLabels[text] || text : text;
const planBlank = { name: '', slug: '', description: '', tier: 'STUDENT', interval: 'MONTHLY', durationDays: 30, price: '', currency: 'USD', courseDiscount: 0, active: true };
const couponBlank = { code: '', description: '', discountType: 'PERCENT', discountValue: '', currency: 'USD', maxRedemptions: '', startsAt: '', endsAt: '', active: true };
const expenseBlank = { title: '', category: '', vendor: '', amount: '', currency: 'USD', incurredAt: new Date().toISOString().slice(0, 10), note: '' };
const money = (amount, currency = 'USD') => `${Number(amount || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${currency}`;
const date = (value) => value ? new Date(value).toLocaleDateString() : '—';

function Panel({ title, children, action }) {
  const { language } = useLanguage();
  return <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-[#111c30]"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-700"><h2 className="font-extrabold text-ink dark:text-white">{businessText(title, language)}</h2>{action}</div><div className="p-5">{children}</div></section>;
}
function Input({ label, value, onChange, type = 'text', ...props }) {
  const { language } = useLanguage();
  return <label className="block min-w-0 text-xs font-bold text-slate-600 dark:text-slate-300"><span>{businessText(label, language)}</span><input type={type} value={value ?? ''} onChange={onChange} className="input mt-1.5" {...props} /></label>;
}
function Table({ columns, rows, empty = 'No records yet.' }) {
  const { language } = useLanguage();
  if (!rows?.length) return <p className="business-empty rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500 dark:bg-slate-900/60">{businessText(empty, language)}</p>;
  return <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead className="text-[11px] uppercase tracking-wide text-slate-400"><tr>{columns.map((col) => <th key={col.label} className="px-3 py-2 font-extrabold">{businessText(col.label, language)}</th>)}</tr></thead><tbody className="divide-y divide-slate-100 dark:divide-slate-700">{rows.map((row, index) => <tr key={row.id || index} className="align-top">{columns.map((col) => <td key={col.label} className="px-3 py-3 text-slate-700 dark:text-slate-200">{col.render ? col.render(row) : row[col.key] ?? '—'}</td>)}</tr>)}</tbody></table></div>;
}

export default function BusinessManagement() {
  const { language } = useLanguage();
  const km = language === 'km';
  const [tab, setTab] = useState('overview');
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [plan, setPlan] = useState(planBlank);
  const [coupon, setCoupon] = useState(couponBlank);
  const [expense, setExpense] = useState(expenseBlank);
  const [editing, setEditing] = useState({ kind: '', id: '' });

  useEffect(() => { window.scrollTo(0, 0); }, []);

  const load = useCallback(async () => {
    try { setError(''); const result = unwrap(await api.get('/business/admin/overview')); setData(result); }
    catch (e) { setError(e.response?.data?.message || (km ? 'មិនអាចផ្ទុកទិន្នន័យអាជីវកម្មបាន។' : 'Could not load business data.')); }
    finally { setLoading(false); }
  }, [km]);
  useEffect(() => { load(); }, [load]);

  const run = async (callback, success) => {
    setBusy(true); setError(''); setNotice('');
    try { await callback(); setNotice(success); setEditing({ kind: '', id: '' }); setPlan(planBlank); setCoupon(couponBlank); setExpense(expenseBlank); await load(); }
    catch (e) { setError(e.response?.data?.message || (km ? 'សកម្មភាពមិនបានជោគជ័យ។' : 'The action could not be completed.')); }
    finally { setBusy(false); }
  };
  const statusAction = (kind, id, status, adminNote) => run(() => api.patch(`/business/admin/${kind}/${id}`, { status, adminNote }), `Updated to ${status}.`);
  const showEditor = () => window.requestAnimationFrame(() => document.querySelector('.business-editor-layout')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  const editPlan = (row) => { setEditing({ kind: 'plan', id: row.id }); setPlan({ ...row, price: String(row.price), courseDiscount: String(row.courseDiscount) }); showEditor(); };
  const editCoupon = (row) => { setEditing({ kind: 'coupon', id: row.id }); setCoupon({ ...row, discountValue: String(row.discountValue), startsAt: row.startsAt ? new Date(row.startsAt).toISOString().slice(0, 16) : '', endsAt: row.endsAt ? new Date(row.endsAt).toISOString().slice(0, 16) : '' }); showEditor(); };
  const editExpense = (row) => { setEditing({ kind: 'expense', id: row.id }); setExpense({ ...row, amount: String(row.amount), incurredAt: row.incurredAt ? new Date(row.incurredAt).toISOString().slice(0, 10) : '' }); showEditor(); };
  const fieldSetter = (setter, key) => (event) => setter((current) => ({ ...current, [key]: event.target.type === 'checkbox' ? event.target.checked : event.target.value }));
  const actionButton = (label, onClick, tone = 'navy') => <button type="button" disabled={busy} onClick={onClick} className={`mr-1.5 mb-1 inline-flex rounded-lg px-2.5 py-1.5 text-xs font-bold disabled:opacity-50 ${tone === 'green' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200' : tone === 'red' ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-200' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'}`}>{businessText(label, language)}</button>;

  if (loading) return <Loading label={km ? 'កំពុងផ្ទុក...' : 'Loading business workspace...'} />;
  const summary = data?.summary || {};
  return <div className="business-workspace space-y-6">
    <Header eyebrow={km ? 'ប្រព័ន្ធអាជីវកម្ម' : 'Business operations'} title={km ? 'ការគ្រប់គ្រងអាជីវកម្ម' : 'Business management'} description={km ? 'គ្រប់គ្រងគម្រោងបង់ប្រាក់ ប័ណ្ណបញ្ចុះតម្លៃ ការចំណាយ និងការបែងចែកប្រាក់។' : 'Manage subscriptions, promotions, invoices, waitlists, expenses and payouts.'} />
    {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200">{error}</div>}
    {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">{notice}</div>}
    <nav aria-label={km ? 'ផ្នែកអាជីវកម្ម' : 'Business sections'} className="business-tabs flex gap-2 overflow-x-auto pb-1">{tabs.map(([key, label]) => <button key={key} type="button" aria-current={tab === key ? 'page' : undefined} onClick={() => setTab(key)} className={`shrink-0 rounded-xl px-4 py-2.5 text-xs font-extrabold transition ${tab === key ? 'bg-[#10243f] text-white dark:bg-[#229ed9]' : 'border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-[#111c30] dark:text-slate-200'}`}>{km ? khmerTabLabels[key] : label}</button>)}</nav>

    {tab === 'overview' && <><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[[km ? 'ចំណូល USD' : 'Paid revenue USD', money(summary.paidUsd, 'USD')], [km ? 'ចំណូល KHR' : 'Paid revenue KHR', money(summary.paidKhr, 'KHR')], [km ? 'វិក្កយបត្ររង់ចាំ' : 'Unpaid invoices', summary.pendingOrders || 0], [km ? 'សំណើសងប្រាក់រង់ចាំ' : 'Refunds to review', summary.pendingRefunds || 0]].map(([label, value]) => <div key={label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-[#111c30]"><p className="text-xs font-bold text-slate-400">{label}</p><p className="mt-2 text-xl font-black text-ink dark:text-white">{value}</p></div>)}</div><Panel title={km ? 'វិក្កយបត្រថ្មីៗ' : 'Recent invoices'}><Table rows={(data?.orders || []).slice(0, 8)} columns={[{ label: 'Invoice', key: 'invoiceNumber' }, { label: 'Customer', render: (r) => r.user?.fullName }, { label: 'Amount', render: (r) => money(r.amount, r.currency) }, { label: 'Status', key: 'status' }, { label: 'Date', render: (r) => date(r.createdAt) }]} /></Panel></>}

    {tab === 'plans' && <div className="business-editor-layout grid gap-5"><Panel title={editing.kind === 'plan' ? 'Edit subscription plan' : 'Create subscription plan'}><form className="business-editor-form" onSubmit={(event) => { event.preventDefault(); run(() => editing.kind === 'plan' ? api.patch(`/business/admin/plans/${editing.id}`, plan) : api.post('/business/admin/plans', plan), 'Subscription plan saved.'); }}><Input label="Name" value={plan.name} onChange={fieldSetter(setPlan, 'name')} required /><Input label="Slug (optional)" value={plan.slug} onChange={fieldSetter(setPlan, 'slug')} /><label className="block text-xs font-bold text-slate-600">{businessText('Description', language)}<textarea value={plan.description || ''} onChange={fieldSetter(setPlan, 'description')} className="input mt-1.5 min-h-20" /></label><div className="business-field-grid grid grid-cols-2 gap-3"><Input label="Price" type="number" min="0.01" step="0.01" value={plan.price} onChange={fieldSetter(setPlan, 'price')} required /><label className="block text-xs font-bold text-slate-600">{businessText('Currency', language)}<select value={plan.currency} onChange={fieldSetter(setPlan, 'currency')} className="input mt-1.5"><option>USD</option><option>KHR</option></select></label><label className="block text-xs font-bold text-slate-600">{businessText('Interval', language)}<select value={plan.interval} onChange={fieldSetter(setPlan, 'interval')} className="input mt-1.5"><option>MONTHLY</option><option>YEARLY</option></select></label><Input label="Duration (days)" type="number" min="1" value={plan.durationDays} onChange={fieldSetter(setPlan, 'durationDays')} required /><Input label="Course discount %" type="number" min="0" max="99" value={plan.courseDiscount} onChange={fieldSetter(setPlan, 'courseDiscount')} /><Input label="Tier" value={plan.tier} onChange={fieldSetter(setPlan, 'tier')} /></div><button disabled={busy} className="w-full rounded-xl bg-[#10243f] px-4 py-3 text-sm font-extrabold text-white disabled:opacity-50">{businessText(busy ? 'Saving…' : editing.kind === 'plan' ? 'Save plan' : 'Create plan', language)}</button>{editing.kind && <button type="button" onClick={() => { setEditing({ kind: '', id: '' }); setPlan(planBlank); }} className="w-full rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold">{businessText('Cancel edit', language)}</button>}</form></Panel><Panel title="Subscription plans"><Table rows={data?.plans} columns={[{ label: 'Plan', render: (r) => <><b>{r.name}</b><span className="block text-xs text-slate-400">{r.tier} · {r.interval} · {r.durationDays} days</span></> }, { label: 'Price', render: (r) => money(r.price, r.currency) }, { label: 'Course discount', render: (r) => `${r.courseDiscount}%` }, { label: 'Active', render: (r) => r.active ? 'Yes' : 'No' }, { label: 'Actions', render: (r) => <>{actionButton('Edit', () => editPlan(r))}{r.active && actionButton('Deactivate', () => run(() => api.delete(`/business/admin/plans/${r.id}`), 'Plan deactivated.'), 'red')}</> }]} /></Panel></div>}

    {tab === 'plans' && <Panel title={km ? 'សមាជិកភាពដែលបានទិញ' : 'Member subscriptions'}><Table rows={data?.subscriptions} columns={[{ label: 'Learner', render: (r) => <>{r.user?.fullName}<span className="block text-xs text-slate-400">{r.user?.email}</span></> }, { label: 'Plan', render: (r) => <>{r.plan?.name}<span className="block text-xs text-slate-400">{r.plan?.tier} · {r.plan?.interval}</span></> }, { label: 'Starts', render: (r) => date(r.startsAt) }, { label: 'Expires', render: (r) => date(r.endsAt) }, { label: 'Status', key: 'status' }]} /></Panel>}

    {tab === 'coupons' && <div className="business-editor-layout grid gap-5"><Panel title={editing.kind === 'coupon' ? 'Edit coupon' : 'Create coupon'}><form className="business-editor-form" onSubmit={(event) => { event.preventDefault(); run(() => editing.kind === 'coupon' ? api.patch(`/business/admin/coupons/${editing.id}`, coupon) : api.post('/business/admin/coupons', coupon), 'Coupon saved.'); }}><Input label="Code" value={coupon.code} onChange={fieldSetter(setCoupon, 'code')} required /><Input label="Description" value={coupon.description} onChange={fieldSetter(setCoupon, 'description')} /><div className="business-field-grid grid grid-cols-2 gap-3"><label className="block text-xs font-bold text-slate-600">{businessText('Discount type', language)}<select value={coupon.discountType} onChange={fieldSetter(setCoupon, 'discountType')} className="input mt-1.5"><option>PERCENT</option><option>FIXED</option></select></label><Input label="Value" type="number" min="0.01" step="0.01" value={coupon.discountValue} onChange={fieldSetter(setCoupon, 'discountValue')} required /><label className="block text-xs font-bold text-slate-600">{businessText('Currency', language)}<select value={coupon.currency} onChange={fieldSetter(setCoupon, 'currency')} className="input mt-1.5"><option>USD</option><option>KHR</option></select></label><Input label="Max redemptions" type="number" min="1" value={coupon.maxRedemptions} onChange={fieldSetter(setCoupon, 'maxRedemptions')} /><Input label="Starts" type="datetime-local" value={coupon.startsAt} onChange={fieldSetter(setCoupon, 'startsAt')} /><Input label="Ends" type="datetime-local" value={coupon.endsAt} onChange={fieldSetter(setCoupon, 'endsAt')} /></div><button disabled={busy} className="w-full rounded-xl bg-[#10243f] px-4 py-3 text-sm font-extrabold text-white">{businessText(editing.kind === 'coupon' ? 'Save coupon' : 'Create coupon', language)}</button>{editing.kind && <button type="button" onClick={() => { setEditing({ kind: '', id: '' }); setCoupon(couponBlank); }} className="w-full rounded-xl border px-4 py-2 text-sm font-bold">{businessText('Cancel edit', language)}</button>}</form></Panel><Panel title="Coupons"><Table rows={data?.coupons} columns={[{ label: 'Code', render: (r) => <><b>{r.code}</b><span className="block text-xs text-slate-400">{r.description}</span></> }, { label: 'Discount', render: (r) => `${r.discountValue}${r.discountType === 'PERCENT' ? '%' : ` ${r.currency}`}` }, { label: 'Used', render: (r) => `${r._count?.redemptions || 0}${r.maxRedemptions ? ` / ${r.maxRedemptions}` : ''}` }, { label: 'State', render: (r) => r.active ? 'Active' : 'Inactive' }, { label: 'Actions', render: (r) => <>{actionButton('Edit', () => editCoupon(r))}{r.active && actionButton('Deactivate', () => run(() => api.delete(`/business/admin/coupons/${r.id}`), 'Coupon deactivated.'), 'red')}</> }]} /></Panel></div>}

    {tab === 'orders' && <Panel title="Invoices and orders"><Table rows={data?.orders} columns={[{ label: 'Invoice', render: (r) => <><b>{r.invoiceNumber}</b><span className="block text-xs text-slate-400">{(r.items || []).map((i) => i.title).join(', ')}</span></> }, { label: 'Customer', render: (r) => <>{r.user?.fullName}<span className="block text-xs text-slate-400">{r.user?.email}</span></> }, { label: 'Total', render: (r) => money(r.amount, r.currency) }, { label: 'Discount', render: (r) => money(r.discountAmount, r.currency) }, { label: 'Status', key: 'status' }, { label: 'Paid', render: (r) => date(r.paidAt) }]} /></Panel>}

    {tab === 'waitlist' && <Panel title="Course waitlists"><Table rows={data?.waitlist} columns={[{ label: 'Course', render: (r) => <><b>{r.course?.courseName}</b><span className="block text-xs text-slate-400">{r.course?.courseCode}</span></> }, { label: 'Learner', render: (r) => <>{r.user?.fullName}<span className="block text-xs text-slate-400">{r.user?.email}</span></> }, { label: 'Joined', render: (r) => date(r.createdAt) }, { label: 'Status', key: 'status' }, { label: 'Actions', render: (r) => <>{r.status === 'WAITING' && actionButton('Notify next', () => statusAction('waitlist', r.id, 'NOTIFIED'), 'green')}{r.status !== 'CANCELLED' && actionButton('Cancel', () => statusAction('waitlist', r.id, 'CANCELLED'), 'red')}</> }]} /></Panel>}

    {tab === 'expenses' && <div className="business-editor-layout grid gap-5"><Panel title={editing.kind === 'expense' ? 'Edit expense' : 'Record expense'}><form className="business-editor-form" onSubmit={(event) => { event.preventDefault(); run(() => editing.kind === 'expense' ? api.patch(`/business/admin/expenses/${editing.id}`, expense) : api.post('/business/admin/expenses', expense), 'Expense saved.'); }}><Input label="Title" value={expense.title} onChange={fieldSetter(setExpense, 'title')} required /><div className="business-field-grid grid grid-cols-2 gap-3"><Input label="Category" value={expense.category} onChange={fieldSetter(setExpense, 'category')} required /><Input label="Vendor" value={expense.vendor} onChange={fieldSetter(setExpense, 'vendor')} /><Input label="Amount" type="number" min="0.01" step="0.01" value={expense.amount} onChange={fieldSetter(setExpense, 'amount')} required /><label className="block text-xs font-bold text-slate-600">{businessText('Currency', language)}<select value={expense.currency} onChange={fieldSetter(setExpense, 'currency')} className="input mt-1.5"><option>USD</option><option>KHR</option></select></label><Input label="Date" type="date" value={expense.incurredAt} onChange={fieldSetter(setExpense, 'incurredAt')} /></div><Input label="Note" value={expense.note} onChange={fieldSetter(setExpense, 'note')} /><button disabled={busy} className="w-full rounded-xl bg-[#10243f] px-4 py-3 text-sm font-extrabold text-white">{businessText(editing.kind === 'expense' ? 'Save expense' : 'Add expense', language)}</button>{editing.kind && <button type="button" onClick={() => { setEditing({ kind: '', id: '' }); setExpense(expenseBlank); }} className="w-full rounded-xl border px-4 py-2 text-sm font-bold">{businessText('Cancel edit', language)}</button>}</form></Panel><Panel title="Expense ledger"><Table rows={data?.expenses} columns={[{ label: 'Expense', render: (r) => <><b>{r.title}</b><span className="block text-xs text-slate-400">{r.vendor || r.category}</span></> }, { label: 'Amount', render: (r) => money(r.amount, r.currency) }, { label: 'Date', render: (r) => date(r.incurredAt) }, { label: 'Actions', render: (r) => <>{actionButton('Edit', () => editExpense(r))}{actionButton('Delete', () => run(() => api.delete(`/business/admin/expenses/${r.id}`), 'Expense deleted.'), 'red')}</> }]} /></Panel></div>}

    {tab === 'commissions' && <Panel title="Teacher commissions · default 10%"><Table rows={data?.commissions} columns={[{ label: 'Teacher', render: (r) => r.teacher?.user?.fullName }, { label: 'Invoice', render: (r) => r.orderItem?.order?.invoiceNumber || r.coursePayment?.invoiceNumber }, { label: 'Rate', render: (r) => `${r.rate}%` }, { label: 'Commission', render: (r) => money(r.amount, r.currency) }, { label: 'Status', key: 'status' }, { label: 'Actions', render: (r) => <>{r.status === 'PENDING' && actionButton('Approve', () => statusAction('commissions', r.id, 'APPROVED'), 'green')}{r.status === 'APPROVED' && actionButton('Mark paid', () => statusAction('commissions', r.id, 'PAID'), 'green')}</> }]} /></Panel>}

    {tab === 'referrals' && <Panel title="Referral rewards · 5% pending admin approval"><Table rows={data?.referrals} columns={[{ label: 'Referrer', render: (r) => <>{r.referrer?.fullName}<span className="block text-xs text-slate-400">{r.referrer?.email}</span></> }, { label: 'New learner', render: (r) => r.referredUser?.fullName }, { label: 'Invoice', render: (r) => r.order?.invoiceNumber }, { label: 'Reward', render: (r) => money(r.amount, r.currency) }, { label: 'Status', key: 'status' }, { label: 'Actions', render: (r) => <>{r.status === 'PENDING' && <>{actionButton('Approve', () => statusAction('referrals', r.id, 'APPROVED'), 'green')}{actionButton('Reject', () => statusAction('referrals', r.id, 'REJECTED'), 'red')}</>}{r.status === 'APPROVED' && actionButton('Mark paid', () => statusAction('referrals', r.id, 'PAID'), 'green')}</> }]} /></Panel>}

    {tab === 'refunds' && <Panel title="Refund requests · review and record manual payout"><p className="mb-4 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-800 dark:bg-amber-950/30 dark:text-amber-200">Approve or reject the request here. Bakong refunds are not automatic; mark completed only after the bank refund has been made.</p><Table rows={data?.refunds} columns={[{ label: 'Invoice', render: (r) => r.order?.invoiceNumber }, { label: 'Learner', render: (r) => <>{r.user?.fullName}<span className="block text-xs text-slate-400">{r.user?.email}</span></> }, { label: 'Amount', render: (r) => money(r.amount, r.currency) }, { label: 'Reason', render: (r) => <span className="max-w-64 whitespace-normal">{r.reason}</span> }, { label: 'Status', key: 'status' }, { label: 'Actions', render: (r) => <>{r.status === 'PENDING' && <>{actionButton('Approve', () => statusAction('refunds', r.id, 'APPROVED'), 'green')}{actionButton('Reject', () => statusAction('refunds', r.id, 'REJECTED'), 'red')}</>}{r.status === 'APPROVED' && actionButton('Record refunded', () => statusAction('refunds', r.id, 'COMPLETED'), 'green')}</> }]} /></Panel>}
  </div>;
}
