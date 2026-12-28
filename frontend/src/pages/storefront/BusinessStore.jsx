import { useCallback, useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Link, useNavigate } from 'react-router-dom';
import api, { unwrap } from '../../api/axios';
import { useAuth } from '../../hooks/useAuth';
import { useLanguage } from '../../context/LanguageContext';
import BrandLogo from '../../components/BrandLogo';
import Modal from '../../components/Modal';

const money = (amount, currency = 'USD') => `${Number(amount || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${currency}`;
const sectionStyle = 'rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-[#111c30] sm:p-7';

function CheckoutDialog({ payment, onClose, onCheck, busy, error, km }) {
  const [qr, setQr] = useState('');
  useEffect(() => { let active = true; if (payment?.qrString) QRCode.toDataURL(payment.qrString, { width: 520, margin: 2, errorCorrectionLevel: 'M' }).then((image) => active && setQr(image)).catch(() => setQr('')); return () => { active = false; }; }, [payment?.qrString]);
  return <Modal open={Boolean(payment)} title={km ? 'បង់ប្រាក់តាម KHQR' : 'Pay your order'} onClose={onClose}>
    {payment && <div className="mx-auto max-w-lg text-center"><p className="text-xs font-extrabold uppercase tracking-[.18em] text-slate-400">Invoice {payment.invoiceNumber}</p><p className="mt-3 text-3xl font-black text-[#10243f] dark:text-white">{money(payment.amount, payment.currency)}</p><p className="mt-1 text-xs font-bold text-slate-500">{payment.status}</p>{payment.status === 'PENDING' && qr ? <img src={qr} alt="KHQR payment code" className="mx-auto mt-5 w-full max-w-[320px] rounded-2xl border border-slate-200 bg-white p-3" /> : <div className="mx-auto mt-5 flex min-h-56 items-center justify-center rounded-2xl bg-slate-50 text-sm font-bold text-slate-500 dark:bg-slate-900">{payment.status === 'PENDING' ? 'Preparing KHQR…' : payment.message || payment.status}</div>}<div className="mt-5 rounded-2xl bg-slate-50 p-4 text-left text-sm dark:bg-slate-900">{payment.items?.map((item, index) => <div key={`${item.title}-${index}`} className="flex justify-between gap-3 py-1"><span>{item.title}</span><b>{money(item.amount, item.currency)}</b></div>)}</div>{payment.status === 'PAID' && <p className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm font-bold text-emerald-700">{payment.message || 'Payment confirmed.'}</p>}{error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-left text-sm text-rose-700">{error}</p>}<div className="mt-5 flex flex-wrap justify-center gap-2">{payment.status === 'PENDING' && <button type="button" disabled={busy} onClick={onCheck} className="rounded-xl bg-[#10243f] px-5 py-3 text-sm font-extrabold text-white disabled:opacity-50">{busy ? 'Checking…' : km ? 'ពិនិត្យការទូទាត់' : 'Check payment'}</button>}<button type="button" onClick={onClose} className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-bold text-slate-600 dark:border-slate-700 dark:text-slate-200">{km ? 'បិទ' : 'Close'}</button></div></div>}
  </Modal>;
}

export default function BusinessStore() {
  const { user } = useAuth();
  const { language } = useLanguage();
  const km = language === 'km';
  const navigate = useNavigate();
  const [plans, setPlans] = useState([]);
  const [courses, setCourses] = useState([]);
  const [cart, setCart] = useState([]);
  const [orders, setOrders] = useState([]);
  const [waitlist, setWaitlist] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [referral, setReferral] = useState(null);
  const [couponCode, setCouponCode] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [payment, setPayment] = useState(null);
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [refundOrder, setRefundOrder] = useState('');
  const [refundReason, setRefundReason] = useState('');

  const refresh = useCallback(async () => {
    setError('');
    try {
      const [planResponse, courseResponse] = await Promise.all([api.get('/business/plans'), api.get('/storefront/courses')]);
      setPlans(unwrap(planResponse) || []);
      setCourses(unwrap(courseResponse) || []);
      if (['STUDENT', 'CUSTOMER'].includes(user?.role)) {
        const [cartResponse, orderResponse, waitResponse, referralResponse, subscriptionResponse] = await Promise.all([
          api.get('/business/cart'), api.get('/business/orders'), api.get('/business/waitlist'), api.get('/business/referrals'), api.get('/business/subscriptions'),
        ]);
        setCart(unwrap(cartResponse) || []); setOrders(unwrap(orderResponse) || []); setWaitlist(unwrap(waitResponse) || []); setReferral(unwrap(referralResponse)); setSubscriptions(unwrap(subscriptionResponse) || []);
      } else { setCart([]); setOrders([]); setWaitlist([]); setReferral(null); setSubscriptions([]); }
    } catch (e) { setError(e.response?.data?.message || (km ? 'មិនអាចផ្ទុកហាងបានទេ។' : 'Could not load the store.')); }
  }, [user?.id, user?.role, km]);
  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => { if (window.location.hash === '#cart' && cart.length) window.requestAnimationFrame(() => document.getElementById('cart')?.scrollIntoView({ block: 'start' })); }, [cart.length]);

  const add = async (selection) => {
    if (!user || !['STUDENT', 'CUSTOMER'].includes(user.role)) { navigate('/login/student', { state: { from: '/plans' } }); return; }
    setBusy(selection.courseId || selection.planId); setError(''); setMessage('');
    try { await api.post('/business/cart/items', selection); setMessage(km ? 'បានបន្ថែមទៅកន្ត្រក។' : 'Added to your cart.'); await refresh(); }
    catch (e) { setError(e.response?.data?.message || 'Could not add this item.'); }
    finally { setBusy(''); }
  };
  const remove = async (id) => { try { await api.delete(`/business/cart/items/${id}`); await refresh(); } catch (e) { setError(e.response?.data?.message || 'Could not remove this item.'); } };
  const checkout = async () => {
    if (!cart.length) return;
    setBusy('checkout'); setError(''); setMessage('');
    try { const response = await api.post('/business/cart/checkout', { couponCode, referralCode }); setPayment(unwrap(response)); }
    catch (e) { setError(e.response?.data?.message || 'Could not create your invoice.'); }
    finally { setBusy(''); }
  };
  const checkPayment = async () => {
    if (!payment?.publicToken || checking) return;
    setChecking(true); setError('');
    try { const response = await api.post(`/business/orders/${payment.publicToken}/check`); const next = unwrap(response); setPayment(next); if (next.status === 'PAID') { setMessage(km ? 'ការទូទាត់បានជោគជ័យ។' : 'Payment confirmed and your items are ready.'); await refresh(); } else if (next.message) setError(next.message); }
    catch (e) { setError(e.response?.data?.message || 'Could not verify payment.'); }
    finally { setChecking(false); }
  };
  useEffect(() => { if (!payment || payment.status !== 'PENDING') return undefined; const timer = window.setInterval(() => { if (!document.hidden) checkPayment(); }, 12000); return () => window.clearInterval(timer); }, [payment?.publicToken, payment?.status]);
  const requestRefund = async (orderId) => {
    try { await api.post('/business/refunds', { orderId, reason: refundReason }); setRefundOrder(''); setRefundReason(''); setMessage(km ? 'បានផ្ញើសំណើសងប្រាក់។' : 'Refund request sent for admin review.'); await refresh(); }
    catch (e) { setError(e.response?.data?.message || 'Could not send refund request.'); }
  };
  const activeSubscription = subscriptions.find((entry) => entry.status === 'PAID' && new Date(entry.startsAt).getTime() <= Date.now() && new Date(entry.endsAt).getTime() > Date.now());
  const membershipDiscount = Number(activeSubscription?.plan?.courseDiscount || 0);
  const total = useMemo(() => cart.reduce((sum, entry) => {
    const courseAmount = Number(entry.course?.salePrice ?? entry.course?.price ?? 0) * (1 - membershipDiscount / 100);
    return sum + Number(entry.course ? courseAmount : entry.template?.price ?? entry.plan?.price ?? 0);
  }, 0), [cart, membershipDiscount]);

  return <main className="min-h-screen bg-[#f5f9fc] px-4 pb-16 pt-6 text-[#10243f] dark:bg-[#0b1220] dark:text-slate-100 sm:px-7 lg:px-10">
    <header className="mx-auto flex max-w-7xl items-center justify-between gap-4"><Link to="/" className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white p-1.5 shadow"><BrandLogo /></span><span className="text-lg font-black">Campus<span className="text-[#f06f5b]">Flow</span></span></Link><div className="flex gap-2"><Link to="/templates" className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-extrabold dark:border-slate-700 dark:bg-[#111c30]">UI templates</Link><Link to="/courses" className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-extrabold dark:border-slate-700 dark:bg-[#111c30]">{km ? 'មើលវគ្គសិក្សា' : 'Browse courses'}</Link>{user && <Link to={user.role === 'ADMIN' ? '/admin/business' : '/student/dashboard'} className="rounded-xl bg-[#10243f] px-4 py-2.5 text-xs font-extrabold text-white dark:bg-[#229ed9]">{km ? 'គណនីរបស់ខ្ញុំ' : 'My account'}</Link>}</div></header>
    <section className="mx-auto mt-8 max-w-7xl rounded-[2rem] bg-gradient-to-br from-[#10243f] via-[#17486a] to-[#167b7d] px-6 py-9 text-white sm:px-10"><p className="text-xs font-black uppercase tracking-[.22em] text-[#a5f1dc]">{km ? 'ការសិក្សាបត់បែនតាមគោលដៅ' : 'Flexible learning plans'}</p><h1 className="mt-3 text-3xl font-black sm:text-4xl">{km ? 'ជ្រើសរើសវគ្គសិក្សា និងគម្រោងរបស់អ្នក' : 'Choose courses and a plan that fits'}</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-white/75">{km ? 'បន្ថែមវគ្គសិក្សាច្រើនទៅកន្ត្រក ហើយបង់ប្រាក់តាមវិក្កយបត្រតែមួយ។' : 'Add multiple courses to one cart and pay through a single KHQR invoice. Subscription renewals are manual.'}</p></section>
    {(error || message) && <div role={error ? 'alert' : 'status'} className={`mx-auto mt-5 max-w-7xl rounded-xl px-4 py-3 text-sm font-bold ${error ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-200' : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-200'}`}>{error || message}</div>}

    <section className="mx-auto mt-8 max-w-7xl"><div className="mb-4 flex items-end justify-between gap-3"><div><p className="text-xs font-black uppercase tracking-[.18em] text-[#f06f5b]">01 · Membership</p><h2 className="mt-1 text-2xl font-black">{km ? 'គម្រោងសមាជិកភាព' : 'Subscription plans'}</h2></div><p className="text-xs text-slate-500">{km ? 'បន្តដោយការទូទាត់ដោយដៃ' : 'Renew manually whenever your plan ends'}</p></div>{plans.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{plans.map((plan) => <article key={plan.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-[#111c30]"><span className="rounded-full bg-[#e4f8ef] px-3 py-1 text-[10px] font-black uppercase tracking-wide text-emerald-800">{plan.tier}</span><h3 className="mt-4 text-lg font-black">{plan.name}</h3><p className="mt-2 min-h-10 text-xs leading-5 text-slate-500">{plan.description || `${plan.interval.toLowerCase()} access · ${plan.durationDays} days`}</p><p className="mt-4 text-2xl font-black">{money(plan.price, plan.currency)}<span className="ml-1 text-xs font-bold text-slate-400">/ {plan.interval.toLowerCase()}</span></p>{Number(plan.courseDiscount) > 0 && <p className="mt-2 text-xs font-bold text-emerald-700">{plan.courseDiscount}% course discount</p>}<button type="button" disabled={busy === plan.id} onClick={() => add({ planId: plan.id })} className="mt-5 w-full rounded-xl bg-[#10243f] px-4 py-3 text-sm font-extrabold text-white disabled:opacity-50 dark:bg-[#229ed9]">{busy === plan.id ? 'Adding…' : (km ? 'បន្ថែមគម្រោង' : 'Add plan')}</button></article>)}</div> : <div className={sectionStyle}><p className="text-sm text-slate-500">{km ? 'មិនទាន់មានគម្រោងទេ។ សូមឱ្យអ្នកគ្រប់គ្រងបង្កើតគម្រោងជាមុន។' : 'No plans are published yet. An administrator can add monthly and yearly student or premium plans in Business.'}</p></div>}</section>

    <section className="mx-auto mt-10 max-w-7xl"><div className="mb-4"><p className="text-xs font-black uppercase tracking-[.18em] text-[#f06f5b]">02 · Courses</p><h2 className="mt-1 text-2xl font-black">{km ? 'បន្ថែមវគ្គសិក្សា' : 'Add courses to your cart'}</h2></div><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{courses.map((course) => { const full = course.maxStudents && course._count?.enrollments >= course.maxStudents; const alreadyWaiting = waitlist.some((item) => item.courseId === course.id && item.status !== 'CANCELLED'); return <article key={course.id} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-[#111c30]"><h3 className="font-black">{course.courseName}</h3><p className="mt-1 text-xs text-slate-500">{course.courseCode} · {course.level || 'All levels'}</p><p className="mt-4 text-xl font-black">{money(course.salePrice ?? course.price, course.currency)}</p>{course.maxStudents && <p className="mt-1 text-xs text-slate-500">{full ? (km ? 'ពេញ' : 'Full') : `${Math.max(0, course.maxStudents - (course._count?.enrollments || 0))} ${km ? 'កន្លែងនៅសល់' : 'seats left'}`}</p>}<button type="button" disabled={Boolean(busy) || full} onClick={() => add({ courseId: course.id })} className="mt-4 rounded-xl bg-[#10243f] px-4 py-3 text-sm font-extrabold text-white disabled:opacity-50 dark:bg-[#229ed9]">{busy === course.id ? 'Adding…' : (km ? 'បន្ថែមទៅកន្ត្រក' : 'Add to cart')}</button>{full && <button type="button" disabled={alreadyWaiting} onClick={async () => { try { await api.post(`/business/waitlist/${course.id}`); setMessage(km ? 'បានបញ្ចូលក្នុងបញ្ជីរង់ចាំ។' : 'You joined the waitlist.'); await refresh(); } catch (e) { setError(e.response?.data?.message || 'Could not join the waitlist.'); } }} className="mt-2 rounded-xl border border-emerald-200 px-4 py-2 text-xs font-bold text-emerald-800 disabled:opacity-50">{alreadyWaiting ? (km ? 'បានចូលបញ្ជីរង់ចាំ' : 'On waitlist') : (km ? 'ចូលបញ្ជីរង់ចាំ' : 'Join waitlist')}</button>}</article>; })}</div></section>

    {user && ['STUDENT', 'CUSTOMER'].includes(user.role) && <div id="cart" className="mx-auto mt-10 grid max-w-7xl gap-6 xl:grid-cols-[1.2fr_.8fr]"><section className={sectionStyle}><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-black">{km ? 'កន្ត្រកទិញទំនិញ' : 'Your cart'}</h2><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold dark:bg-slate-800">{cart.length} {km ? 'មុខ' : 'items'}</span></div>{cart.length ? <><div className="mt-4 divide-y divide-slate-100 dark:divide-slate-700">{cart.map((entry) => { const title = entry.course?.courseName || entry.plan?.name || entry.template?.title || 'Item'; const price = entry.course?.salePrice ?? entry.course?.price ?? entry.plan?.price ?? entry.template?.price; const cur = entry.course?.currency || entry.plan?.currency || entry.template?.currency; return <div key={entry.id} className="flex items-center justify-between gap-3 py-3"><div><p className="text-sm font-extrabold">{title}</p><p className="text-xs text-slate-500">{entry.course ? 'Course' : entry.template ? 'UI template' : `${entry.plan?.interval} plan`}</p></div><div className="flex items-center gap-3"><b className="text-sm">{money(price, cur)}</b><button type="button" onClick={() => remove(entry.id)} className="rounded-lg px-2 py-1 text-xs font-bold text-rose-600">{km ? 'លុប' : 'Remove'}</button></div></div>; })}</div><p className="mt-3 border-t border-slate-100 pt-4 text-right text-lg font-black dark:border-slate-700">{km ? 'សរុប' : 'Subtotal'}: {money(total, cart[0]?.course?.currency || cart[0]?.plan?.currency || cart[0]?.template?.currency || 'USD')}</p><div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="text-xs font-bold text-slate-500">Coupon<input value={couponCode} onChange={(event) => setCouponCode(event.target.value.toUpperCase())} className="input mt-1.5" placeholder="SAVE10" /></label><label className="text-xs font-bold text-slate-500">Referral code<input value={referralCode} onChange={(event) => setReferralCode(event.target.value.toUpperCase())} className="input mt-1.5" placeholder="Optional" /></label></div><button type="button" disabled={busy === 'checkout'} onClick={checkout} className="mt-4 w-full rounded-xl bg-[#0ca87b] px-4 py-3.5 text-sm font-black text-white disabled:opacity-50">{busy === 'checkout' ? 'Creating invoice…' : (km ? 'បន្តទៅបង់ប្រាក់' : 'Checkout with KHQR')}</button></> : <p className="mt-5 rounded-xl bg-slate-50 p-5 text-center text-sm text-slate-500 dark:bg-slate-900">{km ? 'កន្ត្រករបស់អ្នកទទេ។' : 'Your cart is empty. Add a course or subscription above.'}</p>}</section>
      <div className="space-y-6"><section className={sectionStyle}><h2 className="text-lg font-black">{km ? 'គម្រោងសមាជិកភាពសកម្ម' : 'Active membership'}</h2>{activeSubscription ? <><p className="mt-2 font-extrabold">{activeSubscription.plan?.name} · {activeSubscription.plan?.tier}</p><p className="mt-1 text-xs text-slate-500">{km ? 'ផុតកំណត់' : 'Renews manually · expires'} {new Date(activeSubscription.endsAt).toLocaleDateString()}</p>{membershipDiscount > 0 && <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-xs font-bold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">{membershipDiscount}% discount applied to courses in checkout.</p>}</> : <p className="mt-2 text-xs text-slate-500">{km ? 'មិនមានគម្រោងសកម្មទេ។' : 'No active subscription. Choose a plan above.'}</p>}</section><section className={sectionStyle}><h2 className="text-lg font-black">{km ? 'រង្វាន់ណែនាំមិត្ត' : 'Referral rewards'}</h2><p className="mt-2 text-xs leading-5 text-slate-500">{km ? 'អ្នកអាចទទួលបានរង្វាន់ 5% ដែលត្រូវបានអនុម័តដោយអ្នកគ្រប់គ្រង។' : 'Earn a 5% reward on a referred learner’s paid invoice, subject to admin approval.'}</p>{referral?.code && <div className="mt-4 flex items-center justify-between gap-2 rounded-xl bg-[#effcf7] p-3 dark:bg-emerald-950/30"><code className="font-black tracking-widest text-emerald-800 dark:text-emerald-200">{referral.code}</code><button type="button" onClick={() => navigator.clipboard?.writeText(referral.code)} className="rounded-lg bg-white px-3 py-2 text-xs font-bold dark:bg-slate-800">{km ? 'ចម្លង' : 'Copy'}</button></div>}<p className="mt-3 text-xs text-slate-500">{referral?.rewards?.length || 0} rewards · pending approval before payout</p></section><section className={sectionStyle}><h2 className="text-lg font-black">{km ? 'បញ្ជីរង់ចាំ' : 'Your waitlists'}</h2>{waitlist.length ? waitlist.map((row) => <div key={row.id} className="mt-3 flex justify-between gap-3 border-t border-slate-100 pt-3 text-sm dark:border-slate-700"><span>{row.course?.courseName}</span><b className="text-xs">{row.status}</b></div>) : <p className="mt-2 text-xs text-slate-500">{km ? 'មិនមានវគ្គក្នុងបញ្ជីរង់ចាំទេ។' : 'You have not joined a course waitlist.'}</p>}</section></div></div>}

    {user && ['STUDENT', 'CUSTOMER'].includes(user.role) && <section className={`mx-auto mt-8 max-w-7xl ${sectionStyle}`}><h2 className="text-xl font-black">{km ? 'ប្រវត្តិវិក្កយបត្រ' : 'Invoices and refund requests'}</h2>{orders.length ? <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-700">{orders.map((order) => <div key={order.id} className="py-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><b>{order.invoiceNumber}</b><p className="mt-1 text-xs text-slate-500">{order.items?.map((item) => item.title).join(' · ')}</p></div><div className="text-right"><b>{money(order.amount, order.currency)}</b><p className="mt-1 text-xs text-slate-500">{order.status} · {new Date(order.createdAt).toLocaleDateString()}</p></div></div>{order.status === 'PAID' && !order.refundRequests?.some((r) => ['PENDING', 'APPROVED', 'COMPLETED'].includes(r.status)) && <div className="mt-3">{refundOrder === order.id ? <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]"><textarea value={refundReason} onChange={(event) => setRefundReason(event.target.value)} className="input min-h-16" placeholder={km ? 'ពន្យល់មូលហេតុ...' : 'Explain the reason for your request…'} /><button type="button" onClick={() => requestRefund(order.id)} className="rounded-xl bg-[#10243f] px-4 py-2 text-xs font-bold text-white">Send request</button><button type="button" onClick={() => setRefundOrder('')} className="rounded-xl border px-4 py-2 text-xs font-bold">Cancel</button></div> : <button type="button" onClick={() => setRefundOrder(order.id)} className="text-xs font-bold text-rose-600">{km ? 'ស្នើសុំសងប្រាក់' : 'Request a refund'}</button>}</div>}{order.refundRequests?.map((r) => <p key={r.id} className="mt-2 text-xs text-slate-500">Refund request: {r.status}</p>)}</div>)}</div> : <p className="mt-3 text-sm text-slate-500">{km ? 'មិនទាន់មានវិក្កយបត្រទេ។' : 'No invoices yet.'}</p>}</section>}
    {!user && <div className="mx-auto mt-8 max-w-7xl rounded-2xl border border-slate-200 bg-white p-5 text-sm dark:border-slate-700 dark:bg-[#111c30]">{km ? 'ចូលគណនីជាសិស្ស ដើម្បីប្រើកន្ត្រក និងបញ្ជីរង់ចាំ។' : <>Sign in as a student to use your cart and waitlists. <Link className="font-bold text-sky-700" to="/login/student">Sign in</Link></>}</div>}
    <CheckoutDialog payment={payment} onClose={() => setPayment(null)} onCheck={checkPayment} busy={checking} error={error} km={km} />
  </main>;
}
