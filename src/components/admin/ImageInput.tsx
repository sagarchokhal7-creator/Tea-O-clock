import React, { useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, HelpCircle, ExternalLink, Loader2, CheckCircle2 } from 'lucide-react';
import {
  RESTAURANT_IMAGES,
  extractDirectImageFromPage,
  getProxiedImageUrl,
  isWebpageShareLink,
  normalizeImageUrl,
} from '../../lib/restaurantImages';
import { isValidHttpsUrl, isValidImageUrl } from '../../lib/urlSafety';

interface Props {
  label: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  required?: boolean;
}

export const ImageInput: React.FC<Props> = ({
  label,
  value,
  onChange,
  placeholder = 'Paste any image link (Google Drive, Imgur, Unsplash, Dropbox, CDN...)',
  required = false,
}) => {
  const [showHelper, setShowHelper] = useState(false);
  const [previewStage, setPreviewStage] = useState<'direct' | 'proxy' | 'fallback'>('direct');
  const [resolving, setResolving] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const lastTriedResolveRef = useRef<string>('');
  const latestOnChangeRef = useRef(onChange);
  latestOnChangeRef.current = onChange;

  const normalizedValue = normalizeImageUrl(value);

  useEffect(() => {
    setPreviewStage('direct');
    setStatusNote('');

    if (!normalizedValue) return;

    // If user pasted a share webpage link (e.g. ibb.co, postimg.cc, unsplash.com/photos/...),
    // automatically resolve its direct image URL once.
    if (
      isWebpageShareLink(normalizedValue) &&
      lastTriedResolveRef.current !== normalizedValue
    ) {
      lastTriedResolveRef.current = normalizedValue;
      let cancelled = false;
      setResolving(true);
      extractDirectImageFromPage(normalizedValue)
        .then((extracted) => {
          if (cancelled || !extracted || extracted === normalizedValue) return;
          latestOnChangeRef.current(extracted);
          setStatusNote('Direct image link extracted automatically.');
        })
        .finally(() => {
          if (!cancelled) setResolving(false);
        });

      return () => {
        cancelled = true;
      };
    }
  }, [normalizedValue]);

  const trimmedRaw = value.trim();
  const hasUnsafeInput =
    Boolean(trimmedRaw) &&
    (/^(javascript|data|vbscript|file|blob):/i.test(trimmedRaw) ||
      (!normalizedValue && trimmedRaw.length > 0));

  const handleInputChange = (rawVal: string) => {
    const trimmed = rawVal.trim();
    if (!trimmed) {
      onChange('');
      return;
    }
    if (/^(javascript|data|vbscript|file|blob):/i.test(trimmed)) {
      setStatusNote('');
      onChange('');
      return;
    }
    const normalized = normalizeImageUrl(trimmed);
    // Keep user's live typing fluid while immediately upgrading share links on paste
    if (normalized && normalized !== trimmed && rawVal.length > 10) {
      onChange(normalized);
      setStatusNote('Link converted to direct HTTPS image URL.');
    } else {
      onChange(rawVal);
    }
  };

  const handleBlur = () => {
    if (!value) return;
    const normalized = normalizeImageUrl(value);
    if (normalized && normalized !== value) {
      onChange(normalized);
    } else if (!isValidImageUrl(value)) {
      onChange('');
    }
  };

  const handlePreviewError = () => {
    if (!normalizedValue) return;

    if (
      previewStage === 'direct' &&
      isValidHttpsUrl(normalizedValue) &&
      lastTriedResolveRef.current !== normalizedValue
    ) {
      lastTriedResolveRef.current = normalizedValue;
      setResolving(true);
      extractDirectImageFromPage(normalizedValue)
        .then((extracted) => {
          if (extracted && extracted !== normalizedValue) {
            latestOnChangeRef.current(extracted);
            setStatusNote('Resolved direct image from pasted link.');
            setPreviewStage('direct');
          } else {
            setPreviewStage('proxy');
          }
        })
        .catch(() => {
          setPreviewStage('proxy');
        })
        .finally(() => {
          setResolving(false);
        });
      return;
    }

    if (
      previewStage === 'direct' &&
      isValidHttpsUrl(normalizedValue) &&
      !normalizedValue.includes('wsrv.nl/')
    ) {
      setPreviewStage('proxy');
      return;
    }

    setPreviewStage('fallback');
  };

  const previewSrc =
    previewStage === 'direct'
      ? normalizedValue
      : previewStage === 'proxy'
      ? getProxiedImageUrl(normalizedValue)
      : RESTAURANT_IMAGES.himalayanMomo;

  return (
    <div className="space-y-1.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <label className="font-bold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
          <span>{label}</span>
          {required && <span className="text-red-600">*</span>}
        </label>
        <button
          type="button"
          onClick={() => setShowHelper(!showHelper)}
          className="text-red-600 dark:text-red-400 hover:underline flex items-center gap-1 text-xs shrink-0 min-h-[36px]"
        >
          <HelpCircle className="w-3.5 h-3.5" />
          <span>Supported Links</span>
        </button>
      </div>

      {showHelper && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-zinc-700 dark:text-zinc-300 space-y-1.5 animate-fadeIn">
          <p className="font-semibold text-red-700 dark:text-red-300">
            Any image link works automatically:
          </p>
          <p>
            Paste direct image URLs, Google Drive share links (set access to Anyone with link),
            Dropbox, Google Images, Unsplash, Pexels,{' '}
            <a
              href="https://imgur.com/upload"
              target="_blank"
              rel="noopener noreferrer"
              className="text-red-600 dark:text-red-400 font-bold underline inline-flex items-center gap-0.5"
            >
              Imgur <ExternalLink className="w-2.5 h-2.5" />
            </a>
            ,{' '}
            <a
              href="https://postimages.org/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-red-600 dark:text-red-400 font-bold underline inline-flex items-center gap-0.5"
            >
              Postimages <ExternalLink className="w-2.5 h-2.5" />
            </a>
            , or ImgBB links — share links are converted automatically.
          </p>
        </div>
      )}

      <div className="flex items-center gap-3">
        <div className="relative flex-1 min-w-0">
          <input
            type="text"
            value={value}
            onChange={(e) => handleInputChange(e.target.value)}
            onBlur={handleBlur}
            placeholder={placeholder}
            required={required}
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-red-600 text-base sm:text-xs"
          />
        </div>

        {/* Live Preview Thumbnail */}
        <div className="w-12 h-11 rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 shrink-0 flex items-center justify-center relative">
          {resolving ? (
            <Loader2 className="w-4 h-4 text-red-600 animate-spin" />
          ) : normalizedValue ? (
            <img
              src={previewSrc}
              alt="Preview"
              referrerPolicy="no-referrer"
              className={`w-full h-full object-cover ${
                previewStage === 'fallback' ? 'opacity-65' : ''
              }`}
              onError={handlePreviewError}
            />
          ) : (
            <ImageIcon className="w-4 h-4 text-zinc-400" />
          )}
        </div>
      </div>

      {statusNote && !resolving && previewStage !== 'fallback' && (
        <p className="text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{statusNote}</span>
        </p>
      )}
      {hasUnsafeInput && !resolving && (
        <p className="text-xs text-amber-600 dark:text-amber-400">
          Only valid HTTPS image links or local asset paths are allowed.
        </p>
      )}
      {previewStage === 'fallback' && !resolving && !hasUnsafeInput && (
        <p className="text-xs text-amber-600 dark:text-amber-400 italic">
          Preview blocked by source host; make sure link is publicly accessible.
        </p>
      )}
    </div>
  );
};
