export interface CityOption {
  name: string;
  state: string;
  pincode: string;
  lat: number;
  lng: number;
  popular?: boolean;
}

export const CITIES_LIST: CityOption[] = [
  {
    name: 'Hyderabad',
    state: 'Telangana',
    pincode: '500001',
    lat: 17.385,
    lng: 78.4867,
    popular: true,
  },
  {
    name: 'Hubballi–Dharwad',
    state: 'Karnataka',
    pincode: '580020',
    lat: 15.3647,
    lng: 75.124,
    popular: true,
  },
  {
    name: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560001',
    lat: 12.9716,
    lng: 77.5946,
    popular: true,
  },
  {
    name: 'Mumbai',
    state: 'Maharashtra',
    pincode: '400001',
    lat: 19.076,
    lng: 72.8777,
    popular: true,
  },
  {
    name: 'Pune',
    state: 'Maharashtra',
    pincode: '411001',
    lat: 18.5204,
    lng: 73.8567,
    popular: false,
  },
  {
    name: 'Delhi NCR',
    state: 'Delhi',
    pincode: '110001',
    lat: 28.6139,
    lng: 77.209,
    popular: false,
  },
  {
    name: 'Chennai',
    state: 'Tamil Nadu',
    pincode: '600001',
    lat: 13.0827,
    lng: 80.2707,
    popular: false,
  },
  {
    name: 'Kolkata',
    state: 'West Bengal',
    pincode: '700001',
    lat: 22.5726,
    lng: 88.3639,
    popular: false,
  },
  {
    name: 'Ahmedabad',
    state: 'Gujarat',
    pincode: '380001',
    lat: 23.0225,
    lng: 72.5714,
    popular: false,
  },
];

const LOCATION_STORAGE_KEY = 'buybuild_selected_city';

// Helper to get initial city
export function getStoredCity(): string {
  try {
    const stored = localStorage.getItem(LOCATION_STORAGE_KEY);
    if (stored && CITIES_LIST.some((c) => c.name === stored)) {
      return stored;
    }
  } catch {
    // Ignore storage error
  }
  return 'Hyderabad';
}

// Helper to set stored city
export function setStoredCity(cityName: string): void {
  try {
    localStorage.setItem(LOCATION_STORAGE_KEY, cityName);
    window.dispatchEvent(new CustomEvent('buybuild:location-changed', { detail: cityName }));
  } catch {
    // Ignore storage error
  }
}

// Distance helper to find nearest city from GPS coordinates
function findNearestCity(lat: number, lng: number): CityOption {
  let nearest = CITIES_LIST[0];
  let minDistance = Infinity;

  for (const city of CITIES_LIST) {
    const dLat = city.lat - lat;
    const dLng = city.lng - lng;
    const dist = Math.sqrt(dLat * dLat + dLng * dLng);
    if (dist < minDistance) {
      minDistance = dist;
      nearest = city;
    }
  }

  return nearest;
}

// Geolocation Detection Service
export function detectBrowserLocation(): Promise<{ cityName: string; isApprox: boolean }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Geolocation is not supported by your browser'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        const nearestCity = findNearestCity(latitude, longitude);
        setStoredCity(nearestCity.name);
        resolve({ cityName: nearestCity.name, isApprox: false });
      },
      () => {
        // Fallback for denied permissions or error: default to Hubballi-Dharwad / Hyderabad demo detection
        const fallbackCity = 'Hubballi–Dharwad';
        setStoredCity(fallbackCity);
        resolve({ cityName: fallbackCity, isApprox: true });
      },
      { timeout: 8000, maximumAge: 60000, enableHighAccuracy: true },
    );
  });
}
