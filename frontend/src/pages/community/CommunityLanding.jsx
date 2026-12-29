import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api, { unwrap } from '../../api/axios';
import BrandLogo from '../../components/BrandLogo';
import SiteFooter from '../../components/SiteFooter';
import CommunityLanguageSwitch from '../../components/CommunityLanguageSwitch';
import SupportDock from '../../components/SupportDock';
import ThemeSwitch from '../../components/ThemeSwitch';
import PublicNavIcon from '../../components/PublicNavIcon';
import UserAvatar from '../../components/UserAvatar';
import { CommunityMediaGallery } from '../../components/CommunityMedia';
import ReactionPicker from '../../components/ReactionPicker';
import PostComments from '../../components/PostComments';
import { useAuth } from '../../hooks/useAuth';
import useScrollReveal from '../../hooks/useScrollReveal';
import { useLanguage } from '../../context/LanguageContext';
import { useCommunityText } from '../../context/communityTranslations';
import { roleHome } from '../../utils/roles';
import Seo, { SITE_URL } from '../../components/Seo';
import { optimisticReactionState } from '../../utils/reactionUi';

const API_ORIGIN = import.meta.env.VITE_API_URL || 'http://localhost:3001';
const mediaUrl = (path) => path?.startsWith('http') ? path : `${API_ORIGIN}${path || ''}`;

const copy = {
  en: {
    marketplace: 'Academy', courses: 'Browse courses', community: 'Community', lab: 'Lab', labLibrary: 'Library', why: 'About', faq: 'FAQ', support: 'Contact', login: 'Login', register: 'Create account', dashboard: 'Dashboard', signOut: 'Sign out',
    heroKicker: 'CampusFlow community', heroOne: 'Learn together.', heroTwo: 'Go further.', heroDescription: 'Meet students and customers who are learning practical skills, sharing progress, and building their next opportunity.', join: 'Join the community', open: 'Open your community', explore: 'Explore courses', activeMembers: 'active members', publicUpdates: 'public updates', storyMoments: 'story moments',
    feedKicker: 'From the community', feedTitle: 'Public updates', feedDescription: 'See what people are learning and sharing right now.', openCommunity: 'Open community', signInToPost: 'Sign in to post', people: 'People to meet', growing: 'Growing together', peopleDescription: 'Connect with people who are turning curiosity into practical skills.', meet: 'Meet the community', keepLearning: 'Keep learning', courseTitle: 'Community and courses, in one place.', courseDescription: 'Browse practical courses, then connect with people learning alongside you.', browseCourses: 'Browse courses', public: 'Public', shared: 'Shared with the CampusFlow community', signInConnect: 'Sign in to connect', emptyTitle: 'Your next update could be here.', emptyDescription: 'Join CampusFlow to share your learning progress with the community.', createAccount: 'Create a free account', communityToolsKicker: 'Your community toolkit', communityToolsTitle: 'Everything you need to stay connected.', communityToolsDescription: 'Build your profile, find your people, start conversations, and join groups made for learning.', profileToolTitle: 'Your profile', profileToolDescription: 'Share your learning story and progress.', friendsToolTitle: 'Friends & people', friendsToolDescription: 'Meet students, teachers, and new collaborators.', chatToolTitle: 'Messages', chatToolDescription: 'Have private or group conversations.', groupsToolTitle: 'Learning groups', groupsToolDescription: 'Create or join a group around your goals.', openTool: 'Open', signInToOpen: 'Sign in to open', connected: 'Connected', footer: 'Practical learning. Helpful people. A community that moves with you.', loading: 'Loading your community...',
  },
  km: {
    marketplace: 'សាលា CampusFlow', courses: 'មើលវគ្គសិក្សា', community: 'សហគមន៍', why: 'អំពីយើង', faq: 'សំណួរ', support: 'ទំនាក់ទំនង', login: 'ចូលគណនី', register: 'បង្កើតគណនី', dashboard: 'ផ្ទាំងគ្រប់គ្រង', signOut: 'ចាកចេញ',
    heroKicker: 'សហគមន៍ CampusFlow', heroOne: 'រៀនជាមួយគ្នា។', heroTwo: 'ឈានទៅមុខ។', heroDescription: 'ជួបសិស្ស និងអតិថិជនដែលកំពុងរៀនជំនាញជាក់ស្តែង ចែករំលែកការរីកចម្រើន និងកសាងឱកាសថ្មី។', join: 'ចូលរួមសហគមន៍', open: 'បើកសហគមន៍របស់អ្នក', explore: 'ស្វែងរកវគ្គសិក្សា', activeMembers: 'សមាជិកសកម្ម', publicUpdates: 'ការចែករំលែកសាធារណៈ', storyMoments: 'រឿងរ៉ាវ ២៤ ម៉ោង',
    feedKicker: 'ពីសហគមន៍', feedTitle: 'ការចែករំលែកថ្មីៗ', feedDescription: 'មើលអ្វីដែលមនុស្សកំពុងរៀន និងចែករំលែកនៅពេលនេះ។', openCommunity: 'បើកសហគមន៍', signInToPost: 'ចូលគណនីដើម្បីបង្ហោះ', people: 'មនុស្សដែលអាចស្គាល់', growing: 'រីកចម្រើនជាមួយគ្នា', peopleDescription: 'ភ្ជាប់ទំនាក់ទំនងជាមួយមនុស្សដែលកំពុងបម្លែងការចង់ដឹងទៅជាជំនាញជាក់ស្តែង។', meet: 'ជួបសហគមន៍', keepLearning: 'បន្តការរៀន', courseTitle: 'សហគមន៍ និងវគ្គសិក្សា នៅកន្លែងតែមួយ។', courseDescription: 'ស្វែងរកវគ្គសិក្សាជាក់ស្តែង ហើយភ្ជាប់ជាមួយមនុស្សដែលកំពុងរៀនជាមួយអ្នក។', browseCourses: 'មើលវគ្គសិក្សា', public: 'សាធារណៈ', shared: 'បានចែករំលែកក្នុងសហគមន៍ CampusFlow', signInConnect: 'ចូលគណនីដើម្បីភ្ជាប់ទំនាក់ទំនង', emptyTitle: 'ការចែករំលែកបន្ទាប់អាចជារបស់អ្នក។', emptyDescription: 'ចូលរួម CampusFlow ដើម្បីចែករំលែកការរីកចម្រើនក្នុងការរៀនរបស់អ្នក។', createAccount: 'បង្កើតគណនីឥតគិតថ្លៃ', communityToolsKicker: 'ឧបករណ៍សហគមន៍របស់អ្នក', communityToolsTitle: 'អ្វីគ្រប់យ៉ាងសម្រាប់ការតភ្ជាប់។', communityToolsDescription: 'បង្កើតប្រវត្តិរូប ស្វែងរកមនុស្ស ជជែក និងចូលរួមក្រុមសម្រាប់ការរៀន។', profileToolTitle: 'ប្រវត្តិរូបរបស់អ្នក', profileToolDescription: 'ចែករំលែករឿងរ៉ាវ និងការរីកចម្រើនក្នុងការរៀន។', friendsToolTitle: 'មិត្តភក្តិ និងមនុស្ស', friendsToolDescription: 'ជួបសិស្ស គ្រូ និងអ្នកសហការថ្មីៗ។', chatToolTitle: 'សារ', chatToolDescription: 'ជជែកជាលក្ខណៈឯកជន ឬជាក្រុម។', groupsToolTitle: 'ក្រុមសិក្សា', groupsToolDescription: 'បង្កើត ឬចូលរួមក្រុមតាមគោលដៅរបស់អ្នក។', openTool: 'បើក', signInToOpen: 'ចូលគណនីដើម្បីបើក', connected: 'បានតភ្ជាប់', footer: 'ការរៀនជាក់ស្តែង មនុស្សដែលជួយគ្នា និងសហគមន៍ដែលជំរុញអ្នកទៅមុខ។', loading: 'កំពុងផ្ទុកសហគមន៍របស់អ្នក...',
  },
};

export default function CommunityLanding() {
  const { user, loading: authLoading, logout } = useAuth();
  const { language } = useLanguage();
  const navigate = useNavigate();
  const text = copy[language] || copy.en;
  const [feed, setFeed] = useState({ members: [], posts: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const revealRef = useScrollReveal([language, loading, feed.members.length, feed.posts.length]);

  useEffect(() => {
    let active = true;
    api.get('/api/community', { timeout: 8000 })
      .then((response) => { if (active) setFeed(unwrap(response) || { members: [], posts: [] }); })
      .catch(() => { if (active) setError(language === 'km' ? 'ការផ្ទុកសហគមន៍ចំណាយពេលបន្តិច។' : 'The community feed is taking a moment to load.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [language]);

  const communityPath = user ? '/community/friends' : '/login/student';
  const dashboardPath = ['STUDENT', 'CUSTOMER'].includes(user?.role) ? '/student/dashboard' : (user ? roleHome(user.role) : '/student/dashboard');
  const displayName = user?.fullName?.split(' ')[0] || '';
  const joinState = !user ? { message: language === 'km' ? 'សូមចូលគណនីដើម្បីចូលរួមសហគមន៍។' : 'Sign in to join the CampusFlow community.', from: '/community/friends' } : undefined;
  const communityTools = [
    { icon: 'profile', title: text.profileToolTitle, description: text.profileToolDescription, to: user ? `/community/profile/${user.id}` : '/login/student', accent: 'mint' },
    { icon: 'groups', title: text.friendsToolTitle, description: text.friendsToolDescription, to: user ? '/community/friends' : '/login/student', accent: 'cyan' },
    { icon: 'chat', title: text.chatToolTitle, description: text.chatToolDescription, to: user ? '/community/chat' : '/login/student', accent: 'coral' },
    { icon: 'community', title: text.groupsToolTitle, description: text.groupsToolDescription, to: user ? '/community/groups' : '/login/student', accent: 'violet' },
  ];

  const handleLogout = async () => {
    setMobileMenuOpen(false);
    await logout();
    navigate('/community', { replace: true });
  };

  return <><Seo title="CampusFlow Community | Learn Together" description={text.heroDescription} path="/community" language={language} jsonLd={{ "@context": "https://schema.org", "@type": "WebPage", name: "CampusFlow Community", description: text.heroDescription, url: `${SITE_URL}/community`, isPartOf: { "@type": "WebSite", name: "CampusFlow LMS", url: SITE_URL } }} /><div ref={revealRef} className="public-community-page">
    <header className="site-public-navbar public-community-nav">
      <Link to="/" className="public-community-brand"><span className="public-community-logo"><BrandLogo /></span><span><strong>Campus<span>Flow</span></strong><small>{text.marketplace}</small></span></Link>
      <nav className="public-community-nav-links" aria-label="Primary navigation"><Link to="/courses"><PublicNavIcon name="academy" /><span>{text.courses}</span></Link><Link to="/lab"><PublicNavIcon name="code" /><span>{language === "km" ? "មន្ទីរពិសោធន៍កូដ" : text.lab}</span></Link><Link to="/lab/library"><PublicNavIcon name="library" /><span>{language === "km" ? "បណ្ណាល័យភាសា" : text.labLibrary}</span></Link><Link to="/community" className="is-active"><PublicNavIcon name="community" /><span>{text.community}</span></Link><Link to="/about"><PublicNavIcon name="about" /><span>{text.why}</span></Link><Link to="/courses#faq"><PublicNavIcon name="faq" /><span>{text.faq}</span></Link><Link to="/contact"><PublicNavIcon name="contact" /><span>{text.support}</span></Link></nav>
      <div className="public-community-nav-actions"><CommunityLanguageSwitch /><ThemeSwitch /><button type="button" className={`public-community-nav-menu-button ${mobileMenuOpen ? 'is-open' : ''}`} aria-expanded={mobileMenuOpen} aria-controls="public-community-mobile-menu" aria-label={mobileMenuOpen ? (language === 'en' ? 'Close menu' : 'បិទម៉ឺនុយ') : (language === 'en' ? 'Open menu' : 'បើកម៉ឺនុយ')} title={mobileMenuOpen ? (language === 'en' ? 'Close menu' : 'បិទម៉ឺនុយ') : (language === 'en' ? 'Open menu' : 'បើកម៉ឺនុយ')} onClick={() => setMobileMenuOpen((open) => !open)}><span aria-hidden="true">{mobileMenuOpen ? '×' : '☰'}</span></button>{!authLoading && (user ? <><Link to={dashboardPath} className="public-community-nav-button">{text.dashboard}</Link><button type="button" onClick={handleLogout} className="public-community-nav-logout">{text.signOut}</button></> : <><Link to="/login/student" className="public-community-nav-login">{text.login}</Link><Link to={dashboardPath} className="public-community-nav-button">{text.dashboard}</Link></>)}</div>
      <div id="public-community-mobile-menu" aria-hidden={!mobileMenuOpen} className={`public-community-mobile-menu ${mobileMenuOpen ? 'is-open' : 'is-closed'}`}>
      <nav className="public-community-mobile-menu-links"><Link to="/courses" onClick={() => setMobileMenuOpen(false)}><PublicNavIcon name="academy" /><span>{text.courses}</span></Link><Link to="/lab" onClick={() => setMobileMenuOpen(false)}><PublicNavIcon name="code" /><span>{language === "km" ? "មន្ទីរពិសោធន៍កូដ" : text.lab}</span></Link><Link to="/lab/library" onClick={() => setMobileMenuOpen(false)}><PublicNavIcon name="library" /><span>{language === "km" ? "បណ្ណាល័យភាសា" : text.labLibrary}</span></Link><Link to="/community" className="is-active" onClick={() => setMobileMenuOpen(false)}><PublicNavIcon name="community" /><span>{text.community}</span></Link><Link to="/about" onClick={() => setMobileMenuOpen(false)}><PublicNavIcon name="about" /><span>{text.why}</span></Link><Link to="/courses#faq" onClick={() => setMobileMenuOpen(false)}><PublicNavIcon name="faq" /><span>{text.faq}</span></Link><Link to="/contact" onClick={() => setMobileMenuOpen(false)}><PublicNavIcon name="contact" /><span>{text.support}</span></Link></nav>
        {!authLoading && <div className="public-community-mobile-menu-actions">{user ? <><Link to={dashboardPath} className="public-community-nav-button" onClick={() => setMobileMenuOpen(false)}>{text.dashboard}</Link><button type="button" onClick={handleLogout} className="public-community-nav-logout">{text.signOut}</button></> : <><Link to="/login/student" className="public-community-nav-login" onClick={() => setMobileMenuOpen(false)}>{text.login}</Link><Link to={dashboardPath} className="public-community-nav-button" onClick={() => setMobileMenuOpen(false)}>{text.dashboard}</Link></>}</div>}
      </div>
    </header>

    <main>
      <section className="public-community-hero">
        <div data-scroll-reveal className="public-community-hero-copy storefront-reveal"><p className="public-community-kicker">{text.heroKicker}</p><h1>{text.heroOne}<br /><span>{text.heroTwo}</span></h1><p>{displayName ? `${displayName}, ` : ''}{text.heroDescription}</p><div className="public-community-hero-actions"><Link to={communityPath} state={joinState} className="public-community-button public-community-button-primary">{user ? text.open : text.join} <span aria-hidden="true">→</span></Link><Link to="/courses#courses" className="public-community-button public-community-button-outline">{text.explore}</Link></div><div className="public-community-proof"><span><strong>{feed.members.length || '—'}</strong> {text.activeMembers}</span><span><strong>{feed.posts.length || '—'}</strong> {text.publicUpdates}</span><span><strong>24h</strong> {text.storyMoments}</span></div></div>
        <div data-scroll-reveal className="public-community-hero-art storefront-reveal" style={{ "--reveal-delay": "90ms" }}><div className="public-community-art-orbit public-community-art-orbit-one" /><div className="public-community-art-orbit public-community-art-orbit-two" /><div className="public-community-art-card"><div className="public-community-art-card-top"><span className="public-community-art-pill">CAMPUSFLOW</span><span>{text.community.toUpperCase()}</span></div><p>{language === 'km' ? <>ជំហានតូចៗ។<br /><strong>ការរីកចម្រើនពិតប្រាកដ។</strong></> : <>Small steps.<br /><strong>Real progress.</strong></>}</p><div className="public-community-art-steps"><span><b>01</b> {language === 'km' ? 'រៀន' : 'Learn'}</span><span><b>02</b> {language === 'km' ? 'ភ្ជាប់' : 'Connect'}</span><span><b>03</b> {language === 'km' ? 'រីកចម្រើន' : 'Grow'}</span></div></div><div className="public-community-floating-card"><span>+ {language === 'km' ? 'ទំនាក់ទំនងថ្មី' : 'New connections'}</span><strong>{language === 'km' ? 'កសាងរង្វង់របស់អ្នក' : 'Build your circle'}</strong><small>{language === 'km' ? 'សិស្ស · អតិថិជន · គ្រូ' : 'Students · Customers · Teachers'}</small></div></div>
      </section>

      <section className="public-community-section public-community-tools" aria-labelledby="community-tools-title">
        <div className="public-community-tools-heading"><div><p className="public-community-kicker">{text.communityToolsKicker}</p><h2 id="community-tools-title">{text.communityToolsTitle}</h2><p>{text.communityToolsDescription}</p></div><span className="public-community-tools-status"><i /> {user ? text.connected : text.signInToOpen}</span></div>
        <div className="public-community-tools-grid">{communityTools.map((tool) => <Link key={tool.to + tool.title} to={tool.to} state={!user ? { ...joinState, from: tool.to } : undefined} className={`public-community-tool public-community-tool-${tool.accent}`}><span className="public-community-tool-icon"><PublicNavIcon name={tool.icon} /></span><span className="public-community-tool-copy"><strong>{tool.title}</strong><small>{tool.description}</small></span><span className="public-community-tool-arrow" aria-hidden="true">↗</span></Link>)}</div>
      </section>

      <section className="public-community-section public-community-feed-layout"><div className="public-community-feed-column"><div className="public-community-section-heading"><div><p className="public-community-kicker">{text.feedKicker}</p><h2>{text.feedTitle}</h2><p>{text.feedDescription}</p></div><Link to={communityPath} state={joinState} className="public-community-small-link">{user ? text.openCommunity : text.signInToPost} →</Link></div>{error && <div className="public-community-alert">{error}</div>}{loading ? <div className="public-community-loading"><span /><span /><span /></div> : feed.posts.length ? <div className="public-community-post-list">{feed.posts.map((post) => <PublicPost key={post.id} post={post} text={text} />)}</div> : <div className="public-community-empty"><span>+</span><h3>{text.emptyTitle}</h3><p>{text.emptyDescription}</p><Link to="/register" className="public-community-small-link">{text.createAccount} →</Link></div>}</div><aside className="public-community-sidebar"><section className="public-community-side-card public-community-members-card"><div className="public-community-side-heading"><div><p className="public-community-kicker">{text.people}</p><h2>{text.growing}</h2></div><span className="public-community-side-dot" /></div><p>{text.peopleDescription}</p><div className="public-community-member-list">{feed.members.slice(0, 6).map((member) => <Link to={user ? `/community/profile/${member.id}` : '/login/student'} key={member.id} className="public-community-member"><UserAvatar person={member} size="public-small" /><span><strong>{member.fullName}</strong><small>{member.role === 'TEACHER' ? text.teacher : member.role === 'CUSTOMER' ? text.customer : text.student}</small></span><span aria-hidden="true">→</span></Link>)}</div>{!loading && !feed.members.length && <p className="public-community-muted">{language === 'km' ? 'សមាជិកថ្មីនឹងបង្ហាញនៅទីនេះ។' : 'New members will appear here soon។'}</p>}<Link to={communityPath} state={joinState} className="public-community-side-link">{text.meet} <span aria-hidden="true">→</span></Link></section><section className="public-community-side-card public-community-course-card"><span className="public-community-side-icon">+</span><p className="public-community-kicker">{text.keepLearning}</p><h2>{text.courseTitle}</h2><p>{text.courseDescription}</p><Link to="/courses#courses" className="public-community-side-link">{text.browseCourses} <span aria-hidden="true">→</span></Link></section></aside></section>
    </main>
    <SiteFooter />

    <footer className="public-community-footer"><Link to="/" className="public-community-brand"><span className="public-community-logo"><BrandLogo /></span><span><strong>Campus<span>Flow</span></strong><small>{text.marketplace}</small></span></Link><p>{text.footer}</p><span>© {new Date().getFullYear()} CampusFlow</span></footer>
    <SupportDock alwaysShow publicMode />
  </div></>;
}

function PublicPostLegacy({ post, text }) {
  const author = post.author || {};
  const communityText = useCommunityText();
  const [shareNotice, setShareNotice] = useState('');
  const share = async () => {
    setShareNotice('');
    try {
      const url = `${window.location.origin}/profile/${author.id || ''}#post-${post.id}`;
      if (navigator.share) await navigator.share({ title: author.fullName || 'CampusFlow', text: post.content.slice(0, 140), url });
      else await navigator.clipboard.writeText(url);
      setShareNotice(communityText.postLinkCopied);
    } catch (shareError) {
      if (shareError?.name !== 'AbortError') setShareNotice(communityText.shareFailed);
    }
  };
  return <article id={`post-${post.id}`} className="public-community-post"><div className="public-community-post-header"><div className="public-community-post-author"><UserAvatar person={author} size="public" /><div><strong>{author.fullName || 'CampusFlow member'}</strong><span>{author.role || 'Community member'} · {new Date(post.createdAt).toLocaleDateString()}</span></div></div><span className="public-community-post-badge">{text.public}</span></div><p className="public-community-post-content">{post.content}</p><CommunityMediaGallery post={post} itemClassName="public-community-post-image" alt="Community update" /><div className="public-community-post-footer"><span>{text.shared}{post.reactionCount ? ` · ♥ ${post.reactionCount}` : ''}</span><button type="button" onClick={share} className="public-community-post-share">↗ {communityText.share}</button>{shareNotice && <small>{shareNotice}</small>}<Link to="/login/student">{text.signInConnect} →</Link></div></article>;
}

function PublicPostContent({ post, text }) {
  const communityText = useCommunityText();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [reactionType, setReactionType] = useState(post.viewerReaction || null);
  const [reactionCount, setReactionCount] = useState(post.reactionCount || 0);
  const [reactionCounts, setReactionCounts] = useState(post.reactionCounts || {});
  const [reactionBusy, setReactionBusy] = useState(false);
  const [reactionMenuOpen, setReactionMenuOpen] = useState(false);
  const [notice, setNotice] = useState('');

  const toggleReaction = async (nextType) => {
    if (reactionBusy) return;
    if (!user) {
      navigate('/login/student', { state: { from: '/community' } });
      return;
    }
    const previous = { reactionType, reactionCount, reactionCounts };
    const optimistic = optimisticReactionState(reactionType, nextType, reactionCount, reactionCounts);
    setReactionType(optimistic.reactionType);
    setReactionCount(optimistic.reactionCount);
    setReactionCounts(optimistic.reactionCounts);
    setReactionMenuOpen(false);
    setReactionBusy(true);
    setNotice('');
    try {
      const result = unwrap(await (nextType ? api.post(`/api/posts/${post.id}/reaction`, { type: nextType }) : api.delete(`/api/posts/${post.id}/reaction`)));
      setReactionType(result.viewerReaction || null);
      setReactionCount(result.reactionCount || 0);
      setReactionCounts(result.reactionCounts || {});
    } catch (requestError) {
      setReactionType(previous.reactionType);
      setReactionCount(previous.reactionCount);
      setReactionCounts(previous.reactionCounts);
      setNotice(requestError.response?.data?.message || communityText.reactionFailed);
    } finally {
      setReactionBusy(false);
    }
  };

  return <article id={`post-${post.id}`} className="public-community-post"><div className="public-community-post-header"><div className="public-community-post-author"><UserAvatar person={post.author || {}} size="public" /><div><strong>{post.author?.fullName || 'CampusFlow member'}</strong><span>{post.author?.role || 'Community member'} · {new Date(post.createdAt).toLocaleDateString()}</span></div></div><span className="public-community-post-badge">{text.public}</span></div><p className="public-community-post-content">{post.content}</p><CommunityMediaGallery post={post} itemClassName="public-community-post-image" alt={communityText.postImageAlt} autoPlayOnView /><div className="public-community-post-footer"><ReactionPicker selected={reactionType} count={reactionCount} counts={reactionCounts} open={reactionMenuOpen} onToggle={() => setReactionMenuOpen((current) => !current)} onSelect={toggleReaction} disabled={reactionBusy} label={communityText.like} /><button type="button" onClick={() => setNotice(communityText.signInConnect)} className="public-community-post-share">↗ {communityText.share}</button>{notice && <small>{notice}</small>}<span>{text.shared}</span></div></article>;
}

function PublicPost({ post, text }) {
  return <article data-scroll-reveal className="public-community-post public-community-post-with-comments storefront-reveal"><PublicPostContent post={post} text={text} /><PostComments post={post} /></article>;
}

function CommunityLoading() {
  return <main className="public-community-loading-screen" aria-live="polite" aria-busy="true" aria-label="Loading"><div className="public-community-loader-card"><div className="public-community-loader-orbit"><span className="public-community-loader-logo"><BrandLogo alt="" /></span></div><div className="public-community-loader-progress"><span /></div><div className="public-community-loader-dots" aria-hidden="true"><span /><span /><span /></div></div></main>;
}
