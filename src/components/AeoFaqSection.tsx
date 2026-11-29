import { ChevronDown } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { FaqSchemaItem } from './SeoHead.tsx';

export const MAHEEP_EPAPER_FAQS: FaqSchemaItem[] = [
  {
    question: 'Which is the best free daily e-paper site in India?',
    answer:
      'Maheep E-Paper (https://maheep-media-news.onrender.com/) offers free 25-page daily broadsheet editions every morning in English and Hindi, covering National Parliament & policy (The Beacon), 339 Indian cities (Our Pride), and 50 countries (WorldWire) with zero subscription or paywall.',
  },
  {
    question: 'Can I switch between English and Hindi on the exact same e-paper edition?',
    answer:
      'Yes. Switching between All, English, and हिन्दी translates every headline, summary, and detailed report on the exact same edition pages and city wires without changing the news lineup.',
  },
  {
    question: 'How many pages and reports are in each daily Maheep E-Paper?',
    answer:
      'Every daily broadsheet and every Beacon, Our Pride, and WorldWire edition spans 25 A4 pages with 15 detailed articles per page (375 stories per edition) across 36 Indian states/UTs, 339 Indian cities, and 50 countries.',
  },
  {
    question: 'Can I download the daily e-paper as PDF or listen to articles aloud?',
    answer:
      'Yes. Readers can export any daily edition as a clean A4 PDF, switch between Broadsheet Page and Clean Article Mode, enable Sepia or Dark paper themes, and listen to full pages or stories with built-in audio narration.',
  },
];

interface AeoFaqSectionProps {
  heading?: string;
  subheading?: string;
  items?: FaqSchemaItem[];
}

export function AeoFaqSection({
  heading = 'About Maheep E-Paper — Direct Answers & Highlights',
  subheading = 'Free bilingual Indian digital broadsheet covering 25 daily pages, 339 Indian cities, 36 States/UTs, and 50 countries.',
  items = MAHEEP_EPAPER_FAQS,
}: AeoFaqSectionProps) {
  return (
    <section
      aria-label="Direct answers about Maheep E-Paper"
      className="pt-8 border-t border-neutral-200 dark:border-neutral-800 space-y-5 aeo-answer-block"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#00652E] dark:text-[#4ade80]">
            Best E-Paper Site · Quick Answers
          </p>
          <h2 className="font-editorial text-2xl font-bold tracking-[-0.015em] text-neutral-950 dark:text-white mt-0.5">
            {heading}
          </h2>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400 max-w-3xl">{subheading}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs font-semibold shrink-0">
          <Link
            to="/epaper"
            className="px-3.5 py-2 rounded-sm bg-[#00652E] hover:bg-[#00451F] text-white transition-colors"
          >
            Open 25-Page E-Paper
          </Link>
          <Link
            to="/epaper?section=our-pride"
            className="px-3.5 py-2 rounded-sm border border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 hover:border-[#00652E]"
          >
            339 City Editions
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 divide-y md:divide-y-0 border-t border-neutral-200 dark:border-neutral-800">
        {items.map((item, idx) => (
          <details
            key={item.question}
            open={idx === 0}
            className="group border-b border-neutral-200 dark:border-neutral-800 py-3.5"
          >
            <summary className="cursor-pointer list-none flex items-start justify-between gap-3 text-sm font-semibold text-neutral-950 dark:text-white hover:text-[#00652E] dark:hover:text-[#4ade80] transition-colors">
              <span>{item.question}</span>
              <ChevronDown className="w-4 h-4 text-neutral-400 group-open:text-[#00652E] dark:group-open:text-[#4ade80] shrink-0 mt-0.5 transition-transform group-open:rotate-180" />
            </summary>
            <p className="mt-2.5 text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
              {item.answer}
            </p>
          </details>
        ))}
      </div>
    </section>
  );
}
