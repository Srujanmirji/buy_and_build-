/** Text filters and choices the post-property steps share. */

/** Digits only, at most `max` of them. */
export const digits = (text: string, max: number) => text.replace(/\D/g, '').slice(0, max);

/** What a rupee field keeps as it is typed; post-terms' `money` parses it to paise. */
export const moneyText = (text: string) => text.replace(/[^\d,.]/g, '');

export const YES_NO = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
] as const;
