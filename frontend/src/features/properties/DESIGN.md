# Buy N Build property marketplace

Last updated: 2026-10-19.

This surface is an Operate experience for buyers, tenants, owners and agents. It uses a dedicated route layout at `/properties`; the main marketplace homepage retains its existing layout.

The hero uses full-width architectural photography with a directional navy overlay, the real white Buy N Build logo, a large left-aligned headline, city context and one category link. A compact scene label, manual carousel controls and slide counter leave the architecture visible. The overlapping white search panel keeps city and keyword controls prominent; mobile reveals property type and budget through More filters. Search category changes retain entered city/keyword values and keep the visitor at the hero; submitting Search navigates to results. Below it, compact listing cards with an account sidebar, city photography and quiet discovery sections retain the reference-led structure. The four-column navigation overlays the hero. Mobile uses a native modal drawer and accordions.

Palette: white #FFFFFF; mist #F7F9FA; ink #0A2936; slate #5B7180; brand orange #FF5A00; pale orange #FFF0E7. The accessible orange action shade #BD4000 carries white button text (5.39:1). Borders use #E8E8E6, with #71838E for control boundaries (3.72:1 against mist). Green #176047 on #E4F3EB distinguishes seller promotion. Body metadata has at least 4.58:1 across white, mist and pale orange. Core palette values are shared through --marketplace-* tokens in global.css, with property aliases in properties.css. The main homepage hero reuses this palette; other homepage sections retain their existing theme.

Inter is used for display and body. The UI scale is 12/14/16/18/20/24/32px, with a fluid 36–56px hero heading. Content is centered at 1280px, with 16–32px gutters and compact 12–24px grid gaps. The cinematic hero and its compact floating search are the signature; other sections stay restrained. Card corners are 8px, panels 16px, and controls 6px.

Search and listing selection live in URL parameters. No autoplay is used. Menu transitions last 180ms and respect reduced motion. Focus is visible; native controls have labels and 44px targets. The listing modal traps focus and returns it on close.

Product truth: the repository provides four public sample records, no connected property API, no article feed, no app-store destinations and no contact-reveal endpoint. Samples and illustrative imagery are labeled. Unknown possession, project and furnishing fields produce an explicit empty state. Shortlists store only listing IDs on this device, separated by account. No fabricated project, RERA, market rate, inventory count or contact entitlement is inferred.

City images are locally served Wikimedia Commons photographs. Each source, author and license is recorded in city-images.json and available in the page's photo credits. Locality, hero and listing illustrations reuse existing repository assets.
