# Buy & Build — Frontend PRD

## Overview

Buy & Build is a three-in-one Indian marketplace for:

1. Construction materials
2. Properties for buying or renting
3. Local professional services

## Scope for Web Frontend

- High-fidelity, responsive web interface built using React 19, Vite, TypeScript, and Tailwind CSS.
- Feature discovery & contact access for property listings and local services directory.
- Materials marketplace supporting catalog browsing, purchasing, and delivery schedule selection.

## Product Rules & Boundaries

- Properties retain discovery and contact access. Services additionally support requests, quotes, bookings and niche job status (approved 31 October 2026).
- No property booking or property visits. Services support provider appointments, private request threads, customer-approved variations/milestones, completion and completed-job reviews.
- Services use direct provider payments only; payment reports are acknowledgements, never platform settlement or payment protection.
- Materials support purchasing and delivery scheduling.
- Free buyers have limited contact visibility.
- Premium buyers receive expanded contact access and eligible materials discounts.
- Contact reveal is handled strictly via authenticated API endpoint (`POST /leads/reveal`); locked contact phone numbers are never returned in listing payloads or rendered in DOM.
- Sellers and providers require verification and approval.
- No invented guarantees, rankings, certifications, payment protection, delivery promises, or unconfirmed marketing claims.

## Current Progress

- **TASK 01 — FRONTEND FOUNDATION**: Completed.
- **TASK 02+**: Pending approval.
