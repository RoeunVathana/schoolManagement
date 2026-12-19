import { Link } from 'react-router-dom';
import Header from '../../components/Header';
import TeacherStudentAttendanceWorkspace from '../../components/TeacherStudentAttendanceWorkspace';
import { useLanguage } from '../../context/LanguageContext';

export default function Attendance() {
  const { language } = useLanguage();
  const khmer = language === 'km';

  return <>
    <Header
      eyebrow="adminTools"
      title={khmer ? 'គ្រប់គ្រងវត្តមានថ្នាក់' : 'Class attendance management'}
      description={khmer ? 'គ្រប់គ្រងថ្នាក់ សិស្ស វត្តមាន និងប្រវត្តិវត្តមានទាំងអស់ពីកន្លែងតែមួយ។' : 'Manage every class, student roster, daily register and attendance history from one workspace.'}
      action={<Link to="/admin/teacher-attendance" className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#8de4ca] bg-[#effcf7] px-4 py-3 text-sm font-bold text-[#176d8b] shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:bg-emerald-950/30 dark:text-[#a5f1dc]">{khmer ? 'វត្តមានការងារគ្រូ' : 'Teacher work attendance'}</Link>}
    />
    <TeacherStudentAttendanceWorkspace />
  </>;
}
