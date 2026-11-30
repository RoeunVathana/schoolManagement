import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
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

const empty = { courseId: '', studentId: '', dayOfWeek: ['MONDAY'], startTime: '09:00', endTime: '10:30', room: '', description: '', attendanceDate: new Date().toISOString().slice(0, 10), status: 'PRESENT', note: '', title: '', content: ' ', enrollmentStatus: 'ACTIVE' };
const ATTENDANCE_CALL_WINDOW_MS = 22 * 60 * 60 * 1000;
const attendanceStatusKey = { PRESENT: 'present', ABSENT: 'absent', LATE: 'late', EXCUSED: 'excused' };
const pageInfo = { schedules: ['classSchedules', 'classSchedulesDesc'], attendance: ['attendanceRecords', 'attendanceRecordsDesc'], announcements: ['announcementsPage', 'announcementsPageDesc'], enrollments: ['enrollmentsPage', 'enrollmentsPageDesc'] };

export default function Simple() {
  const { section } = useParams();
  const { t } = useLanguage();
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
  const edit = (row) => { setEditing(row); setForm(section === 'schedules' ? { courseId: row.courseId, dayOfWeek: [row.dayOfWeek], startTime: row.startTime, endTime: row.endTime, room: row.room || '', description: row.description || '' } : section === 'attendance' ? { courseId: row.courseId, studentId: row.studentId, attendanceDate: row.attendanceDate.slice(0, 10), status: row.status, note: row.note || '' } : section === 'announcements' ? { courseId: row.courseId || '', title: row.title, content: row.content } : { courseId: row.courseId, studentId: row.studentId, enrollmentStatus: row.status }); setOpen(true); };
  const save = async (event) => { event.preventDefault(); setBusy(true); setError(''); try { const payload = { ...form }; delete payload.enrollmentStatus; if (section === 'enrollments') payload.status = form.enrollmentStatus; await (editing ? api.patch(`${endpoint}/${editing.id}`, payload) : api.post(endpoint, payload)); close(); await load(page); } catch (e) { setError(e.response?.data?.message || 'Could not save record.'); } finally { setBusy(false); } };
  const remove = async (row) => { if (!(await ask(t('deleteRecordConfirm')))) return; try { await api.delete(`${endpoint}/${row.id}`); await load(page); setError(''); setNotice(t('deleteSuccess')); } catch (e) { setError(e.response?.data?.message || 'Could not delete record.'); } };
  const courseName = (id) => courses.find((course) => course.id === id)?.courseName || t('selectCourse'); const studentName = (id) => students.find((student) => student.id === id)?.user?.fullName || t('selectStudent');
  const rowsArray = Array.isArray(rows) ? rows : rows?.data || [];
  const visibleRows = section === 'schedules' ? filterScheduleRows(rowsArray, scheduleFilters) : rowsArray;
  const columns = section === 'schedules' ? [{ key: 'course', label: t('course'), render: (row) => row.course?.courseName || courseName(row.courseId) }, { key: 'dayOfWeek', label: t('day') }, { key: 'time', label: t('time'), render: (row) => `${row.startTime} - ${row.endTime}` }, { key: 'room', label: t('room') }, { key: 'actions', label: t('actions'), render: (row) => <Actions row={row} onEdit={edit} onDelete={remove} /> }] : section === 'attendance' ? [{ key: 'course', label: t('course'), render: (row) => row.course?.courseName || courseName(row.courseId) }, { key: 'student', label: t('student'), render: (row) => row.student?.user?.fullName || studentName(row.studentId) }, { key: 'attendanceDate', label: t('date'), render: (row) => new Date(row.attendanceDate).toLocaleDateString() }, { key: 'status', label: t('status'), render: (row) => <span className="badge bg-mint text-emerald-800">{t(attendanceStatusKey[row.status] || row.status)}</span> }, { key: 'actions', label: t('actions'), render: (row) => <Actions row={row} onEdit={edit} onDelete={remove} /> }] : section === 'announcements' ? [{ key: 'title', label: t('title') }, { key: 'course', label: t('audience'), render: (row) => row.course?.courseName || t('allSchool') }, { key: 'content', label: t('message'), render: (row) => <span className="max-w-md truncate">{row.content}</span> }, { key: 'createdAt', label: t('published'), render: (row) => new Date(row.createdAt).toLocaleDateString() }, { key: 'actions', label: t('actions'), render: (row) => <Actions row={row} onEdit={edit} onDelete={remove} /> }] : [{ key: 'course', label: t('course'), render: (row) => row.course?.courseName || courseName(row.courseId) }, { key: 'student', label: t('student'), render: (row) => row.student?.user?.fullName || studentName(row.studentId) }, { key: 'status', label: t('status'), render: (row) => <span className="badge bg-mint text-emerald-800">{row.status}</span> }, { key: 'enrollmentDate', label: t('enrolled'), render: (row) => new Date(row.enrollmentDate).toLocaleDateString() }, { key: 'actions', label: t('actions'), render: (row) => <Actions row={row} onEdit={edit} onDelete={remove} /> }];
  const openCreate = () => { setEditing(null); setForm({ ...empty }); setCalledStudentIds(new Set()); setError(''); setOpen(true); };

  return <><Header eyebrow="adminTools" title={info[0]} description={info[1]} action={<button onClick={openCreate} className="rounded-xl bg-navy px-4 py-3 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:shadow-lg">+ {t('add')} {t(recordKey)}</button>} />{error && <div className="mb-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</div>}{notice && <div className="mb-4 rounded-xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-200" role="status" aria-live="polite">{notice}</div>}{rows ? <>{section === 'schedules' && <ScheduleFilters value={scheduleFilters} onChange={setScheduleFilters} />}<Table columns={columns} rows={visibleRows} empty={t('noRecords')} /><Pagination value={rows?.pagination} onChange={setPage} /></> : <Loading />}
  </>;
}

function Field({ label, children, className = '' }) { return <label className={`block text-sm font-semibold text-slate-700 ${className}`}>{label}{children}</label>; }
function Actions({ row, onEdit, onDelete }) { const { t } = useLanguage(); return <div className="flex gap-2"><button onClick={() => onEdit(row)} className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-200">{t('edit')}</button><button onClick={() => onDelete(row)} className="rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-100">{t('delete')}</button></div>; }
