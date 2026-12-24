import { Photo } from '@/features/ui/Photo';
import { API_BASE_URL } from '@/lib/config';
import { privateImage } from '@/lib/images';
import { useSessionToken } from '@/lib/useSessionToken';

/** The cover of the owner's own listing, which only they may see while it is not live. */
export function OwnPhoto({ url, emptyLabel }: { url: string | null; emptyLabel?: string }) {
  return <Photo {...privateImage(url, useSessionToken(), API_BASE_URL)} emptyLabel={emptyLabel} />;
}
