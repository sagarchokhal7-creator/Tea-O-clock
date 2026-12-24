import React, { useEffect, useRef, useState } from 'react';
import {
  Image as ImageIcon,
  HelpCircle,
  ExternalLink,
  Loader2,
  CheckCircle2,
  ClipboardPaste,
  AlertCircle,
} from 'lucide-react';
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
  fit?: 'cover' | 'contain';
  showPasteButton?: boolean;
}

export const ImageInput: React.FC<Props> = ({
  label,
  value,
  onChange,
  placeholder = 'Paste any image link (Google Drive, Imgur, Postimages, Dropbox, CDN...)',
  required = false,
  fit = 'cover',
  showPasteButton = true,
}) => {
  const [showHelper, setShowHelper] = useState(false);
  const [previewStage, setPreviewStage] = useState<'direct' | 'proxy' | 'fallback'>('direct');
  const [resolving, setResolving] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const [errorNote, setErrorNote] = useState('');
  const lastTriedResolveRef = useRef<string>('');
  const latestOnChangeRef = useRef(onChange);
  latestOnChangeRef.current = onChange;

  const trimmedRaw = value.trim();
  const normalizedValue = normalizeImageUrl(value);
  const isInvalidScheme = Boolean(trimmedRaw) && /^(javascript|data|vbscript|file|blob):/i.test(trimmedRaw);
  const hasUnsafeInput =
    Boolean(trimmedRaw) &&
    (isInvalidScheme || !normalizedValue || !isValidImageUrl(normalizedValue));

  useEffect(() => {
    setPreviewStage('direct');
    setStatusNote('');
    setErrorNote('');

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
          if (cancelled) return;
          if (extracted && extracted !== normalizedValue) {
            latestOnChangeRef.current(extracted);
            setStatusNote('Direct image link extracted automatically.');
          } else {
            setErrorNote(
              'Could not extract a direct image from this page link. Copy the Direct Image Link (ending in .jpg/.png/.webp) or make sure the share link is public.'
            );
          }
        })
        .catch(() => {
          if (!cancelled) {
            setErrorNote(
              'Could not load image details from this link. Paste the direct HTTPS image URL instead.'
            );
          }
        })
        .finally(() => {
          if (!cancelled) setResolving(false);
        });

      return () => {
        cancelled = true;
      };
    }
  }, [normalizedValue]);

  const applyPastedOrTypedText = (rawVal: string) => {
    setErrorNote('');
    const trimmed = rawVal.trim();
    if (!trimmed) {
      onChange('');
      return;
    }
    if (/^(javascript|data|vbscript|file|blob):/i.test(trimmed)) {
      setStatusNote('');
      onChange(rawVal);
      setErrorNote(
        'Base64 or local file data cannot be saved. Upload to Postimages, ImgBB, or Google Drive and paste the link.'
      );
      return;
    }
    const normalized = normalizeImageUrl(trimmed);
    if (normalized && normalized !== trimmed && rawVal.length > 10) {
      onChange(normalized);
      setStatusNote('Link converted to direct HTTPS image URL.');
    } else {
      onChange(rawVal);
    }
  };

  const handleInputChange = (rawVal: string) => {
    applyPastedOrTypedText(rawVal);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const plain = e.clipboardData?.getData('text/plain')?.trim() || '';
    const html = e.clipboardData?.getData('text/html')?.trim() || '';

    if (plain) {
      if (/^(javascript|data|vbscript|file|blob):/i.test(plain)) {
        setStatusNote('');
        setErrorNote(
          'Base64 or local image data cannot be saved directly. Upload to Postimages, ImgBB, or Google Drive and paste the share URL.'
        );
        return;
      }
      const normalized = normalizeImageUrl(plain);
      if (normalized) {
        e.preventDefault();
        onChange(normalized);
        setErrorNote('');
        setStatusNote(
          normalized !== plain
            ? 'Pasted link converted to direct HTTPS image URL.'
            : 'Image link pasted.'
        );
        return;
      }
    }

    if (html) {
      const htmlMatch = html.match(/<img[^>]+src=["']([^"']+)["']/i);
      if (htmlMatch?.[1]) {
        const extractedUrl = normalizeImageUrl(htmlMatch[1]);
        if (extractedUrl) {
          e.preventDefault();
          onChange(extractedUrl);
          setErrorNote('');
          setStatusNote('Extracted image link from copied image.');
          return;
        }
      }
    }

    const hasImageFile = Array.from(e.clipboardData?.items || []).some((item) =>
      item.type.startsWith('image/')
    );
    if (hasImageFile && !plain) {
      e.preventDefault();
      setStatusNote('');
      setErrorNote(
        'Clipboard contains a raw image file. Upload it to Postimages, ImgBB, or Google Drive (Anyone with link), then paste the link here.'
      );
      setShowHelper(true);
    }
  };

  const handleClipboardButtonClick = async () => {
    setErrorNote('');
    try {
      if (!navigator.clipboard?.readText) {
        setErrorNote('Click inside the box and press Ctrl+V (or Cmd+V) to paste your image link.');
        return;
      }
      const clipText = (await navigator.clipboard.readText()).trim();
      if (!clipText) {
        setErrorNote(
          'No link found in clipboard. Copy an image URL (or right-click an image and Copy Image Address), then paste it here.'
        );
        return;
      }
      applyPastedOrTypedText(clipText);
    } catch {
      setErrorNote('Click inside the box and press Ctrl+V (or Cmd+V) to paste your image link.');
    }
  };

  const handleBlur = () => {
    if (!trimmedRaw) return;
    const normalized = normalizeImageUrl(trimmedRaw);
    if (normalized && normalized !== value) {
      onChange(normalized);
    } else if (!normalized || !isValidImageUrl(normalized)) {
      setStatusNote('');
      setErrorNote(
        'Invalid image link. Paste a direct https:// image URL or a public link from Google Drive, Postimages, ImgBB, Imgur, or Dropbox.'
      );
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
            setErrorNote('');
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
            , or{' '}
            <a
              href="https://imgbb.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-red-600 dark:text-red-400 font-bold underline inline-flex items-center gap-0.5"
            >
              ImgBB <ExternalLink className="w-2.5 h-2.5" />
            </a>{' '}
            links — share links are converted automatically.
          </p>
        </div>
      )}

      <div className="flex items-center gap-2.5">
        <div className="relative flex-1 min-w-0">
          <input
            type="text"
            value={value}
            onChange={(e) => handleInputChange(e.target.value)}
            onPaste={handlePaste}
            onBlur={handleBlur}
            placeholder={placeholder}
            required={required}
            aria-invalid={hasUnsafeInput || Boolean(errorNote)}
            className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl border ${
              hasUnsafeInput || errorNote
                ? 'border-red-500 dark:border-red-500'
                : 'border-zinc-300 dark:border-zinc-700'
            } bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-red-600 text-base sm:text-xs`}
          />
        </div>

        {showPasteButton && (
          <button
            type="button"
            onClick={handleClipboardButtonClick}
            className="min-h-[44px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-100 font-semibold text-xs flex items-center gap-1.5 shrink-0 transition-colors"
            title="Paste image link from clipboard"
          >
            <ClipboardPaste className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" />
            <span className="hidden sm:inline">Paste</span>
          </button>
        )}

        {/* Live Preview Thumbnail */}
        <div
          className={`rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-700 shrink-0 flex items-center justify-center relative ${
            fit === 'contain'
              ? 'w-16 h-11 bg-white p-0.5'
              : 'w-12 h-11 bg-zinc-100 dark:bg-zinc-800'
          }`}
        >
          {resolving ? (
            <Loader2 className="w-4 h-4 text-red-600 animate-spin" />
          ) : normalizedValue ? (
            <img
              src={previewSrc}
              alt="Preview"
              referrerPolicy="no-referrer"
              className={`w-full h-full ${
                fit === 'contain' ? 'object-contain' : 'object-cover'
              } ${previewStage === 'fallback' ? 'opacity-65' : ''}`}
              onError={handlePreviewError}
            />
          ) : (
            <ImageIcon className="w-4 h-4 text-zinc-400" />
          )}
        </div>
      </div>

      {statusNote && !resolving && !errorNote && !hasUnsafeInput && previewStage !== 'fallback' && (
        <p className="text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{statusNote}</span>
        </p>
      )}
      {errorNote && !resolving && (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400 font-medium leading-relaxed flex items-start gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{errorNote}</span>
        </p>
      )}
      {hasUnsafeInput && !resolving && !errorNote && (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400 font-medium flex items-start gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>
            Please enter a valid public https:// image link (Google Drive, Postimages, ImgBB, Imgur, Dropbox, or direct image URL).
          </span>
        </p>
      )}
      {previewStage === 'fallback' && !resolving && !hasUnsafeInput && !errorNote && (
        <p role="alert" className="text-xs text-amber-700 dark:text-amber-300 font-medium">
          Could not load image preview from this host. Confirm the link points to an image and is publicly viewable (&ldquo;Anyone with the link&rdquo;).
        </p>
      )}
    </div>
  );
};
