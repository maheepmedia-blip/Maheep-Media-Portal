import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import {
  Cloud,
  CloudOff,
  Download,
  LogOut,
  Newspaper,
  RefreshCw,
  Search,
  Trash2,
  Truck,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BILLING_CYCLE_META } from '../../constants/subscriptions.ts';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  auth,
  signInFirebaseAdminWithGoogle,
  signOutFirebaseAdmin,
} from '../../firebase.ts';
import {
  adminUpdateSubscriptionInFirestore,
  deleteSubscriptionFromFirestore,
  fetchAllSubscriptionsFromFirestore,
  saveSubscriptionToFirestore,
} from '../../services/subscriptionsFirestore.ts';
import type { NewspaperSubscription, SubscriptionStatus } from '../../types/news.ts';

interface AdminSubscriptionsPanelProps {
  token: string;
  onRefresh: () => void;
}

function csvEscape(value: string | number | undefined | null): string {
  const s = String(value ?? '').replace(/"/g, '""');
  return `"${s}"`;
}

export function AdminSubscriptionsPanel({ token, onRefresh }: AdminSubscriptionsPanelProps) {
  const [subscriptions, setSubscriptions] = useState<NewspaperSubscription[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | SubscriptionStatus>('all');
  const [deliveryFilter, setDeliveryFilter] = useState<'all' | 'digital' | 'print' | 'print_institutional'>('all');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Firebase Cloud Sync state
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(() => auth.currentUser);
  const [cloudSubs, setCloudSubs] = useState<NewspaperSubscription[]>([]);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [cloudStatusMsg, setCloudStatusMsg] = useState('');
  const hasSyncedOnceRef = useRef(false);

  const isVerifiedCloudAdmin = Boolean(
    firebaseUser && firebaseUser.emailVerified && firebaseUser.email === BOOTSTRAP_ADMIN_EMAIL,
  );

  const loadSubscriptions = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch('/api/admin/subscriptions', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not load subscriptions.');
      setSubscriptions(Array.isArray(json.subscriptions) ? json.subscriptions : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch subscriptions.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadSubscriptions();
  }, [loadSubscriptions]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      if (!user) {
        setCloudSubs([]);
        hasSyncedOnceRef.current = false;
      }
    });
    return () => unsub();
  }, []);

  const syncWithCloud = useCallback(async () => {
    if (!auth.currentUser || !auth.currentUser.emailVerified || auth.currentUser.email !== BOOTSTRAP_ADMIN_EMAIL) {
      return;
    }
    setCloudSyncing(true);
    setError('');
    try {
      const firestoreList = await fetchAllSubscriptionsFromFirestore();
      const cloudMap = new Map(firestoreList.map((s) => [s.id, s]));

      for (const localSub of subscriptions) {
        if (!cloudMap.has(localSub.id)) {
          await saveSubscriptionToFirestore(localSub);
        }
      }

      const refreshedCloud = await fetchAllSubscriptionsFromFirestore();
      setCloudSubs(refreshedCloud);

      if (refreshedCloud.length > 0 && token) {
        const res = await fetch('/api/admin/subscriptions/sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ subscriptions: refreshedCloud }),
        });
        if (res.ok) {
          await loadSubscriptions();
          onRefresh();
        }
      }

      setCloudStatusMsg(
        `Cloud Firestore synced (${refreshedCloud.length} newspaper subscription${refreshedCloud.length === 1 ? '' : 's'} backed up permanently).`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cloud sync failed.');
    } finally {
      setCloudSyncing(false);
    }
  }, [loadSubscriptions, onRefresh, subscriptions, token]);

  useEffect(() => {
    if (isVerifiedCloudAdmin && !hasSyncedOnceRef.current) {
      hasSyncedOnceRef.current = true;
      void syncWithCloud();
    }
  }, [isVerifiedCloudAdmin, syncWithCloud]);

  const handleConnectGoogle = async () => {
    setError('');
    try {
      const result = await signInFirebaseAdminWithGoogle();
      if (result.user.email !== BOOTSTRAP_ADMIN_EMAIL) {
        setError(
          `Signed in as ${result.user.email}, but Cloud Firestore admin sync is restricted to ${BOOTSTRAP_ADMIN_EMAIL}.`,
        );
      } else {
        hasSyncedOnceRef.current = false;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In was cancelled or failed.');
    }
  };

  // Merge SQLite & Cloud Firestore records cleanly
  const mergedSubs = useMemo(() => {
    const byId = new Map<string, NewspaperSubscription>();
    for (const s of cloudSubs) byId.set(s.id, s);
    for (const s of subscriptions) byId.set(s.id, s);
    return Array.from(byId.values()).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  }, [cloudSubs, subscriptions]);

  const displayedSubs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return mergedSubs.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (deliveryFilter !== 'all' && s.delivery_type !== deliveryFilter) return false;
      if (!q) return true;
      return (
        s.subscriber_name.toLowerCase().includes(q) ||
        s.subscriber_email.toLowerCase().includes(q) ||
        s.subscription_code.toLowerCase().includes(q) ||
        (s.city_name || '').toLowerCase().includes(q) ||
        (s.pincode || '').toLowerCase().includes(q) ||
        (s.transaction_ref || '').toLowerCase().includes(q)
      );
    });
  }, [deliveryFilter, mergedSubs, searchTerm, statusFilter]);

  const kpis = useMemo(() => {
    let activeTotal = 0;
    let activePrint = 0;
    let activeDigital = 0;
    let totalRevenueInr = 0;
    for (const s of mergedSubs) {
      if (s.status === 'active') {
        activeTotal += 1;
        if (s.delivery_type === 'print' || s.delivery_type === 'print_institutional') activePrint += 1;
        else activeDigital += 1;
      }
      if (s.status !== 'cancelled') {
        totalRevenueInr += Number(s.amount_inr || 0);
      }
    }
    return { activeTotal, activePrint, activeDigital, totalRevenueInr };
  }, [mergedSubs]);

  const handleStatusChange = async (sub: NewspaperSubscription, nextStatus: SubscriptionStatus) => {
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/admin/subscriptions/${sub.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not update subscription status.');

      if (isVerifiedCloudAdmin) {
        if (cloudSubs.some((c) => c.id === sub.id)) {
          await adminUpdateSubscriptionInFirestore(sub.id, {
            status: nextStatus,
            start_date: sub.start_date,
            end_date: sub.end_date,
            delivery_address: sub.delivery_address,
            city_name: sub.city_name,
            pincode: sub.pincode,
            edition_language: sub.edition_language,
            edition_scope: sub.edition_scope,
            city_slug: sub.city_slug,
          });
        } else {
          await saveSubscriptionToFirestore({ ...sub, status: nextStatus });
        }
        setCloudSubs(await fetchAllSubscriptionsFromFirestore());
      }

      setNotice(`Updated ${sub.subscription_code} status to ${nextStatus.toUpperCase()}.`);
      await loadSubscriptions();
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const handleDelete = async (sub: NewspaperSubscription) => {
    if (!window.confirm(`Delete newspaper subscription ${sub.subscription_code} (${sub.subscriber_name})?`)) return;
    setError('');
    setNotice('');
    try {
      if (isVerifiedCloudAdmin && cloudSubs.some((c) => c.id === sub.id)) {
        await deleteSubscriptionFromFirestore(sub.id);
        setCloudSubs(await fetchAllSubscriptionsFromFirestore());
      }
      if (subscriptions.some((s) => s.id === sub.id)) {
        const res = await fetch(`/api/admin/subscriptions/${sub.id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) {
          const json = await res.json();
          throw new Error(json.error || 'Could not delete subscription.');
        }
      }
      setNotice(`Deleted subscription ${sub.subscription_code}.`);
      await loadSubscriptions();
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleExportCsv = () => {
    const header = [
      'subscription_code',
      'status',
      'plan_name',
      'billing_cycle',
      'delivery_type',
      'subscriber_name',
      'subscriber_email',
      'subscriber_phone',
      'delivery_address',
      'city_name',
      'pincode',
      'edition_language',
      'edition_scope',
      'city_slug',
      'amount_inr',
      'transaction_ref',
      'start_date',
      'end_date',
    ].join(',');
    const rows = displayedSubs.map((s) =>
      [
        csvEscape(s.subscription_code),
        csvEscape(s.status),
        csvEscape(s.plan_name),
        csvEscape(s.billing_cycle),
        csvEscape(s.delivery_type),
        csvEscape(s.subscriber_name),
        csvEscape(s.subscriber_email),
        csvEscape(s.subscriber_phone),
        csvEscape(s.delivery_address),
        csvEscape(s.city_name),
        csvEscape(s.pincode),
        csvEscape(s.edition_language),
        csvEscape(s.edition_scope),
        csvEscape(s.city_slug),
        csvEscape(s.amount_inr),
        csvEscape(s.transaction_ref),
        csvEscape(s.start_date),
        csvEscape(s.end_date),
      ].join(','),
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `maheep-newspaper-subscriptions-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Persistent Cloud Storage Status Banner */}
      <div
        className={`rounded-lg border p-4 flex flex-wrap items-center justify-between gap-3 ${
          isVerifiedCloudAdmin
            ? 'bg-[#EAF5E5]/70 dark:bg-[#00451F]/30 border-[#00652E]/30'
            : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800'
        }`}
      >
        <div className="flex items-start gap-3">
          {isVerifiedCloudAdmin ? (
            <Cloud className="w-5 h-5 text-[#00652E] dark:text-[#4ade80] shrink-0 mt-0.5" />
          ) : (
            <CloudOff className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          )}
          <div className="text-xs space-y-0.5">
            {isVerifiedCloudAdmin ? (
              <>
                <div className="font-bold text-[#00451F] dark:text-[#EAF5E5]">
                  Cloud Subscription Ledger Active ({firebaseUser?.email})
                </div>
                <div className="text-neutral-700 dark:text-neutral-300">
                  {cloudStatusMsg ||
                    'Print & Digital subscriber passes are backed up permanently in Cloud Firestore and restored into SQLite automatically.'}
                </div>
              </>
            ) : (
              <>
                <div className="font-bold text-amber-900 dark:text-amber-200">
                  Connect Google Cloud Sync to Permanently Back Up Newspaper Subscriptions
                </div>
                <div className="text-amber-800 dark:text-amber-300">
                  Sign in once with <strong>{BOOTSTRAP_ADMIN_EMAIL}</strong> to sync subscriber addresses, UPI UTR references, and passes with Cloud Firestore.
                </div>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isVerifiedCloudAdmin ? (
            <>
              <button
                type="button"
                onClick={() => void syncWithCloud()}
                disabled={cloudSyncing}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#00652E]/40 bg-white dark:bg-neutral-900 text-xs font-semibold text-[#00652E] dark:text-[#4ade80] hover:bg-[#EAF5E5] whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${cloudSyncing ? 'animate-spin' : ''}`} />
                {cloudSyncing ? 'Syncing...' : 'Sync Cloud'}
              </button>
              <button
                type="button"
                onClick={() => void signOutFirebaseAdmin()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-neutral-300 dark:border-neutral-700 text-xs font-medium text-neutral-600 dark:text-neutral-300 whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3 h-3" /> Disconnect
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => void handleConnectGoogle()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#00652E] hover:bg-[#00451F] text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <Cloud className="w-3.5 h-3.5" />
              Connect Google Cloud Sync
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg p-4">
          <div className="text-xs text-neutral-500 flex items-center gap-1.5">
            <Newspaper className="w-3.5 h-3.5 text-[#00652E]" />
            <span>Active Subscriptions</span>
          </div>
          <div className="text-2xl font-bold font-mono-tabular mt-1 text-neutral-950 dark:text-white">
            {kpis.activeTotal}
          </div>
        </div>
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg p-4">
          <div className="text-xs text-neutral-500 flex items-center gap-1.5">
            <Truck className="w-3.5 h-3.5 text-[#00652E]" />
            <span>Print Home Delivery</span>
          </div>
          <div className="text-2xl font-bold font-mono-tabular mt-1 text-[#00652E] dark:text-[#4ade80]">
            {kpis.activePrint}
          </div>
        </div>
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg p-4">
          <div className="text-xs text-neutral-500">Digital E-Paper Plus</div>
          <div className="text-2xl font-bold font-mono-tabular mt-1 text-neutral-950 dark:text-white">
            {kpis.activeDigital}
          </div>
        </div>
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg p-4">
          <div className="text-xs text-neutral-500">Total Subscription Revenue</div>
          <div className="text-2xl font-bold font-mono-tabular mt-1 text-[#00652E] dark:text-[#4ade80]">
            ₹{kpis.totalRevenueInr.toLocaleString('en-IN')}
          </div>
        </div>
      </div>

      {notice && (
        <div className="p-3 rounded bg-[#EAF5E5] dark:bg-[#00451F]/40 border border-[#00652E]/30 text-xs font-medium text-[#00451F] dark:text-[#EAF5E5]">
          {notice}
        </div>
      )}
      {error && (
        <div className="p-3 rounded bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Filter & Export Controls */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-2.5" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search name, MNP-SUB code, city, PIN..."
              className="pl-8 pr-3 py-1.5 text-xs rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 w-64"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | SubscriptionStatus)}
            className="px-3 py-1.5 text-xs rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="paused">Paused</option>
            <option value="cancelled">Cancelled</option>
            <option value="expired">Expired</option>
          </select>
          <select
            value={deliveryFilter}
            onChange={(e) =>
              setDeliveryFilter(e.target.value as 'all' | 'digital' | 'print' | 'print_institutional')
            }
            className="px-3 py-1.5 text-xs rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
          >
            <option value="all">All Delivery Types</option>
            <option value="print">Print Home Delivery</option>
            <option value="print_institutional">Family &amp; Office Print Bundle</option>
            <option value="digital">Digital E-Paper Plus</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadSubscriptions()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-neutral-300 dark:border-neutral-700 text-xs font-semibold hover:border-[#00652E] whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={displayedSubs.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#00652E] hover:bg-[#00451F] text-white text-xs font-semibold disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export Delivery CSV
          </button>
        </div>
      </div>

      {/* Subscriptions Ledger Table */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-x-auto">
        <div className="px-5 py-3.5 border-b border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold">
            Newspaper Subscribers ({displayedSubs.length})
          </h3>
          <a
            href="/subscribe"
            target="_blank"
            rel="noreferrer"
            className="text-xs font-semibold text-[#00652E] dark:text-[#4ade80] hover:underline"
          >
            Open Public /subscribe Page →
          </a>
        </div>

        {displayedSubs.length === 0 ? (
          <div className="p-8 text-center text-xs text-neutral-500">
            No newspaper subscriptions match the current filters yet.
          </div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300">
              <tr>
                <th className="p-3">Pass Code</th>
                <th className="p-3">Subscriber</th>
                <th className="p-3">Plan &amp; Dates</th>
                <th className="p-3">Delivery &amp; Edition</th>
                <th className="p-3">UPI Payment</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {displayedSubs.map((sub) => {
                const inCloud = cloudSubs.some((c) => c.id === sub.id);
                const cycleLabel = BILLING_CYCLE_META[sub.billing_cycle]?.label || sub.billing_cycle;
                return (
                  <tr key={sub.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-800/50 align-top">
                    <td className="p-3 whitespace-nowrap">
                      <div className="font-mono-tabular font-bold text-[#00652E] dark:text-[#4ade80]">
                        {sub.subscription_code}
                      </div>
                      <div className="text-[11px] font-mono-tabular text-neutral-500">
                        {String(sub.created_at || '').slice(0, 10)}
                      </div>
                      {inCloud && (
                        <div className="text-[10px] font-semibold text-[#00652E] dark:text-[#4ade80]">
                          Cloud Synced
                        </div>
                      )}
                    </td>
                    <td className="p-3">
                      <div className="font-semibold text-neutral-900 dark:text-neutral-100">
                        {sub.subscriber_name}
                      </div>
                      <div className="text-neutral-500">{sub.subscriber_email}</div>
                      <div className="font-mono-tabular text-neutral-500">{sub.subscriber_phone}</div>
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      <div className="font-semibold">{sub.plan_name}</div>
                      <div className="text-[11px] text-neutral-500">{cycleLabel}</div>
                      <div className="text-[11px] font-mono-tabular text-neutral-500">
                        {sub.start_date} → {sub.end_date}
                      </div>
                    </td>
                    <td className="p-3 max-w-xs">
                      <div className="font-medium uppercase text-[10px] tracking-wider text-neutral-500">
                        {sub.delivery_type === 'digital'
                          ? 'Digital Only'
                          : sub.delivery_type === 'print_institutional'
                          ? '3-Copy Print Bundle'
                          : 'Print + Digital'}
                        {' · '}
                        {sub.edition_language.toUpperCase()}
                        {sub.edition_scope !== 'all' ? ` · ${sub.edition_scope}` : ''}
                      </div>
                      {sub.delivery_address ? (
                        <div className="text-neutral-800 dark:text-neutral-200 mt-0.5">
                          {sub.delivery_address}
                          {sub.city_name ? `, ${sub.city_name}` : ''}
                          {sub.pincode ? ` - ${sub.pincode}` : ''}
                        </div>
                      ) : (
                        <div className="text-neutral-500 mt-0.5">
                          {sub.city_slug ? `Edition City: ${sub.city_slug}` : 'Online E-Paper Access'}
                        </div>
                      )}
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      <div className="font-mono-tabular font-bold text-[#00652E] dark:text-[#4ade80]">
                        ₹{Number(sub.amount_inr || 0).toLocaleString('en-IN')}
                      </div>
                      <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
                        {sub.payment_summary}
                      </div>
                      <div className="text-[11px] font-mono-tabular text-neutral-500">
                        Ref: {sub.transaction_ref}
                      </div>
                    </td>
                    <td className="p-3">
                      <select
                        value={sub.status}
                        onChange={(e) => void handleStatusChange(sub, e.target.value as SubscriptionStatus)}
                        aria-label={`Change status for ${sub.subscription_code}`}
                        className={`px-2 py-1 text-xs font-semibold rounded border bg-white dark:bg-neutral-950 ${
                          sub.status === 'active'
                            ? 'border-[#00652E] text-[#00652E] dark:text-[#4ade80]'
                            : sub.status === 'paused'
                            ? 'border-amber-500 text-amber-700 dark:text-amber-400'
                            : 'border-neutral-300 dark:border-neutral-700 text-neutral-500'
                        }`}
                      >
                        <option value="active">Active</option>
                        <option value="paused">Paused</option>
                        <option value="cancelled">Cancelled</option>
                        <option value="expired">Expired</option>
                      </select>
                    </td>
                    <td className="p-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => void handleDelete(sub)}
                        className="inline-flex items-center gap-1 font-semibold text-[#DF2525] hover:underline"
                      >
                        <Trash2 className="w-3 h-3" /> Delete
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
