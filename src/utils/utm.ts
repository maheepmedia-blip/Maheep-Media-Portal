export interface UtmContext {
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  utm_term: string;
  utm_content?: string;
  click_id?: string;
}

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    dataLayer?: unknown[];
  }
}

const STORAGE_KEY = 'maheep_utm_attribution';

function detectReferrerAttribution(): UtmContext | null {
  if (typeof document === 'undefined' || !document.referrer) return null;
  try {
    const refUrl = new URL(document.referrer);
    if (typeof window !== 'undefined' && refUrl.hostname === window.location.hostname) {
      return null;
    }
    const host = refUrl.hostname.toLowerCase();
    const searchEngines: Array<{ match: string; source: string; qParam: string }> = [
      { match: 'google.', source: 'google', qParam: 'q' },
      { match: 'bing.com', source: 'bing', qParam: 'q' },
      { match: 'search.yahoo.', source: 'yahoo', qParam: 'p' },
      { match: 'duckduckgo.com', source: 'duckduckgo', qParam: 'q' },
      { match: 'yandex.', source: 'yandex', qParam: 'text' },
    ];
    for (const se of searchEngines) {
      if (host.includes(se.match)) {
        return {
          utm_source: se.source,
          utm_medium: 'organic',
          utm_campaign: 'organic_search',
          utm_term: (refUrl.searchParams.get(se.qParam) || '').slice(0, 120),
          utm_content: host.slice(0, 100),
        };
      }
    }
    return {
      utm_source: host.slice(0, 80),
      utm_medium: 'referral',
      utm_campaign: 'external_referral',
      utm_term: '',
      utm_content: refUrl.pathname.slice(0, 100),
    };
  } catch {
    return null;
  }
}

export function captureUtmParams(): UtmContext {
  if (typeof window === 'undefined') {
    return { utm_source: '', utm_medium: '', utm_campaign: '', utm_term: '', utm_content: '', click_id: '' };
  }

  const params = new URLSearchParams(window.location.search);
  const gclid = (params.get('gclid') || '').trim();
  const gbraid = (params.get('gbraid') || '').trim();
  const wbraid = (params.get('wbraid') || '').trim();
  const msclkid = (params.get('msclkid') || '').trim();
  const fbclid = (params.get('fbclid') || '').trim();
  const clickId = (gclid || gbraid || wbraid || msclkid || fbclid).slice(0, 120);

  let source = (params.get('utm_source') || '').trim();
  let medium = (params.get('utm_medium') || '').trim();
  const campaign = (params.get('utm_campaign') || '').trim();
  const term = (params.get('utm_term') || '').trim();
  const content = (params.get('utm_content') || '').trim();

  if (!source && (gclid || gbraid || wbraid)) {
    source = 'google_ads';
    medium = medium || 'cpc';
  } else if (!source && msclkid) {
    source = 'bing_ads';
    medium = medium || 'cpc';
  } else if (!source && fbclid) {
    source = 'meta';
    medium = medium || 'paid_social';
  }

  if (source || medium || campaign || term || content || clickId) {
    const captured: UtmContext = {
      utm_source: source.slice(0, 80),
      utm_medium: medium.slice(0, 80),
      utm_campaign: (campaign || (clickId ? 'paid_search' : '')).slice(0, 100),
      utm_term: term.slice(0, 120),
      utm_content: content.slice(0, 100),
      click_id: clickId,
    };
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(captured));
    } catch {
      // Ignore storage error
    }
    return captured;
  }

  const existing = getUtmContext();
  if (existing.utm_source || existing.utm_medium || existing.utm_campaign) {
    return existing;
  }

  const refAttr = detectReferrerAttribution();
  if (refAttr) {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(refAttr));
    } catch {
      // Ignore storage error
    }
    return refAttr;
  }

  return existing;
}

export function getUtmContext(): UtmContext {
  if (typeof window === 'undefined') {
    return { utm_source: '', utm_medium: '', utm_campaign: '', utm_term: '', utm_content: '', click_id: '' };
  }
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UtmContext>;
      return {
        utm_source: String(parsed.utm_source || ''),
        utm_medium: String(parsed.utm_medium || ''),
        utm_campaign: String(parsed.utm_campaign || ''),
        utm_term: String(parsed.utm_term || ''),
        utm_content: String(parsed.utm_content || ''),
        click_id: String(parsed.click_id || ''),
      };
    }
  } catch {
    // Ignore storage error
  }
  return { utm_source: '', utm_medium: '', utm_campaign: '', utm_term: '', utm_content: '', click_id: '' };
}

export function trackGrowthEvent(
  eventType: string,
  extra?: {
    path?: string;
    article_id?: string;
    category_slug?: string;
    language?: string;
    cta_variant?: string;
    value_inr?: number;
    transaction_id?: string;
  },
): void {
  if (typeof window === 'undefined') return;
  const utm = getUtmContext();

  if (typeof window.gtag === 'function') {
    try {
      window.gtag('event', eventType, {
        page_path: extra?.path || window.location.pathname,
        cta_variant: extra?.cta_variant || undefined,
        category_slug: extra?.category_slug || undefined,
        value: typeof extra?.value_inr === 'number' ? extra.value_inr : undefined,
        currency: typeof extra?.value_inr === 'number' ? 'INR' : undefined,
        transaction_id: extra?.transaction_id || undefined,
      });
    } catch {
      // Ignore gtag errors
    }
  }

  fetch('/api/analytics/event', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    keepalive: true,
    body: JSON.stringify({
      event_type: eventType,
      path: extra?.path || window.location.pathname,
      article_id: extra?.article_id || '',
      category_slug: extra?.category_slug || '',
      language: extra?.language || 'all',
      cta_variant: extra?.cta_variant || '',
      ...utm,
    }),
  }).catch(() => {});
}

export function buildShareUrl(path: string, platform: string, campaign = 'social_share'): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(`${origin}${cleanPath}`);
  url.searchParams.set('utm_source', platform);
  url.searchParams.set('utm_medium', 'social');
  url.searchParams.set('utm_campaign', campaign);
  return url.toString();
}
