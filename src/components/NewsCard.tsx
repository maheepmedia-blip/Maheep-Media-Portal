import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Article } from '../types/news.ts';
import { formatIndiaDate } from '../utils/date.ts';
import { ArticleImage } from './ArticleImage.tsx';

interface NewsCardProps {
  article: Article;
  variant?: 'standard' | 'compact' | 'lead';
}

export function NewsCard({ article, variant = 'standard' }: NewsCardProps) {
  const cleanCity = article.city_name ? article.city_name.replace(' (town)', '') : '';
  const metaItems = [
    article.category_name || 'News',
    cleanCity && cleanCity !== article.state_name ? cleanCity : '',
    article.state_name,
    article.source_name,
    formatIndiaDate(article.published_at),
  ].filter(Boolean);

  if (variant === 'compact') {
    return (
      <article className="group py-3.5 border-b border-neutral-200/80 dark:border-neutral-800 last:border-b-0">
        <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-[11px] uppercase tracking-wider text-[#00652E] dark:text-[#4ade80] font-semibold mb-1">
          {metaItems.slice(0, 3).map((item, idx) => (
            <span key={idx} className="inline-flex items-center gap-2">
              {idx > 0 && <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-700">/</span>}
              <span>{item}</span>
            </span>
          ))}
        </div>
        <Link
          to={`/news/${article.slug}`}
          className="block font-editorial text-[16px] font-bold leading-snug tracking-[-0.01em] text-neutral-950 dark:text-neutral-100 group-hover:text-[#00652E] dark:group-hover:text-[#4ade80] transition-colors"
        >
          {article.title}
        </Link>
        <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400 line-clamp-2 leading-relaxed">
          {article.summary}
        </p>
      </article>
    );
  }

  if (variant === 'lead') {
    return (
      <article className="group grid grid-cols-1 lg:grid-cols-12 gap-7 items-stretch pb-8 border-b border-neutral-200 dark:border-neutral-800">
        <div className="lg:col-span-7 flex flex-col">
          <div className="overflow-hidden rounded-sm bg-neutral-100 dark:bg-neutral-900 aspect-[16/10] lg:flex-1 lg:min-h-[340px]">
            <ArticleImage
              src={article.image_url}
              alt={article.title}
              href={`/news/${article.slug}`}
              category={article.category_name}
              sourceName={article.source_name}
              imageRights={article.image_rights}
              className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.015]"
            />
          </div>
          {article.image_rights && (
            <p className="mt-2 text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
              {article.image_rights}
            </p>
          )}
        </div>
        <div className="lg:col-span-5 flex flex-col justify-between py-0.5">
          <div>
            <div className="flex items-center flex-wrap gap-x-2 gap-y-1 text-[11px] uppercase tracking-wider font-bold text-[#00652E] dark:text-[#4ade80] mb-3">
              {Boolean(article.breaking) && (
                <>
                  <span className="text-[#DF2525]">Live</span>
                  <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-700">/</span>
                </>
              )}
              {metaItems.map((item, idx) => (
                <span key={idx} className="inline-flex items-center gap-2">
                  {idx > 0 && <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-700">·</span>}
                  <span className={idx >= 2 ? 'text-neutral-500 dark:text-neutral-400 font-medium normal-case tracking-normal' : ''}>
                    {item}
                  </span>
                </span>
              ))}
            </div>
            <Link to={`/news/${article.slug}`}>
              <h2 className="font-editorial text-2xl sm:text-[2.1rem] font-bold leading-[1.13] tracking-[-0.02em] text-neutral-950 dark:text-white group-hover:text-[#00652E] dark:group-hover:text-[#4ade80] transition-colors">
                {article.title}
              </h2>
            </Link>
            <p className="mt-4 text-[15px] text-neutral-600 dark:text-neutral-300 leading-relaxed line-clamp-4">
              {article.summary}
            </p>
          </div>
          <div className="mt-6 pt-3.5 border-t border-neutral-200/80 dark:border-neutral-800 flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
            <span className="truncate max-w-[180px]">By {article.author}</span>
            <Link
              to={`/news/${article.slug}`}
              className="inline-flex items-center gap-1.5 font-semibold text-[#00652E] dark:text-[#4ade80] hover:underline whitespace-nowrap"
            >
              Read Full Report <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article className="group flex flex-col pb-5 border-b border-neutral-200/80 dark:border-neutral-800">
      <div className="block aspect-[16/10] overflow-hidden rounded-sm bg-neutral-100 dark:bg-neutral-900">
        <ArticleImage
          src={article.image_url}
          alt={article.title}
          href={`/news/${article.slug}`}
          category={article.category_name}
          sourceName={article.source_name}
          imageRights={article.image_rights}
          className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02]"
        />
      </div>
      <div className="pt-3.5 flex-1 flex flex-col justify-between">
        <div>
          <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-[11px] text-neutral-500 dark:text-neutral-400 mb-1.5">
            <span className="font-bold uppercase tracking-wider text-[#00652E] dark:text-[#4ade80]">
              {article.category_name || 'News'}
            </span>
            {cleanCity && cleanCity !== article.state_name && (
              <>
                <span aria-hidden="true">·</span>
                <span>{cleanCity}</span>
              </>
            )}
            {article.state_name && (
              <>
                <span aria-hidden="true">·</span>
                <span>{article.state_name}</span>
              </>
            )}
          </div>
          <Link to={`/news/${article.slug}`}>
            <h3 className="font-editorial text-[18px] font-bold leading-snug tracking-[-0.012em] text-neutral-950 dark:text-neutral-100 group-hover:text-[#00652E] dark:group-hover:text-[#4ade80] transition-colors line-clamp-3">
              {article.title}
            </h3>
          </Link>
          <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400 line-clamp-2 leading-relaxed">
            {article.summary}
          </p>
        </div>
        <div className="mt-3 flex items-center justify-between text-[11px] text-neutral-500 dark:text-neutral-400">
          <span className="truncate max-w-[175px]">
            {article.source_name} · {formatIndiaDate(article.published_at)}
          </span>
          <Link
            to={`/news/${article.slug}`}
            className="inline-flex items-center gap-1 font-semibold text-[#00652E] dark:text-[#4ade80] hover:underline whitespace-nowrap shrink-0"
          >
            Read <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
      </div>
    </article>
  );
}
