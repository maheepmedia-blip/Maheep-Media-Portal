import React from 'react';
import { Link } from 'react-router-dom';
import { ArticleImage } from './ArticleImage.tsx';

export type MastheadScopeTag = 'all' | 'national' | 'international' | 'local';
export type MastheadDeskTarget = 'broadsheet' | 'beacon' | 'our-pride' | 'worldwire';

interface NewspaperMastheadProps {
  editionDate?: string;
  editionLabel: string;
  subEditionLabel?: string;
  activeScopeTag: MastheadScopeTag;
  pageNumber: number;
  totalPages: number;
  storiesCount: number;
  totalStories?: number;
  language: 'all' | 'en' | 'hi';
  paperTheme: 'light' | 'sepia' | 'dark';
  weatherText?: string | null;
  leadStory?: {
    title: string;
    category?: string;
    imageUrl?: string;
    sourceName?: string;
    imageRights?: string;
    href?: string;
    onClick?: () => void;
  };
  onSelectDesk?: (desk: MastheadDeskTarget) => void;
}

const WEEKDAYS_EN = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
const WEEKDAYS_HI = ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'];

function formatBroadsheetDateParts(editionDate?: string) {
  let d = new Date();
  if (editionDate && /^\d{4}-\d{2}-\d{2}$/.test(editionDate)) {
    const [yy, mm, dd] = editionDate.split('-').map(Number);
    d = new Date(Date.UTC(yy, mm - 1, dd, 6, 0, 0));
  }
  const dayIdx = d.getUTCDay();
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = d.getUTCFullYear();
  return {
    dayEn: WEEKDAYS_EN[dayIdx] || 'TODAY',
    dayHi: WEEKDAYS_HI[dayIdx] || 'आज',
    dotDate: `${dd}.${mm}.${yyyy}`,
  };
}

export function NewspaperMasthead({
  editionDate,
  editionLabel,
  subEditionLabel = 'DAILY BROADSHEET',
  activeScopeTag,
  pageNumber,
  totalPages,
  storiesCount,
  totalStories,
  language,
  paperTheme,
  weatherText,
  leadStory,
  onSelectDesk,
}: NewspaperMastheadProps) {
  const isHi = language === 'hi';
  const { dayEn, dayHi, dotDate } = formatBroadsheetDateParts(editionDate);
  const effectiveTotalStories = totalStories || totalPages * 15;

  const topStripText =
    paperTheme === 'dark' ? 'text-neutral-200' : 'text-neutral-800';
  const subStripBg =
    paperTheme === 'dark'
      ? 'bg-neutral-900 text-neutral-200 border-neutral-700'
      : paperTheme === 'sepia'
        ? 'bg-[#EFE6D2] text-[#292118] border-[#C9B794]'
        : 'bg-white text-neutral-800 border-neutral-300';

  const earTagLabel =
    leadStory?.category ||
    (activeScopeTag === 'international'
      ? isHi
        ? 'अंतर्राष्ट्रीय'
        : 'INTERNATIONAL'
      : activeScopeTag === 'local'
        ? isHi
          ? 'स्थानीय'
          : 'LOCAL'
        : isHi
          ? 'राष्ट्रीय'
          : 'NATIONAL');

  const deskTags: Array<{
    id: 'national' | 'international' | 'local';
    desk: MastheadDeskTarget;
    enLabel: string;
    hiLabel: string;
  }> = [
    { id: 'national', desk: 'beacon', enLabel: 'National', hiLabel: 'राष्ट्रीय' },
    { id: 'international', desk: 'worldwire', enLabel: 'International', hiLabel: 'अंतर्राष्ट्रीय' },
    { id: 'local', desk: 'our-pride', enLabel: 'Local', hiLabel: 'स्थानीय' },
  ];

  const renderEarContent = () => (
    <div className="flex items-stretch h-full bg-[#F6C815] text-neutral-950 newspaper-print-exact">
      {leadStory?.imageUrl && (
        <div className="w-24 sm:w-28 shrink-0 bg-white border-r-[3px] border-white overflow-hidden">
          <ArticleImage
            src={leadStory.imageUrl}
            alt={leadStory.title}
            category={leadStory.category || subEditionLabel}
            sourceName={leadStory.sourceName}
            imageRights={leadStory.imageRights}
            showAuthenticBadge={false}
            className="w-full h-full object-cover object-top"
          />
        </div>
      )}
      <div className="flex-1 min-w-0 px-3 py-2 flex flex-col justify-center gap-1.5">
        <div className="font-editorial text-xs sm:text-[13px] font-extrabold leading-tight line-clamp-2 text-neutral-950">
          {leadStory?.title ||
            (isHi
              ? '25 पृष्ठों का निःशुल्क दैनिक ई-पेपर · प्रति पृष्ठ 15 विस्तृत रिपोर्ट'
              : '25-Page Free Daily Broadsheet · 15 Detailed Reports Per Page')}
        </div>
        <div className="flex items-center gap-1.5">
          <span className="inline-block bg-[#DF2525] text-white text-[9px] font-extrabold uppercase tracking-wider px-2 py-0.5 whitespace-nowrap">
            {earTagLabel}
          </span>
          <span className="text-[10px] font-bold text-neutral-900/80 truncate font-mono-tabular">
            P.{pageNumber}/{totalPages}
          </span>
        </div>
        <div className="text-[10px] font-semibold leading-snug text-neutral-900/85 line-clamp-1">
          {subEditionLabel} · {isHi ? 'ताज़ा प्रमुख रिपोर्ट पढ़ें' : 'Top Broadsheet Dispatch'}
        </div>
      </div>
    </div>
  );

  return (
    <header className="mb-5 select-none newspaper-print-exact">
      {/* Top Meta Line: Day | DD.MM.YYYY | Region | Website */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 pb-1.5 px-1 text-[11px] sm:text-xs font-mono-tabular ${topStripText}`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-extrabold text-[#DF2525] tracking-tight uppercase">
            {isHi ? dayHi : dayEn}
          </span>
          <span aria-hidden="true" className="opacity-40">
            |
          </span>
          <span className="font-bold tracking-wide">{dotDate}</span>
          <span aria-hidden="true" className="hidden sm:inline opacity-40">
            |
          </span>
          <span className="hidden sm:inline text-[10px] opacity-80">
            {isHi ? 'माहीप दैनिक ई-संस्करण · IST' : 'Maheep Daily E-Edition · IST'}
          </span>
        </div>

        <div className="font-editorial font-bold text-xs sm:text-sm tracking-tight truncate max-w-[260px] sm:max-w-none">
          {editionLabel}
        </div>

        <div className="font-bold tracking-tight text-[11px] sm:text-xs">
          <span className="text-[#DF2525]">maheep-media-portal</span>
          <span className="opacity-75">.onrender.com</span>
        </div>
      </div>

      {/* Main Signature Newspaper Banner (Emerald Green Nameplate + Right Gold Ear Panel) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch border border-[#00451F] overflow-hidden newspaper-print-exact">
        {/* Left: Nib-Flame Emblem + Huge Bold Wordmark */}
        <div className="lg:col-span-8 bg-[#008A50] text-white px-3 sm:px-5 py-2.5 sm:py-3 flex items-center gap-3 sm:gap-4 newspaper-print-exact">
          {/* Journalism Fountain-Nib & Flame Emblem */}
          <div className="shrink-0 bg-white/95 px-2 py-1.5 flex items-center justify-center border border-white/60">
            <svg
              viewBox="0 0 48 76"
              className="w-7 h-11 sm:w-9 sm:h-14"
              aria-hidden="true"
            >
              {/* Saffron & Crimson Flame */}
              <path
                d="M24 3 C18 14 12 22 14 33 C16 40 20 43 24 43 C28 43 32 39 33 32 C34 22 29 13 24 3 Z"
                fill="#E84E1B"
              />
              <path
                d="M24 12 C21 20 18 27 20 35 C21 39 23 41 24 41 C26 41 28 38 28 33 C29 26 26 19 24 12 Z"
                fill="#F6C815"
              />
              {/* Classic Fountain Pen Nib */}
              <path
                d="M15 45 L33 45 L36 60 L24 73 L12 60 Z"
                fill="#00451F"
              />
              <line x1="24" y1="45" x2="24" y2="62" stroke="#FFFFFF" strokeWidth="1.5" />
              <circle cx="24" cy="59" r="2.2" fill="#FFFFFF" />
              <rect x="13" y="42" width="22" height="4" fill="#00652E" />
            </svg>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
              <span className="font-editorial text-3xl sm:text-5xl font-black tracking-tight text-white leading-none">
                {isHi ? 'महीप समाचार' : 'MAHEEP NEWS'}
              </span>
              <span className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.18em] text-[#F6C815] whitespace-nowrap">
                {subEditionLabel}
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] sm:text-[11px] text-white/95 font-medium">
              <span>सच के साथ, जनता के विश्वास के साथ</span>
              <span aria-hidden="true" className="opacity-60">
                ·
              </span>
              <span className="font-mono-tabular">
                {isHi
                  ? `पृष्ठ ${pageNumber}/${totalPages} · ${storiesCount} समाचार`
                  : `Page ${pageNumber} of ${totalPages} · ${storiesCount} Reports`}
              </span>
            </div>
          </div>
        </div>

        {/* Right: Ear Panel (Photo + Golden Yellow Lead Highlight) */}
        <div className="lg:col-span-4 border-t-2 lg:border-t-0 lg:border-l-[3px] border-white">
          {leadStory?.href ? (
            <Link to={leadStory.href} className="block h-full hover:opacity-95 transition-opacity">
              {renderEarContent()}
            </Link>
          ) : leadStory?.onClick ? (
            <button
              type="button"
              onClick={leadStory.onClick}
              className="block w-full h-full text-left hover:opacity-95 transition-opacity"
            >
              {renderEarContent()}
            </button>
          ) : (
            renderEarContent()
          )}
        </div>
      </div>

      {/* Bottom Broadsheet Line: Volume/Pages | Active City/Edition | National · International · Local Tags */}
      <div
        className={`border-x border-b px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px] sm:text-[11px] ${subStripBg}`}
      >
        <div className="font-mono-tabular flex flex-wrap items-center gap-1.5 opacity-90">
          <span>
            {isHi
              ? `वर्ष १ · पृष्ठ: ${totalPages} (${effectiveTotalStories} समाचार) · निःशुल्क`
              : `Vol. 1 · ${totalPages} Pages (${effectiveTotalStories} Stories) · Free`}
          </span>
          {weatherText && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[#00652E] dark:text-[#4ade80]">{weatherText}</span>
            </>
          )}
        </div>

        <div className="font-extrabold text-[#DF2525] tracking-wide uppercase truncate max-w-[220px] sm:max-w-none">
          {editionLabel}
        </div>

        {/* Explicit National, International, and Local Newspaper Tags */}
        <div className="flex items-center gap-1.5" aria-label="Edition Coverage Tags">
          {deskTags.map((tag) => {
            const isHighlighted = activeScopeTag === 'all' || activeScopeTag === tag.id;
            const classes = `px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider border whitespace-nowrap transition-colors ${
              isHighlighted
                ? 'bg-[#00652E] text-white border-[#00652E]'
                : 'border-neutral-400/70 text-neutral-700 dark:text-neutral-300 hover:border-[#00652E] hover:text-[#00652E]'
            }`;
            if (onSelectDesk) {
              return (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => onSelectDesk(tag.desk)}
                  className={classes}
                >
                  {isHi ? tag.hiLabel : tag.enLabel}
                </button>
              );
            }
            return (
              <span key={tag.id} className={classes}>
                {isHi ? tag.hiLabel : tag.enLabel}
              </span>
            );
          })}
        </div>
      </div>

      {/* Signature Thin Yellow Newspaper Accent Rule */}
      <div className="h-[3px] w-full bg-[#F6C815] border-b border-neutral-400 newspaper-print-exact" />
    </header>
  );
}
