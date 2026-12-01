import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { unwrap } from '../../api/axios';
import Header from '../../components/Header';
import Loading from '../../components/Loading';
import { useLanguage } from '../../context/LanguageContext';

const todayKey = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Phnom_Penh' }).format(new Date());
const formatDate = (value, language) => value ? new Date(value).toLocaleDateString(language === 'km' ? 'km-KH' : 'en-US', { dateStyle: 'medium', timeZone: 'Asia/Phnom_Penh' }) : '-';
const formatTime = (value, language) => value ? new Date(value).toLocaleTimeString(language === 'km' ? 'km-KH' : 'en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Phnom_Penh' }) : '-';

export default function TeacherAttendanceRecords() {
  const { language, t } = useLanguage();
  const [teachers, setTeachers] = useState([]);
  const [records, setRecords] = useState([]);
  const [filters, setFilters] = useState({ teacherId: '', from: '', to: '' });
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/attendance/teachers', { params: { date: todayKey() } })
      .then((response) => setTeachers(unwrap(response) || []))
      .catch(() => setTeachers([]));
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api.get('/attendance/teachers/history', { params: { ...filters, page, limit: 20 } })
      .then((response) => {
        if (!active) return;
        const data = unwrap(response);
        setRecords(Array.isArray(data?.data) ? data.data : []);
        setPagination(data?.pagination || { page, total: 0, totalPages: 1 });
      })
      .catch((requestError) => {
        if (!active) return;
        setRecords([]);
        setPagination({ page: 1, total: 0, totalPages: 1 });
        setError(requestError.response?.data?.message || t('teacherAttendanceLoadError'));
      })
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [filters, page, t]);

  const changeFilter = (key, value) => {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  };

  const statusLabel = (status) => ({
    PRESENT: t('present'),
    ABSENT: t('absent'),
    LATE: t('late'),
    EXCUSED: t('excused'),
  }[status] || status || '-');

  return <>
    <Header
      eyebrow="adminTools"
      title="teacherAttendanceRecords"
      description="teacherAttendanceRecordsDescription"
      action={<Link to="/admin/teacher-attendance" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-navy px-4 py-3 text-sm font-bold text-white shadow-lg transition hover:-translate-y-0.5 hover:bg-[#1b3b5d]">{t('teacherAttendanceManagement')}</Link>}
    />
    <section className="overflow-hidden rounded-[2rem] border border-slate-200/80 bg-gradient-to-br from-white via-[#f7fbff] to-[#effaf6] shadow-[0_20px_55px_rgba(16,36,63,.08)] dark:border-slate-700/80 dark:from-[#121f35] dark:via-[#101c31] dark:to-emerald-950/20">
      <div className="border-b border-slate-200/70 p-4 dark:border-slate-700/70 sm:p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div><p className="text-[10px] font-black uppercase tracking-[.2em] text-coral">{t('attendance')}</p><h2 className="mt-1 text-xl font-black text-ink dark:text-white">{t('teacherAttendanceHistory')}</h2><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('teacherAttendanceHistoryDescription')}</p></div>
          <span className="rounded-full bg-[#e8f5fb] px-3 py-1.5 text-xs font-black text-[#176d8b] dark:bg-sky-950/40 dark:text-sky-200">{pagination.total || 0} {t('records')}</span>
        </div>
        <div className="mt-5 grid gap-3 md:grid-cols-3">
          <label className="text-xs font-black uppercase tracking-[.12em] text-slate-400"><span>{t('teacher')}</span><select value={filters.teacherId} onChange={(event) => changeFilter('teacherId', event.target.value)} className="input mt-2"><option value="">{t('allTeachers')}</option>{teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.user?.fullName || teacher.teacherCode}</option>)}</select></label>
          <label className="text-xs font-black uppercase tracking-[.12em] text-slate-400"><span>{t('fromDate')}</span><input type="date" value={filters.from} onChange={(event) => changeFilter('from', event.target.value)} className="input mt-2" /></label>
          <label className="text-xs font-black uppercase tracking-[.12em] text-slate-400"><span>{t('toDate')}</span><input type="date" value={filters.to} onChange={(event) => changeFilter('to', event.target.value)} className="input mt-2" /></label>
        </div>
        {(filters.teacherId || filters.from || filters.to) && <button type="button" onClick={() => { setFilters({ teacherId: '', from: '', to: '' }); setPage(1); }} className="mt-3 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 transition hover:border-[#229ed9] hover:text-[#176d8b] dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-300">{t('clearFilters')}</button>}
      </div>
      {error && <p className="m-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300 sm:m-6">{error}</p>}
      {loading ? <div className="p-8"><Loading /></div> : records.length ? <div className="overflow-x-auto p-3 sm:p-6"><table className="w-full min-w-[58rem] border-separate border-spacing-y-2 text-left"><thead><tr className="text-[10px] font-black uppercase tracking-[.14em] text-slate-400"><th className="px-3 py-2">{t('teacher')}</th><th className="px-3 py-2">{t('attendanceDate')}</th><th className="px-3 py-2">{t('status')}</th><th className="px-3 py-2">{t('checkIn')}</th><th className="px-3 py-2">{t('checkOut')}</th><th className="px-3 py-2">{t('noteOptional')}</th></tr></thead><tbody>{records.map((record) => <tr key={record.id} className="rounded-2xl bg-white/80 text-sm text-slate-600 shadow-sm dark:bg-slate-900/60 dark:text-slate-300"><td className="rounded-l-2xl px-3 py-4"><strong className="block font-black text-ink dark:text-white">{record.teacher?.user?.fullName || '-'}</strong><span className="mt-1 block text-xs text-slate-400">{record.teacher?.teacherCode || record.teacherId}</span></td><td className="px-3 py-4 font-bold">{formatDate(record.attendanceDate, language)}</td><td className="px-3 py-4"><span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-black ${record.status === 'PRESENT' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300' : record.status === 'LATE' ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300' : 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'}`}>{statusLabel(record.status)}</span></td><td className="px-3 py-4 font-semibold">{formatTime(record.checkInAt, language)}</td><td className="px-3 py-4 font-semibold">{formatTime(record.checkOutAt, language)}</td><td className="max-w-[18rem] rounded-r-2xl px-3 py-4 text-xs">{record.note || '-'}</td></tr>)}</tbody></table></div> : <div className="p-10 text-center text-sm font-semibold text-slate-500 dark:text-slate-400">{t('noTeacherAttendanceHistory')}</div>}
      {pagination.totalPages > 1 && <div className="flex items-center justify-between gap-3 border-t border-slate-200/70 px-4 py-4 dark:border-slate-700/70 sm:px-6"><button type="button" disabled={page <= 1 || loading} onClick={() => setPage((current) => Math.max(1, current - 1))} className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300">{t('previous')}</button><span className="text-xs font-bold text-slate-500 dark:text-slate-400">{pagination.page} / {pagination.totalPages}</span><button type="button" disabled={page >= pagination.totalPages || loading} onClick={() => setPage((current) => current + 1)} className="rounded-xl bg-navy px-3 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-40">{t('next')}</button></div>}
    </section>
  </>;
}
