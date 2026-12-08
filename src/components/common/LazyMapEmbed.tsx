import React, { useEffect, useRef, useState } from 'react';
import { MapPin, ExternalLink } from 'lucide-react';
import { sanitizeExternalUrl } from '../../lib/urlSafety';

interface LazyMapEmbedProps {
  embedSrc: string;
  directionsUrl?: string;
  title?: string;
  heightClassName?: string;
  className?: string;
  address?: string;
}

export const LazyMapEmbed: React.FC<LazyMapEmbedProps> = ({
  embedSrc,
  directionsUrl = 'https://maps.app.goo.gl/2z7FRzhBmK5haWpD7',
  title = "Tea O'Clock Location Map",
  heightClassName = 'h-64 sm:h-72',
  className = '',
  address = 'Lakeside, Pokhara, Nepal',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [shouldLoad, setShouldLoad] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || shouldLoad) return;

    if (typeof IntersectionObserver === 'undefined') {
      setShouldLoad(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldLoad(true);
          observer.disconnect();
        }
      },
      { rootMargin: '200px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [shouldLoad]);

  const safeDirections = sanitizeExternalUrl(
    directionsUrl,
    'https://maps.app.goo.gl/2z7FRzhBmK5haWpD7'
  );
  const safeEmbed = sanitizeExternalUrl(embedSrc, '');

  return (
    <div
      ref={containerRef}
      className={`relative w-full ${heightClassName} rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 ${className}`}
    >
      {shouldLoad && safeEmbed ? (
        <iframe
          title={title}
          src={safeEmbed}
          className="w-full h-full border-0"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 flex items-center justify-center">
            <MapPin className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-xs">
            <p className="text-sm font-bold text-zinc-900 dark:text-zinc-100">{title}</p>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">{address}</p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {safeEmbed && (
              <button
                type="button"
                onClick={() => setShouldLoad(true)}
                className="min-h-[44px] px-4 rounded-xl bg-zinc-950 dark:bg-zinc-100 text-white dark:text-zinc-950 font-semibold text-xs hover:bg-red-600 dark:hover:bg-red-600 dark:hover:text-white transition-colors"
              >
                Load Interactive Map
              </button>
            )}
            <a
              href={safeDirections}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 font-semibold text-xs inline-flex items-center gap-1.5 hover:border-red-500 transition-colors"
            >
              <span>Open in Google Maps</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      )}
    </div>
  );
};
