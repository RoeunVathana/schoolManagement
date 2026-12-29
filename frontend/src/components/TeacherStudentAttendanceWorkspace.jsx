import { useEffect, useMemo, useState } from 'react';
import api, { unwrap } from '../api/axios';
import Loading from './Loading';
import { useLanguage } from '../context/LanguageContext';

const statuses = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'];
const todayKey = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Phnom_Penh' }).format(new Date());
const dateKey = (value) => String(value || '').slice(0, 10);
const statusLabel = { PRESENT: 'Present', ABSENT: 'Absent', LATE: 'Late', EXCUSED: 'Excused' };
const statusStyle = {
  PRESENT: 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 data-[active=true]:bg-emerald-600 data-[active=true]:text-white',
  ABSENT: 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 data-[active=true]:bg-rose-600 data-[active=true]:text-white',
  LATE: 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100 data-[active=true]:bg-amber-500 data-[active=true]:text-white',
  EXCUSED: 'border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100 data-[active=true]:bg-sky-600 data-[active=true]:text-white',
};

const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || '?';

function Icon({ children, className = 'h-5 w-5' }) {
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>;
}

function Metric({ label, value, detail, tone = 'navy' }) {
  const tones = { navy: 'bg-[#10243f] text-white', mint: 'bg-[#dff8ee] text-emerald-900', coral: 'bg-[#fff0ec] text-[#b84b3e]', amber: 'bg-[#fff7df] text-amber-900' };
  return <div className={`rounded-2xl px-4 py-3 ${tones[tone]}`}><p className="text-[10px] font-black uppercase tracking-[.16em] opacity-70">{label}</p><p className="mt-1.5 text-2xl font-black">{value}</p>{detail && <p className="mt-1 line-clamp-2 text-xs font-semibold leading-4 opacity-70">{detail}</p>}</div>;
}

function StudentAvatar({ name }) {
  return <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#b9f2df] to-[#7c8cf8] text-xs font-black text-[#10243f]">{initials(name)}</span>;
}

export default function TeacherStudentAttendanceWorkspace() {
  const { language } = useLanguage();
  const km = language === 'km';
  const copy = km ? {
    overview: 'ទិដ្ឋភាពថ្នាក់', roster: 'បញ្ជីសិស្ស', take: 'កត់វត្តមាន', history: 'ប្រវត្តិ',
    classes: 'ថ្នាក់ និងមុខវិជ្ជា', classesHint: 'ជ្រើសរើសមុខវិជ្ជា ដើម្បីគ្រប់គ្រងសិស្ស និងវត្តមាន។',
    choose: 'ជ្រើសរើសមុខវិជ្ជា', today: 'ថ្ងៃនេះ', students: 'សិស្ស', attendance: 'វត្តមាន', open: 'បើកថ្នាក់',
    rosterHint: 'សិស្សដែលបានចុះឈ្មោះក្នុងមុខវិជ្ជានេះ', search: 'ស្វែងរកសិស្ស...', student: 'សិស្ស', id: 'លេខសម្គាល់',
    enrollment: 'ស្ថានភាពចុះឈ្មោះ', rate: 'អត្រាវត្តមាន', active: 'សកម្ម', noStudents: 'មិនទាន់មានសិស្សក្នុងថ្នាក់នេះទេ។',
    dailyHint: 'ជ្រើសរើសស្ថានភាពសម្រាប់សិស្សម្នាក់ៗ រួចរក្សាទុក។', date: 'កាលបរិច្ឆេទ', session: 'វគ្គសិក្សា',
    sessionValue: 'វគ្គសិក្សាធម្មតា', present: 'មានវត្តមាន', absent: 'អវត្តមាន', late: 'មកយឺត', excused: 'អនុញ្ញាត',
    markAll: 'ដាក់មានវត្តមានទាំងអស់', save: 'រក្សាទុកវត្តមាន', saving: 'កំពុងរក្សាទុក...', note: 'កំណត់សម្គាល់',
    historyHint: 'ពិនិត្យវត្តមានតាមថ្ងៃ និងសិស្ស។', filterStudent: 'សិស្សទាំងអស់', filterStatus: 'ស្ថានភាពទាំងអស់',
    records: 'កំណត់ត្រា', noRecords: 'មិនមានកំណត់ត្រាវត្តមានទេ។', detail: 'ព័ត៌មានសិស្ស', selectPrompt: 'ជ្រើសរើសសិស្សពីតារាង ដើម្បីមើលព័ត៌មាន។',
    courseCode: 'លេខមុខវិជ្ជា', teacher: 'គ្រូបង្រៀន', schedule: 'កាលវិភាគ', started: 'ថ្ងៃចាប់ផ្តើម', allTime: 'សរុប', recorded: 'សិស្សបានកត់', noAttendanceToday: 'មិនទាន់បានកត់វត្តមានថ្ងៃនេះ', classGroup: 'ក្រុមថ្នាក់',
    loading: 'កំពុងផ្ទុក...', loadError: 'មិនអាចផ្ទុកទិន្នន័យវត្តមានបានទេ។', noCourses: 'មិនទាន់មានថ្នាក់សម្រាប់គណនីនេះទេ។', noCoursesHint: 'សូមពិនិត្យការចុះឈ្មោះមុខវិជ្ជា ឬសាកល្បងផ្ទុកទិន្នន័យម្តងទៀត។', retry: 'ព្យាយាមម្តងទៀត', saved: 'បានរក្សាទុកវត្តមានរួចរាល់។',
  } : {
    overview: 'Overview', roster: 'Class roster', take: 'Take attendance', history: 'History',
    classes: 'Classes & courses', classesHint: 'Choose a course to manage its class roster and attendance.',
    choose: 'Choose a course', today: 'Today', students: 'Students', attendance: 'Attendance', open: 'Open class',
    rosterHint: 'Students actively enrolled in this course', search: 'Search students...', student: 'Student', id: 'Student ID',
    enrollment: 'Enrollment', rate: 'Attendance rate', active: 'Active', noStudents: 'No active students are enrolled in this class yet.',
    dailyHint: 'Set a status for each student, then save the register.', date: 'Date', session: 'Session',
    sessionValue: 'Regular class session', present: 'Present', absent: 'Absent', late: 'Late', excused: 'Excused',
    markAll: 'Mark all present', save: 'Save attendance', saving: 'Saving...', note: 'Note',
    historyHint: 'Review attendance by date and student.', filterStudent: 'All students', filterStatus: 'All statuses',
    records: 'records', noRecords: 'No attendance records found.', detail: 'Student detail', selectPrompt: 'Select a student from the table to see their detail.',
    courseCode: 'Course code', teacher: 'Teacher', schedule: 'Schedule', started: 'Started', allTime: 'All time', recorded: 'students recorded', noAttendanceToday: 'No attendance taken today', classGroup: 'Class group',
    loading: 'Loading...', loadError: 'Could not load attendance data.', noCourses: 'No classes are assigned to this account yet.', noCoursesHint: 'Check your course assignments, or try loading the data again.', retry: 'Try again', saved: 'Attendance saved successfully.',
  };

  const [courses, setCourses] = useState([]);
  const [courseId, setCourseId] = useState('');
  const [students, setStudents] = useState([]);
  const [history, setHistory] = useState([]);
  const [date, setDate] = useState(todayKey);
  const [view, setView] = useState('overview');
  const [search, setSearch] = useState('');
  const [studentFilter, setStudentFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [statusesByStudent, setStatusesByStudent] = useState({});
  const [notesByStudent, setNotesByStudent] = useState({});
  const [loadingCourses, setLoadingCourses] = useState(true);
  const [loadingClass, setLoadingClass] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const selectedCourse = useMemo(() => courses.find((course) => course.id === courseId) || null, [courses, courseId]);
  const recordsForDate = useMemo(() => history.filter((record) => dateKey(record.attendanceDate) === date), [history, date]);
  const recordsForToday = useMemo(() => history.filter((record) => dateKey(record.attendanceDate) === todayKey()), [history]);
  const recordMap = useMemo(() => Object.fromEntries(recordsForDate.map((record) => [record.studentId, record])), [recordsForDate]);
  const dailyRows = useMemo(() => students.map((enrollment) => {
    const student = enrollment.student || enrollment;
    const record = recordMap[student.id];
    return { ...enrollment, student, record, status: statusesByStudent[student.id] || record?.status || 'PRESENT', note: notesByStudent[student.id] ?? record?.note ?? '' };
  }), [students, recordMap, statusesByStudent, notesByStudent]);
  const filteredStudents = useMemo(() => {
    const query = search.trim().toLowerCase();
    return dailyRows.filter((row) => {
      const name = row.student?.user?.fullName || '';
      const code = row.student?.studentCode || '';
      return !query || `${name} ${code}`.toLowerCase().includes(query);
    });
  }, [dailyRows, search]);
  const filteredHistory = useMemo(() => history.filter((record) => {
    const name = record.student?.user?.fullName || '';
    const matchesStudent = !studentFilter || record.studentId === studentFilter;
    const matchesStatus = !statusFilter || record.status === statusFilter;
    const matchesSearch = !search.trim() || `${name} ${record.student?.studentCode || ''}`.toLowerCase().includes(search.trim().toLowerCase());
    return matchesStudent && matchesStatus && matchesSearch;
  }), [history, search, statusFilter, studentFilter]);
  const summary = useMemo(() => {
    const count = (status) => dailyRows.filter((row) => row.status === status).length;
    const total = dailyRows.length;
    const present = count('PRESENT');
    return { total, present, absent: count('ABSENT'), late: count('LATE'), excused: count('EXCUSED'), rate: total ? Math.round((present / total) * 100) : 0 };
  }, [dailyRows]);
  const overviewSummary = useMemo(() => {
    const present = recordsForToday.filter((record) => record.status === 'PRESENT').length;
    const absent = recordsForToday.filter((record) => record.status === 'ABSENT').length;
    return {
      total: students.length,
      recorded: recordsForToday.length,
      present,
      absent,
      rate: recordsForToday.length && students.length ? Math.round((present / students.length) * 100) : null,
    };
  }, [recordsForToday, students.length]);
  const courseRate = useMemo(() => {
    if (!history.length) return null;
    return Math.round((history.filter((record) => record.status === 'PRESENT').length / history.length) * 100);
  }, [history]);

  const loadCourses = async () => {
    setLoadingCourses(true);
    setError('');
    try {
      const response = await api.get('/courses', { params: { limit: 100 } });
      const nextCourses = unwrap(response).data || [];
      setCourses(nextCourses);
      setCourseId((current) => current || nextCourses[0]?.id || '');
    } catch (e) {
      setError(e.response?.data?.message || copy.loadError);
    } finally {
      setLoadingCourses(false);
    }
  };

  const loadClass = async (id = courseId) => {
    if (!id) return;
    setLoadingClass(true);
    setError('');
    try {
      const [studentsResponse, historyResponse] = await Promise.all([
        api.get(`/courses/${id}/students`),
        api.get('/attendance', { params: { courseId: id } }),
      ]);
      setStudents(unwrap(studentsResponse) || []);
      setHistory(unwrap(historyResponse) || []);
      setStatusesByStudent({});
      setNotesByStudent({});
    } catch (e) {
      setError(e.response?.data?.message || copy.loadError);
      setStudents([]);
      setHistory([]);
    } finally {
      setLoadingClass(false);
    }
  };

  useEffect(() => { loadCourses(); }, []);
  useEffect(() => { if (courseId) loadClass(courseId); }, [courseId]);

  const chooseCourse = (id, nextView = 'overview') => {
    setCourseId(id);
    setView(nextView);
    setSearch('');
    setStudentFilter('');
    setStatusFilter('');
    setSelectedStudent(null);
  };

  const setStudentStatus = (studentId, status) => setStatusesByStudent((current) => ({ ...current, [studentId]: status }));
  const markAllPresent = () => setStatusesByStudent(Object.fromEntries(students.map((enrollment) => [enrollment.student?.id || enrollment.id, 'PRESENT'])));
  const changeDate = (nextDate) => {
    setDate(nextDate);
    setStatusesByStudent({});
    setNotesByStudent({});
    setNotice('');
  };

  const saveAttendance = async () => {
    if (!courseId || !students.length) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await api.post('/attendance/bulk', {
        courseId,
        attendanceDate: date,
        records: dailyRows.map((row) => ({ studentId: row.student.id, status: row.status, note: row.note || undefined })),
      });
      await loadClass(courseId);
      setNotice(copy.saved);
      setView('history');
    } catch (e) {
      setError(e.response?.data?.message || copy.loadError);
    } finally {
      setSaving(false);
    }
  };

  if (loadingCourses) return <div className="card"><Loading /></div>;

  return <section className="relative isolate overflow-hidden rounded-[1.6rem] border border-slate-200/80 bg-gradient-to-br from-white via-[#f7fbff] to-[#effaf6] p-4 shadow-[0_16px_42px_rgba(16,36,63,.08)] dark:border-slate-700/80 dark:from-[#121f35] dark:via-[#101c31] dark:to-emerald-950/20 sm:p-5 lg:p-6">
    <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-[#8de4ca]/20 blur-3xl dark:bg-[#8de4ca]/10" />
    <div className="relative">
      <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[.24em] text-coral">{copy.classes}</p>
          <h2 className="mt-2 text-2xl font-black tracking-tight text-ink dark:text-white sm:text-3xl">{selectedCourse?.courseName || copy.choose}</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">{copy.classesHint}</p>
        </div>
        <div className="flex w-full flex-col gap-3 sm:flex-row xl:w-auto">
          <label className="min-w-0 flex-1 xl:min-w-[18rem]"><span className="sr-only">{copy.choose}</span><select value={courseId} onChange={(event) => chooseCourse(event.target.value)} className="input border-white/80 bg-white/90 shadow-sm dark:border-slate-700 dark:bg-slate-900/80"><option value="">{copy.choose}</option>{courses.map((course) => <option key={course.id} value={course.id}>{course.courseCode} · {course.courseName}</option>)}</select></label>
          <button type="button" onClick={() => { changeDate(todayKey()); setView('take'); }} disabled={!courseId} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#10243f] px-4 py-3 text-sm font-extrabold text-white shadow-lg shadow-[#10243f]/15 transition hover:-translate-y-0.5 hover:bg-[#1b3b5d] disabled:cursor-not-allowed disabled:opacity-50"><Icon className="h-4 w-4"><path d="M8 2v4M16 2v4M4 10h16M5 4h14a1 1 0 0 1 1 1v15H4V5a1 1 0 0 1 1-1Z" /></Icon>{copy.take}</button>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap gap-2 rounded-2xl border border-slate-200/80 bg-white/70 p-2 dark:border-slate-700 dark:bg-slate-900/45">
        {[['overview', copy.overview, '▦'], ['roster', copy.roster, '♙'], ['take', copy.take, '✓'], ['history', copy.history, '↗']].map(([key, label, icon]) => <button key={key} type="button" onClick={() => setView(key)} disabled={!courseId} className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-extrabold transition ${view === key ? 'bg-[#10243f] text-white shadow-md' : 'text-slate-500 hover:bg-slate-100 hover:text-[#10243f] dark:text-slate-300 dark:hover:bg-slate-800'} disabled:cursor-not-allowed disabled:opacity-40`}><span aria-hidden="true">{icon}</span>{label}</button>)}
      </div>

      {error && courses.length > 0 && <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">{error}</div>}
      {notice && <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">{notice}</div>}

      {!courses.length ? <div className="mt-5 flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white/55 px-5 py-8 text-center dark:border-slate-700 dark:bg-slate-900/35">
        <span className={`flex h-11 w-11 items-center justify-center rounded-2xl ${error ? 'bg-rose-100 text-rose-600 dark:bg-rose-950/50 dark:text-rose-300' : 'bg-[#e6f7f1] text-[#16836d] dark:bg-emerald-950/50 dark:text-[#8de4ca]'}`} aria-hidden="true">{error ? '!' : '▦'}</span>
        <h3 className="mt-3 text-base font-black text-ink dark:text-white">{error ? copy.loadError : copy.noCourses}</h3>
        <p className="mt-1 max-w-md text-sm leading-6 text-slate-500 dark:text-slate-400">{error || copy.noCoursesHint}</p>
        {error && <button type="button" onClick={loadCourses} className="mt-4 inline-flex min-h-10 items-center justify-center rounded-xl bg-[#10243f] px-4 py-2 text-sm font-bold text-white transition hover:bg-[#1b3b5d] dark:bg-[#229ed9] dark:hover:bg-[#168dcc]">{copy.retry}</button>}
      </div> : loadingClass ? <div className="mt-5 rounded-2xl border border-slate-200 bg-white/55 p-5 dark:border-slate-700 dark:bg-slate-900/35"><Loading /></div> : <>
        {view === 'overview' && <Overview courses={courses} selectedCourse={selectedCourse} students={students} summary={overviewSummary} courseRate={courseRate} copy={copy} onChoose={chooseCourse} />}
        {view === 'roster' && <Roster students={filteredStudents} search={search} setSearch={setSearch} history={history} copy={copy} onChooseStudent={setSelectedStudent} selectedStudent={selectedStudent} />}
        {view === 'take' && <DailyAttendance rows={filteredStudents} date={date} setDate={changeDate} summary={summary} copy={copy} onStatus={setStudentStatus} onNote={(id, value) => setNotesByStudent((current) => ({ ...current, [id]: value }))} markAllPresent={markAllPresent} save={saveAttendance} saving={saving} />}
        {view === 'history' && <History records={filteredHistory} students={students} history={history} search={search} setSearch={setSearch} studentFilter={studentFilter} setStudentFilter={setStudentFilter} statusFilter={statusFilter} setStatusFilter={setStatusFilter} selectedStudent={selectedStudent} onChooseStudent={setSelectedStudent} copy={copy} />}
      </>}
    </div>
  </section>;
}

function Overview({ courses, selectedCourse, students, summary, courseRate, copy, onChoose }) {
  return <div className="mt-5 space-y-4">
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Metric label={copy.students} value={students.length} detail={copy.active} tone="mint" />
      <Metric label={copy.attendance} value={summary.rate == null ? '—' : `${summary.rate}%`} detail={summary.recorded ? `${summary.recorded}/${summary.total} ${copy.recorded}` : copy.noAttendanceToday} tone="navy" />
      <Metric label={copy.present} value={summary.present} detail={summary.recorded ? copy.today : copy.noAttendanceToday} tone="mint" />
      <Metric label={copy.absent} value={summary.absent} detail={summary.recorded ? copy.today : copy.noAttendanceToday} tone="coral" />
    </div>
    <div>
      <div className="mb-3 flex items-end justify-between gap-3">
        <div><p className="text-[10px] font-black uppercase tracking-[.2em] text-coral">{copy.choose}</p><h3 className="mt-1 text-xl font-black text-ink dark:text-white">{copy.classes}</h3></div>
        <span className="text-xs font-bold text-slate-400">{courses.length} {copy.classGroup}</span>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        {courses.map((course) => {
          const selected = course.id === selectedCourse?.id;
          const count = selected ? students.length : course._count?.enrollments ?? 0;
          return <article key={course.id} className={`group rounded-2xl border bg-white/85 p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:bg-slate-900/70 ${selected ? 'border-[#65d4b5] ring-1 ring-[#65d4b5]/30 dark:ring-emerald-300/15' : 'border-slate-200 dark:border-slate-700'}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#10243f] text-[#a5f1dc]"><Icon><path d="M4 5.5 12 2l8 3.5v6L12 15l-8-3.5v-6Z" /><path d="M7 13v4.5L12 20l5-2.5V13" /></Icon></span>
                <div className="min-w-0"><p className="truncate text-base font-black text-ink dark:text-white">{course.courseName}</p><p className="mt-1 truncate text-xs font-bold text-slate-400">{course.courseCode} · {course.teacher?.user?.fullName || copy.teacher}</p></div>
              </div>
              <span className="shrink-0 rounded-full bg-[#dff8ee] px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-emerald-800">{copy.active}</span>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 text-xs">
              <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/70"><p className="text-slate-400">{copy.students}</p><p className="mt-1 text-lg font-black text-ink dark:text-white">{count}</p></div>
              <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/70"><p className="text-slate-400">{copy.attendance}</p><p className="mt-1 text-lg font-black text-ink dark:text-white">{selected && courseRate != null ? `${courseRate}%` : '—'}</p><p className="mt-0.5 text-[10px] font-semibold text-slate-400">{copy.allTime}</p></div>
              <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/70"><p className="text-slate-400">{copy.started}</p><p className="mt-1 truncate font-black text-ink dark:text-white">{course.startDate ? new Date(course.startDate).toLocaleDateString() : '—'}</p></div>
            </div>
            <button type="button" onClick={() => onChoose(course.id, 'take')} className="mt-3 inline-flex min-h-9 items-center gap-2 text-sm font-black text-[#1a876e] transition group-hover:gap-3">{copy.open}<span aria-hidden="true">→</span></button>
          </article>;
        })}
      </div>
    </div>
  </div>;
}

function Roster({ students, search, setSearch, history, copy, onChooseStudent, selectedStudent }) {
  const rateFor = (studentId) => { const records = history.filter((record) => record.studentId === studentId); return records.length ? Math.round((records.filter((record) => record.status === 'PRESENT').length / records.length) * 100) : 0; };
  return <div className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]"><div className="min-w-0"><div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-[10px] font-black uppercase tracking-[.2em] text-coral">{copy.roster}</p><h3 className="mt-1 text-xl font-black text-ink dark:text-white">{copy.rosterHint}</h3></div><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={copy.search} className="input max-w-sm" /></div><div className="overflow-hidden rounded-2xl border border-slate-200 bg-white/85 dark:border-slate-700 dark:bg-slate-900/70"><div className="hidden grid-cols-[minmax(0,1.5fr)_minmax(7rem,1fr)_minmax(7rem,1fr)_minmax(7rem,.8fr)] gap-4 border-b border-slate-200 bg-slate-50 px-5 py-3 text-[10px] font-black uppercase tracking-[.14em] text-slate-400 dark:border-slate-700 dark:bg-slate-800/70 md:grid"><span>{copy.student}</span><span>{copy.id}</span><span>{copy.enrollment}</span><span>{copy.rate}</span></div>{students.length ? students.map((row) => { const name = row.student?.user?.fullName || '—'; const id = row.student?.id || row.id; return <button key={id} type="button" onClick={() => onChooseStudent(row.student)} className={`grid w-full gap-3 border-b border-slate-100 px-4 py-4 text-left transition last:border-0 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60 md:grid-cols-[minmax(0,1.5fr)_minmax(7rem,1fr)_minmax(7rem,1fr)_minmax(7rem,.8fr)] md:items-center md:gap-4 md:px-5 ${selectedStudent?.id === id ? 'bg-[#effaf6]' : ''}`}><span className="flex min-w-0 items-center gap-3"><StudentAvatar name={name} /><span className="min-w-0"><strong className="block truncate text-sm font-black text-ink dark:text-white">{name}</strong><span className="block truncate text-xs text-slate-400">{row.student?.user?.email || '—'}</span></span></span><span className="text-sm font-bold text-slate-600 dark:text-slate-300">{row.student?.studentCode || '—'}</span><span><span className="badge bg-[#dff8ee] text-emerald-800">{copy.active}</span></span><span className="text-sm font-black text-ink dark:text-white">{rateFor(id)}%</span></button>; }) : <p className="p-10 text-center text-sm text-slate-400">{copy.noStudents}</p>}</div></div><StudentDetail student={selectedStudent} history={history} copy={copy} /></div>;
}

function DailyAttendance({ rows, date, setDate, summary, copy, onStatus, onNote, markAllPresent, save, saving }) {
  return <div className="mt-6 space-y-5"><div className="flex flex-col gap-4 rounded-2xl bg-[#10243f] p-5 text-white sm:flex-row sm:items-end sm:justify-between"><div><p className="text-[10px] font-black uppercase tracking-[.2em] text-[#a5f1dc]">{copy.take}</p><h3 className="mt-1 text-xl font-black">{copy.dailyHint}</h3></div><div className="grid gap-3 sm:grid-cols-2"><label><span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-white/60">{copy.date}</span><input type="date" value={date} onChange={(event) => setDate(event.target.value)} className="input border-white/10 bg-white/10 text-white [color-scheme:dark]" /></label><label><span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-white/60">{copy.session}</span><select className="input border-white/10 bg-white/10 text-white"><option>{copy.sessionValue}</option></select></label></div></div><div className="grid gap-3 sm:grid-cols-4"><Metric label={copy.present} value={summary.present} tone="mint" /><Metric label={copy.absent} value={summary.absent} tone="coral" /><Metric label={copy.late} value={summary.late} tone="amber" /><Metric label={copy.excused} value={summary.excused} tone="navy" /></div><div className="overflow-hidden rounded-2xl border border-slate-200 bg-white/90 dark:border-slate-700 dark:bg-slate-900/70"><div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50 px-4 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-700 dark:bg-slate-800/70"><p className="text-sm font-black text-ink dark:text-white">{rows.length} {copy.students.toLowerCase()}</p><button type="button" onClick={markAllPresent} className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-black text-emerald-700 transition hover:bg-emerald-100">{copy.markAll}</button></div>{rows.length ? rows.map((row) => { const id = row.student.id; const name = row.student?.user?.fullName || '—'; return <div key={id} className="grid gap-3 border-b border-slate-100 px-4 py-4 last:border-0 dark:border-slate-800 lg:grid-cols-[minmax(12rem,1.2fr)_minmax(22rem,1.5fr)_minmax(10rem,.8fr)] lg:items-center"><div className="flex items-center gap-3"><StudentAvatar name={name} /><div className="min-w-0"><p className="truncate text-sm font-black text-ink dark:text-white">{name}</p><p className="text-xs text-slate-400">{row.student?.studentCode || '—'}</p></div></div><div className="grid grid-cols-4 gap-2">{statuses.map((status) => <button key={status} type="button" data-active={row.status === status} onClick={() => onStatus(id, status)} className={`rounded-lg border px-2 py-2 text-[11px] font-black transition ${statusStyle[status]}`}>{copy[status.toLowerCase()] || statusLabel[status]}</button>)}</div><label><span className="sr-only">{copy.note}</span><input value={row.note} onChange={(event) => onNote(id, event.target.value)} placeholder={copy.note} className="input min-h-10 py-2 text-xs" /></label></div>; }) : <p className="p-10 text-center text-sm text-slate-400">{copy.noStudents}</p>}</div><div className="flex flex-col gap-3 rounded-2xl border border-[#9edfc9] bg-[#effaf6] p-4 sm:flex-row sm:items-center sm:justify-between"><p className="text-sm font-bold text-emerald-900">{summary.present}/{summary.total} {copy.present.toLowerCase()}</p><button type="button" onClick={save} disabled={saving || !rows.length} className="rounded-xl bg-[#10243f] px-5 py-3 text-sm font-black text-white shadow-lg transition hover:-translate-y-0.5 hover:bg-[#1b3b5d] disabled:cursor-not-allowed disabled:opacity-60">{saving ? copy.saving : copy.save}</button></div></div>;
}

function History({ records, students, history, search, setSearch, studentFilter, setStudentFilter, statusFilter, setStatusFilter, selectedStudent, onChooseStudent, copy }) {
  return <div className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]"><div className="min-w-0"><div className="mb-4 flex flex-col gap-3"><div><p className="text-[10px] font-black uppercase tracking-[.2em] text-coral">{copy.history}</p><h3 className="mt-1 text-xl font-black text-ink dark:text-white">{copy.historyHint}</h3></div><div className="grid gap-3 sm:grid-cols-3"><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={copy.search} className="input" /><select value={studentFilter} onChange={(event) => setStudentFilter(event.target.value)} className="input"><option value="">{copy.filterStudent}</option>{students.map((row) => <option key={row.student?.id || row.id} value={row.student?.id || row.id}>{row.student?.user?.fullName}</option>)}</select><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="input"><option value="">{copy.filterStatus}</option>{statuses.map((status) => <option key={status} value={status}>{copy[status.toLowerCase()] || statusLabel[status]}</option>)}</select></div></div><div className="grid gap-3 sm:grid-cols-3"><Metric label={copy.records} value={history.length} detail={copy.history} tone="navy" /><Metric label={copy.present} value={history.filter((record) => record.status === 'PRESENT').length} detail={copy.records} tone="mint" /><Metric label={copy.absent} value={history.filter((record) => record.status === 'ABSENT').length} detail={copy.records} tone="coral" /></div><div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white/90 dark:border-slate-700 dark:bg-slate-900/70"><div className="grid grid-cols-[minmax(0,1.4fr)_minmax(7rem,.7fr)_minmax(7rem,.7fr)_minmax(7rem,.7fr)] gap-4 border-b border-slate-200 bg-slate-50 px-4 py-3 text-[10px] font-black uppercase tracking-[.14em] text-slate-400 dark:border-slate-700 dark:bg-slate-800/70"><span>{copy.student}</span><span>{copy.date}</span><span>{copy.attendance}</span><span>{copy.note}</span></div>{records.length ? records.slice(0, 80).map((record) => { const name = record.student?.user?.fullName || '—'; return <button key={record.id} type="button" onClick={() => onChooseStudent(record.student)} className="grid w-full grid-cols-[minmax(0,1.4fr)_minmax(7rem,.7fr)_minmax(7rem,.7fr)_minmax(7rem,.7fr)] gap-4 border-b border-slate-100 px-4 py-4 text-left transition last:border-0 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60"><span className="flex min-w-0 items-center gap-3"><StudentAvatar name={name} /><span className="truncate text-sm font-black text-ink dark:text-white">{name}</span></span><span className="self-center text-xs font-bold text-slate-500">{new Date(record.attendanceDate).toLocaleDateString()}</span><span className="self-center"><span className={`badge ${record.status === 'PRESENT' ? 'bg-emerald-50 text-emerald-700' : record.status === 'ABSENT' ? 'bg-rose-50 text-rose-700' : record.status === 'LATE' ? 'bg-amber-50 text-amber-700' : 'bg-sky-50 text-sky-700'}`}>{copy[record.status.toLowerCase()] || statusLabel[record.status]}</span></span><span className="truncate self-center text-xs text-slate-500">{record.note || '—'}</span></button>; }) : <p className="p-10 text-center text-sm text-slate-400">{copy.noRecords}</p>}</div></div><StudentDetail student={selectedStudent} history={history} copy={copy} /></div>;
}

function StudentDetail({ student, history, copy }) {
  if (!student) return <aside className="rounded-2xl border border-dashed border-slate-300 bg-white/50 p-5 text-sm leading-6 text-slate-400 dark:border-slate-700 dark:bg-slate-900/30">{copy.selectPrompt}</aside>;
  const rows = history.filter((record) => record.studentId === student.id);
  const present = rows.filter((record) => record.status === 'PRESENT').length;
  return <aside className="rounded-2xl border border-slate-200 bg-[#10243f] p-5 text-white shadow-lg dark:border-slate-700"><p className="text-[10px] font-black uppercase tracking-[.2em] text-[#a5f1dc]">{copy.detail}</p><div className="mt-4 flex items-center gap-3"><StudentAvatar name={student.user?.fullName} /><div className="min-w-0"><h3 className="truncate text-lg font-black">{student.user?.fullName || '—'}</h3><p className="text-xs text-white/60">{student.studentCode || student.user?.email || '—'}</p></div></div><div className="mt-5 grid grid-cols-2 gap-2"><div className="rounded-xl bg-white/10 p-3"><p className="text-[10px] uppercase tracking-wider text-white/50">{copy.records}</p><p className="mt-1 text-xl font-black">{rows.length}</p></div><div className="rounded-xl bg-white/10 p-3"><p className="text-[10px] uppercase tracking-wider text-white/50">{copy.rate}</p><p className="mt-1 text-xl font-black">{rows.length ? Math.round((present / rows.length) * 100) : 0}%</p></div></div><div className="mt-5 space-y-2">{rows.slice(0, 5).map((record) => <div key={record.id} className="flex items-center justify-between gap-3 rounded-xl bg-white/10 px-3 py-2 text-xs"><span>{new Date(record.attendanceDate).toLocaleDateString()}</span><span className="font-black">{statusLabel[record.status]}</span></div>)}</div></aside>;
}
