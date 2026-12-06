import {
  Building2,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  Megaphone,
  Printer,
  QrCode,
  ShieldCheck,
  Smartphone,
  Upload,
  Wallet,
} from 'lucide-react';
import QRCode from 'qrcode';
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PublicLayout } from '../components/PublicLayout.tsx';
import { CANONICAL_ORIGIN, SeoHead } from '../components/SeoHead.tsx';
import {
  AD_PAYMENT_OPTIONS,
  AD_SLOT_CONFIG,
  ALL_AD_PLACEMENTS,
  DAILY_AD_RATE_INR,
  EPAPER_PLACEMENTS,
  MERCHANT_UPI_ID,
  MERCHANT_UPI_NAME,
  WEBSITE_ONLY_PLACEMENTS,
  addDaysToIsoDate,
  getInclusiveDayCount,
  getTodayIstDateString,
} from '../constants/ads.ts';
import { AD_LIMITS } from '../services/adsFirestore.ts';
import type { AdOrderRecord, AdPaymentMethod, AdPlacement, Advertisement } from '../types/news.ts';
import { parseUploadResponse, prepareImageDataUrlForUpload } from '../utils/imageUpload.ts';
import { trackGrowthEvent } from '../utils/utm.ts';

const INDIAN_BANKS = [
  'State Bank of India (SBI)',
  'HDFC Bank',
  'ICICI Bank',
  'Axis Bank',
  'Punjab National Bank (PNB)',
  'Kotak Mahindra Bank',
  'Bank of Baroda',
  'Canara Bank',
  'Union Bank of India',
  'IndusInd Bank',
];

const DIGITAL_WALLETS = [
  'Paytm Wallet',
  'PhonePe Wallet',
  'Amazon Pay',
  'MobiKwik',
  'Freecharge',
];

function detectCardNetwork(digits: string): string {
  if (digits.startsWith('4')) return 'Visa';
  if (/^5[1-5]/.test(digits) || /^2[2-7]/.test(digits)) return 'Mastercard';
  if (/^(60|65|81|82|508)/.test(digits)) return 'RuPay';
  return 'Card';
}

function formatCardInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(.{4})/g, '$1 ').trim();
}

function formatExpiryInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

export function AdvertisePage() {
  const [searchParams] = useSearchParams();
  const initialSlotRaw = searchParams.get('slot') || '';
  const initialSlot: AdPlacement = (ALL_AD_PLACEMENTS as readonly string[]).includes(initialSlotRaw)
    ? (initialSlotRaw as AdPlacement)
    : 'header_banner';

  const todayIst = useMemo(() => getTodayIstDateString(), []);
  const defaultEndIst = useMemo(() => addDaysToIsoDate(todayIst, 6), [todayIst]);

  // Ad Creative & Schedule State
  const [title, setTitle] = useState('');
  const [advertiser, setAdvertiser] = useState('');
  const [advertiserEmail, setAdvertiserEmail] = useState('');
  const [advertiserPhone, setAdvertiserPhone] = useState('');
  const [placement, setPlacement] = useState<AdPlacement>(initialSlot);
  const [language, setLanguage] = useState<'all' | 'en' | 'hi'>('all');
  const [imageUrl, setImageUrl] = useState('');
  const [targetUrl, setTargetUrl] = useState('');
  const [description, setDescription] = useState('');
  const [ctaText, setCtaText] = useState('Learn More');
  const [startDate, setStartDate] = useState(todayIst);
  const [endDate, setEndDate] = useState(defaultEndIst);
  const [uploading, setUploading] = useState(false);

  // Payment Checkout State
  const [paymentMethod, setPaymentMethod] = useState<AdPaymentMethod>('upi');
  const [cardHolder, setCardHolder] = useState('');
  const [cardDigitsFormatted, setCardDigitsFormatted] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [upiId, setUpiId] = useState('');
  const [bankName, setBankName] = useState(INDIAN_BANKS[0]);
  const [walletProvider, setWalletProvider] = useState(DIGITAL_WALLETS[0]);
  const [walletMobile, setWalletMobile] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [uploadNotice, setUploadNotice] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [upiQrDataUrl, setUpiQrDataUrl] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [receipt, setReceipt] = useState<{ ad: Advertisement; order: AdOrderRecord } | null>(null);

  const selectedSlotMeta = AD_SLOT_CONFIG[placement] || AD_SLOT_CONFIG.header_banner;
  const campaignDays = getInclusiveDayCount(startDate, endDate);
  const totalAmountInr = campaignDays > 0 ? campaignDays * DAILY_AD_RATE_INR : 0;

  const upiPaymentUri = useMemo(() => {
    const note = `Maheep Ad (${selectedSlotMeta.label})`;
    const params = new URLSearchParams({
      pa: MERCHANT_UPI_ID,
      pn: MERCHANT_UPI_NAME,
      cu: 'INR',
      tn: note.slice(0, 60),
    });
    if (totalAmountInr > 0) {
      params.set('am', String(totalAmountInr));
    }
    return `upi://pay?${params.toString()}`;
  }, [selectedSlotMeta.label, totalAmountInr]);

  useEffect(() => {
    if (paymentMethod !== 'upi') return;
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
  }, [paymentMethod, upiPaymentUri]);

  const handleCopyUpiAddress = async () => {
    try {
      await navigator.clipboard.writeText(MERCHANT_UPI_ID);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      // ignore clipboard errors in restricted browsers
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) return;
    setUploading(true);
    setError('');
    setUploadNotice('');
    setUploadError('');
    try {
      const dataUrl = await prepareImageDataUrlForUpload(file);
      const res = await fetch('/api/ads/public-upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataUrl }),
      });
      const json = await parseUploadResponse(res);
      setImageUrl(json.url);
      setUploadNotice(`Banner uploaded successfully (${file.name}).`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Banner upload failed.';
      setUploadError(msg);
      setError(msg);
    } finally {
      inputEl.value = '';
      setUploading(false);
    }
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (campaignDays < 1 || campaignDays > 365) {
      setError('Please choose valid Start Date and End Date (1 to 365 days).');
      return;
    }

    let paymentDetails: Record<string, string> = {};

    if (paymentMethod === 'card') {
      const rawDigits = cardDigitsFormatted.replace(/\D/g, '');
      if (cardHolder.trim().length < 2) {
        setError('Please enter cardholder name.');
        return;
      }
      if (rawDigits.length < 13 || rawDigits.length > 16) {
        setError('Please enter a valid 16-digit credit or debit card number.');
        return;
      }
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(cardExpiry.trim())) {
        setError('Please enter valid expiry date in MM/YY format.');
        return;
      }
      if (!/^\d{3,4}$/.test(cardCvv.trim())) {
        setError('Please enter valid 3 or 4 digit CVV.');
        return;
      }
      // Transmit only masked last-4 digits and card network (never raw PAN or CVV)
      paymentDetails = {
        card_holder: cardHolder.trim(),
        card_last4: rawDigits.slice(-4),
        card_expiry: cardExpiry.trim(),
        card_network: detectCardNetwork(rawDigits),
      };
    } else if (paymentMethod === 'upi') {
      const upiVal = upiId.trim();
      const isValidUpiId = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,32}$/.test(upiVal);
      const isValidUtr = /^[a-zA-Z0-9]{8,30}$/.test(upiVal);
      if (!isValidUpiId && !isValidUtr) {
        setError('Please enter your UPI ID (e.g. yourname@okaxis) or the 12-digit UPI UTR / Transaction Ref after scanning the QR.');
        return;
      }
      paymentDetails = isValidUtr ? { upi_utr: upiVal } : { upi_id: upiVal };
    } else if (paymentMethod === 'netbanking') {
      if (!bankName.trim()) {
        setError('Please select a bank for इंटरनेट बैंक.');
        return;
      }
      paymentDetails = { bank_name: bankName.trim() };
    } else if (paymentMethod === 'wallet') {
      const cleanWalletDigits = walletMobile.replace(/\D/g, '');
      if (!walletProvider.trim()) {
        setError('Please select a digital wallet provider.');
        return;
      }
      paymentDetails = {
        wallet_provider: walletProvider.trim(),
        wallet_phone_last4: cleanWalletDigits.slice(-4),
      };
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/ads/public-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          advertiser,
          advertiser_email: advertiserEmail,
          advertiser_phone: advertiserPhone,
          placement,
          language,
          image_url: imageUrl,
          target_url: targetUrl,
          description,
          cta_text: ctaText,
          start_date: startDate,
          end_date: endDate,
          payment_method: paymentMethod,
          payment_details: paymentDetails,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Could not complete advertisement booking.');
        return;
      }
      setReceipt({ ad: json.ad, order: json.order });
      trackGrowthEvent('ad_booking', {
        path: '/advertise',
        category_slug: placement,
        language,
        cta_variant: paymentMethod,
        value_inr: Number(json.order?.total_amount_inr || totalAmountInr),
        transaction_id: String(json.order?.transaction_ref || ''),
      });
      setCardDigitsFormatted('');
      setCardCvv('');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setError('Unable to connect to the booking server. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetForAnother = () => {
    setReceipt(null);
    setTitle('');
    setDescription('');
    setImageUrl('');
    setTargetUrl('');
    setError('');
  };

  return (
    <PublicLayout>
      <SeoHead
        title="Advertise on Maheep E-Paper — ₹200/Day | Maheep News Portal"
        description="Book website banners and E-Paper broadsheet ads (front, quarter, half, full page) for ₹200/day with instant UPI QR, card, netbanking & wallet checkout."
        canonicalPath="/advertise"
        keywords="advertise epaper india, maheep epaper advertisement, broadsheet ad booking, 200 rupees per day ad, newspaper advertising india"
        breadcrumbs={[
          { name: 'Home', path: '/' },
          { name: 'Advertise on Maheep E-Paper', path: '/advertise' },
        ]}
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'Service',
          name: 'Maheep E-Paper & Website Advertisement Placement',
          provider: {
            '@type': 'NewsMediaOrganization',
            name: 'Maheep News Portal',
            url: `${CANONICAL_ORIGIN}/`,
          },
          areaServed: 'IN',
          offers: {
            '@type': 'Offer',
            price: String(DAILY_AD_RATE_INR),
            priceCurrency: 'INR',
            description: '₹200/day flat rate across Website and E-Paper broadsheet placements.',
          },
        }}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
        {/* Masthead Header */}
        <div className="border-b-2 border-neutral-900 dark:border-neutral-200 pb-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#00652E] dark:text-[#4ade80]">
              <Megaphone className="w-4 h-4" />
              <span>Public Advertisement Desk · विज्ञापन प्रकाशन डेस्क</span>
            </div>
            <h1 className="font-editorial text-3xl sm:text-4xl font-bold text-neutral-950 dark:text-white">
              Publish Advertisement Across Website &amp; E-Paper
            </h1>
            <p className="text-sm text-neutral-600 dark:text-neutral-400 max-w-3xl">
              Book any placement slot — Website banners, E-Paper Reader Banner, or Digital Broadsheet Front, Quarter, Half &amp; Full Page — at a flat transparent rate of{' '}
              <strong className="text-[#00652E] dark:text-[#4ade80]">₹{DAILY_AD_RATE_INR} per day</strong>. Complete payment using क्रेडिट / डेबिट कार्ड, UPI, इंटरनेट बैंक, or वॉलेट to publish immediately.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <span className="px-3.5 py-2 rounded-sm bg-[#EAF5E5] dark:bg-[#00451F]/50 border border-[#00652E]/30 text-[#00451F] dark:text-[#4ade80] font-mono-tabular text-sm font-bold">
              ALL PLACEMENTS · ₹{DAILY_AD_RATE_INR} / DAY
            </span>
          </div>
        </div>

        {receipt ? (
          <div className="max-w-3xl mx-auto border-2 border-[#00652E] rounded-sm bg-white dark:bg-neutral-900 p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-neutral-200 dark:border-neutral-800 pb-5">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-7 h-7 text-[#00652E] dark:text-[#4ade80] shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-[#00652E] dark:text-[#4ade80]">
                    Payment Confirmed &amp; Advertisement Live
                  </div>
                  <h2 className="font-editorial text-2xl font-bold text-neutral-950 dark:text-white mt-0.5">
                    {receipt.ad.title}
                  </h2>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
                    Receipt Ref: <strong className="font-mono-tabular">{receipt.order.transaction_ref}</strong> · Sponsor: {receipt.order.advertiser_name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-neutral-300 dark:border-neutral-700 text-xs font-semibold hover:border-[#00652E]"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Receipt
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-[#FBF9F5] dark:bg-neutral-950 p-4 rounded-sm border border-neutral-200 dark:border-neutral-800">
              <div>
                <div className="text-neutral-500">Placement Slot</div>
                <div className="font-semibold text-neutral-900 dark:text-neutral-100 mt-0.5">
                  {AD_SLOT_CONFIG[receipt.order.placement]?.label || receipt.order.placement}
                </div>
              </div>
              <div>
                <div className="text-neutral-500">Campaign Schedule</div>
                <div className="font-mono-tabular font-semibold text-neutral-900 dark:text-neutral-100 mt-0.5">
                  {receipt.order.start_date} → {receipt.order.end_date} ({receipt.order.days}{' '}
                  {receipt.order.days === 1 ? 'day' : 'days'})
                </div>
              </div>
              <div>
                <div className="text-neutral-500">Payment Method</div>
                <div className="font-semibold text-neutral-900 dark:text-neutral-100 mt-0.5">
                  {receipt.order.payment_method_label} · {receipt.order.payment_summary}
                </div>
              </div>
              <div>
                <div className="text-neutral-500">Total Amount Paid</div>
                <div className="font-mono-tabular text-base font-bold text-[#00652E] dark:text-[#4ade80] mt-0.5">
                  ₹{receipt.order.total_amount_inr.toLocaleString('en-IN')} ({receipt.order.days} × ₹
                  {receipt.order.daily_rate_inr}/day)
                </div>
              </div>
            </div>

            <div className="no-print flex flex-wrap items-center gap-3 pt-2">
              <Link
                to={receipt.order.placement.startsWith('epaper_') ? '/epaper' : '/'}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-sm bg-[#00652E] hover:bg-[#00451F] text-white text-xs font-semibold"
              >
                {receipt.order.placement.startsWith('epaper_') ? 'View in E-Paper Edition' : 'View on Website'}
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
              <button
                type="button"
                onClick={resetForAnother}
                className="px-4 py-2.5 rounded-sm border border-neutral-300 dark:border-neutral-700 text-xs font-semibold hover:border-[#00652E]"
              >
                Book Another Advertisement
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleCheckoutSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Column: Advertisement Creative & Schedule */}
            <div className="lg:col-span-7 space-y-6">
              <section className="border border-neutral-200 dark:border-neutral-800 rounded-sm bg-white dark:bg-neutral-900 p-6 space-y-5">
                <div className="border-b border-neutral-200 dark:border-neutral-800 pb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-editorial text-xl font-bold text-neutral-950 dark:text-white">
                      1. Advertisement Details &amp; Placement
                    </h2>
                    <p className="text-xs text-neutral-500">
                      Every Website, E-Paper &amp; Broadsheet slot is ₹{DAILY_AD_RATE_INR}/day
                    </p>
                  </div>
                  <span className="font-mono-tabular text-xs font-bold text-[#00652E] dark:text-[#4ade80]">
                    ₹{DAILY_AD_RATE_INR}/day
                  </span>
                </div>

                {error && (
                  <div className="p-3.5 rounded-sm bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 font-medium">
                    {error}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold mb-1">Ad Headline / Title *</label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      maxLength={AD_LIMITS.titleMax}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Grand Festive Sale or University Admissions Open 2026"
                      className="w-full px-3 py-2.5 text-sm rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 focus:outline-none focus:border-[#00652E]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Sponsor / Company Name *</label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={AD_LIMITS.advertiserMax}
                      value={advertiser}
                      onChange={(e) => setAdvertiser(e.target.value)}
                      placeholder="e.g. Bharat Enterprises"
                      className="w-full px-3 py-2.5 text-sm rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 focus:outline-none focus:border-[#00652E]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Billing Email (For Receipt) *</label>
                    <input
                      type="email"
                      required
                      value={advertiserEmail}
                      onChange={(e) => setAdvertiserEmail(e.target.value)}
                      placeholder="billing@company.com"
                      className="w-full px-3 py-2.5 text-sm rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 focus:outline-none focus:border-[#00652E]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Phone Number</label>
                    <input
                      type="tel"
                      value={advertiserPhone}
                      onChange={(e) => setAdvertiserPhone(e.target.value)}
                      placeholder="+91 98XXXXXXXX"
                      className="w-full px-3 py-2.5 text-sm rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 focus:outline-none focus:border-[#00652E]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Edition Language</label>
                    <select
                      value={language}
                      onChange={(e) => setLanguage(e.target.value as 'all' | 'en' | 'hi')}
                      className="w-full px-3 py-2.5 text-sm rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 focus:outline-none focus:border-[#00652E]"
                    >
                      <option value="all">All Editions (Hindi &amp; English)</option>
                      <option value="en">English Edition Only</option>
                      <option value="hi">Hindi Edition Only (हिन्दी)</option>
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold mb-1">
                      Placement Slot * (All Slots ₹{DAILY_AD_RATE_INR}/day)
                    </label>
                    <select
                      value={placement}
                      onChange={(e) => setPlacement(e.target.value as AdPlacement)}
                      className="w-full px-3 py-2.5 text-sm rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 focus:outline-none focus:border-[#00652E]"
                    >
                      <optgroup label={`Website Display Slots — ₹${DAILY_AD_RATE_INR}/day`}>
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
                      <optgroup label={`Combined Portal Placement — ₹${DAILY_AD_RATE_INR}/day`}>
                        <option value="all_slots">{AD_SLOT_CONFIG.all_slots.adminLabel}</option>
                      </optgroup>
                    </select>
                    <p className="mt-1 text-[11px] text-neutral-500">
                      {selectedSlotMeta.spec} · {selectedSlotMeta.summary}
                    </p>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold mb-1">Banner Image URL or Upload</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        maxLength={AD_LIMITS.imageUrlMax}
                        value={imageUrl}
                        onChange={(e) => {
                          setImageUrl(e.target.value);
                          setUploadNotice('');
                          setUploadError('');
                        }}
                        placeholder="https://... or upload PNG, JPG, WEBP, GIF image"
                        className="flex-1 px-3 py-2 text-xs rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 focus:outline-none focus:border-[#00652E]"
                      />
                      <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-sm border border-neutral-300 dark:border-neutral-700 text-xs font-semibold cursor-pointer hover:border-[#00652E] whitespace-nowrap">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{uploading ? 'Uploading...' : 'Upload'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          disabled={uploading}
                          onChange={handleImageUpload}
                          className="hidden"
                        />
                      </label>
                    </div>
                    {uploadNotice && (
                      <p className="mt-1 text-[11px] font-medium text-[#00652E] dark:text-[#4ade80]">
                        {uploadNotice}
                      </p>
                    )}
                    {uploadError && (
                      <p className="mt-1 text-[11px] font-medium text-red-600 dark:text-red-400">
                        {uploadError}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Destination Target URL</label>
                    <input
                      type="text"
                      maxLength={AD_LIMITS.targetUrlMax}
                      value={targetUrl}
                      onChange={(e) => setTargetUrl(e.target.value)}
                      placeholder="https://yourwebsite.com"
                      className="w-full px-3 py-2 text-sm rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 focus:outline-none focus:border-[#00652E]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">CTA Button Label</label>
                    <input
                      type="text"
                      maxLength={AD_LIMITS.ctaTextMax}
                      value={ctaText}
                      onChange={(e) => setCtaText(e.target.value)}
                      placeholder="Learn More"
                      className="w-full px-3 py-2 text-sm rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 focus:outline-none focus:border-[#00652E]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold mb-1">Promotional Summary</label>
                    <input
                      type="text"
                      maxLength={AD_LIMITS.descriptionMax}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Short 1-line offer or message shown with your ad"
                      className="w-full px-3 py-2 text-sm rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 focus:outline-none focus:border-[#00652E]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Campaign Start Date (IST) *</label>
                    <input
                      type="date"
                      required
                      min={todayIst}
                      value={startDate}
                      onChange={(e) => {
                        const next = e.target.value;
                        setStartDate(next);
                        if (endDate && next && endDate < next) setEndDate(next);
                      }}
                      className="w-full px-3 py-2 text-sm font-mono-tabular rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 focus:outline-none focus:border-[#00652E]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">Campaign End Date (IST) *</label>
                    <input
                      type="date"
                      required
                      min={startDate || todayIst}
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono-tabular rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 focus:outline-none focus:border-[#00652E]"
                    />
                  </div>
                </div>

                {/* Live Creative Preview */}
                {(title || imageUrl) && (
                  <div className="p-4 rounded-sm border border-dashed border-neutral-300 dark:border-neutral-700 bg-[#FBF9F5] dark:bg-neutral-950">
                    <div className="text-[10px] font-mono-tabular uppercase tracking-wider text-neutral-500 mb-2">
                      Live Ad Preview · {selectedSlotMeta.label} {advertiser ? `· ${advertiser}` : ''}
                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {imageUrl && (
                          <img
                            src={imageUrl}
                            alt={title || 'Preview'}
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                            className="w-24 h-16 object-cover rounded-sm border border-neutral-200 dark:border-neutral-700 shrink-0 bg-white"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="font-editorial text-base font-bold text-neutral-950 dark:text-white truncate">
                            {title || 'Advertisement Headline'}
                          </div>
                          {description && (
                            <p className="text-xs text-neutral-600 dark:text-neutral-400 line-clamp-2">{description}</p>
                          )}
                        </div>
                      </div>
                      {targetUrl && (
                        <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-sm bg-[#00652E] text-white text-xs font-semibold shrink-0 self-start">
                          {ctaText || 'Learn More'} <ExternalLink className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </section>
            </div>

            {/* Right Column: Billing Summary & Payment Methods */}
            <div className="lg:col-span-5 space-y-5 lg:sticky lg:top-20">
              <section className="border-2 border-[#00652E]/40 rounded-sm bg-[#FCFBF8] dark:bg-neutral-900 p-6 space-y-5">
                <div className="border-b border-neutral-200 dark:border-neutral-800 pb-3">
                  <h2 className="font-editorial text-xl font-bold text-neutral-950 dark:text-white">
                    2. Payment &amp; Instant Publish
                  </h2>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    Select a payment option to activate your campaign
                  </p>
                </div>

                {/* Fee Calculation Summary */}
                <div className="p-4 rounded-sm bg-[#EAF5E5]/70 dark:bg-[#00451F]/30 border border-[#00652E]/25 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-neutral-600 dark:text-neutral-300">Selected Placement</span>
                    <span className="font-semibold text-neutral-950 dark:text-white text-right">
                      {selectedSlotMeta.label}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-neutral-600 dark:text-neutral-300">Daily Rate (All Placements)</span>
                    <span className="font-mono-tabular font-semibold">₹{DAILY_AD_RATE_INR} / day</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-neutral-600 dark:text-neutral-300">Campaign Duration</span>
                    <span className="font-mono-tabular font-semibold">
                      {campaignDays > 0 ? `${campaignDays} ${campaignDays === 1 ? 'day' : 'days'}` : 'Select valid dates'}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-[#00652E]/20 flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-neutral-950 dark:text-white">Total Payable Amount</span>
                    <span className="font-mono-tabular text-xl font-bold text-[#00652E] dark:text-[#4ade80]">
                      ₹{totalAmountInr.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                {/* Exact 4 Payment Options */}
                <div className="space-y-2.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">
                    Choose Payment Option · भुगतान विकल्प चुनें
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5" role="radiogroup" aria-label="Payment Options">
                    {AD_PAYMENT_OPTIONS.map((opt) => {
                      const active = paymentMethod === opt.id;
                      const Icon =
                        opt.id === 'card'
                          ? CreditCard
                          : opt.id === 'upi'
                            ? Smartphone
                            : opt.id === 'netbanking'
                              ? Building2
                              : Wallet;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => {
                            setPaymentMethod(opt.id);
                            setError('');
                          }}
                          className={`text-left p-3 rounded-sm border transition-all flex items-start gap-2.5 ${
                            active
                              ? 'border-[#00652E] bg-[#EAF5E5]/70 dark:bg-[#00451F]/40 ring-1 ring-[#00652E]'
                              : 'border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 hover:border-[#00652E]/60'
                          }`}
                        >
                          <Icon
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              active ? 'text-[#00652E] dark:text-[#4ade80]' : 'text-neutral-500'
                            }`}
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-neutral-950 dark:text-white leading-snug">
                              {opt.label}
                            </div>
                            <div className="text-[10px] text-neutral-500 dark:text-neutral-400 leading-tight mt-0.5">
                              {opt.englishSubtitle}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Method-Specific Payment Details */}
                <div className="p-4 rounded-sm border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-3">
                  {paymentMethod === 'card' && (
                    <>
                      <div className="text-xs font-bold text-neutral-800 dark:text-neutral-200">
                        क्रेडिट / डेबिट कार्ड विवरण (Credit / Debit Card)
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">Cardholder Name *</label>
                        <input
                          type="text"
                          value={cardHolder}
                          onChange={(e) => setCardHolder(e.target.value)}
                          placeholder="Name printed on card"
                          autoComplete="cc-name"
                          className="w-full px-3 py-2 text-xs rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">Card Number *</label>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={cardDigitsFormatted}
                          onChange={(e) => setCardDigitsFormatted(formatCardInput(e.target.value))}
                          placeholder="4532 •••• •••• 1234"
                          autoComplete="cc-number"
                          className="w-full px-3 py-2 text-xs font-mono-tabular rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold mb-1">Expiry (MM/YY) *</label>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={cardExpiry}
                            onChange={(e) => setCardExpiry(formatExpiryInput(e.target.value))}
                            placeholder="08/29"
                            autoComplete="cc-exp"
                            className="w-full px-3 py-2 text-xs font-mono-tabular rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold mb-1">CVV *</label>
                          <input
                            type="password"
                            inputMode="numeric"
                            maxLength={4}
                            value={cardCvv}
                            onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
                            placeholder="•••"
                            autoComplete="cc-csc"
                            className="w-full px-3 py-2 text-xs font-mono-tabular rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                          />
                        </div>
                      </div>
                      <p className="text-[10px] text-neutral-500 flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#00652E] shrink-0" />
                        Only masked last-4 digits are recorded on your receipt; full card number &amp; CVV are never stored.
                      </p>
                    </>
                  )}

                  {paymentMethod === 'upi' && (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-bold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
                          <QrCode className="w-4 h-4 text-[#00652E]" />
                          <span>Scan UPI QR Code or Pay via UPI ID</span>
                        </div>
                        <span className="font-mono-tabular text-xs font-bold text-[#00652E] dark:text-[#4ade80]">
                          ₹{totalAmountInr.toLocaleString('en-IN')}
                        </span>
                      </div>

                      {/* Merchant UPI QR Code Box */}
                      <div className="rounded-sm border border-neutral-200 dark:border-neutral-700 bg-white text-neutral-950 p-4 space-y-3">
                        <div className="flex items-start justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <div className="text-[11px] text-neutral-500">Payment Address</div>
                            <div className="font-bold font-mono-tabular text-neutral-950 break-all">
                              {MERCHANT_UPI_ID}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-[11px] text-neutral-500 uppercase tracking-wide font-semibold">
                              {MERCHANT_UPI_NAME}
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleCopyUpiAddress()}
                              className="mt-0.5 inline-flex items-center gap-1 px-2 py-0.5 rounded border border-neutral-300 text-[10px] font-semibold text-neutral-700 hover:border-[#00652E] hover:text-[#00652E]"
                            >
                              {copiedUpi ? <Check className="w-3 h-3 text-[#00652E]" /> : <Copy className="w-3 h-3" />}
                              {copiedUpi ? 'Copied' : 'Copy ID'}
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-col items-center justify-center py-1">
                          {upiQrDataUrl ? (
                            <img
                              src={upiQrDataUrl}
                              alt={`UPI QR Code for ${MERCHANT_UPI_ID} (${MERCHANT_UPI_NAME})`}
                              className="w-44 h-44 object-contain border border-neutral-200 rounded-sm p-1 bg-white"
                            />
                          ) : (
                            <div className="w-44 h-44 flex items-center justify-center border border-dashed border-neutral-300 text-xs text-neutral-500">
                              Generating QR...
                            </div>
                          )}
                          <p className="mt-2 text-[11px] text-center text-neutral-600">
                            Scan with Google Pay, PhonePe, Paytm, or BHIM to pay{' '}
                            <strong>₹{totalAmountInr.toLocaleString('en-IN')}</strong>
                          </p>
                          <a
                            href={upiPaymentUri}
                            className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-[#EAF5E5] text-[#00451F] border border-[#00652E]/30 text-[11px] font-semibold hover:bg-[#d8edd0]"
                          >
                            <Smartphone className="w-3.5 h-3.5" />
                            Pay via UPI App on Mobile →
                          </a>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold mb-1">
                          Your UPI ID or 12-Digit UTR / Transaction Ref (after scanning QR) *
                        </label>
                        <input
                          type="text"
                          value={upiId}
                          onChange={(e) => setUpiId(e.target.value)}
                          placeholder="e.g. yourname@okaxis OR UTR 4341XXXXXXXX"
                          className="w-full px-3 py-2 text-xs font-mono-tabular rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                        />
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {['@okaxis', '@ybl', '@paytm', '@upi'].map((handle) => (
                          <button
                            key={handle}
                            type="button"
                            onClick={() => {
                              const prefix = upiId.split('@')[0] || 'sponsor';
                              setUpiId(`${prefix}${handle}`);
                            }}
                            className="px-2 py-1 rounded-sm border border-neutral-200 dark:border-neutral-700 text-[10px] font-mono-tabular hover:border-[#00652E]"
                          >
                            {handle}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {paymentMethod === 'netbanking' && (
                    <>
                      <div className="text-xs font-bold text-neutral-800 dark:text-neutral-200">
                        इंटरनेट बैंक (Internet Banking)
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">Select Your Bank *</label>
                        <select
                          value={bankName}
                          onChange={(e) => setBankName(e.target.value)}
                          className="w-full px-3 py-2 text-xs rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                        >
                          {INDIAN_BANKS.map((bank) => (
                            <option key={bank} value={bank}>
                              {bank}
                            </option>
                          ))}
                        </select>
                      </div>
                    </>
                  )}

                  {paymentMethod === 'wallet' && (
                    <>
                      <div className="text-xs font-bold text-neutral-800 dark:text-neutral-200">
                        वॉलेट (Digital Wallet)
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">Select Wallet Provider *</label>
                        <select
                          value={walletProvider}
                          onChange={(e) => setWalletProvider(e.target.value)}
                          className="w-full px-3 py-2 text-xs rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                        >
                          {DIGITAL_WALLETS.map((w) => (
                            <option key={w} value={w}>
                              {w}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">Linked Mobile Number (Optional)</label>
                        <input
                          type="tel"
                          value={walletMobile}
                          onChange={(e) => setWalletMobile(e.target.value)}
                          placeholder="+91 98XXXXXXXX"
                          className="w-full px-3 py-2 text-xs font-mono-tabular rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                        />
                      </div>
                    </>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting || totalAmountInr <= 0}
                  className="w-full py-3 px-5 rounded-sm bg-[#00652E] hover:bg-[#00451F] disabled:opacity-60 text-white text-sm font-bold transition-colors"
                >
                  {submitting
                    ? 'Processing Payment & Publishing...'
                    : `Pay ₹${totalAmountInr.toLocaleString('en-IN')} & Publish Advertisement`}
                </button>
              </section>
            </div>
          </form>
        )}
      </div>
    </PublicLayout>
  );
}
