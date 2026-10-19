# Server rendering

The website renders on the server. Before this, `/properties` arrived as an empty
shell: fetched raw, the page contained no listing text at all, so a crawler saw
nothing and a WhatsApp link preview had nothing to quote. Every locality and
builder page in the properties plan depends on this being fixed first.

The research behind the choice is in `docs/research/properties/architecture.md`
(option **a**: React Router 7 framework mode, which we were already one package
away from).

## How it is put together

| Piece | File |
| --- | --- |
| Framework config — `ssr: true`, `appDirectory: 'src'`, the Vercel preset | `frontend/react-router.config.ts` |
| The document (what `index.html` used to be) | `frontend/src/root.tsx` |
| The server render, and the per-request CSP nonce | `frontend/src/entry.server.tsx` |
| Hydration | `frontend/src/entry.client.tsx` |
| The route table (what `routes/router.tsx` used to be) | `frontend/src/routes.ts` |
| Where `/v1` is, per side | `frontend/src/lib/apiOrigin.ts` |
| How long the edge may hold a public page | `frontend/src/lib/publicPageCache.ts` |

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

`frontend/vercel.json` names the framework — `"framework": "react-router"`.
Without it Vercel falls back to the project's own setting, which is still the
static Vite one: the build succeeds, and then the deploy fails looking for a
`dist/` directory that framework mode never produces.

## Deployment needs two things

Neither is in the repo, because neither can be guessed:

1. **`/v1` must reach the API from the site's own origin.** The browser calls
   `/v1/...` on a relative path so the session cookie stays first-party and the
   CSP can keep `connect-src 'self'`. Add the rewrite to
   `frontend/vercel.json` with the API's real address:

   ```json
   "rewrites": [{ "source": "/v1/:path*", "destination": "https://<the-api-host>/v1/:path*" }]
   ```

   The old catch-all rewrite to `index.html` is gone — the server answers every
   route now, and that rewrite would have swallowed `/v1` anyway.

2. **`API_ORIGIN` must be set on Vercel**, to the same API address. A loader runs
   on the server, where a relative path means nothing. Locally it defaults to
   `http://localhost:4000`; in production it is required and the render fails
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

## Two things worth knowing

**`*.client.ts` is a reserved name now.** Framework mode strips any module named
`*.client.ts` out of the server build, which made nine API clients vanish
mid-render. They are `*.api.ts` instead. Do not name a module `*.client.ts`
unless you mean "never runs on the server".

**The policy moved.** `Content-Security-Policy` is set per request in
`entry.server.tsx`, with a nonce for the hydration script, and is no longer in
`vercel.json` — two policies would be intersected by the browser, and the one in
the file had no way to allow a nonce.

## Not done here

- **schema.org `RealEstateListing` / `BreadcrumbList`.** JSON-LD is a `<script>`,
  so it needs the request's nonce to reach a component. Worth doing with the
  sitemap, as one SEO piece.
- **A sitemap generated from the database**, and a `robots.txt` that points at it.
- **Purging a listing's cached page when it changes.** It expires in ten minutes
  (`publicPageCache.ts`); a seller editing a listing waits that long to see it
  from a cold cache.
