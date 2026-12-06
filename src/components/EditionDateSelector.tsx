import { BookOpen, Calendar, RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { type NewsEdition, usePortal } from '../context/PortalContext.tsx';
import type { StateItem } from '../types/news.ts';
import { CitySelector } from './CitySelector.tsx';

interface EditionDateSelectorProps {
  states?: StateItem[];
}

interface EditionDateEntry {
  date: string;
  count: number;
}

const DESK_TABS: readonly { id: NewsEdition; label: string }[] = [
  { id: 'all', label: 'All News' },
  { id: 'national', label: 'The Beacon (National)' },
  { id: 'local', label: 'Our Pride (City)' },
  { id: 'international', label: 'WorldWire (World)' },
];

export function EditionDateSelector({ states = [] }: EditionDateSelectorProps) {
  const {
    cities,
    selectedEdition,
    selectedDate,
    selectedLocalState,
    selectedLocalCity,
    setSelectedEdition,
    setSelectedDate,
    setSelectedLocalState,
    selectCityEdition,
    setEditionAndDate,
  } = usePortal();

  const [editionDates, setEditionDates] = useState<EditionDateEntry[]>([]);

  const fmtIst = (d: Date) =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);

  const todayIst = fmtIst(new Date());
  const yesterdayIst = fmtIst(new Date(Date.now() - 86_400_000));
  const hasActiveFilter =
    selectedEdition !== 'all' || Boolean(selectedDate) || Boolean(selectedLocalState) || Boolean(selectedLocalCity);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (selectedEdition !== 'all') params.set('edition', selectedEdition);
    if (selectedEdition === 'local' && selectedLocalState) params.set('state', selectedLocalState);
    if (selectedEdition === 'local' && selectedLocalCity) params.set('city', selectedLocalCity);

    fetch(`/api/edition-dates?${params.toString()}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!active || !Array.isArray(json?.dates)) return;
        setEditionDates((json.dates as EditionDateEntry[]).slice(0, 10));
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [selectedEdition, selectedLocalState, selectedLocalCity]);

  const formatShortDay = (isoDate: string) => {
    if (isoDate === todayIst) return 'Today';
    if (isoDate === yesterdayIst) return 'Yesterday';
    const [y, m, d] = isoDate.split('-').map(Number);
    if (!y || !m || !d) return isoDate;
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      timeZone: 'Asia/Kolkata',
    }).format(new Date(Date.UTC(y, m - 1, d)));
  };

  return (
    <section aria-label="Edition and date filter" className="space-y-2.5 pb-3 border-b border-neutral-200 dark:border-neutral-800">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-5" role="tablist" aria-label="Choose news edition">
          {DESK_TABS.map((tab) => {
            const active = selectedEdition === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedEdition(tab.id)}
                className={`pb-2 lg:-mb-[1px] text-xs sm:text-[13px] transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                  active
                    ? 'border-[#00652E] text-[#00652E] dark:border-[#4ade80] dark:text-[#4ade80] font-bold'
                    : 'border-transparent text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 font-medium'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedEdition === 'local' && states.length > 0 && (
            <select
              aria-label="Filter by State or Union Territory"
              value={selectedLocalState}
              onChange={(e) => setSelectedLocalState(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-800 dark:text-neutral-200 max-w-[160px]"
            >
              <option value="">All States &amp; UTs</option>
              {states.map((st) => (
                <option key={st.id} value={st.slug}>
                  {st.name}
                </option>
              ))}
            </select>
          )}

          {cities.length > 0 && (
            <CitySelector
              value={selectedEdition === 'local' ? selectedLocalCity : ''}
              stateFilter={selectedEdition === 'local' ? selectedLocalState : ''}
              onChange={(city) => selectCityEdition(city?.slug || '', city?.state_slug || '')}
              placeholder="Pick City"
              variant="inline"
              align="right"
              ariaLabel="Filter news by Indian city"
            />
          )}

          {selectedEdition === 'local' && selectedLocalCity && (
            <Link
              to={`/epaper?section=our-pride&city=${encodeURIComponent(selectedLocalCity)}${selectedDate ? `&date=${encodeURIComponent(selectedDate)}` : ''}`}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-sm border border-[#00652E]/50 text-[#00652E] dark:text-[#4ade80] hover:bg-[#00652E] hover:text-white transition-colors whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5" />
              City E-Paper
            </Link>
          )}

          <div className="inline-flex items-center rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setSelectedDate('')}
              className={`px-2 py-0.5 rounded-sm font-medium whitespace-nowrap ${
                selectedDate === '' ? 'bg-[#00652E] text-white' : 'text-neutral-600 dark:text-neutral-300'
              }`}
            >
              Latest
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(todayIst)}
              className={`px-2 py-0.5 rounded-sm font-medium whitespace-nowrap ${
                selectedDate === todayIst ? 'bg-[#00652E] text-white' : 'text-neutral-600 dark:text-neutral-300'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(yesterdayIst)}
              className={`px-2 py-0.5 rounded-sm font-medium whitespace-nowrap ${
                selectedDate === yesterdayIst ? 'bg-[#00652E] text-white' : 'text-neutral-600 dark:text-neutral-300'
              }`}
            >
              Yesterday
            </button>
          </div>

          <input
            aria-label="Pick specific edition date"
            type="date"
            value={selectedDate}
            max={todayIst}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-2 py-1 text-xs font-mono-tabular rounded-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-800 dark:text-neutral-200"
          />

          {hasActiveFilter && (
            <button
              type="button"
              onClick={() => setEditionAndDate('all', '', '', '')}
              title="Reset all filters"
              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-neutral-500 dark:text-neutral-400 hover:text-[#00652E] whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Daily Local Dates Strip for instant day-by-day local news browsing */}
      {(selectedEdition === 'local' || Boolean(selectedDate)) && editionDates.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pt-1 pb-0.5 text-[11px]">
          <span className="inline-flex items-center gap-1 font-semibold text-neutral-500 dark:text-neutral-400 shrink-0 pr-1">
            <Calendar className="w-3 h-3 text-[#00652E] dark:text-[#4ade80]" />
            Daily Desk:
          </span>
          <button
            type="button"
            onClick={() => setSelectedDate('')}
            className={`px-2 py-1 rounded-sm border font-medium whitespace-nowrap shrink-0 transition-colors ${
              selectedDate === ''
                ? 'bg-[#00652E] text-white border-[#00652E]'
                : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-600 dark:text-neutral-300 hover:border-[#00652E]'
            }`}
          >
            All Recent Days
          </button>
          {editionDates.map((entry) => {
            const active = selectedDate === entry.date;
            return (
              <button
                key={entry.date}
                type="button"
                onClick={() => setSelectedDate(entry.date)}
                className={`px-2 py-1 rounded-sm border font-mono-tabular whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#00652E] text-white border-[#00652E] font-semibold'
                    : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-700 dark:text-neutral-300 hover:border-[#00652E]'
                }`}
              >
                {formatShortDay(entry.date)}
                {entry.count > 0 ? ` (${entry.count})` : ''}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
