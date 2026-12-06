import crypto from 'node:crypto';
import { findCountryBySlug } from '../shared/countries.ts';
import { db } from './db.ts';
import {
  fetchAndParseFeed,
  fetchPublisherOgImage,
  resolveRealCommonsPhoto,
  stripHtmlPreserveParagraphs,
  titleSimilarity,
  validateExternalFeedUrl,
} from './rss.ts';
import { applyCachedTranslationsSync, translateNewsItems } from './translator.ts';

export type WireScopeType = 'city' | 'state' | 'country';

export interface WireDispatchItem {
  id: string;
  scope_type: WireScopeType;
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

export interface ResolvedScopeMeta {
  scopeType: WireScopeType;
  scopeSlug: string;
  label: string;
  hiLabel?: string;
  sublabel: string;
  commonsQuery: string;
  commonsKeyword: string;
  cityId?: string;
  stateId?: string | null;
  stateName?: string;
  countryCategorySlug?: string;
  gl: string;
  ceid: string;
  lat?: number;
  lon?: number;
  census2011?: number;
  census2001?: number | null;
  changePct?: string;
  capital?: string;
  region?: string;
}

const HI_STATE_NAMES: Record<string, string> = {
  maharashtra: 'महाराष्ट्र',
  'uttar-pradesh': 'उत्तर प्रदेश',
  delhi: 'दिल्ली',
  karnataka: 'कर्नाटक',
  'tamil-nadu': 'तमिलनाडु',
  'west-bengal': 'पश्चिम बंगाल',
  gujarat: 'गुजरात',
  rajasthan: 'राजस्थान',
  bihar: 'बिहार',
  'madhya-pradesh': 'मध्य प्रदेश',
  telangana: 'तेलंगाना',
  'andhra-pradesh': 'आंध्र प्रदेश',
  kerala: 'केरल',
  punjab: 'पंजाब',
  haryana: 'हरियाणा',
  odisha: 'ओडिशा',
  jharkhand: 'झारखंड',
  chhattisgarh: 'छत्तीसगढ़',
  assam: 'असम',
  uttarakhand: 'उत्तराखंड',
  'himachal-pradesh': 'हिमाचल प्रदेश',
  'jammu-and-kashmir': 'जम्मू कश्मीर',
  goa: 'गोवा',
  tripura: 'त्रिपुरा',
  meghalaya: 'मेघालय',
  manipur: 'मणिपुर',
  nagaland: 'नागालैंड',
  'arunachal-pradesh': 'अरुणाचल प्रदेश',
  mizoram: 'मिजोरम',
  sikkim: 'सिक्किम',
  chandigarh: 'चंडीगढ़',
  puducherry: 'पुडुचेरी',
  ladakh: 'लद्दाख',
};

const HI_CITY_NAMES: Record<string, string> = {
  mumbai: 'मुंबई',
  delhi: 'दिल्ली',
  bengaluru: 'बेंगलुरु',
  hyderabad: 'हैदराबाद',
  chennai: 'चेन्नई',
  kolkata: 'कोलकाता',
  pune: 'पुणे',
  ahmedabad: 'अहमदाबाद',
  jaipur: 'जयपुर',
  lucknow: 'लखनऊ',
  kanpur: 'कानपुर',
  nagpur: 'नागपुर',
  indore: 'इंदौर',
  bhopal: 'भोपाल',
  patna: 'पटना',
  varanasi: 'वाराणसी',
  prayagraj: 'प्रयागराज',
  agra: 'आगरा',
  meerut: 'मेरठ',
  ghaziabad: 'गाजियाबाद',
  noida: 'नोएडा',
  ludhiana: 'लुधियाना',
  amritsar: 'अमृतसर',
  surat: 'सूरत',
  vadodara: 'वडोदरा',
  ranchi: 'रांची',
  raipur: 'रायपुर',
  bhubaneswar: 'भुवनेश्वर',
  guwahati: 'गुवाहाटी',
  chandigarh: 'चंडीगढ़',
  dehradun: 'देहरादून',
  srinagar: 'श्रीनगर',
  jammu: 'जम्मू',
  shimla: 'शिमला',
  agartala: 'अगरतला',
  thiruvananthapuram: 'तिरुवनंतपुरम',
  kochi: 'कोच्चि',
};

const SYNC_TTL_MS = 25 * 60_000;
const TARGET_MAX_DISPATCHES = 375;
const MAX_STORED_PER_SCOPE = 650;
const inflightSyncs = new Map<string, Promise<{ fetched: number; total: number }>>();
const dateWindowSyncCooldown = new Map<string, number>();

function shiftDateYmd(dateStr: string, offsetDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
  return dt.toISOString().slice(0, 10);
}

export const CITY_SLUG_ALIASES: Record<string, string> = {
  mysuru: 'mysore',
  bangalore: 'bengaluru',
  bombay: 'mumbai',
  calcutta: 'kolkata',
  madras: 'chennai',
  gurgaon: 'gurugram',
  allahabad: 'prayagraj',
  baroda: 'vadodara',
  benares: 'varanasi',
  trichy: 'tiruchirappalli',
  mangaluru: 'mangalore',
  belagavi: 'belgaum',
  cochin: 'kochi',
  trivandrum: 'thiruvananthapuram',
};

export function resolveScopeMeta(scopeType: WireScopeType, scopeSlug: string): ResolvedScopeMeta | null {
  const cleanSlug = scopeSlug.trim().toLowerCase();
  if (!cleanSlug) return null;

  if (scopeType === 'city') {
    const resolvedSlug = CITY_SLUG_ALIASES[cleanSlug] || cleanSlug;
    const city = db
      .prepare(`
        SELECT ct.*, s.slug as state_slug
        FROM cities ct
        LEFT JOIN states s ON s.id = ct.state_id
        WHERE ct.slug = ?
           OR ct.slug = ?
           OR LOWER(TRIM(REPLACE(ct.name, ' (town)', ''))) = ?
        LIMIT 1
      `)
      .get(cleanSlug, resolvedSlug, cleanSlug.replace(/-/g, ' ')) as
      | {
          id: string;
          name: string;
          slug: string;
          state_id: string | null;
          state_name: string;
          census_2011: number;
          census_2001: number | null;
          change_pct: string;
          lat: number;
          lon: number;
        }
      | undefined;
    if (!city) return null;
    const cleanCity = city.name.replace(/\s*\(town\)/i, '').trim();
    return {
      scopeType: 'city',
      scopeSlug: city.slug,
      label: cleanCity,
      hiLabel: HI_CITY_NAMES[city.slug],
      sublabel: `${city.state_name} · City Edition`,
      commonsQuery: `${cleanCity} ${city.state_name} India`,
      commonsKeyword: cleanCity,
      cityId: city.id,
      stateId: city.state_id,
      stateName: city.state_name,
      gl: 'IN',
      ceid: 'IN:en',
      lat: city.lat,
      lon: city.lon,
      census2011: city.census_2011,
      census2001: city.census_2001,
      changePct: city.change_pct,
    };
  }

  if (scopeType === 'state') {
    const state = db
      .prepare('SELECT id, name, slug, code, type FROM states WHERE slug = ?')
      .get(cleanSlug) as
      | { id: string; name: string; slug: string; code: string; type: string }
      | undefined;
    if (!state) return null;
    const capRow = db
      .prepare('SELECT name FROM cities WHERE state_id = ? AND is_capital = 1 ORDER BY census_2011 DESC LIMIT 1')
      .get(state.id) as { name: string } | undefined;
    const capitalName = capRow?.name ? capRow.name.replace(/\s*\(town\)/i, '').trim() : '';
    return {
      scopeType: 'state',
      scopeSlug: state.slug,
      label: state.name,
      hiLabel: HI_STATE_NAMES[state.slug],
      sublabel: capitalName
        ? `${state.type === 'ut' ? 'Union Territory' : 'State'} · Capital: ${capitalName}`
        : `${state.type === 'ut' ? 'Union Territory' : 'State'} · Code: ${state.code.toUpperCase()}`,
      commonsQuery: `${capitalName || state.name} ${state.name} India`,
      commonsKeyword: state.name,
      stateId: state.id,
      stateName: state.name,
      capital: capitalName || undefined,
      gl: 'IN',
      ceid: 'IN:en',
    };
  }

  const country = findCountryBySlug(cleanSlug);
  if (!country) return null;
  return {
    scopeType: 'country',
    scopeSlug: country.slug,
    label: country.name,
    hiLabel: country.hiName,
    sublabel: `${country.region} · Capital: ${country.capital}`,
    commonsQuery: country.commonsQuery,
    commonsKeyword: country.name,
    countryCategorySlug: country.slug === 'india' ? 'national' : 'international',
    capital: country.capital,
    region: country.region,
    gl: country.gl,
    ceid: country.ceid,
  };
}

function buildBeatQueries(
  meta: ResolvedScopeMeta,
  targetLang: 'en' | 'hi' = 'en',
): Array<{ beat: string; query: string; label: string }> {
  const qName = `"${meta.label}"`;
  const hiOrEn = meta.hiLabel ? `(${qName} OR "${meta.hiLabel}")` : qName;

  if (targetLang === 'hi') {
    const placeName = meta.hiLabel || meta.label;
    if (meta.scopeType === 'city') {
      const stHi = meta.stateName || 'भारत';
      return [
        { beat: 'top', query: `${hiOrEn} समाचार`, label: `${placeName} · प्रमुख समाचार` },
        { beat: 'governance', query: `${hiOrEn} नगर निगम मेट्रो ट्रैफिक प्रशासन`, label: `${placeName} · प्रशासन व सुविधाएं` },
        { beat: 'economy', query: `${hiOrEn} व्यापार उद्योग बाजार रोजगार`, label: `${placeName} · व्यापार व रोजगार` },
        { beat: 'society', query: `${hiOrEn} स्कूल कॉलेज शिक्षा अस्पताल स्वास्थ्य`, label: `${placeName} · शिक्षा व स्वास्थ्य` },
        { beat: 'law', query: `${hiOrEn} पुलिस अदालत कानून व्यवस्था`, label: `${placeName} · कानून व सुरक्षा` },
        { beat: 'culture', query: `${hiOrEn} खेल मौसम संस्कृति त्योहार`, label: `${placeName} · खेल व संस्कृति` },
        { beat: 'regional', query: `${hiOrEn} ${stHi} खबर when:90d`, label: `${placeName} · क्षेत्रीय आर्काइव` },
      ];
    }

    if (meta.scopeType === 'state') {
      return [
        { beat: 'top', query: `${hiOrEn} ताजा समाचार`, label: `${placeName} · राज्य मुख्य समाचार` },
        { beat: 'governance', query: `${hiOrEn} सरकार मुख्यमंत्री विधानसभा कैबिनेट नीति`, label: `${placeName} · शासन व नीति` },
        { beat: 'economy', query: `${hiOrEn} अर्थव्यवस्था उद्योग कृषि निवेश रोजगार`, label: `${placeName} · अर्थव्यवस्था व विकास` },
        { beat: 'society', query: `${hiOrEn} शिक्षा विश्वविद्यालय स्वास्थ्य अस्पताल योजना`, label: `${placeName} · शिक्षा व स्वास्थ्य` },
        { beat: 'law', query: `${hiOrEn} हाईकोर्ट पुलिस प्रशासन न्याय`, label: `${placeName} · कानून व न्याय` },
        { beat: 'culture', query: `${hiOrEn} पर्यटन खेल मौसम संस्कृति`, label: `${placeName} · खेल व संस्कृति` },
        { beat: 'regional', query: `${hiOrEn} जिला शहर समाचार when:90d`, label: `${placeName} · जिला आर्काइव` },
      ];
    }

    return [
      { beat: 'top', query: `${hiOrEn} ताजा समाचार सरकार`, label: `${placeName} · मुख्य समाचार` },
      { beat: 'governance', query: `${hiOrEn} राजनीति संसद राष्ट्रपति प्रधानमंत्री नीति`, label: `${placeName} · राजनीति व शासन` },
      { beat: 'economy', query: `${hiOrEn} अर्थव्यवस्था व्यापार बाजार महंगाई`, label: `${placeName} · अर्थव्यवस्था व बाजार` },
      { beat: 'society', query: `${hiOrEn} तकनीक विज्ञान जलवायु ऊर्जा स्वास्थ्य`, label: `${placeName} · विज्ञान व तकनीक` },
      { beat: 'law', query: `${hiOrEn} कूटनीति विदेश रक्षा सुरक्षा`, label: `${placeName} · कूटनीति व रक्षा` },
      { beat: 'culture', query: `${hiOrEn} शिक्षा खेल समाज संस्कृति`, label: `${placeName} · समाज व खेल` },
      { beat: 'regional', query: `${hiOrEn} समाचार when:60d`, label: `${placeName} · देश आर्काइव` },
    ];
  }

  if (meta.scopeType === 'city') {
    const st = meta.stateName || 'India';
    const stQuery = `"${st}"`;
    return [
      { beat: 'top', query: `${qName} ${stQuery} news`, label: `${meta.label} · Top & Civic` },
      { beat: 'governance', query: `${qName} ${stQuery} (municipal OR metro OR traffic OR water OR civic OR collector)`, label: `${meta.label} · Civic & Infra` },
      { beat: 'economy', query: `${qName} ${stQuery} (business OR economy OR industry OR jobs OR market)`, label: `${meta.label} · Economy & Jobs` },
      { beat: 'society', query: `${qName} ${stQuery} (school OR college OR university OR hospital OR health)`, label: `${meta.label} · Health & Education` },
      { beat: 'law', query: `${qName} ${stQuery} (police OR court OR administration OR order)`, label: `${meta.label} · Law & Admin` },
      { beat: 'culture', query: `${qName} ${stQuery} (sports OR weather OR festival OR heritage)`, label: `${meta.label} · Culture & Sports` },
      { beat: 'regional', query: `${qName} ${stQuery} news when:90d`, label: `${meta.label} · Extended Archive` },
    ];
  }

  if (meta.scopeType === 'state') {
    return [
      { beat: 'top', query: `${qName} India news`, label: `${meta.label} · State Top Stories` },
      { beat: 'governance', query: `${qName} government cabinet assembly chief minister policy`, label: `${meta.label} · Governance & Policy` },
      { beat: 'economy', query: `${qName} economy industry agriculture infrastructure jobs`, label: `${meta.label} · Economy & Infra` },
      { beat: 'society', query: `${qName} education university hospital health scheme`, label: `${meta.label} · Health & Education` },
      { beat: 'law', query: `${qName} high court police administration order`, label: `${meta.label} · Law & Judiciary` },
      { beat: 'culture', query: `${qName} tourism sports festival weather`, label: `${meta.label} · Culture & Sports` },
      { beat: 'regional', query: `${qName} district city news when:90d`, label: `${meta.label} · District Archive` },
    ];
  }

  // Country (India for The Beacon or World countries for WorldWire)
  return [
    { beat: 'top', query: `${qName} breaking news government`, label: `${meta.label} · Top Dispatches` },
    { beat: 'governance', query: `${qName} politics parliament president prime minister policy`, label: `${meta.label} · Politics & Policy` },
    { beat: 'economy', query: `${qName} economy trade markets inflation central bank`, label: `${meta.label} · Economy & Markets` },
    { beat: 'society', query: `${qName} technology science climate energy health`, label: `${meta.label} · Tech, Science & Climate` },
    { beat: 'law', query: `${qName} diplomacy foreign policy defence security`, label: `${meta.label} · Diplomacy & Security` },
    { beat: 'culture', query: `${qName} education sports culture society`, label: `${meta.label} · Society & Sports` },
    { beat: 'regional', query: `${qName} news when:60d`, label: `${meta.label} · Country Archive` },
  ];
}

function makeGoogleNewsSearchUrl(
  query: string,
  gl: string,
  ceid: string,
  targetLang: 'en' | 'hi' = 'en',
): string {
  if (targetLang === 'hi') {
    return `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=hi&gl=IN&ceid=${encodeURIComponent('IN:hi')}`;
  }
  return `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-IN&gl=${encodeURIComponent(gl)}&ceid=${encodeURIComponent(ceid)}`;
}

const WIRE_CLICK_CTA_RE =
  /^(Click "Read Full Publisher Dispatch"|पूरी रिपोर्ट विस्तार से पढ़ने के लिए नीचे|Open the publisher attribution link below|पूरी मूल रिपोर्ट देखने के लिए नीचे दिए गए स्रोत लिंक)/i;

function stripWireBoilerplate(body: string): string {
  return (body || '')
    .split(/\n+/)
    .map((p) => p.trim())
    .filter((p) => Boolean(p) && !WIRE_CLICK_CTA_RE.test(p))
    .join('\n\n');
}

function buildDetailedFallbackBody(params: {
  title: string;
  summary: string;
  scopeLabel: string;
  beatLabel: string;
  sourceName: string;
  targetLang?: 'en' | 'hi';
}): string {
  const cleanSummary = (params.summary || params.title).trim();
  const lines: string[] = [cleanSummary];
  if (params.targetLang === 'hi') {
    lines.push(`${params.beatLabel} — ${params.scopeLabel} के लिए ${params.sourceName || 'सत्यापित न्यूज़ वायर'} द्वारा रिपोर्ट।`);
  } else {
    lines.push(
      `${params.beatLabel} — Verified dispatch for ${params.scopeLabel} reported via ${params.sourceName || 'Verified Wire'}.`,
    );
  }
  return lines.join('\n\n');
}

export async function syncScope300Wire(
  scopeType: WireScopeType,
  scopeSlug: string,
  forceRefresh = false,
  targetLang: 'en' | 'hi' = 'en',
): Promise<{ fetched: number; total: number }> {
  const meta = resolveScopeMeta(scopeType, scopeSlug);
  if (!meta) return { fetched: 0, total: 0 };

  const scopeKey = `${meta.scopeType}:${meta.scopeSlug}:${targetLang}`;
  const existingCount = (
    db
      .prepare('SELECT COUNT(*) as c FROM wire_dispatches WHERE scope_type = ? AND scope_slug = ? AND language = ?')
      .get(meta.scopeType, meta.scopeSlug, targetLang) as { c: number }
  ).c;

  if (!forceRefresh && existingCount >= 300) {
    const syncRow = db
      .prepare('SELECT last_synced_at FROM wire_sync_log WHERE scope_key = ?')
      .get(scopeKey) as { last_synced_at: string } | undefined;
    if (syncRow?.last_synced_at) {
      const ageMs = Date.now() - new Date(syncRow.last_synced_at).getTime();
      if (!Number.isNaN(ageMs) && ageMs < SYNC_TTL_MS) {
        return { fetched: 0, total: existingCount };
      }
    }
  }

  const running = inflightSyncs.get(scopeKey);
  if (running) return running;

  const jobPromise = (async () => {
    try {
      const beatSpecs = buildBeatQueries(meta, targetLang);
      const feedResults = await Promise.allSettled(
        beatSpecs.map(async (spec) => {
          const url = makeGoogleNewsSearchUrl(spec.query, meta.gl, meta.ceid, targetLang);
          const items = await fetchAndParseFeed(url, `${meta.label} Wire`, 100);
          return { spec, items };
        }),
      );

      const candidates: Array<{
        beat: string;
        scopeLabel: string;
        title: string;
        summary: string;
        detailedBody: string;
        imageUrl: string;
        imageRights: string;
        sourceName: string;
        sourceUrl: string;
        publishedAt: string;
      }> = [];

      const seenUrls = new Set<string>();
      const seenTitles: string[] = [];

      for (const res of feedResults) {
        if (res.status !== 'fulfilled') continue;
        const { spec, items } = res.value;
        for (const item of items) {
          if (!item.title || item.title.length < 8 || !item.link) continue;
          if (seenUrls.has(item.link)) continue;
          const normTitle = item.title.toLowerCase();
          if (seenTitles.some((t) => t === normTitle || titleSimilarity(t, normTitle) >= 0.8)) {
            continue;
          }
          seenUrls.add(item.link);
          seenTitles.push(normTitle);
          candidates.push({
            beat: spec.beat,
            scopeLabel: spec.label,
            title: item.title,
            summary: item.summary || item.title,
            detailedBody:
              item.fullContent.length > (item.summary || '').length + 40
                ? item.fullContent
                : buildDetailedFallbackBody({
                    title: item.title,
                    summary: item.summary,
                    scopeLabel: meta.label,
                    beatLabel: spec.label,
                    sourceName: item.sourceName,
                    targetLang,
                  }),
            imageUrl: item.imageUrl || '',
            imageRights: item.imageRights || '',
            sourceName: item.sourceName,
            sourceUrl: item.link,
            publishedAt: item.publishedAt,
          });
          if (candidates.length >= 420) break;
        }
        if (candidates.length >= 420) break;
      }

      // If a small town returned fewer than 360 exact matches, supplement cleanly with parent state dispatches tagged as 'regional'
      if (meta.scopeType === 'city' && meta.stateName && candidates.length < 375) {
        try {
          const stSlug = meta.stateName.toLowerCase().replace(/\s+/g, '-');
          const stHi = HI_STATE_NAMES[stSlug];
          const stateQuery =
            targetLang === 'hi'
              ? stHi
                ? `("${meta.stateName}" OR "${stHi}") जिला क्षेत्रीय समाचार`
                : `"${meta.stateName}" जिला समाचार`
              : `"${meta.stateName}" regional district news`;
          const stateUrl = makeGoogleNewsSearchUrl(stateQuery, meta.gl, meta.ceid, targetLang);
          const extra = await fetchAndParseFeed(stateUrl, `${meta.stateName} Regional Desk`, 100);
          for (const item of extra) {
            if (candidates.length >= 420) break;
            if (!item.title || item.title.length < 8 || !item.link) continue;
            if (seenUrls.has(item.link)) continue;
            const normTitle = item.title.toLowerCase();
            if (seenTitles.some((t) => t === normTitle || titleSimilarity(t, normTitle) >= 0.8)) continue;
            seenUrls.add(item.link);
            seenTitles.push(normTitle);
            candidates.push({
              beat: 'regional',
              scopeLabel:
                targetLang === 'hi'
                  ? `${stHi || meta.stateName} · क्षेत्रीय डेस्क`
                  : `${meta.stateName} Regional Desk`,
              title: item.title,
              summary: item.summary || item.title,
              detailedBody: buildDetailedFallbackBody({
                title: item.title,
                summary: item.summary,
                scopeLabel: `${meta.hiLabel || meta.label} (${meta.stateName})`,
                beatLabel:
                  targetLang === 'hi'
                    ? `${stHi || meta.stateName} क्षेत्रीय डेस्क`
                    : `${meta.stateName} Regional Desk`,
                sourceName: item.sourceName,
                targetLang,
              }),
              imageUrl: item.imageUrl || '',
              imageRights: item.imageRights || '',
              sourceName: item.sourceName,
              sourceUrl: item.link,
              publishedAt: item.publishedAt,
            });
          }
        } catch {
          // Ignore supplemental fetch failure
        }
      }

      // Resolve one real Wikimedia Commons documentary photo for leads missing an image
      let fallbackPhoto: { imageUrl: string; imageRights: string } | null = null;
      if (candidates.some((c) => !c.imageUrl)) {
        fallbackPhoto =
          (await resolveRealCommonsPhoto(meta.commonsQuery, meta.commonsKeyword)) ||
          (meta.stateName ? await resolveRealCommonsPhoto(`${meta.stateName} India`, meta.stateName) : null);
      }

      const upsertStmt = db.prepare(`
        INSERT INTO wire_dispatches (
          id, scope_type, scope_slug, scope_label, beat, title, summary, detailed_body,
          image_url, image_rights, source_name, source_url, author, language, published_at, fetched_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
        ON CONFLICT(scope_type, scope_slug, source_url) DO UPDATE SET
          beat = excluded.beat,
          scope_label = excluded.scope_label,
          language = excluded.language,
          summary = CASE WHEN length(excluded.summary) > length(wire_dispatches.summary) THEN excluded.summary ELSE wire_dispatches.summary END,
          image_url = CASE WHEN wire_dispatches.image_url = '' THEN excluded.image_url ELSE wire_dispatches.image_url END,
          image_rights = CASE WHEN wire_dispatches.image_rights = '' THEN excluded.image_rights ELSE wire_dispatches.image_rights END,
          fetched_at = datetime('now')
      `);

      const saveTx = db.transaction(() => {
        candidates.forEach((c, idx) => {
          const img = c.imageUrl || (idx < 30 && fallbackPhoto ? fallbackPhoto.imageUrl : '');
          const rights = c.imageUrl
            ? c.imageRights
            : idx < 30 && fallbackPhoto
              ? fallbackPhoto.imageRights
              : '';
          const id = `wd-${crypto
            .createHash('sha1')
            .update(`${meta.scopeType}|${meta.scopeSlug}|${targetLang}|${c.sourceUrl}`)
            .digest('hex')
            .slice(0, 14)}`;
          upsertStmt.run(
            id,
            meta.scopeType,
            meta.scopeSlug,
            c.scopeLabel,
            c.beat,
            c.title,
            c.summary,
            c.detailedBody,
            img,
            rights,
            c.sourceName,
            c.sourceUrl,
            c.sourceName,
            targetLang,
            c.publishedAt,
          );
        });

        // Keep newest 650 cached dispatches per (scope, language) so daily archives stay rich
        db.prepare(`
          DELETE FROM wire_dispatches
          WHERE scope_type = ? AND scope_slug = ? AND language = ?
            AND id NOT IN (
              SELECT id FROM wire_dispatches
              WHERE scope_type = ? AND scope_slug = ? AND language = ?
              ORDER BY published_at DESC
              LIMIT ${MAX_STORED_PER_SCOPE}
            )
        `).run(meta.scopeType, meta.scopeSlug, targetLang, meta.scopeType, meta.scopeSlug, targetLang);

        const finalTotal = (
          db
            .prepare('SELECT COUNT(*) as c FROM wire_dispatches WHERE scope_type = ? AND scope_slug = ? AND language = ?')
            .get(meta.scopeType, meta.scopeSlug, targetLang) as { c: number }
        ).c;

        db.prepare(`
          INSERT INTO wire_sync_log (scope_key, last_synced_at, total_count)
          VALUES (?, ?, ?)
          ON CONFLICT(scope_key) DO UPDATE SET
            last_synced_at = excluded.last_synced_at,
            total_count = excluded.total_count
        `).run(scopeKey, new Date().toISOString(), finalTotal);

        return finalTotal;
      });

      const finalTotal = saveTx();
      return { fetched: candidates.length, total: finalTotal };
    } finally {
      inflightSyncs.delete(scopeKey);
    }
  })();

  inflightSyncs.set(scopeKey, jobPromise);
  return jobPromise;
}

export async function syncScopeDateWindowWire(
  meta: ResolvedScopeMeta,
  targetDate: string,
  targetLang: 'en' | 'hi' = 'en',
): Promise<{ fetched: number }> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) return { fetched: 0 };

  const cooldownKey = `${meta.scopeType}:${meta.scopeSlug}:${targetLang}:${targetDate}`;
  const lastRun = dateWindowSyncCooldown.get(cooldownKey) || 0;
  if (Date.now() - lastRun < 12 * 60_000) {
    return { fetched: 0 };
  }
  dateWindowSyncCooldown.set(cooldownKey, Date.now());

  const dateWindow = `after:${shiftDateYmd(targetDate, -1)} before:${shiftDateYmd(targetDate, 2)}`;
  const qName = `"${meta.label}"`;
  const queries: Array<{ beat: string; label: string; query: string }> = [];

  if (meta.scopeType === 'city') {
    const st = meta.stateName || 'India';
    queries.push(
      { beat: 'top', label: `${meta.label} · ${targetDate}`, query: `${qName} "${st}" news ${dateWindow}` },
      { beat: 'governance', label: `${meta.label} · Civic & Local`, query: `${qName} "${st}" (civic OR municipal OR police OR traffic OR development OR school) ${dateWindow}` },
      { beat: 'regional', label: `${st} Regional Desk`, query: `"${st}" district news ${dateWindow}` },
    );
  } else if (meta.scopeType === 'state') {
    queries.push(
      { beat: 'top', label: `${meta.label} · ${targetDate}`, query: `${qName} India news ${dateWindow}` },
      { beat: 'governance', label: `${meta.label} · State & Districts`, query: `${qName} district city news ${dateWindow}` },
    );
  } else {
    queries.push(
      { beat: 'top', label: `${meta.label} · ${targetDate}`, query: `${qName} news ${dateWindow}` },
      { beat: 'economy', label: `${meta.label} · Economy & Policy`, query: `${qName} economy government policy ${dateWindow}` },
    );
  }

  const settled = await Promise.allSettled(
    queries.map(async (q) => ({
      spec: q,
      items: await fetchAndParseFeed(makeGoogleNewsSearchUrl(q.query, meta.gl, meta.ceid, targetLang), `${meta.label} Wire`, 45),
    })),
  );

  const seenUrls = new Set<string>();
  const seenTitles: string[] = [];
  const candidates: Array<{
    beat: string;
    scopeLabel: string;
    title: string;
    summary: string;
    detailedBody: string;
    imageUrl: string;
    imageRights: string;
    sourceName: string;
    sourceUrl: string;
    publishedAt: string;
  }> = [];

  for (const res of settled) {
    if (res.status !== 'fulfilled') continue;
    const { spec, items } = res.value;
    for (const item of items) {
      if (!item.title || item.title.length < 8 || !item.link) continue;
      if (seenUrls.has(item.link)) continue;
      const normTitle = item.title.toLowerCase();
      if (seenTitles.some((t) => t === normTitle || titleSimilarity(t, normTitle) >= 0.8)) continue;
      seenUrls.add(item.link);
      seenTitles.push(normTitle);
      candidates.push({
        beat: spec.beat,
        scopeLabel: spec.label,
        title: item.title,
        summary: item.summary || item.title,
        detailedBody:
          item.fullContent.length > (item.summary || '').length + 40
            ? item.fullContent
            : buildDetailedFallbackBody({
                title: item.title,
                summary: item.summary,
                scopeLabel: meta.label,
                beatLabel: spec.label,
                sourceName: item.sourceName,
                targetLang,
              }),
        imageUrl: item.imageUrl || '',
        imageRights: item.imageRights || '',
        sourceName: item.sourceName,
        sourceUrl: item.link,
        publishedAt: item.publishedAt,
      });
    }
  }

  if (candidates.length === 0) return { fetched: 0 };

  let fallbackPhoto: { imageUrl: string; imageRights: string } | null = null;
  if (candidates.some((c) => !c.imageUrl)) {
    fallbackPhoto =
      (await resolveRealCommonsPhoto(meta.commonsQuery, meta.commonsKeyword)) ||
      (meta.stateName ? await resolveRealCommonsPhoto(`${meta.stateName} India`, meta.stateName) : null);
  }

  const upsertStmt = db.prepare(`
    INSERT INTO wire_dispatches (
      id, scope_type, scope_slug, scope_label, beat, title, summary, detailed_body,
      image_url, image_rights, source_name, source_url, author, language, published_at, fetched_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(scope_type, scope_slug, source_url) DO NOTHING
  `);

  const saveTx = db.transaction(() => {
    candidates.forEach((c, idx) => {
      const img = c.imageUrl || (idx < 12 && fallbackPhoto ? fallbackPhoto.imageUrl : '');
      const rights = c.imageUrl ? c.imageRights : idx < 12 && fallbackPhoto ? fallbackPhoto.imageRights : '';
      const id = `wd-${crypto
        .createHash('sha1')
        .update(`${meta.scopeType}|${meta.scopeSlug}|${targetLang}|${c.sourceUrl}`)
        .digest('hex')
        .slice(0, 14)}`;
      upsertStmt.run(
        id,
        meta.scopeType,
        meta.scopeSlug,
        c.scopeLabel,
        c.beat,
        c.title,
        c.summary,
        c.detailedBody,
        img,
        rights,
        c.sourceName,
        c.sourceUrl,
        c.sourceName,
        targetLang,
        c.publishedAt,
      );
    });
  });
  saveTx();

  return { fetched: candidates.length };
}

function normalizeHeadlineKey(title: string): string {
  return title
    .replace(/\s+[-|–—]\s+[^-|–—]{2,45}$/, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function mentionsAnyTerm(text: string, terms: Array<string | undefined>): boolean {
  const low = text.toLowerCase();
  return terms.some((t) => {
    const clean = (t || '').trim().toLowerCase();
    return clean.length >= 3 && low.includes(clean);
  });
}

function hashSlugOffset(slug: string, mod: number): number {
  if (mod <= 1) return 0;
  let h = 0;
  for (let i = 0; i < slug.length; i += 1) {
    h = (h * 31 + slug.charCodeAt(i)) >>> 0;
  }
  return h % mod;
}

const FOREIGN_LOCAL_POLLUTION_RE =
  /\b(KOTA Territory|Deadwood|South Dakota|North Dakota|New Hampshire|Oregon|Wisconsin|Nebraska|Idaho|Montana|Kansas|Oklahoma|Alabama|Mississippi|Kentucky|Wyoming|Iowa|Minnesota|Ohio|Michigan)\b/i;

function isForeignCityPollution(text: string, meta: ResolvedScopeMeta): boolean {
  if (meta.scopeType !== 'city') return false;
  if (!FOREIGN_LOCAL_POLLUTION_RE.test(text)) return false;
  return !mentionsAnyTerm(text, [meta.stateName, 'India', 'Bharat']);
}

const CITY_TEXT_ALIASES: Record<string, string[]> = {
  bengaluru: ['bengaluru', 'bangalore'],
  mumbai: ['mumbai', 'bombay'],
  kolkata: ['kolkata', 'calcutta'],
  chennai: ['chennai', 'madras'],
  delhi: ['delhi', 'new delhi'],
  prayagraj: ['prayagraj', 'allahabad'],
  gurugram: ['gurugram', 'gurgaon'],
  mysore: ['mysore', 'mysuru'],
  mangalore: ['mangalore', 'mangaluru'],
  belgaum: ['belgaum', 'belagavi'],
  tiruchirappalli: ['tiruchirappalli', 'trichy'],
  vadodara: ['vadodara', 'baroda'],
  varanasi: ['varanasi', 'kashi', 'benares'],
  kochi: ['kochi', 'cochin'],
  thiruvananthapuram: ['thiruvananthapuram', 'trivandrum'],
};

const BEAT_TITLE_MAP: Record<string, { en: string; hi: string }> = {
  all: { en: 'Complete E-Paper', hi: 'संपूर्ण ई-पेपर' },
  top: { en: 'Top Stories', hi: 'प्रमुख समाचार' },
  governance: { en: 'Governance & Civic', hi: 'शासन एवं नागरिक सेवाएं' },
  economy: { en: 'Economy & Jobs', hi: 'अर्थव्यवस्था एवं रोजगार' },
  society: { en: 'Health & Education', hi: 'स्वास्थ्य एवं शिक्षा' },
  law: { en: 'Law & Diplomacy', hi: 'कानून एवं कूटनीति' },
  culture: { en: 'Culture & Sports', hi: 'संस्कृति एवं खेल' },
  regional: { en: 'Archive & Regional', hi: 'क्षेत्रीय एवं संग्रह' },
};

async function assembleCanonicalScopePool(
  meta: ResolvedScopeMeta,
  forceRefresh = false,
  targetDate = '',
) {
  const syncLang: 'en' | 'hi' = 'en';
  const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(targetDate || '') ? targetDate : '';

  const currentCached = (
    db
      .prepare('SELECT COUNT(*) as c FROM wire_dispatches WHERE scope_type = ? AND scope_slug = ? AND language = ?')
      .get(meta.scopeType, meta.scopeSlug, syncLang) as { c: number }
  ).c;

  let syncResult = { fetched: 0, total: currentCached };
  if (forceRefresh || currentCached < 150) {
    syncResult = await syncScope300Wire(meta.scopeType, meta.scopeSlug, Boolean(forceRefresh), syncLang);
  }

  if (cleanDate) {
    const existingForDate = (
      db
        .prepare(
          "SELECT COUNT(*) as c FROM wire_dispatches WHERE scope_type = ? AND scope_slug = ? AND language = ? AND date(datetime(published_at, '+5 hours', '+30 minutes')) = date(?)",
        )
        .get(meta.scopeType, meta.scopeSlug, syncLang, cleanDate) as { c: number }
    ).c;
    if (forceRefresh || existingForDate < 12) {
      const dateSync = await syncScopeDateWindowWire(meta, cleanDate, syncLang).catch(() => ({ fetched: 0 }));
      syncResult = { ...syncResult, fetched: syncResult.fetched + dateSync.fetched };
    }
  }

  type TieredWireItem = WireDispatchItem & { _tier: number };
  const seenUrls = new Set<string>();
  const seenTitles = new Set<string>();
  const merged: TieredWireItem[] = [];

  const pushUnique = (item: WireDispatchItem, tier: number) => {
    const title = (item.title || '').trim();
    if (!title) return;
    const normKey = normalizeHeadlineKey(title);
    if (!normKey || seenTitles.has(normKey)) return;
    if (item.source_url && seenUrls.has(item.source_url)) return;
    seenTitles.add(normKey);
    if (item.source_url) seenUrls.add(item.source_url);
    merged.push({
      ...item,
      detailed_body: stripWireBoilerplate(item.detailed_body || item.summary || title),
      _tier: tier,
    });
  };

  // 1a. Exact-date dispatches first when filtering by a specific day so older dates are never clipped by LIMIT
  const dateWireRows = cleanDate
    ? (db
        .prepare(`
          SELECT id, scope_type, scope_slug, scope_label, beat, title, summary, detailed_body,
                 image_url, image_rights, source_name, source_url, author, language, published_at
          FROM wire_dispatches
          WHERE scope_type = ? AND scope_slug = ? AND language = 'en'
            AND date(datetime(published_at, '+5 hours', '+30 minutes')) = date(?)
          ORDER BY published_at DESC
          LIMIT 150
        `)
        .all(meta.scopeType, meta.scopeSlug, cleanDate) as WireDispatchItem[])
    : [];

  // 1b. Primary scope-specific wire dispatches (real Google News / local RSS dispatches for THIS city/state/country)
  const wireRows = db
    .prepare(`
      SELECT id, scope_type, scope_slug, scope_label, beat, title, summary, detailed_body,
             image_url, image_rights, source_name, source_url, author, language, published_at
      FROM wire_dispatches
      WHERE scope_type = ? AND scope_slug = ? AND language = 'en'
      ORDER BY published_at DESC
      LIMIT 420
    `)
    .all(meta.scopeType, meta.scopeSlug) as WireDispatchItem[];

  const cityAliasTerms =
    meta.scopeType === 'city'
      ? [meta.label, meta.hiLabel, ...(CITY_TEXT_ALIASES[meta.scopeSlug] || [])]
      : [meta.label, meta.hiLabel];

  for (const w of [...dateWireRows, ...wireRows]) {
    const hay = `${w.title} ${w.summary} ${w.source_name}`;
    if (isForeignCityPollution(hay, meta)) continue;
    const isStateDeskPad =
      meta.scopeType === 'city' && /(?:regional desk|क्षेत्रीय डेस्क)/i.test(w.scope_label || '');
    const mentionsCity = meta.scopeType === 'city' ? mentionsAnyTerm(hay, cityAliasTerms) : true;
    const tier = isStateDeskPad ? (mentionsCity ? 1 : 2) : mentionsCity ? 0 : 1;
    pushUnique(w, tier);
  }

  // 2. Scope-matched curated DB articles
  const mapCuratedRow = (r: Record<string, unknown>, fallbackBeat = 'top'): WireDispatchItem => {
    const title = String(r.title || '').trim();
    const catSlug = String(r.category_slug || '');
    const mappedBeat =
      catSlug === 'business'
        ? 'economy'
        : catSlug === 'sports' || catSlug === 'entertainment'
          ? 'culture'
          : catSlug === 'education' || catSlug === 'science' || catSlug === 'technology'
            ? 'society'
            : catSlug === 'international'
              ? 'law'
              : fallbackBeat;

    return {
      id: String(r.id),
      scope_type: meta.scopeType,
      scope_slug: meta.scopeSlug,
      scope_label: String(r.subtopic || r.category_name || `${meta.label} · Newsroom Report`),
      beat: mappedBeat,
      title,
      summary: String(r.summary || title),
      detailed_body: stripWireBoilerplate(String(r.content || r.summary || title)),
      image_url: String(r.image_url || ''),
      image_rights: String(r.image_rights || ''),
      source_name: String(r.source_name || 'Maheep Desk'),
      source_url: String(r.source_url || '').trim(),
      author: String(r.author || 'Maheep Bureau'),
      language: String(r.language || 'en'),
      published_at: String(r.published_at || new Date().toISOString()),
      is_curated: true,
      slug: String(r.slug || ''),
    };
  };

  if (meta.scopeType === 'city' && meta.cityId) {
    const cityTerm = `%${meta.label.toLowerCase()}%`;
    const cityCurated = db
      .prepare(`
        SELECT a.id, a.title, a.slug, a.summary, a.content, a.image_url, a.image_rights, a.source_name, a.source_url, a.author, a.language, a.subtopic, a.published_at,
               a.city_id, a.state_id, c.slug as category_slug, c.name as category_name
        FROM articles a
        LEFT JOIN categories c ON c.id = a.category_id
        WHERE a.status = 'published'
          AND (a.city_id = ? OR LOWER(a.title) LIKE ? OR a.state_id = ?)
        ORDER BY CASE WHEN a.source_url != '' THEN 0 ELSE 1 END,
                 CASE WHEN a.city_id = ? OR LOWER(a.title) LIKE ? THEN 0 ELSE 1 END,
                 a.published_at DESC
        LIMIT 80
      `)
      .all(meta.cityId, cityTerm, meta.stateId || '', meta.cityId, cityTerm) as Array<Record<string, unknown>>;

    for (const r of cityCurated) {
      const title = String(r.title || '');
      const summary = String(r.summary || '');
      const catSlug = String(r.category_slug || '');
      const isSyntheticSeed = !String(r.source_url || '').trim();
      const headlineMentionsCity = mentionsAnyTerm(title, cityAliasTerms);
      const bodyMentionsCity = mentionsAnyTerm(summary, cityAliasTerms);
      let tier = 2;
      if (isSyntheticSeed) {
        tier = catSlug === 'national' ? 3 : 2;
      } else if (headlineMentionsCity || (r.city_id === meta.cityId && bodyMentionsCity && catSlug !== 'national')) {
        tier = 0;
      } else if (r.city_id === meta.cityId && catSlug !== 'national') {
        tier = 1;
      } else if (catSlug === 'national') {
        tier = 3;
      }
      pushUnique(mapCuratedRow(r, tier === 0 ? 'top' : 'regional'), tier);
    }

    if (merged.length < TARGET_MAX_DISPATCHES && meta.stateId) {
      const stateRow = db
        .prepare('SELECT slug FROM states WHERE id = ?')
        .get(meta.stateId) as { slug: string } | undefined;
      if (stateRow?.slug) {
        let stateWire = db
          .prepare(`
            SELECT id, scope_type, scope_slug, scope_label, beat, title, summary, detailed_body,
                   image_url, image_rights, source_name, source_url, author, language, published_at
            FROM wire_dispatches
            WHERE scope_type = 'state' AND scope_slug = ? AND language = 'en'
            ORDER BY published_at DESC
            LIMIT 250
          `)
          .all(stateRow.slug) as WireDispatchItem[];

        if (stateWire.length < 40) {
          await syncScope300Wire('state', stateRow.slug, false, syncLang).catch(() => null);
          stateWire = db
            .prepare(`
              SELECT id, scope_type, scope_slug, scope_label, beat, title, summary, detailed_body,
                     image_url, image_rights, source_name, source_url, author, language, published_at
              FROM wire_dispatches
              WHERE scope_type = 'state' AND scope_slug = ? AND language = 'en'
              ORDER BY published_at DESC
              LIMIT 250
            `)
            .all(stateRow.slug) as WireDispatchItem[];
        }
        if (stateWire.length > 0) {
          const stOffset = hashSlugOffset(meta.scopeSlug, stateWire.length);
          for (let i = 0; i < stateWire.length; i += 1) {
            if (merged.length >= TARGET_MAX_DISPATCHES) break;
            const sw = stateWire[(stOffset + i) % stateWire.length];
            pushUnique({ ...sw, beat: sw.beat === 'top' ? 'regional' : sw.beat }, 2);
          }
        }
      }

      if (merged.length < TARGET_MAX_DISPATCHES) {
        const siblingCities = db
          .prepare('SELECT slug FROM cities WHERE state_id = ? AND slug != ? ORDER BY census_2011 DESC LIMIT 10')
          .all(meta.stateId, meta.scopeSlug) as Array<{ slug: string }>;
        if (siblingCities.length > 0) {
          const sibStart = hashSlugOffset(meta.scopeSlug, siblingCities.length);
          for (let sIdx = 0; sIdx < siblingCities.length; sIdx += 1) {
            if (merged.length >= TARGET_MAX_DISPATCHES) break;
            const sib = siblingCities[(sibStart + sIdx) % siblingCities.length];
            const sibWire = db
              .prepare(`
                SELECT id, scope_type, scope_slug, scope_label, beat, title, summary, detailed_body,
                       image_url, image_rights, source_name, source_url, author, language, published_at
                FROM wire_dispatches
                WHERE scope_type = 'city' AND scope_slug = ? AND language = 'en'
                ORDER BY published_at DESC
                LIMIT 120
              `)
              .all(sib.slug) as WireDispatchItem[];
            for (const sw of sibWire) {
              if (merged.length >= TARGET_MAX_DISPATCHES) break;
              pushUnique({ ...sw, beat: 'regional' }, 2);
            }
          }
        }
      }
    }
  } else if (meta.scopeType === 'state' && meta.stateId) {
    const stateTerm = `%${meta.label.toLowerCase()}%`;
    const stateCurated = db
      .prepare(`
        SELECT a.id, a.title, a.slug, a.summary, a.content, a.image_url, a.image_rights, a.source_name, a.source_url, a.author, a.language, a.subtopic, a.published_at,
               a.state_id, c.slug as category_slug, c.name as category_name
        FROM articles a
        LEFT JOIN categories c ON c.id = a.category_id
        WHERE a.status = 'published' AND (a.state_id = ? OR LOWER(a.title) LIKE ?)
        ORDER BY CASE WHEN LOWER(a.title) LIKE ? THEN 0 ELSE 1 END, a.published_at DESC
        LIMIT 100
      `)
      .all(meta.stateId, stateTerm, stateTerm) as Array<Record<string, unknown>>;

    for (const r of stateCurated) {
      const catSlug = String(r.category_slug || '');
      const mentionsState = mentionsAnyTerm(`${String(r.title || '')} ${String(r.summary || '')}`, [
        meta.label,
        meta.hiLabel,
        meta.capital,
      ]);
      const tier = mentionsState || catSlug !== 'national' ? 0 : 2;
      pushUnique(mapCuratedRow(r, 'top'), tier);
    }

    if (merged.length < TARGET_MAX_DISPATCHES) {
      const stateCities = db
        .prepare('SELECT slug FROM cities WHERE state_id = ? ORDER BY census_2011 DESC LIMIT 8')
        .all(meta.stateId) as Array<{ slug: string }>;
      for (const sc of stateCities) {
        if (merged.length >= TARGET_MAX_DISPATCHES) break;
        const scWire = db
          .prepare(`
            SELECT id, scope_type, scope_slug, scope_label, beat, title, summary, detailed_body,
                   image_url, image_rights, source_name, source_url, author, language, published_at
            FROM wire_dispatches
            WHERE scope_type = 'city' AND scope_slug = ? AND language = 'en'
            ORDER BY published_at DESC
            LIMIT 120
          `)
          .all(sc.slug) as WireDispatchItem[];
        for (const sw of scWire) {
          if (merged.length >= TARGET_MAX_DISPATCHES) break;
          pushUnique(sw, 1);
        }
      }
    }
  } else if (meta.scopeType === 'country' && meta.countryCategorySlug) {
    const likePattern = `%${meta.label.toLowerCase()}%`;
    const hiLikePattern = meta.hiLabel ? `%${meta.hiLabel}%` : likePattern;
    const capPattern = meta.capital ? `%${meta.capital.toLowerCase()}%` : likePattern;
    const curatedRows = db
      .prepare(`
        SELECT a.id, a.title, a.slug, a.summary, a.content, a.image_url, a.image_rights, a.source_name, a.source_url, a.author, a.language, a.subtopic, a.published_at,
               c.slug as category_slug, c.name as category_name
        FROM articles a
        LEFT JOIN categories c ON c.id = a.category_id
        WHERE a.status = 'published'
          AND (
            c.slug = ?
            OR LOWER(a.title) LIKE ?
            OR LOWER(a.summary) LIKE ?
            OR LOWER(a.title) LIKE ?
            OR a.title LIKE ?
            OR a.summary LIKE ?
          )
        ORDER BY CASE WHEN LOWER(a.title) LIKE ? OR LOWER(a.title) LIKE ? OR a.title LIKE ? THEN 0 ELSE 1 END, a.published_at DESC
        LIMIT 100
      `)
      .all(
        meta.countryCategorySlug,
        likePattern,
        likePattern,
        capPattern,
        hiLikePattern,
        hiLikePattern,
        likePattern,
        capPattern,
        hiLikePattern,
      ) as Array<Record<string, unknown>>;

    for (const r of curatedRows) {
      const mentionsCountry = mentionsAnyTerm(`${String(r.title || '')} ${String(r.summary || '')}`, [
        meta.label,
        meta.hiLabel,
        meta.capital,
      ]);
      const tier = mentionsCountry ? 0 : meta.scopeSlug === 'india' ? 0 : 1;
      pushUnique(mapCuratedRow(r, 'top'), tier);
    }
  }

  // 3. Final hashed reserve supplement (Tier 3)
  if (merged.length < TARGET_MAX_DISPATCHES) {
    const archiveFallback = db
      .prepare(`
        SELECT a.id, a.title, a.slug, a.summary, a.content, a.image_url, a.image_rights, a.source_name, a.source_url, a.author, a.language, a.subtopic, a.published_at,
               c.slug as category_slug, c.name as category_name
        FROM articles a
        LEFT JOIN categories c ON c.id = a.category_id
        WHERE a.status = 'published'
        ORDER BY CASE
                   WHEN ? = 'country' AND ? != 'india' AND c.slug = 'international' THEN 0
                   WHEN (? = 'city' OR ? = 'state') AND c.slug IN ('state', 'business', 'technology', 'education', 'sports') THEN 0
                   WHEN c.slug = 'national' THEN 1
                   ELSE 2
                 END,
                 a.published_at DESC
        LIMIT 600
      `)
      .all(meta.scopeType, meta.scopeSlug, meta.scopeType, meta.scopeType) as Array<Record<string, unknown>>;

    if (archiveFallback.length > 0) {
      const startOffset = hashSlugOffset(meta.scopeSlug, archiveFallback.length);
      for (let i = 0; i < archiveFallback.length; i += 1) {
        if (merged.length >= TARGET_MAX_DISPATCHES) break;
        const r = archiveFallback[(startOffset + i) % archiveFallback.length];
        pushUnique(mapCuratedRow(r, 'regional'), 3);
      }
    }
  }

  merged.sort((a, b) => {
    if (cleanDate) {
      const aIst = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(a.published_at));
      const bIst = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(b.published_at));
      const aHit = aIst === cleanDate ? 0 : 1;
      const bHit = bIst === cleanDate ? 0 : 1;
      if (aHit !== bHit) return aHit - bHit;
    }
    if (a._tier !== b._tier) return a._tier - b._tier;
    return a.published_at < b.published_at ? 1 : -1;
  });
  const capped: WireDispatchItem[] = merged.slice(0, TARGET_MAX_DISPATCHES).map(({ _tier, ...rest }) => rest);

  const beatCounts: Record<string, number> = {
    all: capped.length,
    top: 0,
    governance: 0,
    economy: 0,
    society: 0,
    law: 0,
    culture: 0,
    regional: 0,
  };
  const dateMap = new Map<string, number>();

  for (const item of capped) {
    beatCounts[item.beat] = (beatCounts[item.beat] || 0) + 1;
    try {
      const d = new Date(item.published_at);
      if (!Number.isNaN(d.getTime())) {
        const istDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
        dateMap.set(istDate, (dateMap.get(istDate) || 0) + 1);
      }
    } catch {
      // Ignore invalid date
    }
  }

  const availableDates = Array.from(dateMap.entries())
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .slice(0, 30)
    .map(([date, count]) => ({ date, count }));

  return { capped, beatCounts, availableDates, syncResult };
}

function filterCanonicalPool(
  capped: WireDispatchItem[],
  params: { beat?: string; q?: string; date?: string },
): WireDispatchItem[] {
  const beatFilter = (params.beat || 'all').trim().toLowerCase();
  const qFilter = (params.q || '').trim().toLowerCase();
  const dateFilter = /^\d{4}-\d{2}-\d{2}$/.test(params.date || '') ? String(params.date) : '';

  return capped.filter((item) => {
    if (beatFilter !== 'all' && item.beat !== beatFilter) return false;
    if (qFilter) {
      const hay = `${item.title} ${item.summary} ${item.source_name} ${item.scope_label}`.toLowerCase();
      if (!hay.includes(qFilter)) return false;
    }
    if (dateFilter) {
      try {
        const istDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
          new Date(item.published_at),
        );
        if (istDate !== dateFilter) return false;
      } catch {
        return false;
      }
    }
    return true;
  });
}

function localizeScopeMeta(meta: ResolvedScopeMeta, langFilter: 'all' | 'en' | 'hi'): ResolvedScopeMeta {
  if (langFilter === 'hi' && meta.hiLabel) {
    return {
      ...meta,
      label: meta.hiLabel,
      sublabel:
        meta.scopeType === 'city'
          ? `${meta.stateName || ''} · शहर संस्करण`
          : meta.scopeType === 'state'
            ? `${meta.capital ? `राजधानी: ${meta.capital} · ` : ''}राज्य संस्करण`
            : `${meta.region || 'विश्व'} · राजधानी: ${meta.capital || ''}`,
    };
  }
  return meta;
}

export async function getPagedScopeWire(params: {
  scopeType: WireScopeType;
  scopeSlug: string;
  page?: number;
  pageSize?: number;
  beat?: string;
  q?: string;
  date?: string;
  lang?: 'all' | 'en' | 'hi';
  forceRefresh?: boolean;
}) {
  const meta = resolveScopeMeta(params.scopeType, params.scopeSlug);
  if (!meta) return null;

  const langFilter: 'all' | 'en' | 'hi' =
    params.lang === 'hi' || params.lang === 'en' ? params.lang : 'all';

  const { capped, beatCounts, availableDates, syncResult } = await assembleCanonicalScopePool(
    meta,
    Boolean(params.forceRefresh),
    params.date,
  );

  const filtered = filterCanonicalPool(capped, params);
  const pageSize = Math.min(40, Math.max(10, Number(params.pageSize) || 15));
  const totalFiltered = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
  const page = Math.min(totalPages, Math.max(1, Number(params.page) || 1));
  const startIdx = (page - 1) * pageSize;
  const rawDispatches = filtered.slice(startIdx, startIdx + pageSize);

  // Translate ONLY the current page's 15 stories (including full detailed body) so stories stay identical across languages
  const translated =
    langFilter === 'hi' || langFilter === 'en'
      ? await translateNewsItems(rawDispatches, langFilter, { translateBody: true, maxLive: 15 })
      : rawDispatches;

  const dispatches = translated.map((d) => ({
    ...d,
    detailed_body: stripWireBoilerplate(d.detailed_body || d.summary || d.title),
  }));

  const localizedScope = localizeScopeMeta(meta, langFilter);

  const syncRow = db
    .prepare('SELECT last_synced_at FROM wire_sync_log WHERE scope_key = ?')
    .get(`${meta.scopeType}:${meta.scopeSlug}:en`) as { last_synced_at: string } | undefined;

  return {
    scope: localizedScope,
    totalAvailable: capped.length,
    totalFiltered,
    maxTarget: TARGET_MAX_DISPATCHES,
    page,
    pageSize,
    totalPages,
    beatCounts,
    availableDates,
    dispatches,
    syncStatus: {
      lastSyncedAt: syncRow?.last_synced_at || new Date().toISOString(),
      fetchedNow: syncResult.fetched,
    },
  };
}

export async function exportScopeWireEdition(params: {
  scopeType: WireScopeType;
  scopeSlug: string;
  beat?: string;
  q?: string;
  date?: string;
  lang?: 'all' | 'en' | 'hi';
  page?: number;
  pageSize?: number;
}) {
  const meta = resolveScopeMeta(params.scopeType, params.scopeSlug);
  if (!meta) return null;

  const langFilter: 'all' | 'en' | 'hi' =
    params.lang === 'hi' || params.lang === 'en' ? params.lang : 'all';

  const { capped, availableDates } = await assembleCanonicalScopePool(meta, false, params.date);
  const filtered = filterCanonicalPool(capped, params);
  const pageSize = Math.min(40, Math.max(10, Number(params.pageSize) || 15));

  const beatKey = (params.beat || 'all').trim().toLowerCase();
  const beatSpec = BEAT_TITLE_MAP[beatKey] || BEAT_TITLE_MAP.all;
  const localizedScope = localizeScopeMeta(meta, langFilter);
  const categoryLabel = langFilter === 'hi' ? beatSpec.hi : beatSpec.en;

  const editionDate =
    (/^\d{4}-\d{2}-\d{2}$/.test(params.date || '') ? String(params.date) : '') ||
    availableDates[0]?.date ||
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

  // Apply cached translations synchronously across all matching items, and live-translate Page 1 (up to 15 stories) if missing
  let localizedItems =
    langFilter === 'hi' || langFilter === 'en'
      ? applyCachedTranslationsSync(filtered, langFilter)
      : filtered;

  if ((langFilter === 'hi' || langFilter === 'en') && localizedItems.length > 0) {
    const firstSlice = await translateNewsItems(localizedItems.slice(0, pageSize), langFilter, {
      translateBody: true,
      maxLive: 15,
    });
    localizedItems = [...firstSlice, ...localizedItems.slice(pageSize)];
  }

  let pages = [] as Array<{
    pageNumber: number;
    sectionTitle: string;
    subtitle: string;
    articles: Array<{
      id: string;
      title: string;
      slug: string;
      summary: string;
      content: string;
      source_name: string;
      source_url: string;
      author: string;
      category_name: string;
      state_name?: string;
      city_name?: string;
      subtopic?: string;
      image_url?: string;
      image_rights?: string;
      published_at?: string;
    }>;
  }>;

  const totalPages = Math.max(1, Math.ceil(localizedItems.length / pageSize));
  for (let i = 0; i < totalPages; i += 1) {
    const slice = localizedItems.slice(i * pageSize, (i + 1) * pageSize);
    if (slice.length === 0) continue;
    pages.push({
      pageNumber: i + 1,
      sectionTitle: `${localizedScope.label} · ${categoryLabel}`,
      subtitle: `${localizedScope.sublabel} · ${editionDate}`,
      articles: slice.map((item) => ({
        id: item.id,
        title: item.title,
        slug: item.slug || '',
        summary: item.summary,
        content: stripWireBoilerplate(item.detailed_body || item.summary || item.title),
        source_name: item.source_name || 'Maheep Wire',
        source_url: item.source_url || '',
        author: item.author || item.source_name || 'Editorial Desk',
        category_name: categoryLabel,
        state_name: localizedScope.scopeType === 'state' ? localizedScope.label : localizedScope.stateName,
        city_name: localizedScope.scopeType === 'city' ? localizedScope.label : undefined,
        subtopic: item.scope_label,
        image_url: item.image_url,
        image_rights: item.image_rights,
        published_at: item.published_at,
      })),
    });
  }

  if (params.page && Number.isFinite(params.page) && params.page >= 1) {
    const targetPage = pages.find((p) => p.pageNumber === params.page);
    if (targetPage) {
      pages = [targetPage];
    }
  }

  const title =
    langFilter === 'hi'
      ? `महीप ई-पेपर — ${localizedScope.label} (${categoryLabel}) — ${editionDate}`
      : `Maheep E-Paper — ${localizedScope.label} (${categoryLabel}) — ${editionDate}`;

  const editionId = `wire-${meta.scopeType}-${meta.scopeSlug}-${beatKey}-${editionDate}`;
  const coverImage =
    localizedItems.find((i) => Boolean(i.image_url))?.image_url ||
    '/src/assets/images/hero_parliament_india_1795494842593.jpg';

  return {
    edition: {
      id: editionId,
      edition_date: editionDate,
      title,
      pdf_url: `/api/epaper/wire300/export?scope=${encodeURIComponent(meta.scopeType)}&slug=${encodeURIComponent(meta.scopeSlug)}&beat=${encodeURIComponent(beatKey)}&date=${encodeURIComponent(editionDate)}&lang=${encodeURIComponent(langFilter)}&format=html`,
      cover_image: coverImage,
      page_count: pages.length,
      article_count: pages.reduce((acc, p) => acc + p.articles.length, 0),
      status: 'published',
      content_json: JSON.stringify({ pages }),
      created_at: new Date().toISOString(),
    },
    meta: {
      scopeLabel: localizedScope.label,
      categoryLabel,
      dateLabel: editionDate,
      totalStories: pages.reduce((acc, p) => acc + p.articles.length, 0),
      totalPages: pages.length,
    },
  };
}

export async function getExpandedDispatchDetail(
  id: string,
  targetLang: 'all' | 'en' | 'hi' = 'all',
): Promise<{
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
} | null> {
  const cleanId = id.trim();
  if (!cleanId) return null;

  const curated = db
    .prepare(`
      SELECT a.*, c.name as category_name
      FROM articles a
      LEFT JOIN categories c ON c.id = a.category_id
      WHERE a.id = ? OR a.slug = ?
    `)
    .get(cleanId, cleanId) as Record<string, unknown> | undefined;

  if (curated) {
    let outTitle = String(curated.title || '');
    let outSummary = String(curated.summary || '');
    const rawBody = String(curated.content || curated.summary || curated.title || '');
    let paragraphs = rawBody.split(/\n+/).map((p) => p.trim()).filter(Boolean);

    if (targetLang === 'hi' || targetLang === 'en') {
      const [translated] = await translateNewsItems(
        [
          {
            id: String(curated.id),
            title: outTitle,
            summary: outSummary,
            detailed_body: paragraphs.join('\n\n'),
            source_name: String(curated.source_name || 'Maheep Bureau'),
          },
        ],
        targetLang,
        { translateBody: true, maxLive: 1 },
      );
      if (translated) {
        outTitle = translated.title;
        outSummary = String(translated.summary || outSummary);
        const tParas = String(translated.detailed_body || '')
          .split(/\n+/)
          .map((p) => p.trim())
          .filter(Boolean);
        if (tParas.length > 0) paragraphs = tParas;
      }
    }

    return {
      id: String(curated.id),
      title: outTitle,
      summary: outSummary,
      paragraphs,
      imageUrl: String(curated.image_url || ''),
      imageRights: String(curated.image_rights || ''),
      sourceName: String(curated.source_name || 'Maheep Bureau'),
      sourceUrl: String(curated.source_url || ''),
      author: String(curated.author || 'Editorial Desk'),
      publishedAt: String(curated.published_at || ''),
      scopeLabel: String(curated.subtopic || curated.category_name || 'Maheep Report'),
    };
  }

  const wire = db
    .prepare('SELECT * FROM wire_dispatches WHERE id = ?')
    .get(cleanId) as WireDispatchItem | undefined;
  if (!wire) return null;

  let detailedBody = wire.detailed_body || wire.summary || wire.title;
  let imageUrl = wire.image_url;
  let imageRights = wire.image_rights;

  const needsScrape =
    wire.source_url &&
    !wire.source_url.includes('news.google.com') &&
    detailedBody.length < 480;

  if (needsScrape) {
    try {
      const validated = validateExternalFeedUrl(wire.source_url);
      const res = await fetch(validated.toString(), {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; MaheepNewsReader/1.0)',
          Accept: 'text/html,application/xhtml+xml',
        },
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        const html = await res.text();
        const articleMatch = html.match(/<article[^>]*>([\s\S]*?)<\/article>/i);
        const scopeHtml = articleMatch ? articleMatch[1] : html;
        const pMatches = Array.from(scopeHtml.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi))
          .map((m) => stripHtmlPreserveParagraphs(m[1]).trim())
          .filter((p) => p.length > 55 && !/cookie|subscribe|sign in|javascript|all rights reserved/i.test(p))
          .slice(0, 12);

        if (pMatches.length >= 2) {
          detailedBody = pMatches.join('\n\n');
          if (!imageUrl) {
            const og = await fetchPublisherOgImage(wire.source_url, wire.source_name || 'Publisher');
            if (og.imageUrl) {
              imageUrl = og.imageUrl;
              imageRights = og.imageRights;
            }
          }
          db.prepare(
            'UPDATE wire_dispatches SET detailed_body = ?, image_url = ?, image_rights = ? WHERE id = ?',
          ).run(detailedBody, imageUrl, imageRights, wire.id);
        }
      }
    } catch {
      // Keep clean cached summary & source attribution
    }
  }

  let outTitle = wire.title;
  let outSummary = wire.summary;
  let paragraphs = detailedBody.split(/\n+/).map((p) => p.trim()).filter(Boolean);

  if (targetLang === 'hi' || targetLang === 'en') {
    const [translated] = await translateNewsItems(
      [
        {
          id: wire.id,
          title: outTitle,
          summary: outSummary,
          detailed_body: paragraphs.join('\n\n'),
          source_name: wire.source_name,
        },
      ],
      targetLang,
      { translateBody: true, maxLive: 1 },
    );
    if (translated) {
      outTitle = translated.title;
      outSummary = String(translated.summary || outSummary);
      const tParas = String(translated.detailed_body || '')
        .split(/\n+/)
        .map((p) => p.trim())
        .filter(Boolean);
      if (tParas.length > 0) paragraphs = tParas;
    }
  }

  return {
    id: wire.id,
    title: outTitle,
    summary: outSummary,
    paragraphs,
    imageUrl,
    imageRights,
    sourceName: wire.source_name,
    sourceUrl: wire.source_url,
    author: wire.author || wire.source_name || 'Wire Correspondent',
    publishedAt: wire.published_at,
    scopeLabel: wire.scope_label,
  };
}
