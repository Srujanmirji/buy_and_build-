# Following a request through the logs

Both services write JSON lines, and a line about a request carries its `requestId`. The web access lines for `/robots.txt`, `/sitemap.xml` and `/__manifest` do not: match those by `path` and time.

## Where the id comes from

- The web server takes the caller's `x-request-id` if it has one (at most 128 characters). Otherwise it makes a UUID.
- Every page it renders, and every data request (`….data`) made when moving between pages, returns that id in the `x-request-id` response header.
- The `/v1` proxy sends the id to the API, and the API logs under the same id. The API returns it to the browser, which shows it in the network tab.
- API calls a page's loaders make while rendering on the server are sent under the page's id too, so one search finds the page and its calls.

## What is logged

| Service | `msg`                                      | When                                                     | Fields                                                             |
| ------- | ------------------------------------------ | -------------------------------------------------------- | ------------------------------------------------------------------ |
| API     | `request completed`                        | every request                                            | `requestId`, `method`, `path`, `route`, `statusCode`, `durationMs` |
| web     | `request completed`                        | every request that is not a static file                  | `requestId`, `method`, `path`, `statusCode`, `durationMs`          |
| API     | `outbound call`                            | MSG91, Cashfree, Apple, Google, Expo or R2 is called     | `service`, `statusCode`, `durationMs`, `error`                     |
| web     | `render failed`                            | a page throws while rendering (500)                      | `requestId`, `method`, `path`, `statusCode`, `err`                 |
| web     | `loader or action failed`                  | a loader or action throws                                | `requestId`, `method`, `path`, `err`                               |
| web     | `API proxy failed` / `API proxy timed out` | the API cannot be reached (502) or takes over 30 s (504) | `requestId`, `method`, `path`, `statusCode`, `err`                 |

The web error lines use `level: 50`, which is pino's error level, so a filter on errors finds lines from both services.

`outbound call` lines have no `requestId`. `durationMs` is the time until the service answered, not until its whole answer had arrived. `error` replaces `statusCode` when there was no answer, and such a line, like a 5xx, is a warning (`level: 40`). No address, body or header is logged.

`path` never includes what follows the `?`: that is where searches go, and staff search by name and phone number.

`route` is the pattern that answered, such as `/v1/orders/:orderCode`. It is absent on a 404. Group by it to count 5xx responses and to measure p95 `durationMs` per route. Group by `path` instead and every order code becomes its own row.

## Tracing a failure

1. Get the id: from `x-request-id` on the failing response in the browser's network tab, or from a web error line.
2. Search the web and API logs for that `requestId`.

## Not set up yet

`/health/recent` on the API answers 503 when, in the last five minutes, at least three requests and 5% of them failed with a 5xx (`ERRORS_HIGH`), or more than 5% of at least 20 reads took over two seconds to start answering (`SLOW`). An outside monitor can watch it ([before launch](before-launch.md), section 6). It does not say which route, and a file cut off part-way is only in the log (`response failed part-way`). Each copy of the API counts only the requests it answered, so in a quiet hour a fault may not reach those minimums; then `/health` and the home page are what the monitor has.

The per-route view is still missing. It needs the Railway dashboard, not code:

- A log drain that sends both services to one store, with at least 14 days of retention.
- A saved view of 5xx count and p95 `durationMs` per `route`, used as the alert source.
