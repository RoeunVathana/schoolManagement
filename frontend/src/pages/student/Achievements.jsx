import { useEffect, useState } from 'react';
import api, { unwrap } from '../../api/axios';
import { useLanguage } from '../../context/LanguageContext';

const badgeLabels = {
  'first-assignment': ['First graded assignment', 'កិច្ចការដំបូងដែលបានពិន្ទុ'],
  'five-assignments': ['Five graded assignments', 'កិច្ចការចំនួនប្រាំដែលបានពិន្ទុ'],
  'course-finisher': ['Course finisher', 'បានបញ្ចប់វគ្គសិក្សា'],
  certified: ['Certified learner', 'ទទួលបានវិញ្ញាបនបត្រ'],
};

export default function Achievements() {
  const { language } = useLanguage();
  const km = language === 'km';
  const [profile, setProfile] = useState(null);
  const [courseId, setCourseId] = useState('');
  const [leaders, setLeaders] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api.get('/gamification/me').then((response) => {
      if (!active) return;
      const data = unwrap(response);
      setProfile(data);
      setCourseId(data.courses?.[0]?.id || '');
    }).catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Could not load achievements.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!courseId) return;
    let active = true;
    api.get('/gamification/leaderboard', { params: { courseId } }).then((response) => {
      if (active) setLeaders(unwrap(response) || []);
    }).catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Could not load leaderboard.'); });
    return () => { active = false; };
  }, [courseId]);

  return <main className="mx-auto max-w-5xl space-y-6 p-4 sm:p-7">
    <header className="rounded-3xl bg-gradient-to-br from-[#10243f] to-[#176a72] p-7 text-white shadow-lg sm:p-9">
      <p className="text-xs font-black uppercase tracking-[.2em] text-emerald-200">CampusFlow · {km ? 'សមិទ្ធផល' : 'Achievements'}</p>
      <h1 className="mt-3 text-3xl font-black">{km ? 'វឌ្ឍនភាពរបស់អ្នក' : 'Your learning progress'}</h1>
      <p className="mt-2 text-sm text-slate-200">{km ? 'ទទួលបានពិន្ទុពីកិច្ចការដែលបានវាយតម្លៃ វគ្គដែលបានបញ្ចប់ និងវិញ្ញាបនបត្រ។' : 'Earn points from graded assignments, completed courses, and certificates.'}</p>
    </header>
    {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-bold text-rose-700">{error}</div>}
    {loading && <p className="p-5 text-sm text-slate-500">{km ? 'កំពុងផ្ទុក...' : 'Loading achievements…'}</p>}
    {profile && <>
      <section className="grid gap-3 sm:grid-cols-4">
        {[[profile.points, km ? 'ពិន្ទុ' : 'Points'], [profile.gradedAssignments, km ? 'កិច្ចការបានពិន្ទុ' : 'Graded assignments'], [profile.completedCourses, km ? 'វគ្គបានបញ្ចប់' : 'Courses completed'], [profile.certificates, km ? 'វិញ្ញាបនបត្រ' : 'Certificates']].map(([value, label]) =>
          <div key={label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-[#111c30]"><p className="text-3xl font-black text-[#10243f] dark:text-white">{value}</p><p className="mt-2 text-sm font-semibold text-slate-500">{label}</p></div>)}
      </section>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-[#111c30]">
        <h2 className="text-xl font-black">{km ? 'ផ្លាកសញ្ញា' : 'Badges'}</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">{profile.badges.map((badge) => <div key={badge.id} className={`rounded-xl border p-4 ${badge.earned ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-100' : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800'}`}><span aria-hidden="true">{badge.earned ? '★' : '☆'}</span> <span className="font-bold">{badgeLabels[badge.id]?.[km ? 1 : 0] || badge.id}</span></div>)}</div>
      </section>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-[#111c30]">
        <h2 className="text-xl font-black">{km ? 'តារាងពិន្ទុតាមវគ្គ' : 'Course leaderboard'}</h2>
        <p className="mt-1 text-sm text-slate-500">{km ? 'ឈ្មោះសិស្សផ្សេងទៀតត្រូវបានលាក់ដើម្បីរក្សាភាពឯកជន។' : 'Other learners’ names are hidden for privacy.'}</p>
        {profile.courses.length ? <><label htmlFor="leaderboard-course" className="mt-4 block text-sm font-bold">{km ? 'ជ្រើសរើសវគ្គ' : 'Select a course'}</label><select id="leaderboard-course" value={courseId} onChange={(event) => { setCourseId(event.target.value); setLeaders([]); }} className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white">{profile.courses.map((course) => <option key={course.id} value={course.id}>{course.name}</option>)}</select>
          <ol className="mt-4 divide-y divide-slate-100 dark:divide-slate-700">{leaders.map((entry) => <li key={entry.position} className={`flex justify-between gap-4 py-3 text-sm ${entry.self ? 'font-black text-emerald-700 dark:text-emerald-300' : ''}`}><span>#{entry.position} · {entry.self ? (km ? 'អ្នក' : 'You') : (km ? 'សិស្ស' : 'Learner')}</span><span>{entry.points} {km ? 'ពិន្ទុ' : 'points'}</span></li>)}</ol></> : <p className="mt-4 text-sm text-slate-500">{km ? 'ចុះឈ្មោះវគ្គសិក្សាដើម្បីមើលតារាងពិន្ទុ។' : 'Enroll in a course to see its leaderboard.'}</p>}
      </section>
    </>}
  </main>;
}
