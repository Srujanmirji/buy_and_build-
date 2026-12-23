/**
 * What a deleted account's phone becomes: a number nobody can own, unique per
 * account, so the real number is free to sign up again as a new person.
 *
 * +999 is a country code the ITU has never assigned, and the column's E.164
 * check still holds. Twelve digits from the account id keep it unique.
 * ponytail: 10^12 values, so two deleted accounts colliding is a birthday
 * problem at roughly a million deletions; widen to 14 digits (the E.164 maximum)
 * or make phone nullable if that ever comes near.
 */
export function erasedPhone(userId: string): string {
  const digits = (BigInt(`0x${userId.replace(/-/g, '')}`) % 10n ** 12n).toString().padStart(12, '0');
  return `+999${digits}`;
}
