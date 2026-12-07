import React, { useState, useEffect } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { FaqItem } from '../types';
import { usePageContent } from '../hooks/usePageContent';
import { TableSkeleton } from '../components/common/SkeletonLoader';
import { ChevronDown, ChevronUp, HelpCircle } from 'lucide-react';

export const FaqPage: React.FC = () => {
  const { getSection } = usePageContent('faq');
  const headerSec = getSection('header');
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'faqs'),
      (snap) => {
        const source = snap.docs.map((d) => ({ ...(d.data() as FaqItem), id: d.id }));
        const activeList = source
          .filter((f) => f.active)
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        setFaqs(activeList);
        setLoading(false);
      },
      (err) => {
        console.error('Failed to load FAQs:', err);
        setFaqs([]);
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 pb-20 space-y-8">
      {headerSec?.visible !== false && (
        <div className="text-center max-w-xl mx-auto space-y-2">
          {headerSec?.subtitle && (
            <span className="text-xs uppercase font-bold tracking-widest text-red-600 dark:text-red-400">
              {headerSec.subtitle}
            </span>
          )}
          <h1 className="font-serif text-3xl sm:text-5xl font-bold text-zinc-950 dark:text-zinc-100">
            {headerSec?.title || 'Frequently Asked Questions'}
          </h1>
          {headerSec?.description && (
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {headerSec.description}
            </p>
          )}
        </div>
      )}

      {loading ? (
        <TableSkeleton rows={4} />
      ) : faqs.length === 0 ? (
        <div className="p-10 text-center bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400">
          <HelpCircle className="w-10 h-10 mx-auto mb-2 text-zinc-300 dark:text-zinc-600" />
          <p className="text-xs font-semibold">No FAQs published at this time.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {faqs.map((faq, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div
                key={faq.id || idx}
                className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 overflow-hidden"
              >
                <button
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  className="w-full p-5 text-left flex items-center justify-between gap-4 font-serif font-bold text-base text-zinc-950 dark:text-zinc-100 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                >
                  <span>{faq.question}</span>
                  {isOpen ? (
                    <ChevronUp className="w-5 h-5 text-red-600 shrink-0" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-zinc-400 shrink-0" />
                  )}
                </button>

                {isOpen && (
                  <div className="px-5 pb-5 pt-1 text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed border-t border-zinc-100 dark:border-zinc-800/60 animate-fadeIn">
                    {faq.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
