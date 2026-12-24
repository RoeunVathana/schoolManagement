import { useCallback, useEffect, useMemo, useState } from 'react';
import api, { unwrap } from '../../api/axios';
import { useLanguage } from '../../context/LanguageContext';

const empty = { name: '', description: '', active: true, courseIds: [] };

export default function LearningPaths() {
  const { language } = useLanguage();
  const km = language === 'km';
  const [paths, setPaths] = useState([]);
  const [courses, setCourses] = useState([]);
  const [form, setForm] = useState(empty);
  const [editingId, setEditingId] = useState('');
  const [selectedCourse, setSelectedCourse] = useState('');
  const [prerequisiteIds, setPrerequisiteIds] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [pathResponse, courseResponse] = await Promise.all([
        api.get('/learning-paths'),
        api.get('/courses', { params: { page: 1, limit: 100 } }),
      ]);
      const pathData = unwrap(pathResponse);
      const courseData = unwrap(courseResponse);
      setPaths(Array.isArray(pathData) ? pathData : []);
      setCourses(Array.isArray(courseData?.data) ? courseData.data : Array.isArray(courseData) ? courseData : []);
    } catch (requestError) {
      setError(requestError.response?.data?.message || (km ? 'មិនអាចផ្ទុកផ្លូវសិក្សាបានទេ។' : 'Could not load learning paths.'));
    }
  }, [km]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!selectedCourse) { setPrerequisiteIds([]); return; }
    let active = true;
    api.get(`/learning-paths/courses/${selectedCourse}/prerequisites`).then((response) => {
      if (active) setPrerequisiteIds((unwrap(response) || []).map((item) => item.prerequisiteCourseId));
    }).catch((requestError) => {
      if (active) setError(requestError.response?.data?.message || 'Could not load prerequisites.');
    });
    return () => { active = false; };
  }, [selectedCourse]);

  const courseById = useMemo(() => new Map(courses.map((course) => [course.id, course])), [courses]);
  const beginEdit = (path) => {
    setEditingId(path.id);
    setForm({ name: path.name, description: path.description || '', active: path.active, courseIds: [...(path.courses || []).sort((a, b) => a.position - b.position).map((item) => item.courseId)] });
    setNotice('');
  };
  const reset = () => { setEditingId(''); setForm(empty); };
  const addCourse = (id) => {
    if (id && !form.courseIds.includes(id)) setForm((current) => ({ ...current, courseIds: [...current.courseIds, id] }));
  };
  const moveCourse = (index, delta) => setForm((current) => {
    const next = [...current.courseIds];
    const target = index + delta;
    if (target < 0 || target >= next.length) return current;
    [next[index], next[target]] = [next[target], next[index]];
    return { ...current, courseIds: next };
  });

  const savePath = async (event) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      const body = { ...form, courseIds: form.courseIds };
      if (editingId) await api.patch(`/learning-paths/${editingId}`, body);
      else await api.post('/learning-paths', body);
      setNotice(km ? 'បានរក្សាទុកផ្លូវសិក្សា។' : 'Learning path saved.');
      reset(); await load();
    } catch (requestError) {
      const message = requestError.response?.data?.message;
      setError(Array.isArray(message) ? message.join(', ') : message || (km ? 'រក្សាទុកមិនបានទេ។' : 'Could not save the learning path.'));
    } finally { setBusy(false); }
  };

  const removePath = async (path) => {
    if (!window.confirm(km ? `លុបផ្លូវសិក្សា «${path.name}»?` : `Delete “${path.name}”?`)) return;
    setBusy(true); setError('');
    try { await api.delete(`/learning-paths/${path.id}`); if (editingId === path.id) reset(); await load(); }
    catch (requestError) { setError(requestError.response?.data?.message || 'Could not delete the learning path.'); }
    finally { setBusy(false); }
  };

  const savePrerequisites = async (event) => {
    event.preventDefault(); if (!selectedCourse) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await api.patch(`/learning-paths/courses/${selectedCourse}/prerequisites`, { prerequisiteCourseIds: prerequisiteIds });
      setNotice(km ? 'បានរក្សាទុកមុខវិជ្ជាតម្រូវ។' : 'Prerequisites saved.');
    } catch (requestError) {
      const message = requestError.response?.data?.message;
      setError(Array.isArray(message) ? message.join(', ') : message || 'Could not save prerequisites.');
    } finally { setBusy(false); }
  };

  return <main className="mx-auto max-w-7xl space-y-7 p-4 sm:p-6 lg:p-8">
    <header><p className="text-xs font-black uppercase tracking-[.18em] text-[#f06f5b]">CampusFlow · Learning design</p><h1 className="mt-2 text-3xl font-black text-[#10243f] dark:text-white">{km ? 'ផ្លូវសិក្សា និងមុខវិជ្ជាតម្រូវ' : 'Learning paths & prerequisites'}</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500 dark:text-slate-300">{km ? 'រៀបលំដាប់វគ្គសិក្សា ហើយកំណត់មុខវិជ្ជាដែលសិស្សត្រូវបញ្ចប់ជាមុន។' : 'Arrange courses into a guided sequence and require learners to complete prerequisite courses before enrolling.'}</p></header>
    {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">{error}</div>}
    {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">{notice}</div>}

    <section className="grid gap-6 xl:grid-cols-[1.15fr_.85fr]">
      <form onSubmit={savePath} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-[#111c30] sm:p-7">
        <div className="flex items-start justify-between gap-4"><div><h2 className="text-xl font-extrabold text-[#10243f] dark:text-white">{editingId ? (km ? 'កែផ្លូវសិក្សា' : 'Edit learning path') : (km ? 'បង្កើតផ្លូវសិក្សា' : 'Create a learning path')}</h2><p className="mt-1 text-sm text-slate-500">{km ? 'ចុចព្រួញដើម្បីរៀបលំដាប់មុខវិជ្ជា។' : 'Use the arrows to set the course order.'}</p></div>{editingId && <button type="button" onClick={reset} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-bold dark:border-slate-600">{km ? 'បោះបង់' : 'Cancel'}</button>}</div>
        <label className="mt-5 block text-sm font-bold">{km ? 'ឈ្មោះផ្លូវសិក្សា' : 'Path name'}<input required minLength={3} maxLength={120} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className="input mt-2" placeholder={km ? 'ឧ. Full Stack Developer' : 'e.g. Full Stack Developer'} /></label>
        <label className="mt-4 block text-sm font-bold">{km ? 'ការពិពណ៌នា' : 'Description'}<textarea maxLength={2000} rows={3} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} className="input mt-2" /></label>
        <label className="mt-4 flex items-center gap-3 rounded-xl border border-slate-200 p-3 text-sm font-bold dark:border-slate-700"><input type="checkbox" checked={form.active} onChange={(event) => setForm({ ...form, active: event.target.checked })} />{km ? 'បង្ហាញឱ្យសិស្សឃើញ' : 'Visible to learners'}</label>
        <div className="mt-5 flex gap-2"><select value="" onChange={(event) => addCourse(event.target.value)} className="input min-w-0 flex-1"><option value="">{km ? 'បន្ថែមមុខវិជ្ជា...' : 'Add a course…'}</option>{courses.filter((course) => !form.courseIds.includes(course.id)).map((course) => <option key={course.id} value={course.id}>{course.courseCode} · {course.courseName}</option>)}</select></div>
        <ol className="mt-4 space-y-2">
          {form.courseIds.map((id, index) => <li key={id} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2 dark:border-slate-700 dark:bg-slate-900/60"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#10243f] text-sm font-black text-white">{index + 1}</span><span className="min-w-0 flex-1 truncate text-sm font-bold">{courseById.get(id)?.courseName || id}</span><button type="button" disabled={index === 0} onClick={() => moveCourse(index, -1)} aria-label="Move course up" className="rounded-md px-2 py-1 text-slate-600 disabled:opacity-30">↑</button><button type="button" disabled={index === form.courseIds.length - 1} onClick={() => moveCourse(index, 1)} aria-label="Move course down" className="rounded-md px-2 py-1 text-slate-600 disabled:opacity-30">↓</button><button type="button" onClick={() => setForm({ ...form, courseIds: form.courseIds.filter((courseId) => courseId !== id) })} className="rounded-md px-2 py-1 text-rose-600">×</button></li>)}
        </ol>
        <button disabled={busy} className="mt-5 w-full rounded-xl bg-[#10243f] px-4 py-3 font-extrabold text-white disabled:opacity-60 dark:bg-[#229ed9]">{busy ? (km ? 'កំពុងរក្សាទុក...' : 'Saving…') : editingId ? (km ? 'រក្សាទុក' : 'Save path') : (km ? 'បង្កើតផ្លូវសិក្សា' : 'Create path')}</button>
      </form>

      <form onSubmit={savePrerequisites} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-[#111c30] sm:p-7">
        <h2 className="text-xl font-extrabold text-[#10243f] dark:text-white">{km ? 'មុខវិជ្ជាតម្រូវ' : 'Course prerequisites'}</h2><p className="mt-1 text-sm leading-6 text-slate-500">{km ? 'ការចុះឈ្មោះត្រូវបានរារាំងរហូតដល់សិស្សបញ្ចប់វគ្គទាំងនេះ។' : 'Enrollment is blocked until the learner completes every selected course.'}</p>
        <label className="mt-5 block text-sm font-bold">{km ? 'មុខវិជ្ជាគោលដៅ' : 'Course'}<select required value={selectedCourse} onChange={(event) => setSelectedCourse(event.target.value)} className="input mt-2"><option value="">{km ? 'ជ្រើសរើសមុខវិជ្ជា' : 'Select a course'}</option>{courses.map((course) => <option key={course.id} value={course.id}>{course.courseCode} · {course.courseName}</option>)}</select></label>
        <div className="mt-4 max-h-72 space-y-2 overflow-y-auto rounded-xl border border-slate-200 p-3 dark:border-slate-700">{courses.filter((course) => course.id !== selectedCourse).map((course) => <label key={course.id} className="flex cursor-pointer items-start gap-3 rounded-lg p-2 text-sm hover:bg-slate-50 dark:hover:bg-slate-800"><input type="checkbox" checked={prerequisiteIds.includes(course.id)} onChange={(event) => setPrerequisiteIds((current) => event.target.checked ? [...current, course.id] : current.filter((id) => id !== course.id))} /><span><span className="block font-bold">{course.courseName}</span><span className="text-xs text-slate-500">{course.courseCode}</span></span></label>)}{!courses.length && <p className="p-3 text-sm text-slate-500">{km ? 'មិនមានមុខវិជ្ជាទេ។' : 'No courses found.'}</p>}</div>
        <button disabled={busy || !selectedCourse} className="mt-5 w-full rounded-xl bg-emerald-600 px-4 py-3 font-extrabold text-white disabled:opacity-50">{km ? 'រក្សាទុកមុខវិជ្ជាតម្រូវ' : 'Save prerequisites'}</button>
      </form>
    </section>

    <section><h2 className="mb-4 text-xl font-extrabold text-[#10243f] dark:text-white">{km ? 'ផ្លូវសិក្សាដែលបានបង្កើត' : 'Existing learning paths'}</h2><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{paths.map((path) => <article key={path.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-[#111c30]"><div className="flex items-start justify-between gap-3"><div><h3 className="font-extrabold">{path.name}</h3><p className="mt-1 text-xs text-slate-500">{path.courses?.length || 0} {km ? 'មុខវិជ្ជា' : 'courses'} · {path.active ? (km ? 'សកម្ម' : 'Published') : (km ? 'លាក់' : 'Hidden')}</p></div><span className="rounded-full bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-800">{path.slug}</span></div>{path.description && <p className="mt-3 line-clamp-3 text-sm text-slate-500">{path.description}</p>}<ol className="mt-4 space-y-1 text-sm">{path.courses?.map((item, index) => <li key={item.id} className="truncate"><span className="mr-2 text-slate-400">{index + 1}.</span>{item.course?.courseName || courseById.get(item.courseId)?.courseName || item.courseId}</li>)}</ol><div className="mt-5 flex gap-2"><button type="button" onClick={() => beginEdit(path)} className="flex-1 rounded-lg bg-slate-100 px-3 py-2 text-sm font-bold dark:bg-slate-800">{km ? 'កែប្រែ' : 'Edit'}</button><button type="button" disabled={busy} onClick={() => removePath(path)} className="rounded-lg border border-rose-200 px-3 py-2 text-sm font-bold text-rose-600 dark:border-rose-900">{km ? 'លុប' : 'Delete'}</button></div></article>)}{!paths.length && <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-sm text-slate-500">{km ? 'មិនទាន់មានផ្លូវសិក្សាទេ។' : 'No learning paths yet.'}</p>}</div></section>
  </main>;
}
