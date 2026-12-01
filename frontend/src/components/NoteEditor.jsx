import { useState } from 'react';
import Modal from './Modal';

export default function NoteEditor({ value, onChange, disabled = false, t }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value || '');
  const hasNote = Boolean(String(value || '').trim());

  const openEditor = () => {
    setDraft(value || '');
    setOpen(true);
  };

  const save = () => {
    onChange(draft.slice(0, 500));
    setOpen(false);
  };

  return <>
    <button
      type="button"
      disabled={disabled}
      onClick={openEditor}
      className="inline-flex min-w-[8rem] items-center justify-center rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-extrabold text-[#176d8b] transition hover:border-[#229ed9] hover:bg-sky-100 focus:outline-none focus:ring-4 focus:ring-sky-200 disabled:cursor-not-allowed disabled:opacity-50 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200 dark:hover:bg-sky-900/60"
    >
      {hasNote ? t('editNote') : t('addNote')}
    </button>
    <Modal open={open} title={hasNote ? t('editNote') : t('addNote')} onClose={() => setOpen(false)}>
      <label className="block text-sm font-extrabold text-ink dark:text-white">
        <span>{t('noteOptional')}</span>
        <textarea
          autoFocus
          rows={6}
          maxLength={500}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          className="input mt-2 min-h-[9rem] w-full resize-y text-sm leading-6"
          placeholder={t('noteOptional')}
        />
      </label>
      <div className="mt-1 text-right text-xs font-semibold text-slate-400">{draft.length}/500</div>
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" onClick={() => setOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-extrabold text-slate-600 transition hover:bg-slate-50 focus:outline-none focus:ring-4 focus:ring-navy/10 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">{t('cancel')}</button>
        <button type="button" onClick={save} className="rounded-xl bg-navy px-4 py-2.5 text-sm font-extrabold text-white transition hover:bg-[#1b3b5d] focus:outline-none focus:ring-4 focus:ring-navy/15">{t('saveChanges')}</button>
      </div>
    </Modal>
  </>;
}
