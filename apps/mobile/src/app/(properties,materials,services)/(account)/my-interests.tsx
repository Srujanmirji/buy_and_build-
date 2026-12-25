import { InterestsPage } from '@/features/trades/InterestsPage';

/** The Interests tab's list, opened from Account in any section, so it has a Back button. */
export default function MyInterests() {
  return <InterestsPage leading="back" />;
}
