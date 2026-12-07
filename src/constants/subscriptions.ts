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
  requiresAddress: boolean;
  badge: string;
  tagline: string;
  pricesInr: Record<SubscriptionBillingCycle, number>;
  features: readonly string[];
}

export const BILLING_CYCLE_META: Record<
  SubscriptionBillingCycle,
  { id: SubscriptionBillingCycle; label: string; shortLabel: string; days: number; savingsNote?: string }
> = {
  monthly: {
    id: 'monthly',
    label: 'Monthly (30 Days)',
    shortLabel: 'Monthly',
    days: 30,
  },
  quarterly: {
    id: 'quarterly',
    label: 'Quarterly (90 Days)',
    shortLabel: 'Quarterly',
    days: 90,
    savingsNote: 'Save ~12%',
  },
  annual: {
    id: 'annual',
    label: 'Annual (365 Days)',
    shortLabel: 'Annual',
    days: 365,
    savingsNote: 'Save ~22%',
  },
};

export const SUBSCRIPTION_PLANS: readonly SubscriptionPlanConfig[] = [
  {
    id: 'digital_plus',
    name: 'Digital E-Paper Plus',
    hindiName: 'डिजिटल ई-पेपर प्लस',
    deliveryType: 'digital',
    requiresAddress: false,
    badge: 'Digital Edition',
    tagline: 'Ad-free 25-page daily E-Paper, 6:00 AM IST PDF email dispatch & full 365-day broadsheet archive.',
    pricesInr: {
      monthly: 49,
      quarterly: 129,
      annual: 449,
    },
    features: [
      'Early 6:00 AM IST A4 PDF edition delivered directly to inbox',
      'Ad-free broadsheet & clean article reading across all 25 pages',
      'Full 365-day E-Paper archive across 339 cities & 50 countries',
      'Verified Digital Subscriber Pass with bilingual English + हिन्दी audio',
    ],
  },
  {
    id: 'print_daily',
    name: 'Print Home Delivery + Digital',
    hindiName: 'प्रिंट होम डिलीवरी + डिजिटल',
    deliveryType: 'print',
    requiresAddress: true,
    badge: 'Most Popular',
    tagline: 'Daily morning physical broadsheet newspaper delivered to your doorstep plus full Digital E-Paper Plus.',
    pricesInr: {
      monthly: 149,
      quarterly: 399,
      annual: 1449,
    },
    features: [
      'Doorstep morning print newspaper delivery (Monday–Sunday)',
      'Choose English, हिन्दी, or Bilingual broadsheet edition',
      'Local city bureau routing across 339 Indian cities & 36 States/UTs',
      'Includes full Digital E-Paper Plus pass & weekend supplement',
    ],
  },
  {
    id: 'print_institutional',
    name: 'Family & Office Print Bundle',
    hindiName: 'परिवार और संस्थान बंडल',
    deliveryType: 'print_institutional',
    requiresAddress: true,
    badge: '2 Print Copies · 5 Passes',
    tagline: 'Built for households, offices, libraries & coaching institutes needing multiple print and digital copies.',
    pricesInr: {
      monthly: 299,
      quarterly: 799,
      annual: 2899,
    },
    features: [
      '2 daily physical newspaper copies delivered to your address',
      'Up to 5 Digital E-Paper Plus reader passes for family or staff',
      'Priority morning delivery & holiday pause / reschedule anytime',
      'Full archive search, printable A4 broadsheets & GST receipt',
    ],
  },
];

export function getSubscriptionPlan(planId: SubscriptionPlanId): SubscriptionPlanConfig {
  return SUBSCRIPTION_PLANS.find((p) => p.id === planId) || SUBSCRIPTION_PLANS[1];
}

export function getSubscriptionAmountInr(
  planId: SubscriptionPlanId,
  cycle: SubscriptionBillingCycle,
): number {
  const plan = getSubscriptionPlan(planId);
  return plan.pricesInr[cycle] || plan.pricesInr.monthly;
}

export function computeSubscriptionEndDate(startDateIso: string, cycle: SubscriptionBillingCycle): string {
  const days = BILLING_CYCLE_META[cycle]?.days || 30;
  return addDaysToIsoDate(startDateIso, Math.max(1, days - 1));
}
