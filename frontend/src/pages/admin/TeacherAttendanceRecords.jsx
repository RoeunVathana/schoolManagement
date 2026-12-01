import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { unwrap } from '../../api/axios';
import Header from '../../components/Header';
import Loading from '../../components/Loading';
import Modal from '../../components/Modal';
import NotePreview from '../../components/NotePreview';
import { useLanguage } from '../../context/LanguageContext';

const todayKey = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Phnom_Penh' }).format(new Date());
const dateKey = (value) => value ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Phnom_Penh' }).format(new Date(value)) : todayKey();
const formatDate = (value, language) => value ? new Date(value).toLocaleDateString(language === 'km' ? 'km-KH' : 'en-US', { dateStyle: 'medium', timeZone: 'Asia/Phnom_Penh' }) : '-';
const formatTime = (value, language) => value ? new Date(value).toLocaleTimeString(language === 'km' ? 'km-KH' : 'en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Phnom_Penh' }) : '-';
const dateTimeInput = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (part) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};
const emptyRecord = (teacherId = '') => ({ teacherId, attendanceDate: todayKey(), status: 'PRESENT', checkInAt: '', checkOutAt: '', note: '' });
const formFromRecord = (record) => ({ teacherId: record.teacherId, attendanceDate: dateKey(record.attendanceDate), status: record.status || 'PRESENT', checkInAt: dateTimeInput(record.checkInAt), checkOutAt: dateTimeInput(record.checkOutAt), note: record.note || '' });

function statusClass(status) {
  if (status === 'PRESENT') return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300';
  if (status === 'LATE') return 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300';
  return 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300';
}

function RecordFormModal({ open, form, setForm, teachers, onSave, onCancel, busy, editing, t }) {
  return <Modal open={open} title={editing ? t('editAttendance') : t('createRecord')} onClose={onCancel}>
    <form onSubmit={(event) => { event.preventDefault(); onSave(); }} className="grid gap-4 sm:grid-cols-2">
      <label className="text-sm font-bold text-slate-600 dark:text-slate-300 sm:col-span-2"><span>{t('teacher')}</span><select required value={form.teacherId} disabled={editing} onChange={(event) => setForm({ ...form, teacherId: event.target.value })} className="input mt-2"><option value="">{t('selectTeacher')}</option>{teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.user?.fullName || teacher.teacherCode}</option>)}</select></label>
      <label className="text-sm font-bold text-slate-600 dark:text-slate-300"><span>{t('attendanceDate')}</span><input required type="date" value={form.attendanceDate} onChange={(event) => setForm({ ...form, attendanceDate: event.target.value })} className="input mt-2" /></label>
      <label className="text-sm font-bold text-slate-600 dark:text-slate-300"><span>{t('status')}</span><select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })} className="input mt-2"><option value="PRESENT">{t('present')}</option><option value="ABSENT">{t('absent')}</option><option value="LATE">{t('late')}</option><option value="EXCUSED">{t('excused')}</option></select></label>
      <label className="text-sm font-bold text-slate-600 dark:text-slate-300"><span>{t('checkIn')}</span><input type="datetime-local" value={form.checkInAt} onChange={(event) => setForm({ ...form, checkInAt: event.target.value })} className="input mt-2" /></label>
      <label className="text-sm font-bold text-slate-600 dark:text-slate-300"><span>{t('checkOut')}</span><input type="datetime-local" value={form.checkOutAt} onChange={(event) => setForm({ ...form, checkOutAt: event.target.value })} className="input mt-2" /></label>
      <label className="text-sm font-bold text-slate-600 dark:text-slate-300 sm:col-span-2"><span>{t('noteOptional')}</span><textarea rows="4" maxLength="500" value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} className="input mt-2 min-h-[7rem] resize-y" placeholder={t('noteOptional')} /></label>
      <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-700 sm:col-span-2"><button type="button" onClick={onCancel} disabled={Boolean(busy)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-600 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300">{t('cancel')}</button><button type="submit" disabled={Boolean(busy)} className="rounded-xl bg-navy px-4 py-2.5 text-sm font-bold text-white shadow-lg disabled:opacity-50">{busy ? t('saving') : t('saveChanges')}</button></div>
    </form>
  </Modal>;
}

export default function TeacherAttendanceRecords() {
  const { language, t } = useLanguage();
  const [teachers, setTeachers] = useState([]);
  const [records, setRecords] = useState([]);
  const [filters, setFilters] = useState({ teacherId: '', from: '', to: '' });
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(emptyRecord());
  const [editingId, setEditingId] = useState('');
  const [editForm, setEditForm] = useState(emptyRecord());
  const [busy, setBusy] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const data = unwrap(await api.get('/attendance/teachers/history', { params: { ...filters, page, limit: 20 } }));
      setRecords(Array.isArray(data?.data) ? data.data : []);
      setPagination(data?.pagination || { page, total: 0, totalPages: 1 });
    } catch (requestError) {
      setRecords([]);
      setPagination({ page: 1, total: 0, totalPages: 1 });
      setError(requestError.response?.data?.message || t('teacherAttendanceLoadError'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { api.get('/attendance/teachers', { params: { date: todayKey() } }).then((response) => setTeachers(unwrap(response) || [])).catch(() => setTeachers([])); }, []);
  useEffect(() => { load(); }, [filters, page]);

  const changeFilter = (key, value) => { setFilters((current) => ({ ...current, [key]: value })); setPage(1); };
  const clearEditor = () => { setCreateOpen(false); setCreateForm(emptyRecord(teachers[0]?.id || '')); setEditingId(''); };
  const payloadFrom = (form) => ({ attendanceDate: form.attendanceDate, status: form.status, checkInAt: form.checkInAt ? new Date(form.checkInAt).toISOString() : null, checkOutAt: form.checkOutAt ? new Date(form.checkOutAt).toISOString() : null, note: form.note.trim() || null });

  const saveRecord = async (mode, record, form) => {
    if (!form.teacherId) { setError(t('selectTeacher')); return; }
    if (form.checkInAt && form.checkOutAt && new Date(form.checkOutAt) < new Date(form.checkInAt)) { setError(t('checkoutOrder')); return; }
    const key = `${mode}:${record?.id || 'new'}`;
    setBusy(key);
    setError('');
    try {
      if (mode === 'create') await api.post(`/attendance/teachers/${form.teacherId}/records`, payloadFrom(form));
      else await api.patch(`/attendance/teachers/${record.teacherId}/records/${record.id}`, payloadFrom(form));
      clearEditor();
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || t('teacherAttendanceActionError'));
    } finally { setBusy(''); }
  };

  const deleteRecord = async (record) => {
    if (!window.confirm(t('deleteRecordConfirm'))) return;
    setBusy(`delete:${record.id}`);
    setError('');
    try { await api.delete(`/attendance/teachers/${record.teacherId}/records/${record.id}`); await load(); } catch (requestError) { setError(requestError.response?.data?.message || t('teacherAttendanceActionError')); } finally { setBusy(''); }
  };

  const exportReport = () => {
    const headers = [t('teacher'), t('attendanceDate'), t('status'), t('checkIn'), t('checkOut'), t('noteOptional')];
    const csvCell = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;
    const rows = records.map((record) => [record.teacher?.user?.fullName || '', formatDate(record.attendanceDate, language), t(record.status === 'PRESENT' ? 'present' : record.status === 'ABSENT' ? 'absent' : record.status === 'LATE' ? 'late' : 'excused'), formatTime(record.checkInAt, language), formatTime(record.checkOutAt, language), record.note || '']);
    const blob = new Blob([`\ufeff${[headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\n')}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `teacher-attendance-${todayKey()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const counts = records.reduce((summary, record) => ({ ...summary, [record.status]: (summary[record.status] || 0) + 1 }), {});

  return <>
    <Header eyebrow="adminTools" title="teacherAttendanceRecords" description="teacherAttendanceRecordsDescription" action={<div className="flex w-full flex-wrap gap-2 sm:w-auto"><Link to="/admin/teacher-attendance" className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-600 shadow-sm dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200">{t('teacherAttendanceManagement')}</Link><button type="button" onClick={() => { clearEditor(); setCreateForm(emptyRecord(teachers[0]?.id || '')); setCreateOpen(true); }} disabled={!teachers.length || Boolean(busy)} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-navy px-4 py-3 text-sm font-bold text-white shadow-lg disabled:opacity-50">+ {t('createRecord')}</button><button type="button" onClick={exportReport} disabled={!records.length} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#8de4ca] bg-[#effcf7] px-4 py-3 text-sm font-bold text-[#176d8b] disabled:opacity-50 dark:bg-emerald-950/30 dark:text-[#a5f1dc]">{t('exportReport')}</button></div>} />
    <section className="overflow-hidden rounded-[2rem] border border-slate-200/80 bg-gradient-to-br from-white via-[#f7fbff] to-[#effaf6] shadow-[0_20px_55px_rgba(16,36,63,.08)] dark:border-slate-700/80 dark:from-[#121f35] dark:via-[#101c31] dark:to-emerald-950/20">
      <div className="border-b border-slate-200/70 p-4 dark:border-slate-700/70 sm:p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-[10px] font-black uppercase tracking-[.2em] text-coral">{t('attendance')}</p><h2 className="mt-1 text-xl font-black text-ink dark:text-white">{t('teacherAttendanceHistory')}</h2><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('teacherAttendanceHistoryDescription')}</p></div><span className="rounded-full bg-[#e8f5fb] px-3 py-1.5 text-xs font-black text-[#176d8b] dark:bg-sky-950/40 dark:text-sky-200">{pagination.total || 0} {t('records')}</span></div>
        <div className="mt-5 grid gap-3 md:grid-cols-3"><label className="text-xs font-black uppercase tracking-[.12em] text-slate-400"><span>{t('teacher')}</span><select value={filters.teacherId} onChange={(event) => changeFilter('teacherId', event.target.value)} className="input mt-2"><option value="">{t('allTeachers')}</option>{teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.user?.fullName || teacher.teacherCode}</option>)}</select></label><label className="text-xs font-black uppercase tracking-[.12em] text-slate-400"><span>{t('fromDate')}</span><input type="date" value={filters.from} onChange={(event) => changeFilter('from', event.target.value)} className="input mt-2" /></label><label className="text-xs font-black uppercase tracking-[.12em] text-slate-400"><span>{t('toDate')}</span><input type="date" value={filters.to} onChange={(event) => changeFilter('to', event.target.value)} className="input mt-2" /></label></div>
        {(filters.teacherId || filters.from || filters.to) && <button type="button" onClick={() => { setFilters({ teacherId: '', from: '', to: '' }); setPage(1); }} className="mt-3 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 transition hover:border-[#229ed9] hover:text-[#176d8b] dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-300">{t('clearFilters')}</button>}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4"><Stat label={t('records')} value={records.length} /><Stat label={t('present')} value={counts.PRESENT || 0} tone="green" /><Stat label={t('late')} value={counts.LATE || 0} tone="amber" /><Stat label={t('absent')} value={(counts.ABSENT || 0) + (counts.EXCUSED || 0)} tone="rose" /></div>
      </div>
      {error && <p className="m-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300 sm:m-6">{error}</p>}
      {loading ? <div className="p-8"><Loading /></div> : <div className="overflow-x-auto p-3 sm:p-6"><table className="w-full min-w-[76rem] border-separate border-spacing-y-2 text-left"><thead><tr className="text-[10px] font-black uppercase tracking-[.14em] text-slate-400"><th className="px-3 py-2">{t('teacher')}</th><th className="px-3 py-2">{t('attendanceDate')}</th><th className="px-3 py-2">{t('status')}</th><th className="px-3 py-2">{t('checkIn')}</th><th className="px-3 py-2">{t('checkOut')}</th><th className="px-3 py-2">{t('noteOptional')}</th><th className="px-3 py-2">{t('actions')}</th></tr></thead><tbody>{records.map((record) => <tr key={record.id} className="rounded-2xl bg-white/80 text-sm text-slate-600 shadow-sm dark:bg-slate-900/60 dark:text-slate-300"><td className="rounded-l-2xl px-3 py-4"><strong className="block font-black text-ink dark:text-white">{record.teacher?.user?.fullName || '-'}</strong><span className="mt-1 block text-xs text-slate-400">{record.teacher?.teacherCode || record.teacherId}</span></td><td className="px-3 py-4 font-bold">{formatDate(record.attendanceDate, language)}</td><td className="px-3 py-4"><span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-black ${statusClass(record.status)}`}>{t(record.status === 'PRESENT' ? 'present' : record.status === 'ABSENT' ? 'absent' : record.status === 'LATE' ? 'late' : 'excused')}</span></td><td className="px-3 py-4 font-semibold">{formatTime(record.checkInAt, language)}</td><td className="px-3 py-4 font-semibold">{formatTime(record.checkOutAt, language)}</td><td className="max-w-[18rem] px-3 py-4 text-xs"><NotePreview note={record.note} t={t} /></td><td className="rounded-r-2xl px-3 py-4"><div className="flex gap-2"><button type="button" disabled={Boolean(busy)} onClick={() => { setCreateOpen(false); setEditingId(record.id); setEditForm(formFromRecord(record)); }} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:border-[#229ed9] hover:text-[#176d8b] disabled:opacity-50 dark:border-slate-700 dark:text-slate-300">{t('edit')}</button><button type="button" disabled={Boolean(busy)} onClick={() => deleteRecord(record)} className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-bold text-rose-600 hover:bg-rose-100 disabled:opacity-50 dark:bg-rose-950/30 dark:text-rose-300">{t('delete')}</button></div></td></tr>)}</tbody></table>{!records.length && <div className="p-10 text-center text-sm font-semibold text-slate-500 dark:text-slate-400">{t('noTeacherAttendanceHistory')}</div>}</div>}
      <RecordFormModal open={createOpen || Boolean(editingId)} form={createOpen ? createForm : editForm} setForm={createOpen ? setCreateForm : setEditForm} teachers={teachers} onSave={() => { if (createOpen) saveRecord('create', null, createForm); else { const record = records.find((item) => item.id === editingId); if (record) saveRecord('edit', record, editForm); } }} onCancel={clearEditor} busy={Boolean(busy)} editing={!createOpen && Boolean(editingId)} t={t} />
      {pagination.totalPages > 1 && <div className="flex items-center justify-between gap-3 border-t border-slate-200/70 px-4 py-4 dark:border-slate-700/70 sm:px-6"><button type="button" disabled={page <= 1 || loading} onClick={() => setPage((current) => Math.max(1, current - 1))} className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300">{t('previous')}</button><span className="text-xs font-bold text-slate-500 dark:text-slate-400">{pagination.page} / {pagination.totalPages}</span><button type="button" disabled={page >= pagination.totalPages || loading} onClick={() => setPage((current) => current + 1)} className="rounded-xl bg-navy px-3 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-40">{t('next')}</button></div>}
    </section>
  </>;
}

function Stat({ label, value, tone = 'blue' }) {
  const tones = { blue: 'bg-sky-50 text-sky-700 dark:bg-sky-950/30 dark:text-sky-200', green: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-200', amber: 'bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-200', rose: 'bg-rose-50 text-rose-700 dark:bg-rose-950/30 dark:text-rose-200' };
  return <div className={`rounded-2xl px-3 py-3 ${tones[tone]}`}><p className="text-[10px] font-black uppercase tracking-[.12em] opacity-70">{label}</p><p className="mt-1 text-xl font-black">{value}</p></div>;
}
