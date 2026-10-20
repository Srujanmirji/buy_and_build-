import { useState } from 'react';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';

/** Missing imagery is explicit; a stock photograph must never pose as a real listing. */
export function MarketplaceImage({
  src,
  alt,
  kind = 'home',
}: {
  src?: string;
  alt: string;
  kind?: 'home' | 'box' | 'tool';
}) {
  const [failedSource, setFailedSource] = useState<string>();
  return (
    <div className="marketplace-image">
      {src && failedSource !== src ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          onError={() => setFailedSource(src)}
        />
      ) : (
        <div className="marketplace-image-fallback">
          <MarketplaceIcon name={kind} />
          <span>Buy N Build</span>
          <small>Photo not provided</small>
        </div>
      )}
    </div>
  );
}
