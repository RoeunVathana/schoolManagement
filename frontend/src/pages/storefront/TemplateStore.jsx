import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api, { unwrap } from '../../api/axios';
import { useAuth } from '../../hooks/useAuth';
import { useLanguage } from '../../context/LanguageContext';

const empty = { title: '', slug: '', description: '', category: 'Website', framework: 'React', previewUrl: '', imageUrl: '', price: '', currency: 'USD', published: false };
const money = (value, currency) => `${Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${currency}`;

export default function TemplateStore() {
  const { user } = useAuth();
  const { language } = useLanguage();
  const km = language === 'km';
  const navigate = useNavigate();
  const admin = user?.role === 'ADMIN';
  const [templates, setTemplates] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [form, setForm] = useState(empty);
  const [editingId, setEditingId] = useState('');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    try {
      const [catalog, owned] = await Promise.all([
        api.get(admin ? '/templates/admin/all' : '/templates'),
        ['STUDENT', 'CUSTOMER'].includes(user?.role) ? api.get('/templates/mine/purchases') : Promise.resolve(null),
      ]);
      setTemplates(unwrap(catalog) || []);
      setPurchases(owned ? unwrap(owned) || [] : []);
    } catch (e) { setError(e.response?.data?.message || 'Could not load templates.'); }
  }, [admin, user?.role]);
  useEffect(() => { refresh(); }, [refresh]);
  const owned = new Set(purchases.map((purchase) => purchase.templateId));
  const save = async (event) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      const hasArchive = templates.some((template) => template.id === editingId && template.fileName);
      const response = editingId ? await api.patch(`/templates/admin/${editingId}`, { ...form, published: hasArchive && form.published }) : await api.post('/templates/admin', { ...form, published: false });
      const template = unwrap(response);
      if (file) { const data = new FormData(); data.append('file', file); await api.post(`/templates/admin/${template.id}/archive`, data, { timeout: 60000 }); }
      if (file && form.published) await api.patch(`/templates/admin/${template.id}`, { ...form, published: true });
      setNotice('Template saved. Publish it after uploading the ZIP archive.'); setForm(empty); setEditingId(''); setFile(null); await refresh();
    } catch (e) { setError(e.response?.data?.message || 'Could not save the template.'); }
    finally { setBusy(false); }
  };
  const add = async (id) => {
    if (!user || !['STUDENT', 'CUSTOMER'].includes(user.role)) { navigate('/login/student', { state: { from: '/templates' } }); return; }
    setBusy(true); setError('');
    try { await api.post('/business/cart/items', { templateId: id }); navigate('/plans#cart'); }
    catch (e) { setError(e.response?.data?.message || 'Could not add template to cart.'); }
    finally { setBusy(false); }
  };
  const download = async (template) => {
    setBusy(true); setError('');
    try {
      const response = await api.get(`/templates/${template.id}/download`, { responseType: 'blob', timeout: 60000 });
      const url = URL.createObjectURL(response.data); const link = document.createElement('a');
      link.href = url; link.download = `${template.slug}.zip`; document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) { setError(e.response?.data?.message || 'Could not download the template.'); }
    finally { setBusy(false); }
  };
  const field = (name) => (event) => setForm((current) => ({ ...current, [name]: event.target.type === 'checkbox' ? event.target.checked : event.target.value }));

  return <main className="min-h-screen bg-[#f5f9fc] px-4 pb-16 pt-8 text-[#10243f] dark:bg-[#0b1220] dark:text-white sm:px-7">
    <div className="mx-auto max-w-7xl"><header className="flex flex-wrap items-center justify-between gap-3"><Link to="/" className="text-xl font-black">Campus<span className="text-[#f06f5b]">Flow</span></Link><div className="flex gap-2"><Link to="/courses" className="rounded-xl border px-4 py-2 text-sm font-bold">{km ? 'វគ្គសិក្សា' : 'Courses'}</Link><Link to="/plans#cart" className="rounded-xl bg-[#10243f] px-4 py-2 text-sm font-bold text-white">{km ? 'កន្ត្រក' : 'Cart / checkout'}</Link></div></header>
      <div className="mt-9 rounded-[2rem] bg-[#10243f] px-6 py-9 text-white sm:px-10"><p className="text-xs font-bold uppercase tracking-[.18em] text-emerald-200">CampusFlow templates</p><h1 className="mt-3 text-3xl font-black sm:text-4xl">{km ? 'ទិញគំរូ UI សម្រាប់គម្រោងរបស់អ្នក' : 'UI templates for your next project'}</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-white/75">{km ? 'មើលគំរូជាមុន បង់ប្រាក់តាម KHQR ហើយទាញយកកូដបន្ទាប់ពីការទូទាត់បានបញ្ជាក់។' : 'Preview a template, pay with KHQR, and download the ZIP after payment is confirmed.'}</p></div>
      {error && <p role="alert" className="mt-5 rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{String(error)}</p>}{notice && <p role="status" className="mt-5 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">{notice}</p>}
      {admin && <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-[#111c30] sm:p-7"><h2 className="text-xl font-black">{editingId ? 'Edit template' : 'Add template'}</h2><form onSubmit={save} className="mt-5 grid max-w-4xl gap-4 sm:grid-cols-2">{[['title','Title'],['slug','Slug'],['category','Category'],['framework','Framework'],['previewUrl','Live preview URL (HTTPS)'],['imageUrl','Cover image URL (HTTPS)'],['price','Price']].map(([name,label]) => <label key={name} className="text-sm font-bold">{label}<input className="input mt-1.5" type={name === 'price' ? 'number' : 'text'} step={name === 'price' ? '0.01' : undefined} min={name === 'price' ? '0.01' : undefined} required={['title','price'].includes(name)} value={form[name]} onChange={field(name)} /></label>)}<label className="text-sm font-bold">Currency<select className="input mt-1.5" value={form.currency} onChange={field('currency')}><option>USD</option><option>KHR</option></select></label><label className="sm:col-span-2 text-sm font-bold">Description<textarea className="input mt-1.5 min-h-24" value={form.description} onChange={field('description')} /></label><label className="sm:col-span-2 text-sm font-bold">Template ZIP (up to 20 MB)<input className="mt-2 block w-full text-sm" type="file" accept=".zip,application/zip" onChange={(event) => setFile(event.target.files?.[0] || null)} /></label><label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" checked={form.published} onChange={field('published')} />Publish after ZIP upload</label><div className="flex gap-2 sm:col-span-2"><button disabled={busy} className="rounded-xl bg-[#10243f] px-5 py-3 text-sm font-bold text-white disabled:opacity-50">Save template</button>{editingId && <button type="button" onClick={() => { setEditingId(''); setForm(empty); setFile(null); }} className="rounded-xl border px-5 py-3 text-sm font-bold">Cancel</button>}</div></form></section>}
      {purchases.length > 0 && <section className="mt-10"><h2 className="text-2xl font-black">{km ? 'គំរូដែលខ្ញុំបានទិញ' : 'My purchased templates'}</h2><div className="mt-4 flex flex-wrap gap-3">{purchases.map((purchase) => <button key={purchase.templateId} type="button" disabled={busy} onClick={() => download(purchase.template)} className="rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white">↓ {purchase.template.title}</button>)}</div></section>}
      <section className="mt-10"><h2 className="text-2xl font-black">{km ? 'ជ្រើសរើសគំរូ' : 'Explore templates'}</h2>{templates.length ? <div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{templates.map((template) => <article key={template.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-[#111c30]"><div className="flex aspect-[16/10] items-center justify-center bg-gradient-to-br from-[#163455] to-[#188b87]">{template.imageUrl ? <img src={template.imageUrl} alt="" className="h-full w-full object-cover" /> : <span className="text-5xl font-black text-white/70">UI</span>}</div><div className="p-5"><div className="flex flex-wrap gap-2 text-xs font-bold text-emerald-700"><span>{template.category}</span><span>· {template.framework}</span>{admin && <span>· {template.published ? 'Published' : 'Draft'} · {template.fileName || 'No ZIP'}</span>}</div><h3 className="mt-2 text-xl font-black">{template.title}</h3><p className="mt-2 line-clamp-3 min-h-14 text-sm text-slate-500">{template.description || 'Ready to customize for your project.'}</p><p className="mt-4 text-2xl font-black">{money(template.price, template.currency)}</p><div className="mt-4 flex flex-wrap gap-2">{template.previewUrl && <a href={template.previewUrl} target="_blank" rel="noopener noreferrer" className="rounded-xl border px-4 py-2.5 text-sm font-bold">Live preview ↗</a>}{admin ? <button type="button" onClick={() => { setEditingId(template.id); setForm({ ...empty, ...template, price: String(template.price) }); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="rounded-xl bg-[#10243f] px-4 py-2.5 text-sm font-bold text-white">Edit</button> : owned.has(template.id) ? <button type="button" disabled={busy} onClick={() => download(template)} className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white">Download ZIP</button> : <button type="button" disabled={busy} onClick={() => add(template.id)} className="rounded-xl bg-[#10243f] px-4 py-2.5 text-sm font-bold text-white">{km ? 'បន្ថែមទៅកន្ត្រក' : 'Add to cart'}</button>}</div></div></article>)}</div> : <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-[#111c30]">{km ? 'មិនទាន់មានគំរូទេ។' : 'No templates published yet.'}</div>}</section>
    </div>
  </main>;
}
