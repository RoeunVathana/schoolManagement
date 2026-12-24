import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { unwrap } from '../../api/axios';
import { useLanguage } from '../../context/LanguageContext';

export default function StudentLearningPaths() {
  const { language } = useLanguage();
  const km = language === 'km';
  const [paths, setPaths] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    api.get('/learning-paths').then((response) => { if (active) setPaths(unwrap(response) || []); })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || (km ? 'មិនអាចផ្ទុកផ្លូវសិក្សាបានទេ។' : 'Could not load learning paths.')); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [km]);

  const recommended = useMemo(() => paths.flatMap((path) => {
    const completed = (path.courses || []).filter((item) => item.completed).length;
    return (path.courses || []).map((item, index) => ({ path, item, index, completed }));
  }).filter(({ item }) => !item.completed && !item.missingPrerequisites?.length && item.course?.status === 'ACTIVE')
    .sort((a, b) => Number(b.item.enrolled) - Number(a.item.enrolled) || b.completed - a.completed || a.index - b.index)[0], [paths]);

  return <main className="mx-auto max-w-6xl space-y-7 p-4 sm:p-6 lg:p-8">
    <header className="rounded-3xl bg-gradient-to-br from-[#10243f] to-[#1c5065] p-7 text-white shadow-lg sm:p-9"><p className="text-xs font-black uppercase tracking-[.2em] text-[#8de4ca]">CampusFlow · Guided learning</p><h1 className="mt-3 text-3xl font-black sm:text-4xl">{km ? 'ផ្លូវសិក្សារបស់អ្នក' : 'Your learning paths'}</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-slate-200">{km ? 'រៀនតាមលំដាប់ពីមូលដ្ឋានទៅកម្រិតខ្ពស់ ហើយតាមដានវឌ្ឍនភាពរបស់អ្នក។' : 'Follow a clear course sequence from foundations to advanced skills and keep track of your progress.'}</p></header>
    {recommended && <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 dark:border-emerald-900 dark:bg-emerald-950/30"><div><p className="text-xs font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300">{km ? 'ណែនាំសម្រាប់អ្នកបន្ទាប់' : 'Recommended next for you'}</p><h2 className="mt-1 text-xl font-black text-[#10243f] dark:text-white">{recommended.item.course.courseName}</h2><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{recommended.path.name} · {recommended.item.enrolled ? (km ? 'បន្តរៀន' : 'Continue learning') : (km ? 'ត្រៀមចុះឈ្មោះ' : 'Ready to enroll')}</p></div><Link to={`/courses/${recommended.item.courseId}`} className="rounded-xl bg-[#10243f] px-5 py-3 text-sm font-bold text-white">{km ? 'បើកវគ្គសិក្សា' : 'Open course'}</Link></section>}
    {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-700">{error}</div>}
    {loading && <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500 dark:border-slate-700 dark:bg-[#111c30]">{km ? 'កំពុងផ្ទុក...' : 'Loading your paths…'}</div>}
    {!loading && !paths.length && <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-9 text-center dark:border-slate-700 dark:bg-[#111c30]"><h2 className="text-xl font-extrabold">{km ? 'មិនទាន់មានផ្លូវសិក្សាទេ' : 'No learning paths published yet'}</h2><p className="mt-2 text-sm text-slate-500">{km ? 'សូមពិនិត្យម្តងទៀតពេលអ្នកគ្រប់គ្រងផ្សព្វផ្សាយផ្លូវសិក្សា។' : 'Check back after your school publishes a learning path.'}</p><Link to="/courses" className="mt-5 inline-flex rounded-xl bg-[#10243f] px-5 py-3 text-sm font-bold text-white">{km ? 'មើលវគ្គសិក្សា' : 'Browse courses'}</Link></div>}
    <div className="space-y-5">{paths.map((path) => {
      const items = path.courses || [];
      const completed = items.filter((item) => item.completed).length;
      const percent = items.length ? Math.round(completed / items.length * 100) : 0;
      return <section key={path.id} className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-[#111c30]"><div className="p-5 sm:p-7"><div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-black uppercase tracking-[.15em] text-[#f06f5b]">{items.length} {km ? 'មុខវិជ្ជា' : 'courses'}</p><h2 className="mt-1 text-2xl font-black text-[#10243f] dark:text-white">{path.name}</h2>{path.description && <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">{path.description}</p>}</div><div className="min-w-40 text-right"><p className="text-sm font-extrabold">{completed}/{items.length} {km ? 'បានបញ្ចប់' : 'completed'}</p><p className="mt-1 text-xs text-slate-500">{percent}%</p></div></div><div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-full rounded-full bg-emerald-400 transition-all" style={{ width: `${percent}%` }} /></div></div>
        <ol className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">{items.map((item, index) => {
          const locked = item.missingPrerequisites?.length > 0;
          return <li key={item.id} className="flex flex-wrap items-center gap-3 p-4 sm:px-7"><span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-black ${item.completed ? 'bg-emerald-100 text-emerald-800' : locked ? 'bg-slate-100 text-slate-400 dark:bg-slate-800' : 'bg-sky-50 text-sky-800'}`}>{item.completed ? '✓' : index + 1}</span><div className="min-w-0 flex-1"><h3 className="font-extrabold text-[#10243f] dark:text-white">{item.course?.courseName || 'Course'}</h3><p className="mt-1 text-xs text-slate-500">{item.course?.courseCode}{item.course?.level ? ` · ${item.course.level}` : ''}</p>{locked && <p className="mt-1 text-xs font-semibold text-amber-700 dark:text-amber-300">{km ? 'ត្រូវបញ្ចប់ជាមុន៖ ' : 'Complete first: '}{item.missingPrerequisites.join(', ')}</p>}</div>{item.completed ? <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800">{km ? 'បានបញ្ចប់' : 'Completed'}</span> : item.enrolled ? <Link to={`/courses/${item.courseId}`} className="rounded-xl bg-[#10243f] px-4 py-2.5 text-xs font-bold text-white">{km ? 'បន្តរៀន' : 'Continue learning'}</Link> : locked ? <span className="rounded-xl bg-slate-100 px-4 py-2.5 text-xs font-bold text-slate-500 dark:bg-slate-800">{km ? 'ចាក់សោ' : 'Locked'}</span> : <Link to={`/courses/${item.courseId}`} className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-[#10243f] dark:border-slate-700 dark:text-white">{km ? 'មើលវគ្គ' : 'View course'}</Link>}</li>;
        })}</ol>
      </section>;
    })}</div>
  </main>;
}
