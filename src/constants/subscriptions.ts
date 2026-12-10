import type {
  SubscriptionBillingCycle,
  SubscriptionDeliveryType,
  SubscriptionPlanId,
} from '../types/news.ts';
import { addDaysToIsoDate } from './ads.ts';

export interface SubscriptionPlanConfig {
  id: SubscriptionPlanId;
  name: string;
  hindiName: string;
  deliveryType: SubscriptionDeliveryType;
  badge: string;
  tagline: string;
  features: readonly string[];
}

export const BILLING_CYCLE_META: Record<
  SubscriptionBillingCycle,
  { id: SubscriptionBillingCycle; label: string; shortLabel: string; days: number; badgeNote?: string }
> = {
  monthly: {
    id: 'monthly',
    label: '30-Day Pass (Free)',
    shortLabel: '30 Days',
    days: 30,
  },
  quarterly: {
    id: 'quarterly',
    label: '90-Day Pass (Free)',
    shortLabel: '90 Days',
    days: 90,
  },
  annual: {
    id: 'annual',
    label: 'Annual 365-Day Pass (Free)',
    shortLabel: '1 Year',
    days: 365,
    badgeNote: 'Recommended',
  },
};

export const SUBSCRIPTION_PLANS: readonly SubscriptionPlanConfig[] = [
  {
    id: 'digital_daily',
    name: 'Free Daily E-Paper Pass',
    hindiName: 'निःशुल्क दैनिक ई-पेपर पास',
    deliveryType: 'digital',
    badge: '100% Free · ₹0',
    tagline:
      'Morning 6:00 AM IST digital broadsheet edition link & full 25-page daily E-Paper access across India.',
    features: [
      'Daily 6:00 AM IST 25-page broadsheet (375 verified stories per edition)',
      'Covers The Beacon (National & 36 States/UTs), Our Pride (339 Cities) & WorldWire',
      '100% digital e-paper — zero physical printing, zero cost forever',
      'Instant subscriber pass code with pause/resume anytime',
    ],
  },
  {
    id: 'digital_plus',
    name: 'Bilingual Broadsheet + A4 PDF Pass',
    hindiName: 'द्विभाषी ई-पेपर + PDF पास',
    deliveryType: 'digital',
    badge: 'Most Popular · Free',
    tagline:
      'Switch English & हिन्दी in place, download A4 PDF editions free, and listen with built-in audio read-aloud.',
    features: [
      'Instant A4 PDF download for offline reading on mobile, tablet & laptop',
      'In-place English & हिन्दी bilingual toggle on every page & city wire',
      'Sepia & Dark broadsheet reading modes + Clean Article View',
      'Audio read-aloud narration & Google Cloud Pass backup at ₹0',
    ],
  },
  {
    id: 'digital_study',
    name: 'UPSC & Citizen Archive Pass',
    hindiName: 'UPSC व अभिलेखागार पास',
    deliveryType: 'digital',
    badge: 'Students & Research · Free',
    tagline:
      'Built for UPSC/PCS aspirants, journalists & readers tracking National Policy, Parliament, Economy & Guides.',
    features: [
      'Full 365-day E-Paper broadsheet archive search across 339 Indian cities',
      'Curated Citizen Guides, Supreme Court, RBI & Policy desk highlights',
      'Custom state, national & city bureau preference saved to your pass',
      'Free unlimited access — no payment card, UPI, or fees ever required',
    ],
  },
];

export function getSubscriptionPlan(planId: SubscriptionPlanId): SubscriptionPlanConfig {
  return SUBSCRIPTION_PLANS.find((p) => p.id === planId) || SUBSCRIPTION_PLANS[1];
}

export function getSubscriptionAmountInr(
  _planId: SubscriptionPlanId,
  _cycle: SubscriptionBillingCycle,
): number {
  return 0;
}

export function computeSubscriptionEndDate(startDateIso: string, cycle: SubscriptionBillingCycle): string {
  const days = BILLING_CYCLE_META[cycle]?.days || 365;
  return addDaysToIsoDate(startDateIso, Math.max(1, days - 1));
}
