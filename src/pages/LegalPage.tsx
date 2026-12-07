import React from 'react';
import { usePageContent } from '../hooks/usePageContent';

const DynamicLegalView: React.FC<{ pageId: 'privacy' | 'terms' }> = ({ pageId }) => {
  const { getSection } = usePageContent(pageId);
  const headerSec = getSection('header');
  const clausesSec = getSection('clauses');
  const items: { heading: string; body: string }[] = Array.isArray(clausesSec?.extra?.items)
    ? clausesSec.extra.items
    : [];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 pb-24 space-y-8 text-zinc-700 dark:text-zinc-300">
      <div className="space-y-2">
        <h1 className="font-serif text-3xl sm:text-4xl font-bold text-zinc-950 dark:text-zinc-100">
          {headerSec?.title || (pageId === 'privacy' ? 'Privacy Policy' : 'Terms & Conditions of Service')}
        </h1>
        <p className="text-xs text-zinc-500">
          {headerSec?.subtitle || 'Last updated: November 2026'}
        </p>
      </div>

      <div className="space-y-4 text-xs leading-relaxed">
        {items.map((clause, idx) => (
          <div key={idx} className="space-y-2">
            <h3 className="font-serif text-base font-bold text-zinc-950 dark:text-zinc-100">
              {clause.heading}
            </h3>
            <p className="whitespace-pre-line">{clause.body}</p>
          </div>
        ))}
      </div>
    </div>
  );
};

export const PrivacyPage: React.FC = () => <DynamicLegalView pageId="privacy" />;

export const TermsPage: React.FC = () => <DynamicLegalView pageId="terms" />;
