import type { IconName } from '../ui/Icon.tsx';
import type { BlockableSubject } from './reportSubjects.ts';

export interface BlockRow {
  icon: IconName;
  text: string;
}

const NO_CONTACT: BlockRow = { icon: 'phone', text: 'They can’t newly get your number, send you enquiries or see your requirements.' };
const BOARD_UNTOLD: BlockRow = { icon: 'bellOff', text: 'They are not told, and your Leads don’t change. You can unblock them in the You tab.' };

/**
 * What a block does, one line each, before it is done. A block from the board or
 * from a response hides things only there, so it never says their leads or what
 * they list leave.
 */
export function blockRows(kind: BlockableSubject['kind'] | 'lead'): BlockRow[] {
  if (kind === 'requirement') return [{ icon: 'block', text: 'Posts like this one from them leave your board.' }, NO_CONTACT, BOARD_UNTOLD];
  if (kind === 'response') return [{ icon: 'block', text: 'Their responses are hidden.' }, NO_CONTACT, BOARD_UNTOLD];
  const leaves =
    kind === 'project' || kind === 'builder'
      ? 'Homes and businesses they list leave your app. Their projects and builder page still show.'
      : 'Their properties and businesses leave your app.';
  return [
    { icon: 'phone', text: 'They won’t be able to reveal your number or send you enquiries.' },
    { icon: 'user', text: 'Their leads leave your Leads.' },
    { icon: 'home', text: leaves },
    { icon: 'bellOff', text: 'They are not told, and nothing is deleted. You can unblock them in the You tab.' },
  ];
}
