import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AdSlot } from '../components/AdSlot.tsx';
import { NewsCard } from '../components/NewsCard.tsx';
import { PublicLayout } from '../components/PublicLayout.tsx';
import { SeoHead } from '../components/SeoHead.tsx';
import { usePortal } from '../context/PortalContext.tsx';
import type { Article } from '../types/news.ts';

const BUSINESS_TOPICS = ['All', 'Economy', 'Markets', 'Banking', 'Startups', 'Personal Finance'];
const SPORTS_TOPICS = ['All', 'Cricket', 'Football', 'Hockey', 'Badminton', 'Tennis', 'Athletics'];

export function BusinessSportsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { language } = usePortal();
  const initialTab = searchParams.get('tab') === 'sports' ? 'sports' : 'business';
  const [activeTab, setActiveTab] = useState<'business' | 'sports'>(initialTab);
  const [subtopic, setSubtopic] = useState('All');
  const [businessArticles, setBusinessArticles] = useState<Article[]>([]);
  const [sportsArticles, setSportsArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const tabParam = searchParams.get('tab') === 'sports' ? 'sports' : 'business';
    setActiveTab(tabParam);
  }, [searchParams]);

  useEffect(() => {
    setLoading(true);
    const langParam = language !== 'all' ? `&language=${language}` : '';
    const subParam = subtopic !== 'All' ? `&subtopic=${encodeURIComponent(subtopic)}` : '';

    Promise.all([
      fetch(`/api/articles?category=business&limit=18${langParam}${activeTab === 'business' ? subParam : ''}`).then((r) =>
        r.json(),
      ),
      fetch(`/api/articles?category=sports&limit=18${langParam}${activeTab === 'sports' ? subParam : ''}`).then((r) =>
        r.json(),
      ),
    ])
      .then(([biz, spr]) => {
        setBusinessArticles(biz.articles || []);
        setSportsArticles(spr.articles || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [language, activeTab, subtopic]);

  const switchTab = (tab: 'business' | 'sports') => {
    setActiveTab(tab);
    setSubtopic('All');
    setSearchParams(tab === 'sports' ? { tab: 'sports' } : {});
  };

  const currentList = activeTab === 'business' ? businessArticles : sportsArticles;
  const topics = activeTab === 'business' ? BUSINESS_TOPICS : SPORTS_TOPICS;

  return (
    <PublicLayout>
      <SeoHead
        title="Business & Sports — Maheep News Portal | Economy & Cricket"
        description="Coverage of Indian economy, markets, banking, startups, personal finance, cricket, hockey, football, badminton, and athletics in English and Hindi."
        canonicalPath={activeTab === 'sports' ? '/business-sports?tab=sports' : '/business-sports'}
        ogLocale={language === 'hi' ? 'hi_IN' : 'en_IN'}
        keywords="india business news, sensex nifty economy, rbi banking news, indian cricket sports news, maheep news portal"
        breadcrumbs={[
          { name: 'Home', path: '/' },
          { name: activeTab === 'sports' ? 'Sports' : 'Business', path: activeTab === 'sports' ? '/business-sports?tab=sports' : '/business-sports' },
        ]}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <div className="border-b border-neutral-200 dark:border-neutral-800">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#00652E] dark:text-[#4ade80]">
            व्यापार और खेल · Business &amp; Sports
          </p>
          <h1 className="font-editorial text-3xl sm:text-4xl font-bold tracking-tight text-neutral-950 dark:text-white mt-1">
            Economy, Markets &amp; Indian Sports
          </h1>

          <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
            <div className="flex items-center gap-6" role="tablist" aria-label="Business or Sports desk">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'business'}
                onClick={() => switchTab('business')}
                className={`pb-2.5 -mb-px text-sm transition-colors border-b-2 whitespace-nowrap ${
                  activeTab === 'business'
                    ? 'border-[#00652E] text-[#00652E] dark:border-[#4ade80] dark:text-[#4ade80] font-bold'
                    : 'border-transparent text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 font-medium'
                }`}
              >
                Business &amp; Economy
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'sports'}
                onClick={() => switchTab('sports')}
                className={`pb-2.5 -mb-px text-sm transition-colors border-b-2 whitespace-nowrap ${
                  activeTab === 'sports'
                    ? 'border-[#00652E] text-[#00652E] dark:border-[#4ade80] dark:text-[#4ade80] font-bold'
                    : 'border-transparent text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 font-medium'
                }`}
              >
                Sports &amp; Athletics
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3 pb-2.5">
              {topics.map((t, idx) => (
                <span key={t} className="inline-flex items-center gap-3">
                  {idx > 0 && <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-700 text-xs">·</span>}
                  <button
                    type="button"
                    onClick={() => setSubtopic(t)}
                    className={`text-xs transition-colors whitespace-nowrap ${
                      subtopic === t
                        ? 'text-[#00652E] dark:text-[#4ade80] font-bold underline underline-offset-4'
                        : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
                    }`}
                  >
                    {t}
                  </button>
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-6">
          <AdSlot placement="header_banner" />
        </div>

        {loading ? (
          <div className="py-12 text-sm text-neutral-500">Loading {activeTab} coverage...</div>
        ) : currentList.length === 0 ? (
          <div className="mt-8 p-8 border border-neutral-200 dark:border-neutral-800 rounded-lg text-center">
            <p className="text-base font-medium">No articles found for "{subtopic}".</p>
            <button
              type="button"
              onClick={() => setSubtopic('All')}
              className="mt-3 px-4 py-2 rounded bg-[#00652E] text-white text-xs font-semibold"
            >
              Reset Subtopic Filter
            </button>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {currentList.map((art) => (
              <NewsCard key={art.id} article={art} />
            ))}
          </div>
        )}
      </div>
    </PublicLayout>
  );
}
