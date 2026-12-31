# Server rendering

The website renders on the server. Before this, `/properties` arrived as an empty
shell: fetched raw, the page contained no listing text at all, so a crawler saw
nothing and a WhatsApp link preview had nothing to quote. Every locality and
builder page in the properties plan depends on this being fixed first.

The research behind the choice is in `docs/research/properties/architecture.md`
(option **a**: React Router 7 framework mode, which we were already one package
away from).

## How it is put together

| Piece                                                                    | File                                           |
| ------------------------------------------------------------------------ | ---------------------------------------------- |
| Framework config — `ssr: true`, `appDirectory: 'src'`, the Vercel preset | `apps/web/react-router.config.ts`              |
| The document (what `index.html` used to be)                              | `apps/web/src/root.tsx`                        |
| The server render, and the per-request CSP nonce                         | `apps/web/src/entry.server.tsx`                |
| Hydration                                                                | `apps/web/src/entry.client.tsx`                |
| The route table (what `routes/router.tsx` used to be)                    | `apps/web/src/routes.ts`                       |
| Where `/v1` is, per side                                                 | `apps/web/src/shared/api/api-origin.ts`        |
| How long the edge may hold a public page                                 | `apps/web/src/shared/lib/public-page-cache.ts` |

Route components are the default export of the page file. Three layouts —
`RequireAuthLayout`, `RequireAdminLayout`, `AgentWorkspaceLayout` — replace the
per-route guard wrappers; they gate on a session that only the browser can see,
so they render a loading state until hydration rather than redirecting everyone
to `/auth` during the server render.

`/properties`, `/properties/:code` and the place pages — `/properties/in`,
`/properties/in/:city`, `/properties/in/:city/:locality` — have loaders, `meta`, a canonical link and
`Cache-Control`. Everything else is rendered on the server but still fetches its
own data in the browser, which is what those screens need: they are private, or
they are not pages a stranger arrives on from a search engine.

## Deployment needs two things

The site runs as the Railway service `web` (`.railway/railway.ts`) under
`react-router-serve`. Both settings below live on that service.

1. **`/v1` must reach the API from the site's own origin.** The browser calls
   `/v1/...` on a relative path so the session cookie stays first-party and the
   CSP can keep `connect-src 'self'`. `apps/web/src/app/proxy/api-proxy.ts`
   forwards those requests to `API_ORIGIN`.

2. **`API_ORIGIN` must be set**, to the API's private-network address. A loader
   runs on the server, where a relative path means nothing. Locally it defaults
   to `http://localhost:4000`; in production it is required and the render fails
   loudly without it rather than silently rendering an empty page.

## Checking it works

With the API on :4000 and the site on :3000:

```bash
curl -s http://localhost:3000/properties | grep -o '<title>[^<]*'
```

That should name the properties page, not "Buy N Build", and the same HTML should
contain listing codes (`PROP-…`). Then:

```bash
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:3000/properties/PROP-0000-000000
```

404, not 200 and not a redirect to `/properties`. A dead listing that answers 200
is a soft 404, and a redirect tells a crawler the listing moved to the list.

## What crawlers are given

- **`/robots.txt`** (`src/seo/robots.ts`) opens everything but the filtered
  `/properties?...` search, and points at the sitemap.
- **`X-Robots-Tag: noindex`** goes out with pages that are someone's own
  (`src/seo/private-pages.ts`). They are not closed in `robots.txt`: a crawler
  that may not read a page never sees its noindex.
- **One canonical address** per public page, from `publicPageTags`
  (`src/shared/lib/page-meta.ts`). A filtered list says noindex instead.
- **`/sitemap.xml`** (`src/seo/sitemap.ts`) is generated from
  `GET /v1/listings/sitemap`: static pages, every published listing, and every
  place page that meets the same three-listing threshold the pages use — so
  nothing in it answers 404. If the API is down it answers 503, not an empty
  file. One file holds 50,000 URLs; past ~45,000 listings it needs to become a
  sitemap index.
- **Breadcrumbs** (`src/seo/breadcrumbs.ts`) on listing and place pages, as
  `application/ld+json` through React Router's `meta`. React Router escapes
  `<`, `>` and `&` inside it, and a data block is never executed, so the script
  policy does not apply to it.
- `RealEstateListing` markup is deliberately absent: no search engine shows
  anything for it, and schema.org does not define price or address on it, so
  it would be markup with nothing to gain and errors to show.

## Two things worth knowing

**`*.client.ts` is a reserved name now.** Framework mode strips any module named
`*.client.ts` out of the server build, which made nine API clients vanish
mid-render. They are `*.api.ts` instead. Do not name a module `*.client.ts`
unless you mean "never runs on the server".

**The policy moved.** `Content-Security-Policy` is set per request in
`entry.server.tsx`, with a nonce for the hydration script, beside the other
security headers that `vercel.json` used to add before the site left Vercel.

## Not done here

- **Purging a listing's cached page when it changes.** It expires in ten minutes
  (`publicPageCache.ts`); a seller editing a listing waits that long to see it
  from a cold cache.
