import React, { useRef, useState } from 'react';
import { Check, Copy, ExternalLink, ShieldCheck } from 'lucide-react';
import firestoreRulesText from '../../../firestore.rules?raw';
import { ACTIVE_FIREBASE_PROJECT_ID } from '../../lib/firebase';
import { useToast } from '../../context/ToastContext';

interface FirestoreRulesPanelProps {
  compact?: boolean;
}

export const FirestoreRulesPanel: React.FC<FirestoreRulesPanelProps> = ({ compact = false }) => {
  const { showToast } = useToast();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [copied, setCopied] = useState(false);

  const handleSelectAll = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.focus();
    el.select();
    el.setSelectionRange(0, el.value.length);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(firestoreRulesText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
      showToast({
        type: 'success',
        title: 'Rules Copied!',
        message: `Open Firebase Console (${ACTIVE_FIREBASE_PROJECT_ID} -> Firestore -> Rules), replace everything, and click Publish.`,
      });
    } catch {
      handleSelectAll();
      try {
        const ok = document.execCommand('copy');
        if (ok) {
          setCopied(true);
          setTimeout(() => setCopied(false), 2500);
          showToast({
            type: 'success',
            title: 'Rules Copied!',
            message: `Open Firebase Console (${ACTIVE_FIREBASE_PROJECT_ID} -> Firestore -> Rules), replace everything, and click Publish.`,
          });
          return;
        }
      } catch {
        // Fallback notice below
      }
      showToast({
        type: 'info',
        title: 'Rules Selected',
        message: 'Clipboard access was blocked — press Ctrl+C (or Cmd+C) to copy the selected rules.',
      });
    }
  };

  const rulesConsoleUrl = `https://console.firebase.google.com/project/${ACTIVE_FIREBASE_PROJECT_ID}/firestore/rules`;

  return (
    <div
      className={`rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xs space-y-3 text-xs ${
        compact ? 'p-4' : 'p-4 sm:p-6'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-100 dark:border-zinc-800 pb-3">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <h3 className="font-serif font-bold text-base text-zinc-950 dark:text-zinc-100">
              Firestore Security Rules
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
              Copy this exact <span className="font-mono">firestore.rules</span> file and paste it
              into Firebase Console &rarr; project{' '}
              <span className="font-mono font-semibold text-zinc-700 dark:text-zinc-200">
                {ACTIVE_FIREBASE_PROJECT_ID}
              </span>{' '}
              &rarr; Firestore Database <span className="font-mono">(default)</span> &rarr;{' '}
              <strong>Rules</strong>, then click <strong>Publish</strong>.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleSelectAll}
            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 font-semibold whitespace-nowrap"
          >
            Select All
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied Rules' : 'Copy Rules'}</span>
          </button>
          <a
            href={rulesConsoleUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-zinc-950 dark:bg-zinc-800 hover:bg-zinc-800 dark:hover:bg-zinc-700 text-white font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <span>Open Rules Console</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      <textarea
        ref={textareaRef}
        readOnly
        aria-label="Firestore security rules"
        value={firestoreRulesText}
        onClick={handleSelectAll}
        rows={compact ? 14 : 20}
        spellCheck={false}
        className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-950 text-zinc-100 font-mono text-[11px] leading-relaxed p-3.5 resize-y focus:outline-none focus:ring-2 focus:ring-red-600/40"
      />
    </div>
  );
};
