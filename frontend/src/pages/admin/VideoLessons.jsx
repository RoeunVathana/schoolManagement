import { useCallback, useEffect, useRef, useState } from 'react';
import api, { unwrap } from '../../api/axios';
import Header from '../../components/Header';
import Loading from '../../components/Loading';
import Modal from '../../components/Modal';
import { useConfirmDialog } from '../../context/ConfirmContext';
import { useLanguage } from '../../context/LanguageContext';

const emptyForm = { title: '', description: '', language: 'en', category: 'language', price: '1.00', currency: 'USD', status: 'DRAFT', file: null, previewFile: null, cover: null, partFiles: [], partReplacements: {} };
const API_ORIGIN = import.meta.env.VITE_API_URL || 'http://localhost:3001';
const MAX_VIDEO_SIZE_BYTES = 500 * 1024 * 1024;
const MAX_PREVIEW_SIZE_BYTES = 100 * 1024 * 1024;
const MAX_EXTRA_PARTS = 10;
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
  const previewInputRef = useRef(null);
  const coverInputRef = useRef(null);
  const copy = language === 'km' ? {
    eyebrow: 'វីដេអូមេរៀនភាសា', title: 'ហាងវីដេអូមេរៀន', description: 'បង្ហោះឈុតសាកល្បងខ្លី ដើម្បីឲ្យសិស្សអាចមើលមុនពេលទិញវីដេអូពេញ។', create: 'បន្ថែមវីដេអូ', edit: 'កែប្រែ', empty: 'មិនទាន់មានវីដេអូមេរៀនទេ។', titleLabel: 'ចំណងជើង', descriptionLabel: 'ការពិពណ៌នា', languageLabel: 'ភាសា', categoryLabel: 'ប្រភេទ', priceLabel: 'តម្លៃ', statusLabel: 'ស្ថានភាព', coverLabel: 'រូបភាពគម្រប', fileLabel: 'វីដេអូផ្នែកទី ១', partsLabel: 'វីដេអូផ្នែកបន្ថែម (ផ្នែកទី ២ ឡើងទៅ)', partsHint: 'អាចជ្រើសបានរហូតដល់ ១០ ផ្នែក។ សរុបទំហំមិនលើស 500MB ក្នុងមួយដង។', savedPartsLabel: 'ផ្នែកមេរៀនដែលបានរក្សាទុក', noExtraParts: 'បច្ចុប្បន្នមានតែផ្នែកទី ១ ប៉ុណ្ណោះ។ សូមបន្ថែមផ្នែកទី ២ ខាងលើ ដើម្បីបង្កើតផ្នែកបន្ថែម។', partsManageHint: 'អាចជ្រើសប្ដូរវីដេអូ ឬលុបផ្នែកដែលមានខាងក្រោម។ អាចជ្រើសប្ដូរច្រើនផ្នែក ហើយរក្សាទុកជាមួយគ្នា។', replacePart: 'ប្ដូរវីដេអូ', replacementQueued: 'រួចរាល់សម្រាប់រក្សាទុក', removePart: 'លុបផ្នែក', partSizeError: 'វីដេអូបន្ថែមមួយឯកសារមិនអាចលើស 500MB ហើយសរុបក្នុងមួយដងមិនអាចលើស 500MB។', previewFileLabel: 'វីដេអូឈុតសាកល្បងឥតគិតថ្លៃ', previewHint: 'បង្ហោះឈុតខ្លីឲ្យសិស្សមើលមុនពេលទិញ · អតិបរមា 100MB', previewAvailable: 'មានឈុតសាកល្បង', previewMissing: 'មិនទាន់បង្ហោះឈុតសាកល្បង', removePreview: 'លុបឈុតសាកល្បង', previewReplaced: 'បានធ្វើបច្ចុប្បន្នភាពឈុតសាកល្បង', previewRemoved: 'បានលុបឈុតសាកល្បង', save: 'រក្សាទុក', cancel: 'បោះបង់', draft: 'ព្រាង', published: 'បានផ្សព្វផ្សាយ', createTitle: 'បង្កើតវីដេអូមេរៀន', editTitle: 'កែប្រែវីដេអូមេរៀន', replaceHint: 'ជ្រើសឯកសារថ្មី ដើម្បីជំនួសវីដេអូចាស់', coverHint: 'PNG, JPG ឬ WEBP · អតិបរមា 50MB', deleteConfirm: 'លុបវីដេអូមេរៀននេះឬ?', videoHint: 'MP4, WEBM, MOV ឬ M4V · អតិបរមា 500MB', previewSizeError: 'វីដេអូសាកល្បងត្រូវតែមានទំហំមិនលើស 100MB។', noFile: 'ជ្រើសវីដេអូ'
  } : {
    eyebrow: 'LANGUAGE VIDEO LESSONS', title: 'Video lesson store', description: 'Upload a short trailer so students can preview a lesson before buying the full video.', create: 'Add video lesson', edit: 'Edit', empty: 'No video lessons yet.', titleLabel: 'Title', descriptionLabel: 'Description', languageLabel: 'Language', categoryLabel: 'Category', priceLabel: 'Price', statusLabel: 'Status', coverLabel: 'Cover image', fileLabel: 'Part 1 video', partsLabel: 'Additional lesson parts', partsHint: 'Choose up to 10 more videos. The combined size per save must be 500 MB or less.', savedPartsLabel: 'Saved lesson parts', noExtraParts: 'Only Part 1 is saved. Add Part 2 above to create more lesson parts.', partsManageHint: 'Choose Replace video or Remove part below. You can queue replacements for several parts and save them together.', replacePart: 'Replace video', replacementQueued: 'Ready to save', removePart: 'Remove part', partSizeError: 'Each video must be 500 MB or smaller, and the combined upload must be 500 MB or smaller.', previewFileLabel: 'Free trailer video', previewHint: 'Upload a short trailer students can watch before buying · up to 100 MB', previewAvailable: 'Trailer ready', previewMissing: 'Trailer not uploaded', removePreview: 'Remove trailer', previewReplaced: 'Trailer updated', previewRemoved: 'Trailer removed', save: 'Save lesson', cancel: 'Cancel', draft: 'Draft', published: 'Published', createTitle: 'Create video lesson', editTitle: 'Edit video lesson', replaceHint: 'Choose a new file to replace the current video', coverHint: 'PNG, JPG or WEBP · up to 50MB', deleteConfirm: 'Delete this video lesson?', videoHint: 'MP4, WEBM, MOV or M4V · up to 500MB', previewSizeError: 'The preview video must be 100 MB or smaller.', noFile: 'Choose video'
  };
  const trailerCopy = language === 'km'
    ? { upload: 'បង្ហោះឈុតសាកល្បងឥឡូវនេះ', uploading: 'កំពុងបង្ហោះឈុតសាកល្បង...', createHint: 'ពេលបង្កើតមេរៀន ឈុតសាកល្បងនឹងបង្ហោះជាមួយពេលចុចរក្សាទុក។', current: 'ឈុតសាកល្បងដែលបានរក្សាទុក' }
    : { upload: 'Upload trailer now', uploading: 'Uploading trailer...', createHint: 'For a new lesson, the trailer uploads when you save the lesson.', current: 'Saved free trailer' };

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
  const close = (force = false) => { if (busy && !force) return; setOpen(false); setEditing(null); setForm(emptyForm); if (fileInputRef.current) fileInputRef.current.value = ''; if (previewInputRef.current) previewInputRef.current.value = ''; if (coverInputRef.current) coverInputRef.current.value = ''; };
  const openCreate = () => { setEditing(null); setForm(emptyForm); setError(''); setOpen(true); };
  const openEdit = (lesson) => { setEditing(lesson); setForm({ title: lesson.title || '', description: lesson.description || '', language: lesson.language || 'en', category: lesson.category || 'language', price: String(lesson.price || '1.00'), currency: lesson.currency || 'USD', status: lesson.status || 'DRAFT', file: null, previewFile: null, cover: null, partFiles: [], partReplacements: {} }); setError(''); setOpen(true); };
  const update = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    if (!editing && !form.file) { setError(language === 'km' ? 'សូមជ្រើសវីដេអូ។' : 'Please choose a video file.'); return; }
    if (form.file && form.file.size > MAX_VIDEO_SIZE_BYTES) {
      setError(language === 'km' ? 'វីដេអូត្រូវតែមានទំហំមិនលើស 500MB។' : 'Video must be 500 MB or smaller.');
      return;
    }
    if (form.partFiles.length > MAX_EXTRA_PARTS || form.partFiles.some((file) => file.size > MAX_VIDEO_SIZE_BYTES) || form.partFiles.reduce((total, file) => total + file.size, 0) > MAX_VIDEO_SIZE_BYTES) {
      setError(copy.partSizeError);
      return;
    }
    if (Object.values(form.partReplacements).some((file) => file.size > MAX_VIDEO_SIZE_BYTES)) { setError(copy.partSizeError); return; }
    if (form.previewFile && form.previewFile.size > MAX_PREVIEW_SIZE_BYTES) { setError(copy.previewSizeError); return; }
    setBusy(true); setError('');
    let newlyCreatedLesson = null;
    try {
      const payload = { title: form.title, description: form.description, language: form.language, category: form.category, price: form.price, currency: form.currency, status: form.status };
      let lessonId = editing?.id;
      if (editing) {
        await api.patch(`/video-lessons/admin/${editing.id}`, payload);
        if (form.file) { const fileData = new FormData(); fileData.append('file', form.file); await api.post(`/video-lessons/admin/${editing.id}/file`, fileData, { timeout: 0 }); }
        if (form.cover) { const coverData = new FormData(); coverData.append('cover', form.cover); await api.post(`/video-lessons/admin/${editing.id}/cover`, coverData, { timeout: 0 }); }
      } else {
        const data = new FormData(); Object.entries(payload).forEach(([key, value]) => data.append(key, String(value ?? ''))); data.append('file', form.file); if (form.cover) data.append('cover', form.cover); newlyCreatedLesson = unwrap(await api.post('/video-lessons/admin', data, { timeout: 0 })); lessonId = newlyCreatedLesson?.id;
      }
      if (form.previewFile && lessonId) { const previewData = new FormData(); previewData.append('preview', form.previewFile); await api.post(`/video-lessons/admin/${lessonId}/preview`, previewData, { timeout: 0 }); }
      for (const [partId, file] of Object.entries(form.partReplacements)) {
        const replacementData = new FormData(); replacementData.append('file', file);
        await api.post(`/video-lessons/admin/${lessonId}/parts/${partId}/file`, replacementData, { timeout: 0 });
      }
      if (form.partFiles.length && lessonId) {
        const partsData = new FormData();
        form.partFiles.forEach((file) => partsData.append('files', file));
        await api.post(`/video-lessons/admin/${lessonId}/parts`, partsData, { timeout: 0 });
      }
      close(true); await load();
    } catch (requestError) {
      if (newlyCreatedLesson) setEditing(newlyCreatedLesson);
      await load();
      setError(newlyCreatedLesson && form.partFiles.length
        ? (language === 'km' ? 'បានបង្កើតមេរៀន ប៉ុន្តែមិនអាចបង្ហោះផ្នែកបន្ថែមបានទេ។ សូមសាកល្បងម្ដងទៀត។' : 'Lesson saved, but the additional parts could not be uploaded. Please try again.')
        : newlyCreatedLesson && form.previewFile
        ? (language === 'km' ? 'បានបង្កើតមេរៀន ប៉ុន្តែមិនអាចបង្ហោះភាគសាកល្បងបានទេ។ សូមសាកល្បងបង្ហោះម្តងទៀត។' : 'Lesson saved, but the preview upload failed. Upload the preview episode again.')
        : (requestError.response?.data?.message || (language === 'km' ? 'មិនអាចរក្សាទុកបានទេ។' : 'Could not save this lesson.')));
    }
    finally { setBusy(false); }
  };

  const removePreview = async () => {
    if (!editing?.previewFileUrl || !(await ask(copy.removePreview + '?'))) return;
    setBusy(true); setError('');
    try {
      const updated = unwrap(await api.delete(`/video-lessons/admin/${editing.id}/preview`));
      setEditing((current) => current ? { ...current, ...updated } : current);
      setForm((current) => ({ ...current, previewFile: null }));
      if (previewInputRef.current) previewInputRef.current.value = '';
      await load();
    } catch (requestError) { setError(requestError.response?.data?.message || 'Could not remove the preview episode.'); }
    finally { setBusy(false); }
  };

  const syncLesson = (updated) => {
    setEditing((current) => current?.id === updated.id ? { ...current, ...updated } : current);
    setLessons((current) => current.map((lesson) => lesson.id === updated.id ? { ...lesson, ...updated } : lesson));
  };

  const uploadPreview = async () => {
    if (!editing?.id || !form.previewFile) return;
    if (form.previewFile.size > MAX_PREVIEW_SIZE_BYTES) { setError(copy.previewSizeError); return; }
    setBusy(true); setError('');
    try {
      const previewData = new FormData();
      previewData.append('preview', form.previewFile);
      const updated = unwrap(await api.post(`/video-lessons/admin/${editing.id}/preview`, previewData, { timeout: 0 }));
      syncLesson(updated);
      setForm((current) => ({ ...current, previewFile: null }));
      if (previewInputRef.current) previewInputRef.current.value = '';
    } catch (requestError) {
      setError(requestError.response?.data?.message || (language === 'km' ? 'មិនអាចបង្ហោះឈុតសាកល្បងបានទេ។ សូមពិនិត្យទំហំឯកសារ និងសាកល្បងម្ដងទៀត។' : 'Could not upload the trailer. Check the file size and try again.'));
    } finally { setBusy(false); }
  };

  const queuePartReplacement = (part, file) => {
    if (!file) return;
    if (file.size > MAX_VIDEO_SIZE_BYTES) { setError(copy.partSizeError); return; }
    setError('');
    setForm((current) => ({ ...current, partReplacements: { ...current.partReplacements, [part.id]: file } }));
  };

  const removePart = async (part) => {
    if (!(await ask(`${copy.removePart}? ${part.title}`))) return;
    setBusy(true); setError('');
    try {
      syncLesson(unwrap(await api.delete(`/video-lessons/admin/${editing.id}/parts/${part.id}`)));
      setForm((current) => { const partReplacements = { ...current.partReplacements }; delete partReplacements[part.id]; return { ...current, partReplacements }; });
    }
    catch (requestError) { setError(requestError.response?.data?.message || (language === 'km' ? 'មិនអាចលុបផ្នែកនេះបានទេ។' : 'Could not remove this part.')); }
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
    {loading ? <Loading label={language === 'km' ? 'កំពុងផ្ទុកវីដេអូ...' : 'Loading video lessons...'} /> : lessons.length === 0 ? <div className="rounded-[1.6rem] border border-dashed border-[#8de4ca] bg-white/75 px-6 py-16 text-center shadow-sm dark:border-emerald-800 dark:bg-[#111c30]/70"><div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#10243f] text-3xl text-white">▶</div><h2 className="mt-5 text-xl font-extrabold text-ink dark:text-white">{copy.empty}</h2><button type="button" onClick={openCreate} className="mt-5 rounded-xl bg-[#229ed9] px-5 py-3 text-sm font-extrabold text-white">+ {copy.create}</button></div> : <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{lessons.map((lesson) => <article key={lesson.id} className="overflow-hidden rounded-[1.5rem] border border-slate-200/80 bg-white shadow-[0_14px_35px_rgba(16,36,63,.08)] dark:border-slate-700 dark:bg-[#111c30]"><div className="relative aspect-video overflow-hidden bg-[#10243f]">{lesson.coverUrl ? <img src={mediaUrl(lesson.coverUrl)} alt="" className="h-full w-full object-cover" /> : <video src={mediaUrl(lesson.fileUrl)} className="h-full w-full object-cover opacity-70" preload="metadata" muted />}<div className="absolute inset-0 flex items-center justify-center"><span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/90 text-xl text-[#10243f] shadow-xl">▶</span></div><span className={`absolute left-4 top-4 rounded-full px-3 py-1.5 text-[10px] font-black uppercase tracking-[.14em] ${lesson.status === 'PUBLISHED' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>{lesson.status === 'PUBLISHED' ? copy.published : copy.draft}</span></div><div className="p-5"><div className="flex items-start justify-between gap-3"><h2 className="min-w-0 text-lg font-extrabold leading-tight text-ink dark:text-white">{lesson.title}</h2><span className="shrink-0 rounded-full bg-[#effcf7] px-2.5 py-1 text-xs font-black text-[#17624e] dark:bg-emerald-950/40 dark:text-emerald-200">{lesson.price} {lesson.currency}</span></div><div className="mt-3 flex flex-wrap gap-2 text-[11px] font-bold text-slate-500 dark:text-slate-300"><span className="rounded-full bg-slate-100 px-2.5 py-1 dark:bg-slate-800">{lesson.language.toUpperCase()}</span><span className="rounded-full bg-slate-100 px-2.5 py-1 dark:bg-slate-800">{formatSize(lesson.fileSize)}</span><span className="rounded-full bg-sky-50 px-2.5 py-1 text-sky-700 dark:bg-sky-950/40 dark:text-sky-200">{lesson.partCount || 1} {language === 'km' ? 'ផ្នែក' : 'parts'}</span>{lesson.previewFileUrl ? <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-200">{copy.previewAvailable}</span> : <span className="rounded-full bg-amber-50 px-2.5 py-1 text-amber-700 dark:bg-amber-950/30 dark:text-amber-200">{copy.previewMissing}</span>}</div><p className="mt-3 line-clamp-2 min-h-10 text-sm leading-5 text-slate-500 dark:text-slate-300">{lesson.description || '—'}</p><div className="mt-5 grid grid-cols-2 gap-2"><button type="button" onClick={() => openEdit(lesson)} className="rounded-xl bg-[#10243f] px-3 py-2.5 text-xs font-extrabold text-white transition hover:bg-[#1c4e6b]">{copy.edit}</button><button type="button" onClick={() => remove(lesson)} className="rounded-xl border border-rose-200 px-3 py-2.5 text-xs font-extrabold text-rose-600 transition hover:bg-rose-50 dark:border-rose-900/70 dark:text-rose-300">{language === 'km' ? 'លុប' : 'Delete'}</button></div></div></article>)}</div>}
    <Modal open={open} title={editing ? copy.editTitle : copy.createTitle} onClose={close}><form onSubmit={submit} className="space-y-5"><div className="grid gap-4 sm:grid-cols-2"><Field label={copy.titleLabel} className="sm:col-span-2"><input required maxLength={180} className="input mt-2" value={form.title} onChange={update('title')} placeholder={language === 'km' ? 'ឧ. English Speaking 01' : 'e.g. English Speaking 01'} /></Field><Field label={copy.languageLabel}><select className="input mt-2" value={form.language} onChange={update('language')}><option value="en">English</option><option value="km">ខ្មែរ</option><option value="zh">中文</option><option value="ko">한국어</option></select></Field><Field label={copy.categoryLabel}><input className="input mt-2" value={form.category} onChange={update('category')} placeholder="language" /></Field><Field label={copy.priceLabel}><div className="mt-2 flex gap-2"><input required min="0.01" step="0.01" type="number" className="input" value={form.price} onChange={update('price')} /><select className="input w-28 shrink-0" value={form.currency} onChange={update('currency')}><option>USD</option><option>KHR</option></select></div></Field><Field label={copy.statusLabel}><select className="input mt-2" value={form.status} onChange={update('status')}><option value="DRAFT">{copy.draft}</option><option value="PUBLISHED">{copy.published}</option></select></Field><Field label={copy.descriptionLabel} className="sm:col-span-2"><textarea className="input mt-2 min-h-28 resize-y" value={form.description} onChange={update('description')} placeholder={language === 'km' ? 'សរសេរអ្វីដែលសិស្សនឹងរៀន...' : 'Explain what the student will learn...'} /></Field><Field label={copy.coverLabel} className="sm:col-span-2"><input ref={coverInputRef} type="file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp" className="mt-2 block w-full cursor-pointer rounded-xl border border-dashed border-[#8de4ca] bg-[#effcf7] px-4 py-3 text-sm font-semibold text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#10243f] file:px-3 file:py-2 file:text-xs file:font-extrabold file:text-white dark:bg-emerald-950/20 dark:text-slate-200" onChange={(event) => setForm((current) => ({ ...current, cover: event.target.files?.[0] || null }))} />{editing && <span className="mt-2 block text-xs font-semibold text-slate-400">{editing.coverUrl ? 'Choose a new image to replace the current cover.' : 'Add a cover image for this lesson.'}</span>}<span className="mt-1 block text-xs text-slate-400">{form.cover?.name || (editing?.coverUrl ? 'Current cover is already uploaded' : 'Optional cover image')} · {copy.coverHint}</span></Field><Field label={copy.fileLabel} className="sm:col-span-2"><input ref={fileInputRef} required={!editing} type="file" accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v" className="mt-2 block w-full cursor-pointer rounded-xl border border-dashed border-[#8de4ca] bg-[#effcf7] px-4 py-3 text-sm font-semibold text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#10243f] file:px-3 file:py-2 file:text-xs file:font-extrabold file:text-white dark:bg-emerald-950/20 dark:text-slate-200" onChange={(event) => setForm((current) => ({ ...current, file: event.target.files?.[0] || null }))} />{editing && <span className="mt-2 block text-xs font-semibold text-slate-400">{copy.replaceHint}</span>}<span className="mt-1 block text-xs text-slate-400">{form.file?.name || (editing ? editing.originalName : copy.noFile)} · {copy.videoHint}</span></Field><Field label={copy.previewFileLabel} className="sm:col-span-2"><input ref={previewInputRef} type="file" disabled={busy} accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v" className="mt-2 block w-full cursor-pointer rounded-xl border border-dashed border-[#8de4ca] bg-[#effcf7] px-4 py-3 text-sm font-semibold text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#10243f] file:px-3 file:py-2 file:text-xs file:font-extrabold file:text-white dark:bg-emerald-950/20 dark:text-slate-200" onChange={(event) => setForm((current) => ({ ...current, previewFile: event.target.files?.[0] || null }))} />{editing?.previewFileUrl && <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200"><span>{copy.previewAvailable}</span><button type="button" onClick={removePreview} disabled={busy} className="rounded-lg border border-rose-200 px-2.5 py-1.5 text-[11px] font-extrabold text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:border-rose-900/60 dark:text-rose-300">{copy.removePreview}</button></div>}{editing?.previewFileUrl && <div className="mt-3"><span className="block text-xs font-extrabold text-slate-600 dark:text-slate-300">{trailerCopy.current}</span><video controls playsInline preload="metadata" className="mt-2 max-h-64 w-full rounded-xl bg-black" src={mediaUrl(editing.previewFileUrl)} /></div>}{editing && form.previewFile && <button type="button" onClick={uploadPreview} disabled={busy} className="mt-3 inline-flex min-h-11 items-center justify-center rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-extrabold text-white transition hover:bg-emerald-700 disabled:cursor-wait disabled:opacity-60">{busy ? trailerCopy.uploading : trailerCopy.upload}</button>}{!editing && <span className="mt-2 block text-xs leading-5 text-slate-500 dark:text-slate-400">{trailerCopy.createHint}</span>}<span className="mt-1 block text-xs text-slate-400">{form.previewFile?.name || (editing?.previewFileUrl ? copy.previewAvailable : (language === 'km' ? 'ភាគសាកល្បងមិនចាំបាច់ទេ' : 'Optional preview episode'))} · {copy.previewHint}</span></Field><Field label={copy.partsLabel} className="sm:col-span-2"><input type="file" multiple accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v" className="mt-2 block w-full cursor-pointer rounded-xl border border-dashed border-[#8de4ca] bg-[#effcf7] px-4 py-3 text-sm font-semibold text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#10243f] file:px-3 file:py-2 file:text-xs file:font-extrabold file:text-white dark:bg-emerald-950/20 dark:text-slate-200" onChange={(event) => setForm((current) => ({ ...current, partFiles: Array.from(event.target.files || []) }))} /><span className="mt-1 block text-xs text-slate-400">{form.partFiles.length ? `${form.partFiles.length} video(s) selected · ${formatSize(form.partFiles.reduce((total, file) => total + file.size, 0))}` : copy.partsHint}</span></Field>{editing && <section className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 dark:border-slate-700 dark:bg-slate-900/50"><strong className="block text-sm text-ink dark:text-white">{copy.savedPartsLabel}</strong><p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-300">{editing.parts?.length > 1 ? copy.partsManageHint : copy.noExtraParts}</p></section>}{editing?.parts?.filter((part) => part.partNumber > 1).map((part) => <div key={part.id} className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 dark:border-slate-700 dark:bg-slate-900/50"><div className="min-w-0"><strong className="block text-sm text-ink dark:text-white">{part.title}</strong><span className="block truncate text-xs text-slate-500 dark:text-slate-300">{part.originalName} · {formatSize(part.fileSize)}</span>{form.partReplacements[part.id] && <span className="mt-1 block text-xs font-bold text-emerald-700 dark:text-emerald-300">{copy.replacementQueued}: {form.partReplacements[part.id].name}</span>}</div><div className="flex items-center gap-2"><label className="cursor-pointer rounded-lg border border-slate-200 px-3 py-2 text-xs font-extrabold text-slate-600 hover:bg-white dark:border-slate-700 dark:text-slate-200">{copy.replacePart}<input type="file" accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v" className="sr-only" disabled={busy} onChange={(event) => { queuePartReplacement(part, event.target.files?.[0]); event.target.value = ''; }} /></label><button type="button" onClick={() => removePart(part)} disabled={busy} className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-extrabold text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:border-rose-900/60 dark:text-rose-300">{copy.removePart}</button></div></div>)}</div><div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-4 dark:border-slate-700 sm:flex-row sm:justify-end"><button type="button" onClick={close} disabled={busy} className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-extrabold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200">{copy.cancel}</button><button type="submit" disabled={busy} className="rounded-xl bg-[#229ed9] px-5 py-3 text-sm font-extrabold text-white transition hover:bg-[#168dcc] disabled:cursor-wait disabled:opacity-60">{busy ? (language === 'km' ? 'កំពុងរក្សាទុក...' : 'Saving...') : copy.save}</button></div></form></Modal>
  </div>;
}
