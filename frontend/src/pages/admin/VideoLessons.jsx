import { useCallback, useEffect, useRef, useState } from 'react';
import api, { unwrap } from '../../api/axios';
import Header from '../../components/Header';
import Loading from '../../components/Loading';
import Modal from '../../components/Modal';
import { useConfirmDialog } from '../../context/ConfirmContext';
import { useLanguage } from '../../context/LanguageContext';

const emptyForm = { title: '', description: '', language: 'en', category: 'language', price: '1.00', currency: 'USD', status: 'DRAFT', file: null, cover: null };
const API_ORIGIN = import.meta.env.VITE_API_URL || 'http://localhost:3001';
const MAX_VIDEO_SIZE_BYTES = 500 * 1024 * 1024;
const mediaUrl = (path) => path?.startsWith('http') ? path : `${API_ORIGIN}${path || ''}`;

function Field({ label, children, className = '' }) {
  return <label className={`block text-sm font-bold text-slate-700 dark:text-slate-200 ${className}`}><span>{label}</span>{children}</label>;
}

const formatSize = (bytes) => {
  const size = Number(bytes || 0);
  if (!size) return '-';
  return size >= 1024 * 1024 ? `${(size / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(size / 1024))} KB`;
};

export default function VideoLessons() {
  const { language } = useLanguage();
  const { ask } = useConfirmDialog();
  const [lessons, setLessons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const fileInputRef = useRef(null);
  const coverInputRef = useRef(null);
  const copy = language === 'km' ? {
    eyebrow: 'វីដេអូមេរៀនភាសា', title: 'ហាងវីដេអូមេរៀន', description: 'បង្កើត តម្លៃ និងផ្សព្វផ្សាយវីដេអូដែលសិស្សអាចទិញបានតាម KHQR។', create: 'បន្ថែមវីដេអូ', edit: 'កែប្រែ', empty: 'មិនទាន់មានវីដេអូមេរៀនទេ។', titleLabel: 'ចំណងជើង', descriptionLabel: 'ការពិពណ៌នា', languageLabel: 'ភាសា', categoryLabel: 'ប្រភេទ', priceLabel: 'តម្លៃ', statusLabel: 'ស្ថានភាព', coverLabel: 'រូបភាពគម្រប', fileLabel: 'ឯកសារវីដេអូ', save: 'រក្សាទុក', cancel: 'បោះបង់', draft: 'ព្រាង', published: 'បានផ្សព្វផ្សាយ', createTitle: 'បង្កើតវីដេអូមេរៀន', editTitle: 'កែប្រែវីដេអូមេរៀន', replaceHint: 'ជ្រើសឯកសារថ្មី ដើម្បីជំនួសវីដេអូចាស់', coverHint: 'PNG, JPG ឬ WEBP · អតិបរមា 50MB', deleteConfirm: 'លុបវីដេអូមេរៀននេះឬ?', videoHint: 'MP4, WEBM, MOV ឬ M4V · អតិបរមា 500MB', noFile: 'ជ្រើសវីដេអូ'
  } : {
    eyebrow: 'LANGUAGE VIDEO LESSONS', title: 'Video lesson store', description: 'Create, price and publish videos that students can buy with KHQR.', create: 'Add video lesson', edit: 'Edit', empty: 'No video lessons yet.', titleLabel: 'Title', descriptionLabel: 'Description', languageLabel: 'Language', categoryLabel: 'Category', priceLabel: 'Price', statusLabel: 'Status', coverLabel: 'Cover image', fileLabel: 'Video file', save: 'Save lesson', cancel: 'Cancel', draft: 'Draft', published: 'Published', createTitle: 'Create video lesson', editTitle: 'Edit video lesson', replaceHint: 'Choose a new file to replace the current video', coverHint: 'PNG, JPG or WEBP · up to 50MB', deleteConfirm: 'Delete this video lesson?', videoHint: 'MP4, WEBM, MOV or M4V · up to 500MB', noFile: 'Choose video'
  };

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      let response;
      try {
        response = await api.get('/video-lessons/admin');
      } catch (requestError) {
        const status = requestError.response?.status;
        if (status && status < 500) throw requestError;
        await new Promise((resolve) => window.setTimeout(resolve, 800));
        response = await api.get('/video-lessons/admin');
      }
      setLessons(unwrap(response) || []);
    }
    catch (requestError) { setError(requestError.response?.data?.message || 'Could not load video lessons.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);
  const close = (force = false) => { if (busy && !force) return; setOpen(false); setEditing(null); setForm(emptyForm); if (fileInputRef.current) fileInputRef.current.value = ''; if (coverInputRef.current) coverInputRef.current.value = ''; };
  const openCreate = () => { setEditing(null); setForm(emptyForm); setError(''); setOpen(true); };
  const openEdit = (lesson) => { setEditing(lesson); setForm({ title: lesson.title || '', description: lesson.description || '', language: lesson.language || 'en', category: lesson.category || 'language', price: String(lesson.price || '1.00'), currency: lesson.currency || 'USD', status: lesson.status || 'DRAFT', file: null, cover: null }); setError(''); setOpen(true); };
  const update = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    if (!editing && !form.file) { setError(language === 'km' ? 'សូមជ្រើសវីដេអូ។' : 'Please choose a video file.'); return; }
    if (form.file && form.file.size > MAX_VIDEO_SIZE_BYTES) {
      setError(language === 'km' ? 'វីដេអូត្រូវតែមានទំហំមិនលើស 500MB។' : 'Video must be 500 MB or smaller.');
      return;
    }
    setBusy(true); setError('');
    try {
      const payload = { title: form.title, description: form.description, language: form.language, category: form.category, price: form.price, currency: form.currency, status: form.status };
      if (editing) {
        await api.patch(`/video-lessons/admin/${editing.id}`, payload);
        if (form.file) { const fileData = new FormData(); fileData.append('file', form.file); await api.post(`/video-lessons/admin/${editing.id}/file`, fileData, { timeout: 0 }); }
        if (form.cover) { const coverData = new FormData(); coverData.append('cover', form.cover); await api.post(`/video-lessons/admin/${editing.id}/cover`, coverData, { timeout: 0 }); }
      } else {
        const data = new FormData(); Object.entries(payload).forEach(([key, value]) => data.append(key, String(value ?? ''))); data.append('file', form.file); if (form.cover) data.append('cover', form.cover); await api.post('/video-lessons/admin', data, { timeout: 0 });
      }
      close(true); await load();
    } catch (requestError) { setError(requestError.response?.data?.message || (language === 'km' ? 'មិនអាចរក្សាទុកបានទេ។' : 'Could not save this lesson.')); }
    finally { setBusy(false); }
  };

  const remove = async (lesson) => {
    if (!(await ask(`${copy.deleteConfirm} ${lesson.title}`))) return;
    try { await api.delete(`/video-lessons/admin/${lesson.id}`); await load(); }
    catch (requestError) { setError(requestError.response?.data?.message || 'Could not delete this lesson.'); }
  };

  return <div className="space-y-6">
    <Header eyebrow={copy.eyebrow} title={copy.title} description={copy.description} action={<button type="button" onClick={openCreate} className="inline-flex items-center justify-center rounded-xl bg-[#10243f] px-4 py-3 text-sm font-extrabold text-white shadow-lg shadow-[#10243f]/15 transition hover:-translate-y-0.5 hover:bg-[#1c4e6b]">+ {copy.create}</button>} />
    {error && <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/30 dark:text-rose-200">{Array.isArray(error) ? error.join(', ') : error}</div>}
    {loading ? <Loading label={language === 'km' ? 'កំពុងផ្ទុកវីដេអូ...' : 'Loading video lessons...'} /> : lessons.length === 0 ? <div className="rounded-[1.6rem] border border-dashed border-[#8de4ca] bg-white/75 px-6 py-16 text-center shadow-sm dark:border-emerald-800 dark:bg-[#111c30]/70"><div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#10243f] text-3xl text-white">▶</div><h2 className="mt-5 text-xl font-extrabold text-ink dark:text-white">{copy.empty}</h2><button type="button" onClick={openCreate} className="mt-5 rounded-xl bg-[#229ed9] px-5 py-3 text-sm font-extrabold text-white">+ {copy.create}</button></div> : <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{lessons.map((lesson) => <article key={lesson.id} className="overflow-hidden rounded-[1.5rem] border border-slate-200/80 bg-white shadow-[0_14px_35px_rgba(16,36,63,.08)] dark:border-slate-700 dark:bg-[#111c30]"><div className="relative aspect-video overflow-hidden bg-[#10243f]">{lesson.coverUrl ? <img src={mediaUrl(lesson.coverUrl)} alt="" className="h-full w-full object-cover" /> : <video src={mediaUrl(lesson.fileUrl)} className="h-full w-full object-cover opacity-70" preload="metadata" muted />}<div className="absolute inset-0 flex items-center justify-center"><span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/90 text-xl text-[#10243f] shadow-xl">▶</span></div><span className={`absolute left-4 top-4 rounded-full px-3 py-1.5 text-[10px] font-black uppercase tracking-[.14em] ${lesson.status === 'PUBLISHED' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>{lesson.status === 'PUBLISHED' ? copy.published : copy.draft}</span></div><div className="p-5"><div className="flex items-start justify-between gap-3"><h2 className="min-w-0 text-lg font-extrabold leading-tight text-ink dark:text-white">{lesson.title}</h2><span className="shrink-0 rounded-full bg-[#effcf7] px-2.5 py-1 text-xs font-black text-[#17624e] dark:bg-emerald-950/40 dark:text-emerald-200">{lesson.price} {lesson.currency}</span></div><div className="mt-3 flex flex-wrap gap-2 text-[11px] font-bold text-slate-500 dark:text-slate-300"><span className="rounded-full bg-slate-100 px-2.5 py-1 dark:bg-slate-800">{lesson.language.toUpperCase()}</span><span className="rounded-full bg-slate-100 px-2.5 py-1 dark:bg-slate-800">{formatSize(lesson.fileSize)}</span></div><p className="mt-3 line-clamp-2 min-h-10 text-sm leading-5 text-slate-500 dark:text-slate-300">{lesson.description || '—'}</p><div className="mt-5 grid grid-cols-2 gap-2"><button type="button" onClick={() => openEdit(lesson)} className="rounded-xl bg-[#10243f] px-3 py-2.5 text-xs font-extrabold text-white transition hover:bg-[#1c4e6b]">{copy.edit}</button><button type="button" onClick={() => remove(lesson)} className="rounded-xl border border-rose-200 px-3 py-2.5 text-xs font-extrabold text-rose-600 transition hover:bg-rose-50 dark:border-rose-900/70 dark:text-rose-300">{language === 'km' ? 'លុប' : 'Delete'}</button></div></div></article>)}</div>}
    <Modal open={open} title={editing ? copy.editTitle : copy.createTitle} onClose={close}><form onSubmit={submit} className="space-y-5"><div className="grid gap-4 sm:grid-cols-2"><Field label={copy.titleLabel} className="sm:col-span-2"><input required maxLength={180} className="input mt-2" value={form.title} onChange={update('title')} placeholder={language === 'km' ? 'ឧ. English Speaking 01' : 'e.g. English Speaking 01'} /></Field><Field label={copy.languageLabel}><select className="input mt-2" value={form.language} onChange={update('language')}><option value="en">English</option><option value="km">ខ្មែរ</option><option value="zh">中文</option><option value="ko">한국어</option></select></Field><Field label={copy.categoryLabel}><input className="input mt-2" value={form.category} onChange={update('category')} placeholder="language" /></Field><Field label={copy.priceLabel}><div className="mt-2 flex gap-2"><input required min="0.01" step="0.01" type="number" className="input" value={form.price} onChange={update('price')} /><select className="input w-28 shrink-0" value={form.currency} onChange={update('currency')}><option>USD</option><option>KHR</option></select></div></Field><Field label={copy.statusLabel}><select className="input mt-2" value={form.status} onChange={update('status')}><option value="DRAFT">{copy.draft}</option><option value="PUBLISHED">{copy.published}</option></select></Field><Field label={copy.descriptionLabel} className="sm:col-span-2"><textarea className="input mt-2 min-h-28 resize-y" value={form.description} onChange={update('description')} placeholder={language === 'km' ? 'សរសេរអ្វីដែលសិស្សនឹងរៀន...' : 'Explain what the student will learn...'} /></Field><Field label={copy.coverLabel} className="sm:col-span-2"><input ref={coverInputRef} type="file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp" className="mt-2 block w-full cursor-pointer rounded-xl border border-dashed border-[#8de4ca] bg-[#effcf7] px-4 py-3 text-sm font-semibold text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#10243f] file:px-3 file:py-2 file:text-xs file:font-extrabold file:text-white dark:bg-emerald-950/20 dark:text-slate-200" onChange={(event) => setForm((current) => ({ ...current, cover: event.target.files?.[0] || null }))} />{editing && <span className="mt-2 block text-xs font-semibold text-slate-400">{editing.coverUrl ? 'Choose a new image to replace the current cover.' : 'Add a cover image for this lesson.'}</span>}<span className="mt-1 block text-xs text-slate-400">{form.cover?.name || (editing?.coverUrl ? 'Current cover is already uploaded' : 'Optional cover image')} · {copy.coverHint}</span></Field><Field label={copy.fileLabel} className="sm:col-span-2"><input ref={fileInputRef} required={!editing} type="file" accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v" className="mt-2 block w-full cursor-pointer rounded-xl border border-dashed border-[#8de4ca] bg-[#effcf7] px-4 py-3 text-sm font-semibold text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#10243f] file:px-3 file:py-2 file:text-xs file:font-extrabold file:text-white dark:bg-emerald-950/20 dark:text-slate-200" onChange={(event) => setForm((current) => ({ ...current, file: event.target.files?.[0] || null }))} />{editing && <span className="mt-2 block text-xs font-semibold text-slate-400">{copy.replaceHint}</span>}<span className="mt-1 block text-xs text-slate-400">{form.file?.name || (editing ? editing.originalName : copy.noFile)} · {copy.videoHint}</span></Field></div><div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-4 dark:border-slate-700 sm:flex-row sm:justify-end"><button type="button" onClick={close} disabled={busy} className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-extrabold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200">{copy.cancel}</button><button type="submit" disabled={busy} className="rounded-xl bg-[#229ed9] px-5 py-3 text-sm font-extrabold text-white transition hover:bg-[#168dcc] disabled:cursor-wait disabled:opacity-60">{busy ? (language === 'km' ? 'កំពុងរក្សាទុក...' : 'Saving...') : copy.save}</button></div></form></Modal>
  </div>;
}
