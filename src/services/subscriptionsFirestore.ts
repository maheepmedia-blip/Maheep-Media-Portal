import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { BOOTSTRAP_ADMIN_EMAIL, OperationType, auth, db, handleFirestoreError } from '../firebase.ts';
import { getSubscriptionPlan } from '../constants/subscriptions.ts';
import type {
  NewspaperSubscription,
  SubscriptionBillingCycle,
  SubscriptionDeliveryType,
  SubscriptionPlanId,
  SubscriptionStatus,
} from '../types/news.ts';

const SUB_ID_REGEX = /^[a-zA-Z0-9_\-]+$/;
const SUB_CODE_REGEX = /^MNP-SUB-[A-Z0-9]+$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function toIsoString(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string' && value.trim()) return value;
  return new Date().toISOString();
}

function normalizePlanId(v: unknown): SubscriptionPlanId {
  return v === 'digital_daily' || v === 'digital_plus' || v === 'digital_study' ? v : 'digital_plus';
}

function normalizeBillingCycle(v: unknown): SubscriptionBillingCycle {
  return v === 'monthly' || v === 'quarterly' || v === 'annual' ? v : 'annual';
}

function normalizeDeliveryType(): SubscriptionDeliveryType {
  return 'digital';
}

function normalizeStatus(v: unknown): SubscriptionStatus {
  return v === 'active' || v === 'paused' || v === 'cancelled' || v === 'expired' ? v : 'active';
}

function mapDocToSubscription(docId: string, data: Record<string, unknown>): NewspaperSubscription {
  const planId = normalizePlanId(data.plan_id);
  return {
    id: String(data.id || docId).slice(0, 128),
    subscription_code: String(data.subscription_code || '').slice(0, 40),
    plan_id: planId,
    plan_name: String(data.plan_name || getSubscriptionPlan(planId).name).slice(0, 120),
    billing_cycle: normalizeBillingCycle(data.billing_cycle),
    delivery_type: normalizeDeliveryType(),
    edition_language: data.edition_language === 'en' || data.edition_language === 'hi' ? data.edition_language : 'all',
    edition_scope:
      data.edition_scope === 'national' || data.edition_scope === 'international' || data.edition_scope === 'local'
        ? data.edition_scope
        : 'all',
    city_slug: String(data.city_slug || '').slice(0, 80),
    subscriber_name: String(data.subscriber_name || '').slice(0, 120),
    subscriber_email: String(data.subscriber_email || '').slice(0, 200),
    subscriber_phone: String(data.subscriber_phone || '').slice(0, 24),
    city_name: String(data.city_name || '').slice(0, 100),
    amount_inr: 0,
    payment_method: 'free',
    payment_summary: String(data.payment_summary || 'Free Digital E-Paper Subscription (₹0)').slice(0, 180),
    transaction_ref: String(data.transaction_ref || '').slice(0, 40),
    status: normalizeStatus(data.status),
    start_date: String(data.start_date || ''),
    end_date: String(data.end_date || ''),
    created_at: toIsoString(data.createdAt ?? data.created_at),
    updated_at: toIsoString(data.updatedAt ?? data.updated_at),
  };
}

export function sanitizeSubscriptionPayload(sub: NewspaperSubscription) {
  const id = SUB_ID_REGEX.test(sub.id) ? sub.id.slice(0, 128) : `sub-${crypto.randomUUID().slice(0, 10)}`;
  const code = SUB_CODE_REGEX.test(sub.subscription_code)
    ? sub.subscription_code.slice(0, 40)
    : `MNP-SUB-${id.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 10) || '000001'}`;
  const planId = normalizePlanId(sub.plan_id);
  const plan = getSubscriptionPlan(planId);
  const citySlugClean = String(sub.city_slug || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 80);

  return {
    id,
    subscription_code: code,
    plan_id: planId,
    plan_name: (String(sub.plan_name || plan.name).trim() || plan.name).slice(0, 120),
    billing_cycle: normalizeBillingCycle(sub.billing_cycle),
    delivery_type: 'digital' as const,
    edition_language:
      sub.edition_language === 'en' || sub.edition_language === 'hi' ? sub.edition_language : ('all' as const),
    edition_scope:
      sub.edition_scope === 'national' || sub.edition_scope === 'international' || sub.edition_scope === 'local'
        ? sub.edition_scope
        : ('all' as const),
    city_slug: citySlugClean,
    subscriber_name: (String(sub.subscriber_name || '').trim() || 'Subscriber').slice(0, 120),
    subscriber_email: (String(sub.subscriber_email || '').trim().toLowerCase() || 'reader@maheepmedia.in').slice(
      0,
      200,
    ),
    subscriber_phone: (String(sub.subscriber_phone || '').trim() || '0000000000').slice(0, 24),
    city_name: String(sub.city_name || '').trim().slice(0, 100),
    amount_inr: 0,
    payment_method: 'free' as const,
    payment_summary: (
      String(sub.payment_summary || 'Free Digital E-Paper Subscription (₹0)').trim() ||
      'Free Digital E-Paper Subscription (₹0)'
    ).slice(0, 180),
    transaction_ref: (String(sub.transaction_ref || code).trim() || code).slice(0, 40),
    status: normalizeStatus(sub.status),
    start_date: ISO_DATE_REGEX.test(sub.start_date) ? sub.start_date : '2026-01-01',
    end_date: ISO_DATE_REGEX.test(sub.end_date) ? sub.end_date : '2026-12-31',
  };
}

export function isVerifiedFirestoreSubscriber(): boolean {
  const u = auth.currentUser;
  return Boolean(u && u.emailVerified);
}

export async function saveSubscriptionToFirestore(sub: NewspaperSubscription): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const clean = sanitizeSubscriptionPayload(sub);
  const docPath = `subscriptions/${clean.id}`;
  try {
    await setDoc(doc(db, 'subscriptions', clean.id), {
      ...clean,
      ownerUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function fetchMySubscriptionsFromFirestore(): Promise<NewspaperSubscription[]> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return [];

  try {
    const q = query(collection(db, 'subscriptions'), where('ownerUid', '==', user.uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapDocToSubscription(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'subscriptions');
  }
}

export async function fetchAllSubscriptionsFromFirestore(): Promise<NewspaperSubscription[]> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || user.email !== BOOTSTRAP_ADMIN_EMAIL) return [];

  try {
    const q = query(collection(db, 'subscriptions'), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapDocToSubscription(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'subscriptions');
  }
}

export async function updateSubscriptionStatusInFirestore(
  id: string,
  status: SubscriptionStatus,
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || !SUB_ID_REGEX.test(id)) return;

  const docPath = `subscriptions/${id}`;
  try {
    await updateDoc(doc(db, 'subscriptions', id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function updateSubscriptionPreferencesInFirestore(
  id: string,
  patch: {
    city_name: string;
    edition_language: 'all' | 'en' | 'hi';
    edition_scope: 'all' | 'national' | 'international' | 'local';
    city_slug: string;
  },
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || !SUB_ID_REGEX.test(id)) return;

  const citySlugClean = patch.city_slug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 80);

  const docPath = `subscriptions/${id}`;
  try {
    await updateDoc(doc(db, 'subscriptions', id), {
      city_name: patch.city_name.trim().slice(0, 100),
      edition_language: patch.edition_language,
      edition_scope: patch.edition_scope,
      city_slug: citySlugClean,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function adminUpdateSubscriptionInFirestore(
  id: string,
  patch: {
    status: SubscriptionStatus;
    start_date: string;
    end_date: string;
    city_name: string;
    edition_language: 'all' | 'en' | 'hi';
    edition_scope: 'all' | 'national' | 'international' | 'local';
    city_slug: string;
  },
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || user.email !== BOOTSTRAP_ADMIN_EMAIL || !SUB_ID_REGEX.test(id)) return;

  const docPath = `subscriptions/${id}`;
  try {
    await updateDoc(doc(db, 'subscriptions', id), {
      status: normalizeStatus(patch.status),
      start_date: ISO_DATE_REGEX.test(patch.start_date) ? patch.start_date : '2026-01-01',
      end_date: ISO_DATE_REGEX.test(patch.end_date) ? patch.end_date : '2026-12-31',
      city_name: patch.city_name.trim().slice(0, 100),
      edition_language: patch.edition_language,
      edition_scope: patch.edition_scope,
      city_slug: patch.city_slug.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 80),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function deleteSubscriptionFromFirestore(id: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || user.email !== BOOTSTRAP_ADMIN_EMAIL || !SUB_ID_REGEX.test(id)) return;

  const docPath = `subscriptions/${id}`;
  try {
    await deleteDoc(doc(db, 'subscriptions', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}
