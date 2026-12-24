import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { DEFAULT_FAQS } from '../lib/seedData';
import { FaqItem } from '../types';
import { usePageContent } from '../hooks/usePageContent';
import { TableSkeleton } from '../components/common/SkeletonLoader';
import { ChevronDown, ChevronUp, HelpCircle, ArrowRight } from 'lucide-react';

export const FaqPage: React.FC = () => {
  const { getSection } = usePageContent('faq');
  const headerSec = getSection('header');
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'faqs'), limit(100)),
      (snap) => {
        if (snap.empty) {
          setFaqs(DEFAULT_FAQS.filter((f) => f.active));
        } else {
          const source = snap.docs.map((d) => ({ ...(d.data() as FaqItem), id: d.id }));
          const activeList = source
            .filter((f) => f.active)
            .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
          setFaqs(activeList);
        }
        setLoading(false);
      },
      (error) => {
        if (import.meta.env.DEV) {
          console.warn('[FaqPage] Failed to load FAQs:', error);
        }
        setFaqs(DEFAULT_FAQS.filter((f) => f.active));
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 pb-20 space-y-8">
      {headerSec?.visible !== false && (
        <div className="max-w-xl space-y-1.5 border-b border-zinc-200 dark:border-zinc-800 pb-6">
          {headerSec?.subtitle && (
            <p className="text-xs uppercase font-semibold tracking-[0.12em] text-red-600 dark:text-red-400">
              {headerSec.subtitle}
            </p>
          )}
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-zinc-950 dark:text-zinc-100">
            {headerSec?.title || 'Frequently Asked Questions'}
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {headerSec?.description ||
              'Answers about our Himalayan tea sourcing, menu choices, Pokhara delivery, and online orders.'}
          </p>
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
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  className="w-full min-h-[56px] p-5 text-left flex items-center justify-between gap-4 font-serif font-bold text-base text-zinc-950 dark:text-zinc-100 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                >
                  <span>{faq.question}</span>
                  {isOpen ? (
                    <ChevronUp className="w-5 h-5 text-red-600 shrink-0" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-zinc-400 shrink-0" />
                  )}
                </button>

                {isOpen && (
                  <div className="px-5 pb-5 pt-2 text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed border-t border-zinc-100 dark:border-zinc-800/60 animate-fadeIn">
                    {faq.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="p-6 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-lg font-bold text-zinc-950 dark:text-zinc-100">
            Still have a question?
          </h2>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
            Reach out to our Lakeside team for custom orders, dietary questions, or group gatherings.
          </p>
        </div>
        <Link
          to="/contact"
          className="min-h-[44px] px-5 rounded-xl bg-zinc-950 hover:bg-red-600 dark:bg-red-600 dark:hover:bg-red-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
        >
          <span>Contact Us</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </div>
  );
};
