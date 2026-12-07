import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import {
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  Home,
  MapPin,
  Newspaper,
  PauseCircle,
  PlayCircle,
  Printer,
  QrCode,
  Search,
  Smartphone,
  Truck,
  XCircle,
} from 'lucide-react';
import QRCode from 'qrcode';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PublicLayout } from '../components/PublicLayout.tsx';
import { CANONICAL_ORIGIN, SeoHead } from '../components/SeoHead.tsx';
import { MERCHANT_UPI_ID, MERCHANT_UPI_NAME, addDaysToIsoDate, getTodayIstDateString } from '../constants/ads.ts';
import {
  BILLING_CYCLE_META,
  SUBSCRIPTION_PLANS,
  computeSubscriptionEndDate,
  getSubscriptionAmountInr,
  getSubscriptionPlan,
} from '../constants/subscriptions.ts';
import { usePortal } from '../context/PortalContext.tsx';
import { auth, signInReaderWithGoogle } from '../firebase.ts';
import {
  fetchMySubscriptionsFromFirestore,
  saveSubscriptionToFirestore,
  updateSubscriptionDeliveryInFirestore,
  updateSubscriptionStatusInFirestore,
} from '../services/subscriptionsFirestore.ts';
import type {
  NewspaperSubscription,
  SubscriptionBillingCycle,
  SubscriptionPlanId,
} from '../types/news.ts';
import { trackGrowthEvent } from '../utils/utm.ts';

export function SubscribePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { cities, readerUser, readerToken, setReaderDrawerOpen } = usePortal();

  const initialTab = searchParams.get('tab') === 'manage' ? 'manage' : 'checkout';
  const [activeView, setActiveView] = useState<'checkout' | 'manage'>(initialTab);

  // Plan & Billing State
  const initialPlanParam = searchParams.get('plan');
  const [planId, setPlanId] = useState<SubscriptionPlanId>(
    initialPlanParam === 'digital_plus' || initialPlanParam === 'print_daily' || initialPlanParam === 'print_institutional'
      ? initialPlanParam
      : 'print_daily',
  );
  const [billingCycle, setBillingCycle] = useState<SubscriptionBillingCycle>('monthly');

  // Edition & Delivery Preferences
  const todayIst = useMemo(() => getTodayIstDateString(), []);
  const maxStartIst = useMemo(() => addDaysToIsoDate(todayIst, 90), [todayIst]);
  const [editionLanguage, setEditionLanguage] = useState<'all' | 'en' | 'hi'>('all');
  const [editionScope, setEditionScope] = useState<'all' | 'national' | 'international' | 'local'>('all');
  const [citySlug, setCitySlug] = useState('');
  const [cityQuery, setCityQuery] = useState('');
  const [startDate, setStartDate] = useState(todayIst);

  // Subscriber Details
  const [subscriberName, setSubscriberName] = useState(() => readerUser?.name || '');
  const [subscriberEmail, setSubscriberEmail] = useState(() => readerUser?.email || '');
  const [subscriberPhone, setSubscriberPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [cityName, setCityName] = useState('');
  const [pincode, setPincode] = useState('');

  // UPI Payment State
  const [upiRef, setUpiRef] = useState('');
  const [upiQrDataUrl, setUpiQrDataUrl] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);

  // Submission & Pass State
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<NewspaperSubscription | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(() => auth.currentUser);
  const [cloudSavingNotice, setCloudSavingNotice] = useState('');

  // Manage Pass Lookup State
  const [lookupEmail, setLookupEmail] = useState(() => readerUser?.email || '');
  const [lookupCode, setLookupCode] = useState('');
  const [lookupPhoneLast4, setLookupPhoneLast4] = useState('');
  const [mySubscriptions, setMySubscriptions] = useState<NewspaperSubscription[]>([]);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [manageError, setManageError] = useState('');
  const [manageNotice, setManageNotice] = useState('');
  const [editingPassId, setEditingPassId] = useState<string | null>(null);
  const [editAddress, setEditAddress] = useState('');
  const [editCityName, setEditCityName] = useState('');
  const [editPincode, setEditPincode] = useState('');

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => setFirebaseUser(user));
    return () => unsub();
  }, []);

  useEffect(() => {
    if (readerUser?.name && !subscriberName) setSubscriberName(readerUser.name);
    if (readerUser?.email) {
      if (!subscriberEmail) setSubscriberEmail(readerUser.email);
      if (!lookupEmail) setLookupEmail(readerUser.email);
    }
  }, [readerUser, subscriberName, subscriberEmail, lookupEmail]);

  const selectedPlan = useMemo(() => getSubscriptionPlan(planId), [planId]);
  const selectedCycleMeta = BILLING_CYCLE_META[billingCycle];
  const totalAmountInr = useMemo(() => getSubscriptionAmountInr(planId, billingCycle), [planId, billingCycle]);
  const computedEndDate = useMemo(() => computeSubscriptionEndDate(startDate, billingCycle), [startDate, billingCycle]);

  const filteredCities = useMemo(() => {
    const q = cityQuery.trim().toLowerCase();
    const list = cities || [];
    if (!q) return list.slice(0, 40);
    return list
      .filter((c) => c.name.toLowerCase().includes(q) || (c.state_name || '').toLowerCase().includes(q))
      .slice(0, 40);
  }, [cities, cityQuery]);

  const upiPaymentUri = useMemo(() => {
    const params = new URLSearchParams({
      pa: MERCHANT_UPI_ID,
      pn: MERCHANT_UPI_NAME,
      cu: 'INR',
      am: String(totalAmountInr),
      tn: `Maheep ${selectedPlan.name} (${selectedCycleMeta.shortLabel})`.slice(0, 60),
    });
    return `upi://pay?${params.toString()}`;
  }, [selectedPlan.name, selectedCycleMeta.shortLabel, totalAmountInr]);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(upiPaymentUri, {
      width: 240,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#000000', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setUpiQrDataUrl(url);
      })
      .catch(() => {
        if (active) setUpiQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [upiPaymentUri]);

  const handleCopyUpiAddress = async () => {
    try {
      await navigator.clipboard.writeText(MERCHANT_UPI_ID);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      // Ignore clipboard unavailability
    }
  };

  const switchTab = (next: 'checkout' | 'manage') => {
    setActiveView(next);
    setSearchParams(next === 'manage' ? { tab: 'manage' } : {}, { replace: true });
  };

  const loadAuthenticatedPasses = useCallback(async () => {
    if (!readerToken && !(firebaseUser && firebaseUser.emailVerified)) return;
    setLookupLoading(true);
    setManageError('');
    try {
      const mergedMap = new Map<string, NewspaperSubscription>();
      if (readerToken) {
        const res = await fetch('/api/subscriptions/lookup', {
          headers: { Authorization: `Bearer ${readerToken}` },
          cache: 'no-store',
        });
        if (res.ok) {
          const json = await res.json();
          for (const item of (json.subscriptions || []) as NewspaperSubscription[]) {
            mergedMap.set(item.subscription_code, item);
          }
        }
      }
      if (firebaseUser && firebaseUser.emailVerified) {
        const cloudList = await fetchMySubscriptionsFromFirestore().catch(() => [] as NewspaperSubscription[]);
        for (const item of cloudList) {
          if (!mergedMap.has(item.subscription_code)) {
            mergedMap.set(item.subscription_code, item);
          }
        }
      }
      setMySubscriptions(
        Array.from(mergedMap.values()).sort((a, b) => (a.created_at < b.created_at ? 1 : -1)),
      );
    } catch (err) {
      setManageError(err instanceof Error ? err.message : 'Unable to load your subscription passes.');
    } finally {
      setLookupLoading(false);
    }
  }, [firebaseUser, readerToken]);

  useEffect(() => {
    if (activeView === 'manage' && (readerToken || firebaseUser?.emailVerified)) {
      void loadAuthenticatedPasses();
    }
  }, [activeView, firebaseUser?.emailVerified, loadAuthenticatedPasses, readerToken]);

  const handleManualLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupLoading(true);
    setManageError('');
    setManageNotice('');
    try {
      const qs = new URLSearchParams();
      if (lookupEmail.trim()) qs.set('email', lookupEmail.trim());
      if (lookupCode.trim()) qs.set('code', lookupCode.trim().toUpperCase());
      if (lookupPhoneLast4.trim()) qs.set('phone_last4', lookupPhoneLast4.trim());

      const res = await fetch(`/api/subscriptions/lookup?${qs.toString()}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) {
        setManageError(json.error || 'Could not find matching subscription pass.');
        return;
      }
      const list = (json.subscriptions || []) as NewspaperSubscription[];
      setMySubscriptions(list);
      if (list.length === 0) {
        setManageNotice('No subscription passes matched those details.');
      }
    } catch {
      setManageError('Unable to look up subscription right now. Please try again.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setCloudSavingNotice('');

    const upiVal = upiRef.trim();
    const isValidUpiId = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,32}$/.test(upiVal);
    const isValidUtr = /^[a-zA-Z0-9]{8,30}$/.test(upiVal);
    if (!isValidUpiId && !isValidUtr) {
      setError('Please enter your UPI ID (e.g. yourname@okaxis) or the 12-digit UPI UTR / Transaction Ref after scanning the QR.');
      return;
    }

    if (selectedPlan.requiresAddress) {
      if (deliveryAddress.trim().length < 6) {
        setError('Please enter your complete street/house delivery address for Print Newspaper delivery.');
        return;
      }
      if (cityName.trim().length < 2) {
        setError('Please enter your delivery city or town name.');
        return;
      }
      if (!/^\d{6}$/.test(pincode.trim())) {
        setError('Please enter a valid 6-digit Indian postal PIN code.');
        return;
      }
    }

    const paymentDetails: Record<string, string> = isValidUtr ? { upi_utr: upiVal } : { upi_id: upiVal };

    setSubmitting(true);
    try {
      const res = await fetch('/api/subscriptions/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan_id: planId,
          billing_cycle: billingCycle,
          edition_language: editionLanguage,
          edition_scope: editionScope,
          city_slug: citySlug,
          subscriber_name: subscriberName,
          subscriber_email: subscriberEmail,
          subscriber_phone: subscriberPhone,
          delivery_address: deliveryAddress,
          city_name: cityName,
          pincode,
          start_date: startDate,
          payment_method: 'upi',
          payment_details: paymentDetails,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Could not complete newspaper subscription.');
        return;
      }
      const createdSub = json.subscription as NewspaperSubscription;
      setReceipt(createdSub);
      setLookupEmail(createdSub.subscriber_email);
      setLookupCode(createdSub.subscription_code);

      if (auth.currentUser && auth.currentUser.emailVerified) {
        try {
          await saveSubscriptionToFirestore(createdSub);
          setCloudSavingNotice('Your Subscriber Pass has also been backed up to Cloud Firestore under your Google account.');
        } catch {
          // Non-fatal if Firestore save hits transient issue; SQLite record is authoritative
        }
      }

      trackGrowthEvent('newspaper_subscription', {
        path: '/subscribe',
        category_slug: planId,
        language: editionLanguage,
        cta_variant: billingCycle,
        value_inr: createdSub.amount_inr,
        transaction_id: createdSub.transaction_ref,
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setError('Unable to reach the subscription server. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveReceiptToGoogleCloud = async () => {
    if (!receipt) return;
    setCloudSavingNotice('');
    try {
      let current = auth.currentUser;
      if (!current || !current.emailVerified) {
        const cred = await signInReaderWithGoogle();
        current = cred.user;
      }
      if (current && current.emailVerified) {
        await saveSubscriptionToFirestore(receipt);
        setCloudSavingNotice('Saved permanently to your Google Cloud Pass.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save pass to Google Cloud right now.');
    }
  };

  const handlePassAction = async (
    sub: NewspaperSubscription,
    action: 'pause' | 'resume' | 'cancel',
  ) => {
    if (action === 'cancel' && !window.confirm(`Cancel subscription ${sub.subscription_code}? This cannot be undone.`)) {
      return;
    }
    setManageError('');
    setManageNotice('');
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (readerToken) headers.Authorization = `Bearer ${readerToken}`;
      const res = await fetch('/api/subscriptions/status', {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          subscription_code: sub.subscription_code,
          email: lookupEmail.trim() || sub.subscriber_email,
          action,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setManageError(json.error || 'Could not update subscription status.');
        return;
      }
      const updated = json.subscription as NewspaperSubscription;
      setMySubscriptions((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      if (auth.currentUser && auth.currentUser.emailVerified) {
        void updateSubscriptionStatusInFirestore(updated.id, updated.status).catch(() => {});
      }
      setManageNotice(
        action === 'pause'
          ? `Subscription ${updated.subscription_code} paused.`
          : action === 'resume'
            ? `Subscription ${updated.subscription_code} resumed and active.`
            : `Subscription ${updated.subscription_code} cancelled.`,
      );
    } catch {
      setManageError('Failed to update subscription status.');
    }
  };

  const handleSaveAddressEdit = async (sub: NewspaperSubscription) => {
    setManageError('');
    setManageNotice('');
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (readerToken) headers.Authorization = `Bearer ${readerToken}`;
      const res = await fetch('/api/subscriptions/status', {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          subscription_code: sub.subscription_code,
          email: lookupEmail.trim() || sub.subscriber_email,
          delivery_address: editAddress,
          city_name: editCityName,
          pincode: editPincode,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setManageError(json.error || 'Could not update delivery address.');
        return;
      }
      const updated = json.subscription as NewspaperSubscription;
      setMySubscriptions((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      if (auth.currentUser && auth.currentUser.emailVerified) {
        void updateSubscriptionDeliveryInFirestore(updated.id, {
          delivery_address: updated.delivery_address,
          city_name: updated.city_name,
          pincode: updated.pincode,
          edition_language: updated.edition_language,
          edition_scope: updated.edition_scope,
          city_slug: updated.city_slug,
        }).catch(() => {});
      }
      setEditingPassId(null);
      setManageNotice(`Updated doorstep delivery details for ${updated.subscription_code}.`);
    } catch {
      setManageError('Failed to save delivery details.');
    }
  };

  const isPrintPlan = selectedPlan.requiresAddress;

  return (
    <PublicLayout>
      <SeoHead
        title="Newspaper Subscription — Print & Digital E-Paper | Maheep News Portal"
        description="Subscribe to Maheep Newspaper Print Home Delivery (₹149/mo) or Digital E-Paper Plus (₹49/mo) in English & Hindi via instant UPI QR checkout."
        canonicalPath="/subscribe"
        keywords="newspaper subscription india, maheep newspaper subscription, hindi newspaper home delivery, digital epaper subscription, subscribe maheep epaper"
        breadcrumbs={[
          { name: 'Home', path: '/' },
          { name: 'Newspaper Subscription', path: '/subscribe' },
        ]}
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'Service',
          name: 'Maheep Newspaper Print & Digital Subscription',
          provider: {
            '@type': 'NewsMediaOrganization',
            name: 'Maheep News Portal',
            url: `${CANONICAL_ORIGIN}/`,
          },
          areaServed: 'IN',
        }}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
        {/* Masthead Header */}
        <div className="border-b-2 border-neutral-900 dark:border-neutral-200 pb-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#00652E] dark:text-[#4ade80]">
              <Newspaper className="w-4 h-4" />
              <span>Circulation &amp; Subscriber Desk · समाचार पत्र सदस्यता डेस्क</span>
            </div>
            <h1 className="font-editorial text-3xl sm:text-4xl font-bold text-neutral-950 dark:text-white">
              Maheep Daily Newspaper Subscription
            </h1>
            <p className="text-sm text-neutral-600 dark:text-neutral-400 max-w-3xl">
              Get daily morning <strong>Print Home Delivery</strong> across India or upgrade to{' '}
              <strong>Digital E-Paper Plus</strong> with 6:00 AM IST A4 PDF inbox delivery, ad-free reading, and full 365-day broadsheet archives. Quick UPI QR checkout.
            </p>
          </div>

          <div className="flex items-center border border-neutral-300 dark:border-neutral-700 rounded-sm overflow-hidden bg-white dark:bg-neutral-900 shrink-0 text-xs font-semibold">
            <button
              type="button"
              onClick={() => switchTab('checkout')}
              className={`px-4 py-2.5 whitespace-nowrap transition-colors ${
                activeView === 'checkout'
                  ? 'bg-[#00652E] text-white'
                  : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800'
              }`}
            >
              Subscribe Now
            </button>
            <button
              type="button"
              onClick={() => switchTab('manage')}
              className={`px-4 py-2.5 whitespace-nowrap transition-colors border-l border-neutral-300 dark:border-neutral-700 ${
                activeView === 'manage'
                  ? 'bg-[#00652E] text-white'
                  : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800'
              }`}
            >
              My Subscription Pass
            </button>
          </div>
        </div>

        {activeView === 'manage' ? (
          <div className="max-w-4xl mx-auto space-y-6">
            <div className="border border-neutral-200 dark:border-neutral-800 rounded-sm bg-[#FCFBF8] dark:bg-neutral-900 p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-editorial text-xl font-bold text-neutral-950 dark:text-white">
                    Find &amp; Manage Your Subscriber Pass
                  </h2>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                    Look up using your Subscriber Pass Code (<code className="font-mono-tabular">MNP-SUB-…</code>) or last 4 digits of your phone number.
                  </p>
                </div>
                {!readerUser && (
                  <button
                    type="button"
                    onClick={() => setReaderDrawerOpen(true)}
                    className="px-3 py-1.5 rounded-sm border border-[#00652E] text-[#00652E] dark:text-[#4ade80] text-xs font-semibold hover:bg-[#EAF5E5] dark:hover:bg-[#00451F]/30 whitespace-nowrap"
                  >
                    Sign In to Auto-Load Passes
                  </button>
                )}
              </div>

              <form onSubmit={handleManualLookup} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold mb-1">Subscriber Email *</label>
                  <input
                    type="email"
                    required
                    value={lookupEmail}
                    onChange={(e) => setLookupEmail(e.target.value)}
                    placeholder="reader@example.com"
                    className="w-full px-3 py-2 text-sm rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Pass Code (Optional)</label>
                  <input
                    type="text"
                    value={lookupCode}
                    onChange={(e) => setLookupCode(e.target.value.toUpperCase())}
                    placeholder="MNP-SUB-XXXX"
                    className="w-full px-3 py-2 text-sm font-mono-tabular rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Or Phone Last 4 Digits</label>
                  <input
                    type="text"
                    maxLength={4}
                    value={lookupPhoneLast4}
                    onChange={(e) => setLookupPhoneLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="e.g. 4321"
                    className="w-full px-3 py-2 text-sm font-mono-tabular rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                  />
                </div>
                <div className="sm:col-span-4 flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={lookupLoading}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-[#00652E] hover:bg-[#00451F] text-white text-xs font-semibold disabled:opacity-60"
                  >
                    <Search className="w-3.5 h-3.5" />
                    {lookupLoading ? 'Searching...' : 'Find Subscription Pass'}
                  </button>
                  {(readerToken || firebaseUser?.emailVerified) && (
                    <button
                      type="button"
                      onClick={() => void loadAuthenticatedPasses()}
                      className="px-3 py-2 rounded-sm border border-neutral-300 dark:border-neutral-700 text-xs font-semibold"
                    >
                      Refresh My Passes
                    </button>
                  )}
                </div>
              </form>

              {manageError && (
                <div className="p-3 rounded-sm bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-[#DF2525]">
                  {manageError}
                </div>
              )}
              {manageNotice && (
                <div className="p-3 rounded-sm bg-[#EAF5E5] dark:bg-[#00451F]/40 border border-[#00652E]/30 text-xs text-[#00451F] dark:text-[#EAF5E5]">
                  {manageNotice}
                </div>
              )}
            </div>

            {mySubscriptions.length > 0 && (
              <div className="space-y-4">
                {mySubscriptions.map((sub) => {
                  const isEditing = editingPassId === sub.id;
                  const canModify = sub.status === 'active' || sub.status === 'paused';
                  return (
                    <div
                      key={sub.id}
                      className="border border-neutral-300 dark:border-neutral-700 rounded-sm bg-white dark:bg-neutral-900 p-5 space-y-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 pb-3">
                        <div>
                          <div className="text-xs font-mono-tabular font-bold text-[#00652E] dark:text-[#4ade80]">
                            {sub.subscription_code} · Ref {sub.transaction_ref}
                          </div>
                          <h3 className="font-editorial text-xl font-bold text-neutral-950 dark:text-white mt-0.5">
                            {sub.plan_name}
                          </h3>
                          <p className="text-xs text-neutral-500 mt-0.5 font-mono-tabular">
                            {sub.billing_cycle.toUpperCase()} · {sub.start_date} → {sub.end_date} · ₹{sub.amount_inr.toLocaleString('en-IN')}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-sm text-xs font-bold uppercase tracking-wider ${
                            sub.status === 'active'
                              ? 'bg-[#EAF5E5] text-[#00652E] dark:bg-[#00451F]/60 dark:text-[#4ade80]'
                              : sub.status === 'paused'
                                ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                                : 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400'
                          }`}
                        >
                          {sub.status}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                        <div>
                          <div className="text-neutral-500">Subscriber</div>
                          <div className="font-semibold">{sub.subscriber_name}</div>
                          <div className="text-neutral-500">{sub.subscriber_email}</div>
                        </div>
                        <div>
                          <div className="text-neutral-500">Edition Preference</div>
                          <div className="font-semibold uppercase">
                            {sub.edition_language === 'all' ? 'All Languages' : sub.edition_language} · {sub.edition_scope}
                          </div>
                          {sub.city_slug && <div className="text-neutral-500">Bureau: {sub.city_slug}</div>}
                        </div>
                        <div>
                          <div className="text-neutral-500">Fulfillment</div>
                          <div className="font-semibold">
                            {sub.delivery_type === 'digital' ? 'Digital E-Paper Plus' : 'Print Doorstep + Digital'}
                          </div>
                          {sub.delivery_address && (
                            <div className="text-neutral-600 dark:text-neutral-400">
                              {sub.delivery_address}, {sub.city_name} — {sub.pincode}
                            </div>
                          )}
                        </div>
                      </div>

                      {isEditing && sub.delivery_type !== 'digital' && (
                        <div className="p-4 rounded-sm border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 space-y-3">
                          <div className="text-xs font-bold">Update Doorstep Delivery Address</div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <input
                              type="text"
                              value={editAddress}
                              onChange={(e) => setEditAddress(e.target.value)}
                              placeholder="House / Street / Landmark"
                              className="sm:col-span-3 px-3 py-2 text-xs rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                            />
                            <input
                              type="text"
                              value={editCityName}
                              onChange={(e) => setEditCityName(e.target.value)}
                              placeholder="City / Town"
                              className="sm:col-span-2 px-3 py-2 text-xs rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                            />
                            <input
                              type="text"
                              maxLength={6}
                              value={editPincode}
                              onChange={(e) => setEditPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                              placeholder="6-digit PIN"
                              className="px-3 py-2 text-xs font-mono-tabular rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                            />
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => void handleSaveAddressEdit(sub)}
                              className="px-3 py-1.5 rounded-sm bg-[#00652E] text-white text-xs font-semibold"
                            >
                              Save Address
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingPassId(null)}
                              className="px-3 py-1.5 rounded-sm border border-neutral-300 dark:border-neutral-700 text-xs"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                        <div className="flex flex-wrap gap-2">
                          <Link
                            to="/epaper"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-[#00652E] text-white text-xs font-semibold"
                          >
                            <BookOpen className="w-3.5 h-3.5" /> Open Today&apos;s E-Paper
                          </Link>
                          {canModify && sub.delivery_type !== 'digital' && !isEditing && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPassId(sub.id);
                                setEditAddress(sub.delivery_address);
                                setEditCityName(sub.city_name);
                                setEditPincode(sub.pincode);
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-sm border border-neutral-300 dark:border-neutral-700 text-xs font-semibold"
                            >
                              <MapPin className="w-3.5 h-3.5" /> Change Address
                            </button>
                          )}
                        </div>

                        {canModify && (
                          <div className="flex items-center gap-2 text-xs font-semibold">
                            {sub.status === 'active' ? (
                              <button
                                type="button"
                                onClick={() => void handlePassAction(sub, 'pause')}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-sm border border-amber-400 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                              >
                                <PauseCircle className="w-3.5 h-3.5" /> Pause Delivery
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void handlePassAction(sub, 'resume')}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-sm border border-[#00652E] text-[#00652E] dark:text-[#4ade80] hover:bg-[#EAF5E5] dark:hover:bg-[#00451F]/30"
                              >
                                <PlayCircle className="w-3.5 h-3.5" /> Resume Delivery
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handlePassAction(sub, 'cancel')}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-sm text-[#DF2525] hover:underline"
                            >
                              <XCircle className="w-3.5 h-3.5" /> Cancel
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : receipt ? (
          <div className="max-w-3xl mx-auto border-2 border-[#00652E] rounded-sm bg-white dark:bg-neutral-900 p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-neutral-200 dark:border-neutral-800 pb-5">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-7 h-7 text-[#00652E] dark:text-[#4ade80] shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-[#00652E] dark:text-[#4ade80]">
                    Subscription Activated · Print &amp; Digital Subscriber Pass
                  </div>
                  <h2 className="font-editorial text-2xl font-bold text-neutral-950 dark:text-white mt-0.5">
                    {receipt.plan_name}
                  </h2>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1 font-mono-tabular">
                    Subscriber Pass: <strong>{receipt.subscription_code}</strong> · Receipt Ref:{' '}
                    <strong>{receipt.transaction_ref}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-neutral-300 dark:border-neutral-700 text-xs font-semibold hover:border-[#00652E] no-print"
              >
                <Printer className="w-3.5 h-3.5" /> Print Subscriber Pass
              </button>
            </div>

            {cloudSavingNotice && (
              <div className="p-3 rounded-sm bg-[#EAF5E5] dark:bg-[#00451F]/40 border border-[#00652E]/30 text-xs font-medium text-[#00451F] dark:text-[#EAF5E5] flex items-center gap-2">
                <Cloud className="w-4 h-4 shrink-0" />
                <span>{cloudSavingNotice}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-[#FCFBF8] dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 p-4 rounded-sm">
              <div>
                <div className="text-neutral-500">Subscriber</div>
                <div className="font-bold text-sm mt-0.5">{receipt.subscriber_name}</div>
                <div className="text-neutral-600 dark:text-neutral-400">
                  {receipt.subscriber_email} · {receipt.subscriber_phone}
                </div>
              </div>
              <div>
                <div className="text-neutral-500">Delivery &amp; Edition</div>
                <div className="font-bold text-sm mt-0.5">
                  {receipt.delivery_type === 'digital' ? 'Digital E-Paper Plus' : 'Print Home Delivery + Digital'}
                </div>
                <div className="text-neutral-600 dark:text-neutral-400 uppercase">
                  {receipt.edition_language === 'all' ? 'All Languages' : receipt.edition_language} · {receipt.edition_scope}
                </div>
              </div>
              {receipt.delivery_address && (
                <div className="sm:col-span-2">
                  <div className="text-neutral-500">Morning Newspaper Delivery Address</div>
                  <div className="font-semibold text-sm mt-0.5">
                    {receipt.delivery_address}, {receipt.city_name} — {receipt.pincode}
                  </div>
                </div>
              )}
              <div>
                <div className="text-neutral-500">Validity Period (IST)</div>
                <div className="font-mono-tabular font-bold text-sm mt-0.5">
                  {receipt.start_date} → {receipt.end_date}
                </div>
              </div>
              <div>
                <div className="text-neutral-500">Total Paid (UPI)</div>
                <div className="font-mono-tabular font-bold text-lg text-[#00652E] dark:text-[#4ade80] mt-0.5">
                  ₹{receipt.amount_inr.toLocaleString('en-IN')}
                </div>
                <div className="text-neutral-500">{receipt.payment_summary}</div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 no-print">
              <div className="flex flex-wrap gap-2">
                {!cloudSavingNotice && (
                  <button
                    type="button"
                    onClick={() => void handleSaveReceiptToGoogleCloud()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm border border-[#00652E] text-[#00652E] dark:text-[#4ade80] text-xs font-semibold hover:bg-[#EAF5E5] dark:hover:bg-[#00451F]/30"
                  >
                    <Cloud className="w-3.5 h-3.5" /> Save Pass to Google Account
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    switchTab('manage');
                    void handleManualLookup({ preventDefault: () => {} } as React.FormEvent);
                  }}
                  className="px-4 py-2 rounded-sm border border-neutral-300 dark:border-neutral-700 text-xs font-semibold"
                >
                  Manage My Subscription
                </button>
              </div>
              <Link
                to="/epaper"
                className="px-4 py-2 rounded-sm bg-[#00652E] hover:bg-[#00451F] text-white text-xs font-semibold"
              >
                Read Today&apos;s E-Paper →
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleCheckoutSubmit} className="space-y-8">
            {error && (
              <div className="p-3.5 rounded-sm bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-[#DF2525] font-medium">
                {error}
              </div>
            )}

            {/* Billing Cycle Segmented Control & Plan Selector */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-editorial text-xl font-bold text-neutral-950 dark:text-white">
                    1. Choose Subscription Plan &amp; Billing Duration
                  </h2>
                  <p className="text-xs text-neutral-500">
                    All online reading remains free; subscribe for doorstep print newspaper delivery or ad-free PDF inbox passes.
                  </p>
                </div>

                <div
                  role="group"
                  aria-label="Billing cycle"
                  className="inline-flex rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 overflow-hidden text-xs font-semibold"
                >
                  {(['monthly', 'quarterly', 'annual'] as const).map((cycleKey) => {
                    const meta = BILLING_CYCLE_META[cycleKey];
                    const active = billingCycle === cycleKey;
                    return (
                      <button
                        key={cycleKey}
                        type="button"
                        onClick={() => setBillingCycle(cycleKey)}
                        className={`px-3.5 py-2 whitespace-nowrap transition-colors ${
                          cycleKey !== 'monthly' ? 'border-l border-neutral-300 dark:border-neutral-700' : ''
                        } ${
                          active
                            ? 'bg-[#00652E] text-white'
                            : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800'
                        }`}
                      >
                        {meta.shortLabel}
                        {meta.savingsNote && (
                          <span className={`ml-1.5 text-[10px] ${active ? 'text-[#fde047]' : 'text-[#00652E] dark:text-[#4ade80]'}`}>
                            {meta.savingsNote}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {SUBSCRIPTION_PLANS.map((plan) => {
                  const selected = plan.id === planId;
                  const price = plan.pricesInr[billingCycle];
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => setPlanId(plan.id)}
                      className={`text-left rounded-sm border p-5 transition-colors flex flex-col justify-between gap-4 ${
                        selected
                          ? 'border-[#00652E] ring-1 ring-[#00652E] bg-[#EAF5E5]/35 dark:bg-[#00451F]/25'
                          : 'border-neutral-200 dark:border-neutral-800 bg-[#FCFBF8] dark:bg-neutral-900 hover:border-neutral-400'
                      }`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2 text-xs font-bold uppercase tracking-wider text-[#00652E] dark:text-[#4ade80]">
                          <span className="inline-flex items-center gap-1.5">
                            {plan.requiresAddress ? <Truck className="w-3.5 h-3.5" /> : <BookOpen className="w-3.5 h-3.5" />}
                            {plan.badge}
                          </span>
                          <span>{plan.requiresAddress ? 'Print + Digital' : 'Digital Only'}</span>
                        </div>
                        <div>
                          <h3 className="font-editorial text-xl font-bold text-neutral-950 dark:text-white">
                            {plan.name}
                          </h3>
                          <div className="text-xs text-neutral-500">{plan.hindiName}</div>
                        </div>
                        <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                          {plan.tagline}
                        </p>
                        <ul className="space-y-1.5 pt-1">
                          {plan.features.map((feat) => (
                            <li key={feat} className="flex items-start gap-2 text-xs text-neutral-700 dark:text-neutral-300">
                              <Check className="w-3.5 h-3.5 text-[#00652E] dark:text-[#4ade80] shrink-0 mt-0.5" />
                              <span>{feat}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 flex items-baseline justify-between">
                        <div>
                          <span className="font-mono-tabular text-2xl font-bold text-neutral-950 dark:text-white">
                            ₹{price.toLocaleString('en-IN')}
                          </span>
                          <span className="text-xs text-neutral-500 ml-1">
                            / {selectedCycleMeta.shortLabel} ({selectedCycleMeta.days}d)
                          </span>
                        </div>
                        <span
                          className={`text-xs font-semibold ${
                            selected ? 'text-[#00652E] dark:text-[#4ade80]' : 'text-neutral-500'
                          }`}
                        >
                          {selected ? 'Selected' : 'Choose Plan'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Checkout Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left Column: Subscriber & Delivery Details */}
              <div className="lg:col-span-7 space-y-6">
                <section className="border border-neutral-200 dark:border-neutral-800 rounded-sm bg-white dark:bg-neutral-900 p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2 border-b border-neutral-100 dark:border-neutral-800 pb-3">
                    <h2 className="font-editorial text-lg font-bold">2. Subscriber &amp; Edition Preferences</h2>
                    <span className="text-xs text-neutral-500">{selectedPlan.name}</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold mb-1">Full Name / Organization *</label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={120}
                        value={subscriberName}
                        onChange={(e) => setSubscriberName(e.target.value)}
                        placeholder="e.g. Rajesh Sharma"
                        className="w-full px-3 py-2 text-sm rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Phone / WhatsApp Number *</label>
                      <input
                        type="tel"
                        required
                        minLength={7}
                        maxLength={24}
                        value={subscriberPhone}
                        onChange={(e) => setSubscriberPhone(e.target.value)}
                        placeholder="+91 98XXXXXX10"
                        className="w-full px-3 py-2 text-sm rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold mb-1">Email Address (for Digital Pass &amp; Receipt) *</label>
                      <input
                        type="email"
                        required
                        maxLength={200}
                        value={subscriberEmail}
                        onChange={(e) => setSubscriberEmail(e.target.value)}
                        placeholder="subscriber@example.com"
                        className="w-full px-3 py-2 text-sm rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                    <div>
                      <label className="block text-xs font-semibold mb-1">Edition Language</label>
                      <select
                        value={editionLanguage}
                        onChange={(e) => setEditionLanguage(e.target.value as 'all' | 'en' | 'hi')}
                        className="w-full px-3 py-2 text-sm rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                      >
                        <option value="all">All (English &amp; हिन्दी)</option>
                        <option value="en">English Edition</option>
                        <option value="hi">Hindi Edition (हिन्दी)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Preferred Broadsheet Desk</label>
                      <select
                        value={editionScope}
                        onChange={(e) =>
                          setEditionScope(e.target.value as 'all' | 'national' | 'international' | 'local')
                        }
                        className="w-full px-3 py-2 text-sm rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                      >
                        <option value="all">Full 25-Page Broadsheet</option>
                        <option value="national">The Beacon · National</option>
                        <option value="local">Our Pride · Local City</option>
                        <option value="international">WorldWire · International</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Start Date (IST)</label>
                      <input
                        type="date"
                        required
                        min={todayIst}
                        max={maxStartIst}
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono-tabular rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Preferred Local City Edition (Optional — 339 Indian Cities)
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="search"
                        value={cityQuery}
                        onChange={(e) => setCityQuery(e.target.value)}
                        placeholder="Filter city (e.g. Jaipur, Lucknow, Pune)..."
                        className="px-3 py-2 text-xs rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                      />
                      <select
                        value={citySlug}
                        onChange={(e) => {
                          const slug = e.target.value;
                          setCitySlug(slug);
                          const match = cities.find((c) => c.slug === slug);
                          if (match && !cityName) setCityName(match.name.replace(' (town)', ''));
                        }}
                        className="px-3 py-2 text-xs rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                      >
                        <option value="">All India / National Default</option>
                        {filteredCities.map((c) => (
                          <option key={c.slug} value={c.slug}>
                            {c.name.replace(' (town)', '')} ({c.state_name})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </section>

                {/* Doorstep Delivery Address (for Print Plans) */}
                {isPrintPlan && (
                  <section className="border border-neutral-200 dark:border-neutral-800 rounded-sm bg-[#FCFBF8] dark:bg-neutral-900 p-5 sm:p-6 space-y-4">
                    <div className="flex items-center gap-2 border-b border-neutral-200 dark:border-neutral-800 pb-3">
                      <Home className="w-4 h-4 text-[#00652E] dark:text-[#4ade80]" />
                      <h2 className="font-editorial text-lg font-bold">
                        3. Morning Doorstep Print Delivery Address
                      </h2>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="sm:col-span-3">
                        <label className="block text-xs font-semibold mb-1">
                          House / Flat No., Building, Street &amp; Landmark *
                        </label>
                        <textarea
                          rows={2}
                          required={isPrintPlan}
                          maxLength={400}
                          value={deliveryAddress}
                          onChange={(e) => setDeliveryAddress(e.target.value)}
                          placeholder="e.g. B-42 Sector 14, Near Central Park, Main Road"
                          className="w-full px-3 py-2 text-sm rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold mb-1">City / Town *</label>
                        <input
                          type="text"
                          required={isPrintPlan}
                          maxLength={100}
                          value={cityName}
                          onChange={(e) => setCityName(e.target.value)}
                          placeholder="e.g. New Delhi, Bhopal, Jaipur"
                          className="w-full px-3 py-2 text-sm rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">6-Digit PIN Code *</label>
                        <input
                          type="text"
                          required={isPrintPlan}
                          maxLength={6}
                          inputMode="numeric"
                          value={pincode}
                          onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="e.g. 110001"
                          className="w-full px-3 py-2 text-sm font-mono-tabular rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                        />
                      </div>
                    </div>
                  </section>
                )}

                <div className="text-xs text-neutral-500 flex flex-wrap items-center justify-between gap-2 px-1">
                  <span>Looking only for free morning headline alerts?</span>
                  <Link to="/contact" className="text-[#00652E] dark:text-[#4ade80] font-semibold hover:underline">
                    Contact Editorial &amp; Circulation Desk →
                  </Link>
                </div>
              </div>

              {/* Right Column: Order Breakdown & UPI QR Checkout */}
              <div className="lg:col-span-5 lg:sticky lg:top-20 space-y-5">
                <div className="border-2 border-[#00652E] rounded-sm bg-white dark:bg-neutral-900 p-5 sm:p-6 space-y-5">
                  <div className="border-b border-neutral-200 dark:border-neutral-800 pb-3 flex items-center justify-between">
                    <h2 className="font-editorial text-lg font-bold">Order &amp; UPI Payment</h2>
                    <span className="font-mono-tabular text-xs font-bold text-[#00652E] dark:text-[#4ade80]">
                      UPI ONLY
                    </span>
                  </div>

                  {/* Summary Breakdown */}
                  <div className="space-y-2 text-xs bg-[#FCFBF8] dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 p-3.5 rounded-sm">
                    <div className="flex justify-between">
                      <span className="text-neutral-600 dark:text-neutral-400">Selected Plan</span>
                      <span className="font-bold text-neutral-900 dark:text-neutral-100">{selectedPlan.name}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-neutral-600 dark:text-neutral-400">Billing Duration</span>
                      <span className="font-semibold">{selectedCycleMeta.label}</span>
                    </div>
                    <div className="flex justify-between font-mono-tabular">
                      <span className="text-neutral-600 dark:text-neutral-400">Active Period (IST)</span>
                      <span className="font-semibold flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-[#00652E]" />
                        {startDate} → {computedEndDate}
                      </span>
                    </div>
                    <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 flex items-baseline justify-between">
                      <span className="font-bold text-sm text-neutral-900 dark:text-neutral-100">Total Payable</span>
                      <span className="font-mono-tabular text-2xl font-bold text-[#00652E] dark:text-[#4ade80]">
                        ₹{totalAmountInr.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>

                  {/* Optional Google Cloud Pass Backup */}
                  <div className="p-3 rounded-sm border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <Cloud className="w-4 h-4 text-[#00652E] dark:text-[#4ade80] shrink-0" />
                      <span className="truncate text-neutral-700 dark:text-neutral-300">
                        {firebaseUser?.emailVerified
                          ? `Cloud Pass synced (${firebaseUser.email})`
                          : 'Sign in with Google to save pass to Cloud'}
                      </span>
                    </div>
                    {!firebaseUser?.emailVerified && (
                      <button
                        type="button"
                        onClick={() => void signInReaderWithGoogle().catch(() => {})}
                        className="px-2.5 py-1 rounded-sm border border-[#00652E] text-[#00652E] dark:text-[#4ade80] font-semibold shrink-0 hover:bg-[#EAF5E5]"
                      >
                        Google Sign-In
                      </button>
                    )}
                  </div>

                  {/* Live UPI QR Code Panel */}
                  <div className="border border-neutral-200 dark:border-neutral-800 rounded-sm p-4 bg-white dark:bg-neutral-950 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                          Scan &amp; Pay via Any UPI App
                        </div>
                        <div className="text-sm font-bold text-neutral-950 dark:text-white">
                          {MERCHANT_UPI_NAME}
                        </div>
                      </div>
                      <QrCode className="w-5 h-5 text-[#00652E] dark:text-[#4ade80]" />
                    </div>

                    <div className="flex flex-col items-center gap-2 py-2 bg-white rounded-sm border border-neutral-200">
                      {upiQrDataUrl ? (
                        <img
                          src={upiQrDataUrl}
                          alt={`UPI QR Code for ${MERCHANT_UPI_ID}`}
                          className="w-44 h-44 object-contain"
                        />
                      ) : (
                        <div className="w-44 h-44 flex items-center justify-center text-xs text-neutral-500">
                          Generating UPI QR...
                        </div>
                      )}
                      <div className="text-xs font-mono-tabular font-semibold text-neutral-900">
                        ₹{totalAmountInr.toLocaleString('en-IN')} · {MERCHANT_UPI_ID}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopyUpiAddress()}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-sm border border-neutral-300 dark:border-neutral-700 text-xs font-semibold hover:border-[#00652E]"
                      >
                        {copiedUpi ? <Check className="w-3.5 h-3.5 text-[#00652E]" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedUpi ? 'Copied UPI ID' : 'Copy UPI ID'}
                      </button>
                      <a
                        href={upiPaymentUri}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-sm bg-[#EAF5E5] text-[#00451F] border border-[#00652E]/30 text-xs font-semibold hover:bg-[#daf0d2]"
                      >
                        <Smartphone className="w-3.5 h-3.5" /> Open UPI App
                      </a>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Your UPI ID or 12-Digit UTR / Transaction Ref *
                      </label>
                      <input
                        type="text"
                        required
                        value={upiRef}
                        onChange={(e) => setUpiRef(e.target.value)}
                        placeholder="e.g. rajesh@okaxis or 412345678901"
                        className="w-full px-3 py-2 text-sm font-mono-tabular rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                      />
                      <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                        {['@okaxis', '@ybl', '@paytm', '@upi'].map((suffix) => (
                          <button
                            key={suffix}
                            type="button"
                            onClick={() => {
                              const base = upiRef.split('@')[0].replace(/[^a-zA-Z0-9._-]/g, '') || 'reader';
                              setUpiRef(`${base}${suffix}`);
                            }}
                            className="px-2 py-0.5 rounded-sm border border-neutral-300 dark:border-neutral-700 font-mono-tabular hover:border-[#00652E]"
                          >
                            {suffix}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 rounded-sm bg-[#00652E] hover:bg-[#00451F] text-white text-sm font-bold transition-colors disabled:opacity-60"
                  >
                    {submitting
                      ? 'Activating Subscription...'
                      : `Activate Subscription · ₹${totalAmountInr.toLocaleString('en-IN')} via UPI`}
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}
      </div>
    </PublicLayout>
  );
}
