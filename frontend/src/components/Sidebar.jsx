import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../context/LanguageContext';
import BrandLogo from './BrandLogo';
import UserAvatar from './UserAvatar';
import { useCommunityText } from '../context/communityTranslations';

const API_ORIGIN = import.meta.env.VITE_API_URL || 'http://localhost:3001';
const mediaUrl = (path) => path?.startsWith('http') ? path : `${API_ORIGIN}${path || ''}`;

export const dashboardLinks = {
  ADMIN: [['dashboard', '/admin/dashboard', 'dashboard'], ['profile', '/admin/profile', 'profile'], ['students', '/admin/students', 'students'], ['teachers', '/admin/teachers', 'teachers'], ['courses', '/admin/courses', 'courses'], ['templates', '/admin/templates', 'template'], ['businessManagement', '/admin/business', 'business'], ['courseMaterials', '/admin/materials', 'materials'], ['assignments', '/admin/assignments', 'assignments'], ['submissions', '/admin/submissions', 'submissions'], ['exams', '/admin/exams', 'exams'], ['certificates', '/admin/certificates', 'certificates'], ['users', '/admin/users', 'users'], ['contactMessages', '/admin/contact', 'contact'], ['groups', '/admin/community', 'groups'], ['telegramSettings', '/admin/telegram-settings', 'telegram'], ['mailSettings', '/admin/mail-settings', 'mail'], ['bakongSettings', '/admin/bakong-settings', 'bakong'], ['enrollments', '/admin/enrollments', 'enrollments'], ['schedules', '/admin/schedules', 'schedule'], ['attendance', '/admin/attendance', 'attendance'], ['teacherAttendanceManagement', '/admin/teacher-attendance', 'teacherAttendance'], ['announcements', '/admin/announcements', 'announcements']],
  TEACHER: [['dashboard', '/teacher/dashboard', 'dashboard'], ['profile', '/teacher/profile', 'profile'], ['friends', '/friends', 'friends'], ['groups', '/groups', 'groups'], ['message', '/chat', 'chat'], ['myCourses', '/teacher/courses', 'courses'], ['templates', '/teacher/templates', 'template'], ['courseMaterials', '/teacher/materials', 'materials'], ['certificates', '/teacher/certificates', 'certificates'], ['schedule', '/teacher/schedule', 'schedule'], ['assignments', '/teacher/assignments', 'assignments'], ['submissions', '/teacher/submissions', 'submissions'], ['attendance', '/teacher/attendance', 'attendance'], ['teacherAttendanceRecords', '/teacher/attendance-records', 'teacherAttendance'], ['exams', '/teacher/exams', 'exams'], ['announcements', '/teacher/announcements', 'announcements']],
  STUDENT: [['dashboard', '/student/dashboard', 'dashboard'], ['profile', '/student/profile', 'profile'], ['friends', '/friends', 'friends'], ['groups', '/groups', 'groups'], ['message', '/chat', 'chat'], ['myCourses', '/student/courses', 'courses'], ['templates', '/student/templates', 'template'], ['schedule', '/student/schedule', 'schedule'], ['homework', '/student/homework', 'homework'], ['grades', '/student/grades', 'grades'], ['attendance', '/student/attendance', 'attendance'], ['examResults', '/student/exams', 'exams'], ['certificates', '/student/certificates', 'certificates'], ['announcements', '/student/announcements', 'announcements']],
  CUSTOMER: [['dashboard', '/student/dashboard', 'dashboard'], ['profile', '/student/profile', 'profile'], ['friends', '/friends', 'friends'], ['groups', '/groups', 'groups'], ['message', '/chat', 'chat'], ['myCourses', '/student/courses', 'courses'], ['templates', '/student/templates', 'template'], ['schedule', '/student/schedule', 'schedule'], ['homework', '/student/homework', 'homework'], ['grades', '/student/grades', 'grades'], ['attendance', '/student/attendance', 'attendance'], ['examResults', '/student/exams', 'exams'], ['certificates', '/student/certificates', 'certificates'], ['announcements', '/student/announcements', 'announcements']],
};

dashboardLinks.ADMIN.splice(5, 0, ['curriculum', '/admin/curriculum', 'curriculum']);
dashboardLinks.ADMIN.splice(6, 0, ['videoLessons', '/admin/video-lessons', 'materials']);
dashboardLinks.ADMIN.splice(5, 0, ['learningPaths', '/admin/learning-paths', 'learningPath']);
dashboardLinks.STUDENT.splice(6, 0, ['learningPaths', '/student/learning-paths', 'courses']);
dashboardLinks.CUSTOMER.splice(6, 0, ['learningPaths', '/student/learning-paths', 'courses']);
dashboardLinks.STUDENT.splice(7, 0, ['achievements', '/student/achievements', 'exams']);
dashboardLinks.CUSTOMER.splice(7, 0, ['achievements', '/student/achievements', 'exams']);
dashboardLinks.TEACHER.splice(7, 0, ['teacherEarnings', '/teacher/earnings', 'bakong']);
for (const role of ['ADMIN', 'TEACHER', 'STUDENT', 'CUSTOMER']) dashboardLinks[role].push(['privacy', '/privacy', 'privacy']);

const iconPaths = {
  dashboard: ['M4 4h6v6H4z', 'M14 4h6v6h-6z', 'M4 14h6v6H4z', 'M14 14h6v6h-6z'],
  profile: ['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z', 'M4 21a8 8 0 0 1 16 0'],
  students: ['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z', 'M22 21v-2a4 4 0 0 0-3-3.87', 'M16 3.13a4 4 0 0 1 0 7.75'],
  teachers: ['M3 5.5 12 2l9 3.5-9 3.5L3 5.5Z', 'M6 8v5c0 2 2.7 4 6 4s6-2 6-4V8', 'M3 6v6'],
  courses: ['M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21V5.5Z', 'M4 5.5V21', 'M8 7h8', 'M8 11h7'],
  business: ['M4 19V5', 'M4 19h16', 'm7 15 3-4 3 2 5-7', 'M15 6h3v3'],
  curriculum: ['M4 4h16v16H4z', 'M8 8h2v2H8z', 'M14 9h3', 'M8 14h2v2H8z', 'M14 15h3'],
  learningPath: ['M6 4v5h6v6h6v5', 'M6 2.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z', 'M12 7.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z', 'M18 13.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z'],
  teacherAttendance: ['M4 5h16v16H4z', 'M8 3v4', 'M16 3v4', 'm8 13 2 2 5-5'],
  users: ['M12 3 20 6v5c0 5-3.4 8.1-8 10-4.6-1.9-8-5-8-10V6l8-3Z', 'm9 12 2 2 4-4'],
  privacy: ['M5 10h14v11H5z', 'M8 10V7a4 4 0 0 1 8 0v3', 'M12 14v3'],
  enrollments: ['M6 3h12v18H6z', 'M9 7h6', 'M9 11h6', 'M9 15h4'],
  schedule: ['M4 5h16v15H4z', 'M8 3v4', 'M16 3v4', 'M4 9h16'],
  attendance: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z', 'm8 12 2.5 2.5L16 9'],
  announcements: ['M3 11v2h4l5 4V7l-5 4H3Z', 'M16 9a4 4 0 0 1 0 6', 'M19 6a8 8 0 0 1 0 12'],
  assignments: ['M6 3h12v18H6z', 'm9 10 1.5 1.5L14 8', 'M9 15h6'],
  materials: ['M6 3h9l3 3v15H6z', 'M9 12h6', 'M9 16h4', 'M14 3v4h4'],
  certificates: ['M6 3h12v18H6z', 'M9 7h6', 'M9 11h6', 'M9 15h3', 'm14 15 1.5 1.5L18 14'],
  submissions: ['M12 16V4', 'm7 9 5-5 5 5', 'M5 20h14'],
  homework: ['M5 4h14v16H5z', 'M8 8h8', 'M8 12h8', 'm8 16 2 2 4-4'],
  grades: ['M4 19V5', 'M4 19h16', 'm7 15 3-4 3 2 4-6'],
  exams: ['M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z'],
  telegram: ['M21 4 3 11l7 2 2 7 3-6 6-10Z', 'm10 13 5-4'],
  mail: ['M3 6.5h18v11H3z', 'M3 7l9 6 9-6'],
  bakong: ['M12 3 20 7v5c0 4.7-3.2 7.7-8 9-4.8-1.3-8-4.3-8-9V7l8-4Z', 'm8.5 12 2.2 2.2 4.8-5'],
  friends: ['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8', 'M19 8v6', 'M22 11h-6'],
  chat: ['M20 11.5a7.5 7.5 0 0 1-8 7.5 8.6 8.6 0 0 1-3.3-.65L4 20l1.4-3.9A7.2 7.2 0 0 1 4.5 12 7.5 7.5 0 0 1 12 4.5a7.5 7.5 0 0 1 8 7Z', 'M8 12h.01', 'M12 12h.01', 'M16 12h.01'],
  groups: ['M4 7h16v13H4z', 'M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2', 'M4 12h16', 'M10 12v2h4v-2'],
  contact: ['M4 5h16v14H4z', 'M4 7l8 6 8-6'],
  template: ['M4 5h16v14H4z', 'M8 9h8', 'M8 13h5', 'M8 17h3'],
};

export function NavIcon({ name }) {
  return <span className="sidebar-icon shrink-0" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]">{iconPaths[name]?.map((path) => <path key={path} d={path} />)}</svg></span>;
}

export default function Sidebar({ open, onClose }) {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const communityText = useCommunityText();
  const workspaceLabel = user?.role === 'ADMIN' ? t('adminTools') : user?.role === 'TEACHER' ? t('teacherWorkspace') : t('studentSpace');
  const roleKey = { ADMIN: 'administrator', TEACHER: 'teacher', STUDENT: 'student', CUSTOMER: 'student' }[user?.role];
  const translatedRole = roleKey ? t(roleKey) : 'Account';
  const profilePath = user?.role === 'STUDENT' || user?.role === 'CUSTOMER' ? '/student/profile' : user?.role ? `/${user.role.toLowerCase()}/profile` : '/login';
  const communityProfilePath = user?.id ? `/profile/${user.id}` : profilePath;
  const initials = user?.fullName?.split(' ').filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'U';
  const visibleLinks = (dashboardLinks[user?.role] || []).filter(([, path], index, links) => links.findIndex(([, candidatePath]) => candidatePath === path) === index);

  return <aside id="dashboard-navigation" className={`${open ? 'translate-x-0' : '-translate-x-full'} sidebar-shell fixed inset-y-0 left-0 z-40 flex h-screen w-[min(20rem,88vw)] transform flex-col overflow-hidden px-4 py-5 text-white shadow-2xl transition-transform xl:w-72 xl:px-5 xl:py-6 xl:translate-x-0`}>
    <div className="mb-8 flex shrink-0 items-center justify-between">
      <Link to="/" onClick={onClose} aria-label="Go to CampusFlow home" className="flex min-w-0 items-center gap-3">
        <div className="sidebar-logo flex h-11 w-11 items-center justify-center overflow-hidden rounded-[1.1rem] border border-white/20 bg-gradient-to-br from-[#d9fff1] via-white to-[#dcecff] p-1.5 text-sm font-extrabold tracking-tight shadow-[0_10px_24px_rgba(0,0,0,.18)] ring-1 ring-white/10 transition duration-300 hover:scale-105 hover:rotate-2"><BrandLogo className="rounded-[.85rem]" /></div>
        <div>
          <div className="text-xl font-extrabold tracking-tight">Campus<span className="text-mint">Flow</span></div>
          <div className="mt-1 text-[10px] uppercase tracking-[.25em] text-slate-400">{t('learningSystem')}</div>
        </div>
      </Link>
      <button aria-label="Close menu" className="rounded-lg px-2 py-1 text-xl text-slate-300 transition hover:bg-white/10 hover:text-white xl:hidden" onClick={onClose}>&times;</button>
    </div>

    <NavLink to={communityProfilePath} onClick={onClose} aria-label="Open my community profile" className="group sidebar-profile mb-6 flex shrink-0 items-center gap-3 rounded-2xl p-3 transition-all duration-200">
      <UserAvatar person={user} size="sidebar" className="ring-1 ring-white/10" />
      <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-white">{user?.fullName || 'User'}</p><p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[.16em] text-slate-400">{translatedRole}</p></div>
      <span className="text-lg text-slate-500 transition group-hover:text-mint">›</span>
    </NavLink>

    <div className="mb-3 shrink-0 px-3 text-[10px] font-bold uppercase tracking-[.22em] text-slate-500">{workspaceLabel}</div>
    <nav className="sidebar-scrollbar min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
      {visibleLinks.map(([label, path, icon]) => <NavLink key={path} onClick={onClose} to={label === 'profile' && (user?.role === 'STUDENT' || user?.role === 'CUSTOMER') ? profilePath : path} className={({ isActive }) => `sidebar-link group relative flex items-center gap-3 rounded-xl px-4 py-3 text-sm transition-all duration-200 ${isActive ? 'sidebar-link-active' : ''}`}><NavIcon name={icon} /><span>{label === 'groups' ? communityText.groups : label === 'contactMessages' ? (language === 'km' ? 'សារទំនាក់ទំនង' : 'Contact messages') : label === 'templates' ? (language === 'km' ? 'គំរូ UI' : 'Templates') : t(label)}</span></NavLink>)}
    </nav>

    <div className="sidebar-note mt-5 shrink-0 rounded-2xl p-4 text-xs leading-5 text-slate-300"><span className="mb-2 block h-1 w-8 rounded-full bg-coral" />{t('sidebarNote')}</div>
  </aside>;
}
