import { useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import BrandLogo from '../components/BrandLogo';
import CommunityLanguageSwitch from '../components/CommunityLanguageSwitch';
import PublicNavIcon from '../components/PublicNavIcon';
import SiteFooter from '../components/SiteFooter';
import SupportDock from '../components/SupportDock';
import ThemeSwitch from '../components/ThemeSwitch';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../context/LanguageContext';
import { roleHome } from '../utils/roles';

const copy = {
  en: { courses: 'Browse courses', lab: 'Lab', library: 'Library', community: 'Community', about: 'About', faq: 'FAQ', contact: 'Contact', login: 'Login', dashboard: 'Dashboard', signOut: 'Sign out', academy: 'Academy', back: 'Back to community' },
  km: { courses: 'មើលវគ្គសិក្សា', lab: 'មន្ទីរពិសោធន៍កូដ', library: 'បណ្ណាល័យភាសា', community: 'សហគមន៍', about: 'អំពីយើង', faq: 'សំណួរ', contact: 'ទំនាក់ទំនង', login: 'ចូលគណនី', dashboard: 'ផ្ទាំងគ្រប់គ្រង', signOut: 'ចាកចេញ', academy: 'សាលា CampusFlow', back: 'ត្រឡប់ទៅសហគមន៍' },
};

const navItems = [
  ['courses', '/courses', 'academy'],
  ['lab', '/lab', 'code'],
  ['library', '/lab/library', 'library'],
  ['community', '/community', 'community'],
  ['about', '/about', 'about'],
  ['faq', '/courses#faq', 'faq'],
  ['contact', '/contact', 'contact'],
];

export default function PublicCommunityLayout() {
  const { user, loading: authLoading, logout } = useAuth();
  const { language } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const text = copy[language] || copy.en;
  const dashboardPath = ['STUDENT', 'CUSTOMER'].includes(user?.role) ? '/student/dashboard' : (user ? roleHome(user.role) : '/student/dashboard');
  const isActive = (path) => path === '/community' ? location.pathname === '/community' : location.pathname.startsWith(path);

  const handleLogout = async () => {
    setMobileMenuOpen(false);
    await logout();
    navigate('/community', { replace: true });
  };

  const renderNav = (mobile = false) => <nav className={mobile ? 'public-community-mobile-menu-links' : 'public-community-nav-links'} aria-label="Primary navigation">
    {navItems.map(([key, path, icon]) => <Link key={path} to={path} className={isActive(path) ? 'is-active' : ''} onClick={mobile ? () => setMobileMenuOpen(false) : undefined}><PublicNavIcon name={icon} /><span>{text[key]}</span></Link>)}
  </nav>;

  return <div className="public-community-page public-community-route-page">
    <header className="site-public-navbar public-community-nav">
      <Link to="/community" className="public-community-brand" onClick={() => setMobileMenuOpen(false)}><span className="public-community-logo"><BrandLogo /></span><span><strong>Campus<span>Flow</span></strong><small>{text.academy}</small></span></Link>
      {renderNav()}
      <div className="public-community-nav-actions"><CommunityLanguageSwitch /><ThemeSwitch /><button type="button" className={`public-community-nav-menu-button ${mobileMenuOpen ? 'is-open' : ''}`} aria-expanded={mobileMenuOpen} aria-controls="public-community-route-mobile-menu" aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'} onClick={() => setMobileMenuOpen((open) => !open)}><span aria-hidden="true">{mobileMenuOpen ? '×' : '☰'}</span></button>{!authLoading && (user ? <><Link to={dashboardPath} className="public-community-nav-button">{text.dashboard}</Link><button type="button" onClick={handleLogout} className="public-community-nav-logout">{text.signOut}</button></> : <><Link to="/login/student" className="public-community-nav-login">{text.login}</Link><Link to="/login/student" state={{ from: location.pathname }} className="public-community-nav-button">{text.dashboard}</Link></>)}</div>
      <div id="public-community-route-mobile-menu" aria-hidden={!mobileMenuOpen} className={`public-community-mobile-menu ${mobileMenuOpen ? 'is-open' : 'is-closed'}`}>{renderNav(true)}{!authLoading && <div className="public-community-mobile-menu-actions">{user ? <><Link to={dashboardPath} className="public-community-nav-button" onClick={() => setMobileMenuOpen(false)}>{text.dashboard}</Link><button type="button" onClick={handleLogout} className="public-community-nav-logout">{text.signOut}</button></> : <><Link to="/login/student" className="public-community-nav-login" onClick={() => setMobileMenuOpen(false)}>{text.login}</Link><Link to="/login/student" state={{ from: location.pathname }} className="public-community-nav-button" onClick={() => setMobileMenuOpen(false)}>{text.dashboard}</Link></>}</div>}</div>
    </header>
    <main className="public-community-route-main"><Link to="/community" className="public-community-route-back"><span aria-hidden="true">←</span><span>{text.back}</span></Link><Outlet /></main>
    <SiteFooter />
    <SupportDock alwaysShow publicMode />
  </div>;
}
