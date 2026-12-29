import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from '../components/ProtectedRoute';
import RoleRoute from '../components/RoleRoute';
import AdminLayout from '../layouts/AdminLayout';
import TeacherLayout from '../layouts/TeacherLayout';
import StudentLayout from '../layouts/StudentLayout';
import { useAuth } from '../hooks/useAuth';
import { roleHome } from '../utils/roles';
import AppShell from '../layouts/AppShell';
import PublicCommunityLayout from '../layouts/PublicCommunityLayout';
import Loading from '../components/Loading';

const Login = lazy(() => import('../pages/auth/Login'));
const Register = lazy(() => import('../pages/auth/Register'));
const ForgotPassword = lazy(() => import('../pages/auth/ForgotPassword'));
const AdminDashboard = lazy(() => import('../pages/admin/Dashboard'));
const Students = lazy(() => import('../pages/admin/Students'));
const Teachers = lazy(() => import('../pages/admin/Teachers'));
const Courses = lazy(() => import('../pages/admin/Courses'));
const AdminLearningPaths = lazy(() => import('../pages/admin/LearningPaths'));
const Users = lazy(() => import('../pages/admin/Users'));
const AdminSimple = lazy(() => import('../pages/admin/Simple'));
const AdminLearningManagement = lazy(() => import('../pages/admin/LearningManagement'));
const AdminVideoLessons = lazy(() => import('../pages/admin/VideoLessons'));
const AdminBusinessManagement = lazy(() => import('../pages/admin/BusinessManagement'));
const TeacherEarnings = lazy(() => import('../pages/teacher/Earnings'));
const AdminCurriculum = lazy(() => import('../pages/admin/Curriculum'));
const AdminTelegramSettings = lazy(() => import('../pages/admin/TelegramSettings'));
const AdminMailSettings = lazy(() => import('../pages/admin/MailSettings'));
const AdminBakongSettings = lazy(() => import('../pages/admin/BakongSettings'));
const AdminCertificates = lazy(() => import('../pages/admin/Certificates'));
const AdminTeacherAttendance = lazy(() => import('../pages/admin/TeacherAttendance'));
const AdminTeacherAttendanceRecords = lazy(() => import('../pages/admin/TeacherAttendanceRecords'));
const AdminAttendance = lazy(() => import('../pages/admin/Attendance'));
const AdminCommunity = lazy(() => import('../pages/admin/Community'));
const AdminContactMessages = lazy(() => import('../pages/admin/ContactMessages'));
const TeacherDashboard = lazy(() => import('../pages/teacher/Dashboard'));
const TeacherAttendance = lazy(() => import('../pages/teacher/Attendance'));
const TeacherAttendanceRecords = lazy(() => import('../pages/teacher/TeacherAttendanceRecords'));
const TeacherSimple = lazy(() => import('../pages/teacher/Simple'));
const TeacherCertificates = lazy(() => import('../pages/teacher/Certificates'));
const StudentDashboard = lazy(() => import('../pages/student/Dashboard'));
const StudentLearningPaths = lazy(() => import('../pages/student/LearningPaths'));
const StudentAchievements = lazy(() => import('../pages/student/Achievements'));
const StudentSimple = lazy(() => import('../pages/student/Simple'));
const StudentCertificates = lazy(() => import('../pages/student/Certificates'));
const Profile = lazy(() => import('../pages/profile/Profile'));
const Privacy = lazy(() => import('../pages/Privacy'));
const Storefront = lazy(() => import('../pages/storefront/Storefront'));
const BusinessStore = lazy(() => import('../pages/storefront/BusinessStore'));
const TemplateStore = lazy(() => import('../pages/storefront/TemplateStore'));
const VideoLessonStore = lazy(() => import('../pages/storefront/VideoLessonStore'));
const SubjectLibrary = lazy(() => import('../pages/storefront/SubjectLibrary'));
const CourseReader = lazy(() => import('../pages/course/CourseReader'));
const ProgrammingLab = lazy(() => import('../pages/lab/ProgrammingLab'));
const LabLibrary = lazy(() => import('../pages/lab/LabLibrary'));
const About = lazy(() => import('../pages/About'));
const Contact = lazy(() => import('../pages/Contact'));
const PublicProfile = lazy(() => import('../pages/community/PublicProfile'));
const Friends = lazy(() => import('../pages/community/Friends'));
const Chat = lazy(() => import('../pages/community/Chat'));
const CommunityLanding = lazy(() => import('../pages/community/CommunityLanding'));
const Groups = lazy(() => import('../pages/community/Groups'));
const PublicCommunityAccess = lazy(() => import('../pages/community/PublicCommunityAccess'));
const NotFound = lazy(() => import('../pages/NotFound'));

// DEV NOTE: Keep the public/protected boundary explicit. RoleRoute is the
// authorization boundary; page components should not be relied on to protect
// a route when a new dashboard page is added.
function Home() { const { user } = useAuth(); return <Navigate to={roleHome(user?.role)} replace />; }

export default function AppRoutes() {
  return <Suspense fallback={<Loading fullScreen label="Loading CampusFlow..." />}><Routes>
    <Route path="/login" element={<Login />} />
    <Route path="/login/admin" element={<Login />} />
    <Route path="/login/teacher" element={<Login />} />
    <Route path="/login/student" element={<Login />} />
    <Route path="/login/customer" element={<Login />} />
    <Route path="/register" element={<Register />} />
    <Route path="/forgot-password" element={<ForgotPassword />} />
    <Route path="/course/:slug" element={<CourseReader />} />
    <Route path="/lab" element={<ProgrammingLab />} />
    <Route path="/lab/library" element={<LabLibrary />} />
    <Route path="/subjects" element={<SubjectLibrary />} />
    {/* Academy is the course reader entry point. Keep this alias for existing bookmarks. */}
    <Route path="/academy" element={<Navigate to="/course/html" replace />} />
    <Route path="/courses" element={<Storefront />} />
    <Route path="/courses/:id" element={<Storefront />} />
    <Route path="/plans" element={<BusinessStore />} />
    <Route path="/templates" element={<TemplateStore />} />
    <Route path="/language-videos" element={<VideoLessonStore />} />
    <Route path="/about" element={<About />} />
    <Route path="/contact" element={<Contact />} />
    <Route path="/community" element={<CommunityLanding />} />
    <Route element={<PublicCommunityLayout />}>
      <Route path="/community/profile/:id" element={<PublicProfile />} />
      <Route path="/community/friends" element={<PublicCommunityAccess page="friends" />} />
      <Route path="/community/chat" element={<PublicCommunityAccess page="chat" />} />
      <Route path="/community/groups" element={<PublicCommunityAccess page="groups" />} />
    </Route>
    <Route path="/404" element={<NotFound />} />
    <Route path="/" element={<Storefront />} />
    <Route element={<ProtectedRoute />}>
      <Route path="dashboard" element={<Home />} />
      <Route element={<RoleRoute role="ADMIN" />}>
        <Route element={<AdminLayout />}>
          <Route path="admin/dashboard" element={<AdminDashboard />} />
          <Route path="admin/profile" element={<Profile />} />
          <Route path="admin/students" element={<Students />} />
          <Route path="admin/teachers" element={<Teachers />} />
          <Route path="admin/courses" element={<Courses />} />
          <Route path="admin/learning-paths" element={<AdminLearningPaths />} />
          <Route path="admin/business" element={<AdminBusinessManagement />} />
          <Route path="admin/curriculum" element={<AdminCurriculum />} />
          <Route path="admin/users" element={<Users />} />
          <Route path="admin/telegram-settings" element={<AdminTelegramSettings />} />
          <Route path="admin/mail-settings" element={<AdminMailSettings />} />
          <Route path="admin/bakong-settings" element={<AdminBakongSettings />} />
          <Route path="admin/certificates" element={<AdminCertificates />} />
          <Route path="admin/teacher-attendance" element={<AdminTeacherAttendance />} />
          <Route path="admin/teacher-attendance-records" element={<AdminTeacherAttendanceRecords />} />
          <Route path="admin/attendance" element={<AdminAttendance />} />
          <Route path="admin/community" element={<AdminCommunity />} />
          <Route path="admin/contact" element={<AdminContactMessages />} />
          <Route path="admin/materials" element={<AdminLearningManagement />} />
          <Route path="admin/video-lessons" element={<AdminVideoLessons />} />
          <Route path="admin/templates" element={<TemplateStore dashboardMode />} />
          <Route path="admin/assignments" element={<AdminLearningManagement />} />
          <Route path="admin/submissions" element={<AdminLearningManagement />} />
          <Route path="admin/exams" element={<AdminLearningManagement />} />
          <Route path="admin/:section" element={<AdminSimple />} />
        </Route>
      </Route>
      <Route element={<RoleRoute role="TEACHER" />}>
        <Route element={<TeacherLayout />}>
          <Route path="teacher/dashboard" element={<TeacherDashboard />} />
          <Route path="teacher/earnings" element={<TeacherEarnings />} />
          <Route path="teacher/profile" element={<Profile />} />
          <Route path="teacher/attendance" element={<TeacherAttendance />} />
          <Route path="teacher/attendance-records" element={<TeacherAttendanceRecords />} />
          <Route path="teacher/certificates" element={<TeacherCertificates />} />
          <Route path="teacher/templates" element={<TemplateStore dashboardMode />} />
          <Route path="teacher/:section" element={<TeacherSimple />} />
        </Route>
      </Route>
      <Route element={<RoleRoute role={['STUDENT', 'CUSTOMER']} />}>
        {/* Students can open dashboard pages before purchasing a course. Course
            content itself can still explain or enforce access where needed. */}
        <Route element={<StudentLayout />}>
          <Route path="student/profile" element={<Profile />} />
          <Route path="student/dashboard" element={<StudentDashboard />} />
          <Route path="student/learning-paths" element={<StudentLearningPaths />} />
          <Route path="student/achievements" element={<StudentAchievements />} />
          <Route path="student/certificates" element={<StudentCertificates />} />
          <Route path="student/templates" element={<TemplateStore dashboardMode />} />
          <Route path="student/:section" element={<StudentSimple />} />
        </Route>
      </Route>
      <Route element={<AppShell />}>
        <Route path="privacy" element={<Privacy />} />
        <Route path="profile/:id" element={<PublicProfile />} />
        <Route path="friends" element={<Friends />} />
        <Route path="groups" element={<Groups />} />
        <Route path="chat" element={<Chat />} />
        <Route path="customer/profile" element={<Profile />} />
      </Route>
    </Route>
    <Route path="*" element={<Navigate to="/404" replace />} />
  </Routes></Suspense>;
}
