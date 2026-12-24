import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { PageContent, PageSection } from '../types';
import { DEFAULT_PAGES_CONTENT } from '../lib/seedData';

function mergeSections(defaults: PageSection[], saved?: PageSection[]): PageSection[] {
  if (!Array.isArray(saved) || saved.length === 0) return defaults;
  const savedMap = new Map(saved.map((s) => [s.id, s]));
  const merged = defaults.map((defSec) => {
    const match = savedMap.get(defSec.id);
    if (!match) return defSec;
    return {
      ...defSec,
      ...match,
      extra:
        defSec.extra || match.extra
          ? { ...(defSec.extra || {}), ...(match.extra || {}) }
          : undefined,
    };
  });
  saved.forEach((s) => {
    if (!defaults.some((d) => d.id === s.id)) {
      merged.push(s);
    }
  });
  return merged;
}

export function mergePageContent(pageId: string, remote?: Partial<PageContent>): PageContent {
  const def = DEFAULT_PAGES_CONTENT[pageId] || {
    pageId,
    title: "Tea O'Clock",
    metaDescription: '',
    sections: [],
    updatedAt: '',
  };
  if (!remote) return def;
  return {
    ...def,
    ...remote,
    pageId,
    sections: mergeSections(def.sections || [], remote.sections),
  };
}

export function usePageContent(pageId: string) {
  const [content, setContent] = useState<PageContent>(() => mergePageContent(pageId));
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const unsub = onSnapshot(
      doc(db, 'pages', pageId),
      (snap) => {
        if (snap.exists()) {
          setContent(mergePageContent(pageId, snap.data() as Partial<PageContent>));
        } else {
          setContent(mergePageContent(pageId));
        }
        setLoading(false);
      },
      (error) => {
        if (import.meta.env.DEV) {
          console.warn(`[usePageContent] Failed to load page "${pageId}":`, error);
        }
        setContent(mergePageContent(pageId));
        setLoading(false);
      }
    );

    return () => unsub();
  }, [pageId]);

  const getSection = (sectionId: string): PageSection | undefined =>
    content.sections?.find((s) => s.id === sectionId);

  return { content, getSection, loading };
}
