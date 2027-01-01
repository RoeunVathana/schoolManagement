import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api, { unwrap } from '../../api/axios';
import Header from '../../components/Header';
import Table from '../../components/Table';
import Loading from '../../components/Loading';
import Modal from '../../components/Modal';
import { useLanguage } from '../../context/LanguageContext';
import { useConfirmDialog } from '../../context/ConfirmContext';
import ScheduleFilters, { filterScheduleRows } from '../../components/ScheduleFilters';
import Pagination from '../../components/Pagination';
import LinkifiedText from '../../components/LinkifiedText';

const empty = { courseId: '', studentId: '', dayOfWeek: ['MONDAY'], startTime: '09:00', endTime: '10:30', room: '', description: '', attendanceDate: new Date().toISOString().slice(0, 10), status: 'PRESENT', note: '', title: '', content: ' ', publishAt: '', enrollmentStatus: 'ACTIVE' };
const localDateTime = (value) => { if (!value) return ''; const date = new Date(value); return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const ATTENDANCE_CALL_WINDOW_MS = 22 * 60 * 60 * 1000;
const attendanceStatusKey = { PRESENT: 'present', ABSENT: 'absent', LATE: 'late', EXCUSED: 'excused' };
const pageInfo = { schedules: ['classSchedules', 'classSchedulesDesc'], attendance: ['attendanceRecords', 'attendanceRecordsDesc'], announcements: ['announcementsPage', 'announcementsPageDesc'], enrollments: ['enrollmentsPage', 'enrollmentsPageDesc'] };
const paymentTone = { PAID: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/30 dark:text-emerald-200', PENDING: 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800/70 dark:bg-amber-950/30 dark:text-amber-200', EXPIRED: 'border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-800/70 dark:bg-orange-950/30 dark:text-orange-200', FAILED: 'border-red-200 bg-red-50 text-red-700 dark:border-red-800/70 dark:bg-red-950/30 dark:text-red-200', MANUAL: 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800/70 dark:bg-sky-950/30 dark:text-sky-200' };

export default function Simple() {
  const { section } = useParams();
  const { t, language } = useLanguage();
  const { ask } = useConfirmDialog();
  const [availableStudents, setAvailableStudents] = useState({ courseId: '', data: [], loading: false });
  const [rows, setRows] = useState(null); const [page, setPage] = useState(1); const [courses, setCourses] = useState([]); const [students, setStudents] = useState([]); const [allStudents, setAllStudents] = useState([]); const [calledStudentIds, setCalledStudentIds] = useState(new Set()); const [open, setOpen] = useState(false); const [editing, setEditing] = useState(null); const [form, setForm] = useState({ ...empty }); const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [busy, setBusy] = useState(false); const [scheduleFilters, setScheduleFilters] = useState({ from: '', to: '' });
  const info = pageInfo[section] || ['adminWorkspace', 'adminWorkspaceDesc'];
  const endpoint = useMemo(() => ({ schedules: '/schedules', attendance: '/attendance', announcements: '/announcements', enrollments: '/enrollments' }[section]), [section]);
  const recordKey = section === 'announcements' ? 'announcement' : section === 'enrollments' ? 'enrollment' : section === 'attendance' ? 'attendanceRecord' : 'recordSchedule';
  const load = (targetPage = page) => endpoint && api.get(endpoint, { params: { page: targetPage, limit: 10 } }).then((response) => setRows(unwrap(response))).catch((e) => { setError(e.response?.data?.message || 'Could not load records.'); setRows([]); });

  useEffect(() => { setPage(1); setRows(null); setError(''); setNotice(''); setScheduleFilters({ from: '', to: '' }); setAllStudents([]); setStudents([]); load(1); if (['schedules', 'attendance', 'announcements', 'enrollments'].includes(section)) api.get('/courses', { params: { limit: 100 } }).then((response) => setCourses(unwrap(response).data || [])); if (['attendance', 'enrollments'].includes(section)) api.get('/students', { params: { limit: 100 } }).then((response) => { const list = unwrap(response).data || []; setAllStudents(list); setStudents(list); }); }, [section]);
  useEffect(() => { load(page); }, [page]);
  useEffect(() => {
    if (section !== 'attendance' || !form.courseId) {
      setCalledStudentIds(new Set());
      return undefined;
    }
    let active = true;
    const loadCalledStudents = () => api.get('/attendance', { params: { courseId: form.courseId, since: new Date(Date.now() - ATTENDANCE_CALL_WINDOW_MS).toISOString(), limit: 100 } }).then((response) => {
      if (!active) return;
      const result = unwrap(response);
      const recentRows = Array.isArray(result) ? result : result?.data || [];
      setCalledStudentIds(new Set(recentRows.map((row) => row.studentId)));
    }).catch(() => { if (active) setCalledStudentIds(new Set()); });
    loadCalledStudents();
    const timer = window.setInterval(loadCalledStudents, 60_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [section, form.courseId]);
  useEffect(() => {
    setStudents(section === 'attendance' ? allStudents.filter((student) => !calledStudentIds.has(student.id) || student.id === form.studentId) : allStudents);
  }, [section, allStudents, calledStudentIds, form.studentId]);
  useEffect(() => {
    if (section !== 'enrollments' || !open || editing) return;
    let active = true;
    setForm((current) => ({ ...current, studentId: '' }));
    setAvailableStudents({ courseId: form.courseId, data: [], loading: !!form.courseId });
    if (form.courseId) api.get(`/enrollments/available-students/${form.courseId}`)
      .then((response) => { if (active) setAvailableStudents({ courseId: form.courseId, data: unwrap(response) || [], loading: false }); })
      .catch(() => { if (active) { setAvailableStudents({ courseId: form.courseId, data: [], loading: false }); setError('Could not load students available for this course. Please reopen this form to try again.'); } });
    return () => { active = false; };
  }, [section, open, editing, form.courseId]);
  const selectableStudents = section === 'enrollments' && !editing
    ? (availableStudents.courseId === form.courseId ? availableStudents.data : [])
    : students;
  // The compact modal markup below still reads this loading state. Its data
  // now contains only students who have never been enrolled in this course.
  const unpaidStudents = availableStudents;
  const close = () => { setOpen(false); setEditing(null); setForm({ ...empty }); setError(''); };
  const edit = (row) => { setEditing(row); setForm(section === 'schedules' ? { courseId: row.courseId, dayOfWeek: [row.dayOfWeek], startTime: row.startTime, endTime: row.endTime, room: row.room || '', description: row.description || '' } : section === 'attendance' ? { courseId: row.courseId, studentId: row.studentId, attendanceDate: row.attendanceDate.slice(0, 10), status: row.status, note: row.note || '' } : section === 'announcements' ? { courseId: row.courseId || '', title: row.title, content: row.content, publishAt: row.publishAt && new Date(row.publishAt) > new Date() ? localDateTime(row.publishAt) : '' } : { courseId: row.courseId, studentId: row.studentId, enrollmentStatus: row.status }); setOpen(true); };
  const save = async (event) => { event.preventDefault(); setBusy(true); setError(''); try { const payload = { ...form }; delete payload.enrollmentStatus; if (section === 'enrollments') payload.status = form.enrollmentStatus; if (section === 'announcements') { if (editing?.publishAt && new Date(editing.publishAt) <= new Date() && !form.publishAt) delete payload.publishAt; else payload.publishAt = form.publishAt ? new Date(form.publishAt).toISOString() : null; } await (editing ? api.patch(`${endpoint}/${editing.id}`, payload) : api.post(endpoint, payload)); close(); await load(page); } catch (e) { setError(e.response?.data?.message || 'Could not save record.'); } finally { setBusy(false); } };
  const remove = async (row) => { if (!(await ask(t('deleteRecordConfirm')))) return; try { await api.delete(`${endpoint}/${row.id}`); await load(page); setError(''); setNotice(t('deleteSuccess')); } catch (e) { setError(e.response?.data?.message || 'Could not delete record.'); } };
  const courseName = (id) => courses.find((course) => course.id === id)?.courseName || t('selectCourse'); const studentName = (id) => students.find((student) => student.id === id)?.user?.fullName || t('selectStudent');
  const rowsArray = Array.isArray(rows) ? rows : rows?.data || [];
  const visibleRows = section === 'schedules' ? filterScheduleRows(rowsArray, scheduleFilters) : rowsArray;
  const selectedEnrollmentCourse = section === 'enrollments' ? courses.find((course) => course.id === form.courseId) : null;
  const enrollmentPaymentOpen = selectedEnrollmentCourse ? selectedEnrollmentCourse.paymentEnabled !== false && selectedEnrollmentCourse.status === 'ACTIVE' && (!selectedEnrollmentCourse.endDate || new Date(selectedEnrollmentCourse.endDate) > new Date()) : false;
  const enrollmentPrice = selectedEnrollmentCourse ? Number(selectedEnrollmentCourse.price || 0) : 0;
  const paymentCell = (row) => {
    const status = row.paymentStatus || 'MANUAL';
    const label = status === 'PAID' ? t('paid') : status === 'PENDING' ? t('paymentPending') : status === 'EXPIRED' ? t('paymentExpiredShort') : status === 'FAILED' ? t('paymentFailedShort') : t('manualEnrollment');
    const amount = row.paymentAmount ? `${Number(row.paymentAmount).toFixed(2)} ${row.paymentCurrency || row.course?.currency || ''}` : '';
    const canContinuePayment = ['PENDING', 'EXPIRED', 'FAILED'].includes(status) && row.paymentOpen;
    return <div className="min-w-[11rem] space-y-2">
      <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-extrabold ${paymentTone[status] || paymentTone.MANUAL}`}><span className="h-1.5 w-1.5 rounded-full bg-current" />{label}</span>
      {amount && <p className="text-xs font-bold text-slate-500 dark:text-slate-400">{amount}{row.paymentPlan === 'MONTHLY' ? ` · ${t('monthlyPayment')}` : ''}</p>}
      {status === 'PAID' && row.paidAt ? <p className="text-[11px] text-slate-400">{new Date(row.paidAt).toLocaleDateString()}</p> : canContinuePayment ? <Link to={`/courses/${row.courseId}`} className="inline-flex items-center rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[11px] font-extrabold text-sky-700 transition hover:-translate-y-0.5 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/30 dark:text-sky-200">{t('payOnWebsite')} ↗</Link> : <p className="text-[11px] font-semibold text-slate-400">{status === 'MANUAL' ? t('manualEnrollment') : t('paymentClosed')}</p>}
    </div>;
  };
  const columns = section === 'schedules' ? [{ key: 'course', label: t('course'), render: (row) => row.course?.courseName || courseName(row.courseId) }, { key: 'dayOfWeek', label: t('day') }, { key: 'time', label: t('time'), render: (row) => `${row.startTime} - ${row.endTime}` }, { key: 'room', label: t('room') }, { key: 'actions', label: t('actions'), render: (row) => <Actions row={row} onEdit={edit} onDelete={remove} /> }] : section === 'attendance' ? [{ key: 'course', label: t('course'), render: (row) => row.course?.courseName || courseName(row.courseId) }, { key: 'student', label: t('student'), render: (row) => row.student?.user?.fullName || studentName(row.studentId) }, { key: 'attendanceDate', label: t('date'), render: (row) => new Date(row.attendanceDate).toLocaleDateString() }, { key: 'status', label: t('status'), render: (row) => <span className="badge bg-mint text-emerald-800">{t(attendanceStatusKey[row.status] || row.status)}</span> }, { key: 'actions', label: t('actions'), render: (row) => <Actions row={row} onEdit={edit} onDelete={remove} /> }] : section === 'announcements' ? [{ key: 'title', label: t('title') }, { key: 'course', label: t('audience'), render: (row) => row.course?.courseName || t('allSchool') }, { key: 'content', label: t('message'), render: (row) => <span className="block min-w-0 max-w-[28rem] truncate" title={row.content}>{row.content}</span> }, { key: 'createdAt', label: t('published'), render: (row) => row.publishAt && new Date(row.publishAt) > new Date() ? `${language === 'km' ? 'បានកំណត់ពេល' : 'Scheduled'}: ${new Date(row.publishAt).toLocaleString()}` : new Date(row.publishAt || row.createdAt).toLocaleString() }, { key: 'actions', label: t('actions'), render: (row) => <Actions row={row} onEdit={edit} onDelete={remove} /> }] : [{ key: 'course', label: t('course'), render: (row) => row.course?.courseName || courseName(row.courseId) }, { key: 'student', label: t('student'), render: (row) => row.student?.user?.fullName || studentName(row.studentId) }, { key: 'status', label: t('status'), render: (row) => <span className="badge bg-mint text-emerald-800">{row.status}</span> }, { key: 'payment', label: t('payment'), render: paymentCell }, { key: 'enrollmentDate', label: t('enrolled'), render: (row) => new Date(row.enrollmentDate).toLocaleDateString() }, { key: 'actions', label: t('actions'), render: (row) => <Actions row={row} onEdit={edit} onDelete={remove} /> }];
  const openCreate = () => { setEditing(null); setForm({ ...empty }); setCalledStudentIds(new Set()); setError(''); setOpen(true); };

  return <>
    <Header eyebrow="adminTools" title={info[0]} description={info[1]} action={<button type="button" onClick={openCreate} className="rounded-xl bg-navy px-4 py-3 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:shadow-lg">+ {t('add')} {t(recordKey)}</button>} />
    {error && <div className="mb-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</div>}
    {notice && <div className="mb-4 rounded-xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-200" role="status" aria-live="polite">{notice}</div>}
    {rows ? <>{section === 'schedules' && <ScheduleFilters value={scheduleFilters} onChange={setScheduleFilters} />}<Table columns={columns} rows={visibleRows} empty={t('noRecords')} /><Pagination value={rows?.pagination} onChange={setPage} /></> : <Loading />}
    <Modal open={open} title={`${editing ? t('edit') : t('add')} ${t(recordKey)}`} onClose={close}>
      <form onSubmit={save} className="max-h-[78vh] space-y-5 overflow-y-auto pr-1">
        <div className="rounded-2xl bg-slate-50 p-4">
          <p className="text-xs font-bold uppercase tracking-[.18em] text-coral">{t(recordKey)}</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {section !== 'announcements' && <Field label={t('selectCourse')}>
              <select required value={form.courseId} className="input mt-2" onChange={(event) => setForm({ ...form, courseId: event.target.value })}>
                <option value="">{t('selectCourse')}</option>
                {courses.map((course) => <option key={course.id} value={course.id}>{course.courseCode} - {course.courseName}</option>)}
              </select>
            </Field>}
            {section === 'announcements' && <Field label={t('audience')}>
              <select value={form.courseId} className="input mt-2" onChange={(event) => setForm({ ...form, courseId: event.target.value })}>
                <option value="">{t('allSchool')}</option>
                {courses.map((course) => <option key={course.id} value={course.id}>{course.courseName}</option>)}
              </select>
            </Field>}
            {['attendance', 'enrollments'].includes(section) && <Field label={t('selectStudent')}>
              <select disabled={section === 'enrollments' && !editing && (!form.courseId || unpaidStudents.loading || unpaidStudents.courseId !== form.courseId)} required value={form.studentId} className="input mt-2" onChange={(event) => setForm({ ...form, studentId: event.target.value })}>
                <option value="">{section === 'enrollments' && !editing ? (!form.courseId ? t('selectCourse') : unpaidStudents.loading ? t('loading') : selectableStudents.length ? t('selectStudent') : 'No available students for this course') : t('selectStudent')}</option>
                {selectableStudents.map((student) => <option key={student.id} value={student.id}>{student.studentCode} - {student.user?.fullName || student.fullName}</option>)}
              </select>
            </Field>}
            {section === 'schedules' && <Field label={t('day')}>
              <div className="mt-2 grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-inner dark:border-slate-700 dark:bg-slate-950/50 sm:grid-cols-3">
                {['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'].map((day) => <label key={day} className={`group cursor-pointer ${day === 'SUNDAY' ? 'sm:col-start-2' : ''}`}>
                  <input className="peer sr-only" type="checkbox" checked={form.dayOfWeek.includes(day)} onChange={(event) => setForm({ ...form, dayOfWeek: event.target.checked ? [...form.dayOfWeek, day] : form.dayOfWeek.filter((selected) => selected !== day) })} />
                  <span className={`flex min-h-10 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[11px] font-extrabold tracking-wide transition group-hover:border-sky-300 group-hover:bg-sky-50 peer-focus-visible:ring-2 peer-focus-visible:ring-sky-300 dark:group-hover:border-sky-500 dark:group-hover:bg-sky-950/40 ${form.dayOfWeek.includes(day) ? 'border-navy bg-navy text-white' : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}><span>{day.slice(0, 3)}</span><span className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] transition ${form.dayOfWeek.includes(day) ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-400 dark:bg-slate-700 dark:text-slate-400'}`}>✓</span></span>
                </label>)}
              </div>
            </Field>}
            {section === 'attendance' && <Field label={t('date')}><input required type="date" value={form.attendanceDate} className="input mt-2" onChange={(event) => setForm({ ...form, attendanceDate: event.target.value })} /></Field>}
            {section === 'schedules' && <>
              <Field label={t('startTime')}><input required type="time" value={form.startTime} className="input mt-2" onChange={(event) => setForm({ ...form, startTime: event.target.value })} /></Field>
              <Field label={t('endTime')}><input required type="time" value={form.endTime} className="input mt-2" onChange={(event) => setForm({ ...form, endTime: event.target.value })} /></Field>
              <Field label={t('room')}><input value={form.room} className="input mt-2" placeholder={t('room')} onChange={(event) => setForm({ ...form, room: event.target.value })} /></Field>
            </>}
            {section === 'attendance' && <Field label={t('status')}><select value={form.status} className="input mt-2" onChange={(event) => setForm({ ...form, status: event.target.value })}>{['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'].map((status) => <option key={status} value={status}>{status === 'PRESENT' ? t('present') : status === 'ABSENT' ? t('absent') : status === 'LATE' ? t('late') : t('excused')}</option>)}</select></Field>}
            {section === 'announcements' && <Field label={t('title')} className="sm:col-span-2"><input required value={form.title} className="input mt-2" placeholder={t('announcementTitle')} onChange={(event) => setForm({ ...form, title: event.target.value })} /></Field>}
            {section === 'enrollments' && <Field label={t('status')}><select value={form.enrollmentStatus} className="input mt-2" onChange={(event) => setForm({ ...form, enrollmentStatus: event.target.value })}><option value="ACTIVE">{t('active')}</option><option value="COMPLETED">{t('completed')}</option><option value="DROPPED">{t('dropped')}</option></select></Field>}
          </div>
          {section === 'enrollments' && selectedEnrollmentCourse && <div className={`mt-4 flex items-start gap-3 rounded-2xl border p-4 ${enrollmentPaymentOpen ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-800/70 dark:bg-emerald-950/25' : 'border-amber-200 bg-amber-50/70 dark:border-amber-800/70 dark:bg-amber-950/25'}`}>
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-lg font-black ${enrollmentPaymentOpen ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-white'}`}>{enrollmentPaymentOpen ? '✓' : '!'}</span>
            <div className="min-w-0"><p className={`text-sm font-extrabold ${enrollmentPaymentOpen ? 'text-emerald-800 dark:text-emerald-200' : 'text-amber-800 dark:text-amber-200'}`}>{enrollmentPaymentOpen ? t('paymentReady') : t('paymentClosed')}</p><p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-300">{enrollmentPrice > 0 ? `${enrollmentPrice.toFixed(2)} ${selectedEnrollmentCourse.currency || 'USD'} · ${t('fullCoursePayment')}` : t('coursePrice')}</p>{selectedEnrollmentCourse.monthlyPaymentEnabled && Number(selectedEnrollmentCourse.monthlyPrice || 0) > 0 && <p className="mt-1 text-xs font-semibold text-slate-500 dark:text-slate-400">{Number(selectedEnrollmentCourse.monthlyPrice).toFixed(2)} {selectedEnrollmentCourse.currency || 'USD'} / {t('month')}</p>}</div>
          </div>}
          {section === 'schedules' && <Field label={t('description')} className="mt-4"><textarea value={form.description} className="input mt-2" placeholder={t('description')} onChange={(event) => setForm({ ...form, description: event.target.value })} /></Field>}
          {section === 'attendance' && <Field label={t('noteOptional')} className="mt-4"><input value={form.note} className="input mt-2" placeholder={t('noteOptional')} onChange={(event) => setForm({ ...form, note: event.target.value })} /></Field>}
          {section === 'announcements' && <Field label={t('message')} className="mt-4"><textarea required rows="5" value={form.content} className="input mt-2" placeholder={t('writeAnnouncement')} onChange={(event) => setForm({ ...form, content: event.target.value })} />{/(https?:\/\/)/i.test(form.content) && <div className="mt-2 rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm leading-6 text-slate-700 dark:border-sky-800 dark:bg-slate-950/30 dark:text-slate-200"><p className="mb-1 text-[10px] font-black uppercase tracking-[.14em] text-sky-700 dark:text-sky-300">{t('linkPreview') || 'Link preview'}</p><LinkifiedText text={form.content} /></div>}</Field>}
          {section === 'announcements' && <Field label={language === 'km' ? 'ផ្សព្វផ្សាយពេលក្រោយ (ស្រេចចិត្ត)' : 'Publish later (optional)'} className="mt-4"><input type="datetime-local" value={form.publishAt || ''} className="input mt-2" onChange={(event) => setForm({ ...form, publishAt: event.target.value })} /><p className="mt-1 text-xs text-slate-500">{language === 'km' ? 'ទុកចន្លោះទទេដើម្បីផ្សព្វផ្សាយឥឡូវ។ សេចក្តីប្រកាសដែលកំណត់ពេលនឹងបង្ហាញនៅម៉ោងដែលបានជ្រើស។' : 'Leave blank to publish immediately. Scheduled posts become visible at the selected time.'}</p></Field>}
        </div>
        {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-600">{error}</p>}
        <button type="submit" disabled={busy} className="sticky bottom-0 w-full rounded-xl bg-navy py-3.5 font-semibold text-white shadow-lg transition hover:bg-[#1b3b5d] disabled:opacity-60">{busy ? t('saving') : editing ? t('saveChanges') : t('createRecord')}</button>
      </form>
    </Modal>
  </>;
}

function Field({ label, children, className = '' }) { return <label className={`block text-sm font-semibold text-slate-700 ${className}`}>{label}{children}</label>; }
function Actions({ row, onEdit, onDelete }) { const { t } = useLanguage(); return <div className="flex gap-2"><button onClick={() => onEdit(row)} className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-200">{t('edit')}</button><button onClick={() => onDelete(row)} className="rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-100">{t('delete')}</button></div>; }
