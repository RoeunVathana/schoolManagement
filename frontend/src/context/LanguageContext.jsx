import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { formTranslations } from './formTranslations';
import { recoveryTranslations } from './recoveryTranslations';
import { dashboardTranslations } from './dashboardTranslations';

const dictionary = {
  en: {
    deleteSuccess: 'Deleted successfully.',
    dashboard: 'Dashboard', profile: 'My profile', students: 'Students', teachers: 'Teachers', courses: 'Courses', users: 'Users & permissions', enrollments: 'Enrollments', schedules: 'Schedules', attendance: 'Attendance', announcements: 'Announcements', myCourses: 'My courses', assignments: 'Assignments', submissions: 'Submissions', exams: 'Exams', examResults: 'Exam results', schedule: 'Schedule', homework: 'Homework', grades: 'Grades', goodToSee: 'Good to see you', signOut: 'Sign out', dark: 'Dark', light: 'Light', loading: 'Loading...', adminTools: 'Admin tools', teacherWorkspace: 'Teacher workspace', studentSpace: 'Student space', accountSettings: 'Account settings', language: 'Language', english: 'English', khmer: 'Khmer', save: 'Save changes', noRecords: 'No records found.', learningSystem: 'Learning system', sidebarNote: 'One calm place for every class, task and result.', notifications: 'Notifications', markAllRead: 'Mark all as read', noNotifications: 'No new notifications', classSchedules: 'Class schedules', classSchedulesDesc: 'Create and maintain class times, rooms and course timetable.', attendanceRecords: 'Attendance records', attendanceRecordsDesc: 'Record, update and remove daily attendance records.', announcementsPage: 'Announcements', announcementsPageDesc: 'Publish course or school-wide announcements.', enrollmentsPage: 'Enrollments', enrollmentsPageDesc: 'Assign students to courses and manage enrollment status.', adminWorkspace: 'Admin workspace', adminWorkspaceDesc: 'Manage this area of the school system.', keepMomentum: 'Keep your momentum going.', everythingInOnePlace: 'Everything you need for your classes, deadlines and results in one place.', enrolledCourses: 'Enrolled courses', currentSemester: 'Current semester', pendingHomework: 'Pending homework', averageGrade: 'Average grade', upcomingClasses: 'Upcoming classes', yourCurrentTimetable: 'Your current timetable', latestAnnouncements: 'Latest announcements', stayInLoop: 'Stay in the loop', course: 'Course', exam: 'Exam', examDate: 'Exam date', attendanceDate: 'Attendance date', yourAnswer: 'Your answer', teacherFeedback: 'Teacher feedback', note: 'Note', dayOfWeek: 'Day of week', author: 'Created by', day: 'Day', time: 'Time', room: 'Room', startTime: 'Start time', endTime: 'End time', actions: 'Actions', student: 'Student', date: 'Date', status: 'Status', title: 'Title', audience: 'Audience', message: 'Message', published: 'Published', enrolled: 'Enrolled', add: 'Add', edit: 'Edit', delete: 'Delete', announcement: 'announcement', enrollment: 'enrollment', recordSchedule: 'schedule', attendanceRecord: 'attendance', selectCourse: 'Select course', selectStudent: 'Select student', allSchool: 'All school', announcementTitle: 'Announcement title', writeAnnouncement: 'Write your announcement...', noteOptional: 'Note (optional)', description: 'Description', pending: 'Pending', present: 'Present', absent: 'Absent', late: 'Late', excused: 'Excused', returned: 'Returned', saving: 'Saving...', createRecord: 'Create record', saveChanges: 'Save changes', deleteRecordConfirm: 'Delete this record?'
  },
  km: {
    deleteSuccess: '\u1794\u17b6\u1793\u179b\u17bb\u1794\u178a\u17c4\u1799\u1787\u17c4\u1782\u1787\u17d0\u1799\u17d4',
    dashboard: 'ផ្ទាំងគ្រប់គ្រង', profile: 'ប្រវត្តិរូបរបស់ខ្ញុំ', students: 'សិស្ស', teachers: 'គ្រូបង្រៀន', courses: 'មុខវិជ្ជា', users: 'អ្នកប្រើប្រាស់ និងសិទ្ធិ', enrollments: 'ការចុះឈ្មោះ', schedules: 'កាលវិភាគ', attendance: 'វត្តមាន', announcements: 'សេចក្តីជូនដំណឹង', myCourses: 'មុខវិជ្ជារបស់ខ្ញុំ', assignments: 'កិច្ចការ', submissions: 'ការដាក់ស្នើ', exams: 'ការប្រឡង', examResults: 'លទ្ធផលប្រឡង', schedule: 'កាលវិភាគ', homework: 'កិច្ចការផ្ទះ', grades: 'ពិន្ទុ', goodToSee: 'រីករាយដែលបានជួបអ្នក', signOut: 'ចាកចេញ', dark: 'ងងឹត', light: 'ភ្លឺ', loading: 'កំពុងផ្ទុក...', adminTools: 'ឧបករណ៍អ្នកគ្រប់គ្រង', teacherWorkspace: 'ផ្ទៃការងារគ្រូ', studentSpace: 'ផ្ទៃសិស្ស', accountSettings: 'ការកំណត់គណនី', language: 'ភាសា', english: 'អង់គ្លេស', khmer: 'ខ្មែរ', save: 'រក្សាទុកការផ្លាស់ប្តូរ', noRecords: 'រកមិនឃើញទិន្នន័យ។', learningSystem: 'ប្រព័ន្ធសិក្សា', sidebarNote: 'កន្លែងសាមញ្ញមួយសម្រាប់ថ្នាក់ កិច្ចការ និងលទ្ធផល។', notifications: 'ការជូនដំណឹង', markAllRead: 'សម្គាល់ថាបានអានទាំងអស់', noNotifications: 'មិនមានការជូនដំណឹងថ្មីទេ', classSchedules: 'កាលវិភាគថ្នាក់', classSchedulesDesc: 'បង្កើត និងគ្រប់គ្រងពេលវេលា បន្ទប់ និងកាលវិភាគមុខវិជ្ជា។', attendanceRecords: 'កំណត់ត្រាវត្តមាន', attendanceRecordsDesc: 'កត់ត្រា កែប្រែ និងលុបវត្តមានប្រចាំថ្ងៃ។', announcementsPage: 'សេចក្តីជូនដំណឹង', announcementsPageDesc: 'ផ្សព្វផ្សាយសេចក្តីជូនដំណឹងសម្រាប់មុខវិជ្ជា ឬសាលាទាំងមូល។', enrollmentsPage: 'ការចុះឈ្មោះ', enrollmentsPageDesc: 'ចាត់តាំងសិស្សទៅមុខវិជ្ជា និងគ្រប់គ្រងស្ថានភាពចុះឈ្មោះ។', adminWorkspace: 'ផ្ទៃការងារអ្នកគ្រប់គ្រង', adminWorkspaceDesc: 'គ្រប់គ្រងផ្នែកនេះនៃប្រព័ន្ធសាលា។', keepMomentum: 'បន្តការរីកចម្រើនរបស់អ្នក។', everythingInOnePlace: 'អ្វីៗដែលអ្នកត្រូវការសម្រាប់ថ្នាក់ កាលកំណត់ និងលទ្ធផលនៅកន្លែងតែមួយ។', enrolledCourses: 'មុខវិជ្ជាដែលបានចុះឈ្មោះ', currentSemester: 'ឆមាសបច្ចុប្បន្ន', pendingHomework: 'កិច្ចការផ្ទះដែលរង់ចាំ', averageGrade: 'ពិន្ទុមធ្យម', upcomingClasses: 'ថ្នាក់រៀននាពេលខាងមុខ', yourCurrentTimetable: 'កាលវិភាគបច្ចុប្បន្នរបស់អ្នក', latestAnnouncements: 'សេចក្តីជូនដំណឹងថ្មីៗ', stayInLoop: 'តាមដានព័ត៌មានថ្មីៗ', course: 'មុខវិជ្ជា', exam: 'ការប្រឡង', examDate: 'ថ្ងៃប្រឡង', attendanceDate: 'កាលបរិច្ឆេទវត្តមាន', yourAnswer: 'ចម្លើយរបស់អ្នក', teacherFeedback: 'មតិយោបល់របស់គ្រូ', note: 'កំណត់ចំណាំ', dayOfWeek: 'ថ្ងៃនៃសប្តាហ៍', author: 'បង្កើតដោយ', day: 'ថ្ងៃ', time: 'ពេលវេលា', room: 'បន្ទប់', startTime: 'ពេលចាប់ផ្តើម', endTime: 'ពេលបញ្ចប់', actions: 'សកម្មភាព', student: 'សិស្ស', date: 'កាលបរិច្ឆេទ', status: 'ស្ថានភាព', title: 'ចំណងជើង', audience: 'អ្នកទទួល', message: 'សារ', published: 'បានផ្សព្វផ្សាយ', enrolled: 'បានចុះឈ្មោះ', add: 'បន្ថែម', edit: 'កែប្រែ', delete: 'លុប', announcement: 'សេចក្តីជូនដំណឹង', enrollment: 'ការចុះឈ្មោះ', recordSchedule: 'កាលវិភាគ', attendanceRecord: 'វត្តមាន', selectCourse: 'ជ្រើសរើសមុខវិជ្ជា', selectStudent: 'ជ្រើសរើសសិស្ស', allSchool: 'សាលាទាំងមូល', announcementTitle: 'ចំណងជើងសេចក្តីជូនដំណឹង', writeAnnouncement: 'សរសេរសេចក្តីជូនដំណឹង...', noteOptional: 'កំណត់ចំណាំ (ជាជម្រើស)', description: 'ពិពណ៌នា', pending: 'កំពុងរង់ចាំ', present: 'មានវត្តមាន', absent: 'អវត្តមាន', late: 'មកយឺត', excused: 'មានការអនុញ្ញាត', returned: 'បានប្រគល់ត្រឡប់', saving: 'កំពុងរក្សាទុក...', createRecord: 'បង្កើតកំណត់ត្រា', saveChanges: 'រក្សាទុកការផ្លាស់ប្តូរ', deleteRecordConfirm: 'លុបកំណត់ត្រានេះឬ?'
  }
};

dictionary.en.videoLessons = 'Language videos';
dictionary.km.videoLessons = 'វីដេអូមេរៀនភាសា';
dictionary.en.videoLessonsHint = 'Sell and manage paid language videos.';
dictionary.km.videoLessonsHint = 'លក់ និងគ្រប់គ្រងវីដេអូមេរៀនភាសា។';
dictionary.en.curriculum = 'Curriculum';
dictionary.en.curriculumPage = 'Manage programming languages, units and lessons.';
dictionary.km.curriculum = 'កម្មវិធីសិក្សា';
dictionary.km.curriculumPage = 'គ្រប់គ្រងភាសា ឯកតា និងមេរៀនសរសេរកូដ។';
dictionary.en.businessManagement = 'Business';
dictionary.km.businessManagement = 'អាជីវកម្ម';
dictionary.en.teacherEarnings = 'My earnings';
dictionary.km.teacherEarnings = 'ប្រាក់ចំណូលរបស់ខ្ញុំ';
dictionary.en.learningPaths = 'Learning paths';
dictionary.km.learningPaths = 'ផ្លូវសិក្សា';
dictionary.en.achievements = 'Achievements';
dictionary.km.achievements = 'សមិទ្ធផល';
dictionary.en.privacy = 'Privacy';
dictionary.km.privacy = 'ឯកជនភាព';

const phraseAliases = {
  en: {
    'CampusFlow': 'CampusFlow', 'Directory': 'Directory', 'Curriculum': 'Curriculum', 'Administration': 'Administration', 'Admin overview': 'Admin overview', 'Teacher workspace': 'Teacher workspace', 'Student space': 'Student space', 'Your profile': 'Your profile', 'Your teaching day, at a glance.': 'Your teaching day, at a glance.', 'Keep an eye on your classes, student activity and work waiting for review.': 'Keep an eye on your classes, student activity and work waiting for review.', 'Keep your momentum going.': 'Keep your momentum going.', 'Everything you need for your classes, deadlines and results in one place.': 'Everything you need for your classes, deadlines and results in one place.', 'Courses': 'Courses', 'Students': 'Students', 'Teachers': 'Teachers', 'Users & permissions': 'Users & permissions', soundOn: '🔔 Sound', soundOff: '🔕 Muted'
  },
  km: {
    'CampusFlow': 'CampusFlow', 'Directory': 'បញ្ជីសមាជិក', 'Curriculum': 'កម្មវិធីសិក្សា', 'Administration': 'ការគ្រប់គ្រង', 'Admin overview': 'សេចក្តីសង្ខេបអ្នកគ្រប់គ្រង', 'Teacher workspace': 'ផ្ទៃការងារគ្រូ', 'Student space': 'ផ្ទៃសិស្ស', 'Your profile': 'ប្រវត្តិរូបរបស់អ្នក', 'Your teaching day, at a glance.': 'មើលទិដ្ឋភាពទូទៅនៃថ្ងៃបង្រៀនរបស់អ្នក។', 'Keep an eye on your classes, student activity and work waiting for review.': 'តាមដានថ្នាក់ សកម្មភាពសិស្ស និងកិច្ចការដែលត្រូវពិនិត្យ។', 'Keep your momentum going.': 'បន្តការរីកចម្រើនរបស់អ្នក។', 'Everything you need for your classes, deadlines and results in one place.': 'អ្វីៗដែលអ្នកត្រូវការសម្រាប់ថ្នាក់ កាលកំណត់ និងលទ្ធផលនៅកន្លែងតែមួយ។', 'Courses': 'មុខវិជ្ជា', 'Students': 'សិស្ស', 'Teachers': 'គ្រូបង្រៀន', 'Users & permissions': 'អ្នកប្រើប្រាស់ និងសិទ្ធិ', soundOn: '🔔 បើកសំឡេង', soundOff: '🔕 បិទសំឡេង'
  }
};

const LanguageContext = createContext(null);
export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(() => (localStorage.getItem('sms_language') === 'km' ? 'km' : 'en'));

  useEffect(() => {
    localStorage.setItem('sms_language', language);
    document.documentElement.lang = language;
  }, [language]);

  const setLanguage = useCallback((next) => {
    const normalized = next === 'km' ? 'km' : 'en';
    setLanguageState((current) => current === normalized ? current : normalized);
  }, []);

  const t = useCallback((key) => dictionary[language][key] || phraseAliases[language][key] || formTranslations[language]?.[key] || dashboardTranslations[language]?.[key] || recoveryTranslations[language]?.[key] || key, [language]);
  const value = useMemo(() => ({ language, setLanguage, t }), [language, setLanguage, t]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}
export const useLanguage = () => useContext(LanguageContext);
