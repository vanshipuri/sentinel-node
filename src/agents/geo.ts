// ─── Deterministic geo helpers (Haversine, city coordinates) ────────────────────

const CITY_COORDS: Record<string, [number, number]> = {
  'new york': [40.7128, -74.006],
  london: [51.5074, -0.1278],
  lagos: [6.5244, 3.3792],
  mumbai: [19.076, 72.8777],
  delhi: [28.7041, 77.1025],
  ludhiana: [30.901, 75.8573],
  bangalore: [12.9716, 77.5946],
  bengaluru: [12.9716, 77.5946],
  singapore: [1.3521, 103.8198],
  dubai: [25.2048, 55.2708],
  moscow: [55.7558, 37.6173],
  'sao paulo': [-23.5505, -46.6333],
  tokyo: [35.6762, 139.6503],
  'hong kong': [22.3193, 114.1694],
  sydney: [-33.8688, 151.2093],
  paris: [48.8566, 2.3522],
  berlin: [52.52, 13.405],
  toronto: [43.6532, -79.3832],
  'san francisco': [37.7749, -122.4194],
  chicago: [41.8781, -87.6298],
  lahore: [31.5204, 74.3587],
  karachi: [24.8607, 67.0011],
  nairobi: [-1.2921, 36.8219],
  johannesburg: [-26.2041, 28.0473],
  shanghai: [31.2304, 121.4737],
  bangkok: [13.7563, 100.5018],
  manila: [14.5995, 120.9842],
  jakarta: [-6.2088, 106.8456],
  amsterdam: [52.3676, 4.9041],
  kyiv: [50.4501, 30.5234],
  bucharest: [44.4268, 26.1025],
}

// Country centroid fallback
const COUNTRY_COORDS: Record<string, [number, number]> = {
  US: [39.8, -98.5], GB: [54.0, -2.0], NG: [9.1, 8.7], IN: [22.0, 79.0],
  SG: [1.35, 103.8], AE: [24.0, 54.0], RU: [61.5, 105.0], BR: [-14.2, -51.9],
  JP: [36.2, 138.3], HK: [22.3, 114.2], AU: [-25.3, 133.8], FR: [46.2, 2.2],
  DE: [51.2, 10.4], CA: [56.1, -106.3], PK: [30.4, 69.3], KE: [0.0, 37.9],
  ZA: [-30.6, 22.9], CN: [35.9, 104.2], TH: [15.9, 100.99], PH: [12.9, 121.8],
  ID: [-0.8, 113.9], NL: [52.1, 5.3], UA: [48.4, 31.2], RO: [45.9, 24.97],
}

export function locate(city?: string, country?: string): [number, number] | null {
  if (city) {
    const c = CITY_COORDS[city.trim().toLowerCase()]
    if (c) return c
  }
  if (country) {
    const c = COUNTRY_COORDS[country.trim().toUpperCase()]
    if (c) return c
  }
  return null
}

/** Parse "New York, US" → { city, country } */
export function parseLocation(loc?: string): { city?: string; country?: string } {
  if (!loc) return {}
  const parts = loc.split(',').map((s) => s.trim())
  if (parts.length >= 2) return { city: parts[0], country: parts[parts.length - 1] }
  return { city: parts[0] }
}

/** Haversine distance in km */
export function haversineKm(a: [number, number], b: [number, number]): number {
  const R = 6371
  const dLat = ((b[0] - a[0]) * Math.PI) / 180
  const dLon = ((b[1] - a[1]) * Math.PI) / 180
  const la1 = (a[0] * Math.PI) / 180
  const la2 = (b[0] * Math.PI) / 180
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

// Very small deterministic IP → country heuristic for demo purposes.
const IP_COUNTRY_RANGES: { prefix: string; country: string }[] = [
  { prefix: '197.', country: 'NG' },
  { prefix: '105.112.', country: 'NG' },
  { prefix: '41.', country: 'ZA' },
  { prefix: '49.36.', country: 'IN' },
  { prefix: '103.', country: 'IN' },
  { prefix: '117.', country: 'IN' },
  { prefix: '5.18.', country: 'RU' },
  { prefix: '95.', country: 'RU' },
  { prefix: '73.', country: 'US' },
  { prefix: '98.', country: 'US' },
  { prefix: '24.', country: 'US' },
  { prefix: '81.', country: 'GB' },
  { prefix: '86.', country: 'GB' },
]

export function ipCountryGuess(ip?: string): string | null {
  if (!ip) return null
  for (const r of IP_COUNTRY_RANGES) if (ip.startsWith(r.prefix)) return r.country
  return null
}
