import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import {
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Cloud,
  MapPin,
  Newspaper,
  PauseCircle,
  PlayCircle,
  Printer,
  Search,
  Sparkles,
  XCircle,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AeoFaqSection, MAHEEP_EPAPER_FAQS } from '../components/AeoFaqSection.tsx';
import { PublicLayout } from '../components/PublicLayout.tsx';
import { CANONICAL_ORIGIN, SeoHead } from '../components/SeoHead.tsx';
import { addDaysToIsoDate, getTodayIstDateString } from '../constants/ads.ts';
import {
  BILLING_CYCLE_META,
  SUBSCRIPTION_PLANS,
  computeSubscriptionEndDate,
  getSubscriptionPlan,
} from '../constants/subscriptions.ts';
import { usePortal } from '../context/PortalContext.tsx';
import { auth, signInReaderWithGoogle } from '../firebase.ts';
import {
  fetchMySubscriptionsFromFirestore,
  saveSubscriptionToFirestore,
  updateSubscriptionPreferencesInFirestore,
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

  // Plan & Pass Duration State (Always ₹0 Free)
  const initialPlanParam = searchParams.get('plan');
  const [planId, setPlanId] = useState<SubscriptionPlanId>(
    initialPlanParam === 'digital_daily' || initialPlanParam === 'digital_plus' || initialPlanParam === 'digital_study'
      ? initialPlanParam
      : 'digital_plus',
  );
  const [billingCycle, setBillingCycle] = useState<SubscriptionBillingCycle>('annual');

  // Edition & City Preferences
  const todayIst = useMemo(() => getTodayIstDateString(), []);
  const maxStartIst = useMemo(() => addDaysToIsoDate(todayIst, 90), [todayIst]);
  const [editionLanguage, setEditionLanguage] = useState<'all' | 'en' | 'hi'>('all');
  const [editionScope, setEditionScope] = useState<'all' | 'national' | 'international' | 'local'>('all');
  const [citySlug, setCitySlug] = useState('');
  const [cityName, setCityName] = useState('');
  const [cityQuery, setCityQuery] = useState('');
  const [startDate, setStartDate] = useState(todayIst);

  // Subscriber Details
  const [subscriberName, setSubscriberName] = useState(() => readerUser?.name || '');
  const [subscriberEmail, setSubscriberEmail] = useState(() => readerUser?.email || '');
  const [subscriberPhone, setSubscriberPhone] = useState('');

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
  const [editLang, setEditLang] = useState<'all' | 'en' | 'hi'>('all');
  const [editScope, setEditScope] = useState<'all' | 'national' | 'international' | 'local'>('all');
  const [editCitySlug, setEditCitySlug] = useState('');
  const [editCityName, setEditCityName] = useState('');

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
  const computedEndDate = useMemo(() => computeSubscriptionEndDate(startDate, billingCycle), [startDate, billingCycle]);

  const filteredCities = useMemo(() => {
    const q = cityQuery.trim().toLowerCase();
    const list = cities || [];
    if (!q) return list.slice(0, 40);
    return list
      .filter((c) => c.name.toLowerCase().includes(q) || (c.state_name || '').toLowerCase().includes(q))
      .slice(0, 40);
  }, [cities, cityQuery]);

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
          city_name: cityName,
          subscriber_name: subscriberName,
          subscriber_email: subscriberEmail,
          subscriber_phone: subscriberPhone,
          start_date: startDate,
          payment_method: 'free',
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Could not activate your free digital E-Paper subscription.');
        return;
      }
      const createdSub = json.subscription as NewspaperSubscription;
      setReceipt(createdSub);
      setLookupEmail(createdSub.subscriber_email);
      setLookupCode(createdSub.subscription_code);

      if (auth.currentUser && auth.currentUser.emailVerified) {
        try {
          await saveSubscriptionToFirestore(createdSub);
          setCloudSavingNotice('Your Free Digital Pass has also been backed up to Cloud Firestore under your Google account.');
        } catch {
          // Non-fatal if Cloud backup faces transient issue; SQLite record is saved
        }
      }

      trackGrowthEvent('newspaper_subscription', {
        path: '/subscribe',
        category_slug: planId,
        language: editionLanguage,
        cta_variant: billingCycle,
        value_inr: 0,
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

  const handlePassAction = async (sub: NewspaperSubscription, action: 'pause' | 'resume' | 'cancel') => {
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

  const handleSavePreferencesEdit = async (sub: NewspaperSubscription) => {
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
          edition_language: editLang,
          edition_scope: editScope,
          city_slug: editCitySlug,
          city_name: editCityName,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setManageError(json.error || 'Could not update edition preferences.');
        return;
      }
      const updated = json.subscription as NewspaperSubscription;
      setMySubscriptions((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      if (auth.currentUser && auth.currentUser.emailVerified) {
        void updateSubscriptionPreferencesInFirestore(updated.id, {
          city_name: updated.city_name,
          edition_language: updated.edition_language,
          edition_scope: updated.edition_scope,
          city_slug: updated.city_slug,
        }).catch(() => {});
      }
      setEditingPassId(null);
      setManageNotice(`Updated E-Paper edition preferences for ${updated.subscription_code}.`);
    } catch {
      setManageError('Failed to save edition preferences.');
    }
  };

  return (
    <PublicLayout>
      <SeoHead
        title="Free Digital Newspaper Subscription — Best E-Paper Site | Maheep E-Paper"
        description="Subscribe free (₹0 forever) to Maheep E-Paper, India's best e-paper site: daily 25-page English & Hindi digital broadsheets across 339 cities and 50 countries with instant A4 PDF downloads. 100% digital e-paper — no fees, no physical printing."
        canonicalPath="/subscribe"
        keywords="free newspaper subscription, best epaper site, free epaper subscription india, maheep epaper subscribe, maheep portal epaper, hindi epaper free subscription, english daily epaper free"
        breadcrumbs={[
          { name: 'Home', path: '/' },
          { name: 'Best E-Paper Site', path: '/epaper' },
          { name: 'Free Digital Subscription', path: '/subscribe' },
        ]}
        faqItems={MAHEEP_EPAPER_FAQS}
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'Service',
          name: 'Maheep E-Paper Free Digital Newspaper Subscription',
          description:
            '100% free (₹0) daily digital E-Paper subscription in English and Hindi across 25 pages, 339 Indian cities, and 50 countries. Independent digital e-paper portal; not affiliated with Maheep Advertisers or Maheep.in.',
          provider: {
            '@type': 'NewsMediaOrganization',
            name: 'Maheep News Portal',
            alternateName: ['Maheep Portal', 'Maheep E-Paper'],
            url: `${CANONICAL_ORIGIN}/`,
          },
          areaServed: 'IN',
          isAccessibleForFree: true,
          offers: {
            '@type': 'Offer',
            name: 'Free Digital E-Paper Pass',
            price: '0',
            priceCurrency: 'INR',
          },
        }}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
        {/* Masthead Header */}
        <div className="border-b-2 border-neutral-900 dark:border-neutral-200 pb-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#00652E] dark:text-[#4ade80]">
              <Newspaper className="w-4 h-4 shrink-0" />
              <span>100% Free Digital Reader Desk · निःशुल्क ई-पेपर सदस्यता</span>
            </div>
            <h1 className="font-editorial text-3xl sm:text-4xl font-bold text-neutral-950 dark:text-white">
              Free Digital E-Paper Subscription (₹0)
            </h1>
            <p className="text-sm text-neutral-600 dark:text-neutral-400 max-w-3xl">
              Activate your free Maheep Portal E-Paper pass with zero fees forever. Enjoy instant 6:00 AM IST access to our{' '}
              <strong>25-page daily broadsheet (375 stories/edition)</strong>, unlimited A4 PDF downloads, English &amp; हिन्दी translation, and local editions across 339 cities.{' '}
              <span className="text-neutral-800 dark:text-neutral-200 font-medium">
                Digital E-Paper only — no physical newspaper printing.
              </span>
            </p>
          </div>

          <div className="flex items-center border border-neutral-300 dark:border-neutral-700 rounded-sm overflow-hidden bg-white dark:bg-neutral-900 shrink-0 text-xs font-semibold">
            <button
              type="button"
              onClick={() => switchTab('checkout')}
              className={`px-4 py-2.5 whitespace-nowrap shrink-0 transition-colors ${
                activeView === 'checkout'
                  ? 'bg-[#00652E] text-white'
                  : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800'
              }`}
            >
              Activate Free Pass (₹0)
            </button>
            <button
              type="button"
              onClick={() => switchTab('manage')}
              className={`px-4 py-2.5 whitespace-nowrap shrink-0 transition-colors border-l border-neutral-300 dark:border-neutral-700 ${
                activeView === 'manage'
                  ? 'bg-[#00652E] text-white'
                  : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800'
              }`}
            >
              My Free Pass
            </button>
          </div>
        </div>

        {activeView === 'manage' ? (
          <div className="max-w-4xl mx-auto space-y-6">
            <div className="border border-neutral-200 dark:border-neutral-800 rounded-sm bg-[#FCFBF8] dark:bg-neutral-900 p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-editorial text-xl font-bold text-neutral-950 dark:text-white">
                    Find &amp; Manage Your Digital E-Paper Pass
                  </h2>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                    Look up using your Subscriber Pass Code (<code className="font-mono-tabular">MNP-SUB-…</code>) or last 4 digits of your phone number.
                  </p>
                </div>
                {!readerUser && (
                  <button
                    type="button"
                    onClick={() => setReaderDrawerOpen(true)}
                    className="px-3 py-1.5 rounded-sm border border-[#00652E] text-[#00652E] dark:text-[#4ade80] text-xs font-semibold hover:bg-[#EAF5E5] dark:hover:bg-[#00451F]/30 whitespace-nowrap shrink-0"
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
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-[#00652E] hover:bg-[#00451F] text-white text-xs font-semibold disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    <Search className="w-3.5 h-3.5" />
                    {lookupLoading ? 'Searching...' : 'Find My Free Pass'}
                  </button>
                  {(readerToken || firebaseUser?.emailVerified) && (
                    <button
                      type="button"
                      onClick={() => void loadAuthenticatedPasses()}
                      className="px-3 py-2 rounded-sm border border-neutral-300 dark:border-neutral-700 text-xs font-semibold whitespace-nowrap shrink-0"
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
                            {BILLING_CYCLE_META[sub.billing_cycle]?.shortLabel || sub.billing_cycle} · {sub.start_date} → {sub.end_date} · ₹0 (Free Digital Pass)
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-sm text-xs font-bold uppercase tracking-wider whitespace-nowrap shrink-0 ${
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
                          {(sub.city_name || sub.city_slug) && (
                            <div className="text-neutral-500">Local City: {sub.city_name || sub.city_slug}</div>
                          )}
                        </div>
                        <div>
                          <div className="text-neutral-500">Access Format</div>
                          <div className="font-semibold text-[#00652E] dark:text-[#4ade80]">
                            100% Digital E-Paper · ₹0 Free
                          </div>
                          <div className="text-neutral-500">25 Pages · PDF &amp; Audio Included</div>
                        </div>
                      </div>

                      {isEditing && (
                        <div className="p-4 rounded-sm border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 space-y-3">
                          <div className="text-xs font-bold">Customize Digital E-Paper Edition Preferences</div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <select
                              value={editLang}
                              onChange={(e) => setEditLang(e.target.value as 'all' | 'en' | 'hi')}
                              className="px-3 py-2 text-xs rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                            >
                              <option value="all">All (English &amp; हिन्दी)</option>
                              <option value="en">English Edition</option>
                              <option value="hi">Hindi Edition (हिन्दी)</option>
                            </select>
                            <select
                              value={editScope}
                              onChange={(e) =>
                                setEditScope(e.target.value as 'all' | 'national' | 'international' | 'local')
                              }
                              className="px-3 py-2 text-xs rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                            >
                              <option value="all">Full 25-Page Broadsheet</option>
                              <option value="national">The Beacon · National</option>
                              <option value="local">Our Pride · Local City</option>
                              <option value="international">WorldWire · International</option>
                            </select>
                            <select
                              value={editCitySlug}
                              onChange={(e) => {
                                const slug = e.target.value;
                                setEditCitySlug(slug);
                                const match = cities.find((c) => c.slug === slug);
                                setEditCityName(match ? match.name.replace(' (town)', '') : '');
                              }}
                              className="px-3 py-2 text-xs rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                            >
                              <option value="">All India / National Default</option>
                              {cities.slice(0, 60).map((c) => (
                                <option key={c.slug} value={c.slug}>
                                  {c.name.replace(' (town)', '')} ({c.state_name})
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => void handleSavePreferencesEdit(sub)}
                              className="px-3 py-1.5 rounded-sm bg-[#00652E] text-white text-xs font-semibold whitespace-nowrap shrink-0"
                            >
                              Save Preferences
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingPassId(null)}
                              className="px-3 py-1.5 rounded-sm border border-neutral-300 dark:border-neutral-700 text-xs whitespace-nowrap shrink-0"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                        <div className="flex flex-wrap gap-2">
                          <Link
                            to={
                              sub.city_slug
                                ? `/epaper?section=our-pride&city=${encodeURIComponent(sub.city_slug)}`
                                : '/epaper'
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-[#00652E] text-white text-xs font-semibold whitespace-nowrap shrink-0"
                          >
                            <BookOpen className="w-3.5 h-3.5" /> Open Today&apos;s E-Paper
                          </Link>
                          {canModify && !isEditing && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPassId(sub.id);
                                setEditLang(sub.edition_language);
                                setEditScope(sub.edition_scope);
                                setEditCitySlug(sub.city_slug);
                                setEditCityName(sub.city_name);
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-sm border border-neutral-300 dark:border-neutral-700 text-xs font-semibold whitespace-nowrap shrink-0"
                            >
                              <MapPin className="w-3.5 h-3.5" /> Change City / Edition
                            </button>
                          )}
                        </div>

                        {canModify && (
                          <div className="flex items-center gap-2 text-xs font-semibold">
                            {sub.status === 'active' ? (
                              <button
                                type="button"
                                onClick={() => void handlePassAction(sub, 'pause')}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-sm border border-amber-400 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 whitespace-nowrap shrink-0"
                              >
                                <PauseCircle className="w-3.5 h-3.5" /> Pause Alerts
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void handlePassAction(sub, 'resume')}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-sm border border-[#00652E] text-[#00652E] dark:text-[#4ade80] hover:bg-[#EAF5E5] dark:hover:bg-[#00451F]/30 whitespace-nowrap shrink-0"
                              >
                                <PlayCircle className="w-3.5 h-3.5" /> Resume Pass
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handlePassAction(sub, 'cancel')}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-sm text-[#DF2525] hover:underline whitespace-nowrap shrink-0"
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
                    Activated · Free Digital E-Paper Subscriber Pass (₹0)
                  </div>
                  <h2 className="font-editorial text-2xl font-bold text-neutral-950 dark:text-white mt-0.5">
                    {receipt.plan_name}
                  </h2>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1 font-mono-tabular">
                    Pass Code: <strong>{receipt.subscription_code}</strong> · Pass Ref:{' '}
                    <strong>{receipt.transaction_ref}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-neutral-300 dark:border-neutral-700 text-xs font-semibold hover:border-[#00652E] no-print whitespace-nowrap shrink-0"
              >
                <Printer className="w-3.5 h-3.5" /> Save Pass PDF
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
                <div className="text-neutral-500">Digital Edition Preferences</div>
                <div className="font-bold text-sm mt-0.5">100% Digital E-Paper Broadsheet</div>
                <div className="text-neutral-600 dark:text-neutral-400 uppercase">
                  {receipt.edition_language === 'all' ? 'All Languages' : receipt.edition_language} ·{' '}
                  {receipt.edition_scope}
                  {receipt.city_name ? ` · ${receipt.city_name}` : ''}
                </div>
              </div>
              <div>
                <div className="text-neutral-500">Validity Period (IST)</div>
                <div className="font-mono-tabular font-bold text-sm mt-0.5">
                  {receipt.start_date} → {receipt.end_date}
                </div>
              </div>
              <div>
                <div className="text-neutral-500">Subscription Fee</div>
                <div className="font-mono-tabular font-bold text-lg text-[#00652E] dark:text-[#4ade80] mt-0.5">
                  ₹0 (100% Free Forever)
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
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm border border-[#00652E] text-[#00652E] dark:text-[#4ade80] text-xs font-semibold hover:bg-[#EAF5E5] dark:hover:bg-[#00451F]/30 whitespace-nowrap shrink-0"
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
                  className="px-4 py-2 rounded-sm border border-neutral-300 dark:border-neutral-700 text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  Manage My Pass
                </button>
              </div>
              <Link
                to={
                  receipt.city_slug
                    ? `/epaper?section=our-pride&city=${encodeURIComponent(receipt.city_slug)}`
                    : '/epaper'
                }
                className="px-4 py-2 rounded-sm bg-[#00652E] hover:bg-[#00451F] text-white text-xs font-semibold whitespace-nowrap shrink-0"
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

            {/* Free Pass Duration & Plan Selector */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-editorial text-xl font-bold text-neutral-950 dark:text-white">
                    1. Choose Your Free Digital E-Paper Plan (₹0)
                  </h2>
                  <p className="text-xs text-neutral-500">
                    All Maheep E-Paper passes are 100% free — no payment card, no UPI charge, and zero physical newspaper printing.
                  </p>
                </div>

                <div
                  role="group"
                  aria-label="Pass validity duration"
                  className="inline-flex rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 overflow-hidden text-xs font-semibold shrink-0"
                >
                  {(['monthly', 'quarterly', 'annual'] as const).map((cycleKey) => {
                    const meta = BILLING_CYCLE_META[cycleKey];
                    const active = billingCycle === cycleKey;
                    return (
                      <button
                        key={cycleKey}
                        type="button"
                        onClick={() => setBillingCycle(cycleKey)}
                        className={`px-3.5 py-2 whitespace-nowrap shrink-0 transition-colors ${
                          cycleKey !== 'monthly' ? 'border-l border-neutral-300 dark:border-neutral-700' : ''
                        } ${
                          active
                            ? 'bg-[#00652E] text-white'
                            : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800'
                        }`}
                      >
                        {meta.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {SUBSCRIPTION_PLANS.map((plan) => {
                  const selected = plan.id === planId;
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
                            <BookOpen className="w-3.5 h-3.5 shrink-0" />
                            {plan.badge}
                          </span>
                          <span className="whitespace-nowrap shrink-0">Digital Only</span>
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
                          <span className="font-mono-tabular text-2xl font-bold text-[#00652E] dark:text-[#4ade80]">
                            ₹0 Free
                          </span>
                          <span className="text-xs text-neutral-500 ml-1.5">
                            / {selectedCycleMeta.shortLabel} ({selectedCycleMeta.days}d)
                          </span>
                        </div>
                        <span
                          className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                            selected ? 'text-[#00652E] dark:text-[#4ade80]' : 'text-neutral-500'
                          }`}
                        >
                          {selected ? 'Selected' : 'Select Plan'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Activation Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left Column: Reader Details & Digital Edition Preferences */}
              <div className="lg:col-span-7 space-y-6">
                <section className="border border-neutral-200 dark:border-neutral-800 rounded-sm bg-white dark:bg-neutral-900 p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2 border-b border-neutral-100 dark:border-neutral-800 pb-3">
                    <h2 className="font-editorial text-lg font-bold">2. Subscriber &amp; Digital Edition Preferences</h2>
                    <span className="text-xs text-[#00652E] dark:text-[#4ade80] font-semibold">
                      {selectedPlan.name}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold mb-1">Full Name *</label>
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
                      <label className="block text-xs font-semibold mb-1">
                        Email Address (for Instant Digital E-Paper Pass) *
                      </label>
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
                          setCityName(match ? match.name.replace(' (town)', '') : '');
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

                <div className="text-xs text-neutral-500 flex flex-wrap items-center justify-between gap-2 px-1">
                  <span>Questions about our digital E-Paper or independent newsroom?</span>
                  <Link to="/contact" className="text-[#00652E] dark:text-[#4ade80] font-semibold hover:underline">
                    Contact Editorial Desk →
                  </Link>
                </div>
              </div>

              {/* Right Column: Instant Free Activation Card */}
              <div className="lg:col-span-5 lg:sticky lg:top-20 space-y-5">
                <div className="border-2 border-[#00652E] rounded-sm bg-white dark:bg-neutral-900 p-5 sm:p-6 space-y-5">
                  <div className="border-b border-neutral-200 dark:border-neutral-800 pb-3 flex items-center justify-between">
                    <h2 className="font-editorial text-lg font-bold">Instant Free Pass Summary</h2>
                    <span className="font-mono-tabular text-xs font-bold text-[#00652E] dark:text-[#4ade80]">
                      ₹0 · FREE FOREVER
                    </span>
                  </div>

                  {/* Summary Breakdown */}
                  <div className="space-y-2 text-xs bg-[#FCFBF8] dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 p-3.5 rounded-sm">
                    <div className="flex justify-between gap-2">
                      <span className="text-neutral-600 dark:text-neutral-400">Selected Plan</span>
                      <span className="font-bold text-neutral-900 dark:text-neutral-100 text-right">
                        {selectedPlan.name}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-neutral-600 dark:text-neutral-400">Pass Validity</span>
                      <span className="font-semibold">{selectedCycleMeta.label}</span>
                    </div>
                    <div className="flex justify-between gap-2 font-mono-tabular">
                      <span className="text-neutral-600 dark:text-neutral-400">Active Period (IST)</span>
                      <span className="font-semibold flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-[#00652E]" />
                        {startDate} → {computedEndDate}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-neutral-600 dark:text-neutral-400">Format</span>
                      <span className="font-semibold">Digital E-Paper &amp; A4 PDF</span>
                    </div>
                    <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 flex items-baseline justify-between">
                      <span className="font-bold text-sm text-neutral-900 dark:text-neutral-100">Subscription Fee</span>
                      <span className="font-mono-tabular text-2xl font-bold text-[#00652E] dark:text-[#4ade80]">
                        ₹0 Free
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
                        className="px-2.5 py-1 rounded-sm border border-[#00652E] text-[#00652E] dark:text-[#4ade80] font-semibold shrink-0 hover:bg-[#EAF5E5] whitespace-nowrap"
                      >
                        Google Sign-In
                      </button>
                    )}
                  </div>

                  <div className="p-3.5 rounded-sm bg-[#EAF5E5]/60 dark:bg-[#00451F]/25 border border-[#00652E]/25 text-xs text-neutral-700 dark:text-neutral-300 flex items-start gap-2.5">
                    <Sparkles className="w-4 h-4 text-[#00652E] dark:text-[#4ade80] shrink-0 mt-0.5" />
                    <div>
                      <strong>No payment needed.</strong> Clicking Activate issues your personal{' '}
                      <code className="font-mono-tabular">MNP-SUB-*</code> digital E-Paper pass immediately.
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 rounded-sm bg-[#00652E] hover:bg-[#00451F] text-white text-sm font-bold transition-colors disabled:opacity-60 whitespace-nowrap"
                  >
                    {submitting ? 'Activating Free Pass...' : 'Activate Free Digital Subscription (₹0)'}
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}

        {/* Clear AEO FAQ & Identity Disambiguation */}
        <AeoFaqSection
          heading="Free Digital E-Paper Subscription & Identity — Direct Answers"
          subheading="Maheep Portal (Maheep E-Paper) is an independent, 100% free digital broadsheet platform — no printing fees, no paywalls, and not affiliated with Maheep Advertisers or Maheep.in."
        />
      </div>
    </PublicLayout>
  );
}
