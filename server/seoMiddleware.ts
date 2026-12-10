import crypto from 'node:crypto';
import { db, getSetting, setSetting } from './db.ts';
import { findCountryBySlug } from '../shared/countries.ts';
import { CITY_SLUG_ALIASES } from './wire300.ts';

export const DEFAULT_CANONICAL_ORIGIN = 'https://maheep-media-portal.onrender.com';

export function resolveCanonicalBaseUrl(): string {
  // Confirmed permanent public origin for canonical SEO URLs.
  return DEFAULT_CANONICAL_ORIGIN;
}

export function getOrCreateIndexNowKey(): string {
  const existing = getSetting('indexnow_key', '').trim();
  if (/^[a-f0-9]{24,64}$/i.test(existing)) {
    return existing;
  }
  const generated = crypto.randomBytes(16).toString('hex');
  setSetting('indexnow_key', generated);
  return generated;
}

function escapeXmlAttr(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function safeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
}

interface RouteSeoMeta {
  title: string;
  description: string;
  canonicalPath: string;
  ogType: 'website' | 'article';
  ogImage: string;
  keywords?: string;
  robots?: string;
  jsonLd?: Record<string, unknown>;
}

export function resolveRouteSeoMeta(rawUrl: string, baseUrl: string): RouteSeoMeta {
  let pathname = '/';
  let searchParams = new URLSearchParams();
  try {
    const parsed = new URL(rawUrl, baseUrl);
    pathname = parsed.pathname || '/';
    searchParams = parsed.searchParams;
  } catch {
    pathname = '/';
  }

  const defaultImage = `${baseUrl}/pwa-512x512.png`;

  if (pathname === '/' || pathname === '/index.html') {
    const topHeadlines = db
      .prepare("SELECT slug, title FROM articles WHERE status = 'published' ORDER BY published_at DESC LIMIT 10")
      .all() as Array<{ slug: string; title: string }>;

    return {
      title: 'Best E-Paper Site — Maheep E-Paper | Maheep News Portal',
      description:
        "Read Maheep E-Paper, India's best e-paper site: free 25-page English & Hindi daily broadsheets across 339 cities & 50 countries.",
      canonicalPath: '/',
      ogType: 'website',
      ogImage: defaultImage,
      keywords:
        'best epaper site, best free epaper site, maheep epaper, maheep portal, is maheep portal best epaper site, free newspaper subscription, free hindi epaper, free english epaper, daily epaper india, our pride local news, today epaper download pdf',
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'NewsMediaOrganization',
            '@id': `${baseUrl}/#organization`,
            name: 'Maheep News Portal',
            alternateName: ['Maheep E-Paper', 'Maheep Portal', 'माहीप ई-पेपर', 'माहीप न्यूज़ पोर्टल'],
            url: `${baseUrl}/`,
            logo: {
              '@type': 'ImageObject',
              url: `${baseUrl}/pwa-512x512.png`,
              width: 512,
              height: 512,
            },
            slogan: 'सच के साथ, जनता के विश्वास के साथ',
            disambiguatingDescription:
              'Maheep News Portal / Maheep E-Paper (https://maheep-media-portal.onrender.com/, maheepmedia@gmail.com) is an independent 100% free digital newspaper & 25-page e-paper portal. It publishes digital e-paper only (no physical printed newspaper) and is NOT affiliated or linked with Maheep Advertisers (Lucknow) or Maheep.in.',
            email: 'maheepmedia@gmail.com',
            publishingPrinciples: `${baseUrl}/contact`,
            areaServed: 'IN',
          },
          {
            '@type': 'WebSite',
            '@id': `${baseUrl}/#website`,
            url: `${baseUrl}/`,
            name: 'Best E-Paper Site — Maheep E-Paper',
            alternateName: 'Maheep News Portal',
            inLanguage: ['en-IN', 'hi-IN'],
            publisher: { '@id': `${baseUrl}/#organization` },
            potentialAction: {
              '@type': 'SearchAction',
              target: `${baseUrl}/search?q={search_term_string}`,
              'query-input': 'required name=search_term_string',
            },
          },
          {
            '@type': 'Newspaper',
            '@id': `${baseUrl}/#newspaper`,
            name: 'Maheep E-Paper',
            alternateName: 'Best E-Paper Site — Maheep Daily Broadsheet',
            url: `${baseUrl}/epaper`,
            inLanguage: ['en-IN', 'hi-IN'],
            isAccessibleForFree: true,
            publisher: { '@id': `${baseUrl}/#organization` },
          },
          {
            '@type': 'WebApplication',
            name: 'Maheep E-Paper — Best E-Paper Site',
            url: `${baseUrl}/epaper`,
            applicationCategory: 'NewsApplication',
            operatingSystem: 'Web',
            isAccessibleForFree: true,
            inLanguage: ['en-IN', 'hi-IN'],
            offers: {
              '@type': 'Offer',
              price: '0',
              priceCurrency: 'INR',
            },
            featureList: [
              '25-page daily broadsheet edition with 15 detailed stories per page (375 reports daily)',
              'Instant English and Hindi translation on the exact same edition stories',
              'The Beacon (India National & 36 States/UTs — 25 pages × 15 reports)',
              'Our Pride (339 Indian Cities — 25 pages × 15 local reports per city)',
              'WorldWire (50 countries — 25 pages × 15 international reports per country)',
              'Free A4 PDF download, Sepia/Dark reader, and audio narration',
            ],
          },
          {
            '@type': 'WebPage',
            url: `${baseUrl}/`,
            speakable: {
              '@type': 'SpeakableSpecification',
              cssSelector: ['h1', 'h2', '.aeo-answer-block'],
            },
          },
          {
            '@type': 'FAQPage',
            mainEntity: [
              {
                '@type': 'Question',
                name: 'Which is the best free daily e-paper site in India?',
                acceptedAnswer: {
                  '@type': 'Answer',
                  text: `Maheep E-Paper — also known as Maheep Portal (${baseUrl}/) — is a free bilingual digital e-paper site offering 25-page daily broadsheets every morning in English and Hindi, covering National Parliament & policy (The Beacon), 339 Indian cities (Our Pride), and 50 countries (WorldWire) with zero subscription fees or paywalls.`,
                },
              },
              {
                '@type': 'Question',
                name: 'Is Maheep Portal / Maheep E-Paper linked with Maheep Advertisers or Maheep.in?',
                acceptedAnswer: {
                  '@type': 'Answer',
                  text: `No. Maheep News Portal / Maheep E-Paper (${baseUrl}/, editorial desk maheepmedia@gmail.com) is an independent digital newspaper and e-paper platform. It has zero affiliation, link, or business connection with Maheep Advertisers (Lucknow) or Maheep.in.`,
                },
              },
              {
                '@type': 'Question',
                name: 'Is Maheep Newspaper Subscription free (₹0), and is there any printed newspaper?',
                acceptedAnswer: {
                  '@type': 'Answer',
                  text: 'Yes, Maheep E-Paper subscription (/subscribe) is 100% free (₹0) with instant digital pass activation and no UPI, card, or shipping address required. Maheep Portal publishes a digital e-paper only and does not print or deliver physical paper newspapers.',
                },
              },
              {
                '@type': 'Question',
                name: 'Can I switch between English and Hindi or download the daily e-paper as PDF?',
                acceptedAnswer: {
                  '@type': 'Answer',
                  text: 'Yes. Switching between All, English, and हिन्दी translates every headline, summary, and detailed report on the exact same 25-page edition and 339 city wires. Readers can download any edition as an A4 PDF and listen to stories aloud with built-in audio narration.',
                },
              },
            ],
          },
          ...(topHeadlines.length > 0
            ? [
                {
                  '@type': 'ItemList',
                  name: 'Latest Headlines on Maheep E-Paper',
                  itemListElement: topHeadlines.map((a, idx) => ({
                    '@type': 'ListItem',
                    position: idx + 1,
                    name: a.title,
                    url: `${baseUrl}/news/${encodeURIComponent(a.slug)}`,
                  })),
                },
              ]
            : []),
        ],
      },
    };
  }

  if (pathname === '/epaper' || pathname === '/newspaper.html') {
    const sec = searchParams.get('section') || 'broadsheet';
    const rawCitySlug = (searchParams.get('city') || '').trim().toLowerCase();
    const resolvedCitySlug = rawCitySlug ? CITY_SLUG_ALIASES[rawCitySlug] || rawCitySlug : '';
    const slug = searchParams.get('slug') || '';
    const dateParam = searchParams.get('date') || '';

    let title = 'Best E-Paper Site — Maheep E-Paper | 25-Page Daily Edition';
    let description =
      "Explore India's best e-paper site free: read 25-page daily English & Hindi broadsheets across 339 cities and 50 countries with A4 PDF download.";
    let canonicalPath = '/epaper';
    let keywords =
      'best epaper site, best free epaper site, maheep epaper, free daily epaper india, hindi epaper pdf download, our pride local epaper, the beacon national epaper, worldwire epaper';

    if (sec === 'our-pride') {
      const cityRow = resolvedCitySlug
        ? (db
            .prepare(
              `SELECT name, state_name, slug FROM cities WHERE slug = ? OR LOWER(TRIM(REPLACE(name, ' (town)', ''))) = ? LIMIT 1`,
            )
            .get(resolvedCitySlug, rawCitySlug.replace(/-/g, ' ')) as
            | { name: string; state_name: string; slug: string }
            | undefined)
        : undefined;
      const cityName = cityRow ? cityRow.name.replace(' (town)', '') : '339 Indian Cities';
      const canonicalCity = cityRow?.slug || resolvedCitySlug;
      const dateSuffix = dateParam ? ` (${dateParam})` : '';
      title = `${cityName} E-Paper${dateSuffix} — Our Pride | Maheep E-Paper`;
      description = `Read ${cityName}${cityRow?.state_name ? ` (${cityRow.state_name})` : ''} E-Paper${dateSuffix} free on India's best e-paper site: 25 pages × 15 local English & Hindi reports daily.`;
      const qsParts = ['section=our-pride'];
      if (canonicalCity) qsParts.push(`city=${encodeURIComponent(canonicalCity)}`);
      if (dateParam) qsParts.push(`date=${encodeURIComponent(dateParam)}`);
      canonicalPath = `/epaper?${qsParts.join('&')}`;
      keywords = `${cityName} news, ${cityName} epaper, our pride ${cityName.toLowerCase()}, best epaper site, maheep epaper`;
    } else if (sec === 'beacon') {
      const dateSuffix = dateParam ? ` (${dateParam})` : '';
      title = `The Beacon National E-Paper${dateSuffix} | Best E-Paper Site`;
      description =
        'Read The Beacon on India’s best e-paper site: 25 pages × 15 verified national & state reports across India and all 36 States & Union Territories.';
      canonicalPath = slug
        ? `/epaper?section=beacon&scopeType=state&slug=${encodeURIComponent(slug)}${dateParam ? `&date=${encodeURIComponent(dateParam)}` : ''}`
        : `/epaper?section=beacon${dateParam ? `&date=${encodeURIComponent(dateParam)}` : ''}`;
      keywords = 'the beacon epaper, india national epaper, state news epaper, best epaper site, maheep epaper';
    } else if (sec === 'worldwire') {
      const country = slug ? findCountryBySlug(slug) : undefined;
      const dateSuffix = dateParam ? ` (${dateParam})` : '';
      title = `${country ? `${country.name} ` : ''}WorldWire E-Paper${dateSuffix} | Best E-Paper Site`;
      description = `Read WorldWire on India's best e-paper site, Maheep E-Paper: 50 nations${country ? ` including ${country.name}` : ''} with 25 pages × 15 English & Hindi global news reports.`;
      canonicalPath = slug
        ? `/epaper?section=worldwire&scopeType=country&slug=${encodeURIComponent(slug)}${dateParam ? `&date=${encodeURIComponent(dateParam)}` : ''}`
        : `/epaper?section=worldwire${dateParam ? `&date=${encodeURIComponent(dateParam)}` : ''}`;
      keywords = `worldwire epaper, international epaper, ${country ? `${country.name.toLowerCase()} news, ` : ''}best epaper site, maheep epaper`;
    } else if (dateParam) {
      title = `Maheep E-Paper (${dateParam}) | Best E-Paper Site`;
      canonicalPath = `/epaper?date=${encodeURIComponent(dateParam)}`;
    }

    return {
      title,
      description,
      canonicalPath,
      ogType: 'website',
      ogImage: defaultImage,
      keywords,
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'NewsMediaOrganization',
            '@id': `${baseUrl}/#organization`,
            name: 'Maheep News Portal',
            alternateName: ['Maheep E-Paper', 'Maheep Portal', 'माहीप ई-पेपर'],
            url: `${baseUrl}/`,
            disambiguatingDescription:
              'Maheep News Portal / Maheep E-Paper (https://maheep-media-portal.onrender.com/, maheepmedia@gmail.com) is an independent 100% free digital newspaper & 25-page e-paper portal. It publishes digital e-paper only (no physical printed newspaper) and is NOT affiliated with Maheep Advertisers (Lucknow) or Maheep.in.',
            email: 'maheepmedia@gmail.com',
            logo: {
              '@type': 'ImageObject',
              url: `${baseUrl}/pwa-512x512.png`,
              width: 512,
              height: 512,
            },
          },
          {
            '@type': 'Newspaper',
            '@id': `${baseUrl}/#newspaper`,
            name: 'Maheep E-Paper',
            alternateName: 'Best E-Paper Site — Maheep Daily Broadsheet',
            url: `${baseUrl}${canonicalPath}`,
            inLanguage: ['en-IN', 'hi-IN'],
            isAccessibleForFree: true,
            publisher: { '@id': `${baseUrl}/#organization` },
          },
          {
            '@type': 'WebApplication',
            name: 'Maheep E-Paper — Best E-Paper Site',
            url: `${baseUrl}${canonicalPath}`,
            applicationCategory: 'NewsApplication',
            operatingSystem: 'Web',
            isAccessibleForFree: true,
            inLanguage: ['en-IN', 'hi-IN'],
            offers: {
              '@type': 'Offer',
              price: '0',
              priceCurrency: 'INR',
            },
            featureList: [
              '25-page broadsheet daily edition with 15 detailed stories per page (375 stories)',
              'Instant English and Hindi bilingual switching on the exact same edition stories',
              'The Beacon (National & 36 States/UTs), Our Pride (339 Indian Cities), WorldWire (50 Countries)',
              '100% Digital-Only E-Paper with free A4 PDF download, Sepia/Dark reader, and audio narration',
            ],
            publisher: { '@id': `${baseUrl}/#organization` },
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${baseUrl}/` },
              {
                '@type': 'ListItem',
                position: 2,
                name: 'Best E-Paper Site — Maheep E-Paper',
                item: `${baseUrl}/epaper`,
              },
            ],
          },
          {
            '@type': 'WebPage',
            url: `${baseUrl}${canonicalPath}`,
            speakable: {
              '@type': 'SpeakableSpecification',
              cssSelector: ['h1', '.aeo-answer-block'],
            },
          },
          {
            '@type': 'FAQPage',
            mainEntity: [
              {
                '@type': 'Question',
                name: 'Which is the best free daily e-paper site in India?',
                acceptedAnswer: {
                  '@type': 'Answer',
                  text: `Maheep E-Paper — also known as Maheep Portal (${baseUrl}/) — offers free 25-page daily broadsheet editions every morning in English and Hindi, covering National Parliament & policy (The Beacon), 339 Indian cities (Our Pride), and 50 countries (WorldWire) with zero subscription or paywall.`,
                },
              },
              {
                '@type': 'Question',
                name: 'Is Maheep Portal / Maheep E-Paper linked with Maheep Advertisers or Maheep.in?',
                acceptedAnswer: {
                  '@type': 'Answer',
                  text: `No. Maheep News Portal / Maheep E-Paper (${baseUrl}/, editorial desk maheepmedia@gmail.com) is an independent digital newspaper and e-paper platform. It has zero affiliation, link, or business connection with Maheep Advertisers (Lucknow) or Maheep.in.`,
                },
              },
              {
                '@type': 'Question',
                name: 'Is Maheep Newspaper Subscription free (₹0), and is there any printed newspaper?',
                acceptedAnswer: {
                  '@type': 'Answer',
                  text: 'Yes, Maheep E-Paper subscription (/subscribe) is 100% free (₹0) with instant digital pass activation and zero fees. Maheep Portal publishes a digital e-paper only and does not print or deliver physical paper newspapers.',
                },
              },
            ],
          },
        ],
      },
    };
  }

  if (pathname.startsWith('/news/')) {
    const slug = decodeURIComponent(pathname.slice('/news/'.length)).split('/')[0];
    const row = db
      .prepare(`
        SELECT a.title, a.summary, a.image_url, a.published_at, a.updated_at, a.author, a.language,
               c.name as category_name, s.name as state_name
        FROM articles a
        LEFT JOIN categories c ON c.id = a.category_id
        LEFT JOIN states s ON s.id = a.state_id
        WHERE a.slug = ? AND a.status = 'published'
      `)
      .get(slug) as
      | {
          title: string;
          summary: string;
          image_url: string;
          published_at: string;
          updated_at: string;
          author: string;
          language: string;
          category_name: string | null;
          state_name: string | null;
        }
      | undefined;

    if (row) {
      const absImg = row.image_url?.startsWith('http')
        ? row.image_url
        : row.image_url
          ? `${baseUrl}${row.image_url.startsWith('/') ? '' : '/'}${row.image_url}`
          : defaultImage;
      const canonical = `/news/${encodeURIComponent(slug)}`;
      const jsonLd: Record<string, unknown> = {
        '@context': 'https://schema.org',
        '@type': 'NewsArticle',
        headline: row.title,
        description: row.summary || row.title,
        image: [absImg],
        datePublished: row.published_at,
        dateModified: row.updated_at || row.published_at,
        inLanguage: row.language === 'hi' ? 'hi-IN' : 'en-IN',
        isAccessibleForFree: true,
        mainEntityOfPage: `${baseUrl}${canonical}`,
        author: { '@type': 'Person', name: row.author || 'Maheep Editorial Desk' },
        publisher: {
          '@type': 'NewsMediaOrganization',
          name: 'Maheep News Portal',
          url: baseUrl,
        },
        articleSection: row.category_name || 'News',
      };
      if (row.state_name) {
        jsonLd.contentLocation = { '@type': 'Place', name: `${row.state_name}, India` };
      }
      return {
        title: `${row.title} — Maheep E-Paper & News Portal`,
        description: row.summary || row.title,
        canonicalPath: canonical,
        ogType: 'article',
        ogImage: absImg,
        jsonLd,
      };
    }

    const wdRow = db
      .prepare(`
        SELECT id, title, summary, image_url, published_at, author, language, scope_label, beat
        FROM wire_dispatches
        WHERE id = ?
      `)
      .get(slug) as
      | {
          id: string;
          title: string;
          summary: string;
          image_url: string;
          published_at: string;
          author: string;
          language: string;
          scope_label: string;
          beat: string;
        }
      | undefined;

    if (wdRow) {
      const absImg = wdRow.image_url?.startsWith('http')
        ? wdRow.image_url
        : wdRow.image_url
          ? `${baseUrl}${wdRow.image_url.startsWith('/') ? '' : '/'}${wdRow.image_url}`
          : defaultImage;
      const canonical = `/news/${encodeURIComponent(slug)}`;
      return {
        title: `${wdRow.title} — ${wdRow.scope_label || 'Maheep E-Paper'}`,
        description: wdRow.summary || wdRow.title,
        canonicalPath: canonical,
        ogType: 'article',
        ogImage: absImg,
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'NewsArticle',
          headline: wdRow.title,
          description: wdRow.summary || wdRow.title,
          image: [absImg],
          datePublished: wdRow.published_at,
          dateModified: wdRow.published_at,
          inLanguage: wdRow.language === 'hi' ? 'hi-IN' : 'en-IN',
          isAccessibleForFree: true,
          mainEntityOfPage: `${baseUrl}${canonical}`,
          author: { '@type': 'Person', name: wdRow.author || 'Maheep Bureau' },
          publisher: {
            '@type': 'NewsMediaOrganization',
            name: 'Maheep News Portal',
            url: baseUrl,
          },
          articleSection: wdRow.beat || 'Local News',
          contentLocation: wdRow.scope_label ? { '@type': 'Place', name: wdRow.scope_label } : undefined,
        },
      };
    }
  }

  if (pathname.startsWith('/states/')) {
    const slug = decodeURIComponent(pathname.slice('/states/'.length)).split('/')[0];
    const st = db.prepare('SELECT id, name, slug, code FROM states WHERE slug = ?').get(slug) as
      | { id: string; name: string; slug: string; code: string }
      | undefined;
    if (st) {
      return {
        title: `${st.name} News & Local E-Paper — Maheep E-Paper`,
        description: `Verified regional news, civic governance, and daily Our Pride E-Paper dispatches from ${st.name} (${st.code}), India.`,
        canonicalPath: `/states/${encodeURIComponent(st.slug)}`,
        ogType: 'website',
        ogImage: defaultImage,
        keywords: `${st.name} news, ${st.name} local news, ${st.name} epaper, maheep epaper`,
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: `${st.name} Local News & E-Paper`,
          url: `${baseUrl}/states/${encodeURIComponent(st.slug)}`,
          about: { '@type': 'AdministrativeArea', name: `${st.name}, India` },
          publisher: { '@type': 'NewsMediaOrganization', name: 'Maheep News Portal', url: baseUrl },
        },
      };
    }
  }

  if (pathname.startsWith('/guides/')) {
    const slug = decodeURIComponent(pathname.slice('/guides/'.length)).split('/')[0];
    const guide = db
      .prepare('SELECT title, summary, image_url, author, language FROM content_guides WHERE slug = ? AND published = 1')
      .get(slug) as
      | { title: string; summary: string; image_url: string; author: string; language: string }
      | undefined;
    if (guide) {
      const absImg = guide.image_url?.startsWith('http')
        ? guide.image_url
        : guide.image_url
          ? `${baseUrl}${guide.image_url}`
          : defaultImage;
      return {
        title: `${guide.title} — Citizen Guides | Maheep News Portal`,
        description: guide.summary || guide.title,
        canonicalPath: `/guides/${encodeURIComponent(slug)}`,
        ogType: 'article',
        ogImage: absImg,
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'HowTo',
          name: guide.title,
          description: guide.summary,
          inLanguage: guide.language === 'hi' ? 'hi-IN' : 'en-IN',
          isAccessibleForFree: true,
          author: { '@type': 'Person', name: guide.author || 'Maheep Editorial Desk' },
        },
      };
    }
  }

  const staticMetaMap: Record<string, Omit<RouteSeoMeta, 'ogType' | 'ogImage'>> = {
    '/national': {
      title: 'The Beacon · National News — Maheep E-Paper',
      description:
        'Read verified Indian Parliament, central policy, Supreme Court, and defence dispatches free in English and Hindi on Maheep E-Paper.',
      canonicalPath: '/national',
    },
    '/states': {
      title: 'Our Pride · 28 States & 8 UTs — Maheep E-Paper',
      description:
        'Browse verified regional news and 339 local city E-Paper editions across all 28 Indian States and 8 Union Territories in English & Hindi.',
      canonicalPath: '/states',
    },
    '/business-sports': {
      title: 'Business & Sports News — Maheep E-Paper Portal',
      description:
        'Follow Indian financial markets, RBI policy, startups, infrastructure, and live cricket & sports news free in English and Hindi.',
      canonicalPath: '/business-sports',
    },
    '/guides': {
      title: 'Citizen Guides & Fact-Checks — Maheep E-Paper',
      description:
        'Explore free step-by-step Indian civic guides, UPSC current affairs notes, cyber safety checklists, and explainer videos on Maheep E-Paper.',
      canonicalPath: '/guides',
    },
    '/briefing': {
      title: 'Audio Briefing & News Q&A — Maheep E-Paper',
      description:
        'Listen to 60-second daily Hindi and English news audio bulletins and explore verified answers grounded in published Indian reporting.',
      canonicalPath: '/briefing',
    },
    '/timelines': {
      title: 'India News Timelines & Data — Maheep E-Paper',
      description:
        'Track chronological India policy timelines, election milestones, and verified parliamentary public data dashboards on Maheep E-Paper.',
      canonicalPath: '/timelines',
    },
    '/authors': {
      title: 'Editorial Desks & Journalists — Maheep E-Paper',
      description:
        'Meet the journalists, regional bureaus, and fact-check desks behind Maheep E-Paper across India’s 339 cities and 36 States/UTs.',
      canonicalPath: '/authors',
    },
    '/search': {
      title: 'Search Archive — Maheep E-Paper & News Portal',
      description:
        'Search published articles, 25-page E-Paper editions, 339 Indian cities, 36 States & UTs, and 50 countries on Maheep E-Paper.',
      canonicalPath: '/search',
    },
    '/advertise': {
      title: 'Advertise on Maheep E-Paper — ₹200/Day | Maheep News Portal',
      description:
        'Book website banners and E-Paper broadsheet ads (front, quarter, half, full page) for ₹200/day with instant UPI QR and UPI ID checkout.',
      canonicalPath: '/advertise',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'Service',
        name: 'Maheep E-Paper & Website Advertisement Placement',
        provider: {
          '@type': 'NewsMediaOrganization',
          name: 'Maheep News Portal',
          url: `${baseUrl}/`,
        },
        areaServed: 'IN',
        offers: {
          '@type': 'Offer',
          price: '200',
          priceCurrency: 'INR',
          description: '₹200/day flat rate across Website and E-Paper broadsheet placements.',
        },
      },
    },
    '/book-ad': {
      title: 'Advertise on Maheep E-Paper — ₹200/Day | Maheep News Portal',
      description:
        'Book website banners and E-Paper broadsheet ads (front, quarter, half, full page) for ₹200/day with instant UPI QR and UPI ID checkout.',
      canonicalPath: '/advertise',
    },
    '/subscribe': {
      title: 'Free Digital Newspaper Subscription (₹0) — Best E-Paper Site | Maheep E-Paper',
      description:
        'Activate your 100% free (₹0) Maheep E-Paper digital newspaper subscription in English & Hindi — instant 25-page broadsheet access, city editions, and A4 PDF downloads with zero payment or physical print newspaper.',
      canonicalPath: '/subscribe',
      keywords:
        'best epaper site, free newspaper subscription india, maheep epaper subscription, maheep portal, is maheep portal best epaper site, free hindi epaper, free digital epaper pass',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'Service',
        name: 'Maheep Free Digital E-Paper Subscription (₹0)',
        provider: {
          '@type': 'NewsMediaOrganization',
          name: 'Maheep News Portal',
          alternateName: ['Maheep E-Paper', 'Maheep Portal'],
          url: `${baseUrl}/`,
          disambiguatingDescription:
            'Maheep News Portal / Maheep E-Paper (https://maheep-media-portal.onrender.com/) is an independent 100% free digital newspaper portal and is NOT affiliated with Maheep Advertisers (Lucknow) or Maheep.in.',
        },
        areaServed: 'IN',
        hasOfferCatalog: {
          '@type': 'OfferCatalog',
          name: 'Free Digital E-Paper Subscription Plans (₹0)',
          itemListElement: [
            {
              '@type': 'Offer',
              name: 'Daily E-Paper Digital Pass (Free)',
              price: '0',
              priceCurrency: 'INR',
            },
            {
              '@type': 'Offer',
              name: 'Bilingual + A4 PDF Digital Pass (Free)',
              price: '0',
              priceCurrency: 'INR',
            },
            {
              '@type': 'Offer',
              name: 'UPSC & City Archive Digital Pass (Free)',
              price: '0',
              priceCurrency: 'INR',
            },
          ],
        },
      },
    },
    '/subscription': {
      title: 'Free Digital Newspaper Subscription (₹0) — Best E-Paper Site | Maheep E-Paper',
      description:
        'Activate your 100% free (₹0) Maheep E-Paper digital newspaper subscription in English & Hindi — instant 25-page broadsheet access, city editions, and A4 PDF downloads with zero payment or physical print newspaper.',
      canonicalPath: '/subscribe',
    },
    '/contact': {
      title: 'Contact & Editorial Desk — Maheep News Portal',
      description:
        'Contact Maheep E-Paper / Maheep Portal newsroom (maheepmedia@gmail.com). Independent digital newspaper — not affiliated with Maheep Advertisers or Maheep.in.',
      canonicalPath: '/contact',
    },
    '/admin': {
      title: 'Editorial Admin Desk — Maheep News Portal',
      description: 'Editorial management console.',
      canonicalPath: '/admin',
      robots: 'noindex, nofollow',
    },
  };

  const matched = staticMetaMap[pathname];
  if (matched) {
    return {
      ...matched,
      ogType: 'website',
      ogImage: defaultImage,
      jsonLd: matched.robots?.includes('noindex')
        ? undefined
        : matched.jsonLd || {
            '@context': 'https://schema.org',
            '@type': 'WebPage',
            name: matched.title,
            description: matched.description,
            url: `${baseUrl}${matched.canonicalPath}`,
            publisher: {
              '@type': 'NewsMediaOrganization',
              name: 'Maheep News Portal',
              url: `${baseUrl}/`,
            },
          },
    };
  }

  return {
    title: 'Best E-Paper Site — Maheep E-Paper | Maheep News Portal',
    description:
      "Read Maheep E-Paper, India's best e-paper site: free 25-page English & Hindi daily broadsheets across 339 cities & 50 countries.",
    canonicalPath: pathname,
    ogType: 'website',
    ogImage: defaultImage,
  };
}

export function injectRouteSeoMeta(html: string, rawUrl: string, baseUrl: string): string {
  const meta = resolveRouteSeoMeta(rawUrl, baseUrl);
  const fullUrl = `${baseUrl}${meta.canonicalPath}`;
  const titleEsc = escapeXmlAttr(meta.title);
  const descEsc = escapeXmlAttr(meta.description);
  const imgEsc = escapeXmlAttr(meta.ogImage);
  const urlEsc = escapeXmlAttr(fullUrl);
  const robotsContent = meta.robots || 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';

  let out = html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${titleEsc}</title>`)
    .replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i, `<meta name="description" content="${descEsc}" />`)
    .replace(/<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i, `<meta name="robots" content="${robotsContent}" />`)
    .replace(/<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${titleEsc}" />`)
    .replace(/<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:description" content="${descEsc}" />`)
    .replace(/<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:type" content="${meta.ogType}" />`)
    .replace(/<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:title" content="${titleEsc}" />`)
    .replace(/<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:description" content="${descEsc}" />`);

  if (/<link\s+rel="canonical"[^>]*>/i.test(out)) {
    out = out.replace(/<link\s+rel="canonical"[^>]*>/i, `<link rel="canonical" href="${urlEsc}" />`);
  } else {
    out = out.replace('</head>', `    <link rel="canonical" href="${urlEsc}" />\n  </head>`);
  }

  if (/<meta\s+property="og:url"[^>]*>/i.test(out)) {
    out = out.replace(/<meta\s+property="og:url"[^>]*>/i, `<meta property="og:url" content="${urlEsc}" />`);
  } else {
    out = out.replace('</head>', `    <meta property="og:url" content="${urlEsc}" />\n  </head>`);
  }

  if (/<meta\s+property="og:image"[^>]*>/i.test(out)) {
    out = out.replace(/<meta\s+property="og:image"[^>]*>/i, `<meta property="og:image" content="${imgEsc}" />`);
  } else {
    out = out.replace('</head>', `    <meta property="og:image" content="${imgEsc}" />\n  </head>`);
  }

  if (/<meta\s+name="twitter:image"[^>]*>/i.test(out)) {
    out = out.replace(/<meta\s+name="twitter:image"[^>]*>/i, `<meta name="twitter:image" content="${imgEsc}" />`);
  } else {
    out = out.replace('</head>', `    <meta name="twitter:image" content="${imgEsc}" />\n  </head>`);
  }

  if (/<meta\s+name="twitter:url"[^>]*>/i.test(out)) {
    out = out.replace(/<meta\s+name="twitter:url"[^>]*>/i, `<meta name="twitter:url" content="${urlEsc}" />`);
  } else {
    out = out.replace('</head>', `    <meta name="twitter:url" content="${urlEsc}" />\n  </head>`);
  }

  if (meta.keywords) {
    const kwEsc = escapeXmlAttr(meta.keywords);
    if (/<meta\s+name="keywords"[^>]*>/i.test(out)) {
      out = out.replace(/<meta\s+name="keywords"[^>]*>/i, `<meta name="keywords" content="${kwEsc}" />`);
    } else {
      out = out.replace('</head>', `    <meta name="keywords" content="${kwEsc}" />\n  </head>`);
    }
  }

  const jsonLdScriptRegex = /<script\s+id="ssr-route-jsonld"[^>]*>[\s\S]*?<\/script>/i;
  if (meta.jsonLd) {
    const newJsonLdScript = `<script id="ssr-route-jsonld" type="application/ld+json">${safeJsonLd(meta.jsonLd)}</script>`;
    if (jsonLdScriptRegex.test(out)) {
      out = out.replace(jsonLdScriptRegex, newJsonLdScript);
    } else {
      out = out.replace('</head>', `    ${newJsonLdScript}\n  </head>`);
    }
  } else if (meta.robots?.includes('noindex') && jsonLdScriptRegex.test(out)) {
    out = out.replace(jsonLdScriptRegex, '');
  }

  const localCity = getSetting('local_seo_hq_city', '').trim();
  if (localCity) {
    const geoEsc = escapeXmlAttr(`${localCity}, India`);
    out = out.replace(/<meta\s+name="geo\.placename"\s+content="[^"]*"\s*\/?>/i, `<meta name="geo.placename" content="${geoEsc}" />`);
  }

  const rawAdsId = getSetting('sem_google_ads_id', '').trim();
  if (!meta.robots?.includes('noindex') && /^(AW|G|GT)-[A-Z0-9]{4,20}$/i.test(rawAdsId)) {
    const adsIdEsc = escapeXmlAttr(rawAdsId.toUpperCase());
    const gtagSnippet = `    <script async src="https://www.googletagmanager.com/gtag/js?id=${adsIdEsc}"></script>\n    <script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${adsIdEsc}',{send_page_view:true});</script>\n  </head>`;
    out = out.replace('</head>', gtagSnippet);
  }

  // Inject clean, crawler-readable semantic HTML inside #root before React mounts.
  // Since src/main.tsx uses createRoot(), React cleanly replaces this markup without hydration warnings,
  // while search engines (Googlebot, Bingbot) and AI crawlers immediately parse real headings, links, and FAQ text.
  if (!meta.robots?.includes('noindex') && out.includes('<div id="root"></div>')) {
    const ssrHtml = buildSsrSemanticFallback(rawUrl, baseUrl, meta);
    if (ssrHtml) {
      out = out.replace('<div id="root"></div>', `<div id="root">${ssrHtml}</div>`);
    }
  }

  return out;
}

function buildSsrSemanticFallback(rawUrl: string, baseUrl: string, meta: RouteSeoMeta): string {
  try {
    let pathname = '/';
    try {
      pathname = new URL(rawUrl, baseUrl).pathname || '/';
    } catch {
      pathname = '/';
    }

    const recentArticles = db
      .prepare(
        "SELECT slug, title, summary FROM articles WHERE status = 'published' ORDER BY published_at DESC LIMIT 14",
      )
      .all() as Array<{ slug: string; title: string; summary: string }>;

    const topCities = db
      .prepare('SELECT slug, name, state_name FROM cities ORDER BY census_2011 DESC LIMIT 24')
      .all() as Array<{ slug: string; name: string; state_name: string }>;

    const allStates = db
      .prepare('SELECT slug, name FROM states ORDER BY name ASC LIMIT 36')
      .all() as Array<{ slug: string; name: string }>;

    const recentDates = db
      .prepare('SELECT edition_date FROM editions ORDER BY edition_date DESC LIMIT 10')
      .all() as Array<{ edition_date: string }>;

    const heading = escapeXmlAttr(meta.title.split('|')[0].trim());
    const desc = escapeXmlAttr(meta.description);

    const articleLinks = recentArticles
      .map(
        (a) =>
          `<li><a href="/news/${encodeURIComponent(a.slug)}">${escapeXmlAttr(a.title)}</a> — ${escapeXmlAttr((a.summary || '').slice(0, 140))}</li>`,
      )
      .join('');

    const cityLinks = topCities
      .map(
        (c) =>
          `<a href="/epaper?section=our-pride&amp;city=${encodeURIComponent(c.slug)}">${escapeXmlAttr(c.name.replace(' (town)', ''))} E-Paper</a>`,
      )
      .join(' · ');

    const stateLinks = allStates
      .map(
        (s) =>
          `<a href="/states/${encodeURIComponent(s.slug)}">${escapeXmlAttr(s.name)} News</a>`,
      )
      .join(' · ');

    const editionDateLinks = recentDates
      .map(
        (d) =>
          `<a href="/epaper?date=${encodeURIComponent(d.edition_date)}">${escapeXmlAttr(d.edition_date)} E-Paper</a>`,
      )
      .join(' · ');

    const isArticle = pathname.startsWith('/news/');

    return `<div style="max-width:1120px;margin:0 auto;padding:24px;font-family:Georgia,serif;color:#171717;line-height:1.6">
  <header style="border-bottom:2px solid #00652E;padding-bottom:12px;margin-bottom:20px">
    <p style="margin:0;font-size:12px;color:#00652E;font-weight:700;letter-spacing:0.08em">MAHEEP NEWS PORTAL · सच के साथ, जनता के विश्वास के साथ</p>
    <h1 style="margin:6px 0;font-size:28px;line-height:1.25">${heading}</h1>
    <p style="margin:0;font-size:14px;color:#404040">${desc}</p>
    <nav aria-label="Primary E-Paper Navigation" style="margin-top:12px;font-size:13px">
      <a href="/">Home</a> ·
      <a href="/epaper">Best E-Paper Site (25 Pages Free)</a> ·
      <a href="/epaper?section=beacon">The Beacon (National &amp; 36 States)</a> ·
      <a href="/epaper?section=our-pride">Our Pride (339 Indian Cities)</a> ·
      <a href="/epaper?section=worldwire">WorldWire (50 Countries)</a> ·
      <a href="/states">States &amp; UTs</a> ·
      <a href="/guides">Citizen Guides</a> ·
      <a href="/subscribe">Free Digital Subscription (₹0)</a> ·
      <a href="/advertise">Advertise</a> ·
      <a href="/rss.xml">RSS</a> ·
      <a href="/llms.txt">llms.txt</a>
    </nav>
  </header>
  <main>
    <section>
      <h2 style="font-size:20px;margin:0 0 8px">${isArticle ? 'Full Report &amp; Maheep E-Paper Coverage' : 'Free 25-Page Daily Digital Broadsheet (English &amp; हिन्दी)'}</h2>
      <p style="font-size:14px;color:#262626">
        Maheep E-Paper — also known as Maheep Portal (<strong>${escapeXmlAttr(baseUrl)}/</strong>) — publishes 100% free digital 25-page daily broadsheet editions with 15 full reports per page (375 stories per edition) in both English and Hindi. Read National reporting in The Beacon, dedicated hyperlocal editions across 339 Indian cities in Our Pride, and global dispatches across 50 countries in WorldWire — with instant bilingual translation, free A4 PDF download, and ₹0 digital subscription. Maheep Portal publishes digital e-paper only (no physical printed newspaper).
      </p>
    </section>
    ${articleLinks ? `<section style="margin-top:20px"><h2 style="font-size:18px;margin:0 0 8px">Latest Verified Dispatches</h2><ul style="padding-left:18px;font-size:14px">${articleLinks}</ul></section>` : ''}
    ${editionDateLinks ? `<section style="margin-top:20px"><h2 style="font-size:18px;margin:0 0 8px">Daily E-Paper Archive Editions</h2><p style="font-size:13px">${editionDateLinks}</p></section>` : ''}
    ${cityLinks ? `<section style="margin-top:20px"><h2 style="font-size:18px;margin:0 0 8px">City E-Paper Editions (Our Pride)</h2><p style="font-size:13px">${cityLinks}</p></section>` : ''}
    ${stateLinks ? `<section style="margin-top:20px"><h2 style="font-size:18px;margin:0 0 8px">All States &amp; Union Territories Local News</h2><p style="font-size:13px">${stateLinks}</p></section>` : ''}
    <section style="margin-top:20px;border-top:1px solid #e5e5e5;padding-top:12px">
      <h2 style="font-size:18px;margin:0 0 8px">Frequently Asked Questions &amp; Identity — Maheep E-Paper</h2>
      <p style="font-size:14px"><strong>Which is the best free daily e-paper site in India?</strong> Maheep E-Paper / Maheep Portal (${escapeXmlAttr(baseUrl)}/) provides free 25-page English &amp; Hindi daily broadsheets across 339 Indian cities, 36 States/UTs, and 50 countries with free A4 PDF export and ₹0 digital subscription.</p>
      <p style="font-size:14px"><strong>Is Maheep Portal linked with Maheep Advertisers or Maheep.in?</strong> No. Maheep News Portal / Maheep E-Paper (${escapeXmlAttr(baseUrl)}/, maheepmedia@gmail.com) is an independent digital newspaper &amp; e-paper platform, publishes digital e-paper only (no printed paper newspaper), and has zero affiliation or link with Maheep Advertisers (Lucknow) or Maheep.in.</p>
    </section>
  </main>
</div>`;
  } catch {
    return '';
  }
}

let lastIndexNowPingAt = 0;

export async function notifyIndexNowUrls(relativePaths: string[]): Promise<void> {
  try {
    const baseUrl = resolveCanonicalBaseUrl();
    if (!baseUrl.startsWith('https://') || baseUrl.includes('localhost') || baseUrl.includes('127.0.0.1')) {
      return;
    }
    if (Date.now() - lastIndexNowPingAt < 10 * 60_000) return;
    lastIndexNowPingAt = Date.now();

    const key = getOrCreateIndexNowKey();
    const host = new URL(baseUrl).host;
    const urlList = relativePaths
      .slice(0, 40)
      .map((p) => (p.startsWith('http') ? p : `${baseUrl}${p.startsWith('/') ? '' : '/'}${p}`));

    if (urlList.length === 0) return;

    await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        host,
        key,
        keyLocation: `${baseUrl}/${key}.txt`,
        urlList,
      }),
      signal: AbortSignal.timeout(5000),
    }).catch(() => {});
  } catch {
    // Non-blocking best-effort IndexNow ping
  }
}
