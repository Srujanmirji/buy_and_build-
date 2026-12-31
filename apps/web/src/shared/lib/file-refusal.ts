import { fileRefusal } from '@buybuild/utils/listing-form/post-photos';
import { ApiError } from '../api/problem';

/** Why the file just sent can never go up, or null when sending it again may work. */
export const refusalOf = (cause: unknown): string | null =>
  cause instanceof ApiError ? fileRefusal(cause.code, cause.message) : null;
