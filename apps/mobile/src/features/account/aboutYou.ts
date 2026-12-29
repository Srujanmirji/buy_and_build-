/** "About you", asked once after the first sign-in: what to fix, and in which field. */
export interface AboutYou {
  fullName: string;
  email: string;
  city: string;
  pincode: string;
}

export interface AboutYouProblem {
  field: keyof AboutYou;
  message: string;
}

export function aboutYouProblem({
  fullName,
  email,
  city,
  pincode,
}: AboutYou): AboutYouProblem | null {
  if (fullName.trim().length < 2) return { field: 'fullName', message: 'Please enter your name.' };
  if (city.trim() === '') return { field: 'city', message: 'Please enter your city or district.' };
  if (!/^[1-9][0-9]{5}$/.test(pincode))
    return { field: 'pincode', message: 'Enter a 6-digit pincode.' };
  if (email.trim() !== '' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return { field: 'email', message: 'Enter an email like name@example.com, or leave it empty.' };
  }
  return null;
}
