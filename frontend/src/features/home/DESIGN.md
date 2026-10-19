# Homepage — reference-led marketplace

Last updated: 2026-10-19.

Scope: `/` and its header/footer only. Preserve the property marketplace palette.

Mode: Persuade. Match the supplied light architectural reference; its house, oversized headline and wide floating search are the signature.

Palette: white #ffffff (surfaces), mist #f7f9fa (background), navy #0a2936 (headings), dark slate #3c5260 (homepage secondary copy), orange #ff5a00 (brand emphasis), burnt orange #bd4000 (accessible white-text actions). Homepage secondary text uses its own darker token; shared property marketplace tokens retain their values.

Typography: Manrope 800 display and headings; Inter body and controls. Display scales between 44 and 68px; section headings between 26 and 36px; premium headings between 24 and 32px. Body descriptions 16px; compact labels and product metadata 10–14px.

Composition: airy architecture on the right, quiet white fade behind the copy on the left, a full-width search panel at the hero's lower edge. Compact discovery and catalogue rows continue beneath it.

```
[logo] [marketplaces / seller]              [city / sign in / premium]
[headline          ] [           architecture                       ]
[three-line copy   ] [                                              ]
[category tabs        ]
[search keywords                          ][city       ][search     ]
[popular searches                                                   ]
[intro               ][property      ][materials      ][services    ]
[featured properties:             four compact cards                 ]
[featured materials:              four product cards                 ]
[local services:                  four photo cards                   ]
[navy premium strip                                                 ]
[light footer: brand / marketplace / support / project CTA           ]
```

Assets: `/hero-architecture.png` is an unmodified copy of `frontend/build/client/hero-architecture.png`; `/logo-mark.png` uses the existing mark copied from the same build directory. Discovery and catalogue photos reuse local assets.

Behavior: search submits `search` to `/properties`, `/materials` or `/services`, carrying the selected `city` for properties and services. City selection stays synchronized with the existing location store. Service keyword and city filtering is handled by `ServicesPage`. Catalogue cards use existing fixtures; the page labels photos, availability and prices as illustrative demonstration data. Material actions open the filtered catalogue where its cart lives. The premium CTA opens `/account`. Keep contact data out of the homepage. No invented inventory counters, advertisements, delivery guarantees or app-store destinations.

Footer: mist background with marketplace navigation and a “Legal and company” navigation labelled visually “Support”: About Us → `/about`, Contact → `/contact`, Support → `/support`, Terms of Service → `/terms`, Privacy Policy → `/privacy`.

Mobile: headline above image, search stacked below; discovery starts with two cards and a full-width services card. Property and service rows use two columns; materials use one column below 640px. Desktop uses four catalogue columns from 1024px. Keep actions at least 44px, focus visible, no autoplay or decorative movement.
