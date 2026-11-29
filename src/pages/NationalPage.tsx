import { useEffect, useState } from 'react';
import { AdSlot } from '../components/AdSlot.tsx';
import { NewsCard } from '../components/NewsCard.tsx';
import { PublicLayout } from '../components/PublicLayout.tsx';
import { SeoHead } from '../components/SeoHead.tsx';
import { usePortal } from '../context/PortalContext.tsx';
import type { Article } from '../types/news.ts';

const NATIONAL_TOPICS = [
  'All',
  'Parliament & Policy',
  'Defence',
  'Courts & Legal',
  'Infrastructure',
  'Economy',
];

export function NationalPage() {
  const { language } = usePortal();
  const [topic, setTopic] = useState('All');
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({ category: 'national', limit: '30' });
    if (language !== 'all') params.set('language', language);
    if (topic !== 'All') params.set('subtopic', topic.split(' ')[0]);

    fetch(`/api/articles?${params.toString()}`)
      .then((r) => r.json())
      .then((json) => setArticles(json.articles || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [language, topic]);

  return (
    <PublicLayout>
      <SeoHead
        title="National News — Maheep News Portal | Parliament & Policy"
        description="Coverage of Indian Parliament, public policy, governance, defence, infrastructure, and Supreme Court legal developments in English and Hindi."
        canonicalPath="/national"
        ogLocale={language === 'hi' ? 'hi_IN' : 'en_IN'}
        keywords="india national news, parliament news india, defence policy india, supreme court news, maheep news portal"
        breadcrumbs={[
          { name: 'Home', path: '/' },
          { name: 'National', path: '/national' },
        ]}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <div className="border-b border-neutral-200 dark:border-neutral-800">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#00652E] dark:text-[#4ade80]">
            राष्ट्रीय समाचार · The Beacon National Desk
          </p>
          <h1 className="font-editorial text-3xl sm:text-4xl font-bold tracking-tight text-neutral-950 dark:text-white mt-1">
            National Affairs, Parliament &amp; Governance
          </h1>
          <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400 max-w-2xl">
            In-depth reporting on central legislation, Cabinet decisions, defence preparedness, national infrastructure corridors, and judicial directives.
          </p>

          <div className="mt-6 flex flex-wrap gap-5">
            {NATIONAL_TOPICS.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setTopic(item)}
                className={`pb-2.5 -mb-px text-xs sm:text-[13px] transition-colors whitespace-nowrap border-b-2 ${
                  topic === item
                    ? 'border-[#00652E] text-[#00652E] dark:border-[#4ade80] dark:text-[#4ade80] font-bold'
                    : 'border-transparent text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 font-medium'
                }`}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6">
          <AdSlot placement="header_banner" />
        </div>

        {loading ? (
          <div className="py-12 text-sm text-neutral-500">Loading national dispatches...</div>
        ) : articles.length === 0 ? (
          <div className="py-12 text-center border border-neutral-200 dark:border-neutral-800 rounded-lg mt-8">
            <p className="text-base font-medium text-neutral-800 dark:text-neutral-200">
              No national stories matched "{topic}".
            </p>
            <button
              type="button"
              onClick={() => setTopic('All')}
              className="mt-3 px-4 py-2 rounded bg-[#00652E] text-white text-xs font-semibold"
            >
              Show All National Stories
            </button>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {articles.map((art) => (
              <NewsCard key={art.id} article={art} />
            ))}
          </div>
        )}
      </div>
    </PublicLayout>
  );
}
