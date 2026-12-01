# Aeropoint: project status

## What we're building
A travel platform with a customer website (React, repo: C:\Users\USER\Desktop\aeropoint-express) and an admin dashboard (React, path: C:\Users\USER\Desktop\aeropoint-admin). Airline, hotel and package deals, unified bookings, blog and coupons are front-end demos; GDS/API modules exist, but there is no shared back end for these features.

## Final handover state
- The admin manages airline, hotel and package deals, a unified Bookings page with demo fulfilment, blog posts and coupons. Customer search, offers and deal checkouts use their own seed/storage copies. Customer bookings, admin changes, posts and coupon usage are not shared between apps; no real deal payment, inventory hold, ticket or refund is processed.
- Open: Umrah deals and their product rules; rights-verified real local photos and removal of placeholders/hotlinks; impact assessment, redirects and explicit approval before retiring old hotel/catalog, tour/Umrah editor and customer AdminTours pages; and the shared back end for authentication, authoritative pricing/inventory, bookings, payments, refunds, blog and coupons.
- See [HANDOVER.md](HANDOVER.md) for the consolidated pre-launch checklist, proposed endpoint inventory, server rules, owner-grouped decisions, local reset instructions and test commands. Content tools for banners, FAQs, visa pages and other information remain later scope.
- The entries below are chronological history; later steps and this final summary supersede earlier "pending" or "static" descriptions.

## Key decisions
- We create our own airline deals in the admin ("Airline Deals"), separate from the Markup & Tax config. Customer search and the merged homepage offers section use independent customer seed/storage data, not admin edits.
- Airline deal bookings use manual admin ticketing (status "Pending ticketing"), not a GDS API; hotel and package deals use their own confirmation flows.
- Markup & Tax keeps only the default markup (B2C only, B2B removed), base currency (NGN) and tax. Nothing about airline deals there.
- Deals are built from journeys and segments (for connecting flights). Stops, total time and layovers are calculated, never typed.
- Schedule uses defaults plus exceptions, not a per-day table. Departure availability is demo data; authoritative inventory and reservations belong on the server.
- Display baggage and refund text from each deal. A flight deal can only be Active when image, baggage, passenger fares and fare conditions are filled in; seed terms are placeholders and must be replaced before launch.
- Payment and seat logic are left to the back end (server-side payment confirmation, seat holds, and price and seat re-checks).
- No mock API server and no import feature. No CSV export.

## AirGateway findings (from their API file)
- Deals can be attached through "qualifiers" (contract_id, promo_code, account_id) per airline, and via AgencyPresets. Booking flow: AirShopping, OfferPrice, OrderCreate, AirDocIssue.
- Prices come in "consumer" and "provider" versions (possibly different currencies). Markup is not in the API.
- Open questions for AirGateway: which airlines accept codes, whether AgencyPresets shows our deals, what consumer and provider prices mean, sandbox details, and the error when a price changes.

## Done so far
- Contract file: airline-deals-contract.md; report: airline-deals-mismatch-report.md
- Customer site: sample deals shown in search through an adapter, conditional baggage and fare conditions, and checkout demo showing "Pending ticketing". The adapter checks adult fares but not all activation requirements, and has eligibility gaps described in the handover.
- Admin: deal form with images (compressed, 2 MB limit), baggage, passenger fares, fare conditions and activation checks; Deal Bookings page with ticketing fields, deadline countdown, validation and activity log
- All Flights removed (from menu, routes and code)
- All Deals pagination: Previous and Next arrows with "Page X of Y", rows per page dropdown (10, 25, 50, 100; default 10), no page number buttons. Shared PaginationControls component, same style as Hotel Management page. Resets to page 1 when search/filters change, localStorage persists rows-per-page choice.
- Deals form with journeys and segments (connecting flights), stops/total time/layovers calculated
- Schedule uses defaults plus exceptions (not per-day table)
- B2B removed from Markup & Tax tab (B2C only, no airline deals on that page)
- CSV export removed (not wanted)
- Deal Bookings page with ticketing fields, deadline countdown, validation and activity log
- Known unrelated lint issues: sidebar and HotelMarkupRules.tsx; 6 npm audit warnings (not fixed, for the developer)
- Back-end handover written in HANDOVER.md and copied to the customer repository; endpoint examples are proposed, not implemented.
- Handover confirmed; open questions grouped by business and technical decisions, and planned Hotel Deals and Tour Package Deals noted.

## Hotel Deals and Package Deals - Step 1 (Discovery & Plan) - COMPLETED

### ✅ CHANGE OF DIRECTION: SELF-CONTAINED DEALS MODEL
- **User decision**: Hotels and packages exist ONLY as deals on customer website, like Airline Deals
- **Decision**: Hotel catalog removal is approved in principle, but deferred until the final step.
- **Benefits**: Simpler architecture, no catalog dependency, deals are self-contained

### ✅ Discovery Complete
- Full analysis of existing hotel/package data models and admin/customer flows
- Contract updated: **docs/deals-hotels-packages-contract.md** (now self-contained model)
- Impact analysis: **IMPACT_ANALYSIS.md** - Complete removal plan with safe phases

### ✅ User Answers Recorded
- Free nights: enter normal per-night rate; offer is "stay X, pay Y"; free nights are cheapest
- Hotel occupancy rates: independent per configuration; blank = not offered
- Package room sharing: single, twin-share, triple-share, quad-share; each has independent pricing
- Child age bands: multiple bands per deal with age ranges and prices
- Early-bird cutoff: one "book by" date per deal; can override per-departure via exceptions
- Blackout dates: support single dates and date ranges using exceptions editor
- Exception inheritance: blank fields inherit defaults; never assume zero rooms; "No sales on these dates" to close
- Amenities: common tick-list plus custom entries; customer filters use the common items.
- Up to 10 photos, one cover, compressed to about 1200px wide; storage-full errors must preserve the open edits.
- Room type name and maximum guests (adults and children) required; room description and bed type optional.
- Package deals embed itinerary, inclusions, exclusions, photos, departure city and meeting point; package management removal is deferred until a hotel-style impact check and a working replacement.
- Free nights apply once per stay by default; optional repeat for every X nights. The cheapest nights are free.
- Occupancy pricing: single/double base by adult count, plus each extra adult and child; missing rate means not offered. Availability is per room type.
- A schedule exception may apply to all room types or selected room types; blank fields inherit each affected room's defaults.
- Admin preview and customer search use identical copies of one stay-pricing calculation and its tests until the back end replaces it.

### ✅ Hotel Deals New Data Model (Embedded, Self-Contained)
```typescript
HotelDeal {
  hotel: { name, location, starRating, description, photos[], coverPhotoId, amenities, checkInTime, checkOutTime, houseRules }
  roomTypes: { id, name, maxGuests, description, bedType, defaultRoomsAvailablePerNight }[]
  // Deal promotional info
  title, description, dealType, discount, stayNights, payNights, repeatFreeNights
  // Deal business logic
  schedule (defaults + exceptions), stayRules, inclusions, cancellationPolicy, taxesAndFees
  salesWindow, featured, displayOrder, status
}
// No reference to hotel catalog; all hotel details embedded in the deal
```

### ✅ Package Deals New Data Model (Embedded, Self-Contained)
```typescript
PackageDeal {
  // No packageId reference; details embedded
  itinerary, inclusions, exclusions, photos, departureCity, meetingPoint
  title, description, image
  schedule (fixed date range and weekdays, with defaults + exceptions)
  pricing (per-sharing standard and early-bird prices, child bands, deposit)
  inclusionsExclusions
  bookingRequirements (minimum travellers, deposit, balance due date, booking cutoff)
  cancellationScale (penalty tiers)
  status
}
// Also self-contained; no dependency on package catalog
```

### Step 2: Hotel Deals admin
- Implemented self-contained list and seven-step form, room-specific rates and availability, exceptions, activation validation and sample stay preview.
- Photos use a selectable cover; quota failures leave edits open. Existing hotel catalog and Airline Deals code remain unchanged.
- Verification: admin build, focused lint, service tests and browser walkthrough, including a simulated storage-full error. Customer integration and deal bookings remain Step 3.
- The standalone hotel stay-pricing module is used by the admin preview and copied identically to customer search.
- Existing single-room schedule exceptions are normalized to the new room selection on read, without rewriting stored data.
- Older deals stored by the earlier incomplete editor have an incompatible shape; the page reports this without modifying them. A migration is needed before those records can be edited in the new form.

### Step 3: Hotel Deals customer demo and booking queue
- Customer sample deals appear in hotel search when the dates, guest allocation, rates and room inventory qualify; details show the nightly breakdown and a demo checkout creates an in-memory Pending confirmation booking. Featured hotel offers link to search with a qualifying sample stay prefilled. Common amenity filters apply to deal cards.
- Hotel Deal Bookings is an independent admin in-memory demo queue with confirmation number, voucher, refusal reason, deadline and status activity. Customer bookings do not sync to it; neither demo survives reload. No payment is taken.
- The copied pricing module and tests are identical in both repositories. Build and focused hotel tests pass in both; customer lint and targeted admin lint pass. Full admin lint reports pre-existing errors in unrelated files.
- The customer/admin integration, authoritative prices and availability, durable bookings and protected vouchers require a back end; deadline and refund policy decisions are recorded in HANDOVER.md.

### Before Step 4: presentation and lint baseline
- Removed the word "demo" from visible customer and admin text while retaining clear sample-data, simulated-payment and in-memory warnings. Legacy seeded catalog descriptions and addresses are presented with updated sample wording on read without changing their identifiers.
- Customer hotel category labels, links, search tabs and headings use Hotels. No `/stays` routes or URLs were present to rename or redirect; ordinary descriptions of an individual stay remain.
- Compared the 29 admin lint errors with the last commit. The only modified source file among those errors is the sidebar, whose same lint error is present in the committed version; no new admin lint errors were introduced by the hotel work.
- Front-end-only limitations are documented under Known issues in HANDOVER.md. Step 4 remains on hold pending confirmation.

### Hotel booking follow-up: Step A
- Added structured stay-pricing reasons for booking rules, nightly availability, capacity and rates, with readable messages. Multi-room quotes try valid guest allocations before reporting failure.
- Updated the pricing module and its tests in admin first, then copied them identically to the customer app. Existing customer search still uses its earlier matching allocator.

### Hotel booking follow-up: Step B
- Customer hotel-deal details now has editable dates, guests and room counts, URL-backed room/meal selection, live pricing and actionable availability reasons. A selection that becomes unavailable stays selected and blocks checkout; the checkout handoff remains compatible with its existing router state.
- URL values are validated on load with visible reset notices; details limits and messages are shared in the customer selection utility for Step C. Refresh, Back and new-tab links restore the details selection.
- Added selection and browser tests covering rule messages, price changes, unavailable choices, invalid URL values and navigation. The two pricing modules and their seven shared tests remain identical.
- Both builds and focused lint pass; all customer and admin tests pass. Builds retain existing large-bundle warnings. Browser tests use an installed Chrome by default (`HOTEL_TEST_BROWSER=msedge` can select Edge).
- Step B was confirmed before checkout work.

### Hotel booking follow-up: Step C
- Checkout now reads the URL selection on direct links and refresh, shows the full stay and nightly breakdown, and links back to details. Contact fields remain in memory and clear on refresh.
- Submission rechecks selection, availability and the displayed price/breakdown; a synchronous guard prevents duplicate in-memory bookings. Confirmation shows the reference and Pending confirmation status.
- Configuration errors are generic to customers but retain detailed admin/log reasons; customer limit messages match the details and checkout limits. The quote caches are per-call and cannot outlive a quote.
- Browser tests cover direct links, refresh, Change, unavailable/changed quotes and selection, duplicate submission, configuration messages and a 375px layout. Both builds, focused lint and all hotel tests were run; pricing copies remain identical.
- No shared back end, actual payment or inventory reservation was added. Wait for confirmation before the next step.

### Step 4: Package Deals admin
- Added a self-contained Package Deals list and six-step editor under Packages. Existing package management, hotel catalog, Airline Deals and Hotel Deals remain in place.
- The editor supports gallery compression and cover, itinerary, inclusion/exclusion choices, fixed departures with exceptions, per-sharing/child pricing, deposit, cancellation tiers, activation checks and an explicit-room sample preview. Storage-full errors preserve open edits.
- The standalone package pricing module validates explicit full-room allocations, early-bird and exception inheritance, child bands, deposits and availability, with structured customer-safe reasons. The minimum travellers threshold applies to the whole departure, not each booking.
- Admin build, focused package tests and lint are checked for this step; the sidebar's existing lint error remains unrelated. Package customer integration is not implemented. The contract and handover record the server responsibilities and open policy questions.

### Step 5a: Package deal pricing copy and customer details
- The pricing file and its tests are byte-identical in both apps, including the shared-copy header. The customer uses independent sample deal data.
- The new customer deal details page edits departure, travellers, ages, room mix and explicit allocation, recalculates price, and restores validated selections from the URL. The URL also preserves non-occupying child assignments without storing prices or personal details.
- Search results are not integrated yet; checkout, the offers slider and the booking queue remain later stages. The checkout button is disabled until checkout exists.
- Both builds and changed-file lint passed; package pricing tests pass in both apps. The existing hotel checkout browser test failed when rapid edits retained a one-night checkout date instead of the selected three-night date; no hotel code was changed. Initial parallel browser-suite runs also encountered page-load timeouts.

### Hotel and package deal selection follow-up
- Removed the competing component selection state and URL synchronization effects from both details pages. Selection is derived from the browser URL, and edits merge into the latest URL before navigating; Back and Forward read that same source.
- Initial links are still validated and normalized with a reset notice. During editing, incomplete selections remain in the URL so the page can display the corresponding pricing or allocation error rather than silently replacing the customer's input.
- Added browser regressions for rapid edits, URL and field values, Back, Forward, refresh and new tabs on both pages. The existing checkout continues to rebuild and recheck its hotel selection from the URL.
- Customer build and changed-file lint passed. All 39 customer tests passed serially with Edge, including 20 rapid-edit iterations for each details page; the hotel checkout browser test also passed three additional consecutive runs. Browser startup was slow and earlier full-suite attempts hit navigation timeouts.

## Remaining plan
- The [seed plan](docs/SEED_PLAN.md) is approved with overrides: Umrah seeds are deferred; customer `hotel-london` and `package-zanzibar` IDs remain stable; legacy airline IDs use neutral IDs with a lookup mapping; Africa/Lagos is the rolling-date anchor.
- Step 1 seed infrastructure: canonical recipes and local placeholder, copy script and parity tests, storage overlays that preserve existing IDs and edits, and customer filtering of inactive statuses. Admin and customer deal data remain separate. Fictional airline fare conditions, cabin bags and two return journeys must be replaced before launch.
- Verification: both production builds and changed-file lint passed; all 47 customer tests passed, including browser tests, and all 41 admin tests passed. Seed/asset parity and package pricing/test copies matched. Both builds retain their large-bundle warnings.
- Step 1 did not include photos, hotel conversion and search controls, checkout special requests, merged offers, dashboard actions or neutral admin preview labels.
- Step 2a: hotel landing, search and homepage cards now use eligible hotel deals; filters and sort use actual amenities and quoted stay prices, and hotel ratings are hidden. Old hotel routes redirect to deal details or search while their files remain. Checkout records up to 500 characters of special requests; the separate in-memory admin booking detail displays its own request field. The apps are not connected.
- Step 2a verification: both builds passed, as did 42 admin and 52 customer tests, including browser coverage of Lagos midnight across four browser time zones and checkout rechecking after midnight. Customer full lint and changed-file admin lint passed; full admin lint is unchanged from the last commit (29 existing errors and one warning). Both builds retain their large-bundle warnings.
- Step 2b: the homepage offers tabs use ordered, eligible flight, hotel and package deals. Flight cards open the existing URL-backed search modal, and the dashboard links to the three deal management pages.
- Step 2b verification: both production builds passed, along with 42 admin and 57 customer tests. Customer full lint and admin changed-file lint passed; the admin full-lint baseline remains 29 errors and one warning. Both builds retain large-bundle warnings.
- The previous separate Package Deal Bookings page/stage (c) is cancelled. Package bookings and fulfilment belong on the single Bookings page, with a type filter and Deal label and no booking submenus.
- Step 2c: deal preview labels, the hotel booking notice and its fictional guest, and Amadeus preview wording have been updated.
- Step 2c verification: both builds and all 42 admin and 57 customer tests passed. Customer lint passed; admin full lint matches the existing 29-error, one-warning baseline exactly, with no diagnostics in changed files.
- Step 3: package deal search carries destination, departure and adult traveller count alongside unchanged ordinary package results. Details link to URL-reconstructed checkout with a recheck, simulated deposit and in-memory confirmation; customer bookings do not reach admin and no payment is taken.
- Step 3 verification: customer build and changed-file lint passed; 25 affected tests passed in the initial run, and the checkout browser test passed after correcting two test-selector assertions. The build retains its large-bundle warning.
- Step 4a: unified admin Bookings reads existing managed, flight deal, hotel deal and legacy records alongside fictional read-only package bookings. It uses source-qualified references, type/status/search filters and shared pagination; old deal URLs redirect to the corresponding list or detail. Existing fulfilment histories remain in their original sources and customer bookings remain disconnected.
- Step 4a verification: both production builds passed; full suites passed 49 admin and 60 customer tests. Changed-file lint has one pre-existing sidebar effect error, with no other changed-file findings; both builds retain bundle-size warnings. Old deal-list and hotel-detail redirects were also checked in a browser.
- Step 4b: package details provide demo operator confirmation, refusal or customer cancellation with informational charges/refund, balance payment recording, completion rules, deadline and activity history. Package records and actions remain separate in memory and no payment or refund is processed.
- Step 4b verification: admin production build and changed-file lint passed; full admin suite passed 58 tests. Browser smoke checks covered refusal, the unified-list reason and balance payment validation/recording. The existing large-bundle warning remains.
- Step 4c: admin deal booking creation uses active flight, hotel and package deals, existing customer selection/pricing helpers and a standalone flight group-pricing function. It rechecks quotes, records manual payment and snapshots, and opens existing fulfilment panels. New hotel/package records persist only in local browser storage; original fixtures are unchanged. No inventory is reserved or payment processed.
- Step 4c verification: admin production build and changed-file lint passed; the full admin suite passed 65 tests. The build retains its large-bundle warning.
- Step 5: customer flight deal checkout reconstructs the group from the URL, prices adults, children and infants with shared passenger pricing, verifies birth dates and rechecks the quote before a simulated confirmation. Hard-coded flight and old hotel coupon boxes are removed. No payment or booking is processed.
- Step 5 verification: both builds and changed-file lint passed; the admin suite passed 66 tests. Customer suite passed 64 of 65; an unrelated package-details browser test timed out and passed when rerun alone. The shared passenger pricing files and tests match by SHA-256, and the existing seed identity tests passed. Both builds retain their large-bundle warnings.
- Finish the combined seed and hotel-conversion phase with licensed local assets; retain old pages until final retirement.
- Step 6: one shared blog model and canonical article seeds, browser-local admin CRUD/categories and published-only customer pages with sanitised bodies and slug redirects. Admin and customer storage remain independent until a back end exists; existing article cover URLs still require rights review and replacement.
- Step 6 verification: both production builds and changed-file lint passed; 70 admin tests passed. The customer full suite passed 69 of 70; the new blog browser test failed on an exact label locator, and, after correcting that and an assertion's case sensitivity, the expanded browser test passed separately. Existing large-bundle warnings remain.
- Step 7: browser-local coupons for deal checkouts, with canonical seeds, pure shared validation, a global NGN minimum payable floor, customer limits and simulated redemption counts. The apps do not synchronize; server validation and atomic redemption remain mandatory. Ordinary checkout has no hard-coded coupon discount.
- Step 7 verification: both production builds passed; customer changed-file lint passed. Admin changed-file lint reports only the pre-existing sidebar effect diagnostic, confirmed against the previous commit. Admin full suite passed 75 tests. The customer full suite passed 76 of 77; an ambiguous locator in the new admin coupon browser test was corrected and that test passed on rerun. The expanded flight coupon recheck and first-booking browser test also passed separately.
- Then complete Umrah as separately confirmed work. Preserve manual booking and historical records.
- Banners, hero text, FAQs, visa pages, testimonials and information pages are for a later content tool, except the requested pre-launch safety cleanup.
- **Final retirement:** after replacements work, a dependency/impact recheck, a Git commit and explicit confirmation, consider removing the old hotel catalog and obsolete customer hotel pages, old tour and Umrah editor/management pages, and customer AdminTours. Export/preserve data and history; first adapt booking creation, dashboard, reports, routes and links. Review hotel settings and markup separately and retain anything still used.

## Working rules for the AI
- One step at a time. Wait for confirmation before the next.
- Reuse existing components, styles and data formats. Do not create duplicates.
- Do not read .env files or keys. Do not run npm audit fix.
- Update this file after each step.
