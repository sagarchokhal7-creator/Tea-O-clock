import React, { useEffect, useState } from 'react';
import {
  RESTAURANT_IMAGES,
  getProxiedImageUrl,
  normalizeImageUrl,
} from '../../lib/restaurantImages';

interface SmartImageProps extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  src?: string;
  fallback?: string;
}

export const SmartImage: React.FC<SmartImageProps> = ({
  src,
  fallback = RESTAURANT_IMAGES.himalayanMomo,
  onError,
  alt = '',
  referrerPolicy = 'no-referrer',
  ...rest
}) => {
  const normalized = normalizeImageUrl(src);
  const initialSrc = normalized || fallback;

  // stage 0 = direct normalized URL, stage 1 = proxied CDN URL, stage 2 = local fallback
  const [stage, setStage] = useState<0 | 1 | 2>(normalized ? 0 : 2);

  useEffect(() => {
    setStage(normalized ? 0 : 2);
  }, [normalized]);

  const activeSrc =
    stage === 0
      ? initialSrc
      : stage === 1
      ? getProxiedImageUrl(initialSrc)
      : fallback;

  const handleError = (e: React.SyntheticEvent<HTMLImageElement, Event>) => {
    if (
      stage === 0 &&
      /^https?:\/\//i.test(initialSrc) &&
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
      referrerPolicy={referrerPolicy}
      onError={handleError}
    />
  );
};
