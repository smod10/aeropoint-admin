# Seed and consolidation plan

Prices and availability below are illustrative planning values, not verified market quotes or supplier inventory. Fictional names must not imply a relationship with a real business. Names should be checked for accidental conflicts before use.

**Approved overrides and implementation status:** Umrah seeds are deferred. Step 1 uses the existing package-deal ID `package-zanzibar`, not the proposed `seed-package-zanzibar`; existing airline IDs containing `demo` map to neutral IDs. Seven airlines, nine active hotels plus one draft, and seven active packages plus one draft use Africa/Lagos-relative recipes and a temporary local placeholder. Real airline fare conditions, cabin baggage and two return schedules are invented seed placeholders. The dashboard, merged offers, hotel conversion/filter changes, special requests and neutral admin labels belong to later steps of the combined phase. Details below describe the original proposal where not superseded by these overrides.

## 1. Hotels: one-for-one replacement

Nine distinct named static properties are present in customer source. The first eight appear in the hotel landing page, homepage hotel offers and/or ordinary search; the ninth is the old details/checkout fallback. The Ritz London is repeated across surfaces and counts once. The existing Mayfair City Hotel deal is a separate London fixture, not a tenth static hotel: retain its stable ID as the first replacement, after aligning its values with this plan and protecting existing links.

| Existing property and display | Replacement seed deal / fictional property | Destination |
|---|---|---|
| The Ritz London — landing, homepage offers, search | `hotel-london` — Mayfair City Hotel: Mayfair City Break | Mayfair, London |
| Hilton London Metropole — search | `seed-hotel-paddington` — Paddington Garden House: London Garden Stay | Paddington, London |
| The Savoy — search | `seed-hotel-strand` — Strand Riverside House: Riverside Escape | Strand, London |
| Burj Al Arab — landing and homepage offers | `seed-hotel-dubai-coast` — Azure Coast House: Dubai Coast Escape | Dubai, UAE |
| Four Seasons Paris — landing and homepage offers | `seed-hotel-paris` — Seine Lantern House: Paris City Stay | Paris, France |
| Waldorf Astoria Maldives — landing and homepage offers | `seed-hotel-maldives` — Coral Atoll House: Island Retreat | Malé, Maldives |
| Marina Bay Sands — landing | `seed-hotel-singapore` — Marina Garden House: Singapore City Stay | Singapore |
| The Plaza New York — landing | `seed-hotel-new-york` — Midtown Terrace House: New York Break | Manhattan, New York |
| The Ritz-Carlton, Dubai — ordinary details fallback and hardcoded checkout; also in an apparently unused `HotelDetailsModal` | `seed-hotel-dubai-beach` — Dune Beach House: Dubai Beach Stay | Jumeirah Beach Residence, Dubai |

Sources: [Hotels](../../aeropoint-express/src/pages/Hotels.tsx), [HotelSearchResults](../../aeropoint-express/src/pages/HotelSearchResults.tsx), [TrendingPackages](../../aeropoint-express/src/components/home/TrendingPackages.tsx), [HotelDetails](../../aeropoint-express/src/pages/HotelDetails.tsx), [HotelCheckout](../../aeropoint-express/src/pages/HotelCheckout.tsx), and [HotelDetailsModal](../../aeropoint-express/src/components/HotelDetailsModal.tsx). The modal has no source import found; recheck reachability before retirement. The legacy details URL does not identify a hotel when opened directly: propose its fallback redirect to Dubai Beach Stay, while stateful links map the actual selected property. Preserve selection when possible and explain when it cannot be recovered.

**Keep or replace:** keep the existing hotel result-card layout, destination, gallery, amenities, policies, nightly/total breakdown, search modification and responsive layout, using the one URL-backed deal selection and checkout for every hotel. Keep amenity filtering against the actual deal amenities. Recreate a useful gallery, contact/share and room amenity display only when supported by truthful deal data. Keep cancellation, inclusions and taxes from the deal rather than hardcoded claims.

**Lost or deferred:** invented reviews, scores, review counts, hotel star ratings and unverified distances must not be carried over. The old details page has no embedded map or actual review feed to preserve. Its five-star badge, room details, dates, terms and price breakdown are hardcoded. Price, star, property-type and sorting controls are displayed but are not actually applied to the ordinary results; either implement accurate filters from supported data or remove/disable them, not present them as working. The old checkout's special requests, add-ons, country selector and simulated payment/coupon controls are not all available in deal checkout; preserve only truthful, working capabilities as separately agreed. This conversion does not authorize retiring the old files yet.

### Hotel seed terms

All nine: NGN per room per night, taxes/fees included; Standard room, capacity 2, six rooms/night; Family room, capacity 4, three rooms/night. Room-only rates: single = 80% of the table's double rate, double = table rate, family single = 120%, family double = 140%, family extra adult = 25%, child = 15%; round to the nearest naira. A double rate is the whole two-adult room rate, not per person. Do not offer an extra-adult rate in Standard; offer child in both rooms only when capacity permits. Breakfast meal plan adds ₦10,000 to each base single/double room rate and ₦5,000 per child or extra adult; Wi-Fi included. Family allocation follows the existing pricing engine, not a new assumed formula.

Sales: today through today +365 days; check-in today +2 through +350; any weekday, 1–14 nights, book at least 2 days ahead. Every stay night must fall within the schedule ending today +365. One closed date at today +30; all unspecified exception fields inherit defaults. Free cancellation until 3 days before check-in. Hotel bookings are pending confirmation; no deposit, payment, seats or early-bird feature exists in the hotel model. The promotion and cover-photo concept below are specific to each property.

| Deal ID / title | Double room-only / night | Offer and inclusions beyond Wi-Fi | Cover photo plan |
|---|---:|---|---|
| `hotel-london` — Mayfair City Break | ₦180,000 | Stay 3 pay 2; cheapest night free once per stay. | Unbranded city hotel room |
| `seed-hotel-paddington` — London Garden Stay | ₦145,000 | Fixed nightly rate; garden access. | Anonymous hotel garden |
| `seed-hotel-strand` — Riverside Escape | ₦210,000 | 10% off the listed normal rate; late checkout subject to confirmation. | Unbranded riverside interior |
| `seed-hotel-dubai-coast` — Dubai Coast Escape | ₦240,000 | Fixed nightly rate; pool access. | Generic coastal pool |
| `seed-hotel-paris` — Paris City Stay | ₦220,000 | Stay 3 pay 2; cheapest night free once per stay. | Unbranded Paris-style room |
| `seed-hotel-maldives` — Island Retreat | ₦390,000 | Fixed nightly rate; beach access. | Generic island beach |
| `seed-hotel-singapore` — Singapore City Stay | ₦195,000 | 10% off the listed normal rate; gym access. | Anonymous city hotel interior |
| `seed-hotel-new-york` — New York Break | ₦260,000 | Fixed nightly rate; gym access. | Unbranded city room |
| `seed-hotel-dubai-beach` — Dubai Beach Stay | ₦230,000 | Fixed nightly rate; beach access. | Generic beachside room |

For percentage offers the table is the pre-discount rate; apply the existing deal calculation once. Use one cover and, subject to licence review, one generic room image per hotel, not photographs representing the fictional property as a real establishment.

## 2. Package and Umrah seeds

Seven package seeds cover all distinct non-Umrah destinations in [packages.ts](../../aeropoint-express/src/data/packages.ts): Zanzibar, Maldives, Dubai, Paris, Bali, Jerusalem and Nazareth/Jerusalem. Two proposed Umrah seeds cover Makkah and Madinah but are deferred to the Umrah phase. The multi-city Jerusalem/Umrah fixture is represented by the Jerusalem package plus the proposed Umrah destinations, **not** by a promise to recreate that particular combined tour. Existing packages may also be in customer local storage: inventory and handle user-created records separately, never overwrite them.

Use fictional operator **Lantern Path Journeys** as descriptive copy only, not a new operator field. The current common `PackageDeal` model has no `kind` or operator field: add only a `kind: package | umrah` discriminator in the later approved implementation; Umrah-specific information must use existing description, itinerary, inclusion/exclusion and notes fields. No separate Umrah schema or product-specific assumptions before answers to the product questions. All airport/transport and accommodation details below are hypothetical and must not imply a supplier agreement.

**Shared terms for the seven package seeds and two proposed later Umrah seeds:**

- Departure from Lagos, meeting point Lagos airport; fixed departures on Saturdays from today +70 to +350, sales today through +365, booking cutoff 7 days before departure. Default seats and max group 20; minimum group 8, decision 30 days before departure. Minimum is informational for individual bookings. A closed exception at the first qualifying Saturday on/after today +100, with blank values inheriting defaults; other departures remain available.
- All four room-sharing prices are per adult: table twin rate = T; single = 1.30T, triple = 0.90T, quad = 0.85T. Early-bird prices for each option are 90% of that option's standard price, rounded to the nearest naira; book by today +30. Optional departure exception override is blank unless deliberately tested. Apply early-bird to adults only. Ages 0–1: ₦100,000, no place; 2–11: 0.55T, occupies place; 12–120: 0.75T, occupies place. Maximum two children per adult; infants count toward seats. Rooms must have at least one adult and all places filled; do not infer allocations.
- Deposit 20% per traveller of their applicable price, balance due 45 days before departure. Cancellation planning tiers: 60 or more days before, 10%; 30–59 days, 30%; 0–29 days, 100%. Confirm exact boundary semantics and refunds with product owner before implementation. Exclude international flights, visa fees, travel insurance and personal expenses; include the stated accommodation, breakfast, local transfers and listed guided activities. Visa and passport notes should say to check current entry requirements, not guarantee entry.
- Day-by-day itinerary below is the intended day count and is entirely fictional. Photo concepts are unbranded, no identifiable faces; they are illustrative destination imagery, not evidence of booked properties or services.

| ID / title and destination | Duration | Twin T / early twin | Inclusions and day-by-day itinerary | Cover photo concept |
|---|---|---:|---|---|
| `package-zanzibar` — Zanzibar Island Discovery, Zanzibar, Tanzania | 5 days / 4 nights | ₦900,000 / ₦810,000 | Accommodation, breakfast, transfers, guided Stone Town walk. D1 arrival; D2 Stone Town; D3 coast; D4 free day; D5 departure. | Empty Zanzibar coastline |
| `seed-package-maldives` — Atoll Island Break, Malé, Maldives | 5 / 4 | ₦2,400,000 / ₦2,160,000 | Accommodation, breakfast, transfers, guided island walk. D1 arrival; D2 island walk; D3 beach; D4 free day; D5 departure. | Unbranded island lagoon |
| `seed-package-dubai` — Dubai City Discovery, Dubai, UAE | 5 / 4 | ₦1,050,000 / ₦945,000 | Accommodation, breakfast, transfers, guided city walk. D1 arrival; D2 city walk; D3 markets; D4 free day; D5 departure. | Generic desert landscape |
| `seed-package-paris` — Paris Neighbourhoods, Paris, France | 5 / 4 | ₦1,400,000 / ₦1,260,000 | Accommodation, breakfast, transfers, guided neighbourhood walk. D1 arrival; D2 city walk; D3 riverside; D4 free day; D5 departure. | Unbranded Paris street |
| `seed-package-bali` — Bali Coast and Culture, Bali, Indonesia | 6 / 5 | ₦1,450,000 / ₦1,305,000 | Accommodation, breakfast, transfers, guided cultural walk. D1 arrival; D2 cultural walk; D3 coast; D4 countryside; D5 free day; D6 departure. | Bali landscape without people |
| `seed-package-jerusalem` — Jerusalem Heritage Walk, Jerusalem | 5 / 4 | ₦1,700,000 / ₦1,530,000 | Accommodation, breakfast, transfers, guided heritage walk. D1 arrival; D2 heritage walk; D3 local history; D4 free day; D5 departure. | Jerusalem cityscape |
| `seed-package-nazareth` — Nazareth and Jerusalem Heritage, Nazareth and Jerusalem | 6 / 5 | ₦1,900,000 / ₦1,710,000 | Accommodation, breakfast, transfers, guided heritage walks. D1 arrival; D2 Nazareth; D3 regional transfer; D4 Jerusalem walk; D5 free day; D6 departure. | Unbranded regional landscape |
| `seed-umrah-essential` — Holy Cities Journey, Makkah and Madinah, Saudi Arabia | 7 / 6 | ₦2,100,000 / ₦1,890,000 | Accommodation, breakfast, local transfers, group orientation. D1 arrival; D2 Makkah orientation; D3–4 personal time in Makkah; D5 transfer to Madinah; D6 personal time; D7 departure. | Mosque exterior with no identifiable people or marks |
| `seed-umrah-comfort` — Holy Cities Extended Stay, Makkah and Madinah, Saudi Arabia | 8 / 7 | ₦2,700,000 / ₦2,430,000 | Accommodation, breakfast, local transfers, group orientation. D1 arrival; D2 Makkah orientation; D3–4 personal time; D5 transfer to Madinah; D6–7 personal time; D8 departure. | Unbranded architectural detail without people |

Jerusalem-area travel, pilgrimage entry and site access can change. Check current travel advisories, access, permissions and visa conditions before publishing any real offer; do not claim that these fictitious departures are operational.

## 3. Existing airline deals and visible sample wording

The original customer and admin fixture sets contained three and four records respectively. All seven are retained with neutral replacements for the three `demo` IDs and a compatibility lookup; statuses remain unchanged and stored edits take precedence. The Airline Deals engine is unchanged.

| Existing ID and title | Route / rules, adult base + taxes, seats | Other terms / image plan |
|---|---|---|
| Customer `deal-london-direct-1` (formerly `deal-demo-1`) — Lagos to London Direct | British Airways LOS–LHR one-way; ₦520,000 + ₦135,000; 18 seats; 24-hour cutoff. | 23 kg baggage; local unbranded London image planned. |
| Customer `deal-london-paris-2` (formerly `deal-demo-2`) — Lagos to London via Paris | Air France LOS–CDG–LHR one-way; ₦640,000 + ₦170,000; 12 seats; 18-hour cutoff. | 23 kg baggage; local unbranded Paris image planned. |
| Customer `deal-london-return-3` (formerly `deal-demo-3`) — London Return Escape | Virgin Atlantic LOS–LHR return; ₦990,000 + ₦255,000; 8 seats; 24-hour cutoff. | 2 × 23 kg baggage; local unbranded London image planned. |
| Admin `deal-lagos-london` — London Winter Escape | British Airways LOS–LHR return; ₦720,000 + ₦185,000; 18 seats; 24-hour cutoff. | 23 kg baggage; cancellation/early-bird/deposit unspecified. Local unbranded London image. |
| Admin `deal-abuja-dubai` — Dubai City Break | Emirates ABV–DXB return; ₦580,000 + ₦162,000; 9 seats; 12-hour cutoff. | 25 kg baggage; cancellation/early-bird/deposit unspecified. Local unbranded Dubai landscape. |
| Admin `deal-lagos-accra` — Accra Quick Getaway | Africa World Airlines LOS–ACC one-way; ₦185,000 + ₦42,000; 6 seats; 6-hour cutoff; Paused. | 20 kg baggage; cancellation/early-bird/deposit unspecified. Local unbranded Accra landscape. |
| Admin `deal-lagos-paris-expired` — Paris Spring Fare | Air France LOS–CDG return; ₦680,000 + ₦190,000; 0 seats; Expired. | 23 kg baggage; cancellation/early-bird/deposit unspecified. Local unbranded Paris image. |

Existing child/infant fares, checked baggage, flight times and statuses are retained; the table is a summary, not a replacement model. Flight paths are the itinerary; hotel-style inclusions and package deposits/early-bird do not apply. Dates are rebased onto the Lagos clock; paused and expired records remain unbookable. The previously missing cabin baggage, fare conditions and two return journeys are clearly marked fictional placeholders and require replacement before launch.

Visible “sample” or comparable illustrative wording, from source review (not variable names or arbitrary user-entered content):

| Surface | Visible wording / condition |
|---|---|
| Customer airline deal [FlightCheckout](../../aeropoint-express/src/pages/FlightCheckout.tsx) | “Checkout preview”; “Simulate a successful payment to preview the deal ticketing confirmation. No payment will be processed.”; “Simulate successful payment”; after simulation, “This simulated confirmation is held in page memory only. It is not saved and will disappear when you leave or reload this page.” |
| Customer [TrendingPackages](../../aeropoint-express/src/components/home/TrendingPackages.tsx) | Flight/hotel cards say “Displayed prices are indicative…” and hotel cards say “Indicative 5-night rate”. |
| Customer [PackageDetails](../../aeropoint-express/src/pages/PackageDetails.tsx) | “This is an indicative itinerary outline. Confirm exact days, services, and timings with the final booking documents.” and “Indicative total for 2 travelers”. |
| Customer [CustomerReviews](../../aeropoint-express/src/components/home/CustomerReviews.tsx) | “Illustrative reviews from Nigerian traveler profiles, not verified customer endorsements.” and accessible “illustrative stars”. |
| Customer [EmailVerification](../../aeropoint-express/src/pages/EmailVerification.tsx) | “Email delivery is simulated in this prototype. Connect an email provider to send verification messages.” |
| Admin [AirlineDeals](../src/pages/Flights/AirlineDeals.tsx) | “Calendar preview”, “Preview as search result”, “Customer-facing offer preview”, and “Deal image preview” alt text. No visible whole-word “sample” label was found in that editor; customer airline fixture IDs contain `demo` internally but are not labels. |
| Admin [HotelCatalog](../src/pages/Hotels/HotelCatalog.tsx) / [hotelStorage](../src/utils/hotelStorage.ts) | “Records labelled Sample are sample data”; “Sample data · not live inventory”; some legacy descriptions/addresses include “Sample record” and “sample address”. |
| Admin [HotelBulkUpload](../src/pages/Hotels/HotelBulkUpload.tsx) | “Imported data is separate from sample records”; downloadable template includes “Sample description”. |
| Admin [HotelDealEdit](../src/pages/Hotels/HotelDealEdit.tsx) and [PackageDealEdit](../src/pages/Packages/PackageDealEdit.tsx) | “Sample stay preview (one room)”; “Sample group”; “Add sample room”. |
| Admin [HotelDealBookings](../src/pages/Hotels/HotelDealBookings.tsx) | “Sample bookings are held in memory; customer submissions are not connected.”; seeded “Sample Guest”. |
| Admin [AmadeusMarkupRules](../src/components/Integrations/AmadeusMarkupRules.tsx) | “sample search”; “Sample published fare”. |
| Admin legacy [FlightRecordView](../src/pages/Flights/FlightRecordView.tsx) | “Sample data, not live”; “Sample data”; “This is legacy sample data, not live inventory or a supplier quote.”; “Sample only”; “Legacy Sample Amount (NGN)”. This is not the Airline Deals editor. |
| Admin [UserEdit](../src/pages/Users/UserEdit.tsx) | Generated `SAMPLE-<id>` references and “SAMPLE BOOKING” for users without linked mock bookings. |
| Admin [FlightImport](../src/pages/Flights/FlightImport.tsx) | “Imported records are file snapshots, not live inventory…” and supplier verification warning. |

Do not remove truthful non-live/payment warnings merely to remove the word “sample”; they must remain accurate until the underlying capability is real.

## 4. Dates, identity and images

**Relative dates:** canonical source holds stable offset/weekday recipes, not already-materialized dates. Resolve against one explicit local-calendar `today` anchor per seed load in both apps; document the time zone and use the same injected fixed date in parity tests. All newly proposed hotel/package sales and departures roll as above; the airline exception is explicitly noted. Tests freeze time and cover month/year rollover, weekday selection, booking cutoff, early-bird and end-of-range stays. Avoid storing a newly recalculated date into an existing customer selection or booking: snapshot actual dates, rates and terms at booking and never silently roll existing records. Reloading after midnight may move an unbooked seed's availability; reject/requote explicitly if an old URL no longer qualifies. Rolling fixtures stay available, but no particular departure remains permanently available.

**Identity:** propose a canonical, versioned seed source in the admin, containing stable IDs, offset recipes, every deal field and asset references. A documented, deterministic copy command or script will copy that source and licensed compressed assets into customer; do not read another app at runtime. A test compares normalized complete canonical records, resolved records under the same fixed clock, referenced IDs and asset bytes/hashes; it fails on missing/extra records or a changed field/image. Also validate each record with the existing pricing/activation rules and ensure no generated timestamp/random ID causes differences.

Add internal `isSeed: true` to each actual seed including airline fixtures once the model and migration are approved; do not render it, include it in customer URL text, or identify seeds by title. Flag-only deletion requires explicit user confirmation, excludes bookings/history/user records, and lists the actual IDs and files in the handover after creation. Local storage migration must not overwrite edits or user-created records; preserve exports and test ID collisions. Until a real API replaces this mechanism, a copied data file does not create live synchronization.

**Photos:** use commercial-use-permitted royalty-free images, such as [Pexels](https://www.pexels.com/license/), whose licence allows free use and modification with restrictions. Check each image's individual licence/rights and source at acquisition, including recognizable property, trademarks, model/property releases and no implied endorsement; reject visible brand names, logos and identifiable faces. Do not assume every result on any platform is cleared. Obtain permission where necessary. Keep each image locally in the project at approximately 1200 px width, compressed, and copy identical bytes to the other app; never hotlink. Alt text must accurately describe the image without naming a fictional hotel as the depicted property.

No individual photo has been selected or licensed yet. Before using each cover or room photo, create `ASSETS.md` with its exact original source page URL, author, licence name and link, date checked, restrictions/permission, local filename, hash and all deal IDs using it. One entry per asset, including reused images. Inspect the final crop for logos/faces. Do not fabricate source URLs or credits; if a suitable licensed image cannot be verified, leave that seed unpublishable until one is obtained.

## 5. Dashboard quick actions

Current: Add Flight, Create Package, Add Visa, Manage Stays; separate header actions View All Bookings and Generate Report. Proposed in the same responsive layout: remove Add Flight and Manage Stays; add Manage Airline Deals, Hotel Deals, Package Deals, Umrah Deals, Bookings, Blog posts and Coupons. Retain Create Package and Add Visa for now until retirement/other product decisions. Do not link to pages that do not yet exist or imply they are operational; update actions as each approved phase lands.

## 6. Customer pre-launch inventory

This is a static source review, not a scan of all deployed configurations, user-generated content or historical records. Remove invented content before launch or replace it with independently verified, authorised data. Do not remove honest non-live disclaimers before replacing the underlying functionality.

| Category | Customer locations and action |
|---|---|
| Invented testimonials and ratings | [CustomerReviews](../../aeropoint-express/src/components/home/CustomerReviews.tsx): ten illustrative profiles, review text and star scores; remove the invented testimonials and scores before launch. The broader testimonials content tool is later scope. |
| Hotel scores, counts and stars | [Hotels](../../aeropoint-express/src/pages/Hotels.tsx): six landing ratings and stored review counts; [HotelSearchResults](../../aeropoint-express/src/pages/HotelSearchResults.tsx): three scores, review counts and hotel stars, plus rating/star controls; [HotelDetails](../../aeropoint-express/src/pages/HotelDetails.tsx): fallback score/count and unconditional five-star badge; [HotelCard](../../aeropoint-express/src/components/hotels/HotelCard.tsx): renders supplied scores/counts/stars; [hotelDeals](../../aeropoint-express/src/data/hotelDeals.ts): fictional Mayfair star rating, passed to HotelCard for search deals. [HotelDetailsModal](../../aeropoint-express/src/components/HotelDetailsModal.tsx) contains a five-star badge but has no source import found; recheck before removal. |
| Tour ratings | [packages](../../aeropoint-express/src/data/packages.ts): all default tour/Umrah ratings; rendered in [Packages](../../aeropoint-express/src/pages/Packages.tsx), [PackageDetails](../../aeropoint-express/src/pages/PackageDetails.tsx), [Umrah](../../aeropoint-express/src/pages/Umrah.tsx) and [TrendingPackages](../../aeropoint-express/src/components/home/TrendingPackages.tsx). The same homepage component has four invented hotel ratings. [AdminTours](../../aeropoint-express/src/pages/AdminTours.tsx) defaults a rating and can save ratings into customer local storage; inspect stored/user-created content as well. |
| Hard-coded coupons | [FlightCheckout](../../aeropoint-express/src/pages/FlightCheckout.tsx): any code longer than three characters discounts ₦15,000, including airline deals; [HotelCheckout](../../aeropoint-express/src/pages/HotelCheckout.tsx): same length check applies a fixed 10% / ₦70,000 discount. Remove or replace with server-validated coupons; hotel-deal checkout has no coupon and package-deal checkout is not yet built. |
| Payment keys and entry points | [PaystackPayment](../../aeropoint-express/src/components/PaystackPayment.tsx) reads `VITE_PAYSTACK_PUBLIC_KEY`, a public browser key, not a secret key; used by FlightCheckout, HotelCheckout, [PackageCheckout](../../aeropoint-express/src/pages/PackageCheckout.tsx) and [BalancePayment](../../aeropoint-express/src/pages/BalancePayment.tsx). A source search for common Paystack secret-key patterns found no matches; this does **not** prove deployed bundles, build variables, ignored environment files or history contain no secrets. Before launch, independently scan the release bundle, configuration and source with an approved secret scanner without exposing values. Never place secret keys in frontend `VITE_` variables; verify provider callbacks and payments on the server. |
| Remote imagery | Current customer fixtures and pages contain remote image URLs, including airline/hotel/package deals, homepage, landing pages and fallbacks. Inventory all source, styles and content/API references and replace or host approved imagery locally/project-managed before launch; the requested seed photo plan only covers deal assets. External payment SDK scripts are not images and require a separate security review. |

## 7. Revised phase order

1. **Small — completed:** URL selection race follow-up; retain regression tests.
2. **Medium — next decision:** approve this seed plan, common deal/Umrah identity and open business questions; no implementation until separately confirmed.
3. **Large — combined seeds and hotel conversion:** acquire licensed assets, canonical parity/copy tests, seed deals, replace static hotel displays with the single URL-backed deal flow. Risks: inaccurate content, rights, date rolling, real data migration and redirects; preserve old files pending final retirement.
4. **Large — package search, checkout and confirmation:** preserve selection and recheck pricing/inventory; no separate Package Deal Bookings page.
5. **Large — unified Bookings:** one page, type filter, Deal label, no submenus; package fulfilment integrated alongside flight/hotel panels and manual Create. Separate app data remains separate until backend integration. Risks: migration, historical records, payment, documents and idempotency.
6. **Large — Umrah deal variant/customer flow:** common model and approved product rules; avoid inventing pilgrimage-specific fields or guarantees.
7. **Medium — merged offers and dashboard actions:** active/featured eligibility, correct prices, responsive accessible tabs and valid links.
8. **Medium — shared blog:** sanitize bodies before display; publish-state, safe media and slug redirects.
9. **Large — coupons:** authoritative validation, totals/deposits, payment, redemption and refund rules.
10. **Medium — final retirement, separately confirmed after commit and impact recheck:** old hotel catalog and obsolete customer hotel pages; old tour and Umrah editor/management pages; customer AdminTours. Export/preserve data and historical bookings; check all routes, imports, settings, markup, reports and manual booking consumers and add redirects. Remove only after replacements work and the user explicitly approves.

Banners, hero copy, FAQs, visa pages, testimonials and informational pages are a later content-tool scope, except for the explicit pre-launch safety cleanup above. Live inventory, real shared persistence and payment handling require a separate back-end design.
