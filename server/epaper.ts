import {
  buildEditionPagesPayload,
  db,
  getSetting,
  localizeEditionPageHeaders,
  setSetting,
} from './db.ts';
import {
  applyCachedTranslationsSync,
  translateNewsItems,
  type TranslatableNewsItem,
} from './translator.ts';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getTodayIndiaDate(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function formatStoryIstTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return (
    new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(d) + ' IST'
  );
}

const TARGET_EDITION_STORIES = 375;

function mapWireBeatToCategory(
  scopeType: string,
  scopeSlug: string,
  beat: string,
): { category_slug: string; category_name: string } {
  if (scopeType === 'city' || scopeType === 'state') {
    return { category_slug: 'state', category_name: 'Our Pride · States & Cities' };
  }
  if (scopeType === 'country' && scopeSlug !== 'india') {
    return { category_slug: 'international', category_name: 'WorldWire · International' };
  }
  if (beat === 'economy') return { category_slug: 'business', category_name: 'Business & Economy' };
  if (beat === 'culture') return { category_slug: 'sports', category_name: 'Sports & Culture' };
  if (beat === 'society') return { category_slug: 'science', category_name: 'Science, Tech & Education' };
  return { category_slug: 'national', category_name: 'National' };
}

export function generateEditionForDate(editionDate: string) {
  const published = db
    .prepare(`
      SELECT a.id, a.title, a.slug, a.summary, a.content, a.image_url, a.image_rights, a.source_name, a.source_url, a.author, a.language, a.subtopic, a.views, a.published_at,
             a.state_id, a.city_id, c.name as category_name, c.slug as category_slug, s.name as state_name, ct.name as city_name, ct.slug as city_slug
      FROM articles a
      LEFT JOIN categories c ON c.id = a.category_id
      LEFT JOIN states s ON s.id = a.state_id
      LEFT JOIN cities ct ON ct.id = a.city_id
      WHERE a.status = 'published'
        AND date(datetime(a.published_at, '+5 hours', '+30 minutes')) = date(?)
      ORDER BY CASE WHEN a.source_url != '' THEN 0 ELSE 1 END, a.published_at DESC, a.featured DESC, a.breaking DESC
      LIMIT 375
    `)
    .all(editionDate) as Array<Record<string, unknown>>;

  const seenIds = new Set<string>(published.map((a) => String(a.id || '')));
  const seenUrls = new Set<string>(
    published.map((a) => String(a.source_url || '').trim()).filter(Boolean),
  );
  const seenTitles = new Set<string>(
    published.map((a) => String(a.title || '').trim().toLowerCase()).filter(Boolean),
  );

  const pushUnique = (row: Record<string, unknown>) => {
    if (published.length >= TARGET_EDITION_STORIES) return false;
    const rid = String(row.id || '');
    const url = String(row.source_url || '').trim();
    const normTitle = String(row.title || '').trim().toLowerCase();
    if (!normTitle || seenIds.has(rid) || seenTitles.has(normTitle)) return false;
    if (url && seenUrls.has(url)) return false;
    seenIds.add(rid);
    seenTitles.add(normTitle);
    if (url) seenUrls.add(url);
    published.push(row);
    return true;
  };

  if (published.length < TARGET_EDITION_STORIES) {
    const olderArticles = db
      .prepare(`
        SELECT a.id, a.title, a.slug, a.summary, a.content, a.image_url, a.image_rights, a.source_name, a.source_url, a.author, a.language, a.subtopic, a.views, a.published_at,
               a.state_id, a.city_id, c.name as category_name, c.slug as category_slug, s.name as state_name, ct.name as city_name, ct.slug as city_slug
        FROM articles a
        LEFT JOIN categories c ON c.id = a.category_id
        LEFT JOIN states s ON s.id = a.state_id
        LEFT JOIN cities ct ON ct.id = a.city_id
        WHERE a.status = 'published'
        ORDER BY CASE WHEN date(datetime(a.published_at, '+5 hours', '+30 minutes')) <= date(?) THEN 0 ELSE 1 END,
                 CASE WHEN a.source_url != '' THEN 0 ELSE 1 END,
                 a.published_at DESC
        LIMIT 600
      `)
      .all(editionDate) as Array<Record<string, unknown>>;

    for (const row of olderArticles) {
      if (published.length >= TARGET_EDITION_STORIES) break;
      pushUnique(row);
    }
  }

  if (published.length < TARGET_EDITION_STORIES) {
    const wireRows = db
      .prepare(`
        SELECT id, scope_type, scope_slug, scope_label, beat, title, summary, detailed_body,
               image_url, image_rights, source_name, source_url, author, language, published_at
        FROM wire_dispatches
        WHERE language = 'en'
        ORDER BY CASE WHEN date(datetime(published_at, '+5 hours', '+30 minutes')) = date(?) THEN 0
                      WHEN date(datetime(published_at, '+5 hours', '+30 minutes')) <= date(?) THEN 1
                      ELSE 2 END,
                 CASE WHEN scope_type IN ('city', 'state') THEN 0 WHEN scope_slug = 'india' THEN 1 ELSE 2 END,
                 published_at DESC
        LIMIT 1200
      `)
      .all(editionDate, editionDate) as Array<Record<string, unknown>>;

    for (const w of wireRows) {
      if (published.length >= TARGET_EDITION_STORIES) break;
      const scopeType = String(w.scope_type || 'country');
      const scopeSlug = String(w.scope_slug || '');
      const beat = String(w.beat || 'top');
      const mapped = mapWireBeatToCategory(scopeType, scopeSlug, beat);
      pushUnique({
        id: String(w.id),
        title: String(w.title || ''),
        slug: '',
        summary: String(w.summary || w.title || ''),
        content: String(w.detailed_body || w.summary || w.title || ''),
        image_url: String(w.image_url || ''),
        image_rights: String(w.image_rights || ''),
        source_name: String(w.source_name || 'Maheep Wire'),
        source_url: String(w.source_url || ''),
        author: String(w.author || w.source_name || 'Wire Desk'),
        language: String(w.language || 'en'),
        subtopic: String(w.scope_label || ''),
        views: 0,
        published_at: String(w.published_at || `${editionDate}T08:00:00+05:30`),
        state_id: scopeType === 'state' ? scopeSlug : null,
        city_id: scopeType === 'city' ? scopeSlug : null,
        category_name: mapped.category_name,
        category_slug: mapped.category_slug,
        state_name: scopeType === 'state' ? String(w.scope_label || '').split('·')[0].trim() : undefined,
        city_name: scopeType === 'city' ? String(w.scope_label || '').split('·')[0].trim() : undefined,
        city_slug: scopeType === 'city' ? scopeSlug : undefined,
      });
    }
  }

  if (published.length === 0) {
    throw new Error(
      `No published articles found for ${editionDate} (IST). Publish or import articles dated ${editionDate} before generating this edition.`,
    );
  }

  const id = `ed-${editionDate}`;
  const pages = buildEditionPagesPayload(editionDate, published, 'all');
  const coverImage = String(
    published.find((a) => Boolean(a.image_url))?.image_url ||
      '/src/assets/images/hero_parliament_india_1795494842593.jpg',
  );
  const title = `Maheep Digital Broadsheet — ${editionDate}`;

  db.prepare(`
    INSERT INTO editions (id, edition_date, title, pdf_url, cover_image, page_count, article_count, status, content_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'published', ?)
    ON CONFLICT(edition_date) DO UPDATE SET
      title = excluded.title,
      pdf_url = excluded.pdf_url,
      cover_image = excluded.cover_image,
      page_count = excluded.page_count,
      article_count = excluded.article_count,
      content_json = excluded.content_json
  `).run(id, editionDate, title, `/api/editions/${id}/html`, coverImage, pages.length, published.length, JSON.stringify({ pages }));

  return db.prepare('SELECT * FROM editions WHERE edition_date = ?').get(editionDate);
}

export function ensureAllEditionsDetailed25Pages(): void {
  const alreadyDone = getSetting('edition_25pages_15perpage_v2', '') === 'done';
  const underSized = db
    .prepare("SELECT COUNT(*) as c FROM editions WHERE status = 'published' AND (page_count < 25 OR article_count < 375)")
    .get() as { c: number };

  if (alreadyDone && underSized.c === 0) return;

  const existingDates = db
    .prepare('SELECT edition_date FROM editions ORDER BY edition_date DESC')
    .all() as Array<{ edition_date: string }>;

  const dateSet = new Set<string>(existingDates.map((r) => r.edition_date));
  dateSet.add(getTodayIndiaDate());

  for (const dateStr of dateSet) {
    try {
      generateEditionForDate(dateStr);
    } catch {
      // Skip if date has zero publishable records
    }
  }

  setSetting('edition_25pages_15perpage_v2', 'done');
}

export async function buildLocalizedEditionRow<
  T extends {
    id: string;
    edition_date: string;
    title: string;
    pdf_url: string;
    cover_image: string;
    page_count: number;
    article_count: number;
    status: string;
    content_json: string;
    created_at: string;
  },
>(
  edition: T,
  lang: 'all' | 'en' | 'hi',
  opts?: { activePage?: number; translateAll?: boolean; skipLive?: boolean },
): Promise<T> {
  if (lang === 'all') return edition;

  let pages: EditionPageData[] = [];
  try {
    const parsed = JSON.parse(edition.content_json || '{}') as { pages?: EditionPageData[] };
    pages = Array.isArray(parsed.pages) ? parsed.pages : [];
  } catch {
    return edition;
  }

  if (pages.length === 0) return edition;

  // Preserve the EXACT same stories, images, and page layout; only localize headings & stories in place
  let localizedPages = localizeEditionPageHeaders(pages, edition.edition_date, lang).map((p) => ({
    ...p,
    articles: applyCachedTranslationsSync(
      (p.articles || []) as unknown as TranslatableNewsItem[],
      lang,
    ) as unknown as EditionArticleData[],
  }));

  if (!opts?.skipLive) {
    if (opts?.translateAll) {
      // Translate up to first 4 pages live (plus any SQLite-cached pages across all 25 pages) for printable HTML
      const pagesToTranslate = Math.min(localizedPages.length, 4);
      for (let i = 0; i < pagesToTranslate; i++) {
        localizedPages[i] = {
          ...localizedPages[i],
          articles: (await translateNewsItems(
            localizedPages[i].articles as unknown as TranslatableNewsItem[],
            lang,
            { translateBody: true, maxLive: 15 },
          )) as unknown as EditionArticleData[],
        };
      }
    } else {
      const targetIdx = Math.min(
        Math.max(0, (opts?.activePage || 1) - 1),
        localizedPages.length - 1,
      );
      localizedPages[targetIdx] = {
        ...localizedPages[targetIdx],
        articles: (await translateNewsItems(
          localizedPages[targetIdx].articles as unknown as TranslatableNewsItem[],
          lang,
          { translateBody: true, maxLive: 15 },
        )) as unknown as EditionArticleData[],
      };
    }
  }

  const localizedTitle =
    lang === 'hi'
      ? `महीप दैनिक ई-पेपर (हिंदी संस्करण) — ${edition.edition_date}`
      : `Maheep Digital Broadsheet (English Edition) — ${edition.edition_date}`;

  return {
    ...edition,
    title: localizedTitle,
    page_count: localizedPages.length,
    content_json: JSON.stringify({ pages: localizedPages }),
  };
}

export async function translateSingleEditionPage(
  edition: {
    id: string;
    edition_date: string;
    content_json: string;
  },
  pageNumber: number,
  lang: 'all' | 'en' | 'hi',
): Promise<EditionPageData | null> {
  let pages: EditionPageData[] = [];
  try {
    const parsed = JSON.parse(edition.content_json || '{}') as { pages?: EditionPageData[] };
    pages = Array.isArray(parsed.pages) ? parsed.pages : [];
  } catch {
    return null;
  }
  if (pages.length === 0) return null;

  const localizedHeaders = localizeEditionPageHeaders(pages, edition.edition_date, lang);
  const idx = Math.min(Math.max(0, pageNumber - 1), localizedHeaders.length - 1);
  const targetPage = localizedHeaders[idx];
  if (!targetPage) return null;

  if (lang === 'all') return targetPage;

  const translatedArticles = (await translateNewsItems(
    (targetPage.articles || []) as unknown as TranslatableNewsItem[],
    lang,
    { translateBody: true, maxLive: 15 },
  )) as unknown as EditionArticleData[];

  return {
    ...targetPage,
    articles: translatedArticles,
  };
}

interface EditionArticleData {
  id?: string;
  title: string;
  slug?: string;
  summary: string;
  content?: string;
  source_name: string;
  source_url?: string;
  author: string;
  category_name: string;
  state_name?: string;
  city_name?: string;
  city_slug?: string;
  subtopic?: string;
  image_url?: string;
  image_rights?: string;
  published_at?: string;
}

interface EditionPageData {
  pageNumber: number;
  sectionTitle: string;
  subtitle: string;
  articles: EditionArticleData[];
}

interface ActiveAdRow {
  id: string;
  title: string;
  advertiser: string;
  placement: string;
  image_url: string;
  target_url: string;
  description: string;
  cta_text: string;
}

function getEditionActiveAds(): ActiveAdRow[] {
  const todayIst = getTodayIndiaDate();
  return db
    .prepare(`
      SELECT id, title, advertiser, placement, image_url, target_url, description, cta_text
      FROM ads
      WHERE active = 1
        AND placement IN ('epaper_banner', 'epaper_front_page', 'epaper_quarter_page', 'epaper_half_page', 'epaper_full_page', 'all_slots')
        AND (start_date = '' OR date(start_date) <= date(?))
        AND (end_date = '' OR date(end_date) >= date(?))
      ORDER BY CASE
        WHEN placement = 'epaper_front_page' THEN 0
        WHEN placement = 'epaper_banner' THEN 1
        WHEN placement = 'epaper_quarter_page' THEN 2
        WHEN placement = 'epaper_half_page' THEN 3
        WHEN placement = 'epaper_full_page' THEN 4
        ELSE 5
      END, created_at DESC
      LIMIT 12
    `)
    .all(todayIst, todayIst) as ActiveAdRow[];
}

const LEGACY_CLICK_CTA_RE =
  /^(Click "Read Full Publisher Dispatch"|पूरी रिपोर्ट विस्तार से पढ़ने के लिए नीचे|Open the publisher attribution link below|पूरी मूल रिपोर्ट देखने के लिए नीचे दिए गए स्रोत लिंक)/i;

function splitDetailedParagraphs(summary: string, content?: string): { standfirst: string; bodyParagraphs: string[] } {
  const cleanSummary = (summary || '').trim();
  const cleanContent = (content || '').trim();
  if (!cleanContent || cleanContent === cleanSummary) {
    return {
      standfirst: '',
      bodyParagraphs: cleanSummary
        ? cleanSummary
            .split(/\n+/)
            .map((p) => p.trim())
            .filter((p) => Boolean(p) && !LEGACY_CLICK_CTA_RE.test(p))
        : [],
    };
  }
  const paragraphs = cleanContent
    .split(/\n+/)
    .map((p) => p.trim())
    .filter((p) => Boolean(p) && !LEGACY_CLICK_CTA_RE.test(p));
  const firstStartsSame =
    cleanSummary.length > 20 &&
    paragraphs.length > 0 &&
    paragraphs[0].toLowerCase().startsWith(cleanSummary.slice(0, 40).toLowerCase());

  return {
    standfirst: firstStartsSame ? '' : cleanSummary,
    bodyParagraphs: paragraphs,
  };
}

function renderAdBoxHtml(
  ad: ActiveAdRow,
  variant: 'banner' | 'front' | 'quarter' | 'half' | 'full' = 'banner',
): string {
  const kickerMap: Record<typeof variant, string> = {
    banner: 'ADVERTISEMENT · E-PAPER READER BANNER',
    front: 'BROADSHEET FRONT-PAGE AD · प्रथम पृष्ठ विज्ञापन',
    quarter: 'BROADSHEET QUARTER-PAGE AD · ¼ PAGE',
    half: 'BROADSHEET HALF-PAGE AD · ½ PAGE',
    full: 'BROADSHEET FULL-PAGE AD · पूर्ण पृष्ठ विज्ञापन',
  };
  const extraClass = variant === 'banner' ? '' : ` epaper-ad-${variant}`;
  const inner = `
    <div class="epaper-ad-box${extraClass}">
      <div class="ad-kicker">
        <span>${kickerMap[variant]}</span>
        ${ad.advertiser ? `<span>Sponsored by ${escapeHtml(ad.advertiser)}</span>` : ''}
      </div>
      <div class="ad-body">
        ${ad.image_url ? `<img src="${escapeHtml(ad.image_url)}" alt="${escapeHtml(ad.title)}" class="ad-img" />` : ''}
        <div class="ad-copy">
          <h4>${escapeHtml(ad.title)}</h4>
          ${ad.description ? `<p>${escapeHtml(ad.description)}</p>` : ''}
          ${ad.target_url ? `<span class="ad-cta">${escapeHtml(ad.cta_text || 'Learn More')} →</span>` : ''}
        </div>
      </div>
    </div>
  `;
  if (!ad.target_url) return inner;
  const isExternal = /^https?:\/\//i.test(ad.target_url);
  return `<a href="${escapeHtml(ad.target_url)}" ${isExternal ? 'target="_blank" rel="noopener noreferrer sponsored"' : ''} class="ad-link">${inner}</a>`;
}

function formatPrintMastheadDate(editionDate: string): { dayEn: string; dayHi: string; dotDate: string } {
  const daysEn = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
  const daysHi = ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'];
  let d = new Date();
  if (/^\d{4}-\d{2}-\d{2}$/.test(editionDate)) {
    const [yy, mm, dd] = editionDate.split('-').map(Number);
    d = new Date(Date.UTC(yy, mm - 1, dd, 6, 0, 0));
  }
  const idx = d.getUTCDay();
  return {
    dayEn: daysEn[idx] || 'TODAY',
    dayHi: daysHi[idx] || 'आज',
    dotDate: `${String(d.getUTCDate()).padStart(2, '0')}.${String(d.getUTCMonth() + 1).padStart(2, '0')}.${d.getUTCFullYear()}`,
  };
}

export function renderEditionPrintableHtml(edition: {
  id: string;
  edition_date: string;
  title: string;
  content_json: string;
}): string {
  let pages: EditionPageData[] = [];
  try {
    const parsed = JSON.parse(edition.content_json || '{}');
    pages = Array.isArray(parsed.pages) ? parsed.pages : [];
  } catch {
    pages = [];
  }

  const activeAds = getEditionActiveAds();
  const frontPageAd = activeAds.find((a) => a.placement === 'epaper_front_page') || null;
  const bannerAd =
    activeAds.find((a) => a.placement === 'epaper_banner') ||
    activeAds.find((a) => a.placement === 'all_slots') ||
    null;
  const quarterAd = activeAds.find((a) => a.placement === 'epaper_quarter_page') || null;
  const halfAd = activeAds.find((a) => a.placement === 'epaper_half_page') || null;
  const fullAd = activeAds.find((a) => a.placement === 'epaper_full_page') || null;
  const isHindiHtml = /[\u0900-\u097F]/.test(edition.title);
  const { dayEn, dayHi, dotDate } = formatPrintMastheadDate(edition.edition_date);
  const totalStories = pages.reduce((acc, p) => acc + (p.articles?.length || 0), 0);

  const pagesHtml = pages
    .map((page, pageIndex) => {
      const topAdHtml =
        pageIndex === 0 && frontPageAd
          ? `<div class="page-top-ad">${renderAdBoxHtml(frontPageAd, 'front')}</div>`
          : pageIndex === 0 && bannerAd
            ? `<div class="page-top-ad">${renderAdBoxHtml(bannerAd, 'banner')}</div>`
            : '';
      const leadArt = page.articles[0];
      const secLower = (page.sectionTitle || '').toLowerCase();
      const scopeTag =
        secLower.includes('world') || secLower.includes('international') || secLower.includes('global')
          ? 'international'
          : secLower.includes('city') || secLower.includes('local') || secLower.includes('pride')
            ? 'local'
            : secLower.includes('national') || secLower.includes('state') || secLower.includes('beacon')
              ? 'national'
              : 'all';

      const itemsHtml = page.articles
        .map((art, idx) => {
          const { standfirst, bodyParagraphs } = splitDetailedParagraphs(art.summary, art.content);
          const timeLabel = formatStoryIstTime(art.published_at);
          const isLead = idx === 0;
          const showImg = Boolean(art.image_url) && idx <= 2;
          const metaParts = [
            art.category_name || 'News',
            art.city_name || '',
            art.state_name || '',
            art.subtopic || '',
            art.source_name || 'Maheep Desk',
          ].filter(Boolean);
          const dateline = (art.city_name || art.state_name || (isHindiHtml ? 'नई दिल्ली' : 'NEW DELHI')).toUpperCase();

          return `
          <article class="story ${isLead ? 'lead-story' : ''}">
            <div class="meta">${escapeHtml(metaParts.join(' · '))}</div>
            <h3>${escapeHtml(art.title)}</h3>
            ${timeLabel ? `<div class="dateline">${escapeHtml(timeLabel)}</div>` : ''}
            ${
              showImg
                ? `<figure class="story-figure">
                    <img src="${escapeHtml(art.image_url!)}" alt="${escapeHtml(art.title)}" class="story-img" />
                    ${art.image_rights ? `<figcaption>${escapeHtml(art.image_rights)}</figcaption>` : ''}
                  </figure>`
                : ''
            }
            ${standfirst ? `<p class="standfirst">${escapeHtml(standfirst)}</p>` : ''}
            ${bodyParagraphs
              .map(
                (para, pIdx) =>
                  `<p class="${isLead && pIdx === 0 ? 'lead-para' : ''}">${
                    pIdx === 0 && !standfirst ? `<strong>${escapeHtml(dateline)}: </strong>` : ''
                  }${escapeHtml(para)}</p>`,
              )
              .join('')}
            <div class="byline">
              <span>By ${escapeHtml(art.author || 'Editorial Desk')}${art.source_name ? ` · ${escapeHtml(art.source_name)}` : ''}</span>
            </div>
          </article>
        `;
        })
        .join('');

      return `
        <section class="a4-page">
          <header class="newspaper-masthead">
            <div class="top-meta-strip">
              <div>
                <span class="day-red">${escapeHtml(isHindiHtml ? dayHi : dayEn)}</span>
                <span class="sep">|</span>
                <strong>${escapeHtml(dotDate)}</strong>
                <span class="sep">|</span>
                <span>${isHindiHtml ? 'माहीप दैनिक ई-संस्करण · IST' : 'Maheep Daily E-Edition · IST'}</span>
              </div>
              <div class="edition-center">${escapeHtml(page.sectionTitle)}</div>
              <div class="domain-right"><span class="day-red">maheep-media-portal</span>.onrender.com</div>
            </div>

            <div class="masthead-banner">
              <div class="banner-left">
                <div class="nib-box">
                  <svg viewBox="0 0 48 76" width="28" height="44" aria-hidden="true">
                    <path d="M24 3 C18 14 12 22 14 33 C16 40 20 43 24 43 C28 43 32 39 33 32 C34 22 29 13 24 3 Z" fill="#E84E1B" />
                    <path d="M24 12 C21 20 18 27 20 35 C21 39 23 41 24 41 C26 41 28 38 28 33 C29 26 26 19 24 12 Z" fill="#F6C815" />
                    <path d="M15 45 L33 45 L36 60 L24 73 L12 60 Z" fill="#00451F" />
                    <line x1="24" y1="45" x2="24" y2="62" stroke="#FFFFFF" stroke-width="1.5" />
                    <circle cx="24" cy="59" r="2.2" fill="#FFFFFF" />
                    <rect x="13" y="42" width="22" height="4" fill="#00652E" />
                  </svg>
                </div>
                <div>
                  <div class="brand">${isHindiHtml ? 'महीप समाचार' : 'MAHEEP NEWS'}</div>
                  <div class="tagline">सच के साथ, जनता के विश्वास के साथ · Page ${page.pageNumber} of ${pages.length} (${page.articles.length} Reports)</div>
                </div>
              </div>

              <div class="ear-panel">
                ${leadArt?.image_url ? `<img src="${escapeHtml(leadArt.image_url)}" alt="${escapeHtml(leadArt.title)}" class="ear-img" />` : ''}
                <div class="ear-copy">
                  <div class="ear-headline">${escapeHtml(leadArt?.title || edition.title)}</div>
                  <span class="ear-badge">${escapeHtml(leadArt?.category_name || 'NATIONAL')}</span>
                </div>
              </div>
            </div>

            <div class="bottom-strip">
              <span>Vol. 1 · ${pages.length} Pages (${totalStories} Stories) · Free Edition</span>
              <span class="bottom-edition">${escapeHtml(page.sectionTitle)}</span>
              <div class="scope-tags">
                <span class="scope-tag ${scopeTag === 'all' || scopeTag === 'national' ? 'active' : ''}">${isHindiHtml ? 'राष्ट्रीय' : 'NATIONAL'}</span>
                <span class="scope-tag ${scopeTag === 'all' || scopeTag === 'international' ? 'active' : ''}">${isHindiHtml ? 'अंतर्राष्ट्रीय' : 'INTERNATIONAL'}</span>
                <span class="scope-tag ${scopeTag === 'all' || scopeTag === 'local' ? 'active' : ''}">${isHindiHtml ? 'स्थानीय' : 'LOCAL'}</span>
              </div>
            </div>
            <div class="yellow-rule"></div>
          </header>

          ${topAdHtml}
          <div class="columns">
            ${itemsHtml}
            ${pageIndex === 0 && quarterAd ? `<div class="story">${renderAdBoxHtml(quarterAd, 'quarter')}</div>` : ''}
          </div>
          ${pageIndex === 0 && halfAd ? `<div class="page-bottom-ad">${renderAdBoxHtml(halfAd, 'half')}</div>` : ''}
          ${pageIndex > 0 && bannerAd ? `<div class="page-bottom-ad">${renderAdBoxHtml(bannerAd, 'banner')}</div>` : ''}
          <footer class="page-footer">
            <span>Maheep News Portal · National · International · Local Broadsheet Archive</span>
            <span>Page ${page.pageNumber} of ${pages.length}</span>
          </footer>
        </section>
      `;
    })
    .join('');

  const fullPageSheetHtml = fullAd
    ? `<section class="a4-page">${renderAdBoxHtml(fullAd, 'full')}</section>`
    : '';

  return `<!doctype html>
<html lang="${isHindiHtml ? 'hi' : 'en'}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(edition.title)}</title>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@400;600;700;800&family=Playfair+Display:wght@600;700;800;900&family=Plus+Jakarta+Sans:wght@400;600;700;800&display=swap" rel="stylesheet" />
  <style>
    @page { size: A4 portrait; margin: 8mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { margin: 0; padding: 16px; background: #f3f4f6; color: #111827; font-family: 'Plus Jakarta Sans', 'Noto Sans Devanagari', sans-serif; }
    .toolbar { max-width: 210mm; margin: 0 auto 14px; display: flex; justify-content: space-between; align-items: center; background: #00451F; color: #fff; padding: 10px 16px; border-radius: 6px; font-size: 13px; }
    .toolbar button { background: #159B42; color: #fff; border: none; padding: 7px 16px; border-radius: 4px; font-weight: 700; cursor: pointer; }
    .a4-page { width: 210mm; min-height: 297mm; margin: 0 auto 18px; background: #fff; padding: 10mm; border: 1px solid #d1d5db; display: flex; flex-direction: column; justify-content: space-between; page-break-after: always; }
    .a4-page:last-child { page-break-after: auto; }
    .newspaper-masthead { margin-bottom: 10px; }
    .top-meta-strip { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 9.5px; padding-bottom: 4px; color: #1f2937; }
    .day-red { color: #DF2525; font-weight: 800; }
    .sep { opacity: 0.4; margin: 0 4px; }
    .edition-center { font-family: 'Playfair Display', 'Noto Sans Devanagari', serif; font-weight: 700; font-size: 10.5px; }
    .domain-right { font-weight: 700; }
    .masthead-banner { display: flex; align-items: stretch; border: 1px solid #00451F; }
    .banner-left { flex: 1; background: #008A50; color: #fff; padding: 8px 12px; display: flex; align-items: center; gap: 10px; }
    .nib-box { background: #fff; padding: 3px 5px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .brand { font-family: 'Playfair Display', 'Noto Sans Devanagari', serif; font-size: 27px; font-weight: 900; color: #fff; letter-spacing: 0.01em; line-height: 1; }
    .tagline { font-size: 9.5px; color: #fefefe; margin-top: 3px; }
    .ear-panel { width: 62mm; display: flex; align-items: stretch; background: #F6C815; border-left: 3px solid #fff; flex-shrink: 0; }
    .ear-img { width: 21mm; object-fit: cover; border-right: 2px solid #fff; background: #fff; }
    .ear-copy { flex: 1; padding: 5px 7px; display: flex; flex-direction: column; justify-content: center; gap: 4px; }
    .ear-headline { font-family: 'Playfair Display', 'Noto Sans Devanagari', serif; font-size: 9.5px; font-weight: 800; line-height: 1.2; color: #111827; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .ear-badge { display: inline-block; align-self: flex-start; background: #DF2525; color: #fff; font-size: 7.5px; font-weight: 800; padding: 1.5px 5px; text-transform: uppercase; letter-spacing: 0.05em; }
    .bottom-strip { display: flex; justify-content: space-between; align-items: center; gap: 6px; border: 1px solid #d1d5db; border-top: none; padding: 4px 8px; font-size: 8.5px; color: #374151; background: #fff; }
    .bottom-edition { font-weight: 800; color: #DF2525; text-transform: uppercase; }
    .scope-tags { display: flex; gap: 4px; }
    .scope-tag { padding: 1px 5px; border: 1px solid #9ca3af; font-weight: 800; font-size: 8px; letter-spacing: 0.04em; color: #374151; }
    .scope-tag.active { background: #00652E; border-color: #00652E; color: #fff; }
    .yellow-rule { height: 2.5px; background: #F6C815; border-bottom: 1px solid #9ca3af; }
    .columns { column-count: 3; column-gap: 14px; column-rule: 1px solid #d1d5db; flex: 1; }
    .story { break-inside: avoid; margin-bottom: 10px; padding-bottom: 8px; border-bottom: 1px solid #e5e7eb; }
    .lead-story { column-span: all; border-bottom: 2px solid #00652E; padding-bottom: 10px; margin-bottom: 10px; }
    .lead-story h3 { font-size: 19px; }
    .meta { font-size: 8.5px; color: #DF2525; font-weight: 800; margin-bottom: 2px; text-transform: uppercase; letter-spacing: 0.03em; }
    .dateline { font-size: 8.5px; color: #6b7280; margin-bottom: 4px; }
    h3 { font-family: 'Playfair Display', 'Noto Sans Devanagari', serif; font-size: 13px; line-height: 1.22; margin: 0 0 3px; color: #111827; }
    .standfirst { font-size: 10px; font-weight: 600; color: #1f2937; margin: 0 0 4px; line-height: 1.38; }
    p { font-size: 9.5px; line-height: 1.44; margin: 0 0 4px; color: #374151; text-align: justify; }
    .lead-para::first-letter { float: left; font-family: 'Playfair Display', serif; font-size: 28px; line-height: 0.9; font-weight: 700; color: #00652E; padding-right: 5px; }
    .byline { font-size: 8.5px; color: #6b7280; margin-top: 3px; }
    .byline a { color: #00652E; font-weight: 600; text-decoration: none; }
    .story-figure { margin: 4px 0 6px; }
    .story-img { width: 100%; max-height: 130px; object-fit: cover; border: 1px solid #e5e7eb; display: block; }
    .story-figure figcaption { font-size: 8px; color: #6b7280; margin-top: 2px; font-style: italic; }
    .page-top-ad { margin-bottom: 10px; }
    .page-bottom-ad { margin-top: 10px; }
    .ad-link { text-decoration: none; color: inherit; display: block; }
    .epaper-ad-box { border: 1.5px solid #00652E; background: #EAF5E5; padding: 7px 10px; }
    .epaper-ad-front { border-width: 2px; padding: 10px 12px; }
    .epaper-ad-quarter { break-inside: avoid; padding: 9px; }
    .epaper-ad-quarter .ad-body { flex-direction: column; align-items: flex-start; }
    .epaper-ad-quarter .ad-img { width: 100%; height: 78px; }
    .epaper-ad-half { border-width: 2px; padding: 14px; }
    .epaper-ad-half .ad-img { width: 130px; height: 82px; }
    .epaper-ad-half .ad-copy h4 { font-size: 16px; }
    .epaper-ad-full { border-width: 2px; padding: 20px; min-height: 255mm; display: flex; flex-direction: column; justify-content: center; }
    .epaper-ad-full .ad-body { flex-direction: column; text-align: center; gap: 14px; }
    .epaper-ad-full .ad-img { width: 100%; max-width: 150mm; height: 95mm; }
    .epaper-ad-full .ad-copy h4 { font-size: 24px; }
    .epaper-ad-full .ad-copy p { text-align: center; font-size: 12px; }
    .ad-kicker { display: flex; justify-content: space-between; font-size: 8px; font-weight: 700; color: #00451F; letter-spacing: 0.04em; margin-bottom: 4px; border-bottom: 1px solid rgba(0,101,46,0.2); padding-bottom: 2px; }
    .ad-body { display: flex; gap: 8px; align-items: center; }
    .ad-img { width: 76px; height: 48px; object-fit: cover; border: 1px solid rgba(0,0,0,0.12); flex-shrink: 0; }
    .ad-copy h4 { margin: 0 0 2px; font-family: 'Playfair Display', 'Noto Sans Devanagari', serif; font-size: 12px; color: #111827; }
    .ad-copy p { margin: 0 0 2px; font-size: 9.5px; line-height: 1.3; color: #374151; text-align: left; }
    .ad-cta { font-size: 9px; font-weight: 700; color: #00652E; }
    .page-footer { border-top: 1px solid #d1d5db; padding-top: 6px; margin-top: 8px; display: flex; justify-content: space-between; font-size: 8.5px; color: #6b7280; }
    @media print {
      body { background: #fff; padding: 0; }
      .toolbar { display: none; }
      .a4-page { border: none; margin: 0; width: auto; min-height: auto; padding: 0; page-break-after: always; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span><strong>${escapeHtml(edition.title)}</strong> — A4 3-Column Printable Newspaper</span>
    <button onclick="window.print()">Print Newspaper / Save as PDF</button>
  </div>
  ${pagesHtml}
  ${fullPageSheetHtml}
</body>
</html>`;
}
