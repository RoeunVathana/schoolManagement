import { useEffect, useState } from 'react';
import api, { unwrap } from '../../api/axios';
import Header from '../../components/Header';
import { useLanguage } from '../../context/LanguageContext';

const money = (value, currency) => `${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${currency}`;

export default function TeacherEarnings() {
  const { language } = useLanguage();
  const km = language === 'km';
  const [data, setData] = useState({ commissions: [], totals: {} });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api.get('/business/teacher/earnings')
      .then((response) => { if (active) setData(unwrap(response)); })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || (km ? 'មិនអាចផ្ទុកប្រាក់ចំណូលបានទេ។' : 'Could not load earnings.')); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [km]);

  return <div className="space-y-6">
    <Header eyebrow={km ? 'គណនីគ្រូ' : 'Teacher account'} title={km ? 'ប្រាក់ចំណូលរបស់ខ្ញុំ' : 'My earnings'} description={km ? 'តាមដានកម្រៃជើងសារដែលរង់ចាំ អនុម័ត និងបានបង់។' : 'Track pending, approved, and paid teaching commissions.'} />
    {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</p>}
    {loading ? <p className="text-sm text-slate-500">{km ? 'កំពុងផ្ទុក...' : 'Loading earnings...'}</p> : <>
      <div className="grid gap-4 md:grid-cols-3">
        {['pending', 'approved', 'paid'].map((status) => <section key={status} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-[#111c30]"><h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">{status}</h2>{Object.entries(data?.totals || {}).length ? Object.entries(data.totals).map(([currency, values]) => <p key={currency} className="mt-2 text-xl font-black text-ink dark:text-white">{money(values[status], currency)}</p>) : <p className="mt-2 text-xl font-black text-ink dark:text-white">0 USD</p>}</section>)}
      </div>
      <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-[#111c30]"><h2 className="border-b border-slate-200 p-5 text-lg font-extrabold text-ink dark:border-slate-700 dark:text-white">{km ? 'ប្រវត្តិកម្រៃជើងសារ' : 'Commission history'}</h2><table className="w-full min-w-[640px] text-left text-sm"><thead><tr className="text-slate-500"><th className="px-5 py-3">{km ? 'វគ្គសិក្សា' : 'Course'}</th><th className="px-5 py-3">{km ? 'វិក្កយបត្រ' : 'Invoice'}</th><th className="px-5 py-3">{km ? 'ទឹកប្រាក់' : 'Amount'}</th><th className="px-5 py-3">{km ? 'ស្ថានភាព' : 'Status'}</th></tr></thead><tbody>{data?.commissions?.map((row) => <tr key={row.id} className="border-t border-slate-100 dark:border-slate-800"><td className="px-5 py-3">{row.orderItem?.title || row.coursePayment?.course?.courseName || '—'}</td><td className="px-5 py-3">{row.orderItem?.order?.invoiceNumber || row.coursePayment?.invoiceNumber || '—'}</td><td className="px-5 py-3 font-bold">{money(row.amount, row.currency)}</td><td className="px-5 py-3">{row.status}</td></tr>)}</tbody></table>{!data?.commissions?.length && <p className="p-5 text-sm text-slate-500">{km ? 'មិនទាន់មានកម្រៃជើងសារ។' : 'No commissions yet.'}</p>}</section>
    </>}
  </div>;
}
