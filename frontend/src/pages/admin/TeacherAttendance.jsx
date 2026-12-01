import { Link } from 'react-router-dom';
import Header from '../../components/Header';
import TeacherAttendancePanel from '../../components/TeacherAttendancePanel';
import { useLanguage } from '../../context/LanguageContext';

export default function TeacherAttendance() {
  const { t } = useLanguage();
  return <>
    <Header
      eyebrow="adminTools"
      title="teacherAttendanceManagement"
      description="teacherAttendanceManagementDescription"
      action={<Link to="/admin/teacher-attendance-records" className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#8de4ca] bg-[#effcf7] px-4 py-3 text-sm font-bold text-[#176d8b] shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:bg-emerald-950/30 dark:text-[#a5f1dc]">{t('teacherAttendanceRecords')}</Link>}
    />
    <TeacherAttendancePanel admin />
  </>;
}
