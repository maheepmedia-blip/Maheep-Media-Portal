import {
  Bookmark,
  BookOpen,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Globe2,
  HelpCircle,
  Landmark,
  MapPin,
  Maximize2,
  Minimize2,
  Printer,
  Search,
  Share2,
  SlidersHorizontal,
  Square,
  Volume2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AdSlot } from '../components/AdSlot.tsx';
import { AeoFaqSection, MAHEEP_EPAPER_FAQS } from '../components/AeoFaqSection.tsx';
import { ArticleImage } from '../components/ArticleImage.tsx';
import { DetailedWireEPaper } from '../components/DetailedWireEPaper.tsx';
import { type MastheadDeskTarget, NewspaperMasthead } from '../components/NewspaperMasthead.tsx';
import { PublicLayout } from '../components/PublicLayout.tsx';
import { CANONICAL_ORIGIN, SeoHead } from '../components/SeoHead.tsx';
import { usePortal } from '../context/PortalContext.tsx';
import { fetchActiveAdsMerged } from '../services/adsFirestore.ts';
import type { Advertisement, Edition, EditionPage } from '../types/news.ts';
import { formatIndiaDateTime } from '../utils/date.ts';
import { downloadEditionPdf } from '../utils/pdf.ts';
import { isEpaperPageSavedLocally, toggleSavedEpaperPageLocally } from '../utils/readerLists.ts';
import { speakNewspaperText, stopNewspaperSpeech } from '../utils/speech.ts';
import { trackGrowthEvent } from '../utils/utm.ts';

type PaperTheme = 'light' | 'sepia' | 'dark';
type ReaderViewMode = 'broadsheet' | 'article';
type TextScale = 'compact' | 'standard' | 'large';
type PaperSection = 'broadsheet' | 'beacon' | 'our-pride' | 'worldwire';

function parseSectionParam(sec: string | null): PaperSection {
  if (sec === 'beacon' || sec === 'our-pride' || sec === 'worldwire' || sec === 'broadsheet') {
    return sec;
  }
  return 'broadsheet';
}

interface ArchiveHit {
  edition_date: string;
  pageNumber: number;
  sectionTitle: string;
  title: string;
  slug?: string;
  summary: string;
}

const EPAPER_LEGACY_CTA_RE =
  /^(Click "Read Full Publisher Dispatch"|पूरी रिपोर्ट विस्तार से पढ़ने के लिए नीचे|Open the publisher attribution link below|पूरी मूल रिपोर्ट देखने के लिए नीचे दिए गए स्रोत लिंक)/i;

function getDetailedStoryBody(summary: string, content?: string) {
  const cleanSummary = (summary || '').trim();
  const cleanContent = (content || '').trim();

  let standfirst = '';
  let paragraphs: string[] = [];

  if (!cleanContent || cleanContent === cleanSummary) {
    paragraphs = cleanSummary
      .split(/\n+/)
      .map((p) => p.trim())
      .filter((p) => Boolean(p) && !EPAPER_LEGACY_CTA_RE.test(p));
  } else {
    const bodyParas = cleanContent
      .split(/\n+/)
      .map((p) => p.trim())
      .filter((p) => Boolean(p) && !EPAPER_LEGACY_CTA_RE.test(p));
    const startsWithSummary =
      cleanSummary.length > 20 &&
      bodyParas.length > 0 &&
      bodyParas[0].toLowerCase().startsWith(cleanSummary.slice(0, 40).toLowerCase());
    standfirst = startsWithSummary || EPAPER_LEGACY_CTA_RE.test(cleanSummary) ? '' : cleanSummary;
    paragraphs = bodyParas;
  }

  const allWords = [standfirst, ...paragraphs].join(' ').trim().split(/\s+/).filter(Boolean).length;
  const readMins = Math.max(1, Math.ceil(allWords / 180));
  return { standfirst, paragraphs, wordCount: allWords, readMins };
}

function BroadsheetSponsorBox({
  ad,
  paperTheme,
}: {
  ad: Advertisement;
  paperTheme: PaperTheme;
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

  const content = (
    <div className={`border rounded-md p-3.5 space-y-2 ${boxColors}`}>
      <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider opacity-75">
        <span>Advertisement</span>
        {ad.advertiser && <span>{ad.advertiser}</span>}
      </div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {ad.image_url && (
            <img
              src={ad.image_url}
              alt={ad.title}
              loading="lazy"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
              className="w-20 h-14 object-cover rounded border border-current/15 shrink-0 bg-white"
            />
          )}
          <div className="min-w-0">
            <h4 className="font-editorial text-base font-bold leading-snug">{ad.title}</h4>
            {ad.description && <p className="text-xs opacity-85 mt-0.5 line-clamp-2">{ad.description}</p>}
          </div>
        </div>
        {ad.target_url && (
          <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#00652E] text-white text-xs font-semibold shrink-0 whitespace-nowrap self-start sm:self-center">
            {ad.cta_text || 'Learn More'}
            <ExternalLink className="w-3 h-3" />
          </span>
        )}
      </div>
    </div>
  );

  if (!ad.target_url) return content;
  if (ad.target_url.startsWith('/')) {
    return (
      <Link to={ad.target_url} onClick={trackClick} className="block hover:opacity-95 transition-opacity">
        {content}
      </Link>
    );
  }
  return (
    <a
      href={ad.target_url}
      target="_blank"
      rel="noopener noreferrer sponsored"
      onClick={trackClick}
      className="block hover:opacity-95 transition-opacity"
    >
      {content}
    </a>
  );
}

export function EPaperPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { language, setLanguage, readerToken, readerUser, selectedLocalCity } = usePortal();
  const isHi = language === 'hi';

  const initialSection = parseSectionParam(searchParams.get('section'));
  const [paperSection, setPaperSection] = useState<PaperSection>(initialSection);

  const [editions, setEditions] = useState<Edition[]>([]);
  const [selectedEdition, setSelectedEdition] = useState<Edition | null>(null);
  const [currentPageIdx, setCurrentPageIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [translatingPage, setTranslatingPage] = useState(false);
  const [activeAds, setActiveAds] = useState<Advertisement[]>([]);

  const selectedDateRef = useRef<string>('');
  const currentPageIdxRef = useRef<number>(0);
  const translatedPageTokensRef = useRef<Set<string>>(new Set());

  // Reader Controls
  const [zoom, setZoom] = useState<number>(100);
  const [paperTheme, setPaperTheme] = useState<PaperTheme>('light');
  const [viewMode, setViewMode] = useState<ReaderViewMode>('broadsheet');
  const [textScale, setTextScale] = useState<TextScale>('standard');
  const [fullscreen, setFullscreen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<'pages' | 'index' | 'archive'>('pages');
  const [monthFilter, setMonthFilter] = useState('');
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [pageSaved, setPageSaved] = useState(false);
  const [speakingTarget, setSpeakingTarget] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [sharedLinkNotice, setSharedLinkNotice] = useState(false);

  // Archive Search
  const [archiveQuery, setArchiveQuery] = useState('');
  const [archiveHits, setArchiveHits] = useState<ArchiveHit[]>([]);
  const [searchingArchive, setSearchingArchive] = useState(false);
  const [showArchiveResults, setShowArchiveResults] = useState(false);

  useEffect(() => {
    const sec = searchParams.get('section');
    if (sec === 'beacon' || sec === 'our-pride' || sec === 'worldwire' || sec === 'broadsheet') {
      setPaperSection(sec);
    }
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    fetchActiveAdsMerged({
      placement: 'epaper_banner',
      lang: language === 'en' || language === 'hi' ? language : 'all',
      allowFallback: true,
    })
      .then((list) => {
        if (active) setActiveAds(list);
      })
      .catch(() => {
        if (active) setActiveAds([]);
      });
    return () => {
      active = false;
    };
  }, [language]);

  useEffect(() => {
    selectedDateRef.current = selectedEdition?.edition_date || searchParams.get('date') || '';
  }, [selectedEdition?.edition_date, searchParams]);

  useEffect(() => {
    currentPageIdxRef.current = currentPageIdx;
  }, [currentPageIdx]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams();
    params.set('lang', language);
    const activeDateParam = selectedDateRef.current || searchParams.get('date') || '';
    if (activeDateParam) params.set('date', activeDateParam);
    params.set('page', String(currentPageIdxRef.current + 1));

    fetch(`/api/editions?${params.toString()}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((json) => {
        if (!active) return;
        const list = (json.editions || []) as Edition[];
        setEditions(list);
        if (list.length > 0) {
          setSelectedEdition((prevEdition) => {
            const preferredDate = prevEdition?.edition_date || searchParams.get('date') || '';
            const matched = preferredDate ? list.find((e) => e.edition_date === preferredDate) : undefined;
            const nextEd = matched || list[0];
            if (!prevEdition) {
              const initialPage = Math.max(0, Number(searchParams.get('page') || '1') - 1);
              setCurrentPageIdx(initialPage);
            } else {
              setCurrentPageIdx((prevIdx) => {
                try {
                  const parsed = JSON.parse(nextEd.content_json || '{}');
                  const len = Array.isArray(parsed.pages) ? parsed.pages.length : 1;
                  return Math.min(prevIdx, Math.max(0, len - 1));
                } catch {
                  return 0;
                }
              });
            }
            return nextEd;
          });
        } else {
          setSelectedEdition(null);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [language]);

  const pages: EditionPage[] = useMemo(() => {
    if (!selectedEdition) return [];
    try {
      const parsed = JSON.parse(selectedEdition.content_json || '{}');
      return Array.isArray(parsed.pages) ? parsed.pages : [];
    } catch {
      return [];
    }
  }, [selectedEdition]);

  const filteredEditions = useMemo(
    () =>
      monthFilter
        ? editions.filter((ed) => ed.edition_date.startsWith(monthFilter))
        : editions,
    [editions, monthFilter],
  );

  const activePage = pages[currentPageIdx] || pages[0];
  const broadsheetAd = activeAds.length > 0 ? activeAds[currentPageIdx % activeAds.length] : null;

  // Lazily translate active page when switching language
  useEffect(() => {
    if (paperSection !== 'broadsheet') return;
    if (language !== 'hi' && language !== 'en') {
      setTranslatingPage(false);
      return;
    }
    if (!selectedEdition || !activePage) return;

    const token = `${selectedEdition.id}:${activePage.pageNumber}:${language}`;
    if (translatedPageTokensRef.current.has(token)) return;

    const hasDev = (s?: string) => /[\u0900-\u097F]/.test(String(s || ''));
    const needsLive = activePage.articles.some((a) =>
      language === 'hi'
        ? !hasDev(a.title) || (String(a.summary || '').trim().length > 20 && !hasDev(a.summary))
        : hasDev(a.title) || hasDev(a.summary),
    );

    if (!needsLive) {
      translatedPageTokensRef.current.add(token);
      return;
    }

    let cancelled = false;
    setTranslatingPage(true);
    fetch(
      `/api/editions/${encodeURIComponent(selectedEdition.id)}/page/${activePage.pageNumber}?lang=${encodeURIComponent(language)}`,
      { cache: 'no-store' },
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (cancelled || !json?.page) return;
        translatedPageTokensRef.current.add(token);
        const updatedPage = json.page as EditionPage;
        const patchEdition = (ed: Edition): Edition => {
          if (ed.id !== selectedEdition.id) return ed;
          try {
            const parsed = JSON.parse(ed.content_json || '{}');
            const currPages: EditionPage[] = Array.isArray(parsed.pages) ? parsed.pages : [];
            const nextPages = currPages.map((p) =>
              p.pageNumber === updatedPage.pageNumber ? updatedPage : p,
            );
            return { ...ed, content_json: JSON.stringify({ pages: nextPages }) };
          } catch {
            return ed;
          }
        };
        setSelectedEdition((prev) => (prev ? patchEdition(prev) : prev));
        setEditions((prevList) => prevList.map(patchEdition));
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setTranslatingPage(false);
      });

    return () => {
      cancelled = true;
    };
  }, [paperSection, selectedEdition?.id, currentPageIdx, language]);

  // Progress & bookmark check
  useEffect(() => {
    if (!selectedEdition || !activePage) return;
    setPageSaved(isEpaperPageSavedLocally(selectedEdition.edition_date, activePage.pageNumber));
    if (!readerToken) return;
    void fetch('/api/reader/epaper-progress', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${readerToken}`,
      },
      body: JSON.stringify({
        edition_date: selectedEdition.edition_date,
        page_number: activePage.pageNumber,
      }),
    });
  }, [readerToken, selectedEdition?.edition_date, activePage?.pageNumber]);

  // Keyboard page flip, Focus (F), Paper Theme (T), Help (?), and Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.key === 'ArrowRight' && currentPageIdx < pages.length - 1) {
        setCurrentPageIdx((i) => Math.min(pages.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft' && currentPageIdx > 0) {
        setCurrentPageIdx((i) => Math.max(0, i - 1));
      } else if (e.key.toLowerCase() === 'f') {
        setFullscreen((f) => !f);
      } else if (e.key.toLowerCase() === 't') {
        setPaperTheme((curr) => (curr === 'light' ? 'sepia' : curr === 'sepia' ? 'dark' : 'light'));
      } else if (e.key === '?') {
        setShowShortcuts((s) => !s);
      } else if (e.key === 'Escape') {
        if (showShortcuts) setShowShortcuts(false);
        if (fullscreen) setFullscreen(false);
        if (optionsOpen) setOptionsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentPageIdx, pages.length, fullscreen, optionsOpen, showShortcuts]);

  const handleDateChange = (dateVal: string, pageNum = 1) => {
    const found = editions.find((e) => e.edition_date === dateVal);
    if (found) {
      setSelectedEdition(found);
      setCurrentPageIdx(Math.max(0, pageNum - 1));
      setSearchParams({ date: found.edition_date, page: String(pageNum) }, { replace: true });
    }
  };

  const runArchiveSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (archiveQuery.trim().length < 2) return;
    setSearchingArchive(true);
    setShowArchiveResults(true);
    try {
      const res = await fetch(`/api/editions/search?q=${encodeURIComponent(archiveQuery.trim())}`);
      const json = await res.json();
      setArchiveHits(json.matches || []);
    } catch {
      setArchiveHits([]);
    } finally {
      setSearchingArchive(false);
    }
  };

  const bookmarkCurrentPage = async () => {
    if (!selectedEdition || !activePage) return;
    const savedNow = toggleSavedEpaperPageLocally({
      edition_date: selectedEdition.edition_date,
      page_number: activePage.pageNumber,
      section_title: activePage.sectionTitle,
    });
    setPageSaved(savedNow);
    if (!readerToken || !savedNow) return;
    await fetch('/api/reader/epaper-bookmarks', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${readerToken}`,
      },
      body: JSON.stringify({
        edition_date: selectedEdition.edition_date,
        page_number: activePage.pageNumber,
        section_title: activePage.sectionTitle,
      }),
    }).catch(() => {});
  };

  const shareCurrentEdition = async () => {
    if (!selectedEdition || !activePage) return;
    const url = `${CANONICAL_ORIGIN}/epaper?date=${encodeURIComponent(selectedEdition.edition_date)}&page=${activePage.pageNumber}`;
    const shareTitle = `Maheep E-Paper (${selectedEdition.edition_date}) · Page ${activePage.pageNumber}`;
    trackGrowthEvent('share_click', { path: '/epaper', cta_variant: 'epaper_toolbar_share' });
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: shareTitle, text: activePage.sectionTitle, url });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(`${shareTitle}\n${url}`);
      setSharedLinkNotice(true);
      window.setTimeout(() => setSharedLinkNotice(false), 2200);
    } catch {
      // Ignore
    }
  };

  useEffect(() => {
    stopNewspaperSpeech();
    setSpeakingTarget(null);
  }, [currentPageIdx, selectedEdition?.edition_date, paperSection]);

  useEffect(() => {
    return () => {
      stopNewspaperSpeech();
    };
  }, []);

  const togglePageSpeech = () => {
    if (!activePage || activePage.articles.length === 0) return;
    if (speakingTarget === 'page') {
      stopNewspaperSpeech();
      setSpeakingTarget(null);
      return;
    }
    const pageTranscript = activePage.articles
      .slice(0, 6)
      .map((art, i) => `${isHi ? 'समाचार' : 'Story'} ${i + 1}. ${art.title}. ${art.summary || ''}`)
      .join(' ');
    speakNewspaperText(`${activePage.sectionTitle}. ${pageTranscript}`, {
      lang: isHi ? 'hi' : 'en',
      onStart: () => setSpeakingTarget('page'),
      onEnd: () => setSpeakingTarget((curr) => (curr === 'page' ? null : curr)),
    });
  };

  const toggleStorySpeech = (key: string, title: string, summary: string) => {
    if (speakingTarget === key) {
      stopNewspaperSpeech();
      setSpeakingTarget(null);
      return;
    }
    speakNewspaperText(`${title}. ${summary || ''}`, {
      lang: isHi ? 'hi' : 'en',
      onStart: () => setSpeakingTarget(key),
      onEnd: () => setSpeakingTarget((curr) => (curr === key ? null : curr)),
    });
  };

  const copyStoryClip = async (
    key: string,
    art: { title: string; summary: string; source_name?: string; slug?: string },
  ) => {
    const shareUrl = art.slug
      ? `${window.location.origin}/news/${art.slug}`
      : `${window.location.origin}/epaper?date=${encodeURIComponent(selectedEdition?.edition_date || '')}&page=${activePage?.pageNumber || 1}`;
    const clipText = `${art.title}\n\n${art.summary}\n\n— ${art.source_name || 'Maheep News Portal'} (${selectedEdition?.edition_date || ''})\n${shareUrl}`;
    try {
      await navigator.clipboard.writeText(clipText);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 2000);
    } catch {
      // Ignore
    }
  };

  const sheetClass =
    paperTheme === 'sepia'
      ? 'bg-[#F7F0DF] text-[#292118] border-[#D9CAAE]'
      : paperTheme === 'dark'
      ? 'bg-neutral-950 text-neutral-100 border-neutral-800'
      : 'bg-[#FCFBF8] text-neutral-950 border-neutral-300';

  const bodyScaleClass =
    textScale === 'compact'
      ? 'text-[13px] leading-relaxed'
      : textScale === 'large'
      ? 'text-base sm:text-[17px] leading-[1.7]'
      : 'text-sm sm:text-[15px] leading-relaxed';

  const articleScaleClass =
    textScale === 'compact'
      ? 'text-sm sm:text-[15px] leading-relaxed'
      : textScale === 'large'
      ? 'text-[17px] sm:text-lg leading-[1.75]'
      : 'text-base leading-relaxed';

  const selectEditionDesk = (desk: MastheadDeskTarget) => {
    setPaperSection(desk);
    if (desk === 'broadsheet') {
      setSearchParams(
        selectedEdition ? { date: selectedEdition.edition_date, page: String(currentPageIdx + 1) } : {},
        { replace: true },
      );
    } else if (desk === 'beacon') {
      setSearchParams({ section: 'beacon', scopeType: 'country', slug: 'india' }, { replace: true });
    } else if (desk === 'our-pride') {
      const city = searchParams.get('city') || selectedLocalCity || 'mumbai';
      setSearchParams({ section: 'our-pride', scopeType: 'city', slug: city, city }, { replace: true });
    } else {
      setSearchParams({ section: 'worldwire', scopeType: 'country', slug: 'united-states' }, { replace: true });
    }
  };

  const activeScopeTag = (() => {
    const sec = (activePage?.sectionTitle || '').toLowerCase();
    if (sec.includes('world') || sec.includes('international') || sec.includes('global') || sec.includes('विश्व') || sec.includes('अंतर्राष्ट्रीय')) {
      return 'international' as const;
    }
    if (sec.includes('city') || sec.includes('local') || sec.includes('pride') || sec.includes('स्थानीय') || sec.includes('शहर')) {
      return 'local' as const;
    }
    if (sec.includes('national') || sec.includes('state') || sec.includes('beacon') || sec.includes('राष्ट्रीय')) {
      return 'national' as const;
    }
    return 'all' as const;
  })();

  const epaperSeoTitle =
    paperSection === 'beacon'
      ? 'The Beacon National E-Paper | Best E-Paper Site'
      : paperSection === 'our-pride'
        ? 'Our Pride City E-Paper — 339 Cities | Maheep E-Paper'
        : paperSection === 'worldwire'
          ? 'WorldWire Global E-Paper | Best E-Paper Site'
          : 'Best E-Paper Site — Maheep E-Paper | 25-Page Daily Edition';

  return (
    <PublicLayout>
      <SeoHead
        title={epaperSeoTitle}
        description="Read Maheep E-Paper, India's best e-paper site: free 25-page English & Hindi editions across 339 cities & 50 countries with PDF export."
        canonicalPath={paperSection === 'broadsheet' ? '/epaper' : `/epaper?section=${paperSection}`}
        ogLocale={isHi ? 'hi_IN' : 'en_IN'}
        keywords="best epaper site, maheep epaper, free daily epaper india, hindi epaper pdf download, our pride local epaper, the beacon national epaper, worldwire epaper"
        breadcrumbs={[
          { name: 'Home', path: '/' },
          { name: 'Best E-Paper Site — Maheep E-Paper', path: '/epaper' },
        ]}
        faqItems={MAHEEP_EPAPER_FAQS}
        speakableSelectors={['h1']}
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'WebApplication',
          name: 'Maheep E-Paper — Best E-Paper Site',
          url: `${CANONICAL_ORIGIN}/epaper`,
          applicationCategory: 'NewsApplication',
          operatingSystem: 'Web',
          isAccessibleForFree: true,
          inLanguage: ['en-IN', 'hi-IN'],
        }}
      />

      <div className={`${fullscreen ? 'max-w-6xl' : 'max-w-7xl'} mx-auto px-4 sm:px-6 py-6 space-y-5`}>
        {/* Minimalist Header + Editorial Underline Desk Tabs + Language + PDF */}
        {!fullscreen && (
          <div className="border-b border-neutral-200 dark:border-neutral-800 space-y-4 no-print">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h1 className="font-editorial text-2xl sm:text-3xl font-bold tracking-tight text-neutral-950 dark:text-white">
                  {isHi ? 'महीप दैनिक ई-पेपर' : 'Maheep E-Paper — Free 25-Page Daily Broadsheet'}
                </h1>
                <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 font-mono-tabular">
                  {isHi
                    ? '25 पृष्ठ · प्रति पृष्ठ 15 विस्तृत समाचार (375 समाचार प्रति संस्करण) · निःशुल्क PDF डाउनलोड'
                    : 'Best E-Paper Site · 25 pages × 15 full reports (375 stories/edition) · Print & Free PDF'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div
                  className="inline-flex rounded-sm border border-neutral-300 dark:border-neutral-700 overflow-hidden bg-white dark:bg-neutral-900 text-xs"
                  role="group"
                  aria-label="Newspaper Language"
                >
                  {(['all', 'en', 'hi'] as const).map((langOpt) => (
                    <button
                      key={langOpt}
                      type="button"
                      onClick={() => setLanguage(langOpt)}
                      className={`px-2.5 py-1.5 font-semibold whitespace-nowrap transition-colors ${
                        language === langOpt
                          ? 'bg-[#00652E] text-white'
                          : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800'
                      }`}
                    >
                      {langOpt === 'all' ? 'All' : langOpt === 'en' ? 'English' : 'हिन्दी'}
                    </button>
                  ))}
                </div>

                {paperSection === 'broadsheet' && selectedEdition && (
                  <button
                    type="button"
                    onClick={() => {
                      trackGrowthEvent('epaper_pdf_download', { path: '/epaper', cta_variant: 'epaper_header_pdf', language });
                      downloadEditionPdf(selectedEdition, activeAds, {
                        fileName: `maheep-epaper-full-${selectedEdition.edition_date}`,
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-sm bg-[#00652E] hover:bg-[#00451F] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" /> {isHi ? 'ई-पेपर डाउनलोड' : 'Download E-Paper'}
                  </button>
                )}
              </div>
            </div>

            {/* Minimalist 4-Desk Underline Switcher */}
            <div className="flex flex-wrap items-center gap-6" role="tablist" aria-label="E-Newspaper Edition Section">
              <button
                type="button"
                role="tab"
                aria-selected={paperSection === 'broadsheet'}
                onClick={() => selectEditionDesk('broadsheet')}
                className={`inline-flex items-center gap-1.5 pb-2.5 -mb-px text-xs sm:text-[13px] transition-colors whitespace-nowrap border-b-2 ${
                  paperSection === 'broadsheet'
                    ? 'border-[#00652E] text-[#00652E] dark:border-[#4ade80] dark:text-[#4ade80] font-bold'
                    : 'border-transparent text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 font-medium'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                {isHi ? 'पूर्ण ई-पेपर' : 'Full Paper'}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={paperSection === 'beacon'}
                onClick={() => selectEditionDesk('beacon')}
                className={`inline-flex items-center gap-1.5 pb-2.5 -mb-px text-xs sm:text-[13px] transition-colors whitespace-nowrap border-b-2 ${
                  paperSection === 'beacon'
                    ? 'border-[#00652E] text-[#00652E] dark:border-[#4ade80] dark:text-[#4ade80] font-bold'
                    : 'border-transparent text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 font-medium'
                }`}
              >
                <Landmark className="w-3.5 h-3.5" />
                {isHi ? 'द बीकन · राष्ट्रीय व राज्य' : 'The Beacon · National'}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={paperSection === 'our-pride'}
                onClick={() => selectEditionDesk('our-pride')}
                className={`inline-flex items-center gap-1.5 pb-2.5 -mb-px text-xs sm:text-[13px] transition-colors whitespace-nowrap border-b-2 ${
                  paperSection === 'our-pride'
                    ? 'border-[#00652E] text-[#00652E] dark:border-[#4ade80] dark:text-[#4ade80] font-bold'
                    : 'border-transparent text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 font-medium'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" />
                {isHi ? 'अवर प्राइड · स्थानीय शहर' : 'Our Pride · Local'}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={paperSection === 'worldwire'}
                onClick={() => selectEditionDesk('worldwire')}
                className={`inline-flex items-center gap-1.5 pb-2.5 -mb-px text-xs sm:text-[13px] transition-colors whitespace-nowrap border-b-2 ${
                  paperSection === 'worldwire'
                    ? 'border-[#00652E] text-[#00652E] dark:border-[#4ade80] dark:text-[#4ade80] font-bold'
                    : 'border-transparent text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 font-medium'
                }`}
              >
                <Globe2 className="w-3.5 h-3.5" />
                {isHi ? 'वर्ल्डवायर · अंतर्राष्ट्रीय' : 'WorldWire · International'}
              </button>
            </div>
          </div>
        )}

        {paperSection !== 'broadsheet' ? (
          <DetailedWireEPaper
            deskMode={paperSection}
            paperTheme={paperTheme}
            setPaperTheme={setPaperTheme}
            viewMode={viewMode}
            setViewMode={setViewMode}
            zoom={zoom}
            setZoom={setZoom}
            fullscreen={fullscreen}
            setFullscreen={setFullscreen}
            initialScopeType={
              paperSection === 'our-pride'
                ? 'city'
                : paperSection === 'worldwire'
                  ? 'country'
                  : searchParams.get('scopeType') === 'state'
                    ? 'state'
                    : 'country'
            }
            initialSlug={
              paperSection === 'our-pride'
                ? searchParams.get('city') || searchParams.get('slug') || selectedLocalCity || 'mumbai'
                : paperSection === 'worldwire'
                  ? searchParams.get('slug') && searchParams.get('slug') !== 'india'
                    ? searchParams.get('slug') || 'united-states'
                    : 'united-states'
                  : searchParams.get('slug') || (searchParams.get('scopeType') === 'state' ? 'maharashtra' : 'india')
            }
            initialDate={searchParams.get('date') || ''}
            onSyncParams={(nextScopeType, nextSlug, nextDate) => {
              const qp: Record<string, string> = {
                section: paperSection,
                scopeType: nextScopeType,
                slug: nextSlug,
              };
              if (nextScopeType === 'city') qp.city = nextSlug;
              if (nextDate) qp.date = nextDate;
              setSearchParams(qp, { replace: true });
            }}
            onSelectDesk={selectEditionDesk}
            broadsheetAd={broadsheetAd}
          />
        ) : (
          <>
            {/* Optional Resume Session Note */}
            {!fullscreen &&
              readerUser?.last_epaper_edition &&
              selectedEdition &&
              (readerUser.last_epaper_edition !== selectedEdition.edition_date ||
                (readerUser.last_epaper_page || 1) !== currentPageIdx + 1) && (
                <div className="p-3 rounded-lg bg-[#EAF5E5] dark:bg-[#00451F]/30 border border-[#00652E]/25 flex flex-wrap items-center justify-between gap-2 text-xs no-print">
                  <span className="text-neutral-800 dark:text-neutral-200">
                    Continue reading from Page <strong>{readerUser.last_epaper_page}</strong> ({readerUser.last_epaper_edition})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleDateChange(readerUser.last_epaper_edition || '', readerUser.last_epaper_page || 1)
                    }
                    className="px-3 py-1 rounded bg-[#00652E] text-white font-semibold"
                  >
                    Resume
                  </button>
                </div>
              )}

            {!fullscreen && <AdSlot placement="epaper_banner" />}

            {loading ? (
              <div className="py-12 text-sm text-neutral-500">
                {isHi ? 'ई-पेपर लोड हो रहा है...' : 'Loading today’s E-Paper...'}
              </div>
            ) : !selectedEdition || !activePage ? (
              <div className="p-10 border border-neutral-200 dark:border-neutral-800 rounded-lg text-center">
                <p className="text-base font-medium">No editions available yet.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Tabbed Left Sidebar: Pages (25) | Edition Index | Previous Editions Archive */}
                {!fullscreen && (
                  <aside className="lg:col-span-3 space-y-4 no-print">
                    <div className="border border-neutral-200 dark:border-neutral-800 rounded-lg p-4 bg-white dark:bg-neutral-900 space-y-3">
                      <div
                        className="grid grid-cols-3 rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 p-0.5 text-[11px] font-semibold"
                        role="tablist"
                        aria-label="E-Paper Navigation Tabs"
                      >
                        {(
                          [
                            { id: 'pages', label: isHi ? `पृष्ठ (${pages.length})` : `Pages (${pages.length})` },
                            { id: 'index', label: isHi ? 'अनुक्रमणिका' : 'Index' },
                            { id: 'archive', label: isHi ? 'संग्रह' : 'Archive' },
                          ] as const
                        ).map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            role="tab"
                            aria-selected={sidebarTab === t.id}
                            onClick={() => setSidebarTab(t.id)}
                            className={`py-1.5 rounded text-center transition-colors ${
                              sidebarTab === t.id
                                ? 'bg-[#00652E] text-white'
                                : 'text-neutral-600 dark:text-neutral-300 hover:text-[#00652E]'
                            }`}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>

                      {sidebarTab === 'pages' && (
                        <>
                          {editions.length > 0 && (
                            <div>
                              <label htmlFor="epaper-date-select" className="block text-xs font-semibold text-neutral-600 dark:text-neutral-400 mb-1">
                                {isHi ? 'संस्करण तिथि' : 'Edition Date'}
                              </label>
                              <select
                                id="epaper-date-select"
                                value={selectedEdition?.edition_date || ''}
                                onChange={(e) => handleDateChange(e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs font-mono-tabular"
                              >
                                {editions.map((ed) => (
                                  <option key={ed.id} value={ed.edition_date}>
                                    {ed.edition_date} ({ed.page_count} Pages · {ed.article_count} Stories)
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}

                          <form onSubmit={runArchiveSearch} className="relative">
                            <input
                              type="search"
                              value={archiveQuery}
                              onChange={(e) => setArchiveQuery(e.target.value)}
                              placeholder={isHi ? 'ई-पेपर में खोजें...' : 'Search inside E-Paper...'}
                              className="w-full pl-8 pr-3 py-1.5 text-xs rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                            />
                            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                          </form>

                          {showArchiveResults && (
                            <div className="p-2.5 rounded border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 space-y-1.5 max-h-48 overflow-y-auto text-xs">
                              <div className="flex items-center justify-between font-semibold text-neutral-600 dark:text-neutral-300">
                                <span>{searchingArchive ? 'Searching...' : `${archiveHits.length} Matches`}</span>
                                <button type="button" onClick={() => setShowArchiveResults(false)} className="text-[#00652E] hover:underline">
                                  Close
                                </button>
                              </div>
                              {archiveHits.map((hit, idx) => (
                                <button
                                  key={`${hit.edition_date}-${hit.pageNumber}-${idx}`}
                                  type="button"
                                  onClick={() => {
                                    handleDateChange(hit.edition_date, hit.pageNumber);
                                    setShowArchiveResults(false);
                                  }}
                                  className="w-full text-left py-1 border-t border-neutral-200 dark:border-neutral-800 hover:text-[#00652E]"
                                >
                                  <div className="font-medium line-clamp-1">{hit.title}</div>
                                  <div className="text-[10px] text-neutral-500 font-mono-tabular">
                                    {hit.edition_date} · Page {hit.pageNumber}
                                  </div>
                                </button>
                              ))}
                            </div>
                          )}

                          <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800">
                            <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400 mb-2">
                              <span className="font-semibold">{isHi ? `पृष्ठ (${pages.length})` : `Pages (${pages.length})`}</span>
                              <span className="font-mono-tabular">{activePage.articles.length} stories/pg</span>
                            </div>
                            <div className="space-y-1 max-h-[480px] overflow-y-auto pr-1">
                              {pages.map((p, idx) => (
                                <div key={p.pageNumber} className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => setCurrentPageIdx(idx)}
                                    className={`flex-1 min-w-0 text-left px-2.5 py-1.5 rounded-md text-xs transition-colors flex items-center justify-between gap-2 ${
                                      idx === currentPageIdx
                                        ? 'bg-[#00652E] text-white font-semibold'
                                        : 'hover:bg-[#EAF5E5] dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300'
                                    }`}
                                  >
                                    <span className="truncate">{p.sectionTitle}</span>
                                    <span className="font-mono-tabular shrink-0 opacity-80">
                                      P.{p.pageNumber}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      trackGrowthEvent('epaper_pdf_download', {
                                        path: '/epaper',
                                        cta_variant: `epaper_page_${p.pageNumber}_pdf`,
                                        language,
                                      });
                                      downloadEditionPdf(selectedEdition, activeAds, {
                                        singlePageNumber: p.pageNumber,
                                        fileName: `maheep-epaper-${selectedEdition.edition_date}-page-${p.pageNumber}-${p.sectionTitle}`,
                                        editionTag: `PAGE ${p.pageNumber} · ${p.sectionTitle.toUpperCase()}`,
                                      });
                                    }}
                                    title={`Download Page ${p.pageNumber} (${p.sectionTitle})`}
                                    aria-label={`Download Page ${p.pageNumber} (${p.sectionTitle})`}
                                    className="p-1.5 rounded border border-neutral-200 dark:border-neutral-700 hover:border-[#00652E] text-[#00652E] dark:text-[#4ade80] shrink-0"
                                  >
                                    <Download className="w-3 h-3" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        </>
                      )}

                      {sidebarTab === 'index' && (
                        <div className="space-y-1.5 max-h-[540px] overflow-y-auto pr-1">
                          <div className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 pb-1">
                            Clickable Edition Index · {selectedEdition.edition_date}
                          </div>
                          {pages.map((p, idx) => (
                            <div
                              key={p.pageNumber}
                              className={`p-2 rounded border text-xs transition-colors flex items-start justify-between gap-2 ${
                                idx === currentPageIdx
                                  ? 'border-[#00652E] bg-[#EAF5E5]/70 dark:bg-[#00451F]/30'
                                  : 'border-neutral-200 dark:border-neutral-800 hover:border-[#00652E]/60'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setCurrentPageIdx(idx);
                                  window.scrollTo({ top: 0, behavior: 'smooth' });
                                }}
                                className="flex-1 min-w-0 text-left space-y-0.5"
                              >
                                <div className="flex items-center justify-between gap-2 font-semibold text-[#00652E] dark:text-[#4ade80]">
                                  <span className="truncate">Page {p.pageNumber} · {p.sectionTitle}</span>
                                  <span className="font-mono-tabular text-[10px] shrink-0">{p.articles.length} stories</span>
                                </div>
                                {p.articles[0]?.title && (
                                  <div className="text-[11px] text-neutral-600 dark:text-neutral-400 line-clamp-1">
                                    {p.articles[0].title}
                                  </div>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  trackGrowthEvent('epaper_pdf_download', {
                                    path: '/epaper',
                                    cta_variant: `epaper_index_page_${p.pageNumber}_pdf`,
                                    language,
                                  });
                                  downloadEditionPdf(selectedEdition, activeAds, {
                                    singlePageNumber: p.pageNumber,
                                    fileName: `maheep-epaper-${selectedEdition.edition_date}-page-${p.pageNumber}-${p.sectionTitle}`,
                                    editionTag: `PAGE ${p.pageNumber} · ${p.sectionTitle.toUpperCase()}`,
                                  });
                                }}
                                title={`Download ${p.sectionTitle} E-Paper`}
                                aria-label={`Download ${p.sectionTitle} E-Paper`}
                                className="p-1.5 rounded border border-neutral-300 dark:border-neutral-700 hover:border-[#00652E] text-[#00652E] dark:text-[#4ade80] shrink-0"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      {sidebarTab === 'archive' && (
                        <div className="space-y-3">
                          <div>
                            <label htmlFor="epaper-month-filter" className="flex items-center gap-1.5 text-xs font-semibold text-neutral-600 dark:text-neutral-400 mb-1">
                              <Calendar className="w-3.5 h-3.5" /> Filter by Month
                            </label>
                            <div className="flex items-center gap-1.5">
                              <input
                                id="epaper-month-filter"
                                type="month"
                                value={monthFilter}
                                onChange={(e) => setMonthFilter(e.target.value)}
                                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono-tabular rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                              />
                              {monthFilter && (
                                <button
                                  type="button"
                                  onClick={() => setMonthFilter('')}
                                  className="px-2 py-1.5 text-xs font-semibold text-[#00652E] hover:underline"
                                >
                                  All
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="space-y-1.5 max-h-[460px] overflow-y-auto pr-1">
                            {filteredEditions.length === 0 ? (
                              <p className="text-xs text-neutral-500 py-4 text-center">No editions for selected month.</p>
                            ) : (
                              filteredEditions.map((ed) => {
                                const isSel = ed.edition_date === selectedEdition.edition_date;
                                return (
                                  <div
                                    key={ed.id}
                                    className={`p-2.5 rounded border text-xs flex items-center justify-between gap-2 ${
                                      isSel
                                        ? 'border-[#00652E] bg-[#EAF5E5]/70 dark:bg-[#00451F]/30'
                                        : 'border-neutral-200 dark:border-neutral-800'
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => handleDateChange(ed.edition_date, 1)}
                                      className="text-left flex-1 min-w-0"
                                    >
                                      <div className="font-mono-tabular font-semibold text-neutral-950 dark:text-white">
                                        {ed.edition_date}
                                      </div>
                                      <div className="text-[11px] text-neutral-500 font-mono-tabular">
                                        {ed.page_count} Pages · {ed.article_count} Stories
                                      </div>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        trackGrowthEvent('epaper_pdf_download', { path: '/epaper', cta_variant: 'epaper_archive_pdf', language });
                                        downloadEditionPdf(ed, activeAds, {
                                          fileName: `maheep-epaper-full-${ed.edition_date}`,
                                        });
                                      }}
                                      title={`Download ${ed.edition_date} E-Paper`}
                                      aria-label={`Download ${ed.edition_date} E-Paper`}
                                      className="p-1.5 rounded-sm border border-neutral-300 dark:border-neutral-700 hover:border-[#00652E] text-[#00652E] dark:text-[#4ade80]"
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                );
                              })
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </aside>
                )}

                {/* Reader Canvas */}
                <div className={`${fullscreen ? 'lg:col-span-12' : 'lg:col-span-9'} space-y-4`}>
                  {/* Clean Single Reader Bar */}
                  <div className="relative flex flex-wrap items-center justify-between gap-2 bg-neutral-100 dark:bg-neutral-900 px-3.5 py-2 rounded-lg no-print">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={currentPageIdx === 0}
                        onClick={() => setCurrentPageIdx((i) => Math.max(0, i - 1))}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-semibold disabled:opacity-40 hover:text-[#00652E]"
                      >
                        <ChevronLeft className="w-4 h-4" /> Prev
                      </button>
                      <select
                        aria-label="Select page"
                        value={currentPageIdx}
                        onChange={(e) => setCurrentPageIdx(Number(e.target.value) || 0)}
                        className="px-2 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs font-mono-tabular font-semibold max-w-[200px]"
                      >
                        {pages.map((p, idx) => (
                          <option key={p.pageNumber} value={idx}>
                            Page {p.pageNumber} / {pages.length} · {p.sectionTitle}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={currentPageIdx >= pages.length - 1}
                        onClick={() => setCurrentPageIdx((i) => Math.min(pages.length - 1, i + 1))}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-semibold disabled:opacity-40 hover:text-[#00652E]"
                      >
                        Next <ChevronRight className="w-4 h-4" />
                      </button>
                      {translatingPage && (
                        <span className="text-[11px] font-semibold text-[#00652E] dark:text-[#4ade80]">
                          {isHi ? 'अनुवाद हो रहा है...' : 'Translating...'}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 text-xs">
                      <div className="inline-flex rounded border border-neutral-300 dark:border-neutral-700 overflow-hidden bg-white dark:bg-neutral-950">
                        <button
                          type="button"
                          onClick={() => setViewMode('broadsheet')}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 font-semibold ${
                            viewMode === 'broadsheet' ? 'bg-[#00652E] text-white' : ''
                          }`}
                        >
                          <BookOpen className="w-3 h-3" /> Page
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewMode('article')}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 font-semibold ${
                            viewMode === 'article' ? 'bg-[#00652E] text-white' : ''
                          }`}
                        >
                          <FileText className="w-3 h-3" /> Article
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={togglePageSpeech}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border font-semibold whitespace-nowrap ${
                          speakingTarget === 'page'
                            ? 'bg-[#00652E] text-white border-[#00652E]'
                            : 'border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 hover:border-[#00652E]'
                        }`}
                      >
                        {speakingTarget === 'page' ? <Square className="w-3 h-3" /> : <Volume2 className="w-3.5 h-3.5 text-[#00652E] dark:text-[#4ade80]" />}
                        <span className="hidden sm:inline">{speakingTarget === 'page' ? 'Stop' : 'Listen'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={bookmarkCurrentPage}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border font-semibold whitespace-nowrap ${
                          pageSaved
                            ? 'bg-[#00652E] text-white border-[#00652E]'
                            : 'border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950'
                        }`}
                      >
                        <Bookmark className="w-3 h-3" />
                        <span className="hidden sm:inline">{pageSaved ? 'Saved' : 'Save'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          trackGrowthEvent('epaper_pdf_download', { path: '/epaper', cta_variant: 'epaper_toolbar_pdf', language });
                          downloadEditionPdf(selectedEdition, activeAds, {
                            fileName: `maheep-epaper-full-${selectedEdition.edition_date}`,
                          });
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-[#00652E] hover:bg-[#00451F] text-white font-semibold whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{isHi ? 'ई-पेपर डाउनलोड' : 'Download E-Paper'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          trackGrowthEvent('epaper_print', { path: '/epaper', cta_variant: 'epaper_toolbar_print', language });
                          window.print();
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 font-semibold hover:border-[#00652E] whitespace-nowrap"
                      >
                        <Printer className="w-3.5 h-3.5 text-[#00652E] dark:text-[#4ade80]" />
                        <span className="hidden sm:inline">{isHi ? 'प्रिंट' : 'Print'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setOptionsOpen((v) => !v)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border font-semibold whitespace-nowrap ${
                          optionsOpen
                            ? 'bg-[#00652E] text-white border-[#00652E]'
                            : 'border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950'
                        }`}
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        <span>Display</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setFullscreen((f) => !f)}
                        aria-label={fullscreen ? 'Exit Focus' : 'Focus Mode'}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 font-semibold whitespace-nowrap"
                      >
                        {fullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                      </button>
                    </div>

                    {/* Clean Display & Tools Popover */}
                    {optionsOpen && (
                      <div className="w-full pt-2 mt-1 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div className="flex flex-wrap items-center gap-3">
                          <div className="flex items-center gap-1.5">
                            <span className="text-neutral-500">Text:</span>
                            <div className="inline-flex rounded border border-neutral-300 dark:border-neutral-700 overflow-hidden bg-white dark:bg-neutral-950">
                              {(
                                [
                                  { id: 'compact', label: 'A-' },
                                  { id: 'standard', label: 'A' },
                                  { id: 'large', label: 'A+' },
                                ] as const
                              ).map((sz) => (
                                <button
                                  key={sz.id}
                                  type="button"
                                  onClick={() => setTextScale(sz.id)}
                                  className={`px-2 py-0.5 font-semibold ${textScale === sz.id ? 'bg-[#00652E] text-white' : ''}`}
                                >
                                  {sz.label}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <span className="text-neutral-500">Paper:</span>
                            <div className="inline-flex rounded border border-neutral-300 dark:border-neutral-700 overflow-hidden bg-white dark:bg-neutral-950">
                              {(['light', 'sepia', 'dark'] as const).map((t) => (
                                <button
                                  key={t}
                                  type="button"
                                  onClick={() => setPaperTheme(t)}
                                  className={`px-2 py-0.5 font-semibold capitalize ${paperTheme === t ? 'bg-[#00652E] text-white' : ''}`}
                                >
                                  {t}
                                </button>
                              ))}
                            </div>
                          </div>

                          {viewMode === 'broadsheet' && (
                            <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 font-mono-tabular">
                              <button type="button" onClick={() => setZoom((z) => Math.max(75, z - 15))} aria-label="Zoom out">
                                <ZoomOut className="w-3.5 h-3.5" />
                              </button>
                              <span className="px-1">{zoom}%</span>
                              <button type="button" onClick={() => setZoom((z) => Math.min(130, z + 15))} aria-label="Zoom in">
                                <ZoomIn className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              trackGrowthEvent('epaper_pdf_download', {
                                path: '/epaper',
                                cta_variant: `epaper_options_page_${activePage.pageNumber}_pdf`,
                                language,
                              });
                              downloadEditionPdf(selectedEdition, activeAds, {
                                singlePageNumber: activePage.pageNumber,
                                fileName: `maheep-epaper-${selectedEdition.edition_date}-page-${activePage.pageNumber}-${activePage.sectionTitle}`,
                                editionTag: `PAGE ${activePage.pageNumber} · ${activePage.sectionTitle.toUpperCase()}`,
                              });
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 font-semibold hover:border-[#00652E]"
                          >
                            <Download className="w-3 h-3 text-[#00652E] dark:text-[#4ade80]" /> Download Page {activePage.pageNumber}
                          </button>
                          <a
                            href={`/api/editions/${encodeURIComponent(selectedEdition.id)}/html?lang=${encodeURIComponent(language)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 font-semibold hover:border-[#00652E]"
                          >
                            <ExternalLink className="w-3 h-3" /> Full HTML
                          </a>
                          <button
                            type="button"
                            onClick={shareCurrentEdition}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 font-semibold"
                          >
                            {sharedLinkNotice ? <Check className="w-3 h-3 text-[#00652E]" /> : <Share2 className="w-3 h-3" />}
                            {sharedLinkNotice ? 'Copied' : 'Share Page'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              trackGrowthEvent('epaper_print', { path: '/epaper', cta_variant: 'epaper_options_print', language });
                              window.print();
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 font-semibold"
                          >
                            <Printer className="w-3 h-3" /> Print
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowShortcuts((s) => !s)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border font-semibold ${
                              showShortcuts
                                ? 'bg-[#00652E] text-white border-[#00652E]'
                                : 'border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950'
                            }`}
                          >
                            <HelpCircle className="w-3 h-3" /> Shortcuts
                          </button>
                        </div>
                      </div>
                    )}

                    {showShortcuts && (
                      <div className="w-full pt-2 mt-1 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-600 dark:text-neutral-300">
                        <div className="flex flex-wrap items-center gap-3">
                          <span><kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 font-mono-tabular">←</kbd> / <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 font-mono-tabular">→</kbd> Turn page</span>
                          <span><kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 font-mono-tabular">F</kbd> Focus Mode</span>
                          <span><kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 font-mono-tabular">T</kbd> Paper Theme</span>
                          <span><kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 font-mono-tabular">?</kbd> Shortcuts</span>
                          <span><kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 font-mono-tabular">Esc</kbd> Close</span>
                        </div>
                        <button type="button" onClick={() => setShowShortcuts(false)} className="text-[#00652E] font-semibold hover:underline">
                          Hide
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Clean Article Reader Mode vs Classic Broadsheet Newspaper */}
                  {viewMode === 'article' ? (
                    <div className={`epaper-print-page rounded-lg border p-5 sm:p-8 space-y-6 ${sheetClass}`}>
                      <NewspaperMasthead
                        editionDate={selectedEdition.edition_date}
                        editionLabel={activePage.sectionTitle}
                        subEditionLabel={isHi ? 'दैनिक ई-संस्करण' : 'DAILY BROADSHEET'}
                        activeScopeTag={activeScopeTag}
                        pageNumber={activePage.pageNumber}
                        totalPages={pages.length}
                        storiesCount={activePage.articles.length}
                        totalStories={selectedEdition.article_count || pages.length * 15}
                        language={language}
                        paperTheme={paperTheme}
                        leadStory={
                          activePage.articles[0]
                            ? {
                                title: activePage.articles[0].title,
                                category: activePage.articles[0].category_name,
                                imageUrl: activePage.articles[0].image_url,
                                sourceName: activePage.articles[0].source_name,
                                imageRights: activePage.articles[0].image_rights,
                              }
                            : undefined
                        }
                        onSelectDesk={selectEditionDesk}
                      />

                      {broadsheetAd ? (
                        <BroadsheetSponsorBox ad={broadsheetAd} paperTheme={paperTheme} />
                      ) : (
                        <div className="no-print mb-6 border border-dashed border-neutral-300 dark:border-neutral-700 rounded-sm px-3.5 py-2 text-xs flex flex-wrap items-center justify-between gap-2 opacity-90">
                          <span>
                            <strong className="text-[#00652E] dark:text-[#4ade80]">Advertisement Space · E-Paper Edition</strong>
                            {' · '}Sponsor daily A4 Broadsheet &amp; PDF downloads
                          </span>
                          <Link
                            to="/contact?inquiry=advertising&slot=epaper_banner"
                            className="font-semibold text-[#00652E] dark:text-[#4ade80] hover:underline"
                          >
                            Book Ad Space →
                          </Link>
                        </div>
                      )}

                      <div className="max-w-2xl mx-auto space-y-8">
                        {activePage.articles.map((art, idx) => {
                          const { standfirst, paragraphs, readMins } = getDetailedStoryBody(art.summary, art.content);
                          const timeLabel = formatIndiaDateTime(art.published_at);
                          const metaParts = [
                            art.category_name || 'News',
                            art.city_name ? art.city_name.replace(' (town)', '') : '',
                            art.state_name || '',
                            art.source_name || 'Maheep Desk',
                          ].filter(Boolean);

                          return (
                            <article key={idx} className="newspaper-story pb-8 border-b border-current/15 last:border-0 space-y-3">
                              <div className="text-xs font-semibold text-[#00652E] dark:text-[#4ade80]">
                                {metaParts.join(' · ')}
                              </div>
                              <h3 className="font-editorial text-2xl sm:text-3xl font-bold leading-tight">{art.title}</h3>
                              <div className="text-xs opacity-70 font-mono-tabular">
                                By {art.author || 'Editorial Desk'}
                                {timeLabel ? ` · ${timeLabel}` : ''} · {readMins} min read
                              </div>
                              {art.image_url && (
                                <div className="aspect-[16/9] rounded overflow-hidden bg-neutral-100">
                                  <ArticleImage
                                    src={art.image_url}
                                    alt={art.title}
                                    category={art.category_name}
                                    sourceName={art.source_name}
                                    imageRights={art.image_rights}
                                    showAuthenticBadge={false}
                                  />
                                </div>
                              )}
                              {standfirst && (
                                <p className="text-base font-semibold leading-relaxed opacity-95">{standfirst}</p>
                              )}
                              <div className={`space-y-3 opacity-90 ${articleScaleClass}`}>
                                {paragraphs.map((para, pIdx) => (
                                  <p key={pIdx}>{para}</p>
                                ))}
                              </div>
                              <div className="flex flex-wrap items-center gap-3 text-xs pt-2 no-print">
                                <button
                                  type="button"
                                  onClick={() => toggleStorySpeech(`art-${idx}`, art.title, [standfirst, ...paragraphs].filter(Boolean).join(' '))}
                                  className="inline-flex items-center gap-1 font-semibold text-[#00652E] dark:text-[#4ade80]"
                                >
                                  {speakingTarget === `art-${idx}` ? <Square className="w-3 h-3" /> : <Volume2 className="w-3.5 h-3.5" />}
                                  {speakingTarget === `art-${idx}` ? 'Stop' : 'Listen'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => copyStoryClip(`art-${idx}`, art)}
                                  className="inline-flex items-center gap-1 font-semibold opacity-80 hover:opacity-100"
                                >
                                  {copiedKey === `art-${idx}` ? <Check className="w-3.5 h-3.5 text-[#00652E]" /> : <Copy className="w-3.5 h-3.5" />}
                                  {copiedKey === `art-${idx}` ? 'Copied' : 'Copy'}
                                </button>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <div
                        key={`${selectedEdition.id}-p${activePage.pageNumber}`}
                        style={{
                          transform: `scale(${zoom / 100})`,
                          transformOrigin: 'top center',
                        }}
                        className={`epaper-print-page border rounded-sm p-4 sm:p-7 shadow-sm transition-transform ${sheetClass}`}
                      >
                        <NewspaperMasthead
                          editionDate={selectedEdition.edition_date}
                          editionLabel={activePage.sectionTitle}
                          subEditionLabel={isHi ? 'दैनिक ई-संस्करण' : 'DAILY BROADSHEET'}
                          activeScopeTag={activeScopeTag}
                          pageNumber={activePage.pageNumber}
                          totalPages={pages.length}
                          storiesCount={activePage.articles.length}
                          totalStories={selectedEdition.article_count || pages.length * 15}
                          language={language}
                          paperTheme={paperTheme}
                          leadStory={
                            activePage.articles[0]
                              ? {
                                  title: activePage.articles[0].title,
                                  category: activePage.articles[0].category_name,
                                  imageUrl: activePage.articles[0].image_url,
                                  sourceName: activePage.articles[0].source_name,
                                  imageRights: activePage.articles[0].image_rights,
                                }
                              : undefined
                          }
                          onSelectDesk={selectEditionDesk}
                        />

                        {broadsheetAd ? (
                          <div className="mb-5">
                            <BroadsheetSponsorBox ad={broadsheetAd} paperTheme={paperTheme} />
                          </div>
                        ) : (
                          <div className="no-print mb-5 border border-dashed border-neutral-300 dark:border-neutral-700 rounded-sm px-3.5 py-2 text-xs flex flex-wrap items-center justify-between gap-2 opacity-90">
                            <span>
                              <strong className="text-[#00652E] dark:text-[#4ade80]">Advertisement Space · E-Paper Broadsheet</strong>
                              {' · '}Sponsor daily 25-page Digital Broadsheet &amp; A4 PDFs
                            </span>
                            <Link
                              to="/contact?inquiry=advertising&slot=epaper_banner"
                              className="font-semibold text-[#00652E] dark:text-[#4ade80] hover:underline"
                            >
                              Book Ad Space →
                            </Link>
                          </div>
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 print:grid-cols-3 gap-x-6 gap-y-5">
                          {activePage.articles.map((art, idx) => {
                            const { standfirst, paragraphs, readMins } = getDetailedStoryBody(
                              art.summary,
                              art.content,
                            );
                            const timeLabel = formatIndiaDateTime(art.published_at);
                            const isLead = idx === 0;
                            const metaParts = [
                              art.category_name || 'News',
                              art.city_name ? art.city_name.replace(' (town)', '') : '',
                              art.state_name || '',
                              art.source_name || 'Maheep Desk',
                            ].filter(Boolean);
                            const datelinePrefix = (
                              art.city_name
                                ? art.city_name.replace(' (town)', '')
                                : art.state_name || (isHi ? 'नई दिल्ली' : 'NEW DELHI')
                            ).toUpperCase();

                            return (
                              <article
                                key={`${art.title}-${idx}`}
                                className={`newspaper-story pb-4 border-b border-current/20 ${
                                  isLead
                                    ? 'md:col-span-2 xl:col-span-3 print:col-span-3 border-b-2 border-[#00652E]/60 pb-5'
                                    : 'xl:border-r xl:border-current/15 xl:pr-5 xl:[&:nth-child(3n+1)]:border-r-0 xl:[&:nth-child(3n+1)]:pr-0 print:border-r print:border-neutral-300 print:pr-4'
                                }`}
                              >
                                <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#DF2525] mb-1">
                                  {metaParts.join(' · ')}
                                </div>

                                <div className={isLead ? 'grid grid-cols-1 md:grid-cols-12 gap-5 items-start' : 'space-y-2'}>
                                  {isLead && art.image_url && (
                                    <div className="md:col-span-5 aspect-[4/3] overflow-hidden bg-neutral-100 border border-current/15">
                                      <ArticleImage
                                        src={art.image_url}
                                        alt={art.title}
                                        category={art.category_name}
                                        sourceName={art.source_name}
                                        imageRights={art.image_rights}
                                        showAuthenticBadge={false}
                                      />
                                    </div>
                                  )}

                                  <div className={isLead && art.image_url ? 'md:col-span-7 space-y-2' : 'space-y-2'}>
                                    <h3
                                      className={`font-editorial font-bold leading-tight ${
                                        isLead ? 'text-2xl sm:text-3xl' : 'text-[17px] sm:text-lg'
                                      }`}
                                    >
                                      {art.title}
                                    </h3>

                                    <div className="text-[10px] opacity-70 font-mono-tabular">
                                      By {art.author || 'Editorial Desk'}
                                      {timeLabel ? ` · ${timeLabel}` : ''} · {readMins} min read
                                    </div>

                                    {!isLead && idx <= 3 && art.image_url && (
                                      <div className="aspect-[16/9] overflow-hidden bg-neutral-100 border border-current/15 my-1.5">
                                        <ArticleImage
                                          src={art.image_url}
                                          alt={art.title}
                                          category={art.category_name}
                                          sourceName={art.source_name}
                                          imageRights={art.image_rights}
                                          showAuthenticBadge={false}
                                        />
                                      </div>
                                    )}

                                    {standfirst && (
                                      <p className="text-xs sm:text-[13px] font-semibold opacity-95 leading-snug">{standfirst}</p>
                                    )}

                                    <div className={`space-y-2 opacity-90 text-justify ${bodyScaleClass}`}>
                                      {paragraphs.map((para, pIdx) => (
                                        <p
                                          key={pIdx}
                                          className={
                                            isLead && pIdx === 0
                                              ? 'first-letter:float-left first-letter:font-editorial first-letter:text-4xl first-letter:font-bold first-letter:mr-2 first-letter:leading-none first-letter:text-[#00652E]'
                                              : ''
                                          }
                                        >
                                          {pIdx === 0 && !standfirst ? (
                                            <>
                                              <span className="font-bold tracking-wide">{datelinePrefix}: </span>
                                              {para}
                                            </>
                                          ) : (
                                            para
                                          )}
                                        </p>
                                      ))}
                                    </div>

                                    <div className="pt-1 flex flex-wrap items-center gap-3 text-xs no-print">
                                      <button
                                        type="button"
                                        onClick={() => toggleStorySpeech(`sheet-${idx}`, art.title, [standfirst, ...paragraphs].filter(Boolean).join(' '))}
                                        className="inline-flex items-center gap-1 font-semibold text-[#00652E] dark:text-[#4ade80]"
                                      >
                                        {speakingTarget === `sheet-${idx}` ? <Square className="w-3 h-3" /> : <Volume2 className="w-3.5 h-3.5" />}
                                        {speakingTarget === `sheet-${idx}` ? 'Stop' : 'Listen'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => copyStoryClip(`sheet-${idx}`, art)}
                                        className="inline-flex items-center gap-1 font-semibold opacity-75 hover:opacity-100"
                                      >
                                        {copiedKey === `sheet-${idx}` ? <Check className="w-3.5 h-3.5 text-[#00652E]" /> : <Copy className="w-3.5 h-3.5" />}
                                        {copiedKey === `sheet-${idx}` ? 'Copied' : 'Copy'}
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Simple Bottom Page Switch */}
                  <div className="flex items-center justify-between pt-2 no-print">
                    <button
                      type="button"
                      disabled={currentPageIdx === 0}
                      onClick={() => {
                        setCurrentPageIdx((i) => Math.max(0, i - 1));
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-neutral-300 dark:border-neutral-700 text-xs font-semibold disabled:opacity-40 hover:border-[#00652E]"
                    >
                      <ChevronLeft className="w-4 h-4" /> Previous Page
                    </button>
                    <span className="text-xs font-mono-tabular text-neutral-500">
                      Page {activePage.pageNumber} of {pages.length}
                    </span>
                    <button
                      type="button"
                      disabled={currentPageIdx >= pages.length - 1}
                      onClick={() => {
                        setCurrentPageIdx((i) => Math.min(pages.length - 1, i + 1));
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#00652E] hover:bg-[#00451F] text-white text-xs font-semibold disabled:opacity-40"
                    >
                      Next Page <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {!fullscreen && <AeoFaqSection />}
      </div>
    </PublicLayout>
  );
}
