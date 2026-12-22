import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api, { unwrap } from '../../api/axios';
import BrandLogo from '../../components/BrandLogo';
import CoursePayment from '../../components/CoursePayment';
import LanguageSwitcher from '../../components/LanguageSwitcher';
import Loading from '../../components/Loading';
import PublicNavIcon from '../../components/PublicNavIcon';
import SiteFooter from '../../components/SiteFooter';
import SupportDock from '../../components/SupportDock';
import ThemeSwitch from '../../components/ThemeSwitch';
import { useAuth } from '../../hooks/useAuth';
import { useLanguage } from '../../context/LanguageContext';
import { roleHome } from '../../utils/roles';
import './video-lesson-store.css';

const API_ORIGIN = import.meta.env.VITE_API_URL || 'http://localhost:3001';
const mediaUrl = (path) => path?.startsWith('http') ? path : `${API_ORIGIN}${path || ''}`;

const videoStoreTechnologies = [
  ['HTML', 'html', '#f16529'], ['CSS', 'css', '#6c4ab6'], ['JavaScript', 'javascript', '#e5c747'],
  ['Go', 'go', '#00add8'], ['Rust', 'rust', '#dea584'], ['Swift', 'swift', '#f05138'],
  ['React', 'react', '#55cbed'], ['PHP', 'php', '#6266a7'], ['Laravel', 'laravel', '#ef4035'],
  ['Node.js', 'node', '#3b9d4e'], ['Tailwind CSS', 'tailwindcss', '#2eabd0'], ['C', 'c_programming', '#555b61'],
  ['C++', 'cpp_programming', '#1c6a9e'], ['Python', 'python', '#4c8cc0'], ['Java', 'java', '#ac7518'],
  ['C#', 'csharp', '#734291'], ['Dart', 'dart-programming', '#008d9a'], ['SpringBoot', 'springboot', '#159c83'],
  ['Kotlin', 'kotlin', '#6a3187'], ['Flutter', 'flutter', '#0872b4'], ['MySQL', 'mysql', '#e78319'],
];

export default function VideoLessonStore() {
  const { user, logout, loading: authLoading } = useAuth();
  const { language } = useLanguage();
  const navigate = useNavigate();
  const [lessons, setLessons] = useState([]);
  const [ownedIds, setOwnedIds] = useState(new Set());
  const [selected, setSelected] = useState(null);
  const [access, setAccess] = useState(null);
  const [activePartNumber, setActivePartNumber] = useState(1);
  const [previewing, setPreviewing] = useState(null);
  const [previewBusy, setPreviewBusy] = useState('');
  const [payment, setPayment] = useState(null);
  const [paymentError, setPaymentError] = useState('');
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [navOpen, setNavOpen] = useState(false);
  const copy = language === 'km' ? { eyebrow: 'វីដេអូមេរៀនភាសា', title: 'រៀនភាសាតាមវីដេអូខ្លីៗ', body: 'មើលឈុតសាកល្បងឥតគិតថ្លៃ មុនពេលទិញ បង់ប្រាក់តាម KHQR ហើយបើកមើលមេរៀនពេញ។', back: 'ទៅវគ្គសិក្សា', dashboard: 'ផ្ទាំងគ្រប់គ្រង', logout: 'ចាកចេញ', signIn: 'ចូលគណនីដើម្បីទិញ', buy: 'ទិញមេរៀន', watch: 'មើលមេរៀន', preview: 'មើលឈុតសាកល្បងឥតគិតថ្លៃ', previewTitle: 'ឈុតសាកល្បងឥតគិតថ្លៃ', previewHint: 'មើលមេរៀនខ្លីៗមុនពេលចុះឈ្មោះ', previewUnavailable: 'មិនទាន់មានឈុតសាកល្បង', closePreview: 'បិទភាគសាកល្បង', previewMissing: 'ភាគសាកល្បងនេះមិនអាចផ្ទុកបានទេ។', purchased: 'បានទិញហើយ', empty: 'មិនទាន់មានវីដេអូមេរៀនដែលបានផ្សព្វផ្សាយទេ។', locked: 'វីដេអូពេញនឹងបើកភ្លាមៗបន្ទាប់ពីការបង់ប្រាក់ត្រូវបានបញ្ជាក់។', ready: 'វីដេអូពេញរបស់អ្នករួចរាល់ហើយ', studentOnly: 'សូមចូលជាសិស្ស ឬអតិថិជន ដើម្បីទិញមេរៀន។', part: 'ផ្នែកទី', partCount: 'ផ្នែក' } : { eyebrow: 'LANGUAGE VIDEO LESSONS', title: 'Learn languages one video at a time.', body: 'Watch a free trailer before you buy, pay with KHQR, then unlock the full lesson.', back: 'Browse courses', dashboard: 'Dashboard', logout: 'Log out', signIn: 'Sign in to buy', buy: 'Buy lesson', watch: 'Watch lesson', preview: 'Watch free trailer', previewTitle: 'Free trailer', previewHint: 'Watch a short sample before you enroll.', previewUnavailable: 'Trailer not uploaded yet', closePreview: 'Close preview', previewMissing: 'This preview could not be loaded.', purchased: 'Purchased', empty: 'No published video lessons yet.', locked: 'The full video unlocks as soon as your payment is confirmed.', ready: 'Your full video is ready', studentOnly: 'Sign in as a student or customer to buy a lesson.', part: 'Part', partCount: 'parts' };
  const navLinks = language === 'km'
    ? [['/course/html', 'សាលា CampusFlow', 'academy'], ['/courses#courses', 'វគ្គសិក្សា', 'library'], ['/lab', 'មន្ទីរពិសោធន៍', 'code'], ['/community', 'សហគមន៍', 'community'], ['/about', 'អំពីយើង', 'about'], ['/courses#faq', 'សំណួរ', 'faq'], ['/contact', 'ទំនាក់ទំនង', 'contact']]
    : [['/course/html', 'Academy', 'academy'], ['/courses#courses', 'Browse courses', 'library'], ['/lab', 'Lab', 'code'], ['/community', 'Community', 'community'], ['/about', 'About', 'about'], ['/courses#faq', 'FAQ', 'faq'], ['/contact', 'Contact', 'contact']];
  const dashboardPath = ['STUDENT', 'CUSTOMER'].includes(user?.role) ? '/student/dashboard' : (user ? roleHome(user.role) : '/student/dashboard');
  const handleLogout = async () => { setNavOpen(false); await logout(); navigate('/', { replace: true }); };

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setLessons(unwrap(await api.get('/video-lessons')) || []);
      if (['STUDENT', 'CUSTOMER'].includes(user?.role)) {
        const owned = unwrap(await api.get('/video-lessons/my')) || [];
        setOwnedIds(new Set(owned.map((lesson) => lesson.id)));
      } else setOwnedIds(new Set());
    } catch (requestError) { setError(requestError.response?.data?.message || 'Could not load video lessons.'); }
    finally { setLoading(false); }
  }, [user?.id, user?.role]);

  useEffect(() => { load(); }, [load]);

  const openLesson = async (lesson) => {
    setSelected(lesson); setError(''); setAccess(null); setActivePartNumber(1);
    if (!ownedIds.has(lesson.id)) return;
    try { setAccess(unwrap(await api.get(`/video-lessons/${lesson.id}/access`))); }
    catch (requestError) { setError(requestError.response?.data?.message || 'Could not open this video.'); }
  };

  const openPreview = async (lesson) => {
    setPreviewBusy(lesson.id); setError('');
    try {
      const sample = unwrap(await api.get(`/video-lessons/${lesson.id}/preview`));
      setPreviewing({ lesson, fileUrl: mediaUrl(sample.fileUrl) });
    } catch (requestError) { setError(requestError.response?.data?.message || copy.previewMissing); }
    finally { setPreviewBusy(''); }
  };

  const buy = async (lesson) => {
    if (!user) { navigate('/login/student', { state: { from: '/language-videos' } }); return; }
    if (!['STUDENT', 'CUSTOMER'].includes(user.role)) { setError(copy.studentOnly); return; }
    setBusy(lesson.id); setPaymentError('');
    try { setPayment(unwrap(await api.post(`/payments/video-lesson/${lesson.id}`))); }
    catch (requestError) { setPaymentError(requestError.response?.data?.message || 'Could not start payment.'); setPayment({ status: 'FAILED', courseName: lesson.title, amount: lesson.price, currency: lesson.currency, paymentPlan: 'FULL', monthlyPaymentEnabled: false }); }
    finally { setBusy(''); }
  };

  const checkPayment = async () => {
    if (!payment?.publicToken || checking) return;
    setChecking(true); setPaymentError('');
    try {
      const next = unwrap(await api.post(`/payments/video-lesson/${payment.publicToken}/check`)); setPayment(next);
      if (next.status === 'PAID') { const lesson = lessons.find((item) => item.id === next.videoLessonId); if (lesson) { setOwnedIds((current) => new Set([...current, lesson.id])); setSelected(lesson); setActivePartNumber(1); setAccess(unwrap(await api.get(`/video-lessons/${lesson.id}/access`))); } }
      else setPaymentError(next.message || 'Payment is still pending.');
    } catch (requestError) { setPaymentError(requestError.response?.data?.message || 'Could not verify payment.'); }
    finally { setChecking(false); }
  };

  const refreshPayment = async () => {
    if (!payment?.videoLessonId) return;
    setChecking(true); setPaymentError('');
    try { setPayment(unwrap(await api.post(`/payments/video-lesson/${payment.videoLessonId}?refresh=1`))); }
    catch (requestError) { setPaymentError(requestError.response?.data?.message || 'Could not create a new payment QR.'); }
    finally { setChecking(false); }
  };

  useEffect(() => {
    if (!payment?.publicToken || payment.status !== 'PENDING' || payment.verification) return undefined;
    const timer = window.setInterval(() => { if (!document.hidden && !checking) checkPayment(); }, 10000);
    return () => window.clearInterval(timer);
  }, [payment?.publicToken, payment?.status, payment?.verification, checking]);
  const closePayment = () => { const paid = payment?.status === 'PAID'; setPayment(null); setPaymentError(''); if (paid) load(); };
  const activePart = access?.parts?.find((part) => part.partNumber === activePartNumber) || { title: `${copy.part} 1`, fileUrl: access?.fileUrl };

  return <div className="min-h-screen bg-[radial-gradient(circle_at_0%_0%,rgba(141,228,202,.26),transparent_28%),radial-gradient(circle_at_100%_0%,rgba(34,158,217,.16),transparent_30%),#f7fbfe] text-ink dark:bg-[radial-gradient(circle_at_0%_0%,rgba(34,158,217,.17),transparent_25%),#071426] dark:text-white">
    <div className="video-store-navbar-stack">
      <header className="video-store-header z-30 border-b border-slate-200/70 bg-white/85 px-4 py-3 backdrop-blur-xl dark:border-slate-700/70 dark:bg-[#0b1628]/85">
        <div className="video-store-header-inner mx-auto flex max-w-7xl items-center justify-between gap-3">
          <Link to="/" className="video-store-brand" aria-label="CampusFlow Language Video Store home">
            <span className="video-store-brand-mark"><BrandLogo alt="" /></span>
            <span className="video-store-brand-copy"><strong>Campus<span>Flow</span></strong><small>Language Video Store</small></span>
          </Link>
          <nav className="video-store-header-nav" aria-label="CampusFlow navigation">{navLinks.map(([to, label, icon], index) => <Link className={index === 0 ? 'is-active' : ''} to={to} key={to}><PublicNavIcon name={icon} /><span>{label}</span></Link>)}</nav>
          <div className="flex items-center gap-2">
            <Link to="/courses" className="hidden rounded-xl px-3 py-2 text-xs font-extrabold text-slate-600 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 sm:inline-flex lg:hidden">{copy.back}</Link>
            <LanguageSwitcher variant="public" />
            <ThemeSwitch />
            <div className="video-store-account-actions">
              <Link to={dashboardPath} className="video-store-account-button video-store-dashboard-button">{copy.dashboard}</Link>
              {!authLoading && user && <button type="button" onClick={handleLogout} className="video-store-account-button video-store-logout-button">{copy.logout}</button>}
            </div>
            <button type="button" className="video-store-menu-button" aria-expanded={navOpen} aria-controls="video-store-mobile-nav" aria-label={navOpen ? (language === 'km' ? 'បិទម៉ឺនុយ' : 'Close menu') : (language === 'km' ? 'បើកម៉ឺនុយ' : 'Open menu')} onClick={() => setNavOpen((open) => !open)}>{navOpen ? '×' : '☰'}</button>
          </div>
        </div>
      </header>
      {navOpen && <nav id="video-store-mobile-nav" className="video-store-mobile-nav" aria-label="CampusFlow navigation">{navLinks.map(([to, label, icon], index) => <Link className={index === 0 ? 'is-active' : ''} to={to} key={to} onClick={() => setNavOpen(false)}><PublicNavIcon name={icon} /><span>{label}</span></Link>)}<div className="video-store-mobile-actions"><Link to={dashboardPath} className="video-store-account-button video-store-dashboard-button" onClick={() => setNavOpen(false)}>{copy.dashboard}</Link>{!authLoading && user && <button type="button" onClick={handleLogout} className="video-store-account-button video-store-logout-button">{copy.logout}</button>}</div></nav>}
      <nav className="video-store-subnav" aria-label={language === 'km' ? 'បច្ចេកវិទ្យាដែលមាន' : 'Available technologies'}><div className="video-store-subnav-track">{videoStoreTechnologies.map(([name, slug, color]) => <Link className="video-store-subnav-link" to={`/course/${slug}`} key={name}><i style={{ backgroundColor: color }} />{name}</Link>)}</div></nav>
    </div>
    <div className="video-store-navbar-spacer" aria-hidden="true" />
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:py-14"><div className="max-w-3xl"><p className="text-[10px] font-black uppercase tracking-[.24em] text-coral">{copy.eyebrow}</p><h1 className="mt-3 text-4xl font-black leading-tight tracking-tight sm:text-5xl">{copy.title}</h1><p className="mt-4 max-w-2xl text-base leading-7 text-slate-500 dark:text-slate-300">{copy.body}</p></div>{error && <div role="alert" className="mt-6 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/30 dark:text-rose-200">{error}</div>}{loading ? <Loading label={language === 'km' ? 'កំពុងផ្ទុក...' : 'Loading video lessons...'} /> : lessons.length === 0 ? <div className="mt-10 rounded-[1.6rem] border border-dashed border-[#8de4ca] bg-white/75 px-6 py-16 text-center shadow-sm dark:border-emerald-800 dark:bg-[#111c30]/70"><div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#10243f] text-3xl text-white">▶</div><h2 className="mt-5 text-xl font-extrabold">{copy.empty}</h2><p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-slate-500 dark:text-slate-300">{language === 'km' ? 'សូមត្រឡប់មកពិនិត្យម្តងទៀត នៅពេលអ្នកគ្រប់គ្រងបានបង្ហោះមេរៀនថ្មី។' : 'Please check back after an administrator publishes a new lesson.'}</p></div> : <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{lessons.map((lesson) => { const owned = ownedIds.has(lesson.id); return <article key={lesson.id} className="group overflow-hidden rounded-[1.6rem] border border-white/80 bg-white/90 shadow-[0_18px_45px_rgba(16,36,63,.09)] transition hover:-translate-y-1 hover:shadow-[0_24px_55px_rgba(16,36,63,.16)] dark:border-slate-700 dark:bg-[#111c30]"><button type="button" disabled={!owned && !lesson.hasPreview} aria-label={owned ? `${copy.watch}: ${lesson.title}` : lesson.hasPreview ? `${copy.preview}: ${lesson.title}` : copy.previewUnavailable} onClick={() => (owned ? openLesson(lesson) : lesson.hasPreview ? openPreview(lesson) : undefined)} className="relative block aspect-video w-full overflow-hidden bg-[radial-gradient(circle_at_28%_28%,rgba(141,228,202,.55),transparent_12%),linear-gradient(135deg,#10243f,#1c4e6b)] text-left">{lesson.coverUrl && <img src={mediaUrl(lesson.coverUrl)} alt="" className="absolute inset-0 h-full w-full object-cover" />}<span className="absolute inset-0 bg-gradient-to-t from-[#10243f]/85 via-transparent to-transparent" />{(owned || lesson.hasPreview) && <span className="absolute bottom-4 left-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#8de4ca] text-lg font-black text-[#10243f] shadow-lg">▶</span>}{owned && <span className="absolute right-4 top-4 rounded-full bg-emerald-100 px-3 py-1.5 text-[10px] font-black uppercase tracking-[.14em] text-emerald-800">{copy.purchased}</span>}</button><div className="p-5"><div className="flex items-start justify-between gap-3"><h2 className="text-xl font-extrabold leading-tight">{lesson.title}</h2><span className="shrink-0 rounded-full bg-[#effcf7] px-2.5 py-1.5 text-xs font-black text-[#17624e] dark:bg-emerald-950/50 dark:text-emerald-200">{lesson.price} {lesson.currency}</span></div><p className="mt-3 min-h-12 text-sm leading-6 text-slate-500 dark:text-slate-300">{lesson.description || copy.locked}</p><div className="mt-5 flex flex-wrap items-center justify-between gap-3"><span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-black uppercase tracking-[.14em] text-slate-500 dark:bg-slate-800 dark:text-slate-300">{lesson.language}</span><span className="rounded-full bg-sky-50 px-2.5 py-1 text-[10px] font-black text-sky-700 dark:bg-sky-950/40 dark:text-sky-200">{lesson.partCount || 1} {copy.partCount}</span><div className="flex flex-wrap items-center justify-end gap-2">{!owned && lesson.hasPreview && <button type="button" disabled={previewBusy === lesson.id} onClick={() => openPreview(lesson)} className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-extrabold text-emerald-800 transition hover:bg-emerald-100 disabled:cursor-wait disabled:opacity-60 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">{previewBusy === lesson.id ? '...' : `▶ ${copy.preview}`}</button>}{!owned && !lesson.hasPreview && <span className="rounded-xl border border-slate-700 px-3 py-2.5 text-xs font-bold text-slate-400">{copy.previewUnavailable}</span>}{owned ? <button type="button" onClick={() => openLesson(lesson)} className="rounded-xl bg-[#10243f] px-4 py-2.5 text-xs font-extrabold text-white">{copy.watch} →</button> : <button type="button" disabled={busy === lesson.id} onClick={() => buy(lesson)} className="rounded-xl bg-[#229ed9] px-4 py-2.5 text-xs font-extrabold text-white transition hover:bg-[#168dcc] disabled:cursor-wait disabled:opacity-60">{busy === lesson.id ? '...' : user ? copy.buy : copy.signIn}</button>}</div></div></div></article>; })}</div>}
    </main>
    {previewing && <div className="video-preview-overlay fixed inset-0 z-[180] flex items-center justify-center overflow-y-auto p-3 sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget) setPreviewing(null); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="video-preview-title" className="video-preview-dialog">
        <header className="video-preview-header">
          <div className="video-preview-heading">
            <div className="video-preview-kicker"><span className="video-preview-kicker-dot" />{copy.previewTitle}<span className="video-preview-free-pill">FREE</span></div>
            <h2 id="video-preview-title">{previewing.lesson.title}</h2>
            <p>{previewing.lesson.description || copy.previewHint}</p>
          </div>
          <button type="button" onClick={() => setPreviewing(null)} aria-label={copy.closePreview} className="video-preview-close"><span aria-hidden="true">×</span></button>
        </header>
        <div className="video-preview-stage">
          <div className="video-preview-stage-glow" />
          <div className="video-preview-player"><video controls autoPlay playsInline preload="metadata" poster={previewing.lesson.coverUrl ? mediaUrl(previewing.lesson.coverUrl) : undefined} src={previewing.fileUrl} /></div>
        </div>
        <footer className="video-preview-footer">
          <div className="video-preview-note"><span className="video-preview-note-icon" aria-hidden="true">▶</span><span><strong>{copy.previewTitle}</strong><small>{copy.previewHint}</small></span></div>
          <div className="video-preview-actions">
            <button type="button" onClick={() => setPreviewing(null)} className="video-preview-secondary">{copy.closePreview}</button>
            <button type="button" onClick={() => { const lesson = previewing.lesson; setPreviewing(null); buy(lesson); }} className="video-preview-buy">{user ? copy.buy : copy.signIn}<span aria-hidden="true">→</span></button>
          </div>
        </footer>
      </section>
    </div>}
    {selected && access && <div className="fixed inset-0 z-[180] flex items-center justify-center overflow-y-auto bg-slate-950/70 p-4 backdrop-blur-sm"><section className="w-full max-w-4xl overflow-hidden rounded-[1.6rem] bg-white shadow-2xl dark:bg-[#111c30]"><div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-slate-700"><div><p className="text-[10px] font-black uppercase tracking-[.16em] text-emerald-600">{copy.ready}</p><h2 className="mt-1 text-xl font-extrabold">{selected.title} · {activePart.title}</h2></div><button type="button" onClick={() => { setSelected(null); setAccess(null); }} className="flex h-9 w-9 items-center justify-center rounded-xl text-2xl text-slate-400 hover:bg-slate-100">×</button></div>{access.parts?.length > 1 && <nav aria-label={language === 'km' ? 'ជ្រើសរើសផ្នែកមេរៀន' : 'Lesson parts'} className="flex gap-2 overflow-x-auto border-b border-slate-200 px-4 py-3 dark:border-slate-700">{access.parts.map((part) => <button key={part.partNumber} type="button" aria-pressed={part.partNumber === activePartNumber} onClick={() => setActivePartNumber(part.partNumber)} className={`shrink-0 rounded-xl px-4 py-2.5 text-sm font-extrabold transition ${part.partNumber === activePartNumber ? 'bg-[#10243f] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'}`}>{copy.part} {part.partNumber}</button>)}</nav>}<div className="bg-black"><video key={activePart.fileUrl || access.fileUrl} controls autoPlay playsInline preload="metadata" className="max-h-[70vh] w-full" src={mediaUrl(activePart.fileUrl || access.fileUrl)} /></div></section></div>}    {payment && <CoursePayment payment={payment} error={paymentError} onCheck={checkPayment} checkingPayment={checking} onRefresh={refreshPayment} onClose={closePayment} />}
    <SiteFooter /><SupportDock />
  </div>;
}
