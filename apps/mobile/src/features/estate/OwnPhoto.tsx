import { Photo } from '@/features/ui/Photo';
import { API_BASE_URL } from '@/lib/config';
import { privateImage, smallCopy } from '@/lib/images';
import { useSessionToken } from '@/lib/useSessionToken';

/** The cover of the owner's own listing, which only they may see while it is not live. */
export function OwnPhoto({ url, isThumb = false, emptyLabel }: { url: string | null; isThumb?: boolean; emptyLabel?: string }) {
  return <Photo {...privateImage(isThumb ? smallCopy(url) : url, useSessionToken(), API_BASE_URL)} emptyLabel={emptyLabel} />;
}
