import { createContext } from 'react';
import type { View } from 'react-native';

/** What a step's field problems are measured with. */
export type Problem = Pick<View, 'measureInWindow'>;

/** The problems showing on the step, so a refused Next can bring the first into sight. */
export const ShownProblems = createContext<Set<Problem> | null>(null);
