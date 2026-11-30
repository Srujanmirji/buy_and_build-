# Services card browsing

Implement the approved image concept inside the existing Buy N Build shell. Retain the hero, navigation, footer, Sheet1 ordering, filter IDs, and results routes.

1. Add interaction tests: initially three parent categories per section; View all expands below; selecting a parent reveals its first six sub-services; View all expands those in place; leaf links retain their current serviceFilter URLs. Sections with fewer choices never invent placeholders.
2. Update ServicesHome with a focused section component. Each section owns its expansion and selected category. Use buttons for inline category selection, links for service results and categories with no further choices. Keep the all-results link distinct from expansion. Reuse existing local photography and icons without adding a dependency.
3. Add scoped responsive CSS: three landscape parent cards per desktop row, six compact child cards; progressively fewer columns on smaller screens, no horizontal scroll, visible focus and selected state. Preserve current navy/orange tokens.
4. Run targeted interaction tests, all services tests, lint, typecheck, build, and inspect the running page if browser access is available. Historical comparison comes from HEAD^; do not switch or overwrite the current checkout to inspect it.
