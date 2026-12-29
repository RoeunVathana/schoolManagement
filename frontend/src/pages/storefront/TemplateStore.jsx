import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api, { unwrap } from '../../api/axios';
import BrandLogo from '../../components/BrandLogo';
import LanguageSwitcher from '../../components/LanguageSwitcher';
import PublicNavIcon from '../../components/PublicNavIcon';
import ThemeSwitch from '../../components/ThemeSwitch';
import { useAuth } from '../../hooks/useAuth';
import { useLanguage } from '../../context/LanguageContext';
import './template-store.css';

const empty = { title: '', slug: '', description: '', category: 'Website', framework: 'React', previewUrl: '', githubUrl: '', imageUrl: '', price: '', currency: 'USD', published: false };
const managerRoles = ['OWNER', 'ADMIN', 'TEACHER', 'STUDENT', 'CUSTOMER'];
const informationLinks = [
  { to: '/course/html', icon: 'academy', en: 'Academy', km: 'សាលា' },
  { to: '/lab', icon: 'code', en: 'Lab', km: 'មន្ទីរពិសោធន៍' },
  { to: '/lab/library', icon: 'library', en: 'Library', km: 'បណ្ណាល័យ' },
  { to: '/community', icon: 'community', en: 'Community', km: 'សហគមន៍' },
  { to: '/about', icon: 'about', en: 'About', km: 'អំពីយើង' },
  { to: '/courses#faq', icon: 'faq', en: 'FAQ', km: 'សំណួរញឹកញាប់' },
  { to: '/contact', icon: 'contact', en: 'Contact', km: 'ទំនាក់ទំនង' },
];
const money = (value, currency) => `${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${currency || 'USD'}`;
const normalize = (value) => String(value || '').trim().toLowerCase();

function TemplateMark({ template }) {
  const initials = String(template?.title || 'UI').split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'UI';
  return <span className="template-card-mark" aria-hidden="true">{initials}</span>;
}

function TemplateCardVisual({ template, children }) {
  const [imageFailed, setImageFailed] = useState(false);
  const showImage = Boolean(template?.imageUrl) && !imageFailed;

  return <div className="template-card-visual">
    {showImage ? <img src={template.imageUrl} alt="" loading="lazy" onError={() => setImageFailed(true)} /> : <div className="template-card-gradient">
      <TemplateMark template={template} />
      <span>{template?.framework || 'UI KIT'}</span>
    </div>}{children}
  </div>;
}

function Stat({ value, label }) {
  return <div className="template-hero-stat"><strong>{value}</strong><span>{label}</span></div>;
}

export default function TemplateStore({ dashboardMode = false }) {
  const { user } = useAuth();
  const { language } = useLanguage();
  const km = language === 'km';
  const navigate = useNavigate();
  const manager = managerRoles.includes(user?.role);
  const elevated = ['OWNER', 'ADMIN'].includes(user?.role);
  const [templates, setTemplates] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [form, setForm] = useState(empty);
  const [editingId, setEditingId] = useState('');
  const [file, setFile] = useState(null);
  const [coverFile, setCoverFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [studioOpen, setStudioOpen] = useState(false);
  const resetForm = () => { setForm(empty); setEditingId(''); setFile(null); setCoverFile(null); };

  useEffect(() => {
    if (!studioOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event) => { if (event.key === 'Escape' && !busy) { resetForm(); setStudioOpen(false); } };
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [busy, studioOpen]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [catalog, owned] = await Promise.all([
        api.get(manager ? '/templates/manage' : '/templates'),
        ['STUDENT', 'CUSTOMER'].includes(user?.role) ? api.get('/templates/mine/purchases') : Promise.resolve(null),
      ]);
      setTemplates(unwrap(catalog) || []);
      setPurchases(owned ? unwrap(owned) || [] : []);
      setError('');
    } catch (requestError) {
      setError(requestError.response?.data?.message || (km ? 'មិនអាចផ្ទុកគំរូបានទេ។' : 'Could not load templates.'));
    } finally { setLoading(false); }
  }, [km, manager, user?.role]);

  useEffect(() => { refresh(); }, [refresh]);

  const categories = useMemo(() => ['All', ...new Set(templates.map((template) => template.category).filter(Boolean))], [templates]);
  const visibleTemplates = useMemo(() => {
    const needle = normalize(query);
    return templates.filter((template) => {
      const matchesCategory = category === 'All' || template.category === category;
      const haystack = normalize(`${template.title} ${template.description} ${template.category} ${template.framework} ${template.createdBy?.fullName}`);
      return matchesCategory && (!needle || haystack.includes(needle));
    });
  }, [category, query, templates]);
  const owned = useMemo(() => new Set(purchases.map((purchase) => purchase.templateId)), [purchases]);
  const canEdit = (template) => elevated || template.createdById === user?.id;

  const editTemplate = (template) => {
    setEditingId(template.id);
    setForm({ ...empty, ...template, price: String(template.price), published: Boolean(template.published) });
    setFile(null);
    setCoverFile(null);
    setStudioOpen(true);
  };

  const openStudio = () => {
    resetForm();
    setError('');
    setNotice('');
    setStudioOpen(true);
  };

  const closeStudio = () => {
    if (busy) return;
    resetForm();
    setStudioOpen(false);
  };

  const save = async (event) => {
    event.preventDefault();
    setBusy(true); setError(''); setNotice('');
    try {
      const existing = editingId ? templates.find((template) => template.id === editingId) : null;
      const publish = Boolean(form.published && (file || existing?.fileName));
      const publishBeforeUpload = Boolean(editingId && publish && existing?.fileName);
      const payload = { ...form, published: publishBeforeUpload };
      const response = editingId ? await api.patch(`/templates/manage/${editingId}`, payload) : await api.post('/templates/manage', { ...payload, published: false });
      const saved = unwrap(response);
      if (file) {
        const data = new FormData();
        data.append('file', file);
        await api.post(`/templates/manage/${saved.id}/archive`, data, { timeout: 60000 });
      }
      if (coverFile) {
        const data = new FormData();
        data.append('cover', coverFile);
        await api.post(`/templates/manage/${saved.id}/cover`, data, { timeout: 60000 });
      }
      if (publish && (file || existing?.fileName)) await api.patch(`/templates/manage/${saved.id}`, { ...payload, published: true });
      setNotice(km ? 'បានរក្សាទុកគំរូដោយជោគជ័យ។' : (publish ? 'Template published successfully.' : 'Template saved as a draft.'));
      resetForm();
      setStudioOpen(false);
      await refresh();
    } catch (requestError) {
      setError(requestError.response?.data?.message || (km ? 'មិនអាចរក្សាទុកគំរូបានទេ។' : 'Could not save the template.'));
    } finally { setBusy(false); }
  };

  const remove = async (template) => {
    if (!window.confirm(km ? `លុបគំរូ «${template.title}» មែនទេ?` : `Delete “${template.title}”?`)) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await api.delete(`/templates/manage/${template.id}`);
      if (editingId === template.id) resetForm();
      setNotice(km ? 'បានលុបគំរូ។' : 'Template deleted.');
      await refresh();
    } catch (requestError) {
      setError(requestError.response?.data?.message || (km ? 'មិនអាចលុបគំរូបានទេ។' : 'Could not delete the template.'));
    } finally { setBusy(false); }
  };

  const add = async (id) => {
    if (!user || !['STUDENT', 'CUSTOMER'].includes(user.role)) { navigate('/login/student', { state: { from: '/templates' } }); return; }
    setBusy(true); setError('');
    try { await api.post('/business/cart/items', { templateId: id }); navigate('/plans#cart'); }
    catch (requestError) { setError(requestError.response?.data?.message || (km ? 'មិនអាចបន្ថែមទៅកន្ត្រកបានទេ។' : 'Could not add template to cart.')); }
    finally { setBusy(false); }
  };

  const download = async (template) => {
    setBusy(true); setError('');
    try {
      const response = await api.get(`/templates/${template.id}/download`, { responseType: 'blob', timeout: 60000 });
      const url = URL.createObjectURL(response.data); const link = document.createElement('a');
      link.href = url; link.download = `${template.slug}.zip`; document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (requestError) { setError(requestError.response?.data?.message || (km ? 'មិនអាចទាញយកបានទេ។' : 'Could not download the template.')); }
    finally { setBusy(false); }
  };

  const field = (name) => (event) => setForm((current) => ({ ...current, [name]: event.target.type === 'checkbox' ? event.target.checked : event.target.value }));

  return <main className={`template-store ${dashboardMode ? 'template-dashboard-mode' : ''}`}>
    {!dashboardMode && <header className="template-store-header">
      <Link to="/" className="template-store-brand" aria-label="CampusFlow home"><span className="template-store-brand-mark"><BrandLogo alt="" /></span><span><strong>Campus<span>Flow</span></strong><small>{km ? 'គំរូ UI សម្រាប់អ្នកបង្កើត' : 'CREATOR TEMPLATE MARKET'}</small></span></Link>
      <nav className="template-store-nav" aria-label={km ? 'ព័ត៌មាន CampusFlow' : 'CampusFlow information'}>
        {informationLinks.map((item) => <Link key={item.to} to={item.to}><PublicNavIcon name={item.icon} /><span>{km ? item.km : item.en}</span></Link>)}
        <Link className="is-active" to="/templates"><PublicNavIcon name="template" /><span>{km ? 'គំរូ UI' : 'Templates'}</span></Link>
      </nav>
      <div className="template-store-actions"><LanguageSwitcher variant="public" /><ThemeSwitch /><Link className="template-store-cart" to="/plans#cart"><PublicNavIcon name="dashboard" /><span>{km ? 'កន្ត្រក' : 'Cart'}</span></Link>{user ? <Link className="template-store-account" to={elevated ? '/admin/dashboard' : user.role === 'TEACHER' ? '/teacher/dashboard' : '/student/dashboard'}>{km ? 'ផ្ទាំងគ្រប់គ្រង' : 'Dashboard'}</Link> : <Link className="template-store-login" to="/login/student">{km ? 'ចូលគណនី' : 'Sign in'}</Link>}</div>
    </header>}

    {!dashboardMode && <section className="template-hero">
      <div className="template-hero-copy"><span className="template-eyebrow"><i /> {km ? 'ទីផ្សារគំរូ CampusFlow' : 'CAMPUSFLOW CREATOR MARKET'}</span><h1>{km ? 'បង្កើតអ្វីដែលមើលទៅអស្ចារ្យ។' : 'Ship beautiful interfaces faster.'}</h1><p>{km ? 'រកមើលគំរូ UI ដែលអាចប្រើបានភ្លាមៗ ឬបង្កើតគំរូផ្ទាល់ខ្លួនរបស់អ្នកសម្រាប់សហគមន៍ CampusFlow។' : 'Discover polished, production-ready UI kits made for modern products—or publish your own work for the next creator.'}</p><div className="template-hero-actions"><a href="#marketplace" className="template-primary-button">{km ? 'រកមើលគំរូ' : 'Explore templates'} <span>↘</span></a>{manager && <button type="button" className="template-ghost-button" onClick={openStudio}>{km ? 'បង្កើតគំរូ' : 'Create a template'} <span>＋</span></button>}</div></div>
      <div className="template-hero-art" aria-hidden="true"><div className="template-orbit template-orbit-one" /><div className="template-orbit template-orbit-two" /><div className="template-hero-card template-hero-card-back"><span>01</span><b>Design<br />systems</b></div><div className="template-hero-card template-hero-card-front"><span className="template-card-kicker">LIVE PREVIEW</span><strong>Build something<br /><em>remarkable.</em></strong><div className="template-hero-lines"><i /><i /><i /></div><span className="template-hero-chip">React · Tailwind · UI</span></div></div>
      <div className="template-hero-stats"><Stat value={`${templates.length || '—'}`} label={km ? 'គំរូក្នុងទីផ្សារ' : 'templates in market'} /><Stat value="20MB" label={km ? 'ទំហំ ZIP អតិបរមា' : 'max ZIP upload'} /><Stat value="KHQR" label={km ? 'ការទូទាត់មានសុវត្ថិភាព' : 'secure checkout'} /></div>
    </section>}

    <div className="template-store-content">
      {dashboardMode && <section className="template-dashboard-heading"><div><span className="template-section-kicker">DASHBOARD / TEMPLATES</span><h1>{km ? 'គ្រប់គ្រងគំរូ UI' : 'Template manager'}</h1><p>{km ? 'បង្កើត កែសម្រួល បញ្ចូលឯកសារ និងគ្រប់គ្រងគំរូរបស់អ្នកពីផ្ទាំងគ្រប់គ្រង។' : 'Create, edit, upload and publish UI templates without leaving your dashboard.'}</p></div><div className="template-dashboard-heading-actions"><button type="button" className="template-primary-button" onClick={openStudio}><span>＋</span>{km ? 'បង្កើតគំរូ' : 'New template'}</button><Link className="template-secondary-button" to="/templates">{km ? 'មើលទីផ្សារ' : 'View marketplace'}</Link></div></section>}
      {(error || notice) && <div className={`template-alert ${error ? 'is-error' : 'is-success'}`} role={error ? 'alert' : 'status'}><span>{error ? '!' : '✓'}</span>{error || notice}</div>}

      {manager && studioOpen && <div className="template-studio-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeStudio(); }}>
        <section className="template-studio" role="dialog" aria-modal="true" aria-labelledby="template-studio-title">
          <div className="template-studio-heading"><span><small>{elevated ? (km ? 'អ្នកគ្រប់គ្រង' : 'MANAGEMENT STUDIO') : (km ? 'អ្នកបង្កើត' : 'CREATOR STUDIO')}</small><strong id="template-studio-title">{editingId ? (km ? 'កែសម្រួលគំរូ' : 'Edit template') : (km ? 'បង្កើតគំរូថ្មី' : 'Create a new template')}</strong></span><button type="button" className="template-studio-close" onClick={closeStudio} aria-label={km ? 'បិទ' : 'Close'}>×</button></div>
          <form className="template-studio-form" onSubmit={save}><div className="template-form-intro"><span className="template-form-icon"><PublicNavIcon name="library" /></span><div><strong>{editingId ? (km ? 'ធ្វើឱ្យគំរូរបស់អ្នកកាន់តែល្អ' : 'Make your template even better') : (km ? 'ចែករំលែកការរចនារបស់អ្នក' : 'Share your design with the community')}</strong><p>{km ? 'បំពេញព័ត៌មានខាងក្រោម ហើយបញ្ចូល ZIP ដើម្បីបើកការទាញយក។' : 'Add the details below and upload a ZIP archive to enable secure downloads.'}</p></div></div><div className="template-form-grid"><label>Title<input value={form.title} onChange={field('title')} placeholder="e.g. Aurora Dashboard" required /></label><label>Slug<input value={form.slug} onChange={field('slug')} placeholder="aurora-dashboard" /></label><label>Category<input value={form.category} onChange={field('category')} placeholder="Dashboard" /></label><label>Framework<input value={form.framework} onChange={field('framework')} placeholder="React + Tailwind" /></label><label>Price<input type="number" min="0.01" step="0.01" value={form.price} onChange={field('price')} placeholder="49.00" required /></label><label>Currency<select value={form.currency} onChange={field('currency')}><option>USD</option><option>KHR</option></select></label><label className="template-form-wide">Live preview URL <input value={form.previewUrl} onChange={field('previewUrl')} placeholder="https://your-demo.com" /></label><label className="template-form-wide">GitHub URL <input value={form.githubUrl} onChange={field('githubUrl')} placeholder="https://github.com/your-name/your-project" /></label><label className="template-form-wide">Cover image URL <input value={form.imageUrl} onChange={field('imageUrl')} placeholder="https://images.example.com/cover.jpg" /></label><label className="template-upload template-form-wide"><span>Cover image file <small>PNG, JPG, JPEG or WEBP · max 50MB</small></span><input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => setCoverFile(event.target.files?.[0] || null)} />{coverFile && <em>{coverFile.name}</em>}</label><label className="template-form-wide">Description<textarea value={form.description} onChange={field('description')} placeholder="Tell creators what makes this template special." /></label><label className="template-upload template-form-wide"><span>Template ZIP <small>Max 20MB · .zip only</small></span><input type="file" accept=".zip,application/zip" onChange={(event) => setFile(event.target.files?.[0] || null)} />{file && <em>{file.name}</em>}</label></div><div className="template-studio-footer"><label className="template-publish-toggle"><input type="checkbox" checked={form.published} onChange={field('published')} /><span><strong>{km ? 'បោះពុម្ពនៅពេលរក្សាទុក' : 'Publish when saved'}</strong><small>{km ? 'គំរូត្រូវការឯកសារ ZIP មុនពេលបោះពុម្ព។' : 'A ZIP archive is required before publishing.'}</small></span></label><div className="template-form-actions"><button type="button" className="template-secondary-button" onClick={closeStudio}>{km ? 'បោះបង់' : 'Cancel'}</button><button disabled={busy} className="template-primary-button" type="submit">{busy ? 'Saving…' : editingId ? (km ? 'រក្សាទុកការកែប្រែ' : 'Save changes') : (km ? 'បង្កើតគំរូ' : 'Create template')}</button></div></div></form>
        </section>
      </div>}

      {purchases.length > 0 && <section className="template-purchases"><div><span className="template-section-kicker">YOUR LIBRARY</span><h2>{km ? 'គំរូដែលអ្នកបានទិញ' : 'Your purchased templates'}</h2></div><div className="template-purchase-list">{purchases.map((purchase) => <button key={purchase.templateId} type="button" disabled={busy} onClick={() => download(purchase.template)}><span>↓</span>{purchase.template.title}</button>)}</div></section>}

      <section id="marketplace" className="template-marketplace"><div className="template-section-heading"><div><span className="template-section-kicker">CURATED COLLECTION</span><h2>{km ? 'គំរូសម្រាប់គម្រោងបន្ទាប់របស់អ្នក' : 'Find your next starting point.'}</h2><p>{km ? 'គំរូដែលបានរៀបចំសម្រាប់អ្នកបង្កើតដែលចង់ចាប់ផ្តើមលឿន។' : 'A focused collection of thoughtful interfaces, ready to customize and ship.'}</p></div><div className="template-results-count">{visibleTemplates.length} <span>{km ? 'លទ្ធផល' : 'results'}</span></div></div><div className="template-toolbar"><label className="template-search"><PublicNavIcon name="search" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={km ? 'ស្វែងរកគំរូ...' : 'Search templates...'} aria-label={km ? 'ស្វែងរកគំរូ' : 'Search templates'} /></label><div className="template-filter-list" role="list" aria-label={km ? 'ប្រភេទគំរូ' : 'Template categories'}>{categories.map((item) => <button type="button" key={item} className={category === item ? 'is-active' : ''} onClick={() => setCategory(item)}>{item === 'All' ? (km ? 'ទាំងអស់' : 'All') : item}</button>)}</div></div>{loading ? <div className="template-empty"><span className="template-loader" /><p>{km ? 'កំពុងផ្ទុកគំរូ...' : 'Loading templates…'}</p></div> : visibleTemplates.length ? <div className="template-grid">{visibleTemplates.map((template, index) => { const mine = canEdit(template); const purchased = owned.has(template.id); return <article className={`template-card ${index === 0 && !dashboardMode ? 'is-featured' : ''}`} key={template.id}><TemplateCardVisual template={template}><div className="template-card-overlay"><span>{template.category || 'Interface'}</span>{!template.published && <span className="template-draft-pill">DRAFT</span>}</div><div className="template-card-links">{template.previewUrl && <a className="template-preview-pill" href={template.previewUrl} target="_blank" rel="noopener noreferrer">{km ? 'មើលសាកល្បង' : 'Live preview'} <span>↗</span></a>}{template.githubUrl && <a className="template-github-pill" href={template.githubUrl} target="_blank" rel="noopener noreferrer">GitHub <span>↗</span></a>}</div></TemplateCardVisual><div className="template-card-body"><div className="template-card-meta"><span>{template.framework || 'UI kit'}</span><span>{template.createdBy?.fullName || 'CampusFlow creator'}</span></div><h3>{template.title}</h3><p>{template.description || (km ? 'គំរូដែលអាចកែប្រែបានសម្រាប់គម្រោងរបស់អ្នក។' : 'A polished foundation ready to make your own.')}</p><div className="template-card-footer"><strong>{money(template.price, template.currency)}</strong><div className="template-card-actions">{mine && <><button type="button" className="template-icon-button" onClick={() => editTemplate(template)} aria-label={`Edit ${template.title}`}>✎</button><button type="button" className="template-icon-button is-danger" onClick={() => remove(template)} aria-label={`Delete ${template.title}`}>×</button></>}{purchased ? <button type="button" className="template-card-button is-owned" onClick={() => download(template)} disabled={busy}>↓ {km ? 'ទាញយក' : 'Download'}</button> : !mine && <button type="button" className="template-card-button" onClick={() => add(template.id)} disabled={busy}>{km ? 'ទិញគំរូ' : 'Get template'} <span>→</span></button>}</div></div></div></article>; })}</div> : <div className="template-empty"><span className="template-empty-orb">✦</span><h3>{km ? 'មិនទាន់មានគំរូទេ' : 'No templates found'}</h3><p>{km ? 'សាកល្បងពាក្យស្វែងរក ឬជ្រើសប្រភេទផ្សេងទៀត។' : 'Try another search term or category.'}</p></div>}</section>
    </div>
    {!dashboardMode && <footer className="template-store-footer"><Link to="/"><BrandLogo alt="" /> <strong>Campus<span>Flow</span></strong></Link><span>{km ? 'បង្កើត · ចែករំលែក · រីកចម្រើន' : 'Create · share · grow'}</span><Link to="/contact">{km ? 'ត្រូវការជំនួយ?' : 'Need help?'}</Link></footer>}
  </main>;
}
