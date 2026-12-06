import { ExternalLink, Megaphone } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { AD_SLOT_CONFIG, DAILY_AD_RATE_INR, EPAPER_PLACEMENTS, type EpaperSlotAds } from '../constants/ads.ts';
import type { Advertisement } from '../types/news.ts';

export type PaperTheme = 'light' | 'sepia' | 'dark';
export type BroadsheetAdVariant = 'banner' | 'front' | 'quarter' | 'half' | 'full';

const VARIANT_LABELS: Record<BroadsheetAdVariant, string> = {
  banner: 'Advertisement · E-Paper Reader Banner',
  front: 'Broadsheet Front-Page Ad · प्रथम पृष्ठ विज्ञापन',
  quarter: 'Broadsheet Quarter-Page Ad · ¼ Page',
  half: 'Broadsheet Half-Page Ad · ½ Page',
  full: 'Broadsheet Full-Page Ad · पूर्ण पृष्ठ विज्ञापन',
};

export function BroadsheetAdUnit({
  ad,
  paperTheme,
  variant = 'banner',
  className = '',
}: {
  ad: Advertisement;
  paperTheme: PaperTheme;
  variant?: BroadsheetAdVariant;
  className?: string;
}) {
  const trackedRef = useRef<string>('');

  useEffect(() => {
    if (!ad?.id || trackedRef.current === ad.id) return;
    trackedRef.current = ad.id;
    fetch(`/api/ads/${encodeURIComponent(ad.id)}/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'impression' }),
      keepalive: true,
    }).catch(() => {});
  }, [ad?.id]);

  const trackClick = () => {
    fetch(`/api/ads/${encodeURIComponent(ad.id)}/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'click' }),
      keepalive: true,
    }).catch(() => {});
  };

  const boxColors =
    paperTheme === 'sepia'
      ? 'bg-[#F3EBD8] border-[#B69F72] text-[#292118]'
      : paperTheme === 'dark'
        ? 'bg-neutral-900 border-[#159B42]/60 text-neutral-100'
        : 'bg-[#EAF5E5]/65 border-[#00652E] text-neutral-950';

  let inner: React.ReactNode;

  if (variant === 'quarter') {
    inner = (
      <div className={`border rounded-sm p-4 flex flex-col justify-between gap-3 h-full min-h-[210px] ${boxColors}`}>
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-[10px] font-mono-tabular font-bold uppercase tracking-wider opacity-75 border-b border-current/15 pb-1.5">
            <span>{VARIANT_LABELS.quarter}</span>
            {ad.advertiser && <span className="truncate">{ad.advertiser}</span>}
          </div>
          {ad.image_url && (
            <div className="aspect-[16/10] bg-white overflow-hidden border border-current/15">
              <img
                src={ad.image_url}
                alt={ad.title}
                loading="lazy"
                onError={(e) => {
                  const p = e.currentTarget.parentElement;
                  if (p) p.style.display = 'none';
                }}
                className="w-full h-full object-cover"
              />
            </div>
          )}
          <h4 className="font-editorial text-lg font-bold leading-snug">{ad.title}</h4>
          {ad.description && <p className="text-xs opacity-85 leading-relaxed">{ad.description}</p>}
        </div>
        {ad.target_url && (
          <div className="pt-1">
            <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-sm bg-[#00652E] text-white text-xs font-semibold">
              {ad.cta_text || 'Learn More'}
              <ExternalLink className="w-3 h-3" />
            </span>
          </div>
        )}
      </div>
    );
  } else if (variant === 'half') {
    inner = (
      <div className={`border-2 rounded-sm p-5 sm:p-6 min-h-[210px] flex flex-col justify-between gap-4 ${boxColors}`}>
        <div className="flex items-center justify-between text-[10px] font-mono-tabular font-bold uppercase tracking-wider opacity-80 border-b border-current/15 pb-2">
          <span>{VARIANT_LABELS.half}</span>
          {ad.advertiser && <span>Sponsored by {ad.advertiser}</span>}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
          {ad.image_url && (
            <div className="md:col-span-5 aspect-[16/9] bg-white border border-current/15 overflow-hidden">
              <img
                src={ad.image_url}
                alt={ad.title}
                loading="lazy"
                onError={(e) => {
                  const p = e.currentTarget.parentElement;
                  if (p) p.style.display = 'none';
                }}
                className="w-full h-full object-cover"
              />
            </div>
          )}
          <div className={`${ad.image_url ? 'md:col-span-7' : 'md:col-span-12'} space-y-2.5`}>
            <h4 className="font-editorial text-2xl sm:text-3xl font-bold leading-tight">{ad.title}</h4>
            {ad.description && <p className="text-sm opacity-90 leading-relaxed">{ad.description}</p>}
            {ad.target_url && (
              <div className="pt-1">
                <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-[#00652E] text-white text-xs font-semibold">
                  {ad.cta_text || 'Learn More'}
                  <ExternalLink className="w-3.5 h-3.5" />
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  } else if (variant === 'full') {
    inner = (
      <div className={`border-2 rounded-sm p-6 sm:p-10 min-h-[460px] flex flex-col justify-between gap-6 ${boxColors}`}>
        <div className="flex items-center justify-between text-[11px] font-mono-tabular font-bold uppercase tracking-widest opacity-80 border-b border-current/20 pb-2.5">
          <span>{VARIANT_LABELS.full}</span>
          {ad.advertiser && <span>Sponsored by {ad.advertiser}</span>}
        </div>
        <div className="flex-1 flex flex-col justify-center items-center text-center max-w-2xl mx-auto space-y-5">
          {ad.image_url && (
            <div className="w-full max-h-72 bg-white border border-current/15 overflow-hidden">
              <img
                src={ad.image_url}
                alt={ad.title}
                loading="lazy"
                onError={(e) => {
                  const p = e.currentTarget.parentElement;
                  if (p) p.style.display = 'none';
                }}
                className="w-full max-h-72 object-cover"
              />
            </div>
          )}
          <h4 className="font-editorial text-3xl sm:text-4xl font-bold leading-tight">{ad.title}</h4>
          {ad.description && <p className="text-sm sm:text-base opacity-90 leading-relaxed">{ad.description}</p>}
          {ad.target_url && (
            <span className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-sm bg-[#00652E] text-white text-sm font-semibold">
              {ad.cta_text || 'Learn More'}
              <ExternalLink className="w-4 h-4" />
            </span>
          )}
        </div>
        <div className="text-[10px] font-mono-tabular uppercase tracking-wider opacity-65 text-center border-t border-current/15 pt-2">
          Maheep News Portal · Full-Page Broadsheet Showcase
        </div>
      </div>
    );
  } else {
    // 'banner' or 'front'
    const isFront = variant === 'front';
    inner = (
      <div className={`${isFront ? 'border-2 p-4 sm:p-5 space-y-2.5' : 'border p-3.5 space-y-2'} rounded-sm ${boxColors}`}>
        <div className="flex items-center justify-between text-[10px] font-mono-tabular font-semibold uppercase tracking-wider opacity-80">
          <span>{VARIANT_LABELS[variant]}</span>
          {ad.advertiser && <span>{ad.advertiser}</span>}
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            {ad.image_url && (
              <img
                src={ad.image_url}
                alt={ad.title}
                loading="lazy"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
                className={`${isFront ? 'w-28 h-20' : 'w-20 h-14'} object-cover rounded-sm border border-current/15 shrink-0 bg-white`}
              />
            )}
            <div className="min-w-0">
              <h4 className={`font-editorial font-bold leading-snug ${isFront ? 'text-lg sm:text-xl' : 'text-base'}`}>
                {ad.title}
              </h4>
              {ad.description && <p className="text-xs opacity-85 mt-0.5 line-clamp-2">{ad.description}</p>}
            </div>
          </div>
          {ad.target_url && (
            <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-sm bg-[#00652E] text-white text-xs font-semibold shrink-0 whitespace-nowrap self-start sm:self-center">
              {ad.cta_text || 'Learn More'}
              <ExternalLink className="w-3 h-3" />
            </span>
          )}
        </div>
      </div>
    );
  }

  if (!ad.target_url) {
    return <div className={className}>{inner}</div>;
  }
  if (ad.target_url.startsWith('/')) {
    return (
      <Link to={ad.target_url} onClick={trackClick} className={`block hover:opacity-95 transition-opacity ${className}`}>
        {inner}
      </Link>
    );
  }
  return (
    <a
      href={ad.target_url}
      target="_blank"
      rel="noopener noreferrer sponsored"
      onClick={trackClick}
      className={`block hover:opacity-95 transition-opacity ${className}`}
    >
      {inner}
    </a>
  );
}

export function EpaperOpenSlotsBar({
  slots,
  className = '',
}: {
  slots: EpaperSlotAds;
  className?: string;
}) {
  const openSlots = EPAPER_PLACEMENTS.filter((slot) => {
    if (slot === 'epaper_banner') return !slots.readerBanner;
    if (slot === 'epaper_front_page') return !slots.frontPage;
    if (slot === 'epaper_quarter_page') return !slots.quarterPage;
    if (slot === 'epaper_half_page') return !slots.halfPage;
    if (slot === 'epaper_full_page') return !slots.fullPage;
    return false;
  });

  if (openSlots.length === 0) return null;

  return (
    <div
      className={`no-print border border-dashed border-neutral-300 dark:border-neutral-700 rounded-sm px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 opacity-95 ${className}`}
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="inline-flex items-center gap-1 font-semibold text-[#00652E] dark:text-[#4ade80]">
          <Megaphone className="w-3.5 h-3.5" />
          E-Paper Ad Slots (₹{DAILY_AD_RATE_INR}/day):
        </span>
        {openSlots.map((slot, idx) => (
          <span key={slot} className="inline-flex items-center gap-1">
            {idx > 0 && <span className="opacity-40">·</span>}
            <Link
              to={`/advertise?slot=${encodeURIComponent(slot)}`}
              className="hover:text-[#00652E] dark:hover:text-[#4ade80] hover:underline font-medium"
            >
              {AD_SLOT_CONFIG[slot].label}
            </Link>
          </span>
        ))}
      </div>
      <Link
        to={`/advertise?slot=${encodeURIComponent(openSlots[0])}`}
        className="font-semibold text-[#00652E] dark:text-[#4ade80] hover:underline whitespace-nowrap"
      >
        Book E-Paper Ad (₹{DAILY_AD_RATE_INR}/day) →
      </Link>
    </div>
  );
}
