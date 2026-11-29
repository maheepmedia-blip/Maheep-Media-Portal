import {
  BookOpen,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  FileText,
  Globe2,
  Landmark,
  MapPin,
  Maximize2,
  Minimize2,
  Printer,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Square,
  Volume2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import type { CountryDirectoryItem } from '../../shared/countries.ts';
import { usePortal } from '../context/PortalContext.tsx';
import type { Advertisement, CityItem, StateItem } from '../types/news.ts';
import { formatIndiaDateTime } from '../utils/date.ts';
import { speakNewspaperText, stopNewspaperSpeech } from '../utils/speech.ts';
import { ArticleImage } from './ArticleImage.tsx';
import { type MastheadDeskTarget, NewspaperMasthead } from './NewspaperMasthead.tsx';
import { VerifiedAuthenticBadge } from './VerifiedAuthenticBadge.tsx';

type PaperTheme = 'light' | 'sepia' | 'dark';
type ReaderViewMode = 'broadsheet' | 'article';
type TextScale = 'compact' | 'standard' | 'large';
export type WireDeskMode = 'beacon' | 'our-pride' | 'worldwire';

interface WireDispatchItem {
  id: string;
  scope_type: 'city' | 'state' | 'country';
  scope_slug: string;
  scope_label: string;
  beat: string;
  title: string;
  summary: string;
  detailed_body: string;
  image_url: string;
  image_rights: string;
  source_name: string;
  source_url: string;
  author: string;
  language: string;
  published_at: string;
  is_curated?: boolean;
  slug?: string;
}

interface Wire300Response {
  scope: {
    scopeType: 'city' | 'state' | 'country';
    scopeSlug: string;
    label: string;
    sublabel: string;
    stateName?: string;
    capital?: string;
    region?: string;
    lat?: number;
    lon?: number;
  };
  totalAvailable: number;
  totalFiltered: number;
  maxTarget: number;
  page: number;
  pageSize: number;
  totalPages: number;
  beatCounts: Record<string, number>;
  availableDates: Array<{ date: string; count: number }>;
  dispatches: WireDispatchItem[];
}

interface DetailedReportData {
  id: string;
  title: string;
  summary: string;
  paragraphs: string[];
  imageUrl: string;
  imageRights: string;
  sourceName: string;
  sourceUrl: string;
  author: string;
  publishedAt: string;
  scopeLabel: string;
}

interface DetailedWireEPaperProps {
  deskMode: WireDeskMode;
  paperTheme: PaperTheme;
  setPaperTheme: (t: PaperTheme) => void;
  viewMode: ReaderViewMode;
  setViewMode: (v: ReaderViewMode) => void;
  zoom: number;
  setZoom: React.Dispatch<React.SetStateAction<number>>;
  fullscreen: boolean;
  setFullscreen: React.Dispatch<React.SetStateAction<boolean>>;
  initialSlug?: string;
  initialScopeType?: 'city' | 'state' | 'country';
  onSyncParams?: (scopeType: 'city' | 'state' | 'country', slug: string) => void;
  onSelectDesk?: (desk: MastheadDeskTarget) => void;
  broadsheetAd: Advertisement | null;
}

const BEAT_LABELS: Array<{ id: string; label: string; hiLabel: string }> = [
  { id: 'all', label: 'All Categories', hiLabel: 'सभी श्रेणियां' },
  { id: 'top', label: 'Top Stories', hiLabel: 'प्रमुख समाचार' },
  { id: 'governance', label: 'Governance & Civic', hiLabel: 'शासन एवं नागरिक सेवाएं' },
  { id: 'economy', label: 'Economy & Jobs', hiLabel: 'अर्थव्यवस्था एवं रोजगार' },
  { id: 'society', label: 'Health & Education', hiLabel: 'स्वास्थ्य एवं शिक्षा' },
  { id: 'law', label: 'Law & Diplomacy', hiLabel: 'कानून एवं कूटनीति' },
  { id: 'culture', label: 'Culture & Sports', hiLabel: 'संस्कृति एवं खेल' },
  { id: 'regional', label: 'Archive & Regional', hiLabel: 'क्षेत्रीय एवं संग्रह' },
];

const QUICK_CITIES = [
  { slug: 'mumbai', label: 'Mumbai' },
  { slug: 'delhi', label: 'Delhi' },
  { slug: 'bengaluru', label: 'Bengaluru' },
  { slug: 'hyderabad', label: 'Hyderabad' },
  { slug: 'chennai', label: 'Chennai' },
  { slug: 'kolkata', label: 'Kolkata' },
  { slug: 'pune', label: 'Pune' },
  { slug: 'jaipur', label: 'Jaipur' },
  { slug: 'lucknow', label: 'Lucknow' },
  { slug: 'patna', label: 'Patna' },
] as const;

const QUICK_STATES = [
  { type: 'country' as const, slug: 'india', label: 'India (National)' },
  { type: 'state' as const, slug: 'maharashtra', label: 'Maharashtra' },
  { type: 'state' as const, slug: 'uttar-pradesh', label: 'Uttar Pradesh' },
  { type: 'state' as const, slug: 'karnataka', label: 'Karnataka' },
  { type: 'state' as const, slug: 'tamil-nadu', label: 'Tamil Nadu' },
  { type: 'state' as const, slug: 'gujarat', label: 'Gujarat' },
  { type: 'state' as const, slug: 'rajasthan', label: 'Rajasthan' },
  { type: 'state' as const, slug: 'west-bengal', label: 'West Bengal' },
] as const;

const QUICK_COUNTRIES = [
  { slug: 'united-states', label: 'United States' },
  { slug: 'united-kingdom', label: 'United Kingdom' },
  { slug: 'japan', label: 'Japan' },
  { slug: 'germany', label: 'Germany' },
  { slug: 'france', label: 'France' },
  { slug: 'australia', label: 'Australia' },
  { slug: 'canada', label: 'Canada' },
  { slug: 'united-arab-emirates', label: 'UAE' },
] as const;

export function DetailedWireEPaper({
  deskMode,
  paperTheme,
  setPaperTheme,
  viewMode,
  setViewMode,
  zoom,
  setZoom,
  fullscreen,
  setFullscreen,
  initialSlug,
  initialScopeType,
  onSyncParams,
  onSelectDesk,
  broadsheetAd,
}: DetailedWireEPaperProps) {
  const { language } = usePortal();
  const isHi = language === 'hi';

  const defaultScopeType: 'city' | 'state' | 'country' =
    deskMode === 'our-pride'
      ? 'city'
      : deskMode === 'worldwire'
        ? 'country'
        : initialScopeType === 'state'
          ? 'state'
          : 'country';

  const defaultSlug =
    initialSlug ||
    (deskMode === 'our-pride'
      ? 'mumbai'
      : deskMode === 'worldwire'
        ? 'united-states'
        : defaultScopeType === 'state'
          ? 'maharashtra'
          : 'india');

  const [scopeType, setScopeType] = useState<'city' | 'state' | 'country'>(defaultScopeType);
  const [scopeSlug, setScopeSlug] = useState<string>(defaultSlug);

  // Directory datasets
  const [cities, setCities] = useState<CityItem[]>([]);
  const [states, setStates] = useState<StateItem[]>([]);
  const [countries, setCountries] = useState<CountryDirectoryItem[]>([]);
  const [dirSearch, setDirSearch] = useState('');
  const [dirGroupFilter, setDirGroupFilter] = useState('');

  // Edition & pagination state
  const [page, setPage] = useState(1);
  const [beat, setBeat] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [sidebarTab, setSidebarTab] = useState<'locations' | 'categories' | 'dates'>('locations');
  const [storyQuery, setStoryQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [wireData, setWireData] = useState<Wire300Response | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const latestReqIdRef = useRef(0);
  const activeAbortRef = useRef<AbortController | null>(null);

  // Reader UX state
  const [textScale, setTextScale] = useState<TextScale>('standard');
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [speakingTarget, setSpeakingTarget] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [weather, setWeather] = useState<{
    temperature: number;
    condition: string;
  } | null>(null);

  // Detailed Report Modal
  const [modalDetail, setModalDetail] = useState<DetailedReportData | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(storyQuery.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [storyQuery]);

  useEffect(() => {
    setPage(1);
    setBeat('all');
    setDateFilter('');
    setSidebarTab('locations');
    setStoryQuery('');
    setDebouncedQuery('');
    setDirSearch('');
    setDirGroupFilter('');
    setWireData(null);

    if (deskMode === 'our-pride') {
      setScopeType('city');
      setScopeSlug(initialScopeType === 'city' && initialSlug ? initialSlug : 'mumbai');
    } else if (deskMode === 'worldwire') {
      setScopeType('country');
      setScopeSlug(initialScopeType === 'country' && initialSlug && initialSlug !== 'india' ? initialSlug : 'united-states');
    } else {
      const nextType = initialScopeType === 'state' ? 'state' : 'country';
      setScopeType(nextType);
      setScopeSlug(nextType === 'state' ? initialSlug || 'maharashtra' : 'india');
    }
  }, [deskMode]);

  useEffect(() => {
    if (!initialSlug) return;
    const expectedType: 'city' | 'state' | 'country' =
      deskMode === 'our-pride'
        ? 'city'
        : deskMode === 'worldwire'
          ? 'country'
          : initialScopeType === 'state'
            ? 'state'
            : 'country';
    if (
      (deskMode === 'our-pride' && expectedType === 'city' && initialSlug !== scopeSlug) ||
      (deskMode === 'worldwire' && expectedType === 'country' && initialSlug !== 'india' && initialSlug !== scopeSlug) ||
      (deskMode === 'beacon' && (expectedType !== scopeType || initialSlug !== scopeSlug))
    ) {
      setWireData(null);
      setScopeType(expectedType);
      setScopeSlug(initialSlug);
      setPage(1);
    }
  }, [initialSlug, initialScopeType]);

  useEffect(() => {
    let active = true;
    if (deskMode === 'our-pride' && cities.length === 0) {
      fetch('/api/cities?limit=400')
        .then((r) => r.json())
        .then((j) => {
          if (active && Array.isArray(j.cities)) setCities(j.cities);
        })
        .catch(() => {});
    }
    if (deskMode === 'beacon' && states.length === 0) {
      fetch('/api/states')
        .then((r) => r.json())
        .then((j) => {
          if (active && Array.isArray(j.states)) setStates(j.states);
        })
        .catch(() => {});
    }
    if ((deskMode === 'worldwire' || deskMode === 'beacon') && countries.length === 0) {
      fetch('/api/epaper/countries')
        .then((r) => r.json())
        .then((j) => {
          if (active && Array.isArray(j.countries)) setCountries(j.countries);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [deskMode, cities.length, states.length, countries.length]);

  const loadWire = useCallback(
    async (forceRefresh = false) => {
      if (!scopeSlug) return;
      if (activeAbortRef.current) {
        activeAbortRef.current.abort();
      }
      const controller = new AbortController();
      activeAbortRef.current = controller;
      const reqId = ++latestReqIdRef.current;

      if (forceRefresh) setRefreshing(true);
      else setLoading(true);
      setError('');
      try {
        const qs = new URLSearchParams({
          scope: scopeType,
          slug: scopeSlug,
          page: String(page),
          pageSize: '15',
          beat,
          lang: language,
        });
        if (debouncedQuery) qs.set('q', debouncedQuery);
        if (dateFilter) qs.set('date', dateFilter);
        if (forceRefresh) qs.set('refresh', '1');

        const res = await fetch(`/api/epaper/wire300?${qs.toString()}`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        const json = await res.json();
        if (reqId !== latestReqIdRef.current) return;
        if (!res.ok) throw new Error(json.error || 'Failed to load edition');
        setWireData(json as Wire300Response);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (reqId !== latestReqIdRef.current) return;
        setError(err instanceof Error ? err.message : 'Unable to load E-Paper stories.');
      } finally {
        if (reqId === latestReqIdRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [scopeType, scopeSlug, page, beat, dateFilter, debouncedQuery, language],
  );

  useEffect(() => {
    void loadWire(false);
    if (onSyncParams) onSyncParams(scopeType, scopeSlug);
    return () => {
      if (activeAbortRef.current) activeAbortRef.current.abort();
    };
  }, [loadWire]);

  useEffect(() => {
    const lat = wireData?.scope?.lat;
    const lon = wireData?.scope?.lon;
    if (scopeType !== 'city' || lat === undefined || lon === undefined) {
      setWeather(null);
      return;
    }
    let active = true;
    fetch(`/api/weather?lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lon))}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (active && json?.current) {
          setWeather({
            temperature: Number(json.current.temperature ?? 0),
            condition: String(json.current.condition || ''),
          });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [scopeType, wireData?.scope?.lat, wireData?.scope?.lon]);

  useEffect(() => {
    stopNewspaperSpeech();
    setSpeakingTarget(null);
  }, [scopeType, scopeSlug, page]);

  useEffect(() => {
    return () => {
      stopNewspaperSpeech();
    };
  }, []);

  const openDetailedReport = async (item: WireDispatchItem) => {
    setLoadingDetail(true);
    setModalDetail({
      id: item.id,
      title: item.title,
      summary: item.summary,
      paragraphs: (item.detailed_body || item.summary || item.title)
        .split(/\n+/)
        .map((p) => p.trim())
        .filter(Boolean),
      imageUrl: item.image_url,
      imageRights: item.image_rights,
      sourceName: item.source_name,
      sourceUrl: item.source_url,
      author: item.author,
      publishedAt: item.published_at,
      scopeLabel: item.scope_label,
    });
    try {
      const res = await fetch(
        `/api/epaper/wire300/detail?id=${encodeURIComponent(item.id)}&lang=${encodeURIComponent(language)}`,
        { cache: 'no-store' },
      );
      if (res.ok) {
        const json = await res.json();
        if (json.detail) setModalDetail(json.detail);
      }
    } catch {
      // Keep preview detail
    } finally {
      setLoadingDetail(false);
    }
  };

  useEffect(() => {
    if (!modalDetail) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalDetail(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [modalDetail]);

  const stateFilterOptions = useMemo(() => {
    const set = new Set<string>();
    for (const c of cities) {
      if (c.state_name) set.add(c.state_name);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [cities]);

  const filteredCities = useMemo(() => {
    const q = dirSearch.trim().toLowerCase();
    return cities.filter((c) => {
      if (dirGroupFilter && c.state_name !== dirGroupFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.state_name.toLowerCase().includes(q)
      );
    });
  }, [cities, dirSearch, dirGroupFilter]);

  const filteredStates = useMemo(() => {
    const q = dirSearch.trim().toLowerCase();
    return states.filter((s) => {
      if (dirGroupFilter && s.type !== dirGroupFilter) return false;
      if (!q) return true;
      return s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q);
    });
  }, [states, dirSearch, dirGroupFilter]);

  const worldCountries = useMemo(
    () => countries.filter((c) => (deskMode === 'worldwire' ? c.slug !== 'india' : true)),
    [countries, deskMode],
  );

  const regionOptions = useMemo(() => {
    const set = new Set<string>();
    for (const c of worldCountries) set.add(c.region);
    return Array.from(set);
  }, [worldCountries]);

  const filteredCountries = useMemo(() => {
    const q = dirSearch.trim().toLowerCase();
    return worldCountries.filter((c) => {
      if (dirGroupFilter && c.region !== dirGroupFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.capital.toLowerCase().includes(q) ||
        c.region.toLowerCase().includes(q)
      );
    });
  }, [worldCountries, dirSearch, dirGroupFilter]);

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

  const dispatches = wireData?.dispatches || [];

  const togglePageSpeech = () => {
    if (dispatches.length === 0) return;
    if (speakingTarget === 'page') {
      stopNewspaperSpeech();
      setSpeakingTarget(null);
      return;
    }
    const transcript = dispatches
      .slice(0, 8)
      .map((d, idx) => `${isHi ? 'समाचार' : 'Report'} ${idx + 1}. ${d.title}. ${d.summary}`)
      .join(' ');
    speakNewspaperText(
      `${wireData?.scope.label || 'Maheep E-Paper'} ${isHi ? 'पृष्ठ' : 'Page'} ${page}. ${transcript}`,
      {
        lang: isHi ? 'hi' : 'en',
        onStart: () => setSpeakingTarget('page'),
        onEnd: () => setSpeakingTarget((curr) => (curr === 'page' ? null : curr)),
      },
    );
  };

  const toggleStorySpeech = (key: string, title: string, summary: string) => {
    if (speakingTarget === key) {
      stopNewspaperSpeech();
      setSpeakingTarget(null);
      return;
    }
    speakNewspaperText(`${title}. ${summary}`, {
      lang: isHi ? 'hi' : 'en',
      onStart: () => setSpeakingTarget(key),
      onEnd: () => setSpeakingTarget((curr) => (curr === key ? null : curr)),
    });
  };

  const copyStoryClip = async (key: string, art: WireDispatchItem) => {
    const clip = `${art.title}\n\n${art.summary}\n\n— ${wireData?.scope.label || 'Maheep E-Paper'} · ${art.source_name}\n${art.source_url}`;
    try {
      await navigator.clipboard.writeText(clip);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 2000);
    } catch {
      // Ignore
    }
  };

  const selectScope = (nextType: 'city' | 'state' | 'country', nextSlug: string) => {
    if (nextType !== scopeType || nextSlug !== scopeSlug) {
      setWireData(null);
    }
    setScopeType(nextType);
    setScopeSlug(nextSlug);
    setPage(1);
    setBeat('all');
    setDateFilter('');
  };

  const deskTitle = isHi
    ? deskMode === 'our-pride'
      ? 'अवर प्राइड'
      : deskMode === 'worldwire'
        ? 'वर्ल्डवायर'
        : 'द बीकन'
    : deskMode === 'our-pride'
      ? 'Our Pride'
      : deskMode === 'worldwire'
        ? 'WorldWire'
        : 'The Beacon';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Tabbed Left Selector Card: Locations | Categories | Dates */}
      {!fullscreen && (
        <aside className="lg:col-span-3 no-print">
          <div className="border border-neutral-200 dark:border-neutral-800 rounded-lg p-4 bg-white dark:bg-neutral-900 space-y-3">
            <div
              className="grid grid-cols-3 rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 p-0.5 text-[11px] font-semibold"
              role="tablist"
              aria-label="Edition Directory Tabs"
            >
              {(
                [
                  { id: 'locations', label: isHi ? 'स्थान' : 'Locations' },
                  { id: 'categories', label: isHi ? 'श्रेणी' : 'Categories' },
                  { id: 'dates', label: isHi ? 'तिथि' : 'Dates' },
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

            {sidebarTab === 'locations' && (
              <>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#00652E] dark:text-[#4ade80]">
                  {deskMode === 'our-pride'
                    ? isHi ? `शहर चुनें (${cities.length || 339})` : `Select City (${cities.length || 339})`
                    : deskMode === 'worldwire'
                      ? isHi ? `देश चुनें (${worldCountries.length || 49})` : `Select Country (${worldCountries.length || 49})`
                      : isHi ? `भारत एवं राज्य (${states.length || 36})` : `India & States (${states.length || 36})`}
                </h2>

                {deskMode === 'beacon' && (
                  <button
                    type="button"
                    onClick={() => selectScope('country', 'india')}
                    className={`w-full text-left px-3 py-2 rounded-md text-xs font-semibold border transition-colors ${
                      scopeType === 'country' && scopeSlug === 'india'
                        ? 'bg-[#00652E] text-white border-[#00652E]'
                        : 'bg-[#EAF5E5]/60 dark:bg-[#00451F]/30 text-[#00652E] dark:text-[#4ade80] border-[#00652E]/30 hover:bg-[#00652E] hover:text-white'
                    }`}
                  >
                    India · National Edition
                  </button>
                )}

                <div className="relative">
                  <input
                    type="search"
                    value={dirSearch}
                    onChange={(e) => setDirSearch(e.target.value)}
                    placeholder={
                      deskMode === 'our-pride'
                        ? 'Search city...'
                        : deskMode === 'worldwire'
                          ? 'Search country...'
                          : 'Search state...'
                    }
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                  />
                  <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                </div>

                {deskMode === 'our-pride' && (
                  <select
                    aria-label="Filter cities by State"
                    value={dirGroupFilter}
                    onChange={(e) => setDirGroupFilter(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                  >
                    <option value="">All States &amp; UTs</option>
                    {stateFilterOptions.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                )}

                {deskMode === 'worldwire' && (
                  <select
                    aria-label="Filter countries by Region"
                    value={dirGroupFilter}
                    onChange={(e) => setDirGroupFilter(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                  >
                    <option value="">All Regions</option>
                    {regionOptions.map((reg) => (
                      <option key={reg} value={reg}>
                        {reg}
                      </option>
                    ))}
                  </select>
                )}

                <div className="space-y-1 max-h-[380px] overflow-y-auto pr-1">
                  {deskMode === 'our-pride' &&
                    filteredCities.map((c) => {
                      const active = scopeType === 'city' && scopeSlug === c.slug;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => selectScope('city', c.slug)}
                          className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs transition-colors flex items-center justify-between gap-2 ${
                            active
                              ? 'bg-[#00652E] text-white font-semibold'
                              : 'hover:bg-[#EAF5E5] dark:hover:bg-neutral-800 text-neutral-800 dark:text-neutral-200'
                          }`}
                        >
                          <span className="truncate">{c.name.replace(' (town)', '')}</span>
                          <span className={`text-[10px] truncate ${active ? 'text-[#EAF5E5]' : 'text-neutral-400'}`}>
                            {c.state_name}
                          </span>
                        </button>
                      );
                    })}

                  {deskMode === 'beacon' &&
                    filteredStates.map((st) => {
                      const active = scopeType === 'state' && scopeSlug === st.slug;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => selectScope('state', st.slug)}
                          className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs transition-colors flex items-center justify-between gap-2 ${
                            active
                              ? 'bg-[#00652E] text-white font-semibold'
                              : 'hover:bg-[#EAF5E5] dark:hover:bg-neutral-800 text-neutral-800 dark:text-neutral-200'
                          }`}
                        >
                          <span className="truncate">{st.name}</span>
                          <span className={`text-[10px] font-mono-tabular ${active ? 'text-[#EAF5E5]' : 'text-neutral-400'}`}>
                            {st.code}
                          </span>
                        </button>
                      );
                    })}

                  {deskMode === 'worldwire' &&
                    filteredCountries.map((ct) => {
                      const active = scopeType === 'country' && scopeSlug === ct.slug;
                      return (
                        <button
                          key={ct.slug}
                          type="button"
                          onClick={() => selectScope('country', ct.slug)}
                          className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs transition-colors flex items-center justify-between gap-2 ${
                            active
                              ? 'bg-[#00652E] text-white font-semibold'
                              : 'hover:bg-[#EAF5E5] dark:hover:bg-neutral-800 text-neutral-800 dark:text-neutral-200'
                          }`}
                        >
                          <span className="truncate">{ct.name}</span>
                          <span className={`text-[10px] truncate ${active ? 'text-[#EAF5E5]' : 'text-neutral-400'}`}>
                            {ct.region}
                          </span>
                        </button>
                      );
                    })}
                </div>
              </>
            )}

            {sidebarTab === 'categories' && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 pb-1">
                  Filter by Editorial Beat
                </div>
                {BEAT_LABELS.map((b) => {
                  const count = wireData?.beatCounts[b.id] || 0;
                  if (b.id !== 'all' && count === 0) return null;
                  const active = beat === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        setBeat(b.id);
                        setPage(1);
                      }}
                      className={`w-full text-left px-3 py-2 rounded-md text-xs transition-colors flex items-center justify-between gap-2 ${
                        active
                          ? 'bg-[#00652E] text-white font-semibold'
                          : 'hover:bg-[#EAF5E5] dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300'
                      }`}
                    >
                      <span>{isHi ? b.hiLabel : b.label}</span>
                      <span className={`font-mono-tabular text-[11px] ${active ? 'text-[#EAF5E5]' : 'text-neutral-400'}`}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {sidebarTab === 'dates' && (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                  <Calendar className="w-3.5 h-3.5" /> Filter by Dispatch Date
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDateFilter('');
                    setPage(1);
                  }}
                  className={`w-full text-left px-3 py-2 rounded-md text-xs flex items-center justify-between ${
                    !dateFilter
                      ? 'bg-[#00652E] text-white font-semibold'
                      : 'hover:bg-[#EAF5E5] dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  <span>All Recent Dates</span>
                  <span className="font-mono-tabular text-[11px]">{wireData?.totalAvailable || 375}</span>
                </button>
                <div className="space-y-1 max-h-[380px] overflow-y-auto pr-1">
                  {(wireData?.availableDates || []).map((d) => {
                    const active = dateFilter === d.date;
                    return (
                      <button
                        key={d.date}
                        type="button"
                        onClick={() => {
                          setDateFilter(d.date);
                          setPage(1);
                        }}
                        className={`w-full text-left px-3 py-1.5 rounded-md text-xs flex items-center justify-between font-mono-tabular ${
                          active
                            ? 'bg-[#00652E] text-white font-semibold'
                            : 'hover:bg-[#EAF5E5] dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300'
                        }`}
                      >
                        <span>{d.date}</span>
                        <span className={active ? 'text-[#EAF5E5]' : 'text-neutral-400'}>{d.count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </aside>
      )}

      {/* Main Reader Area */}
      <div className={`${fullscreen ? 'lg:col-span-12' : 'lg:col-span-9'} space-y-4`}>
        {/* Quiet 1-Line Quick Switch Strip */}
        {!fullscreen && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs no-print">
            <span className="font-semibold text-neutral-500 dark:text-neutral-400 shrink-0">Quick Switch:</span>
            {deskMode === 'our-pride' &&
              QUICK_CITIES.map((c) => {
                const active = scopeType === 'city' && scopeSlug === c.slug;
                return (
                  <button
                    key={c.slug}
                    type="button"
                    onClick={() => selectScope('city', c.slug)}
                    className={`px-2.5 py-1 rounded border transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#00652E] text-white border-[#00652E] font-semibold'
                        : 'bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 hover:border-[#00652E]'
                    }`}
                  >
                    {c.label}
                  </button>
                );
              })}
            {deskMode === 'beacon' &&
              QUICK_STATES.map((st) => {
                const active = scopeType === st.type && scopeSlug === st.slug;
                return (
                  <button
                    key={`${st.type}-${st.slug}`}
                    type="button"
                    onClick={() => selectScope(st.type, st.slug)}
                    className={`px-2.5 py-1 rounded border transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#00652E] text-white border-[#00652E] font-semibold'
                        : 'bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 hover:border-[#00652E]'
                    }`}
                  >
                    {st.label}
                  </button>
                );
              })}
            {deskMode === 'worldwire' &&
              QUICK_COUNTRIES.map((ct) => {
                const active = scopeType === 'country' && scopeSlug === ct.slug;
                return (
                  <button
                    key={ct.slug}
                    type="button"
                    onClick={() => selectScope('country', ct.slug)}
                    className={`px-2.5 py-1 rounded border transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#00652E] text-white border-[#00652E] font-semibold'
                        : 'bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 hover:border-[#00652E]'
                    }`}
                  >
                    {ct.label}
                  </button>
                );
              })}
          </div>
        )}

        {/* Clean Single Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-neutral-100 dark:bg-neutral-900 px-3.5 py-2 rounded-lg no-print">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {wireData && (
              <div className="flex items-center gap-1.5 font-mono-tabular">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded font-semibold disabled:opacity-40 hover:text-[#00652E]"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Prev
                </button>
                <select
                  aria-label="Jump to page"
                  value={wireData.page}
                  onChange={(e) => setPage(Number(e.target.value) || 1)}
                  className="px-2 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 font-semibold"
                >
                  {Array.from({ length: wireData.totalPages }, (_, i) => i + 1).map((pNum) => (
                    <option key={pNum} value={pNum}>
                      Page {pNum} / {wireData.totalPages}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={page >= wireData.totalPages}
                  onClick={() => setPage((p) => Math.min(wireData.totalPages, p + 1))}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded font-semibold disabled:opacity-40 hover:text-[#00652E]"
                >
                  Next <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="relative">
              <input
                type="search"
                value={storyQuery}
                onChange={(e) => {
                  setStoryQuery(e.target.value);
                  setPage(1);
                }}
                placeholder={isHi ? 'खोजें...' : 'Filter stories...'}
                className="w-36 sm:w-44 pl-7 pr-2 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs"
              />
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2 top-1/2 -translate-y-1/2" />
            </div>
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
              onClick={() => window.print()}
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
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 font-semibold"
            >
              {fullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          </div>

          {optionsOpen && (
            <div className="w-full pt-2 mt-1 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-3">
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

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={refreshing || loading}
                  onClick={() => void loadWire(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 font-semibold disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${refreshing ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 font-semibold"
                >
                  <Printer className="w-3 h-3" /> Print
                </button>
              </div>
            </div>
          )}
        </div>

        {error && (
          <div className="p-4 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-[#DF2525]">
            {error}
          </div>
        )}

        {/* Broadsheet Canvas */}
        {loading && !wireData ? (
          <div className="p-10 border border-neutral-200 dark:border-neutral-800 rounded-lg text-sm text-neutral-500">
            {isHi ? `${scopeSlug} का ई-पेपर लोड हो रहा है...` : `Loading ${scopeSlug} E-Paper edition...`}
          </div>
        ) : !wireData ? (
          <div className="p-10 border border-neutral-200 dark:border-neutral-800 rounded-lg text-sm text-neutral-500">
            Select a location on the left to read its E-Paper edition.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <div
              style={
                viewMode === 'broadsheet'
                  ? { transform: `scale(${zoom / 100})`, transformOrigin: 'top center' }
                  : undefined
              }
              className={`epaper-print-page border rounded-sm p-4 sm:p-7 shadow-sm space-y-5 transition-transform ${sheetClass}`}
            >
              <NewspaperMasthead
                editionDate={wireData.availableDates?.[0]?.date}
                editionLabel={[
                  wireData.scope.label,
                  wireData.scope.stateName && wireData.scope.stateName !== wireData.scope.label
                    ? wireData.scope.stateName
                    : wireData.scope.region && wireData.scope.region !== wireData.scope.label
                      ? wireData.scope.region
                      : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
                subEditionLabel={deskTitle.toUpperCase()}
                activeScopeTag={
                  deskMode === 'worldwire'
                    ? 'international'
                    : deskMode === 'our-pride'
                      ? 'local'
                      : 'national'
                }
                pageNumber={wireData.page}
                totalPages={wireData.totalPages}
                storiesCount={dispatches.length}
                totalStories={wireData.totalAvailable}
                language={language}
                paperTheme={paperTheme}
                weatherText={weather ? `${weather.temperature}°C · ${weather.condition}` : null}
                leadStory={
                  dispatches[0]
                    ? {
                        title: dispatches[0].title,
                        category:
                          deskMode === 'worldwire'
                            ? isHi
                              ? 'अंतर्राष्ट्रीय'
                              : 'INTERNATIONAL'
                            : deskMode === 'our-pride'
                              ? isHi
                                ? 'स्थानीय'
                                : 'LOCAL'
                              : isHi
                                ? 'राष्ट्रीय'
                                : 'NATIONAL',
                        imageUrl: dispatches[0].image_url,
                        sourceName: dispatches[0].source_name,
                        imageRights: dispatches[0].image_rights,
                        onClick: () => void openDetailedReport(dispatches[0]),
                      }
                    : undefined
                }
                onSelectDesk={onSelectDesk}
              />

              {broadsheetAd && (
                <div className="border border-[#00652E]/35 rounded p-3 text-xs flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <strong>Advertisement</strong>
                    {broadsheetAd.advertiser ? ` · ${broadsheetAd.advertiser}` : ''}: {broadsheetAd.title}
                  </span>
                  {broadsheetAd.target_url && (
                    <a
                      href={broadsheetAd.target_url}
                      target="_blank"
                      rel="noopener noreferrer sponsored"
                      className="font-semibold text-[#00652E] dark:text-[#4ade80] hover:underline"
                    >
                      {broadsheetAd.cta_text || 'Learn More'} →
                    </a>
                  )}
                </div>
              )}

              {/* Classic Newspaper Dispatches Grid */}
              {dispatches.length === 0 ? (
                <div className="p-6 rounded border border-current/15 text-sm">
                  No stories matched your filter.
                </div>
              ) : (
                <div
                  className={
                    viewMode === 'article'
                      ? 'max-w-2xl mx-auto space-y-6'
                      : 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 print:grid-cols-3 gap-x-6 gap-y-5'
                  }
                >
                  {dispatches.map((art, idx) => {
                    const isLead = viewMode === 'broadsheet' && idx === 0;
                    const timeLabel = formatIndiaDateTime(art.published_at);
                    const paras = (art.detailed_body || art.summary || art.title)
                      .split(/\n+/)
                      .map((p) => p.trim())
                      .filter(Boolean)
                      .slice(0, isLead ? 4 : 2);
                    const datelinePrefix = (art.scope_label || wireData.scope.label || deskTitle).toUpperCase();

                    return (
                      <article
                        key={art.id}
                        className={`newspaper-story pb-4 border-b border-current/20 ${
                          isLead
                            ? 'md:col-span-2 xl:col-span-3 print:col-span-3 border-b-2 border-[#00652E]/60 pb-5'
                            : viewMode === 'broadsheet'
                              ? 'xl:border-r xl:border-current/15 xl:pr-5 xl:[&:nth-child(3n+1)]:border-r-0 xl:[&:nth-child(3n+1)]:pr-0 print:border-r print:border-neutral-300 print:pr-4'
                              : ''
                        }`}
                      >
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#DF2525] mb-1 truncate">
                          {art.scope_label || wireData.scope.label} · {art.source_name}
                        </div>

                        <div
                          className={
                            isLead && art.image_url
                              ? 'grid grid-cols-1 md:grid-cols-12 gap-5 items-start'
                              : 'space-y-2'
                          }
                        >
                          {isLead && art.image_url && (
                            <div className="md:col-span-5 aspect-[4/3] overflow-hidden bg-neutral-100 border border-current/15">
                              <ArticleImage
                                src={art.image_url}
                                alt={art.title}
                                category={art.scope_label}
                                sourceName={art.source_name}
                                imageRights={art.image_rights}
                                showAuthenticBadge={false}
                              />
                            </div>
                          )}

                          <div className={isLead && art.image_url ? 'md:col-span-7 space-y-2' : 'space-y-2'}>
                            <button
                              type="button"
                              onClick={() => void openDetailedReport(art)}
                              className={`text-left font-editorial font-bold hover:text-[#00652E] block leading-tight ${
                                isLead ? 'text-2xl sm:text-3xl' : 'text-[17px] sm:text-lg'
                              }`}
                            >
                              {art.title}
                            </button>

                            <div className="text-[10px] opacity-70 font-mono-tabular">
                              By {art.author || art.source_name}
                              {timeLabel ? ` · ${timeLabel}` : ''}
                            </div>

                            {!isLead && idx <= 3 && art.image_url && (
                              <div className="aspect-[16/9] overflow-hidden bg-neutral-100 border border-current/15 my-1.5">
                                <ArticleImage
                                  src={art.image_url}
                                  alt={art.title}
                                  category={art.scope_label}
                                  sourceName={art.source_name}
                                  imageRights={art.image_rights}
                                  showAuthenticBadge={false}
                                />
                              </div>
                            )}

                            <div className={`space-y-2 opacity-90 text-justify ${bodyScaleClass}`}>
                              {paras.map((para, pIdx) => (
                                <p
                                  key={pIdx}
                                  className={
                                    isLead && pIdx === 0
                                      ? 'first-letter:float-left first-letter:font-editorial first-letter:text-4xl first-letter:font-bold first-letter:mr-2 first-letter:leading-none first-letter:text-[#00652E]'
                                      : ''
                                  }
                                >
                                  {pIdx === 0 ? (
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

                            <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-xs no-print">
                              <div className="flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => toggleStorySpeech(art.id, art.title, art.summary)}
                                  className="inline-flex items-center gap-1 font-semibold text-[#00652E] dark:text-[#4ade80]"
                                >
                                  {speakingTarget === art.id ? <Square className="w-3 h-3" /> : <Volume2 className="w-3.5 h-3.5" />}
                                  {speakingTarget === art.id ? 'Stop' : 'Listen'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void copyStoryClip(art.id, art)}
                                  className="inline-flex items-center gap-1 font-semibold opacity-75 hover:opacity-100"
                                >
                                  {copiedKey === art.id ? <Check className="w-3.5 h-3.5 text-[#00652E]" /> : <Copy className="w-3.5 h-3.5" />}
                                  {copiedKey === art.id ? 'Copied' : 'Copy'}
                                </button>
                              </div>

                              <div className="flex items-center gap-3">
                                {art.is_curated && art.slug && (
                                  <Link
                                    to={`/news/${art.slug}`}
                                    className="font-semibold opacity-80 hover:opacity-100 hover:underline"
                                  >
                                    Article Page →
                                  </Link>
                                )}
                                <button
                                  type="button"
                                  onClick={() => void openDetailedReport(art)}
                                  className="font-semibold text-[#00652E] dark:text-[#4ade80] hover:underline"
                                >
                                  Read Report →
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Simple Bottom Page Navigation */}
        {wireData && (
          <div className="flex items-center justify-between pt-2 no-print">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => {
                setPage((p) => Math.max(1, p - 1));
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-neutral-300 dark:border-neutral-700 text-xs font-semibold disabled:opacity-40 hover:border-[#00652E]"
            >
              <ChevronLeft className="w-4 h-4" /> Previous Page
            </button>
            <span className="text-xs font-mono-tabular text-neutral-500">
              Page {wireData.page} of {wireData.totalPages}
            </span>
            <button
              type="button"
              disabled={page >= wireData.totalPages}
              onClick={() => {
                setPage((p) => Math.min(wireData.totalPages, p + 1));
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#00652E] hover:bg-[#00451F] text-white text-xs font-semibold disabled:opacity-40"
            >
              Next Page <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Detailed Report Modal */}
      {modalDetail &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4 no-print"
            role="dialog"
            aria-modal="true"
            onClick={(e) => {
              if (e.target === e.currentTarget) setModalDetail(null);
            }}
          >
            <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 shadow-2xl">
              <div className="sticky top-0 z-10 px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 bg-[#FBF9F5] dark:bg-neutral-900 flex items-center justify-between gap-3">
                <div className="text-xs font-bold uppercase tracking-wider text-[#00652E] dark:text-[#4ade80] truncate">
                  {modalDetail.scopeLabel} · {modalDetail.sourceName}
                </div>
                <button
                  type="button"
                  onClick={() => setModalDetail(null)}
                  aria-label="Close report"
                  className="p-1.5 rounded-md text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-6 space-y-4">
                <h3 className="font-editorial text-2xl sm:text-3xl font-bold leading-tight text-neutral-950 dark:text-white">
                  {modalDetail.title}
                </h3>

                <div className="text-xs text-neutral-500 dark:text-neutral-400 font-mono-tabular flex flex-wrap items-center gap-3">
                  <span>By {modalDetail.author || modalDetail.sourceName}</span>
                  {modalDetail.publishedAt && <span>{formatIndiaDateTime(modalDetail.publishedAt)}</span>}
                  <VerifiedAuthenticBadge
                    sourceName={modalDetail.sourceName}
                    imageRights={modalDetail.imageRights}
                    category={modalDetail.scopeLabel}
                    variant="inline"
                  />
                </div>

                {modalDetail.imageUrl && (
                  <div className="aspect-[16/9] rounded-lg overflow-hidden bg-neutral-100 dark:bg-neutral-900">
                    <ArticleImage
                      src={modalDetail.imageUrl}
                      alt={modalDetail.title}
                      category={modalDetail.scopeLabel}
                      sourceName={modalDetail.sourceName}
                      imageRights={modalDetail.imageRights}
                    />
                  </div>
                )}

                {loadingDetail && (
                  <p className="text-xs text-[#00652E] dark:text-[#4ade80] font-medium">
                    Loading full report...
                  </p>
                )}

                <div className="space-y-3 text-sm sm:text-base leading-relaxed text-neutral-800 dark:text-neutral-200">
                  {modalDetail.paragraphs.map((p, idx) => (
                    <p key={idx}>{p}</p>
                  ))}
                </div>

                <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3">
                  {modalDetail.sourceUrl && (
                    <a
                      href={modalDetail.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#00652E] hover:bg-[#00451F] text-white text-xs font-semibold"
                    >
                      Original Source <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setModalDetail(null)}
                    className="px-4 py-2 rounded-md border border-neutral-300 dark:border-neutral-700 text-xs font-semibold ml-auto"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
