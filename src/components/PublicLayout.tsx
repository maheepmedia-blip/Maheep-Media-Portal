import {
  ArrowUp,
  Bookmark,
  BookOpen,
  ChevronDown,
  Compass,
  Home,
  MapPin,
  Menu,
  Moon,
  Search,
  Sun,
  User,
  WifiOff,
  X,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { usePortal } from '../context/PortalContext.tsx';
import type { Article } from '../types/news.ts';
import { getIndiaClockParts } from '../utils/date.ts';
import { getSavedArticles, getSavedEpaperPages, READER_LISTS_EVENT } from '../utils/readerLists.ts';
import { captureUtmParams, trackGrowthEvent } from '../utils/utm.ts';
import { CommandSearchModal } from './CommandSearchModal.tsx';
import { ReaderDrawer } from './ReaderDrawer.tsx';
import { SavedReadingDrawer } from './SavedReadingDrawer.tsx';
import { WeatherWidget } from './WeatherWidget.tsx';

interface PublicLayoutProps {
  children: React.ReactNode;
  breakingNews?: Article[];
}

export function PublicLayout({ children, breakingNews = [] }: PublicLayoutProps) {
  const {
    language,
    setLanguage,
    darkMode,
    toggleDarkMode,
    readerUser,
    setReaderDrawerOpen,
  } = usePortal();
  const [clock, setClock] = useState(() => getIndiaClockParts());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterMsg, setNewsletterMsg] = useState('');
  const [newsletterConfirmUrl, setNewsletterConfirmUrl] = useState('');
  const [newsletterErr, setNewsletterErr] = useState('');
  const navigate = useNavigate();
  const location = useLocation();
  const [showBackTop, setShowBackTop] = useState(false);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [cmdSearchOpen, setCmdSearchOpen] = useState(false);
  const [savedDrawerOpen, setSavedDrawerOpen] = useState(false);
  const [savedCount, setSavedCount] = useState(() => getSavedArticles().length + getSavedEpaperPages().length);

  useEffect(() => {
    const syncSaved = () => setSavedCount(getSavedArticles().length + getSavedEpaperPages().length);
    window.addEventListener(READER_LISTS_EVENT, syncSaved);
    return () => window.removeEventListener(READER_LISTS_EVENT, syncSaved);
  }, []);

  useEffect(() => {
    setMoreMenuOpen(false);
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!moreMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onEsc);
    };
  }, [moreMenuOpen]);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, []);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setClock(getIndiaClockParts());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    captureUtmParams();
    trackGrowthEvent('page_view', { path: location.pathname, language });
  }, [location.pathname, location.search]);

  useEffect(() => {
    const onScroll = () => setShowBackTop(window.scrollY > 420);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchTerm.trim()) {
      navigate(`/search?q=${encodeURIComponent(searchTerm.trim())}`);
      setMobileMenuOpen(false);
    } else {
      navigate('/search');
    }
  };

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    setNewsletterMsg('');
    setNewsletterConfirmUrl('');
    setNewsletterErr('');
    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: newsletterEmail, language_pref: language }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNewsletterErr(data.error || 'Could not sign up.');
        return;
      }
      setNewsletterMsg(data.message || 'Daily morning briefing alert activated.');
      if (data.confirmUrl) setNewsletterConfirmUrl(data.confirmUrl);
      setNewsletterEmail('');
      trackGrowthEvent('newsletter_signup', { cta_variant: 'footer_form', language });
    } catch {
      setNewsletterErr('Network error. Please try again.');
    }
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `whitespace-nowrap shrink-0 text-sm font-medium pb-1 transition-colors border-b-2 ${
      isActive
        ? 'border-[#00652E] text-[#00652E] dark:border-[#4ade80] dark:text-[#4ade80]'
        : 'border-transparent text-neutral-700 dark:text-neutral-300 hover:text-[#00652E] dark:hover:text-[#4ade80]'
    }`;

  const isMoreRouteActive = [
    '/guides',
    '/briefing',
    '/timelines',
    '/authors',
    '/author',
    '/subscribe',
    '/subscription',
    '/advertise',
    '/contact',
  ].some((p) => location.pathname.startsWith(p));

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-3 focus:py-2 focus:rounded focus:bg-[#00652E] focus:text-white focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>

      {/* Clean Single-Row Sticky Top Navigation */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-neutral-950/95 backdrop-blur border-b border-neutral-200 dark:border-neutral-800 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
          <Link
            to="/"
            className="font-editorial text-xl sm:text-2xl font-bold tracking-tight text-[#00652E] dark:text-[#4ade80] whitespace-nowrap shrink-0"
          >
            Maheep News Portal
          </Link>

          <nav className="hidden lg:flex items-center gap-7" aria-label="Primary navigation">
            <NavLink to="/" end className={navLinkClass}>
              Home
            </NavLink>
            <NavLink to="/national" className={navLinkClass}>
              National
            </NavLink>
            <NavLink to="/states" className={navLinkClass}>
              States
            </NavLink>
            <NavLink to="/business-sports" className={navLinkClass}>
              Business
            </NavLink>
            <NavLink to="/search" className={navLinkClass}>
              Search
            </NavLink>

            <div ref={moreMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setMoreMenuOpen((v) => !v)}
                aria-expanded={moreMenuOpen}
                aria-haspopup="menu"
                className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 text-sm font-medium pb-1 border-b-2 transition-colors ${
                  isMoreRouteActive
                    ? 'border-[#00652E] text-[#00652E] dark:border-[#4ade80] dark:text-[#4ade80]'
                    : 'border-transparent text-neutral-700 dark:text-neutral-300 hover:text-[#00652E] dark:hover:text-[#4ade80]'
                }`}
              >
                <span>Desks &amp; Tools</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${moreMenuOpen ? 'rotate-180' : ''}`} />
              </button>

              {moreMenuOpen && (
                <div
                  role="menu"
                  className="absolute left-0 mt-2 w-56 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shadow-xl py-1.5 z-50 text-sm"
                >
                  <Link
                    role="menuitem"
                    to="/guides"
                    className="block px-4 py-2 text-neutral-800 dark:text-neutral-200 hover:bg-[#EAF5E5] dark:hover:bg-neutral-900"
                  >
                    Citizen Guides &amp; Videos
                  </Link>
                  <Link
                    role="menuitem"
                    to="/briefing"
                    className="block px-4 py-2 text-neutral-800 dark:text-neutral-200 hover:bg-[#EAF5E5] dark:hover:bg-neutral-900"
                  >
                    Audio Briefing &amp; Q&amp;A
                  </Link>
                  <Link
                    role="menuitem"
                    to="/timelines"
                    className="block px-4 py-2 text-neutral-800 dark:text-neutral-200 hover:bg-[#EAF5E5] dark:hover:bg-neutral-900"
                  >
                    Developing Story Timelines
                  </Link>
                  <Link
                    role="menuitem"
                    to="/authors"
                    className="block px-4 py-2 text-neutral-800 dark:text-neutral-200 hover:bg-[#EAF5E5] dark:hover:bg-neutral-900"
                  >
                    Journalists &amp; Desk Team
                  </Link>
                  <Link
                    role="menuitem"
                    to="/subscribe"
                    className="block px-4 py-2 font-medium text-[#00652E] dark:text-[#4ade80] hover:bg-[#EAF5E5] dark:hover:bg-neutral-900"
                  >
                    Newspaper Subscription (Print &amp; Digital)
                  </Link>
                  <Link
                    role="menuitem"
                    to="/advertise"
                    className="block px-4 py-2 font-medium text-[#00652E] dark:text-[#4ade80] hover:bg-[#EAF5E5] dark:hover:bg-neutral-900"
                  >
                    Advertise / Book Ad (₹200/day)
                  </Link>
                  <Link
                    role="menuitem"
                    to="/contact"
                    className="block px-4 py-2 text-neutral-800 dark:text-neutral-200 hover:bg-[#EAF5E5] dark:hover:bg-neutral-900"
                  >
                    Contact &amp; Editorial Desk
                  </Link>
                  <div className="my-1 border-t border-neutral-100 dark:border-neutral-800" />
                  <Link
                    role="menuitem"
                    to="/admin"
                    className="block px-4 py-2 font-semibold text-[#00652E] dark:text-[#4ade80] hover:bg-[#EAF5E5] dark:hover:bg-neutral-900"
                  >
                    Admin Desk (/admin)
                  </Link>
                </div>
              )}
            </div>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setCmdSearchOpen(true)}
              aria-label="Quick search (Ctrl+K)"
              className="hidden sm:inline-flex items-center gap-2 px-2.5 py-1.5 rounded-sm border border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500 dark:text-neutral-400 hover:border-neutral-400 dark:hover:border-neutral-600 transition-colors"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Search</span>
              <kbd className="font-mono-tabular text-[10px] text-neutral-400">⌘K</kbd>
            </button>
            <Link
              to="/epaper"
              onClick={() => trackGrowthEvent('epaper_open', { cta_variant: 'header_nav_cta', language })}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-sm text-xs font-semibold bg-[#00652E] text-white hover:bg-[#00451F] transition-colors whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-3.5 h-3.5" />
              E-Paper
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden p-2 rounded-sm text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Clean Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 px-4 py-4 space-y-4">
            <form onSubmit={handleSearch} className="flex gap-2">
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search news, cities, states..."
                className="flex-1 px-3 py-2 text-sm rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
              />
              <button
                type="submit"
                className="px-3 py-2 rounded-md bg-[#00652E] text-white text-sm font-medium"
              >
                Search
              </button>
            </form>
            <div className="grid grid-cols-2 gap-2 text-sm font-medium">
              <Link to="/" onClick={() => setMobileMenuOpen(false)} className="py-2 px-2 rounded hover:bg-[#EAF5E5] dark:hover:bg-neutral-900">Home</Link>
              <Link to="/epaper" onClick={() => setMobileMenuOpen(false)} className="py-2 px-2 rounded hover:bg-[#EAF5E5] dark:hover:bg-neutral-900">E-Paper</Link>
              <Link to="/national" onClick={() => setMobileMenuOpen(false)} className="py-2 px-2 rounded hover:bg-[#EAF5E5] dark:hover:bg-neutral-900">National</Link>
              <Link to="/states" onClick={() => setMobileMenuOpen(false)} className="py-2 px-2 rounded hover:bg-[#EAF5E5] dark:hover:bg-neutral-900">States &amp; UTs</Link>
              <Link to="/business-sports" onClick={() => setMobileMenuOpen(false)} className="py-2 px-2 rounded hover:bg-[#EAF5E5] dark:hover:bg-neutral-900">Business &amp; Sports</Link>
              <Link to="/guides" onClick={() => setMobileMenuOpen(false)} className="py-2 px-2 rounded hover:bg-[#EAF5E5] dark:hover:bg-neutral-900">Guides &amp; Videos</Link>
              <Link to="/briefing" onClick={() => setMobileMenuOpen(false)} className="py-2 px-2 rounded hover:bg-[#EAF5E5] dark:hover:bg-neutral-900">Audio Briefing</Link>
              <Link to="/timelines" onClick={() => setMobileMenuOpen(false)} className="py-2 px-2 rounded hover:bg-[#EAF5E5] dark:hover:bg-neutral-900">Timelines</Link>
              <Link to="/authors" onClick={() => setMobileMenuOpen(false)} className="py-2 px-2 rounded hover:bg-[#EAF5E5] dark:hover:bg-neutral-900">Authors</Link>
              <Link to="/subscribe" onClick={() => setMobileMenuOpen(false)} className="py-2 px-2 rounded font-medium text-[#00652E] dark:text-[#4ade80] hover:bg-[#EAF5E5] dark:hover:bg-neutral-900">Subscribe (₹49/mo)</Link>
              <Link to="/advertise" onClick={() => setMobileMenuOpen(false)} className="py-2 px-2 rounded font-medium text-[#00652E] dark:text-[#4ade80] hover:bg-[#EAF5E5] dark:hover:bg-neutral-900">Book Ad (₹200/d)</Link>
              <Link to="/contact" onClick={() => setMobileMenuOpen(false)} className="py-2 px-2 rounded hover:bg-[#EAF5E5] dark:hover:bg-neutral-900">Contact</Link>
              <Link to="/admin" onClick={() => setMobileMenuOpen(false)} className="py-2 px-2 rounded font-semibold text-[#00652E] dark:text-[#4ade80] hover:bg-[#EAF5E5] dark:hover:bg-neutral-900">Admin Desk</Link>
            </div>
          </div>
        )}
      </header>

      {/* Quiet Single-Line Hairline Utility Strip (non-sticky) */}
      <div className="bg-white dark:bg-neutral-950 border-b border-neutral-100 dark:border-neutral-900 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500 dark:text-neutral-400">
          <div className="flex flex-wrap items-center gap-2.5 font-mono-tabular">
            <span>{clock.dateLabel}</span>
            <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-700">·</span>
            <span className="font-medium text-[#00652E] dark:text-[#4ade80]">{clock.timeLabel}</span>
            <WeatherWidget />
          </div>

          <div className="flex items-center gap-4 flex-wrap">
            <div
              className="inline-flex items-center gap-2.5"
              role="group"
              aria-label="Language filter"
            >
              {(['all', 'en', 'hi'] as const).map((lang, idx) => (
                <React.Fragment key={lang}>
                  {idx > 0 && <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-700">·</span>}
                  <button
                    type="button"
                    onClick={() => setLanguage(lang)}
                    className={`text-xs transition-colors whitespace-nowrap ${
                      language === lang
                        ? 'text-[#00652E] dark:text-[#4ade80] font-semibold underline underline-offset-4'
                        : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
                    }`}
                  >
                    {lang === 'all' ? 'All' : lang === 'en' ? 'English' : 'हिन्दी'}
                  </button>
                </React.Fragment>
              ))}
            </div>

            <span aria-hidden="true" className="hidden sm:inline text-neutral-200 dark:text-neutral-800">|</span>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setCmdSearchOpen(true)}
                aria-label="Quick search (Ctrl+K)"
                className="sm:hidden inline-flex items-center gap-1 hover:text-[#00652E] dark:hover:text-[#4ade80] transition-colors whitespace-nowrap"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Find</span>
              </button>

              <button
                type="button"
                onClick={() => setSavedDrawerOpen(true)}
                aria-label="Saved stories and pages"
                className="inline-flex items-center gap-1 hover:text-[#00652E] dark:hover:text-[#4ade80] transition-colors whitespace-nowrap"
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span>Saved{savedCount > 0 ? ` (${savedCount})` : ''}</span>
              </button>

              <button
                type="button"
                onClick={toggleDarkMode}
                aria-label="Toggle color theme"
                className="inline-flex items-center gap-1 hover:text-[#00652E] dark:hover:text-[#4ade80] transition-colors"
              >
                {darkMode ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
              </button>

              <button
                type="button"
                onClick={() => setReaderDrawerOpen(true)}
                aria-label="Reader account"
                className="inline-flex items-center gap-1 hover:text-[#00652E] dark:hover:text-[#4ade80] transition-colors whitespace-nowrap"
              >
                <User className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{readerUser ? readerUser.name.split(' ')[0] : 'Account'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Calm Breaking Dispatch Ticker */}
      {breakingNews.length > 0 && (
        <div className="bg-[#00451F] text-white border-b border-[#003417] overflow-hidden no-print">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center h-8">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#fde047] shrink-0 mr-4">
              <span className="w-1.5 h-1.5 rounded-full bg-[#DF2525]" aria-hidden="true" />
              Live
            </span>
            <div className="flex-1 overflow-hidden relative">
              <div className="ticker-track gap-8 text-xs">
                {[...breakingNews, ...breakingNews].map((item, idx) => (
                  <Link
                    key={`${item.id}-${idx}`}
                    to={`/news/${item.slug}`}
                    className="whitespace-nowrap hover:underline text-neutral-100 inline-flex items-center gap-3"
                  >
                    <span>{item.title}</span>
                    <span aria-hidden="true" className="text-[#4ade80]/60">·</span>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Page Content */}
      <main id="main-content" className="flex-1 pb-16 lg:pb-0">{children}</main>

      {/* Clean 3-Column Editorial Footer */}
      <footer className="bg-[#00451F] text-neutral-100 mt-14 mb-14 lg:mb-0 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 md:grid-cols-3 gap-8">
          <div>
            <h2 className="font-editorial text-xl font-bold text-white">Maheep News Portal</h2>
            <p className="mt-1.5 text-sm text-[#EAF5E5]">सच के साथ, जनता के विश्वास के साथ</p>
            <p className="mt-3 text-xs text-neutral-300 leading-relaxed">
              Free bilingual digital newspaper and 25-page daily E-Paper (15 stories per page) covering India’s 28 States, 8 Union Territories, 339 cities, and 50 countries.
            </p>
            <p className="mt-3 text-xs text-neutral-300">Desk: maheepmedia@gmail.com</p>
          </div>

          <div className="grid grid-cols-2 gap-6 text-sm text-neutral-200">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-300 mb-3">E-Paper</h3>
              <ul className="space-y-2">
                <li><Link to="/epaper" className="hover:text-white hover:underline">Daily Broadsheet</Link></li>
                <li><Link to="/epaper?section=beacon" className="hover:text-white hover:underline">The Beacon (National)</Link></li>
                <li><Link to="/epaper?section=our-pride" className="hover:text-white hover:underline">Our Pride (Cities)</Link></li>
                <li><Link to="/epaper?section=worldwire" className="hover:text-white hover:underline">WorldWire (World)</Link></li>
              </ul>
            </div>
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-300 mb-3">Sections</h3>
              <ul className="space-y-2">
                <li><Link to="/national" className="hover:text-white hover:underline">National &amp; States</Link></li>
                <li><Link to="/business-sports" className="hover:text-white hover:underline">Business &amp; Sports</Link></li>
                <li><Link to="/guides" className="hover:text-white hover:underline">Citizen Guides</Link></li>
                <li><Link to="/briefing" className="hover:text-white hover:underline">Audio Briefing</Link></li>
                <li><Link to="/timelines" className="hover:text-white hover:underline">Timelines</Link></li>
                <li><Link to="/authors" className="hover:text-white hover:underline">Authors</Link></li>
                <li><Link to="/subscribe" className="hover:text-white hover:underline">Print &amp; Digital Subscribe</Link></li>
                <li><Link to="/advertise" className="hover:text-white hover:underline">Advertise (₹200/day)</Link></li>
                <li><Link to="/contact" className="hover:text-white hover:underline">Contact</Link></li>
              </ul>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white mb-2">Free Morning Alert</h3>
            <p className="text-xs text-neutral-200 mb-3">
              Get today’s free E-Paper link and top headlines in your inbox every morning.
            </p>
            <form onSubmit={handleNewsletter} className="flex gap-2">
              <input
                type="email"
                required
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                placeholder="Your email address"
                className="flex-1 min-w-0 px-3 py-2 text-sm rounded bg-white text-neutral-900 placeholder:text-neutral-500 focus:outline-none"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded bg-[#159B42] hover:bg-[#128337] text-white text-sm font-semibold transition-colors whitespace-nowrap"
              >
                Send
              </button>
            </form>
            {newsletterMsg && <p className="mt-2 text-xs text-[#EAF5E5]">{newsletterMsg}</p>}
            {newsletterConfirmUrl && (
              <a
                href={newsletterConfirmUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-1 inline-block text-xs underline text-amber-200 font-semibold"
              >
                Confirm Email Alert →
              </a>
            )}
            {newsletterErr && <p className="mt-2 text-xs text-red-200">{newsletterErr}</p>}
          </div>
        </div>

        <div className="border-t border-white/15">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-neutral-300">
            <span>© {new Date().getFullYear()} Maheep News Portal · Free Daily E-Paper</span>
            <div className="flex items-center gap-3">
              <a href="/rss.xml" className="hover:text-white hover:underline">RSS</a>
              <span aria-hidden="true">·</span>
              <a href="/sitemap.xml" className="hover:text-white hover:underline">Sitemap</a>
              <span aria-hidden="true">·</span>
              <a href="/llms.txt" className="hover:text-white hover:underline">llms.txt</a>
              <span aria-hidden="true">·</span>
              <Link to="/admin" className="hover:text-white hover:underline">Admin Desk</Link>
            </div>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Quick-Navigation Bar */}
      <nav
        aria-label="Mobile quick navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-neutral-950/95 backdrop-blur border-t border-neutral-200 dark:border-neutral-800 grid grid-cols-5 text-[11px] font-medium no-print"
      >
        <NavLink
          to="/"
          end
          className={({ isActive }) =>
            `flex flex-col items-center py-2 gap-0.5 ${isActive ? 'text-[#00652E] dark:text-[#4ade80] font-bold' : 'text-neutral-600 dark:text-neutral-400'}`
          }
        >
          <Home className="w-4 h-4" />
          <span>Home</span>
        </NavLink>
        <NavLink
          to="/states"
          className={({ isActive }) =>
            `flex flex-col items-center py-2 gap-0.5 ${isActive ? 'text-[#00652E] dark:text-[#4ade80] font-bold' : 'text-neutral-600 dark:text-neutral-400'}`
          }
        >
          <MapPin className="w-4 h-4" />
          <span>States</span>
        </NavLink>
        <NavLink
          to="/epaper"
          className={({ isActive }) =>
            `flex flex-col items-center py-2 gap-0.5 ${isActive ? 'text-[#00652E] dark:text-[#4ade80] font-bold' : 'text-neutral-600 dark:text-neutral-400'}`
          }
        >
          <BookOpen className="w-4 h-4" />
          <span>E-Paper</span>
        </NavLink>
        <NavLink
          to="/guides"
          className={({ isActive }) =>
            `flex flex-col items-center py-2 gap-0.5 ${isActive ? 'text-[#00652E] dark:text-[#4ade80] font-bold' : 'text-neutral-600 dark:text-neutral-400'}`
          }
        >
          <Compass className="w-4 h-4" />
          <span>Guides</span>
        </NavLink>
        <NavLink
          to="/search"
          className={({ isActive }) =>
            `flex flex-col items-center py-2 gap-0.5 ${isActive ? 'text-[#00652E] dark:text-[#4ade80] font-bold' : 'text-neutral-600 dark:text-neutral-400'}`
          }
        >
          <Search className="w-4 h-4" />
          <span>Search</span>
        </NavLink>
      </nav>

      {showBackTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Scroll back to top"
          className="fixed bottom-16 lg:bottom-6 right-4 z-40 p-2.5 rounded-full bg-[#00652E] hover:bg-[#00451F] text-white shadow-lg transition-transform hover:scale-105 no-print"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
      )}

      {!isOnline && (
        <div className="fixed bottom-16 lg:bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg no-print">
          <WifiOff className="w-3.5 h-3.5" />
          <span>Offline Mode</span>
        </div>
      )}
      <ReaderDrawer />
      <CommandSearchModal open={cmdSearchOpen} onClose={() => setCmdSearchOpen(false)} />
      <SavedReadingDrawer open={savedDrawerOpen} onClose={() => setSavedDrawerOpen(false)} />
    </div>
  );
}
