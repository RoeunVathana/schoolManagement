import { useState } from 'react';
import Modal from './Modal';

export default function NotePreview({ note, t }) {
  const [open, setOpen] = useState(false);
  const value = String(note || '').trim();

  if (!value) return <span className="text-slate-400">-</span>;

  return <>
    <div className="flex min-w-0 max-w-[18rem] items-center gap-2">
      <span className="min-w-0 flex-1 truncate" title={value}>{value}</span>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="shrink-0 rounded-lg bg-sky-50 px-2.5 py-1.5 text-[11px] font-extrabold text-[#176d8b] transition hover:bg-sky-100 focus:outline-none focus:ring-4 focus:ring-sky-200 dark:bg-sky-950/40 dark:text-sky-200 dark:hover:bg-sky-900/60"
      >
        {t('viewDetails')}
      </button>
    </div>
    <Modal open={open} title={t('noteOptional')} onClose={() => setOpen(false)}>
      <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 text-sm leading-7 text-slate-700 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200">
        <p className="whitespace-pre-wrap break-words">{value}</p>
      </div>
      <div className="mt-5 flex justify-end">
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded-xl bg-navy px-4 py-2.5 text-sm font-extrabold text-white transition hover:bg-[#1b3b5d] focus:outline-none focus:ring-4 focus:ring-navy/15"
        >
          {t('close')}
        </button>
      </div>
    </Modal>
  </>;
}
