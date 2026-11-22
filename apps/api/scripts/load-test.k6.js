/**
 * k6 load test for the public read API. Run it against STAGING, never production:
 * it sends thousands of requests a second to a database with real users.
 * Setup and how to read the results: docs/engineering/LOAD_TESTING.md
 *
 *   ulimit -n 20000        # k6 opens one connection per virtual user
 *   k6 run -e MODE=smoke -e KEY=$LOAD_TEST_KEY apps/api/scripts/load-test.k6.js
 *
 * MODE   smoke  10 requests/s for 1 minute: does everything answer 200?
 *        ramp   50 → 2,000 requests/s over 15 minutes. Stops itself when p95 latency
 *               passes 500 ms or more than 1% of requests fail: that point is the capacity.
 *        soak   RATE requests/s (default 500) for DURATION (default 15m): memory growth,
 *               pool leaks, or a deploy mid-run (set DURATION=5m RATE=100 for that).
 * KEY    The server's LOAD_TEST_KEY, so requests skip the per-IP read limit. Set it on
 *        staging only, and unset it afterwards.
 * BASE   Defaults to the staging API.
 *
 * The mix is reads only, weighted like browsing: 35% listing search with random city,
 * purpose, type, bedrooms, sort and page; 15% listing detail; 15% catalogue; 10% projects;
 * 10% providers; 5% each for geo areas, geo suggest and service experts. It assumes the
 * listings from scripts/seed-load-test.mjs (codes LT-000001 to LT-020000).
 *
 * Each response's Server-Timing (time inside the API) is recorded as app_time_ms, so
 * "slow API" and "slow network" can be told apart. The end of the report counts
 * responses per status, including 0 for a dropped connection.
 */
import http from 'k6/http';
import { check } from 'k6';
import { Counter, Trend } from 'k6/metrics';

const BASE = __ENV.BASE || 'https://buyandbuild-staging.up.railway.app';
const KEY = __ENV.KEY || '';
const MODE = __ENV.MODE || 'smoke';
const RATE = Number(__ENV.RATE || 500);

const appTime = new Trend('app_time_ms', true);
// One count per HTTP status, and per error such as a reset connection (status 0).
const byStatus = new Counter('resp_by_status');

const scenarios = {
  smoke: { executor: 'constant-arrival-rate', rate: 10, timeUnit: '1s', duration: '1m', preAllocatedVUs: 20, maxVUs: 50 },
  ramp: {
    executor: 'ramping-arrival-rate',
    startRate: 50,
    timeUnit: '1s',
    preAllocatedVUs: 200,
    maxVUs: 2000,
    stages: [
      { target: 200, duration: '2m' },
      { target: 500, duration: '3m' },
      { target: 1000, duration: '4m' },
      { target: 1500, duration: '3m' },
      { target: 2000, duration: '3m' },
    ],
  },
  soak: { executor: 'constant-arrival-rate', rate: RATE, timeUnit: '1s', duration: __ENV.DURATION || '15m', preAllocatedVUs: 300, maxVUs: 1500 },
};

export const options = {
  scenarios: { [MODE]: scenarios[MODE] },
  discardResponseBodies: true,
  thresholds: {
    // The ramp stops itself once it is clearly past capacity.
    http_req_failed: [{ threshold: 'rate<0.01', abortOnFail: MODE === 'ramp', delayAbortEval: '30s' }],
    http_req_duration: [{ threshold: 'p(95)<500', abortOnFail: MODE === 'ramp', delayAbortEval: '30s' }],
    // Never fail: these exist so the end-of-run summary lists a count per status.
    'resp_by_status{status:200}': ['count>=0'],
    'resp_by_status{status:0}': ['count>=0'],
    'resp_by_status{status:500}': ['count>=0'],
    'resp_by_status{status:502}': ['count>=0'],
    'resp_by_status{status:503}': ['count>=0'],
    'resp_by_status{status:504}': ['count>=0'],
    'resp_by_status{status:429}': ['count>=0'],
  },
  summaryTrendStats: ['avg', 'p(50)', 'p(95)', 'p(99)', 'max'],
};

const CITIES = ['pune', 'bengaluru urban', 'mumbai suburban', 'mumbai', 'thane', 'hyderabad', 'chennai', 'kolkata',
  'new delhi', 'gurugram', 'jaipur', 'lucknow', 'mysuru', 'dharwad'];
const PURPOSES = ['rent', 'sale'];
const TYPES = ['', 'apartment', 'builder_floor', 'villa', 'plot', 'pg', 'commercial_office'];
const SORTS = ['', 'recent', 'price_low_high', 'price_high_low'];
const PINCODES = ['411001', '411038', '560001', '560034', '400050', '400601', '500081', '600017', '700019', '110001',
  '122002', '302001', '226001', '570001', '580001'];
const AREA_DISTRICTS = ['PUNE', 'BENGALURU URBAN', 'MUMBAI SUBURBAN', 'HYDERABAD', 'CHENNAI', 'DHARWAD'];
const SUGGEST = ['kor', 'kot', 'whi', 'ban', 'and', 'hin', 'vij', 'sal'];

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const qs = (params) =>
  Object.entries(params).filter(([, v]) => v !== '' && v !== undefined)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');

/** [share, endpoint name, url builder] — shares add to 100. */
const MIX = [
  [35, 'listings_search', () => `/v1/listings/search?${qs({
    city: pick(CITIES), purpose: pick(PURPOSES), propertyType: pick(TYPES),
    bedrooms: Math.random() < 0.4 ? 1 + Math.floor(Math.random() * 4) : '',
    sort: pick(SORTS), limit: 20, offset: 20 * Math.floor(Math.random() * 5),
  })}`],
  [15, 'listing_detail', () => `/v1/listings/public/LT-${String(1 + Math.floor(Math.random() * 20000)).padStart(6, '0')}`],
  [15, 'catalogue', () => `/v1/catalogue/skus?${qs({ pincode: pick(PINCODES), limit: 24, offset: 24 * Math.floor(Math.random() * 4) })}`],
  [10, 'projects_search', () => `/v1/projects/search?${qs({ city: pick(CITIES) })}`],
  [5, 'geo_areas', () => `/v1/geo/areas?district=${encodeURIComponent(pick(AREA_DISTRICTS))}`],
  [5, 'geo_suggest', () => `/v1/geo/suggest?q=${pick(SUGGEST)}`],
  [10, 'providers_search', () => `/v1/providers/search?${qs({ city: pick(CITIES) })}`],
  [5, 'service_experts', () => '/v1/services/experts'],
];

function choose() {
  let roll = Math.random() * 100;
  for (const entry of MIX) {
    roll -= entry[0];
    if (roll < 0) return entry;
  }
  return MIX[0];
}

export default function () {
  const [, name, build] = choose();
  const response = http.get(BASE + build(), {
    headers: KEY ? { 'x-load-test-key': KEY } : {},
    tags: { endpoint: name },
    timeout: '10s',
  });
  check(response, { 'status 200': (r) => r.status === 200 }, { endpoint: name });
  byStatus.add(1, { status: String(response.status), error: response.error_code ? String(response.error_code) : '' });
  const timing = /app;dur=([\d.]+)/.exec(response.headers['Server-Timing'] || '');
  if (timing) appTime.add(Number(timing[1]), { endpoint: name, cache: response.headers['X-Cache'] || 'none' });
}
