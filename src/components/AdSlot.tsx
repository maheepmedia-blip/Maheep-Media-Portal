import { ExternalLink, Megaphone } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AD_SLOT_CONFIG, DAILY_AD_RATE_INR } from '../constants/ads.ts';
import { usePortal } from '../context/PortalContext.tsx';
import { fetchActiveAdsMerged } from '../services/adsFirestore.ts';
import type { AdPlacement, Advertisement } from '../types/news.ts';

interface AdSlotProps {
  placement: AdPlacement;
  className?: string;
}

export function AdSlot({ placement, className = '' }: AdSlotProps) {
  const { language } = usePortal();
  const [ad, setAd] = useState<Advertisement | null>(null);
  const [loaded, setLoaded] = useState(false);
  const trackedIdRef = useRef<string>('');

  useEffect(() => {
    let active = true;
    fetchActiveAdsMerged({
      placement,
      lang: language === 'en' || language === 'hi' ? language : 'all',
      allowFallback: true,
    })
      .then((list) => {
        if (!active) return;
        setAd(list.length > 0 ? list[0] : null);
      })
      .catch(() => {
        if (active) setAd(null);
      })
      .finally(() => {
        if (active) setLoaded(true);
      });

    return () => {
      active = false;
    };
  }, [placement, language]);

  useEffect(() => {
    if (!ad || trackedIdRef.current === ad.id) return;
    trackedIdRef.current = ad.id;
    fetch(`/api/ads/${encodeURIComponent(ad.id)}/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'impression' }),
      keepalive: true,
    }).catch(() => {});
  }, [ad]);

  const isSidebar = placement === 'sidebar' || placement === 'epaper_quarter_page';
  const isHalfPage = placement === 'epaper_half_page';
  const isFullPage = placement === 'epaper_full_page';
  const isFrontPage = placement === 'epaper_front_page';
  const isWide =
    placement === 'header_banner' ||
    placement === 'homepage_mid' ||
    placement === 'epaper_banner' ||
    placement === 'all_slots' ||
    isFrontPage ||
    isHalfPage ||
    isFullPage;

  const meta = AD_SLOT_CONFIG[placement] || AD_SLOT_CONFIG.all_slots;

  if (!ad) {
    if (!loaded) return null;
    const bookHref = `/advertise?slot=${encodeURIComponent(placement)}`;

    return (
      <aside className={`no-print ${className}`} aria-label={`Advertisement Space — ${meta.label}`}>
        <div
          className={`border border-dashed border-neutral-300 dark:border-neutral-700 rounded-sm bg-[#FBF9F5] dark:bg-neutral-900/70 ${
            isSidebar ? 'p-4 space-y-2.5' : 'px-4 py-3 sm:px-5 sm:py-3.5'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono-tabular uppercase tracking-[0.1em] text-neutral-500 dark:text-neutral-400">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#00652E] dark:text-[#4ade80]">
              <Megaphone className="w-3 h-3" />
              Advertisement Space · विज्ञापन स्थान
            </span>
            <span className="flex items-center gap-2">
              <span className="px-1.5 py-0.5 rounded-sm bg-[#EAF5E5] dark:bg-[#00451F]/50 text-[#00451F] dark:text-[#4ade80] font-bold">
                ₹{DAILY_AD_RATE_INR} / DAY
              </span>
              <span>{meta.spec}</span>
            </span>
          </div>

          {isSidebar ? (
            <>
              <div className="font-editorial text-base font-bold text-neutral-900 dark:text-neutral-100 leading-snug">
                {meta.label}
              </div>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">{meta.summary}</p>
              <Link
                to={bookHref}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00652E] dark:text-[#4ade80] hover:underline pt-0.5"
              >
                Book for ₹{DAILY_AD_RATE_INR}/day →
              </Link>
            </>
          ) : (
            <div className="mt-1.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="min-w-0">
                <div className="font-editorial text-sm sm:text-base font-bold text-neutral-900 dark:text-neutral-100 leading-snug">
                  {meta.label} — Maheep News Portal
                </div>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 line-clamp-1">{meta.summary}</p>
              </div>
              <Link
                to={bookHref}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-sm border border-[#00652E] text-[#00652E] dark:text-[#4ade80] hover:bg-[#00652E] hover:text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
              >
                Book ₹{DAILY_AD_RATE_INR}/day
              </Link>
            </div>
          )}
        </div>
      </aside>
    );
  }

  const trackClick = () => {
    fetch(`/api/ads/${encodeURIComponent(ad.id)}/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'click' }),
      keepalive: true,
    }).catch(() => {});
  };

  const cardInner = isSidebar ? (
    <div className="border border-neutral-200 dark:border-neutral-800 rounded-sm overflow-hidden bg-white dark:bg-neutral-900">
      <div className="px-4 py-2 bg-[#EAF5E5]/70 dark:bg-neutral-800/70 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
        <span>Advertisement · विज्ञापन</span>
        {ad.advertiser && <span className="truncate max-w-[140px]">{ad.advertiser}</span>}
      </div>
      {ad.image_url && (
        <div className="aspect-[16/10] bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
          <img
            src={ad.image_url}
            alt={ad.title}
            className="w-full h-full object-cover"
            loading="lazy"
            onError={(e) => {
              const wrapper = e.currentTarget.parentElement;
              if (wrapper) wrapper.style.display = 'none';
            }}
          />
        </div>
      )}
      <div className="p-4 space-y-2">
        <h3 className="font-editorial text-base font-bold text-neutral-950 dark:text-white leading-snug">
          {ad.title}
        </h3>
        {ad.description && (
          <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">{ad.description}</p>
        )}
        {ad.target_url && (
          <div className="pt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-[#00652E] dark:text-[#4ade80]">
            <span>{ad.cta_text || 'Learn More'}</span>
            <ExternalLink className="w-3 h-3" />
          </div>
        )}
      </div>
    </div>
  ) : (
    <div
      className={`border border-neutral-200 dark:border-neutral-800 rounded-sm bg-[#EAF5E5]/40 dark:bg-neutral-900 overflow-hidden ${
        isWide ? 'p-4 sm:px-6 sm:py-4' : 'p-4 sm:p-5'
      }`}
    >
      <div className="flex items-center justify-between text-[11px] font-medium text-neutral-500 dark:text-neutral-400 mb-2">
        <span>Advertisement · विज्ञापन</span>
        {ad.advertiser && <span>Sponsored by {ad.advertiser}</span>}
      </div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          {ad.image_url && (
            <img
              src={ad.image_url}
              alt={ad.title}
              loading="lazy"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
              className="w-24 sm:w-36 h-16 sm:h-20 object-cover rounded-sm border border-neutral-200 dark:border-neutral-700 shrink-0 bg-white"
            />
          )}
          <div className="min-w-0">
            <h3 className="font-editorial text-base sm:text-lg font-bold text-neutral-950 dark:text-white leading-snug">
              {ad.title}
            </h3>
            {ad.description && (
              <p className="mt-1 text-xs sm:text-sm text-neutral-700 dark:text-neutral-300 line-clamp-2">
                {ad.description}
              </p>
            )}
          </div>
        </div>
        {ad.target_url && (
          <span className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-sm bg-[#00652E] text-white text-xs font-semibold shrink-0 whitespace-nowrap">
            {ad.cta_text || 'Learn More'}
            <ExternalLink className="w-3.5 h-3.5" />
          </span>
        )}
      </div>
    </div>
  );

  if (!ad.target_url) {
    return <aside className={`no-print ${className}`} aria-label="Advertisement">{cardInner}</aside>;
  }

  if (ad.target_url.startsWith('/')) {
    return (
      <aside className={`no-print ${className}`} aria-label="Advertisement">
        <Link to={ad.target_url} onClick={trackClick} className="block group hover:opacity-95 transition-opacity">
          {cardInner}
        </Link>
      </aside>
    );
  }

  return (
    <aside className={`no-print ${className}`} aria-label="Advertisement">
      <a
        href={ad.target_url}
        target="_blank"
        rel="noopener noreferrer sponsored"
        onClick={trackClick}
        className="block group hover:opacity-95 transition-opacity"
      >
        {cardInner}
      </a>
    </aside>
  );
}
