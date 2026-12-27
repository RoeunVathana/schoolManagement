import { useState } from 'react';
import api, { unwrap } from '../api/axios';
import { useLanguage } from '../context/LanguageContext';

export default function Privacy() {
  const { language } = useLanguage();
  const km = language === 'km';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const download = async () => {
    setBusy(true);
    setError('');
    try {
      const data = unwrap(await api.get('/privacy/export', { timeout: 60000 }));
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `campusflow-my-data-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (requestError) {
      setError(requestError.response?.data?.message || (km ? 'មិនអាចទាញយកទិន្នន័យបានទេ។' : 'Could not export your data.'));
    } finally { setBusy(false); }
  };

  return <main className="mx-auto max-w-3xl space-y-6 p-4 sm:p-8">
    <header className="rounded-3xl bg-[#10243f] p-7 text-white sm:p-9"><p className="text-xs font-black uppercase tracking-[.2em] text-emerald-200">CampusFlow · {km ? 'ឯកជនភាព' : 'Privacy'}</p><h1 className="mt-3 text-3xl font-black">{km ? 'ទិន្នន័យរបស់អ្នក' : 'Your data'}</h1><p className="mt-3 text-sm text-slate-200">{km ? 'ទាញយកច្បាប់ចម្លងនៃគណនី ការសិក្សា ការទូទាត់ ការជូនដំណឹង និងមាតិកាដែលអ្នកបានបង្កើត។' : 'Download a copy of your account, learning, payment, notification, and authored content records.'}</p></header>
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-[#111c30]"><h2 className="text-xl font-black">{km ? 'ទាញយកទិន្នន័យ' : 'Export your data'}</h2><p className="mt-2 text-sm leading-6 text-slate-500">{km ? 'ឯកសារ JSON នេះអាចមានព័ត៌មានផ្ទាល់ខ្លួន។ រក្សាទុកវាដោយសុវត្ថិភាព។ ឯកសារមេឌៀត្រូវបានបង្ហាញជាតំណ។' : 'The JSON file may contain personal information. Store it securely. Media files are represented by links.'}</p><button type="button" disabled={busy} onClick={download} className="mt-5 rounded-xl bg-[#10243f] px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? (km ? 'កំពុងរៀបចំ...' : 'Preparing…') : (km ? 'ទាញយកទិន្នន័យរបស់ខ្ញុំ' : 'Download my data')}</button></section>
    {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-bold text-rose-700">{error}</div>}
  </main>;
}
