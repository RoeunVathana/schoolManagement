import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useLanguage } from '../../context/LanguageContext';
import Friends from './Friends';
import Chat from './Chat';
import Groups from './Groups';

const labels = {
  en: {
    friends: ['Friends', 'Find your people, stay connected, and learn together.'],
    chat: ['Messages', 'Keep conversations with your friends and course contacts in one place.'],
    groups: ['Learning groups', 'Create focused spaces for courses, skills, and community projects.'],
    signIn: 'Sign in to open this community space',
    signInDescription: 'Your public CampusFlow community layout stays here. Sign in to use friends, messages, and group actions.',
    signInButton: 'Sign in',
    createAccount: 'Create account',
  },
  km: {
    friends: ['មិត្តភក្តិ', 'ស្វែងរកមនុស្សរបស់អ្នក ភ្ជាប់ទំនាក់ទំនង និងរៀនជាមួយគ្នា។'],
    chat: ['សារ', 'រក្សាការសន្ទនាជាមួយមិត្តភក្តិ និងទំនាក់ទំនងតាមវគ្គសិក្សានៅកន្លែងតែមួយ។'],
    groups: ['ក្រុមសិក្សា', 'បង្កើតកន្លែងសម្រាប់វគ្គសិក្សា ជំនាញ និងគម្រោងសហគមន៍។'],
    signIn: 'ចូលគណនីដើម្បីបើកកន្លែងសហគមន៍នេះ',
    signInDescription: 'ប្លង់សហគមន៍ CampusFlow សាធារណៈនៅតែមាននៅទីនេះ។ សូមចូលគណនីដើម្បីប្រើមិត្តភក្តិ សារ និងក្រុម។',
    signInButton: 'ចូលគណនី',
    createAccount: 'បង្កើតគណនី',
  },
};

const pages = { friends: Friends, chat: Chat, groups: Groups };

export default function PublicCommunityAccess({ page }) {
  const { user, loading } = useAuth();
  const { language } = useLanguage();
  const text = labels[language] || labels.en;
  const Page = pages[page];

  if (loading) return <section className="public-community-access-card"><span className="public-community-access-icon">+</span><p className="public-community-kicker">{text[page][0]}</p><h1>{text[page][0]}</h1><p>{text[page][1]}</p><div className="public-community-access-loading" aria-label={language === 'km' ? 'កំពុងផ្ទុក' : 'Loading'} /></section>;
  if (!user) return <section className="public-community-access-card"><span className="public-community-access-icon">{page === 'chat' ? '✦' : page === 'groups' ? '#' : '◎'}</span><p className="public-community-kicker">{text[page][0]}</p><h1>{text[page][0]}</h1><p>{text[page][1]}</p><div className="public-community-access-divider" /><h2>{text.signIn}</h2><p>{text.signInDescription}</p><div className="public-community-access-actions"><Link to="/login/student" className="public-community-button public-community-button-primary">{text.signInButton} <span aria-hidden="true">→</span></Link><Link to="/register" className="public-community-button public-community-button-outline">{text.createAccount}</Link></div></section>;
  return <Page />;
}
