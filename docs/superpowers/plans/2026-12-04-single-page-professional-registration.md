# Single-page professional registration

Replace the provider and expert registration wizard with one scrollable form in the existing design system.

- Provider picker: horizontal main-section icon cards, category cards and a single main-service radio selection, matching the Services page. Changing sections clears the old service. Only trades accepted by the live catalogue can be selected. No optional additional-service selection.
- Expert picker: dropdown-style checklist using the existing role values, with multiple roles and consultation modes preserved.
- Show business details, area, professional details and review together. Remove step controls and progress sidebar; retain one confirmation and Publish action.
- Require every remaining section, including pincode, experience, completed projects, work type, language and qualifications/experience. Offer truthful zero-experience and no-formal-qualification choices.
- Preserve per-account drafts, contact-detail validation, existing-listing reconciliation, partial-save retries and account checks. Offline preview cannot publish.
- Local-only `?preview=1` opens without sign-in, uses an isolated draft, and cannot publish; the parameter has no effect in production.
- Verify whole-page validation, provider/expert saves, unavailable trades and retries. Check desktop/mobile rendering, services tests, lint, typecheck and build. Push and deploy with production sign-in as requested.
