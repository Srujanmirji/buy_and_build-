// Hubballi and Dharwad share a postal district. The registration form needs
// town-level choices, since some postal office names omit their town.
const hubballiAreas = [
  'Deshpande Nagar',
  'Gokul Road',
  'Hosur',
  'Keshwapur',
  'Unkal',
  'Vidyanagar',
];

const dharwadAreas = ['Hosayellapur', 'Kelgeri', 'Malmaddi', 'Navalur', 'Saptapur', 'Vidyagiri'];

export function registrationCityAreas(city: string): readonly string[] | undefined {
  switch (city.trim().toLowerCase()) {
    case 'hubli':
    case 'hubballi':
      return hubballiAreas;
    case 'dharwad':
    case 'dharwar':
      return dharwadAreas;
    default:
      return undefined;
  }
}
