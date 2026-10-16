# Speed test — NoBroker vs MagicBricks vs 99acres vs us

Google PageSpeed Insights, mobile, 16 Oct 2026 ~12:05 IST. Two kinds of numbers:

- **Real visitors** — Chrome users' actual experience over the last 28 days (Chrome UX Report).
  This is what Google uses for ranking. Passing needs page drawn (LCP) ≤ 2.5 s, response to a
  tap (INP) ≤ 200 ms, and layout shift (CLS) ≤ 0.1.
- **Lab** — one load on an emulated Moto G Power over slow 4G. Useful for *why*, noisy run to run.

Google's servers did the loading; MagicBricks and 99acres block our own browser but not this.

## Real visitors (28 days)
| Page | Verdict | Page drawn | Tap response | Layout shift | First byte |
|---|---|---|---|---|---|
| **99acres** home | ✅ Passed | 2.2 s | 115 ms | 0 | 1.0 s |
| **99acres** Bangalore sale search | ✅ Passed | 2.0 s | 162 ms | 0.02 | 1.2 s |
| **MagicBricks** home | ❌ Failed | 2.7 s | 148 ms | 0.07 | 1.6 s |
| **MagicBricks** Bangalore sale search | ✅ Passed | 2.2 s | 180 ms | 0.02 | 0.8 s |
| **NoBroker** home | ❌ Failed | 2.4 s | **395 ms** | 0.06 | 0.6 s |
| **NoBroker** Koramangala sale search | ❌ Failed | 1.5 s | n/a | **0.2** | 0.5 s |
| **Us** (live site) | no data | — | — | — | — |

## Lab (one emulated phone)
| Page | Score | Page drawn | Main thread blocked | Page weight | JS run time |
|---|---|---|---|---|---|
| 99acres search | **81** | 3.5 s | 220 ms | **2.7 MB** | 1.5 s |
| 99acres home | 67 | 10.1 s | 250 ms | — | — |
| MagicBricks home | 68 | 3.3 s | 740 ms | 5.0 MB | 1.8 s |
| MagicBricks search | 60 | 2.6 s | 1,420 ms | — | 3.0 s |
| NoBroker home | 46 | 9.5 s | 1,590 ms | — | 2.7 s |
| NoBroker search | 38 | 5.9 s | 2,330 ms | **7.3 MB** | **5.4 s** |
| Us — home | 75 | 4.8 s | 0 ms | 5.3 MB | — |
| Us — /properties | 78 | 3.9 s | 0 ms | 2.9 MB | — |

## Reading it
- **99acres is the fastest and most consistent**: both pages pass for real users, the lightest
  search page (2.7 MB), and the least JavaScript. Its servers are slower to answer (first byte
  1.0–1.2 s) but the page is light enough to make up for it.
- **NoBroker is fast to answer but heavy to use**: quickest first byte (0.5–0.6 s — the 2-hour edge
  cache working), then 7 MB and 5 s of JavaScript, so taps lag (395 ms) and content jumps (0.2).
  Fast servers can't rescue a heavy page.
- **MagicBricks sits between**: its search passes, its homepage misses on how long the main image takes.
- **Us:** no real-visitor data yet (no traffic). The lab score is flattering because the live site
  can't reach the API — nothing loads — and Google still sees an empty page (see `architecture.md`).
  The 5.3 MB homepage is heavy before any listings exist; first content at 3.3–3.6 s is slow
  because the browser must download and run the app before showing anything.

## Targets for us
Aim to be 99acres-light with NoBroker's caching:
- Search and listing pages under **2.5 MB**, under **1.5 s** of JavaScript on a mid-range phone.
- Server-rendered HTML cached at the edge, so the first byte stays under **0.8 s**.
- Pass all three real-visitor checks on mobile before spending on ads or SEO.
- Re-run this test after the server-rendering work and after the photo pipeline lands.

Report links (Google keeps them for a while):
[99acres home](https://pagespeed.web.dev/analysis/https-www-99acres-com/qbgvkn05ax?form_factor=mobile) ·
[99acres search](https://pagespeed.web.dev/analysis/https-www-99acres-com-property-for-sale-in-bangalore-ffid/22fwai2ne2?form_factor=mobile) ·
[MagicBricks home](https://pagespeed.web.dev/analysis/https-www-magicbricks-com/k55c26af55?form_factor=mobile) ·
[MagicBricks search](https://pagespeed.web.dev/analysis/https-www-magicbricks-com-property-for-sale-residential-real-estate/o3l4gkzd2c?form_factor=mobile) ·
[NoBroker home](https://pagespeed.web.dev/analysis/https-www-nobroker-in/59qdv8461h?form_factor=mobile) ·
[NoBroker search](https://pagespeed.web.dev/analysis/https-www-nobroker-in-flats-for-sale-in-koramangala_bangalore/eqkjpoi31u?form_factor=mobile) ·
[Us home](https://pagespeed.web.dev/analysis/https-buy-and-build-web-vercel-app/hrzes79qjk?form_factor=mobile) ·
[Us /properties](https://pagespeed.web.dev/analysis/https-buy-and-build-web-vercel-app-properties/8uvrrbekjp?form_factor=mobile)
