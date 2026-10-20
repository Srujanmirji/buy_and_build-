# Buy & Build — Frontend Security Policy & Guidelines

## Non-Negotiable Contact Gating Rules

- **Three Contact States**: Locked, Unlocked (viewer subscribed), Public (owner subscribed).
- **Zero Locked Contact Leakage**: Phone numbers for locked contacts MUST NOT be present in API responses, serialized props, DOM elements, or hidden via CSS blur/opacity.
- **Reveal Action**: Reveal is an explicit authenticated server request (`POST /leads/reveal`).

## Data Handling & PII

- No raw Aadhaar numbers, PAN numbers, or KYC document images are stored or processed on the web client.
- No sensitive credentials, auth tokens, or private user data stored in `localStorage` or `sessionStorage`.
- No environment variables containing secret keys in `VITE_` variables. `.env.example` contains public metadata only.

## API Boundary Security

- No direct `fetch` calls, fake tokens, or unauthenticated mock endpoints.
- All HTTP requests will flow through typed SDK feature hooks once backend infrastructure is available.
