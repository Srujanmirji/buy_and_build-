import * as SecureStore from 'expo-secure-store';
import { createPicksStore } from './picksStore';

/** The picks on this phone. Apart from `useCompare`, so that the session can clear them without a cycle. */
export const picksStore = createPicksStore(SecureStore, 'compare_homes');
export const PICKS_KEY = ['compare-picks'];
