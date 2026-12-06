import type { AdPaymentOption, AdPlacement, Advertisement } from '../types/news.ts';

export const DAILY_AD_RATE_INR = 200;
export const WEBSITE_ONLY_DAILY_RATE_INR = DAILY_AD_RATE_INR;
export const MERCHANT_UPI_ID = 'boim-683807650149@boi';
export const MERCHANT_UPI_NAME = 'DEEPAK DUBEY';

export const AD_PAYMENT_OPTIONS: readonly AdPaymentOption[] = [
  {
    id: 'card',
    label: 'क्रेडिट / डेबिट कार्ड',
    englishSubtitle: 'Credit / Debit Card (Visa, Mastercard, RuPay)',
  },
  {
    id: 'upi',
    label: 'UPI',
    englishSubtitle: 'BHIM, Google Pay, PhonePe, Paytm UPI ID',
  },
  {
    id: 'netbanking',
    label: 'इंटरनेट बैंक',
    englishSubtitle: 'Internet Banking (SBI, HDFC, ICICI, Axis, PNB, Kotak)',
  },
  {
    id: 'wallet',
    label: 'वॉलेट',
    englishSubtitle: 'Digital Wallets (Paytm, PhonePe, Amazon Pay, Mobikwik)',
  },
];

export const WEBSITE_ONLY_PLACEMENTS: readonly AdPlacement[] = [
  'header_banner',
  'homepage_mid',
  'sidebar',
  'article_inline',
];

export const EPAPER_PLACEMENTS: readonly AdPlacement[] = [
  'epaper_banner',
  'epaper_front_page',
  'epaper_quarter_page',
  'epaper_half_page',
  'epaper_full_page',
];

export const ALL_AD_PLACEMENTS: readonly AdPlacement[] = [
  'all_slots',
  ...WEBSITE_ONLY_PLACEMENTS,
  ...EPAPER_PLACEMENTS,
];

export interface AdSlotMetadata {
  id: AdPlacement;
  label: string;
  adminLabel: string;
  spec: string;
  group: 'website' | 'epaper' | 'all';
  rateLabel: string;
  dailyRateInr: number;
  summary: string;
}

export const AD_SLOT_CONFIG: Record<AdPlacement, AdSlotMetadata> = {
  header_banner: {
    id: 'header_banner',
    label: 'Top Leaderboard Ad Space',
    adminLabel: 'Homepage Top Leaderboard — ₹200/day',
    spec: '970 × 90 px',
    group: 'website',
    rateLabel: '₹200 / day · Website',
    dailyRateInr: DAILY_AD_RATE_INR,
    summary: 'High-visibility website header & section top display slot for brand campaigns.',
  },
  homepage_mid: {
    id: 'homepage_mid',
    label: 'Mid-Page Banner Ad Space',
    adminLabel: 'Homepage Mid-Page Banner — ₹200/day',
    spec: '728 × 90 px',
    group: 'website',
    rateLabel: '₹200 / day · Website',
    dailyRateInr: DAILY_AD_RATE_INR,
    summary: 'Editorial mid-fold website banner between top stories and State & Business desks.',
  },
  sidebar: {
    id: 'sidebar',
    label: 'Right Rail Sponsor Box',
    adminLabel: 'Homepage Right Sidebar Card — ₹200/day',
    spec: '300 × 250 px',
    group: 'website',
    rateLabel: '₹200 / day · Website',
    dailyRateInr: DAILY_AD_RATE_INR,
    summary: 'Dedicated website sidebar showcase alongside Most Read & Daily E-Paper.',
  },
  article_inline: {
    id: 'article_inline',
    label: 'Article Inline Ad Space',
    adminLabel: 'Article Page Inline Sponsor — ₹200/day',
    spec: '680 × 120 px',
    group: 'website',
    rateLabel: '₹200 / day · Website',
    dailyRateInr: DAILY_AD_RATE_INR,
    summary: 'In-story website sponsor placement positioned after full editorial reporting.',
  },
  epaper_banner: {
    id: 'epaper_banner',
    label: 'E-paper reader banner',
    adminLabel: 'E-paper reader banner — ₹200/day',
    spec: 'Reader Top Banner',
    group: 'epaper',
    rateLabel: '₹200 / day · E-Paper Reader',
    dailyRateInr: DAILY_AD_RATE_INR,
    summary: 'Display banner positioned across the daily E-Paper reader & digital broadsheet header.',
  },
  epaper_front_page: {
    id: 'epaper_front_page',
    label: 'Broadsheet front-page ad',
    adminLabel: 'Broadsheet front-page ad — ₹200/day',
    spec: 'Page 1 Anchor',
    group: 'epaper',
    rateLabel: '₹200 / day · Broadsheet Front Page',
    dailyRateInr: DAILY_AD_RATE_INR,
    summary: 'Premium Page 1 front-page placement across Digital Broadsheet editions & A4 PDFs.',
  },
  epaper_quarter_page: {
    id: 'epaper_quarter_page',
    label: 'Broadsheet quarter-page ad',
    adminLabel: 'Broadsheet quarter-page ad — ₹200/day',
    spec: '1-Column · ¼ Page',
    group: 'epaper',
    rateLabel: '₹200 / day · Broadsheet ¼ Page',
    dailyRateInr: DAILY_AD_RATE_INR,
    summary: 'Quarter-page display block nested inside the 3-column broadsheet & printable A4 layout.',
  },
  epaper_half_page: {
    id: 'epaper_half_page',
    label: 'Broadsheet half-page ad',
    adminLabel: 'Broadsheet half-page ad — ₹200/day',
    spec: 'Full Width · ½ Page',
    group: 'epaper',
    rateLabel: '₹200 / day · Broadsheet ½ Page',
    dailyRateInr: DAILY_AD_RATE_INR,
    summary: 'Half-page broadsheet horizontal showcase spanning columns across digital & PDF editions.',
  },
  epaper_full_page: {
    id: 'epaper_full_page',
    label: 'Broadsheet full-page ad',
    adminLabel: 'Broadsheet full-page ad — ₹200/day',
    spec: 'Full Broadsheet Unit',
    group: 'epaper',
    rateLabel: '₹200 / day · Broadsheet Full Page',
    dailyRateInr: DAILY_AD_RATE_INR,
    summary: 'Dedicated full-page broadsheet showcase unit inside E-Paper editions & A4 PDF exports.',
  },
  all_slots: {
    id: 'all_slots',
    label: 'Portal Sponsor Space',
    adminLabel: 'Website & E-Paper Banner (All Placements) — ₹200/day',
    spec: 'Multi-Slot Display',
    group: 'all',
    rateLabel: '₹200 / day · Website + E-Paper',
    dailyRateInr: DAILY_AD_RATE_INR,
    summary: 'Featured sponsor placement across Maheep News Portal website & E-Paper reader banner.',
  },
};

export function isWebsiteOnlyPlacement(placement: AdPlacement): boolean {
  return (WEBSITE_ONLY_PLACEMENTS as readonly string[]).includes(placement);
}

export function isEpaperPlacement(placement: AdPlacement): boolean {
  return (EPAPER_PLACEMENTS as readonly string[]).includes(placement);
}

export function getInclusiveDayCount(startDate: string, endDate: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) return 0;
  const start = new Date(`${startDate}T00:00:00Z`).getTime();
  const end = new Date(`${endDate}T00:00:00Z`).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return 0;
  return Math.floor((end - start) / 86_400_000) + 1;
}

export function getTodayIstDateString(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function addDaysToIsoDate(isoDate: string, offsetDays: number): string {
  const base = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(base.getTime())) return isoDate;
  base.setUTCDate(base.getUTCDate() + offsetDays);
  return base.toISOString().slice(0, 10);
}

export interface EpaperSlotAds {
  readerBanner: Advertisement | null;
  frontPage: Advertisement | null;
  quarterPage: Advertisement | null;
  halfPage: Advertisement | null;
  fullPage: Advertisement | null;
  allActive: Advertisement[];
}

export function resolveEpaperSlotAds(ads: Advertisement[]): EpaperSlotAds {
  const byPlacement = (slot: AdPlacement) => ads.find((a) => a.placement === slot) || null;
  const readerBanner = byPlacement('epaper_banner') || byPlacement('all_slots');
  const frontPage = byPlacement('epaper_front_page');
  const quarterPage = byPlacement('epaper_quarter_page');
  const halfPage = byPlacement('epaper_half_page');
  const fullPage = byPlacement('epaper_full_page');
  const epaperOnly = ads.filter(
    (a) => isEpaperPlacement(a.placement) || a.placement === 'all_slots',
  );
  return {
    readerBanner,
    frontPage,
    quarterPage,
    halfPage,
    fullPage,
    allActive: epaperOnly,
  };
}
