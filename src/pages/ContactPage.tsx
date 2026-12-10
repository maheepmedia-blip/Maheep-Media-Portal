import { CheckCircle2, ExternalLink, Mail, MapPin, Megaphone, Phone } from 'lucide-react';
import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { EditorialBureauMap } from '../components/IndiaGoogleNewsMap.tsx';
import { PublicLayout } from '../components/PublicLayout.tsx';
import { SeoHead } from '../components/SeoHead.tsx';
import {
  AD_SLOT_CONFIG,
  ALL_AD_PLACEMENTS,
  DAILY_AD_RATE_INR,
  EPAPER_PLACEMENTS,
  WEBSITE_ONLY_PLACEMENTS,
} from '../constants/ads.ts';
import type { AdPlacement } from '../types/news.ts';

const VALID_INQUIRY_TYPES = ['general', 'consultation', 'news_tip', 'correction', 'advertising'] as const;

export function ContactPage() {
  const [searchParams] = useSearchParams();
  const initialInquiryRaw = searchParams.get('inquiry') || '';
  const initialInquiry = (VALID_INQUIRY_TYPES as readonly string[]).includes(initialInquiryRaw)
    ? initialInquiryRaw
    : 'general';
  const initialSlotRaw = searchParams.get('slot') || '';
  const initialSlot: AdPlacement = (ALL_AD_PLACEMENTS as readonly string[]).includes(initialSlotRaw)
    ? (initialSlotRaw as AdPlacement)
    : 'header_banner';

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [inquiryType, setInquiryType] = useState(initialInquiry);
  const [selectedSlot, setSelectedSlot] = useState<AdPlacement>(initialSlot);
  const [campaignDays, setCampaignDays] = useState<number>(7);
  const [subject, setSubject] = useState(() =>
    initialInquiry === 'advertising'
      ? `Advertisement Space Booking — ${AD_SLOT_CONFIG[initialSlot]?.label || initialSlot}`
      : '',
  );
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ message: string; emailSent: boolean } | null>(null);

  const selectedSlotMeta = AD_SLOT_CONFIG[selectedSlot] || AD_SLOT_CONFIG.header_banner;
  const estimatedTotalInr = Math.max(1, campaignDays) * DAILY_AD_RATE_INR;

  const handleInquiryChange = (nextType: string) => {
    setInquiryType(nextType);
    if (nextType === 'advertising' && !subject.trim()) {
      setSubject(`Advertisement Space Booking — ${selectedSlotMeta.label}`);
    }
  };

  const handleSelectSlot = (slotId: AdPlacement) => {
    setSelectedSlot(slotId);
    const meta = AD_SLOT_CONFIG[slotId];
    setSubject(`Advertisement Space Booking — ${meta.label} (₹${DAILY_AD_RATE_INR}/day)`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setResult(null);
    setSubmitting(true);

    const finalMessage =
      inquiryType === 'advertising'
        ? `Selected Slot: ${selectedSlotMeta.label} (${selectedSlotMeta.spec} · ${selectedSlotMeta.rateLabel})\nCampaign Duration: ${Math.max(1, campaignDays)} days (Est. ₹${estimatedTotalInr.toLocaleString('en-IN')} at ₹${DAILY_AD_RATE_INR}/day)\n\n${message}`
        : message;

    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, phone, inquiryType, subject, message: finalMessage }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Submission failed.');
        return;
      }
      setResult({ message: json.message, emailSent: Boolean(json.emailSent) });
      setName('');
      setEmail('');
      setPhone('');
      setSubject('');
      setMessage('');
    } catch {
      setError('Unable to reach server. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      <SeoHead
        title="Contact & Editorial Desk — Maheep News Portal"
        description="Contact Maheep E-Paper / Maheep Portal newsroom (maheepmedia@gmail.com). Independent digital newspaper — not affiliated with Maheep Advertisers or Maheep.in."
        canonicalPath="/contact"
        breadcrumbs={[
          { name: 'Home', path: '/' },
          { name: 'Contact & Editorial Desk', path: '/contact' },
        ]}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-5 space-y-6">
            <div>
              <p className="text-xs font-semibold text-[#00652E] dark:text-[#4ade80]">संपर्क एवं परामर्श · Editorial Desk</p>
              <h1 className="font-editorial text-3xl sm:text-4xl font-bold text-neutral-950 dark:text-white mt-1">
                Contact &amp; Media Consultation
              </h1>
              <p className="mt-3 text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
                Reach the Maheep News Portal editorial team for news tips, press releases, regional state partnerships, advertising bookings, or media consultation.
              </p>
            </div>

            <div className="border border-neutral-200 dark:border-neutral-800 rounded-sm p-6 space-y-4 bg-[#EAF5E5]/40 dark:bg-neutral-900">
              <div className="flex items-start gap-3">
                <Mail className="w-5 h-5 text-[#00652E] mt-0.5 shrink-0" />
                <div>
                  <div className="text-xs font-semibold text-neutral-500">Editorial &amp; Admin Desk</div>
                  <div className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">maheepmedia@gmail.com</div>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <MapPin className="w-5 h-5 text-[#00652E] mt-0.5 shrink-0" />
                <div>
                  <div className="text-xs font-semibold text-neutral-500">Coverage Jurisdiction</div>
                  <div className="text-sm text-neutral-800 dark:text-neutral-200">
                    New Delhi Bureau · All 28 Indian States &amp; 8 Union Territories
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Phone className="w-5 h-5 text-[#00652E] mt-0.5 shrink-0" />
                <div>
                  <div className="text-xs font-semibold text-neutral-500">Working Hours</div>
                  <div className="text-sm text-neutral-800 dark:text-neutral-200">
                    Monday – Saturday · 09:00 AM – 07:00 PM IST
                  </div>
                </div>
              </div>
              <div className="pt-3 border-t border-neutral-200/80 dark:border-neutral-800 text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                <span className="font-semibold text-neutral-900 dark:text-neutral-100">Official Identity Notice:</span>{' '}
                Maheep News Portal / Maheep E-Paper (<span className="font-mono-tabular">maheep-media-portal.onrender.com</span>) is an independent, 100% digital free E-Paper portal. We do not print physical newspapers and have zero affiliation with Maheep Advertisers (Lucknow) or Maheep.in.
              </div>
            </div>

            {/* Transparent Advertising Rate Card */}
            <div className="border border-neutral-200 dark:border-neutral-800 rounded-sm p-5 bg-[#FCFBF8] dark:bg-neutral-900 space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-neutral-200 dark:border-neutral-800 pb-2.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#00652E] dark:text-[#4ade80]">
                  <Megaphone className="w-3.5 h-3.5" />
                  Advertisement Rate Card
                </span>
                <span className="px-2 py-0.5 rounded-sm bg-[#EAF5E5] dark:bg-[#00451F]/50 text-[#00451F] dark:text-[#4ade80] text-[11px] font-mono-tabular font-bold">
                  ₹{DAILY_AD_RATE_INR} / DAY ALL SLOTS
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                  Website Display Slots — ₹{DAILY_AD_RATE_INR}/day
                </div>
                <ul className="space-y-1 text-xs text-neutral-700 dark:text-neutral-300">
                  {WEBSITE_ONLY_PLACEMENTS.map((slot) => (
                    <li key={slot} className="flex items-center justify-between gap-2">
                      <span>{AD_SLOT_CONFIG[slot].label}</span>
                      <span className="font-mono-tabular text-[11px] text-[#00652E] dark:text-[#4ade80] font-semibold">
                        ₹{DAILY_AD_RATE_INR}/day
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                  E-Paper &amp; Broadsheet Placements — ₹{DAILY_AD_RATE_INR}/day
                </div>
                <ul className="space-y-1 text-xs text-neutral-700 dark:text-neutral-300">
                  {EPAPER_PLACEMENTS.map((slot) => (
                    <li key={slot} className="flex items-center justify-between gap-2">
                      <span>{AD_SLOT_CONFIG[slot].label}</span>
                      <span className="font-mono-tabular text-[11px] text-[#00652E] dark:text-[#4ade80] font-semibold">
                        ₹{DAILY_AD_RATE_INR}/day
                      </span>
                    </li>
                  ))}
                  <li className="flex items-center justify-between gap-2">
                    <span>{AD_SLOT_CONFIG.all_slots.label}</span>
                    <span className="font-mono-tabular text-[11px] text-[#00652E] dark:text-[#4ade80] font-semibold">
                      ₹{DAILY_AD_RATE_INR}/day
                    </span>
                  </li>
                </ul>
              </div>

              <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 space-y-2">
                <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                  Pay via UPI (QR Code / UPI ID) and publish directly.
                </p>
                <Link
                  to={`/advertise?slot=${encodeURIComponent(selectedSlot)}`}
                  className="inline-flex w-full items-center justify-center gap-1.5 px-4 py-2 rounded-sm bg-[#00652E] hover:bg-[#00451F] text-white text-xs font-semibold transition-colors"
                >
                  Open Public Ad Desk (Pay &amp; Publish)
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            {Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY) && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">
                  Bureau Location Map · New Delhi
                </div>
                <EditorialBureauMap />
              </div>
            )}
          </div>

          <div className="lg:col-span-7">
            <form
              onSubmit={handleSubmit}
              className="border border-neutral-200 dark:border-neutral-800 rounded-sm p-6 sm:p-8 bg-white dark:bg-neutral-900 space-y-5"
            >
              <h2 className="font-editorial text-2xl font-bold text-neutral-950 dark:text-white">
                {inquiryType === 'advertising' ? 'Book Advertisement Space' : 'Send a Message or Consultation Request'}
              </h2>

              {result && (
                <div className="p-4 rounded-sm bg-[#EAF5E5] dark:bg-[#00451F]/50 border border-[#00652E]/30 text-sm text-[#00451F] dark:text-[#EAF5E5] flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-[#00652E] dark:text-[#4ade80]" />
                  <div>
                    <div className="font-semibold">Submission Recorded</div>
                    <p className="mt-0.5 text-xs">{result.message}</p>
                  </div>
                </div>
              )}

              {error && (
                <div className="p-3.5 rounded-sm bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1.5">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full px-3.5 py-2.5 text-sm rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 focus:outline-none focus:border-[#00652E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1.5">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full px-3.5 py-2.5 text-sm rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 focus:outline-none focus:border-[#00652E]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1.5">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98XXXXXXXX"
                    className="w-full px-3.5 py-2.5 text-sm rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 focus:outline-none focus:border-[#00652E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1.5">
                    Inquiry Type
                  </label>
                  <select
                    value={inquiryType}
                    onChange={(e) => handleInquiryChange(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 focus:outline-none focus:border-[#00652E]"
                  >
                    <option value="general">General Contact</option>
                    <option value="consultation">Media Consultation</option>
                    <option value="news_tip">News Tip / Press Release</option>
                    <option value="correction">Editorial Correction</option>
                    <option value="advertising">Advertising &amp; Partnerships</option>
                  </select>
                </div>
              </div>

              {inquiryType === 'advertising' && (
                <div className="p-4 rounded-sm border border-[#00652E]/30 bg-[#EAF5E5]/35 dark:bg-[#00451F]/20 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                        Advertisement Placement Slot (All Slots ₹{DAILY_AD_RATE_INR}/day)
                      </label>
                      <select
                        value={selectedSlot}
                        onChange={(e) => handleSelectSlot(e.target.value as AdPlacement)}
                        className="w-full px-3 py-2 text-xs rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                      >
                        <optgroup label={`Website Slots — ₹${DAILY_AD_RATE_INR}/day`}>
                          {WEBSITE_ONLY_PLACEMENTS.map((slot) => (
                            <option key={slot} value={slot}>
                              {AD_SLOT_CONFIG[slot].adminLabel}
                            </option>
                          ))}
                        </optgroup>
                        <optgroup label={`E-Paper & Broadsheet Slots — ₹${DAILY_AD_RATE_INR}/day`}>
                          {EPAPER_PLACEMENTS.map((slot) => (
                            <option key={slot} value={slot}>
                              {AD_SLOT_CONFIG[slot].adminLabel}
                            </option>
                          ))}
                        </optgroup>
                        <optgroup label={`Combined — ₹${DAILY_AD_RATE_INR}/day`}>
                          <option value="all_slots">{AD_SLOT_CONFIG.all_slots.adminLabel}</option>
                        </optgroup>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                        Duration (Days)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={365}
                        value={campaignDays}
                        onChange={(e) => setCampaignDays(Math.max(1, Number(e.target.value) || 1))}
                        className="w-full px-3 py-2 text-xs font-mono-tabular rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-2 border-t border-neutral-200 dark:border-neutral-800">
                    <span className="font-mono-tabular font-bold text-[#00652E] dark:text-[#4ade80]">
                      Est. ₹{estimatedTotalInr.toLocaleString('en-IN')} ({Math.max(1, campaignDays)}d × ₹
                      {DAILY_AD_RATE_INR}/day)
                    </span>
                    <Link
                      to={`/advertise?slot=${encodeURIComponent(selectedSlot)}`}
                      className="inline-flex items-center gap-1 font-semibold text-[#00652E] dark:text-[#4ade80] hover:underline"
                    >
                      Pay Online &amp; Publish Immediately →
                    </Link>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1.5">
                  Subject *
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Brief subject line"
                  className="w-full px-3.5 py-2.5 text-sm rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 focus:outline-none focus:border-[#00652E]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1.5">
                  Message *
                </label>
                <textarea
                  required
                  minLength={10}
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Write your message, ad creative details, or consultation request (minimum 10 characters)..."
                  className="w-full px-3.5 py-2.5 text-sm rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 focus:outline-none focus:border-[#00652E]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-3 rounded-sm bg-[#00652E] hover:bg-[#00451F] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
              >
                {submitting ? 'Submitting...' : 'Submit Inquiry'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}
