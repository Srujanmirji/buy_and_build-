# Buy N Build property marketplace

Last updated: 2026-10-31.

This surface is an Operate experience for buyers, tenants, owners and agents. It uses a dedicated route layout at `/properties`; the main marketplace homepage retains its existing layout.

The hero uses full-width architectural photography with a directional navy overlay, the real white Buy N Build logo, a large left-aligned headline, city context and one category link. A compact scene label, manual carousel controls and slide counter leave the architecture visible. The overlapping white search panel keeps city and keyword controls prominent; mobile reveals property type and budget through More filters. Search category changes retain entered city/keyword values and keep the visitor at the hero; submitting Search navigates to results. Below it, compact listing cards with an account sidebar, city photography and quiet discovery sections retain the reference-led structure. The four-column navigation overlays the hero. Mobile uses a native modal drawer and accordions.

Palette: white #FFFFFF; mist (alternate ground) #F8FAF7; sage #3D9B7A for icons and quiet fills only (3.4:1, never text) on pale sage #E5EEE8; ink #0A2936; slate #5B7180; brand orange #FF5A00; pale orange #FFF0E7. The accessible orange action shade #BD4000 carries white button text (5.39:1). Borders use #E8E8E6, with #71838E for control boundaries (3.72:1 against mist). Green #176047 on #E4F3EB distinguishes seller promotion. Body metadata has at least 4.58:1 across white, mist and pale orange. Palette values live as --property-* tokens at the top of properties.css.

Inter is used for display and body. The UI scale is 12/14/16/18/20/24/32px, with a fluid 36–56px hero heading. Content is centered at 1360px (`--property-container`), with 16–32px gutters and compact 12–24px grid gaps. The cinematic hero and its compact floating search are the signature; other sections stay restrained. Card corners are 8px, panels 16px, and controls 6px.

Search lives in URL parameters, in the same vocabulary the server loader reads (`tab`, `city`, `q`, `type`, `budget`, `bhk`, `furnishing`, `possession`, `owner`, `verified`, `available`, `sort`). No autoplay is used. Menu transitions last 180ms and respect reduced motion. Focus is visible; native controls have labels and 44px targets.

Product truth: listings come from the public search API and are rendered on the server. Nothing on these pages is a sample: no listing, price, badge, rating or phone number is invented. With no matching listings the page says so. A listing with no photo shows a plain placeholder, never stock imagery. A section with nothing to show, such as localities in a city that has none with a page, is left out until there is something.

City images are locally served Wikimedia Commons photographs. Each source, author and license is recorded in city-images.json and available in the page's photo credits. Locality, hero and listing illustrations reuse existing repository assets.

Results live at `/properties/search`: the same URL vocabulary plus `page` and `view=list`, a sticky filter sidebar from 1024px and a native `<dialog>` drawer below it, and link-based pagination (24 a page, page 2+ is `noindex`). The landing shows four recommended listings and links there. The nine-item navigation (Buy, Rent, New Projects, Commercial, Plots / Land, For Buyers, For Owners, For Agents / Builders, Insights) needs the full container, so it shows from 1440px; narrower desktops use the drawer, and the header tagline is hidden beside it. On scroll the compact header is the sticky search bar and always lands on results.

Compare (up to three), recently viewed and saved searches are kept in the visitor's browser only, and the pages say so. Tools (`/properties/tools`) are estimates labelled with their assumptions. Projects and builders, map/nearby places, articles and price trends have no data behind them, and their pages say "not available yet" rather than showing samples.
