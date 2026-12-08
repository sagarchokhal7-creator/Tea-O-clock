import React, { useEffect, useState } from 'react';
import {
  RESTAURANT_IMAGES,
  getProxiedImageUrl,
  normalizeImageUrl,
} from '../../lib/restaurantImages';
import { isValidHttpsUrl, sanitizeImageUrl } from '../../lib/urlSafety';

interface SmartImageProps extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  src?: string;
  fallback?: string;
  priority?: boolean;
}

export const SmartImage: React.FC<SmartImageProps> = ({
  src,
  fallback = RESTAURANT_IMAGES.himalayanMomo,
  priority = false,
  onError,
  alt = '',
  loading,
  decoding,
  referrerPolicy = 'no-referrer',
  ...rest
}) => {
  const safeFallback =
    sanitizeImageUrl(fallback, RESTAURANT_IMAGES.himalayanMomo) || RESTAURANT_IMAGES.himalayanMomo;
  const normalized = sanitizeImageUrl(normalizeImageUrl(src), '');
  const initialSrc = normalized || safeFallback;

  // stage 0 = direct normalized URL, stage 1 = proxied CDN URL, stage 2 = local fallback
  const [stage, setStage] = useState<0 | 1 | 2>(normalized ? 0 : 2);

  useEffect(() => {
    setStage(normalized ? 0 : 2);
  }, [normalized]);

  const proxiedSrc = stage === 1 ? getProxiedImageUrl(initialSrc) : '';
  const activeSrc =
    stage === 0 ? initialSrc : stage === 1 && proxiedSrc ? proxiedSrc : safeFallback;

  const handleError = (e: React.SyntheticEvent<HTMLImageElement, Event>) => {
    if (
      stage === 0 &&
      isValidHttpsUrl(initialSrc) &&
      !initialSrc.includes('wsrv.nl/')
    ) {
      setStage(1);
      return;
    }
    if (stage < 2) {
      setStage(2);
      return;
    }
    onError?.(e);
  };

  return (
    <img
      {...rest}
      src={activeSrc}
      alt={alt}
      loading={loading ?? (priority ? 'eager' : 'lazy')}
      decoding={decoding ?? (priority ? 'sync' : 'async')}
      fetchPriority={priority ? 'high' : undefined}
      referrerPolicy={referrerPolicy}
      onError={handleError}
    />
  );
};
