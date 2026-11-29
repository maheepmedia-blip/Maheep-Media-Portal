import { BookOpen, RotateCcw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { type NewsEdition, usePortal } from '../context/PortalContext.tsx';
import type { StateItem } from '../types/news.ts';
import { CitySelector } from './CitySelector.tsx';

interface EditionDateSelectorProps {
  states?: StateItem[];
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

  return (
    <section
      aria-label="Edition and date filter"
      className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-neutral-200 dark:border-neutral-800"
    >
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
              className={`pb-2 -mb-[13px] text-xs sm:text-[13px] transition-colors whitespace-nowrap shrink-0 border-b-2 ${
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
    </section>
  );
}
