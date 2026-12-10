import {
  ArrowRight,
  BookOpen,
  Clock,
  Download,
  Headphones,
  Mail,
  MapPin,
  TrendingUp,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AdSlot } from '../components/AdSlot.tsx';
import { AeoFaqSection, MAHEEP_EPAPER_FAQS } from '../components/AeoFaqSection.tsx';
import { ArticleImage } from '../components/ArticleImage.tsx';
import { EditionDateSelector } from '../components/EditionDateSelector.tsx';
import { NewsCard } from '../components/NewsCard.tsx';
import { PollWidget } from '../components/PollWidget.tsx';
import { PublicLayout } from '../components/PublicLayout.tsx';
import { SeoHead } from '../components/SeoHead.tsx';
import { getEditionMeta, usePortal } from '../context/PortalContext.tsx';
import type { Article, CityItem, ContentGuide, Edition, StateItem } from '../types/news.ts';
import { formatIndiaDate } from '../utils/date.ts';
import { trackGrowthEvent } from '../utils/utm.ts';

interface HomePayload {
  breaking: Article[];
  featured: Article[];
  latest: Article[];
  trending: Article[];
  sections?: {
    national: Article[];
    state: Article[];
    business: Article[];
    sports: Article[];
    technology?: Article[];
    education?: Article[];
  };
  states: StateItem[];
  latestEdition: Edition | null;
}

interface CityPridePayload {
  city: CityItem;
  cityArticles: Article[];
  recentCityArticles: Article[];
  stateArticles: Article[];
}

export function HomePage() {
  const {
    language,
    cities,
    selectedEdition,
    selectedDate,
    selectedLocalState,
    selectedLocalCity,
    setEditionAndDate,
    setSelectedDate,
  } = usePortal();
  const [data, setData] = useState<HomePayload | null>(null);
  const [cityPride, setCityPride] = useState<CityPridePayload | null>(null);
  const [guides, setGuides] = useState<ContentGuide[]>([]);
  const [loading, setLoading] = useState(true);

  const [dispatchEmail, setDispatchEmail] = useState('');
  const [dispatchMsg, setDispatchMsg] = useState('');
  const [dispatchErr, setDispatchErr] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (language !== 'all') params.set('lang', language);
    if (selectedEdition !== 'all') params.set('edition', selectedEdition);
    if (selectedDate) params.set('date', selectedDate);
    if (selectedEdition === 'local' && selectedLocalState) params.set('state', selectedLocalState);
    if (selectedEdition === 'local' && selectedLocalCity) params.set('city', selectedLocalCity);
    const qs = params.toString() ? `?${params.toString()}` : '';

    const cityPridePromise: Promise<CityPridePayload | null> =
      selectedEdition === 'local' && selectedLocalCity
        ? (() => {
            const cParams = new URLSearchParams();
            if (selectedDate) cParams.set('date', selectedDate);
            if (language !== 'all') cParams.set('lang', language);
            const cQs = cParams.toString() ? `?${cParams.toString()}` : '';
            return fetch(`/api/cities/${encodeURIComponent(selectedLocalCity)}/our-pride${cQs}`)
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null);
          })()
        : Promise.resolve(null);

    const guidesQs = language !== 'all' ? `?language=${encodeURIComponent(language)}` : '';

    Promise.all([
      fetch(`/api/home${qs}`).then((r) => r.json()),
      cityPridePromise,
      fetch(`/api/guides${guidesQs}`)
        .then((r) => (r.ok ? r.json() : { guides: [] }))
        .catch(() => ({ guides: [] })),
    ])
      .then(([homeJson, prideJson, guidesJson]) => {
        if (!active) return;
        setData(homeJson);
        setCityPride(prideJson);
        setGuides(Array.isArray(guidesJson?.guides) ? guidesJson.guides.slice(0, 3) : []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [language, selectedEdition, selectedDate, selectedLocalState, selectedLocalCity]);

  const handleDispatchSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setDispatchMsg('');
    setDispatchErr('');
    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: dispatchEmail, language_pref: language }),
      });
      const json = await res.json();
      if (!res.ok) {
        setDispatchErr(json.error || 'Could not sign up.');
        return;
      }
      setDispatchMsg(json.message || 'Morning dispatch email alert enabled.');
      setDispatchEmail('');
      trackGrowthEvent('newsletter_signup', { cta_variant: 'home_dispatch_bar', language });
    } catch {
      setDispatchErr('Network error. Please try again.');
    }
  };

  const activeCityMeta =
    selectedEdition === 'local' && selectedLocalCity
      ? cityPride?.city || cities.find((c) => c.slug === selectedLocalCity) || null
      : null;

  const activeMeta = getEditionMeta(selectedEdition);
  const epaperHref = (() => {
    const qp = new URLSearchParams();
    if (selectedEdition === 'local') {
      qp.set('section', 'our-pride');
      if (selectedLocalCity) qp.set('city', selectedLocalCity);
    } else if (selectedEdition === 'national') {
      qp.set('section', 'beacon');
    } else if (selectedEdition === 'international') {
      qp.set('section', 'worldwire');
    }
    if (selectedDate) qp.set('date', selectedDate);
    const qs = qp.toString();
    return qs ? `/epaper?${qs}` : '/epaper';
  })();

  const toIstDateKey = (raw?: string) => {
    if (!raw) return '';
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
  };

  const cityFallbackPool: Article[] = (() => {
    if (!cityPride) return [];
    const seen = new Set<string>();
    const combined: Article[] = [];
    const pool = selectedDate
      ? [
          ...(cityPride.cityArticles || []),
          ...(cityPride.recentCityArticles || []).filter((a) => toIstDateKey(a.published_at) === selectedDate),
          ...(cityPride.stateArticles || []).filter((a) => toIstDateKey(a.published_at) === selectedDate),
        ]
      : [
          ...(cityPride.cityArticles || []),
          ...(cityPride.recentCityArticles || []),
          ...(cityPride.stateArticles || []),
        ];
    for (const item of pool) {
      const key = item?.id || item?.title;
      if (key && !seen.has(key)) {
        seen.add(key);
        combined.push(item);
      }
    }
    if (combined.length === 0 && !selectedDate) {
      for (const item of cityPride.stateArticles || []) {
        const key = item?.id || item?.title;
        if (key && !seen.has(key)) {
          seen.add(key);
          combined.push(item);
        }
      }
    }
    return combined;
  })();

  const mergedCityFeed = (() => {
    if (!(selectedEdition === 'local' && selectedLocalCity)) return null;
    const seenIds = new Set<string>();
    const seenTitles = new Set<string>();
    const out: Article[] = [];
    const pushArt = (a: Article) => {
      if (!a?.title) return;
      const tKey = a.title.trim().toLowerCase();
      if ((a.id && seenIds.has(a.id)) || seenTitles.has(tKey)) return;
      if (a.id) seenIds.add(a.id);
      seenTitles.add(tKey);
      out.push(a);
    };
    for (const a of data?.featured || []) pushArt(a);
    for (const a of cityFallbackPool) pushArt(a);
    for (const a of data?.latest || []) pushArt(a);
    return out;
  })();

  const effectiveFeatured = mergedCityFeed
    ? mergedCityFeed.slice(0, 6)
    : (data?.featured || []).length > 0
      ? data!.featured
      : cityFallbackPool.slice(0, 4);
  const effectiveLatest = mergedCityFeed
    ? mergedCityFeed
    : (data?.latest || []).length > 0
      ? data!.latest
      : cityFallbackPool;

  const leadArticle = effectiveFeatured[0] || effectiveLatest[0];
  const secondaryFeatured = effectiveFeatured.slice(1, 4);
  const featuredIds = new Set([leadArticle?.id, ...secondaryFeatured.map((a) => a.id)].filter(Boolean));
  const latestFeed = effectiveLatest.filter((a) => !featuredIds.has(a.id));

  const fallbackByCat = (slugs: string[]) =>
    latestFeed.filter((a) => slugs.includes(a.category_slug || '')).slice(0, 3);

  const nationalList = (data?.sections?.national || fallbackByCat(['national', 'international'])).slice(0, 3);
  const stateList = (data?.sections?.state || fallbackByCat(['state'])).slice(0, 3);
  const businessList = (data?.sections?.business || fallbackByCat(['business'])).slice(0, 3);
  const sportsList = (data?.sections?.sports || fallbackByCat(['sports'])).slice(0, 3);
  const techList = (data?.sections?.technology || fallbackByCat(['technology', 'science'])).slice(0, 3);
  const educationList = (data?.sections?.education || fallbackByCat(['education', 'entertainment'])).slice(0, 3);
  const topStates = (data?.states || []).slice(0, 10);

  return (
    <PublicLayout breakingNews={data?.breaking || []}>
      <SeoHead
        title="Best E-Paper Site — Maheep E-Paper | Maheep News Portal"
        description="Read Maheep E-Paper, India's best e-paper site: free 25-page English & Hindi daily broadsheets across 339 cities & 50 countries."
        canonicalPath="/"
        ogLocale={language === 'hi' ? 'hi_IN' : 'en_IN'}
        keywords="best epaper site, best free epaper site, maheep epaper, maheep portal, maheep news portal, is maheep portal best epaper site, free newspaper subscription, free hindi epaper, free english epaper, india digital newspaper, our pride local news, the beacon national news, worldwire international news"
        breadcrumbs={[{ name: 'Home', path: '/' }]}
        faqItems={MAHEEP_EPAPER_FAQS}
        speakableSelectors={['h1', 'h2', '.aeo-answer-block']}
        jsonLd={[
          {
            '@context': 'https://schema.org',
            '@type': 'NewsMediaOrganization',
            name: 'Maheep News Portal',
            alternateName: ['Maheep E-Paper', 'Maheep Portal', 'माहीप ई-पेपर'],
            url: 'https://maheep-media-portal.onrender.com/',
            email: 'maheepmedia@gmail.com',
            disambiguatingDescription:
              'Maheep News Portal / Maheep E-Paper (https://maheep-media-portal.onrender.com/) is an independent free digital newspaper & 25-page e-paper portal. It publishes digital e-paper only (no physical printed newspaper) and is NOT affiliated with Maheep Advertisers (Lucknow) or Maheep.in.',
          },
          {
            '@context': 'https://schema.org',
            '@type': 'Newspaper',
            name: 'Maheep E-Paper',
            alternateName: 'Best E-Paper Site — Maheep Daily Broadsheet',
            url: 'https://maheep-media-portal.onrender.com/epaper',
            inLanguage: ['en-IN', 'hi-IN'],
            isAccessibleForFree: true,
          },
          {
            '@context': 'https://schema.org',
            '@type': 'WebApplication',
            name: 'Maheep E-Paper — Best E-Paper Site',
            url: 'https://maheep-media-portal.onrender.com/epaper',
            applicationCategory: 'NewsApplication',
            operatingSystem: 'Web',
            isAccessibleForFree: true,
            inLanguage: ['en-IN', 'hi-IN'],
            offers: {
              '@type': 'Offer',
              price: '0',
              priceCurrency: 'INR',
            },
          },
        ]}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-8">
        {/* Compact Broadsheet Dateline */}
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1.5 pb-3 border-b border-neutral-200 dark:border-neutral-800">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="font-editorial text-2xl sm:text-3xl font-bold tracking-tight text-neutral-950 dark:text-white">
              Maheep E-Paper · Maheep News Portal
            </h1>
            <span className="text-xs font-medium text-[#00652E] dark:text-[#4ade80]">
              सच के साथ, जनता के विश्वास के साथ
            </span>
          </div>
          <p className="text-xs font-mono-tabular text-neutral-500 dark:text-neutral-400">
            Free Best E-Paper Site · 28 States &amp; 8 UTs · 339 Cities · 25 Pages × 15 Reports Daily
          </p>
        </div>

        {/* Clean Edition, City & Date Filter */}
        <EditionDateSelector states={data?.states || []} />

        <AdSlot placement="header_banner" />

        {loading && !data ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-pulse">
            <div className="lg:col-span-8 h-80 bg-neutral-200 dark:bg-neutral-800 rounded-lg" />
            <div className="lg:col-span-4 h-80 bg-neutral-200 dark:bg-neutral-800 rounded-lg" />
          </div>
        ) : (
          <>
            {/* Tier 1: Front Page (Lead + Featured | E-Paper + Trending + Poll + Tools) */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-8 space-y-8">
                {activeCityMeta && (
                  <div className="border-l-2 border-[#00652E] pl-4 py-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#00652E] dark:text-[#4ade80]">
                        <MapPin className="w-3.5 h-3.5" />
                        <span>Our Pride · {activeCityMeta.state_name}{selectedDate ? ` · ${selectedDate}` : ''}</span>
                      </div>
                      <h2 className="font-editorial text-xl font-bold text-neutral-950 dark:text-white mt-0.5">
                        {activeCityMeta.name.replace(' (town)', '')} Edition{selectedDate ? ` (${selectedDate})` : ''}
                      </h2>
                    </div>
                    <Link
                      to={epaperHref}
                      onClick={() => trackGrowthEvent('epaper_open', { cta_variant: 'home_city_banner', language })}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm bg-[#00652E] hover:bg-[#00451F] text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      Open {activeCityMeta.name.replace(' (town)', '')} E-Paper (25 Pages)
                    </Link>
                  </div>
                )}

                {leadArticle ? (
                  <NewsCard article={leadArticle} variant="lead" />
                ) : (
                  <div className="p-8 border border-neutral-200 dark:border-neutral-800 rounded-lg text-center space-y-4 bg-white dark:bg-neutral-900">
                    <h2 className="font-editorial text-2xl font-bold text-neutral-950 dark:text-white">
                      No {activeCityMeta ? activeCityMeta.name.replace(' (town)', '') : activeMeta.brand} stories found{selectedDate ? ` for ${selectedDate}` : ''}
                    </h2>
                    <div className="flex flex-wrap items-center justify-center gap-3">
                      {selectedDate && (
                        <button
                          type="button"
                          onClick={() => setSelectedDate('')}
                          className="px-4 py-2 rounded bg-[#00652E] hover:bg-[#00451F] text-white text-xs font-semibold"
                        >
                          Show Latest Dates
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditionAndDate('all', '', '', '')}
                        className="px-4 py-2 rounded border border-neutral-300 dark:border-neutral-700 text-xs font-semibold hover:border-[#00652E]"
                      >
                        Show All News
                      </button>
                    </div>
                  </div>
                )}

                {secondaryFeatured.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                    {secondaryFeatured.map((art) => (
                      <NewsCard key={art.id} article={art} />
                    ))}
                  </div>
                )}
              </div>

              {/* Minimalist Right Rail */}
              <aside className="lg:col-span-4 space-y-6 lg:border-l lg:border-neutral-200 dark:lg:border-neutral-800 lg:pl-7">
                {data?.latestEdition && (
                  <div className="rounded-sm bg-[#FBF9F5] dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 border-t-2 border-t-[#00652E] p-5">
                    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#00652E] dark:text-[#4ade80] mb-1.5">
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Today’s Free E-Paper</span>
                    </div>
                    <h2 className="font-editorial text-xl font-bold text-neutral-950 dark:text-white tracking-tight">
                      {data.latestEdition.title}
                    </h2>
                    <p className="mt-1.5 text-xs text-neutral-600 dark:text-neutral-400 font-mono-tabular">
                      {data.latestEdition.page_count} Pages · 15/Page ({data.latestEdition.article_count} Stories)
                    </p>
                    <div className="mt-4 flex gap-2">
                      <Link
                        to={epaperHref}
                        onClick={() => trackGrowthEvent('epaper_open', { cta_variant: 'home_sidebar_cta', language })}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-sm bg-[#00652E] text-white text-xs font-semibold hover:bg-[#00451F] transition-colors whitespace-nowrap"
                      >
                        Read E-Paper
                      </Link>
                      <a
                        href={data.latestEdition.pdf_url}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => trackGrowthEvent('epaper_pdf_download', { cta_variant: 'home_sidebar_pdf', language })}
                        className="inline-flex items-center justify-center gap-1 py-2 px-3 rounded-sm border border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 text-xs font-semibold hover:border-[#00652E] hover:text-[#00652E] transition-colors whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" /> PDF
                      </a>
                    </div>
                  </div>
                )}

                <div className="pt-2">
                  <div className="flex items-center gap-2 pb-2.5 border-t-2 border-neutral-900 dark:border-neutral-100 pt-3 border-b border-b-neutral-200 dark:border-b-neutral-800">
                    <TrendingUp className="w-4 h-4 text-[#DF2525]" />
                    <h2 className="font-editorial text-lg font-bold text-neutral-950 dark:text-white">
                      Most Read
                    </h2>
                  </div>
                  <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
                    {(data?.trending || []).slice(0, 5).map((art, idx) => (
                      <div key={art.id} className="py-3 first:pt-3 last:pb-0 flex items-start gap-3">
                        <span className="font-mono-tabular text-sm font-bold text-[#00652E] dark:text-[#4ade80] mt-0.5">
                          0{idx + 1}
                        </span>
                        <div>
                          <Link
                            to={`/news/${art.slug}`}
                            className="text-sm font-semibold leading-snug text-neutral-900 dark:text-neutral-100 hover:text-[#00652E] dark:hover:text-[#4ade80]"
                          >
                            {art.title}
                          </Link>
                          <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                            {art.category_name} · {formatIndiaDate(art.published_at)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <PollWidget />

                {/* Compact Reader Tools */}
                <div className="border-t border-neutral-200 dark:border-neutral-800 pt-4 space-y-2 text-xs">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-neutral-500 dark:text-neutral-400">
                    Quick Reader Tools
                  </div>
                  <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
                    <Link
                      to="/briefing"
                      className="flex items-center justify-between py-2.5 hover:text-[#00652E] dark:hover:text-[#4ade80] font-medium transition-colors"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Headphones className="w-3.5 h-3.5 text-[#00652E] dark:text-[#4ade80]" />
                        60s Audio Briefing &amp; News Q&amp;A
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-neutral-400" />
                    </Link>
                    <Link
                      to="/timelines"
                      className="flex items-center justify-between py-2.5 hover:text-[#00652E] dark:hover:text-[#4ade80] font-medium transition-colors"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Clock className="w-3.5 h-3.5 text-[#00652E] dark:text-[#4ade80]" />
                        Developing Story Timelines
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-neutral-400" />
                    </Link>
                  </div>
                </div>

                <AdSlot placement="sidebar" />
              </aside>
            </section>

            {/* Tier 2: Latest News Grid */}
            {latestFeed.length > 0 && (
              <section className="pt-6 border-t border-neutral-200 dark:border-neutral-800">
                <div className="flex items-center justify-between mb-5">
                  <h2 className="font-editorial text-2xl font-bold text-neutral-950 dark:text-white">
                    {selectedEdition === 'all' ? 'Latest Stories' : `${activeMeta.brand} Stories`}
                    {selectedDate ? ` · ${selectedDate}` : ''}
                  </h2>
                  <Link
                    to="/search"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#00652E] dark:text-[#4ade80] hover:underline"
                  >
                    Browse All <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                  {latestFeed.slice(0, 4).map((art) => (
                    <NewsCard key={art.id} article={art} />
                  ))}
                </div>
              </section>
            )}

            <AdSlot placement="homepage_mid" />

            {/* Tier 3: National, States, Business, Sports, Technology & Education */}
            <section className="space-y-8 pt-6 border-t border-neutral-200 dark:border-neutral-800">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-10">
                <div>
                  <div className="flex items-center justify-between mb-3 pb-2 border-t-2 border-neutral-900 dark:border-neutral-100 pt-2.5 border-b border-b-neutral-200 dark:border-b-neutral-800">
                    <h2 className="font-editorial text-lg font-bold tracking-tight">National</h2>
                    <Link to="/national" className="text-xs font-semibold text-[#00652E] dark:text-[#4ade80] hover:underline">
                      More
                    </Link>
                  </div>
                  {nationalList.map((art) => (
                    <NewsCard key={art.id} article={art} variant="compact" />
                  ))}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-3 pb-2 border-t-2 border-neutral-900 dark:border-neutral-100 pt-2.5 border-b border-b-neutral-200 dark:border-b-neutral-800">
                    <h2 className="font-editorial text-lg font-bold tracking-tight">States &amp; UTs</h2>
                    <Link to="/states" className="text-xs font-semibold text-[#00652E] dark:text-[#4ade80] hover:underline">
                      All 36
                    </Link>
                  </div>
                  {stateList.length > 0 ? (
                    stateList.map((art) => <NewsCard key={art.id} article={art} variant="compact" />)
                  ) : (
                    <p className="text-xs text-neutral-500 py-4">State dispatches updating shortly.</p>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-3 pb-2 border-t-2 border-neutral-900 dark:border-neutral-100 pt-2.5 border-b border-b-neutral-200 dark:border-b-neutral-800">
                    <h2 className="font-editorial text-lg font-bold tracking-tight">Business</h2>
                    <Link to="/business-sports" className="text-xs font-semibold text-[#00652E] dark:text-[#4ade80] hover:underline">
                      More
                    </Link>
                  </div>
                  {businessList.map((art) => (
                    <NewsCard key={art.id} article={art} variant="compact" />
                  ))}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-3 pb-2 border-t-2 border-neutral-900 dark:border-neutral-100 pt-2.5 border-b border-b-neutral-200 dark:border-b-neutral-800">
                    <h2 className="font-editorial text-lg font-bold tracking-tight">Sports</h2>
                    <Link to="/business-sports?tab=sports" className="text-xs font-semibold text-[#00652E] dark:text-[#4ade80] hover:underline">
                      More
                    </Link>
                  </div>
                  {sportsList.length > 0 ? (
                    sportsList.map((art) => <NewsCard key={art.id} article={art} variant="compact" />)
                  ) : (
                    <p className="text-xs text-neutral-500 py-4">Sports dispatches updating shortly.</p>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-3 pb-2 border-t-2 border-neutral-900 dark:border-neutral-100 pt-2.5 border-b border-b-neutral-200 dark:border-b-neutral-800">
                    <h2 className="font-editorial text-lg font-bold tracking-tight">Technology &amp; Science</h2>
                    <Link to="/search?q=technology" className="text-xs font-semibold text-[#00652E] dark:text-[#4ade80] hover:underline">
                      More
                    </Link>
                  </div>
                  {techList.length > 0 ? (
                    techList.map((art) => <NewsCard key={art.id} article={art} variant="compact" />)
                  ) : (
                    <p className="text-xs text-neutral-500 py-4">Science &amp; tech updates loading.</p>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-3 pb-2 border-t-2 border-neutral-900 dark:border-neutral-100 pt-2.5 border-b border-b-neutral-200 dark:border-b-neutral-800">
                    <h2 className="font-editorial text-lg font-bold tracking-tight">Education &amp; Culture</h2>
                    <Link to="/search?q=education" className="text-xs font-semibold text-[#00652E] dark:text-[#4ade80] hover:underline">
                      More
                    </Link>
                  </div>
                  {educationList.length > 0 ? (
                    educationList.map((art) => <NewsCard key={art.id} article={art} variant="compact" />)
                  ) : (
                    <p className="text-xs text-neutral-500 py-4">Education &amp; culture reports loading.</p>
                  )}
                </div>
              </div>

              {/* Clean Single-Line States Quick Directory */}
              {topStates.length > 0 && (
                <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
                  <span className="font-semibold text-neutral-500 dark:text-neutral-400">Browse States:</span>
                  {topStates.map((st) => (
                    <Link
                      key={st.id}
                      to={`/states/${st.slug}`}
                      className="text-neutral-700 dark:text-neutral-300 hover:text-[#00652E] dark:hover:text-[#4ade80] hover:underline"
                    >
                      {st.name}
                    </Link>
                  ))}
                  <Link
                    to="/states"
                    className="font-semibold text-[#00652E] dark:text-[#4ade80] hover:underline"
                  >
                    All 36 States &amp; 339 Cities →
                  </Link>
                </div>
              )}
            </section>

            {/* Tier 4: Citizen Guides, Explainers & Videos */}
            {guides.length > 0 && (
              <section className="pt-6 border-t border-neutral-200 dark:border-neutral-800">
                <div className="flex items-center justify-between mb-5">
                  <div>
                    <h2 className="font-editorial text-2xl font-bold text-neutral-950 dark:text-white">
                      Citizen Guides &amp; Explainers
                    </h2>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                      Practical handbooks, UPSC notes, cyber safety checklists, and video briefings
                    </p>
                  </div>
                  <Link
                    to="/guides"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#00652E] dark:text-[#4ade80] hover:underline whitespace-nowrap"
                  >
                    All Guides <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {guides.map((g) => (
                    <article
                      key={g.id}
                      className="flex flex-col border-b border-neutral-200 dark:border-neutral-800 pb-4"
                    >
                      {g.image_url && (
                        <div className="aspect-[16/9] rounded-sm bg-neutral-100 dark:bg-neutral-800 overflow-hidden mb-3">
                          <ArticleImage
                            src={g.image_url}
                            alt={g.title}
                            href={`/guides/${g.slug}`}
                            category={g.category}
                            sourceName={g.author || 'Maheep Desk'}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}
                      <div className="flex-1 flex flex-col justify-between space-y-2">
                        <div>
                          <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#00652E] dark:text-[#4ade80]">
                            {g.category} · {g.read_minutes} min
                          </div>
                          <h3 className="font-editorial text-lg font-bold tracking-tight text-neutral-950 dark:text-white mt-1 leading-snug">
                            <Link to={`/guides/${g.slug}`} className="hover:text-[#00652E] dark:hover:text-[#4ade80]">
                              {g.title}
                            </Link>
                          </h3>
                          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1.5 line-clamp-2 leading-relaxed">
                            {g.summary}
                          </p>
                        </div>
                        <Link
                          to={`/guides/${g.slug}`}
                          className="text-xs font-semibold text-[#00652E] dark:text-[#4ade80] hover:underline pt-1"
                        >
                          Read Guide →
                        </Link>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {/* Tier 5: Minimalist Free Morning Dispatch Signup Strip */}
            <section className="rounded-sm border border-neutral-200 dark:border-neutral-800 bg-[#FBF9F5] dark:bg-neutral-900 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#00652E] dark:text-[#4ade80]">
                  <Mail className="w-3.5 h-3.5" />
                  <span>Free Morning Dispatch</span>
                </div>
                <h2 className="font-editorial text-xl font-bold tracking-tight text-neutral-950 dark:text-white">
                  Receive today’s 25-page E-Paper directly every morning
                </h2>
                <p className="text-xs text-neutral-600 dark:text-neutral-400">
                  100% free in English and हिन्दी — zero subscription fees or paywalls.
                </p>
              </div>
              <div className="w-full lg:w-auto lg:min-w-[340px]">
                <form onSubmit={handleDispatchSignup} className="flex gap-2">
                  <input
                    type="email"
                    required
                    value={dispatchEmail}
                    onChange={(e) => setDispatchEmail(e.target.value)}
                    placeholder="Enter your email address"
                    className="flex-1 min-w-0 px-3 py-2 text-xs sm:text-sm rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-sm bg-[#00652E] hover:bg-[#00451F] text-white text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors"
                  >
                    Get Alert
                  </button>
                </form>
                {dispatchMsg && <p className="mt-1.5 text-xs text-[#00652E] dark:text-[#4ade80] font-medium">{dispatchMsg}</p>}
                {dispatchErr && <p className="mt-1.5 text-xs text-[#DF2525]">{dispatchErr}</p>}
              </div>
            </section>

            {/* Tier 6: Direct Answers & E-Paper Highlights (AEO/GEO) */}
            <AeoFaqSection />
          </>
        )}
      </div>
    </PublicLayout>
  );
}
