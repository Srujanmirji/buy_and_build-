/** Text filters and choices the post-property steps share. */

/** Digits only, at most `max` of them. */
export const digits = (text: string, max: number) => text.replace(/\D/g, '').slice(0, max);

/** What a rupee field keeps as it is typed; post-terms' `money` parses it to paise. */
export const moneyText = (text: string) => text.replace(/[^\d,.]/g, '');

export const YES_NO = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
] as const;

/** Furnishing and parking, asked of a home, commercial space and a PG alike. */
export const FURNISHING_OPTIONS = [
  { value: 'unfurnished', label: 'Unfurnished' },
  { value: 'semi_furnished', label: 'Semi-furnished' },
  { value: 'fully_furnished', label: 'Fully furnished' },
] as const;

export const PARKING_OPTIONS = [
  { value: 'none', label: 'None' },
  { value: 'two_wheeler', label: 'Bike' },
  { value: 'four_wheeler', label: 'Car' },
  { value: 'both', label: 'Car and bike' },
] as const;
