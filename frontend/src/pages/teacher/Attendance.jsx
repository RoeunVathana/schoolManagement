import { useState } from 'react';
import Header from '../../components/Header';
import TeacherAttendancePanel from '../../components/TeacherAttendancePanel';
import TeacherStudentAttendanceWorkspace from '../../components/TeacherStudentAttendanceWorkspace';
import { useLanguage } from '../../context/LanguageContext';

export default function Attendance() {
  const { language, t } = useLanguage();
  const [showTeacherTools, setShowTeacherTools] = useState(false);
  const teacherToolsLabel = language === 'km' ? 'វត្តមានការងាររបស់គ្រូ' : 'Teacher work attendance';
  const teacherToolsHint = language === 'km' ? 'ការចូល និងចេញការងារ Google Meet និងការកំណត់ Telegram' : 'Check-in, Google Meet and Telegram tools';

  return <>
    <Header eyebrow="teacherWorkspace" title={t('attendance')} description={t('teacherAttendanceDescription')} />
    <TeacherStudentAttendanceWorkspace />
    <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white/80 shadow-sm dark:border-slate-700 dark:bg-slate-900/60">
      <button type="button" onClick={() => setShowTeacherTools((current) => !current)} className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/60">
        <span><strong className="block text-sm font-black text-ink dark:text-white">{teacherToolsLabel}</strong><span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">{teacherToolsHint}</span></span>
        <span className="text-lg font-black text-slate-400" aria-hidden="true">{showTeacherTools ? '−' : '+'}</span>
      </button>
      {showTeacherTools && <div className="border-t border-slate-200 p-4 dark:border-slate-700 sm:p-6"><TeacherAttendancePanel /></div>}
    </section>
  </>;
}
